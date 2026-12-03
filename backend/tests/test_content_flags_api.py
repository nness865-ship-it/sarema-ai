import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api import content_flags
from app.database import corrections_store as store
from app.database.users import User
from app.utils.auth import get_current_user


def make_app(current_user=None):
    app = FastAPI()
    app.include_router(content_flags.router, prefix="/api")
    if current_user is not None:
        app.dependency_overrides[get_current_user] = lambda: current_user
    return app


SOME_USER = User(id=1, username="learner1", display_name="Learner", password_hash="x", created_at=0.0)


@pytest.fixture(autouse=True)
def isolated_storage(tmp_path, monkeypatch):
    monkeypatch.setattr(store, "_PATH", tmp_path / "content_flags.json")
    yield


class TestFlagContent:
    def test_requires_authentication(self):
        app = make_app()  # no override -> real get_current_user, no creds
        client = TestClient(app)
        resp = client.post("/api/content/flags", json={"content_type": "raga", "content_id": "Yaman", "note": "x"})
        assert resp.status_code == 401

    def test_records_a_valid_flag_and_returns_its_id(self):
        app = make_app(SOME_USER)
        client = TestClient(app)
        resp = client.post("/api/content/flags", json={"content_type": "raga", "content_id": "Yaman", "note": "aroh looks wrong"})
        assert resp.status_code == 200
        body = resp.json()
        assert body["status"] == "recorded"
        assert body["id"]

    def test_rejects_an_invalid_content_type(self):
        app = make_app(SOME_USER)
        client = TestClient(app)
        resp = client.post("/api/content/flags", json={"content_type": "not_a_real_type", "content_id": "Yaman", "note": "x"})
        assert resp.status_code == 400

    def test_rejects_an_empty_note(self):
        app = make_app(SOME_USER)
        client = TestClient(app)
        resp = client.post("/api/content/flags", json={"content_type": "raga", "content_id": "Yaman", "note": "   "})
        assert resp.status_code == 400

    def test_strips_whitespace_from_the_note_before_storing(self):
        app = make_app(SOME_USER)
        client = TestClient(app)
        client.post("/api/content/flags", json={"content_type": "raga", "content_id": "Yaman", "note": "  trailing spaces  "})
        flags = store.list_flags()
        assert flags[0]["note"] == "trailing spaces"

    def test_records_the_authenticated_users_username_as_submitter(self):
        app = make_app(SOME_USER)
        client = TestClient(app)
        client.post("/api/content/flags", json={"content_type": "raga", "content_id": "Yaman", "note": "x"})
        flags = store.list_flags()
        assert flags[0]["submitted_by"] == "learner1"


class TestGetFlags:
    def test_requires_authentication(self):
        app = make_app()
        client = TestClient(app)
        resp = client.get("/api/content/flags")
        assert resp.status_code == 401

    def test_returns_all_flags_when_authenticated(self):
        app = make_app(SOME_USER)
        client = TestClient(app)
        client.post("/api/content/flags", json={"content_type": "raga", "content_id": "Yaman", "note": "a"})
        client.post("/api/content/flags", json={"content_type": "taal", "content_id": "Teentaal", "note": "b"})
        resp = client.get("/api/content/flags")
        assert len(resp.json()["flags"]) == 2

    def test_filters_by_content_type_query_param(self):
        app = make_app(SOME_USER)
        client = TestClient(app)
        client.post("/api/content/flags", json={"content_type": "raga", "content_id": "Yaman", "note": "a"})
        client.post("/api/content/flags", json={"content_type": "taal", "content_id": "Teentaal", "note": "b"})
        resp = client.get("/api/content/flags", params={"content_type": "taal"})
        flags = resp.json()["flags"]
        assert len(flags) == 1
        assert flags[0]["content_type"] == "taal"
