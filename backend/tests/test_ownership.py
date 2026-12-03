import pytest
from fastapi import HTTPException

from app.database.repository import AnalysisJob
from app.utils.ownership import require_own_job


def make_job(user_id):
    return AnalysisJob(job_id="j1", filename="f.wav", file_path="/tmp/f.wav", user_id=user_id)


def test_owner_can_access_their_own_job():
    job = make_job(user_id=42)
    assert require_own_job(job, 42) is job


def test_unknown_job_id_is_404():
    with pytest.raises(HTTPException) as exc:
        require_own_job(None, 42)
    assert exc.value.status_code == 404


def test_another_users_job_is_404_not_403():
    # 404, not 403: a wrong guess at someone else's job_id must not be
    # distinguishable from a job_id that doesn't exist at all.
    job = make_job(user_id=42)
    with pytest.raises(HTTPException) as exc:
        require_own_job(job, 99)
    assert exc.value.status_code == 404


def test_anonymous_caller_cannot_access_someone_elses_job():
    job = make_job(user_id=42)
    with pytest.raises(HTTPException) as exc:
        require_own_job(job, None)
    assert exc.value.status_code == 404


def test_legacy_job_with_no_owner_stays_open_to_any_caller():
    # Ch.56: jobs created before account-scoping existed have user_id=None
    # and remain reachable by anyone holding the (unguessable) job_id.
    legacy_job = make_job(user_id=None)
    assert require_own_job(legacy_job, 42) is legacy_job
    assert require_own_job(legacy_job, None) is legacy_job
