from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse

from app.database.repository import get_job
from app.database.users import User
from app.utils.auth import get_current_user_allow_query
from app.utils.ownership import require_own_job

router = APIRouter()


@router.get("/audio/{job_id}")
def get_audio(job_id: str, user: User = Depends(get_current_user_allow_query)):
    job = require_own_job(get_job(job_id), user.id)
    return FileResponse(job.file_path)


@router.get("/audio/{job_id}/stem/{which}")
def get_stem(job_id: str, which: str, user: User = Depends(get_current_user_allow_query)):
    job = require_own_job(get_job(job_id), user.id)
    path = job.vocals_path if which == "vocals" else job.accompaniment_path if which == "accompaniment" else None
    if which not in ("vocals", "accompaniment"):
        raise HTTPException(status_code=400, detail="which must be 'vocals' or 'accompaniment'")
    if not path:
        raise HTTPException(status_code=404, detail=f"{which} stem not available — run /api/separate first")
    return FileResponse(path)


@router.get("/models/status")
def models_status():
    """Reports which analysis capabilities are backed by real trained models
    vs. DSP heuristics vs. not yet implemented, per project disclosure rules."""
    return {
        "tonic_detection": {"type": "heuristic", "trained": False},
        "pitch_tracking": {"type": "dsp", "trained": False, "method": "pYIN"},
        "swar_transcription": {"type": "heuristic-segmentation", "trained": False},
        "source_separation": {"type": "unavailable", "trained": False},
        "raga_identification": {"type": "unavailable", "trained": False},
        "taan_detection": {"type": "unavailable", "trained": False},
        "taal_analysis": {"type": "unavailable", "trained": False},
    }
