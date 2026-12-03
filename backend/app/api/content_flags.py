from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from app.database.corrections_store import add_flag, list_flags
from app.database.users import User
from app.utils.auth import get_current_user

router = APIRouter()

VALID_TYPES = {"raga", "taal", "lesson", "reference"}


class FlagRequest(BaseModel):
    content_type: str
    content_id: str
    note: str


@router.post("/content/flags")
def flag_content(req: FlagRequest, user: User = Depends(get_current_user)):
    if req.content_type not in VALID_TYPES:
        raise HTTPException(status_code=400, detail=f"content_type must be one of {sorted(VALID_TYPES)}")
    if not req.note.strip():
        raise HTTPException(status_code=400, detail="note must not be empty")
    flag = add_flag(req.content_type, req.content_id, req.note.strip(), user.username)
    return {"status": "recorded", "id": flag.id}


@router.get("/content/flags")
def get_flags(content_type: str | None = None, content_id: str | None = None, user: User = Depends(get_current_user)):
    return {"flags": list_flags(content_type, content_id)}
