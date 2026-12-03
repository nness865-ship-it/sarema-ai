"""Lightweight job store. Phase 1 has no relational data model (one audio file
-> one analysis job), so jobs are kept in memory for live status/progress and
mirrored to a JSON file in storage/results for durability across restarts.
"""

import json
import threading
import time
from dataclasses import asdict, dataclass, field
from typing import Any, Optional

from app.utils.config import RESULTS_DIR

_lock = threading.Lock()
_jobs: dict[str, "AnalysisJob"] = {}


@dataclass
class AnalysisJob:
    job_id: str
    filename: str
    file_path: str
    user_id: Optional[int] = None
    status: str = "pending"  # pending | processing | completed | failed
    stage: str = "queued"
    progress: float = 0.0
    error: Optional[str] = None
    result: Optional[dict[str, Any]] = None
    separation_status: str = "not_requested"  # not_requested | processing | completed | failed
    separation_error: Optional[str] = None
    vocals_path: Optional[str] = None
    accompaniment_path: Optional[str] = None
    feedback: list = field(default_factory=list)
    created_at: float = field(default_factory=time.time)
    updated_at: float = field(default_factory=time.time)


def create_job(job_id: str, filename: str, file_path: str, user_id: Optional[int] = None) -> AnalysisJob:
    job = AnalysisJob(job_id=job_id, filename=filename, file_path=file_path, user_id=user_id)
    with _lock:
        _jobs[job_id] = job
    return job


def get_job(job_id: str) -> Optional[AnalysisJob]:
    with _lock:
        job = _jobs.get(job_id)
        if job:
            return job
    loaded = _load_from_disk(job_id)
    if loaded:
        with _lock:
            _jobs.setdefault(job_id, loaded)
            return _jobs[job_id]
    return None


def update_job(job_id: str, **fields) -> None:
    with _lock:
        job = _jobs.get(job_id)
        if not job:
            return
        for k, v in fields.items():
            setattr(job, k, v)
        job.updated_at = time.time()
        if job.status in ("completed", "failed"):
            _persist(job)


def _persist(job: AnalysisJob) -> None:
    path = RESULTS_DIR / f"{job.job_id}.json"
    with open(path, "w") as f:
        json.dump(asdict(job), f)


def _load_from_disk(job_id: str) -> Optional[AnalysisJob]:
    path = RESULTS_DIR / f"{job_id}.json"
    if not path.exists():
        return None
    with open(path) as f:
        data = json.load(f)
    return AnalysisJob(**data)


def list_recent_jobs(limit: int = 20) -> list[AnalysisJob]:
    with _lock:
        jobs = sorted(_jobs.values(), key=lambda j: -j.created_at)
    return jobs[:limit]


def list_jobs_for_user(user_id: int) -> list[AnalysisJob]:
    """Ch.56: every job (in memory or persisted to disk) owned by this
    account — the full set an account export or account deletion must cover."""
    with _lock:
        in_memory = {j.job_id: j for j in _jobs.values()}
    for path in RESULTS_DIR.glob("*.json"):
        if path.stem in in_memory:
            continue
        loaded = _load_from_disk(path.stem)
        if loaded:
            in_memory[loaded.job_id] = loaded
    return [j for j in in_memory.values() if j.user_id == user_id]


def delete_job(job_id: str) -> None:
    with _lock:
        _jobs.pop(job_id, None)
    path = RESULTS_DIR / f"{job_id}.json"
    if path.exists():
        path.unlink()
