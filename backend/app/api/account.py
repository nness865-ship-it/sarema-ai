"""Ch.56: account-wide data export and deletion. Every other export/delete
control in this app (GuruMemoryPanel, My Library) only reaches browser
localStorage; this is the one place that reaches the account row and the
server-side files (uploaded audio, analysis results) a login actually owns."""

from pathlib import Path

from fastapi import APIRouter, Depends

from app.database.repository import delete_job, list_jobs_for_user
from app.database.users import User, delete_user
from app.utils.auth import get_current_user
from app.utils.logging import get_logger

router = APIRouter()
logger = get_logger(__name__)


@router.get("/account/jobs")
def list_my_jobs(user: User = Depends(get_current_user)) -> dict:
    """Recent analysis jobs for the signed-in account, newest first — used by
    the dashboard to show real activity instead of placeholder stats."""
    jobs = sorted(list_jobs_for_user(user.id), key=lambda j: j.created_at, reverse=True)

    def top_raga(job) -> str | None:
        candidates = (job.result or {}).get("raga_candidates") or []
        return candidates[0]["raga"] if candidates else None

    return {
        "jobs": [
            {
                "job_id": j.job_id,
                "filename": j.filename,
                "status": j.status,
                "created_at": j.created_at,
                "raga": top_raga(j),
            }
            for j in jobs[:20]
        ],
        "total": len(jobs),
    }


@router.get("/account/export")
def export_account(user: User = Depends(get_current_user)) -> dict:
    jobs = list_jobs_for_user(user.id)
    return {
        "account": {
            "username": user.username,
            "display_name": user.display_name,
            "created_at": user.created_at,
        },
        "analysis_jobs": [
            {
                "job_id": j.job_id,
                "filename": j.filename,
                "status": j.status,
                "result": j.result,
                "feedback": j.feedback,
                "created_at": j.created_at,
                "updated_at": j.updated_at,
            }
            for j in jobs
        ],
        "note": (
            "This covers your account record and every analysis job tied to it on this server. "
            "Phrases, taans, bandishes, reflections, and other saved items live only in this "
            "browser's local storage — use \"Export everything\" on the My Library page for those."
        ),
    }


@router.delete("/account")
def delete_account(user: User = Depends(get_current_user)) -> dict:
    jobs = list_jobs_for_user(user.id)
    removed_files = 0
    for job in jobs:
        for path_str in (job.file_path, job.vocals_path, job.accompaniment_path):
            if not path_str:
                continue
            path = Path(path_str)
            if path.exists():
                try:
                    path.unlink()
                    removed_files += 1
                except OSError:
                    logger.warning("Could not remove file %s for account deletion", path)
        delete_job(job.job_id)

    # Guru sessions are keyed by an anonymous, browser-local session_id with
    # no account link today, so there's nothing to find or remove here by
    # user_id — a learner clears that from the Guru's own Memory panel
    # (Ch.45), which this deletion doesn't touch.

    delete_user(user.id)
    logger.info("Deleted account %s (%d job(s), %d file(s) removed)", user.username, len(jobs), removed_files)
    return {"status": "deleted", "jobs_removed": len(jobs), "files_removed": removed_files}
