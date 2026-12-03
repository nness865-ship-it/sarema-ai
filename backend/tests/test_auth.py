import time

import jwt
import pytest
from fastapi import HTTPException
from fastapi.security import HTTPAuthorizationCredentials

from app.utils import auth
from app.utils.config import JWT_ALGORITHM, JWT_SECRET


def make_user(user_id=1):
    from app.database.users import User

    return User(id=user_id, username="learner", display_name="Learner", password_hash="x", created_at=0.0)


def creds(token: str) -> HTTPAuthorizationCredentials:
    return HTTPAuthorizationCredentials(scheme="Bearer", credentials=token)


class TestPasswordHashing:
    def test_a_hashed_password_verifies_against_the_original(self):
        hashed = auth.hash_password("correct horse battery staple")
        assert auth.verify_password("correct horse battery staple", hashed)

    def test_a_wrong_password_does_not_verify(self):
        hashed = auth.hash_password("correct horse battery staple")
        assert not auth.verify_password("wrong password", hashed)

    def test_the_stored_hash_never_contains_the_plaintext_password(self):
        hashed = auth.hash_password("correct horse battery staple")
        assert "correct horse battery staple" not in hashed

    def test_hashing_the_same_password_twice_produces_different_hashes(self):
        # bcrypt salts each hash independently
        assert auth.hash_password("same password") != auth.hash_password("same password")


class TestAccessTokens:
    def test_a_created_token_decodes_back_to_the_same_user_id(self):
        token = auth.create_access_token(user_id=42)
        assert auth.decode_access_token(token) == 42

    def test_an_expired_token_is_rejected(self):
        payload = {"sub": "42", "exp": time.time() - 10}
        expired_token = jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)
        with pytest.raises(HTTPException) as exc:
            auth.decode_access_token(expired_token)
        assert exc.value.status_code == 401

    def test_a_token_signed_with_the_wrong_secret_is_rejected(self):
        payload = {"sub": "42", "exp": time.time() + 3600}
        forged_token = jwt.encode(payload, "a different secret entirely", algorithm=JWT_ALGORITHM)
        with pytest.raises(HTTPException) as exc:
            auth.decode_access_token(forged_token)
        assert exc.value.status_code == 401

    def test_garbage_input_is_rejected_rather_than_crashing(self):
        with pytest.raises(HTTPException) as exc:
            auth.decode_access_token("not.a.jwt")
        assert exc.value.status_code == 401

    def test_a_token_missing_the_sub_claim_is_rejected(self):
        payload = {"exp": time.time() + 3600}
        token = jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)
        with pytest.raises(HTTPException) as exc:
            auth.decode_access_token(token)
        assert exc.value.status_code == 401


class TestGetCurrentUser:
    def test_returns_the_user_for_a_valid_token(self, monkeypatch):
        user = make_user(7)
        monkeypatch.setattr(auth, "get_user_by_id", lambda uid: user if uid == 7 else None)
        token = auth.create_access_token(user_id=7)
        assert auth.get_current_user(creds(token)) is user

    def test_raises_401_when_no_credentials_are_supplied(self):
        with pytest.raises(HTTPException) as exc:
            auth.get_current_user(None)
        assert exc.value.status_code == 401

    def test_raises_401_when_the_token_is_valid_but_the_account_no_longer_exists(self, monkeypatch):
        monkeypatch.setattr(auth, "get_user_by_id", lambda uid: None)
        token = auth.create_access_token(user_id=999)
        with pytest.raises(HTTPException) as exc:
            auth.get_current_user(creds(token))
        assert exc.value.status_code == 401


class TestGetOptionalUser:
    def test_returns_the_user_when_credentials_are_valid(self, monkeypatch):
        user = make_user(7)
        monkeypatch.setattr(auth, "get_user_by_id", lambda uid: user if uid == 7 else None)
        token = auth.create_access_token(user_id=7)
        assert auth.get_optional_user(creds(token)) is user

    def test_returns_none_when_no_credentials_are_supplied(self):
        assert auth.get_optional_user(None) is None

    def test_returns_none_rather_than_raising_for_an_invalid_token(self):
        assert auth.get_optional_user(creds("not.a.jwt")) is None


class TestGetCurrentUserAllowQuery:
    def test_accepts_a_bearer_token_in_the_authorization_header(self, monkeypatch):
        user = make_user(7)
        monkeypatch.setattr(auth, "get_user_by_id", lambda uid: user if uid == 7 else None)
        token = auth.create_access_token(user_id=7)
        assert auth.get_current_user_allow_query(creds(token), None) is user

    def test_accepts_a_token_passed_as_a_query_parameter(self, monkeypatch):
        user = make_user(7)
        monkeypatch.setattr(auth, "get_user_by_id", lambda uid: user if uid == 7 else None)
        token = auth.create_access_token(user_id=7)
        assert auth.get_current_user_allow_query(None, token) is user

    def test_the_header_takes_precedence_over_the_query_param_when_both_are_present(self, monkeypatch):
        user7 = make_user(7)
        user8 = make_user(8)
        monkeypatch.setattr(auth, "get_user_by_id", lambda uid: {7: user7, 8: user8}.get(uid))
        header_token = auth.create_access_token(user_id=7)
        query_token = auth.create_access_token(user_id=8)
        assert auth.get_current_user_allow_query(creds(header_token), query_token) is user7

    def test_raises_401_when_neither_header_nor_query_token_is_supplied(self):
        with pytest.raises(HTTPException) as exc:
            auth.get_current_user_allow_query(None, None)
        assert exc.value.status_code == 401
