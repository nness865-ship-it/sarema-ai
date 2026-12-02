from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from app.llm.lyric_assistant_agent import LANGUAGES, THEMES, LyricAssistantError, generate_lyrics

router = APIRouter()


class LyricRequest(BaseModel):
    language: str
    theme: str
    raga_name: str | None = None


@router.get("/lyrics/options")
def get_lyric_options():
    return {"languages": list(LANGUAGES), "themes": list(THEMES)}


@router.post("/lyrics/generate")
def post_generate_lyrics(req: LyricRequest):
    try:
        lines = generate_lyrics(req.language, req.theme, req.raga_name)
    except LyricAssistantError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return {"lines": lines}
