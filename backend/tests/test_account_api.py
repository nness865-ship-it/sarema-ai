import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api import account
from app.database import repository
from app.database.users import User
from app.utils.auth import get_current_user

SOME_USER = User(id=1, username="learner1", display_name="Learner", password_hash="x", created_at=0.0)
OTHER_USER = User(id=2, username="learner2", display_name="Other", password_hash="x", created_at=0.0)


@pytest.fixture(autouse=True)
def isolated_jobs(tmp_path, monkeypatch):
    # jobs live in an in-process dict plus a JSON mirror in RESULTS_DIR;
    # redirect both so tests never touch real job state or real files.
    monkeypatch.setattr(repository, "_jobs", {})
    monkeypatch.setattr(repository, "RESULTS_DIR", tmp_path)
    yield


def make_app(current_user=SOME_USER):
    app = FastAPI()
    app.include_router(account.router, prefix="/api")
    if current_user is not None:
        app.dependency_overrides[get_current_user] = lambda: current_user
    return app


class TestListMyJobs:
    def test_requires_authentication(self):
        app = make_app(current_user=None)
        resp = TestClient(app).get("/api/account/jobs")
        assert resp.status_code == 401

    def test_only_returns_jobs_owned_by_the_current_user(self):
        repository.create_job("j1", "a.wav", "/tmp/a.wav", user_id=SOME_USER.id)
        repository.create_job("j2", "b.wav", "/tmp/b.wav", user_id=OTHER_USER.id)
        app = make_app(SOME_USER)
        resp = TestClient(app).get("/api/account/jobs")
        job_ids = [j["job_id"] for j in resp.json()["jobs"]]
        assert job_ids == ["j1"]

    def test_returns_jobs_newest_first(self):
        import time

        repository.create_job("old", "a.wav", "/tmp/a.wav", user_id=SOME_USER.id)
        time.sleep(0.01)
        repository.create_job("new", "b.wav", "/tmp/b.wav", user_id=SOME_USER.id)
        app = make_app(SOME_USER)
        resp = TestClient(app).get("/api/account/jobs")
        job_ids = [j["job_id"] for j in resp.json()["jobs"]]
        assert job_ids == ["new", "old"]

    def test_extracts_the_top_raga_candidate_when_a_result_exists(self):
        job = repository.create_job("j1", "a.wav", "/tmp/a.wav", user_id=SOME_USER.id)
        repository.update_job("j1", result={"raga_candidates": [{"raga": "Yaman"}, {"raga": "Bhupali"}]})
        app = make_app(SOME_USER)
        resp = TestClient(app).get("/api/account/jobs")
        assert resp.json()["jobs"][0]["raga"] == "Yaman"

    def test_raga_is_none_when_there_is_no_result_yet(self):
        repository.create_job("j1", "a.wav", "/tmp/a.wav", user_id=SOME_USER.id)
        app = make_app(SOME_USER)
        resp = TestClient(app).get("/api/account/jobs")
        assert resp.json()["jobs"][0]["raga"] is None

    def test_reports_the_total_count_separately_from_the_capped_list(self):
        for i in range(25):
            repository.create_job(f"j{i}", "a.wav", "/tmp/a.wav", user_id=SOME_USER.id)
        app = make_app(SOME_USER)
        resp = TestClient(app).get("/api/account/jobs")
        body = resp.json()
        assert len(body["jobs"]) == 20
        assert body["total"] == 25


class TestExportAccount:
    def test_requires_authentication(self):
        app = make_app(current_user=None)
        resp = TestClient(app).get("/api/account/export")
        assert resp.status_code == 401

    def test_includes_account_info_and_every_job_regardless_of_the_20_item_cap(self):
        for i in range(22):
            repository.create_job(f"j{i}", "a.wav", "/tmp/a.wav", user_id=SOME_USER.id)
        app = make_app(SOME_USER)
        resp = TestClient(app).get("/api/account/export")
        body = resp.json()
        assert body["account"]["username"] == "learner1"
        assert len(body["analysis_jobs"]) == 22

    def test_only_includes_the_current_users_jobs(self):
        repository.create_job("mine", "a.wav", "/tmp/a.wav", user_id=SOME_USER.id)
        repository.create_job("theirs", "b.wav", "/tmp/b.wav", user_id=OTHER_USER.id)
        app = make_app(SOME_USER)
        resp = TestClient(app).get("/api/account/export")
        job_ids = [j["job_id"] for j in resp.json()["analysis_jobs"]]
        assert job_ids == ["mine"]


class TestDeleteAccount:
    def test_requires_authentication(self):
        app = make_app(current_user=None)
        resp = TestClient(app).delete("/api/account")
        assert resp.status_code == 401

    def test_removes_every_job_owned_by_the_user_and_reports_the_count(self, monkeypatch):
        import app.api.account as account_module

        deleted_user_ids = []
        monkeypatch.setattr(account_module, "delete_user", lambda uid: deleted_user_ids.append(uid))

        repository.create_job("mine1", "a.wav", "/tmp/a.wav", user_id=SOME_USER.id)
        repository.create_job("mine2", "b.wav", "/tmp/b.wav", user_id=SOME_USER.id)
        repository.create_job("theirs", "c.wav", "/tmp/c.wav", user_id=OTHER_USER.id)

        app = make_app(SOME_USER)
        resp = TestClient(app).delete("/api/account")

        assert resp.status_code == 200
        assert resp.json()["jobs_removed"] == 2
        assert deleted_user_ids == [SOME_USER.id]
        assert repository.get_job("mine1") is None
        assert repository.get_job("mine2") is None
        assert repository.get_job("theirs") is not None

    def test_deletes_real_files_on_disk_tied_to_the_users_jobs(self, tmp_path, monkeypatch):
        import app.api.account as account_module

        monkeypatch.setattr(account_module, "delete_user", lambda uid: None)

        audio_file = tmp_path / "upload.wav"
        audio_file.write_bytes(b"fake audio")
        repository.create_job("j1", "upload.wav", str(audio_file), user_id=SOME_USER.id)

        app = make_app(SOME_USER)
        resp = TestClient(app).delete("/api/account")

        assert resp.json()["files_removed"] == 1
        assert not audio_file.exists()

    def test_does_not_crash_when_a_jobs_file_is_already_missing(self, monkeypatch):
        import app.api.account as account_module

        monkeypatch.setattr(account_module, "delete_user", lambda uid: None)
        repository.create_job("j1", "gone.wav", "/tmp/definitely_does_not_exist_12345.wav", user_id=SOME_USER.id)

        app = make_app(SOME_USER)
        resp = TestClient(app).delete("/api/account")

        assert resp.status_code == 200
        assert resp.json()["files_removed"] == 0
