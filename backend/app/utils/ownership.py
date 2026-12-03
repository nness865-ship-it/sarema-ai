"""Ch.56: a job created before this account-scoping pass has user_id=None
and stays reachable by anyone holding its (unguessable) job_id, same as
before — but every job created from here on is bound to the account that
uploaded it, and only that account can read, re-analyze, correct, or stream
audio for it. 404 (not 403) on mismatch, so a wrong guess can't be used to
confirm a job_id exists at all."""

from typing import Optional

from fastapi import HTTPException

from app.database.repository import AnalysisJob


def require_own_job(job: Optional[AnalysisJob], user_id: Optional[int]) -> AnalysisJob:
    if job is None or (job.user_id is not None and job.user_id != user_id):
        raise HTTPException(status_code=404, detail="Unknown job_id")
    return job
