import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, UploadFile, File

from app.api.schemas import UploadResponse
from app.database.repository import create_job
from app.database.users import User
from app.utils.auth import get_current_user
from app.utils.config import UPLOADS_DIR
from app.utils.logging import get_logger
from app.utils.validation import ValidationError, validate_upload

router = APIRouter()
logger = get_logger(__name__)


@router.post("/upload", response_model=UploadResponse)
async def upload_audio(file: UploadFile = File(...), user: User = Depends(get_current_user)) -> UploadResponse:
    contents = await file.read()
    try:
        validate_upload(file.filename, len(contents), contents[:16])
    except ValidationError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    job_id = str(uuid.uuid4())
    ext = Path(file.filename).suffix.lower()
    dest = UPLOADS_DIR / f"{job_id}{ext}"
    with open(dest, "wb") as f:
        f.write(contents)

    create_job(job_id=job_id, filename=file.filename, file_path=str(dest), user_id=user.id)
    logger.info("Uploaded file %s -> job %s (%d bytes, account %s)", file.filename, job_id, len(contents), user.username)
    return UploadResponse(job_id=job_id, filename=file.filename)
