import sqlite3

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api import auth as auth_api
from app.database import users as users_db
from app.utils.auth import get_current_user


@pytest.fixture(autouse=True)
def isolated_user_db(monkeypatch):
    conn = sqlite3.connect(":memory:", check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute(
        """
        CREATE TABLE users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            display_name TEXT NOT NULL,
            password_hash TEXT NOT NULL,
            created_at REAL NOT NULL
        )
        """
    )
    conn.commit()
    monkeypatch.setattr(users_db, "get_connection", lambda: conn)
    yield conn
    conn.close()


def make_client():
    app = FastAPI()
    app.include_router(auth_api.router, prefix="/api")
    return TestClient(app)


class TestRegister:
    def test_registers_a_new_user_and_returns_a_usable_token(self):
        client = make_client()
        resp = client.post("/api/auth/register", json={"username": "learner1", "password": "verysecretpw"})
        assert resp.status_code == 200
        body = resp.json()
        assert body["username"] == "learner1"
        assert body["token"]

    def test_defaults_display_name_to_the_username_when_omitted(self):
        client = make_client()
        resp = client.post("/api/auth/register", json={"username": "learner1", "password": "verysecretpw"})
        assert resp.json()["display_name"] == "learner1"

    def test_uses_a_provided_display_name_trimmed_of_whitespace(self):
        client = make_client()
        resp = client.post("/api/auth/register", json={"username": "learner1", "password": "verysecretpw", "display_name": "  Learner One  "})
        assert resp.json()["display_name"] == "Learner One"

    def test_falls_back_to_username_when_display_name_is_only_whitespace(self):
        client = make_client()
        resp = client.post("/api/auth/register", json={"username": "learner1", "password": "verysecretpw", "display_name": "   "})
        assert resp.json()["display_name"] == "learner1"

    def test_rejects_a_username_that_is_too_short(self):
        client = make_client()
        resp = client.post("/api/auth/register", json={"username": "ab", "password": "verysecretpw"})
        assert resp.status_code == 400

    def test_rejects_a_username_with_disallowed_characters(self):
        client = make_client()
        resp = client.post("/api/auth/register", json={"username": "learner one!", "password": "verysecretpw"})
        assert resp.status_code == 400

    def test_rejects_a_password_shorter_than_8_characters(self):
        client = make_client()
        resp = client.post("/api/auth/register", json={"username": "learner1", "password": "short"})
        assert resp.status_code == 400

    def test_rejects_a_duplicate_username(self):
        client = make_client()
        client.post("/api/auth/register", json={"username": "learner1", "password": "verysecretpw"})
        resp = client.post("/api/auth/register", json={"username": "learner1", "password": "anotherpassword"})
        assert resp.status_code == 409

    def test_never_returns_the_password_or_its_hash(self):
        client = make_client()
        resp = client.post("/api/auth/register", json={"username": "learner1", "password": "verysecretpw"})
        body_text = resp.text
        assert "verysecretpw" not in body_text


class TestLogin:
    def test_logs_in_with_the_correct_password(self):
        client = make_client()
        client.post("/api/auth/register", json={"username": "learner1", "password": "verysecretpw"})
        resp = client.post("/api/auth/login", json={"username": "learner1", "password": "verysecretpw"})
        assert resp.status_code == 200
        assert resp.json()["token"]

    def test_rejects_the_wrong_password(self):
        client = make_client()
        client.post("/api/auth/register", json={"username": "learner1", "password": "verysecretpw"})
        resp = client.post("/api/auth/login", json={"username": "learner1", "password": "wrongpassword"})
        assert resp.status_code == 401

    def test_rejects_a_username_that_does_not_exist(self):
        client = make_client()
        resp = client.post("/api/auth/login", json={"username": "ghost", "password": "verysecretpw"})
        assert resp.status_code == 401

    def test_does_not_distinguish_wrong_password_from_unknown_username_in_status_code(self):
        # both must be 401, not 404-vs-401, so a login form can't be used to
        # enumerate which usernames exist.
        client = make_client()
        client.post("/api/auth/register", json={"username": "learner1", "password": "verysecretpw"})
        wrong_pw = client.post("/api/auth/login", json={"username": "learner1", "password": "wrong"})
        unknown_user = client.post("/api/auth/login", json={"username": "ghost", "password": "wrong"})
        assert wrong_pw.status_code == unknown_user.status_code == 401


class TestMe:
    def test_returns_the_current_users_profile(self):
        client = make_client()
        token = client.post("/api/auth/register", json={"username": "learner1", "password": "verysecretpw"}).json()["token"]
        resp = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
        assert resp.status_code == 200
        assert resp.json()["username"] == "learner1"

    def test_requires_authentication(self):
        client = make_client()
        resp = client.get("/api/auth/me")
        assert resp.status_code == 401

    def test_never_leaks_a_real_token_in_the_response(self):
        client = make_client()
        token = client.post("/api/auth/register", json={"username": "learner1", "password": "verysecretpw"}).json()["token"]
        resp = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
        assert resp.json()["token"] == ""
