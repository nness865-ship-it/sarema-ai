"""API for the Riyaz Studio standalone tuner (Ch.16).

A live tuner can't practically round-trip every audio frame through the
batch-oriented pitch core, so this exposes it as short polled chunks instead:
the browser records ~0.5s of mic audio at a time and posts it here. This
calls the exact same track_pitch()/nearest_swar() that the full recording
analysis (Ch.33) and the Guru practice evaluator already use, so a reading
here means the same thing it would anywhere else pitch is measured in the
app. The cost is a few updates per second rather than sample-accurate
continuous tracking — acceptable for a tuner, which only needs to be
right "on average right now", unlike a low-latency instrument.
"""

import os
import tempfile

import numpy as np
from fastapi import APIRouter, File, Form, HTTPException, UploadFile

from app.analysis.music_theory import nearest_swar, octave_label
from app.audio.pitch_detection import hz_to_cents, track_pitch
from app.audio.preprocessing import load_audio
from app.utils.logging import get_logger
from app.utils.validation import ValidationError, read_capped

router = APIRouter()
logger = get_logger(__name__)

# How many of the most recent voiced frames to average over, so the reading
# tracks what's being sung/played right now rather than the start of the chunk.
RECENT_VOICED_FRAMES = 8

# A live tuner chunk is ~0.5s of audio — far under this, but it bounds how
# much a single malicious POST can force the server to read into memory.
MAX_CHUNK_BYTES = 10 * 1024 * 1024


@router.post("/tuner/detect")
async def detect_pitch(
    file: UploadFile = File(...),
    tonic_hz: float = Form(...),
):
    if tonic_hz <= 0:
        raise HTTPException(status_code=400, detail="tonic_hz must be positive")

    try:
        contents = await read_capped(file, MAX_CHUNK_BYTES)
    except ValidationError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    suffix = os.path.splitext(file.filename or "")[1] or ".webm"
    fd, tmp_path = tempfile.mkstemp(suffix=suffix)
    try:
        with os.fdopen(fd, "wb") as tmp:
            tmp.write(contents)
        audio = load_audio(tmp_path)
        pitch_track = track_pitch(audio.y, audio.sr)
    except Exception as exc:
        logger.warning("Tuner failed to analyze chunk: %s", exc)
        raise HTTPException(status_code=422, detail="Couldn't read that audio chunk.") from exc
    finally:
        os.unlink(tmp_path)

    voiced_idx = np.flatnonzero(pitch_track.voiced_flag & np.isfinite(pitch_track.f0_hz))
    if voiced_idx.size == 0:
        return {"voiced": False}

    recent = voiced_idx[-RECENT_VOICED_FRAMES:]
    median_hz = float(np.median(pitch_track.f0_hz[recent]))
    cents = float(hz_to_cents(np.array([median_hz]), tonic_hz)[0])
    swar, octave, deviation = nearest_swar(cents)
    confidence = float(np.mean(pitch_track.voiced_prob[recent]))

    return {
        "voiced": True,
        "hz": round(median_hz, 2),
        "cents_from_sa": round(cents, 1),
        "swar": swar.display,
        "sargam": swar.sargam,
        "octave": octave,
        "octave_label": octave_label(octave),
        "deviation_cents": round(deviation, 1),
        "confidence": round(confidence, 3),
    }
