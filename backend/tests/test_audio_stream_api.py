import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api import audio_stream
from app.database import repository
from app.database.users import User
from app.utils.auth import get_current_user_allow_query

OWNER = User(id=1, username="owner", display_name="Owner", password_hash="x", created_at=0.0)
OTHER = User(id=2, username="other", display_name="Other", password_hash="x", created_at=0.0)


@pytest.fixture(autouse=True)
def isolated_jobs(monkeypatch):
    monkeypatch.setattr(repository, "_jobs", {})
    yield


def make_app(current_user):
    app = FastAPI()
    app.include_router(audio_stream.router, prefix="/api")
    app.dependency_overrides[get_current_user_allow_query] = lambda: current_user
    return TestClient(app)


class TestGetAudio:
    def test_returns_the_file_for_the_jobs_owner(self, tmp_path):
        audio_file = tmp_path / "take.wav"
        audio_file.write_bytes(b"fake wav bytes")
        repository.create_job("j1", "take.wav", str(audio_file), user_id=OWNER.id)
        client = make_app(OWNER)
        resp = client.get("/api/audio/j1")
        assert resp.status_code == 200
        assert resp.content == b"fake wav bytes"

    def test_404s_for_a_job_owned_by_someone_else(self, tmp_path):
        audio_file = tmp_path / "take.wav"
        audio_file.write_bytes(b"x")
        repository.create_job("j1", "take.wav", str(audio_file), user_id=OWNER.id)
        client = make_app(OTHER)
        resp = client.get("/api/audio/j1")
        assert resp.status_code == 404

    def test_404s_for_an_unknown_job_id(self):
        client = make_app(OWNER)
        resp = client.get("/api/audio/not-a-real-job")
        assert resp.status_code == 404


class TestGetStem:
    def test_returns_the_vocals_stem_when_available(self, tmp_path):
        vocals = tmp_path / "vocals.wav"
        vocals.write_bytes(b"vocal bytes")
        job = repository.create_job("j1", "take.wav", str(tmp_path / "take.wav"), user_id=OWNER.id)
        repository.update_job("j1", vocals_path=str(vocals))
        client = make_app(OWNER)
        resp = client.get("/api/audio/j1/stem/vocals")
        assert resp.status_code == 200
        assert resp.content == b"vocal bytes"

    def test_returns_the_accompaniment_stem_when_available(self, tmp_path):
        accompaniment = tmp_path / "accompaniment.wav"
        accompaniment.write_bytes(b"accompaniment bytes")
        repository.create_job("j1", "take.wav", str(tmp_path / "take.wav"), user_id=OWNER.id)
        repository.update_job("j1", accompaniment_path=str(accompaniment))
        client = make_app(OWNER)
        resp = client.get("/api/audio/j1/stem/accompaniment")
        assert resp.status_code == 200
        assert resp.content == b"accompaniment bytes"

    def test_400s_for_an_invalid_which_value(self, tmp_path):
        repository.create_job("j1", "take.wav", str(tmp_path / "take.wav"), user_id=OWNER.id)
        client = make_app(OWNER)
        resp = client.get("/api/audio/j1/stem/not_a_real_stem")
        assert resp.status_code == 400

    def test_404s_when_the_stem_has_not_been_separated_yet(self, tmp_path):
        repository.create_job("j1", "take.wav", str(tmp_path / "take.wav"), user_id=OWNER.id)
        client = make_app(OWNER)
        resp = client.get("/api/audio/j1/stem/vocals")
        assert resp.status_code == 404

    def test_404s_for_a_stem_request_on_someone_elses_job(self, tmp_path):
        repository.create_job("j1", "take.wav", str(tmp_path / "take.wav"), user_id=OWNER.id)
        client = make_app(OTHER)
        resp = client.get("/api/audio/j1/stem/vocals")
        assert resp.status_code == 404


class TestModelsStatus:
    def test_reports_a_type_and_trained_flag_for_every_capability(self):
        app = FastAPI()
        app.include_router(audio_stream.router, prefix="/api")
        resp = TestClient(app).get("/api/models/status")
        assert resp.status_code == 200
        body = resp.json()
        assert len(body) > 0
        for capability in body.values():
            assert "type" in capability
            assert "trained" in capability
