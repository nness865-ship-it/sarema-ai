"""Password hashing, JWT issuing/verification, and the current-user
dependency other routers will use to require a logged-in learner."""

import time

import bcrypt
import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.database.users import User, get_user_by_id
from app.utils.config import JWT_ALGORITHM, JWT_EXPIRES_DAYS, JWT_SECRET

_bearer = HTTPBearer(auto_error=False)


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(password: str, password_hash: str) -> bool:
    return bcrypt.checkpw(password.encode("utf-8"), password_hash.encode("utf-8"))


def create_access_token(user_id: int) -> str:
    payload = {"sub": str(user_id), "exp": time.time() + JWT_EXPIRES_DAYS * 86400}
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)


def decode_access_token(token: str) -> int:
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        return int(payload["sub"])
    except (jwt.PyJWTError, KeyError, ValueError) as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired session.") from exc


def get_current_user(creds: HTTPAuthorizationCredentials | None = Depends(_bearer)) -> User:
    if creds is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Not logged in.")
    user_id = decode_access_token(creds.credentials)
    user = get_user_by_id(user_id)
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Account no longer exists.")
    return user


def get_optional_user(creds: HTTPAuthorizationCredentials | None = Depends(_bearer)) -> User | None:
    """For routes that work either logged in or anonymous (nothing existing
    is forced to require login in this pass — see the chat reply)."""
    if creds is None:
        return None
    try:
        return get_current_user(creds)
    except HTTPException:
        return None


def get_current_user_allow_query(
    creds: HTTPAuthorizationCredentials | None = Depends(_bearer),
    token: str | None = None,
) -> User:
    """Same ownership check as get_current_user, but also accepts the token
    as a `?token=` query param — for the handful of endpoints a plain
    <audio>/<img> tag loads directly, which can't set an Authorization header."""
    raw = creds.credentials if creds is not None else token
    if not raw:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Not logged in.")
    user_id = decode_access_token(raw)
    user = get_user_by_id(user_id)
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Account no longer exists.")
    return user
