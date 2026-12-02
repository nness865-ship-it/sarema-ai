"""Persistent store for Guru chat sessions and practice progress, one record
per anonymous session_id (this app has no login system — the frontend mints
a random id and keeps it in localStorage). Same mirror-to-disk pattern as
database/repository.py: in-memory for live access, one JSON file per session
on disk for durability across backend restarts.
"""

import json
import threading
import time
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any, Optional

from app.utils.config import STORAGE_DIR

GURU_DIR = STORAGE_DIR / "guru"
GURU_DIR.mkdir(parents=True, exist_ok=True)

_lock = threading.Lock()
_sessions: dict[str, "GuruSession"] = {}

MAX_STORED_MESSAGES = 60  # keep the on-disk transcript bounded


@dataclass
class ExerciseAttempt:
    timestamp: float
    raga: str
    phrase_type: str
    score: float
    missing: list[str] = field(default_factory=list)
    extra: list[str] = field(default_factory=list)


@dataclass
class GuruSession:
    session_id: str
    messages: list[dict[str, Any]] = field(default_factory=list)  # Ollama-style role/content dicts
    attempts: list[ExerciseAttempt] = field(default_factory=list)
    linked_job_id: Optional[str] = None
    # Ch.45: off by default, and specifically gates anything derived from
    # uploaded/recorded audio (practice-attempt scores) - the chat
    # transcript itself is always kept so a conversation can continue
    # across reloads, but memory_enabled controls persistence of
    # audio-derived attempts plus the learner's own typed goals.
    memory_enabled: bool = False
    goals: str = ""
    created_at: float = field(default_factory=time.time)
    updated_at: float = field(default_factory=time.time)


def _path(session_id: str) -> Path:
    safe_id = "".join(c for c in session_id if c.isalnum() or c in "-_")
    return GURU_DIR / f"{safe_id}.json"


def _write_to_disk(session: GuruSession) -> None:
    data = asdict(session)
    data["messages"] = data["messages"][-MAX_STORED_MESSAGES:]
    _path(session.session_id).write_text(json.dumps(data))


def get_or_create(session_id: str) -> GuruSession:
    with _lock:
        existing = _sessions.get(session_id)
        if existing:
            return existing

    path = _path(session_id)
    if path.exists():
        try:
            data = json.loads(path.read_text())
            session = GuruSession(
                session_id=session_id,
                messages=data.get("messages", []),
                attempts=[ExerciseAttempt(**a) for a in data.get("attempts", [])],
                linked_job_id=data.get("linked_job_id"),
                memory_enabled=data.get("memory_enabled", False),
                goals=data.get("goals", ""),
                created_at=data.get("created_at", time.time()),
                updated_at=data.get("updated_at", time.time()),
            )
        except (json.JSONDecodeError, TypeError):
            session = GuruSession(session_id=session_id)
    else:
        session = GuruSession(session_id=session_id)

    with _lock:
        _sessions.setdefault(session_id, session)
        return _sessions[session_id]


def save(session: GuruSession) -> None:
    session.updated_at = time.time()
    with _lock:
        _sessions[session.session_id] = session
    _write_to_disk(session)


def record_attempt(session_id: str, raga: str, phrase_type: str, score: float, missing: list[str], extra: list[str]) -> None:
    session = get_or_create(session_id)
    session.attempts.append(
        ExerciseAttempt(timestamp=time.time(), raga=raga, phrase_type=phrase_type, score=score, missing=missing, extra=extra)
    )
    save(session)


def progress_summary(session_id: str, limit: int = 15) -> list[dict]:
    session = get_or_create(session_id)
    return [asdict(a) for a in session.attempts[-limit:]]


def set_memory_settings(session_id: str, memory_enabled: Optional[bool] = None, goals: Optional[str] = None) -> GuruSession:
    session = get_or_create(session_id)
    if memory_enabled is not None:
        session.memory_enabled = memory_enabled
    if goals is not None:
        session.goals = goals
    save(session)
    return session


def memory_snapshot(session_id: str) -> dict:
    """Ch.45: full visibility into exactly what's stored for this learner -
    the same data the Guru can actually use, nothing more."""
    session = get_or_create(session_id)
    return {
        "memory_enabled": session.memory_enabled,
        "goals": session.goals,
        "message_count": len(session.messages),
        "attempts": [asdict(a) for a in session.attempts],
        "linked_job_id": session.linked_job_id,
    }


def clear_memory(session_id: str) -> None:
    """Deletes stored goals and audio-derived attempts, but keeps the chat
    transcript itself (a separate, always-available "reset conversation"
    is reset_session, below) - this is specifically the Ch.45 "delete my
    memory" control."""
    session = get_or_create(session_id)
    session.attempts = []
    session.goals = ""
    session.linked_job_id = None
    save(session)


def set_linked_job(session_id: str, job_id: str) -> None:
    """Ch.44: remembers which analysis job the learner wants to discuss, so
    the Guru's get_recording_observations tool can look up the SAME
    measured result the Analyze page already computed, instead of either
    re-analyzing audio or guessing from the conversation alone."""
    session = get_or_create(session_id)
    session.linked_job_id = job_id
    save(session)


def reset_session(session_id: str) -> None:
    session = GuruSession(session_id=session_id)
    save(session)
