import time

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api import analysis as analysis_api
from app.database import repository
from app.database.users import User
from app.utils.auth import get_current_user

OWNER = User(id=1, username="owner", display_name="Owner", password_hash="x", created_at=0.0)
OTHER = User(id=2, username="other", display_name="Other", password_hash="x", created_at=0.0)


@pytest.fixture(autouse=True)
def isolated_jobs(monkeypatch):
    monkeypatch.setattr(repository, "_jobs", {})
    # never actually spawn real analysis/separation work in these tests
    monkeypatch.setattr(analysis_api, "run_analysis", lambda *a, **k: None)
    monkeypatch.setattr(analysis_api, "run_separation", lambda *a, **k: None)
    yield


def make_client(current_user=OWNER):
    app = FastAPI()
    app.include_router(analysis_api.router, prefix="/api")
    if current_user is not None:
        app.dependency_overrides[get_current_user] = lambda: current_user
    return TestClient(app)


SAMPLE_EVENTS = [
    {
        "swar": "Sa", "sargam": "Sa", "octave_label": "madhya", "start_time": 0.0, "end_time": 1.0,
        "duration": 1.0, "mean_hz": 261.6, "cents_from_sa": 0.0, "deviation_cents": 0.0,
        "confidence": 1.0, "stability": "stable",
    },
]


class TestExportResult:
    def test_requires_ownership(self):
        repository.create_job("j1", "a.wav", "/tmp/a.wav", user_id=OWNER.id)
        repository.update_job("j1", result={"swar_events": SAMPLE_EVENTS})
        client = make_client(OTHER)
        resp = client.post("/api/export", json={"job_id": "j1", "format": "json"})
        assert resp.status_code == 404

    def test_404s_when_the_job_has_no_result_yet(self):
        repository.create_job("j1", "a.wav", "/tmp/a.wav", user_id=OWNER.id)
        client = make_client()
        resp = client.post("/api/export", json={"job_id": "j1", "format": "json"})
        assert resp.status_code == 404

    def test_exports_json(self):
        repository.create_job("j1", "a.wav", "/tmp/a.wav", user_id=OWNER.id)
        repository.update_job("j1", result={"swar_events": SAMPLE_EVENTS})
        client = make_client()
        resp = client.post("/api/export", json={"job_id": "j1", "format": "json"})
        assert resp.status_code == 200
        assert resp.headers["content-type"].startswith("application/json")
        assert b"swar_events" in resp.content

    def test_exports_csv_with_a_row_per_event(self):
        repository.create_job("j1", "a.wav", "/tmp/a.wav", user_id=OWNER.id)
        repository.update_job("j1", result={"swar_events": SAMPLE_EVENTS})
        client = make_client()
        resp = client.post("/api/export", json={"job_id": "j1", "format": "csv"})
        assert resp.status_code == 200
        lines = resp.content.decode().strip().splitlines()
        assert len(lines) == 2  # header + 1 event
        assert "Sa" in lines[1]

    def test_exports_sargam_text_with_octave_offset(self):
        repository.create_job("j1", "a.wav", "/tmp/a.wav", user_id=OWNER.id)
        repository.update_job("j1", result={"swar_events": [{**SAMPLE_EVENTS[0], "octave": 1}]})
        client = make_client()
        resp = client.post("/api/export", json={"job_id": "j1", "format": "sargam"})
        assert resp.text == "Sa4"  # 3 + octave(1)

    def test_rejects_an_unsupported_format(self):
        repository.create_job("j1", "a.wav", "/tmp/a.wav", user_id=OWNER.id)
        repository.update_job("j1", result={"swar_events": SAMPLE_EVENTS})
        client = make_client()
        resp = client.post("/api/export", json={"job_id": "j1", "format": "xml"})
        assert resp.status_code == 400


class TestTaals:
    def test_lists_known_taals_with_no_auth_required(self):
        app = FastAPI()
        app.include_router(analysis_api.router, prefix="/api")
        resp = TestClient(app).get("/api/taals")
        assert resp.status_code == 200
        assert len(resp.json()) > 0


class TestTaalGrid:
    def test_requires_a_completed_result(self):
        repository.create_job("j1", "a.wav", "/tmp/a.wav", user_id=OWNER.id)
        client = make_client()
        resp = client.post("/api/taal/grid", json={"job_id": "j1", "taal_name": "Teentaal", "sam_time": 0.0})
        assert resp.status_code == 404

    def test_400s_for_an_unknown_taal_name(self):
        repository.create_job("j1", "a.wav", "/tmp/a.wav", user_id=OWNER.id)
        repository.update_job("j1", result={"rhythm": {"beat_times": [0.0, 0.5, 1.0]}, "audio": {"duration_seconds": 10.0}})
        client = make_client()
        resp = client.post("/api/taal/grid", json={"job_id": "j1", "taal_name": "NotARealTaal", "sam_time": 0.0})
        assert resp.status_code == 400

    def test_builds_a_grid_for_a_known_taal(self):
        repository.create_job("j1", "a.wav", "/tmp/a.wav", user_id=OWNER.id)
        repository.update_job("j1", result={"rhythm": {"beat_times": [0.0, 0.5, 1.0, 1.5]}, "audio": {"duration_seconds": 10.0}})
        client = make_client()
        resp = client.post("/api/taal/grid", json={"job_id": "j1", "taal_name": "Teentaal", "sam_time": 0.0})
        assert resp.status_code == 200

    def test_treats_a_missing_rhythm_section_as_no_beats_rather_than_crashing(self):
        repository.create_job("j1", "a.wav", "/tmp/a.wav", user_id=OWNER.id)
        repository.update_job("j1", result={"rhythm": None, "audio": {"duration_seconds": 10.0}})
        client = make_client()
        resp = client.post("/api/taal/grid", json={"job_id": "j1", "taal_name": "Teentaal", "sam_time": 0.0})
        assert resp.status_code == 200


class TestCorrections:
    def test_raga_correction_is_recorded_and_retrievable(self):
        repository.create_job("j1", "a.wav", "/tmp/a.wav", user_id=OWNER.id)
        client = make_client()
        resp = client.post("/api/raga/correct", json={"job_id": "j1", "raga_name": "Yaman", "note": "actually Yaman"})
        assert resp.status_code == 200
        feedback = client.get("/api/corrections", params={"job_id": "j1"}).json()["feedback"]
        assert feedback[0]["type"] == "raga_correction"
        assert feedback[0]["raga_name"] == "Yaman"

    def test_swar_correction_is_recorded(self):
        repository.create_job("j1", "a.wav", "/tmp/a.wav", user_id=OWNER.id)
        client = make_client()
        client.post("/api/swar/correct", json={"job_id": "j1", "event_index": 2, "corrected_short": "Re"})
        feedback = client.get("/api/corrections", params={"job_id": "j1"}).json()["feedback"]
        assert feedback[0]["event_index"] == 2
        assert feedback[0]["corrected_short"] == "Re"

    def test_a_second_correction_for_the_same_event_index_replaces_the_first_rather_than_duplicating(self):
        repository.create_job("j1", "a.wav", "/tmp/a.wav", user_id=OWNER.id)
        client = make_client()
        client.post("/api/swar/correct", json={"job_id": "j1", "event_index": 2, "corrected_short": "Re"})
        client.post("/api/swar/correct", json={"job_id": "j1", "event_index": 2, "corrected_short": "Ga"})
        feedback = client.get("/api/corrections", params={"job_id": "j1"}).json()["feedback"]
        swar_corrections = [f for f in feedback if f["type"] == "swar_correction" and f["event_index"] == 2]
        assert len(swar_corrections) == 1
        assert swar_corrections[0]["corrected_short"] == "Ga"

    def test_corrections_for_different_event_indices_both_persist(self):
        repository.create_job("j1", "a.wav", "/tmp/a.wav", user_id=OWNER.id)
        client = make_client()
        client.post("/api/swar/correct", json={"job_id": "j1", "event_index": 1, "corrected_short": "Re"})
        client.post("/api/swar/correct", json={"job_id": "j1", "event_index": 2, "corrected_short": "Ga"})
        feedback = client.get("/api/corrections", params={"job_id": "j1"}).json()["feedback"]
        assert len(feedback) == 2

    def test_corrections_require_ownership(self):
        repository.create_job("j1", "a.wav", "/tmp/a.wav", user_id=OWNER.id)
        client = make_client(OTHER)
        resp = client.get("/api/corrections", params={"job_id": "j1"})
        assert resp.status_code == 404


class TestStartSeparation:
    def test_returns_409_when_separation_is_already_in_progress(self):
        repository.create_job("j1", "a.wav", "/tmp/a.wav", user_id=OWNER.id)
        repository.update_job("j1", separation_status="processing")
        client = make_client()
        resp = client.post("/api/separate", json={"job_id": "j1"})
        assert resp.status_code == 409

    def test_starts_separation_and_returns_processing_status(self):
        repository.create_job("j1", "a.wav", "/tmp/a.wav", user_id=OWNER.id)
        client = make_client()
        resp = client.post("/api/separate", json={"job_id": "j1"})
        assert resp.status_code == 200
        assert resp.json()["separation_status"] == "processing"
        time.sleep(0.05)  # let the (no-op) background thread finish
