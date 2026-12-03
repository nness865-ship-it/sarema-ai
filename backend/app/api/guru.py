"""API for the Guru raga tutor: lists ragas, hands out a phrase to practice,
and evaluates a recorded attempt against it.

Evaluation reuses the same pitch-tracking/swar-transcription pipeline as the
main analysis feature, just pointed at a short recorded phrase with a
user-supplied tonic instead of a full performance.
"""

import os
import tempfile
from dataclasses import asdict
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from pydantic import BaseModel

from app.analysis.phrase_evaluation import evaluate_attempt
from app.analysis.raga_phrases import PHRASE_TYPES, get_phrase, list_ragas
from app.audio.pitch_detection import track_pitch
from app.audio.preprocessing import load_audio
from app.analysis.swar_transcription import transcribe_swars
from app.database import guru_store
from app.database.repository import get_job
from app.database.users import User
from app.llm.bandish_resetter_agent import BandishResetError, reimagine_bandish
from app.llm.local_agent import run_turn
from app.llm.taal_builder_agent import TaalGenerationError, generate_taal_structure
from app.llm.vision import describe_image
from app.utils.auth import get_optional_user
from app.utils.logging import get_logger
from app.utils.ownership import require_own_job
from app.utils.validation import ValidationError, read_capped

router = APIRouter()
logger = get_logger(__name__)

# Ch.57: a Guru practice-attempt recording or reference image is short-lived
# (never stored past the request), but still bounded against a hostile body.
MAX_ATTEMPT_BYTES = 10 * 1024 * 1024
MAX_IMAGE_BYTES = 10 * 1024 * 1024


class ChatRequest(BaseModel):
    session_id: str
    message: str


class LinkRecordingRequest(BaseModel):
    session_id: str
    job_id: str


class MemorySettingsRequest(BaseModel):
    session_id: str
    memory_enabled: Optional[bool] = None
    goals: Optional[str] = None


class SessionOnlyRequest(BaseModel):
    session_id: str


class BuildTaalRequest(BaseModel):
    description: str


class ReimagineBandishRequest(BaseModel):
    description: str
    target_taal: str


TOOL_ACTION_LABELS = {
    "search_knowledge_base": lambda a: f"Searched the reference notes for \"{a.get('query', '')}\"",
    "list_ragas": lambda a: "Looked up the full raga list",
    "get_raga_details": lambda a: f"Looked up raga details for {a.get('raga_name', '?')}",
    "get_phrase": lambda a: f"Pulled a {a.get('phrase_type', 'pakad')} phrase for {a.get('raga_name', '?')}",
    "list_taals": lambda a: "Looked up the full taal list",
    "get_taal_details": lambda a: f"Looked up taal details for {a.get('taal_name', '?')}",
    "get_practice_progress": lambda a: "Checked your practice history",
    "get_recording_observations": lambda a: "Looked at your linked recording's measured analysis",
    "build_custom_taal": lambda a: "Built a custom taal structure",
}


def _describe_tool_call(entry: dict) -> str:
    """Ch.47: every tool call the Guru makes is shown to the learner as a
    plain-language action, not a hidden side effect."""
    label_fn = TOOL_ACTION_LABELS.get(entry["name"])
    if label_fn:
        try:
            return label_fn(entry.get("args", {}))
        except Exception:
            pass
    return f"Used the {entry['name']} tool"


def _split_side_payload(side_payload: Optional[dict]) -> tuple[Optional[dict], Optional[list]]:
    """The Guru's tool loop can hand back one of a few different kinds of
    structured result (a phrase exercise, a built custom taal); split that
    into the separate response fields the frontend expects."""
    if not side_payload:
        return None, None
    kind = side_payload.get("kind")
    data = side_payload.get("data")
    if kind == "exercise":
        return data, None
    if kind == "custom_taal":
        return None, (data or {}).get("matras")
    return None, None


@router.get("/guru/ragas")
def get_ragas():
    return [
        {"name": r.name, "thaat": r.thaat, "jati": r.jati, "notes": r.notes}
        for r in list_ragas()
    ]


@router.get("/guru/phrase")
def get_raga_phrase(raga_name: str, phrase_type: str = "pakad"):
    if phrase_type not in PHRASE_TYPES:
        raise HTTPException(status_code=400, detail=f"phrase_type must be one of {PHRASE_TYPES}")
    try:
        notes = get_phrase(raga_name, phrase_type)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {
        "raga": raga_name,
        "phrase_type": phrase_type,
        "notes": [asdict(n) for n in notes],
    }


@router.post("/guru/evaluate")
async def evaluate_guru_attempt(
    file: UploadFile = File(...),
    tonic_hz: float = Form(...),
    raga_name: str = Form(...),
    phrase_type: str = Form("pakad"),
    session_id: Optional[str] = Form(None),
):
    if tonic_hz <= 0:
        raise HTTPException(status_code=400, detail="tonic_hz must be positive")
    if phrase_type not in PHRASE_TYPES:
        raise HTTPException(status_code=400, detail=f"phrase_type must be one of {PHRASE_TYPES}")
    try:
        target = get_phrase(raga_name, phrase_type)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    try:
        contents = await read_capped(file, MAX_ATTEMPT_BYTES)
    except ValidationError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    suffix = os.path.splitext(file.filename or "")[1] or ".webm"
    fd, tmp_path = tempfile.mkstemp(suffix=suffix)
    try:
        with os.fdopen(fd, "wb") as tmp:
            tmp.write(contents)
        audio = load_audio(tmp_path)
        pitch_track = track_pitch(audio.y, audio.sr)
        transcription = transcribe_swars(pitch_track, tonic_hz)
    except Exception as exc:
        logger.warning("Guru evaluation failed to analyze recording: %s", exc)
        raise HTTPException(status_code=422, detail="Couldn't analyze that recording — try again with a clearer take.") from exc
    finally:
        os.unlink(tmp_path)

    result = evaluate_attempt(target, transcription.events)
    if session_id and guru_store.get_or_create(session_id).memory_enabled:
        guru_store.record_attempt(
            session_id, raga=raga_name, phrase_type=phrase_type, score=result.score, missing=result.missing, extra=result.extra
        )
    return asdict(result)


@router.post("/guru/chat")
def guru_chat(req: ChatRequest):
    if not req.message.strip():
        raise HTTPException(status_code=400, detail="message must not be empty")

    session = guru_store.get_or_create(req.session_id)
    goals = session.goals if session.memory_enabled else ""
    try:
        reply, side_payload, new_messages, tool_log = run_turn(req.session_id, session.messages, req.message, goals)
    except Exception as exc:
        logger.error("Guru chat turn failed: %s", exc)
        raise HTTPException(
            status_code=503,
            detail="Couldn't reach the local model. Make sure Ollama is running (`ollama serve`) and the model is pulled.",
        ) from exc

    session.messages.extend(new_messages)
    guru_store.save(session)
    exercise, built_taal = _split_side_payload(side_payload)
    return {
        "reply": reply,
        "exercise": exercise,
        "built_taal": built_taal,
        "actions": [_describe_tool_call(t) for t in tool_log],
    }


@router.post("/guru/chat/image")
async def guru_chat_image(
    file: UploadFile = File(...),
    session_id: str = Form(...),
    message: str = Form(""),
):
    try:
        contents = await read_capped(file, MAX_IMAGE_BYTES)
    except ValidationError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    suffix = os.path.splitext(file.filename or "")[1] or ".jpg"
    fd, tmp_path = tempfile.mkstemp(suffix=suffix)
    try:
        with os.fdopen(fd, "wb") as tmp:
            tmp.write(contents)
        try:
            description = describe_image(tmp_path, message)
        except Exception as exc:
            raise HTTPException(
                status_code=503,
                detail="Couldn't reach the local vision model. Make sure Ollama is running and `llava:7b` is pulled.",
            ) from exc
    finally:
        os.unlink(tmp_path)

    combined = f"[I shared an image. What's in it: {description}]"
    if message.strip():
        combined += f"\n\nMy question: {message.strip()}"

    session = guru_store.get_or_create(session_id)
    goals = session.goals if session.memory_enabled else ""
    try:
        reply, side_payload, new_messages, tool_log = run_turn(session_id, session.messages, combined, goals)
    except Exception as exc:
        logger.error("Guru chat turn (image) failed: %s", exc)
        raise HTTPException(
            status_code=503,
            detail="Couldn't reach the local model. Make sure Ollama is running (`ollama serve`) and the model is pulled.",
        ) from exc

    # Store the clean, user-facing text in history (not the full prompt the
    # model actually saw, which includes the raw vision description).
    display_text = message.strip() or "(shared an image)"
    if new_messages and new_messages[0].get("role") == "user":
        new_messages[0]["content"] = f"📷 {display_text}"

    session.messages.extend(new_messages)
    guru_store.save(session)
    exercise, built_taal = _split_side_payload(side_payload)
    return {
        "reply": reply,
        "exercise": exercise,
        "built_taal": built_taal,
        "image_description": description,
        "actions": [_describe_tool_call(t) for t in tool_log],
    }


@router.get("/guru/chat/history")
def guru_chat_history(session_id: str):
    session = guru_store.get_or_create(session_id)
    visible = [m for m in session.messages if m.get("role") in ("user", "assistant") and m.get("content")]
    return {"messages": visible}


@router.post("/guru/chat/reset")
def guru_chat_reset(session_id: str):
    guru_store.reset_session(session_id)
    return {"status": "ok"}


@router.get("/guru/progress")
def guru_progress(session_id: str):
    return {"attempts": guru_store.progress_summary(session_id)}


@router.post("/guru/link_recording")
def guru_link_recording(req: LinkRecordingRequest, user: Optional[User] = Depends(get_optional_user)):
    """Ch.44: the learner's own explicit action (a button on the Analyze
    page) - the Guru never reaches into a recording the learner hasn't
    pointed it at.

    This session_id is client-generated and never authenticated, so
    without an ownership check here, anyone who obtained a job_id (it
    appears in URLs, even though it's a UUID) could link someone else's
    recording into their own Guru chat and simply ask the Guru to describe
    it - get_recording_observations hands over real analysis numbers for
    whatever job is linked. require_own_job gives the same 404-on-mismatch
    protection every other job_id-bearing endpoint already has."""
    require_own_job(get_job(req.job_id), user.id if user else None)
    guru_store.set_linked_job(req.session_id, req.job_id)
    return {"status": "linked"}


@router.get("/guru/memory")
def guru_memory(session_id: str):
    """Ch.45: full visibility into exactly what's stored for this learner."""
    return guru_store.memory_snapshot(session_id)


@router.post("/guru/memory/settings")
def guru_memory_settings(req: MemorySettingsRequest):
    session = guru_store.set_memory_settings(req.session_id, req.memory_enabled, req.goals)
    return guru_store.memory_snapshot(req.session_id) if session else {}


@router.post("/guru/memory/clear")
def guru_memory_clear(req: SessionOnlyRequest):
    """Ch.45: delete stored goals and audio-derived practice attempts at
    any time. The chat transcript itself has its own separate reset
    (/guru/chat/reset) since that's a different kind of "start over"."""
    guru_store.clear_memory(req.session_id)
    return guru_store.memory_snapshot(req.session_id)


@router.post("/guru/build_taal")
def guru_build_taal(req: BuildTaalRequest):
    try:
        matras = generate_taal_structure(req.description)
    except TaalGenerationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return {"matras": matras}


@router.post("/guru/reimagine_bandish")
def guru_reimagine_bandish(req: ReimagineBandishRequest):
    try:
        matras = reimagine_bandish(req.description, req.target_taal)
    except BandishResetError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return {"matras": matras}
