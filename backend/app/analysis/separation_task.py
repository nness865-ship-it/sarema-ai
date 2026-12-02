from app.audio.source_separation import SeparationUnavailable, separate_vocals
from app.database.repository import update_job
from app.utils.logging import get_logger

logger = get_logger(__name__)


def run_separation(job_id: str, file_path: str) -> None:
    update_job(job_id, separation_status="processing", separation_error=None)
    try:
        stems = separate_vocals(job_id, file_path)
        update_job(
            job_id,
            separation_status="completed",
            vocals_path=stems["vocals_path"],
            accompaniment_path=stems["accompaniment_path"],
        )
        logger.info("Separation completed for job %s", job_id)
    except SeparationUnavailable as exc:
        logger.warning("Separation unavailable for job %s: %s", job_id, exc)
        update_job(job_id, separation_status="failed", separation_error=str(exc))
    except Exception as exc:  # noqa: BLE001
        logger.exception("Separation failed for job %s", job_id)
        update_job(job_id, separation_status="failed", separation_error=str(exc))
