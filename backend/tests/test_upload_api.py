import io

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api import upload
from app.database import repository
from app.database.users import User
from app.utils.auth import get_current_user

SOME_USER = User(id=1, username="learner1", display_name="Learner", password_hash="x", created_at=0.0)


@pytest.fixture(autouse=True)
def isolated_storage(tmp_path, monkeypatch):
    monkeypatch.setattr(repository, "_jobs", {})
    monkeypatch.setattr(upload, "UPLOADS_DIR", tmp_path)
    yield


def make_client(current_user=SOME_USER):
    app = FastAPI()
    app.include_router(upload.router, prefix="/api")
    if current_user is not None:
        app.dependency_overrides[get_current_user] = lambda: current_user
    return TestClient(app)


WAV_HEADER = b"RIFF" + b"\x00" * 4 + b"WAVE" + b"\x00" * 100


class TestUploadAudio:
    def test_requires_authentication(self):
        client = make_client(current_user=None)
        resp = client.post("/api/upload", files={"file": ("take.wav", io.BytesIO(WAV_HEADER), "audio/wav")})
        assert resp.status_code == 401

    def test_accepts_a_valid_wav_and_creates_a_job(self, tmp_path):
        client = make_client()
        resp = client.post("/api/upload", files={"file": ("take.wav", io.BytesIO(WAV_HEADER), "audio/wav")})
        assert resp.status_code == 200
        body = resp.json()
        assert body["filename"] == "take.wav"
        job = repository.get_job(body["job_id"])
        assert job is not None
        assert job.user_id == SOME_USER.id

    def test_writes_the_uploaded_bytes_to_disk(self, tmp_path):
        client = make_client()
        resp = client.post("/api/upload", files={"file": ("take.wav", io.BytesIO(WAV_HEADER), "audio/wav")})
        job_id = resp.json()["job_id"]
        written = tmp_path / f"{job_id}.wav"
        assert written.exists()
        assert written.read_bytes() == WAV_HEADER

    def test_rejects_an_unsupported_extension(self):
        client = make_client()
        resp = client.post("/api/upload", files={"file": ("malware.exe", io.BytesIO(b"x" * 100), "application/octet-stream")})
        assert resp.status_code == 400

    def test_rejects_a_file_whose_bytes_dont_match_its_claimed_extension(self):
        client = make_client()
        mislabeled = b"ID3" + b"\x00" * 100  # real mp3 header, claimed as .wav
        resp = client.post("/api/upload", files={"file": ("take.wav", io.BytesIO(mislabeled), "audio/wav")})
        assert resp.status_code == 400

    def test_rejects_an_empty_file(self):
        client = make_client()
        resp = client.post("/api/upload", files={"file": ("take.wav", io.BytesIO(b""), "audio/wav")})
        assert resp.status_code == 400

    def test_does_not_create_a_job_when_validation_fails(self):
        client = make_client()
        before = len(repository._jobs)
        client.post("/api/upload", files={"file": ("malware.exe", io.BytesIO(b"x" * 100), "application/octet-stream")})
        assert len(repository._jobs) == before

    def test_each_upload_gets_a_distinct_job_id(self):
        client = make_client()
        first = client.post("/api/upload", files={"file": ("take.wav", io.BytesIO(WAV_HEADER), "audio/wav")}).json()
        second = client.post("/api/upload", files={"file": ("take.wav", io.BytesIO(WAV_HEADER), "audio/wav")}).json()
        assert first["job_id"] != second["job_id"]
