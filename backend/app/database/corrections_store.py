"""Ch.61: a simple, append-only log of "this looks wrong" flags a learner
can raise against any raga profile, taal profile, lesson, or reference
entry — additive by design (never edits or removes the flagged content
itself), so a correction workflow exists without silently erasing the
record of what was there before. There's no teacher/editor role in this
app yet (Ch.53 is explicitly deferred), so nothing here auto-applies a
fix; it's a record for whoever maintains the content next to act on.
"""

import json
import threading
import time
from dataclasses import asdict, dataclass, field
from typing import Optional

from app.utils.config import STORAGE_DIR

_PATH = STORAGE_DIR / "content_flags.json"
_lock = threading.Lock()


@dataclass
class ContentFlag:
    id: str
    content_type: str  # "raga" | "taal" | "lesson" | "reference"
    content_id: str
    note: str
    submitted_by: Optional[str]
    created_at: float = field(default_factory=time.time)
    status: str = "open"  # open | reviewed


def _load() -> list[dict]:
    if not _PATH.exists():
        return []
    try:
        return json.loads(_PATH.read_text())
    except (json.JSONDecodeError, OSError):
        return []


def _save(flags: list[dict]) -> None:
    _PATH.write_text(json.dumps(flags))


def add_flag(content_type: str, content_id: str, note: str, submitted_by: Optional[str]) -> ContentFlag:
    import uuid

    flag = ContentFlag(
        id=str(uuid.uuid4()), content_type=content_type, content_id=content_id, note=note, submitted_by=submitted_by
    )
    with _lock:
        flags = _load()
        flags.append(asdict(flag))
        _save(flags)
    return flag


def list_flags(content_type: Optional[str] = None, content_id: Optional[str] = None) -> list[dict]:
    with _lock:
        flags = _load()
    if content_type:
        flags = [f for f in flags if f["content_type"] == content_type]
    if content_id:
        flags = [f for f in flags if f["content_id"] == content_id]
    return sorted(flags, key=lambda f: -f["created_at"])
