from typing import Any, Optional

from pydantic import BaseModel


class UploadResponse(BaseModel):
    job_id: str
    filename: str
    duration_hint: Optional[float] = None


class AnalyzeRequest(BaseModel):
    job_id: str
    manual_tonic_hz: Optional[float] = None


class StatusResponse(BaseModel):
    job_id: str
    status: str
    stage: str
    progress: float
    error: Optional[str] = None


class ResultResponse(BaseModel):
    job_id: str
    status: str
    result: Optional[dict[str, Any]] = None
    error: Optional[str] = None


class TonicCorrectRequest(BaseModel):
    job_id: str
    tonic_hz: float


class ExportRequest(BaseModel):
    job_id: str
    format: str  # "csv" | "json" | "sargam"


class SeparateRequest(BaseModel):
    job_id: str


class SeparationStatusResponse(BaseModel):
    job_id: str
    separation_status: str
    separation_error: Optional[str] = None
    vocals_available: bool = False
    accompaniment_available: bool = False


class TaalGridRequest(BaseModel):
    job_id: str
    taal_name: str
    sam_time: float


class RagaCorrectRequest(BaseModel):
    job_id: str
    raga_name: str
    note: Optional[str] = None


class SwarCorrectRequest(BaseModel):
    job_id: str
    event_index: int
    corrected_short: str
    note: Optional[str] = None
