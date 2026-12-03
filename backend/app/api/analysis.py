import csv
import io
import json
import threading
from dataclasses import asdict

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse

from app.analysis.pipeline import run_analysis
from app.analysis.separation_task import run_separation
from app.audio.rhythm_detection import KNOWN_TAALS, build_matra_grid
from app.api.schemas import (
    AnalyzeRequest,
    ExportRequest,
    RagaCorrectRequest,
    ResultResponse,
    SeparateRequest,
    SeparationStatusResponse,
    StatusResponse,
    SwarCorrectRequest,
    TaalGridRequest,
    TonicCorrectRequest,
)
from app.database.repository import get_job, update_job
from app.database.users import User
from app.utils.auth import get_current_user
from app.utils.logging import get_logger
from app.utils.ownership import require_own_job

router = APIRouter()
logger = get_logger(__name__)


@router.post("/analyze", response_model=StatusResponse)
def start_analysis(req: AnalyzeRequest, user: User = Depends(get_current_user)) -> StatusResponse:
    job = require_own_job(get_job(req.job_id), user.id)

    update_job(req.job_id, status="processing", stage="queued", progress=0.0, error=None, result=None)
    thread = threading.Thread(
        target=run_analysis, args=(req.job_id, job.file_path, req.manual_tonic_hz), daemon=True
    )
    thread.start()
    return StatusResponse(job_id=req.job_id, status="processing", stage="queued", progress=0.0)


@router.get("/analyze/{job_id}/status", response_model=StatusResponse)
def get_status(job_id: str, user: User = Depends(get_current_user)) -> StatusResponse:
    job = require_own_job(get_job(job_id), user.id)
    return StatusResponse(job_id=job_id, status=job.status, stage=job.stage, progress=job.progress, error=job.error)


@router.get("/analyze/{job_id}/result", response_model=ResultResponse)
def get_result(job_id: str, user: User = Depends(get_current_user)) -> ResultResponse:
    job = require_own_job(get_job(job_id), user.id)
    return ResultResponse(job_id=job_id, status=job.status, result=job.result, error=job.error)


@router.post("/tonic/correct", response_model=StatusResponse)
def correct_tonic(req: TonicCorrectRequest, user: User = Depends(get_current_user)) -> StatusResponse:
    """Re-run the analysis pipeline with a user-supplied tonic, since
    automated Sa detection is not always reliable (octave/harmonic confusion)."""
    job = require_own_job(get_job(req.job_id), user.id)
    if req.tonic_hz <= 0:
        raise HTTPException(status_code=400, detail="tonic_hz must be positive")

    update_job(req.job_id, status="processing", stage="queued", progress=0.0, error=None, result=None)
    thread = threading.Thread(target=run_analysis, args=(req.job_id, job.file_path, req.tonic_hz), daemon=True)
    thread.start()
    return StatusResponse(job_id=req.job_id, status="processing", stage="queued", progress=0.0)


@router.post("/export")
def export_result(req: ExportRequest, user: User = Depends(get_current_user)):
    job = require_own_job(get_job(req.job_id), user.id)
    if not job.result:
        raise HTTPException(status_code=404, detail="No completed result for this job_id")

    events = job.result.get("swar_events", [])

    if req.format == "json":
        buf = io.BytesIO(json.dumps(job.result, indent=2).encode("utf-8"))
        return StreamingResponse(buf, media_type="application/json",
                                  headers={"Content-Disposition": f"attachment; filename={req.job_id}.json"})

    if req.format == "csv":
        buf = io.StringIO()
        writer = csv.DictWriter(
            buf,
            fieldnames=["swar", "sargam", "octave_label", "start_time", "end_time", "duration",
                        "mean_hz", "cents_from_sa", "deviation_cents", "confidence", "stability"],
        )
        writer.writeheader()
        for e in events:
            writer.writerow({k: e[k] for k in writer.fieldnames})
        byte_buf = io.BytesIO(buf.getvalue().encode("utf-8"))
        return StreamingResponse(byte_buf, media_type="text/csv",
                                  headers={"Content-Disposition": f"attachment; filename={req.job_id}.csv"})

    if req.format == "sargam":
        text = " ".join(f"{e['sargam']}{3 + e['octave']}" for e in events)
        buf = io.BytesIO(text.encode("utf-8"))
        return StreamingResponse(buf, media_type="text/plain",
                                  headers={"Content-Disposition": f"attachment; filename={req.job_id}.txt"})

    raise HTTPException(status_code=400, detail="format must be one of: csv, json, sargam")


@router.post("/separate", response_model=SeparationStatusResponse)
def start_separation(req: SeparateRequest, user: User = Depends(get_current_user)) -> SeparationStatusResponse:
    job = require_own_job(get_job(req.job_id), user.id)
    if job.separation_status == "processing":
        raise HTTPException(status_code=409, detail="Separation already in progress for this job")

    update_job(req.job_id, separation_status="processing", separation_error=None)
    thread = threading.Thread(target=run_separation, args=(req.job_id, job.file_path), daemon=True)
    thread.start()
    return SeparationStatusResponse(job_id=req.job_id, separation_status="processing")


@router.get("/separate/{job_id}/status", response_model=SeparationStatusResponse)
def separation_status(job_id: str, user: User = Depends(get_current_user)) -> SeparationStatusResponse:
    job = require_own_job(get_job(job_id), user.id)
    return SeparationStatusResponse(
        job_id=job_id,
        separation_status=job.separation_status,
        separation_error=job.separation_error,
        vocals_available=bool(job.vocals_path),
        accompaniment_available=bool(job.accompaniment_path),
    )


@router.get("/taals")
def list_taals():
    """Standalone taal definitions for the riyaz metronome, independent of
    any analysis job."""
    return [asdict(t) for t in KNOWN_TAALS.values()]


@router.post("/taal/grid")
def taal_grid(req: TaalGridRequest, user: User = Depends(get_current_user)):
    job = require_own_job(get_job(req.job_id), user.id)
    if not job.result:
        raise HTTPException(status_code=404, detail="No completed result for this job_id")

    rhythm = job.result.get("rhythm")
    beat_times = rhythm["beat_times"] if rhythm else []
    duration = job.result["audio"]["duration_seconds"]
    try:
        grid = build_matra_grid(req.taal_name, beat_times, req.sam_time, duration)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return grid


@router.post("/raga/correct")
def correct_raga(req: RagaCorrectRequest, user: User = Depends(get_current_user)):
    job = require_own_job(get_job(req.job_id), user.id)
    job.feedback.append({"type": "raga_correction", "raga_name": req.raga_name, "note": req.note})
    update_job(req.job_id, feedback=job.feedback)
    logger.info("Raga feedback recorded for job %s: %s", req.job_id, req.raga_name)
    return {"status": "recorded"}


@router.post("/swar/correct")
def correct_swar(req: SwarCorrectRequest, user: User = Depends(get_current_user)):
    """Ch.38: lets a learner correct a detected note. Stored as feedback on
    the job (same mechanism as raga corrections) rather than mutating the
    original detection, and kept even if the job is re-analyzed (manual
    tonic correction re-runs the pipeline but never clears job.feedback) -
    the point is the learner's correction survives, not that the detector
    silently "learns" from one person's single correction."""
    job = require_own_job(get_job(req.job_id), user.id)
    job.feedback = [f for f in job.feedback if not (f.get("type") == "swar_correction" and f.get("event_index") == req.event_index)]
    job.feedback.append({"type": "swar_correction", "event_index": req.event_index, "corrected_short": req.corrected_short, "note": req.note})
    update_job(req.job_id, feedback=job.feedback)
    logger.info("Swar correction recorded for job %s event %d: %s", req.job_id, req.event_index, req.corrected_short)
    return {"status": "recorded"}


@router.get("/corrections")
def get_corrections(job_id: str, user: User = Depends(get_current_user)):
    job = require_own_job(get_job(job_id), user.id)
    return {"feedback": job.feedback}
