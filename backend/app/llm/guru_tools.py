"""Tool definitions for the local Guru agent (local_agent.py).

Every tool wraps something already built and verified elsewhere in the app
(raga_phrases.py, raga_knowledge.py, rhythm_detection.py, knowledge_base.py,
guru_store.py) rather than inventing new musicological logic — the model's
job is to decide *when* to look things up and how to explain them, not to
be the source of truth for raga facts.
"""

import json
from dataclasses import asdict

from app.analysis.raga_knowledge import RAGA_BY_NAME, RAGAS
from app.analysis.raga_phrases import PHRASE_TYPES, get_phrase as _get_phrase
from app.audio.rhythm_detection import KNOWN_TAALS
from app.database import guru_store
from app.llm.knowledge_base import search_knowledge_base as _search_kb
from app.llm.taal_builder_agent import TaalGenerationError, generate_taal_structure

TOOL_SCHEMAS = [
    {
        "type": "function",
        "function": {
            "name": "search_knowledge_base",
            "description": (
                "Search a curated reference on Hindustani classical music theory, taal, "
                "performance structure, ornamentation, gharanas, instruments, and practice "
                "method. Use this for any general/conceptual question instead of answering "
                "from memory, since it is grounded and the model's own memory is not reliable "
                "for this subject."
            ),
            "parameters": {
                "type": "object",
                "properties": {"query": {"type": "string", "description": "What to look up, e.g. 'meend' or 'what is sam'."}},
                "required": ["query"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "list_ragas",
            "description": "List every raga available in this app's database, with thaat and a one-line description.",
            "parameters": {"type": "object", "properties": {}, "required": []},
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_raga_details",
            "description": "Get full structured details for one specific raga: thaat, aroh, avroh, pakad, vadi, samvadi, jati, varjit swars, and notes.",
            "parameters": {
                "type": "object",
                "properties": {"raga_name": {"type": "string", "description": "Exact raga name, e.g. 'Yaman'."}},
                "required": ["raga_name"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_phrase",
            "description": (
                "Get a specific phrase from a raga as a sequence of swars, to give the student as a singing "
                "exercise. Call this whenever you want to assign the student something concrete to sing. "
                "phrase_type options: 'aroh' (ascent), 'avroh' (descent), 'pakad' (the raga's short signature "
                "phrase - good for a first introduction), 'taan' (a longer, faster practice run built from the "
                "raga's own notes using the palta technique - use this when the student specifically asks for a "
                "taan or something more advanced/complex to practice, NOT aroh/avroh/pakad again)."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "raga_name": {"type": "string"},
                    "phrase_type": {"type": "string", "enum": list(PHRASE_TYPES)},
                },
                "required": ["raga_name", "phrase_type"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "list_taals",
            "description": "List the taals (rhythmic cycles) available in this app's database, with matra count and vibhag structure.",
            "parameters": {"type": "object", "properties": {}, "required": []},
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_taal_details",
            "description": "Get full structured details for one specific taal by name: matra count, vibhag division, and taali/khali placement.",
            "parameters": {
                "type": "object",
                "properties": {"taal_name": {"type": "string", "description": "Exact taal name, e.g. 'Teentaal'."}},
                "required": ["taal_name"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_practice_progress",
            "description": "Get this student's recent practice history — which ragas/phrases they attempted, when, and what score they got.",
            "parameters": {"type": "object", "properties": {}, "required": []},
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_recording_observations",
            "description": (
                "Get the MEASURED, confidence-labeled observations from a recording the student has linked to "
                "this conversation (via the 'Discuss this with the Guru' button on the Analyze page) - pitch "
                "deviation from the nearest swar, how confident the detector was, and tonic confidence. Call "
                "this whenever the student asks how their recording/performance/take went, NOT get_phrase. If "
                "no recording is linked, it says so - don't guess or invent observations instead."
            ),
            "parameters": {"type": "object", "properties": {}, "required": []},
        },
    },
    {
        "type": "function",
        "function": {
            "name": "build_custom_taal",
            "description": (
                "Build a full custom taal or kaida structure (which beats, which bols, how many strokes per "
                "beat, sam/taali/khali placement) from a free-text description, and hand it to the student as a "
                "ready-to-load pattern in the app's Taal Builder. Call this whenever the student asks you to build, "
                "create, or construct a taal/kaida - describing one in your own reply instead of calling this does "
                "NOT give them anything they can actually play. Pass the student's own description (or your "
                "restatement of exactly what they asked for) as the description argument - be specific about the "
                "taal name, matra count, number of avartans, and bol sequence if known; this runs a separate, "
                "focused model call, so a clear, complete description gets a much better result than a vague one."
            ),
            "parameters": {
                "type": "object",
                "properties": {"description": {"type": "string"}},
                "required": ["description"],
            },
        },
    },
]


def list_ragas() -> str:
    return json.dumps([{"name": r.name, "thaat": r.thaat, "jati": r.jati, "notes": r.notes} for r in RAGAS])


def get_raga_details(raga_name: str) -> str:
    raga = RAGA_BY_NAME.get(raga_name)
    if not raga:
        names = ", ".join(sorted(RAGA_BY_NAME.keys()))
        return json.dumps({"error": f"Unknown raga {raga_name!r}. Available ragas: {names}"})
    return json.dumps(asdict(raga))


def get_phrase_tool(raga_name: str, phrase_type: str) -> tuple[str, dict | None]:
    """Returns (text for the model, structured phrase dict for the API side-channel, or None on error)."""
    try:
        notes = _get_phrase(raga_name, phrase_type)
    except ValueError as exc:
        return json.dumps({"error": str(exc)}), None
    payload = {"raga": raga_name, "phrase_type": phrase_type, "notes": [asdict(n) for n in notes]}
    return json.dumps(payload), {"kind": "exercise", "data": payload}


def build_custom_taal_tool(description: str) -> tuple[str, dict | None]:
    """Returns (text for the model, structured matra list for the API
    side-channel so the frontend can offer to load it into the Taal
    Builder, or None on error)."""
    try:
        matras = generate_taal_structure(description)
    except TaalGenerationError as exc:
        return json.dumps({"error": str(exc)}), None
    summary = {
        "matra_count": len(matras),
        "first_few": matras[:4],
    }
    return json.dumps(summary), {"kind": "custom_taal", "data": {"matras": matras}}


def list_taals() -> str:
    return json.dumps([asdict(t) for t in KNOWN_TAALS.values()])


def get_taal_details(taal_name: str) -> str:
    taal = KNOWN_TAALS.get(taal_name)
    if not taal:
        names = ", ".join(sorted(KNOWN_TAALS.keys()))
        return json.dumps({"error": f"Unknown taal {taal_name!r}. Available taals: {names}"})
    return json.dumps(asdict(taal))


def get_practice_progress(session_id: str) -> str:
    attempts = guru_store.progress_summary(session_id)
    if not attempts:
        return json.dumps({"attempts": [], "note": "No practice attempts recorded yet for this student."})
    return json.dumps({"attempts": attempts})


def search_knowledge_base(query: str) -> str:
    return _search_kb(query)


def get_recording_observations(session_id: str) -> str:
    """Ch.44: the ONLY audio-derived thing the Guru is allowed to discuss —
    the same measured, confidence-labeled numbers the Analyze page shows,
    pulled from the job's already-computed result. No tone/emotion/style
    judgment is possible from this data, which is exactly the point."""
    from app.database.repository import get_job  # local import avoids a circular import at module load

    session = guru_store.get_or_create(session_id)
    if not session.linked_job_id:
        return json.dumps({"linked": False, "note": "No recording has been linked to this conversation yet."})

    job = get_job(session.linked_job_id)
    if not job or not job.result:
        return json.dumps({"linked": False, "note": "The linked recording's analysis isn't available anymore."})

    events = job.result.get("swar_events", [])
    confident = [e for e in events if e.get("confidence", 0) >= 0.5]
    low_confidence_count = len(events) - len(confident)
    mean_abs_deviation = round(sum(abs(e.get("deviation_cents", 0)) for e in confident) / len(confident), 1) if confident else None

    tonic = job.result.get("tonic", {})
    rhythm = job.result.get("rhythm") or {}

    return json.dumps(
        {
            "linked": True,
            "note_count": len(events),
            "low_confidence_note_count": low_confidence_count,
            "mean_absolute_pitch_deviation_cents_on_confident_notes": mean_abs_deviation,
            "tonic_confidence": tonic.get("confidence"),
            "rhythm_detected": bool(rhythm.get("beat_times")),
            "estimated_tempo_bpm": rhythm.get("tempo_bpm"),
            "caveat": "This is measured pitch/timing only - it says nothing about tone quality, emotional "
            "expression, or gharana-specific style, and a low note_count or many low-confidence notes means "
            "noise/background instruments/an uncertain Sa made parts of this unreliable.",
        }
    )


def dispatch(name: str, args: dict, session_id: str) -> tuple[str, dict | None]:
    """Executes a tool call by name. Returns (result text for the model, optional
    structured phrase payload for the API to surface to the frontend as a
    practice widget)."""
    if name == "search_knowledge_base":
        return search_knowledge_base(args.get("query", "")), None
    if name == "list_ragas":
        return list_ragas(), None
    if name == "get_raga_details":
        return get_raga_details(args.get("raga_name", "")), None
    if name == "get_phrase":
        return get_phrase_tool(args.get("raga_name", ""), args.get("phrase_type", "pakad"))
    if name == "list_taals":
        return list_taals(), None
    if name == "get_taal_details":
        return get_taal_details(args.get("taal_name", "")), None
    if name == "get_practice_progress":
        return get_practice_progress(session_id), None
    if name == "get_recording_observations":
        return get_recording_observations(session_id), None
    if name == "build_custom_taal":
        return build_custom_taal_tool(args.get("description", ""))
    return json.dumps({"error": f"Unknown tool {name!r}"}), None
