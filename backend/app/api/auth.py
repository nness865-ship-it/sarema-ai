import re

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from app.database.users import User, create_user, get_user_by_username
from app.utils.auth import create_access_token, get_current_user, hash_password, verify_password

router = APIRouter()

_USERNAME_RE = re.compile(r"^[a-zA-Z0-9_.]{3,32}$")


class RegisterRequest(BaseModel):
    username: str
    password: str
    display_name: str | None = None


class LoginRequest(BaseModel):
    username: str
    password: str


class AuthResponse(BaseModel):
    token: str
    username: str
    display_name: str


def _user_response(user: User, token: str) -> AuthResponse:
    return AuthResponse(token=token, username=user.username, display_name=user.display_name)


@router.post("/auth/register", response_model=AuthResponse)
def register(req: RegisterRequest):
    if not _USERNAME_RE.match(req.username):
        raise HTTPException(status_code=400, detail="Username must be 3-32 characters: letters, numbers, underscore or dot only.")
    if len(req.password) < 8:
        raise HTTPException(status_code=400, detail="Password must be at least 8 characters.")
    if get_user_by_username(req.username):
        raise HTTPException(status_code=409, detail="That username is already taken.")
    user = create_user(
        username=req.username,
        display_name=(req.display_name or req.username).strip() or req.username,
        password_hash=hash_password(req.password),
    )
    return _user_response(user, create_access_token(user.id))


@router.post("/auth/login", response_model=AuthResponse)
def login(req: LoginRequest):
    user = get_user_by_username(req.username)
    if not user or not verify_password(req.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Incorrect username or password.")
    return _user_response(user, create_access_token(user.id))


@router.get("/auth/me", response_model=AuthResponse)
def me(user: User = Depends(get_current_user)):
    return AuthResponse(token="", username=user.username, display_name=user.display_name)
