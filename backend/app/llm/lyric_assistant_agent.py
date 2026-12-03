"""Ch.35: optional lyric/poetry drafting help for the Bandish Maker.

This is explicitly generative, not retrieval: the model is writing fresh
lines in the requested language/theme, never reproducing or attributing a
real historical bandish or poet. The system prompt and the API response are
both built to keep that boundary visible to the learner, who sees it
labeled as an AI suggestion to edit freely, never as sourced material.
"""

import json
import os

from app.llm.provider import chat as llm_chat
from app.utils.logging import get_logger

logger = get_logger(__name__)

MODEL_NAME = os.environ.get("SAREMA_GURU_MODEL", "qwen2.5:14b-instruct")
OLLAMA_OPTIONS = {"num_ctx": 4096}
MAX_LINES = 8

THEMES = ("devotional", "seasonal", "romantic", "abstract")
LANGUAGES = ("Hindi", "Urdu", "Braj Bhasha", "Hinglish (romanized)")

RESPONSE_SCHEMA = {
    "type": "object",
    "properties": {
        "lines": {"type": "array", "items": {"type": "string"}, "minItems": 1, "maxItems": MAX_LINES},
    },
    "required": ["lines"],
}


class LyricAssistantError(Exception):
    pass


def _build_system_prompt(language: str, theme: str, raga_name: str | None) -> str:
    raga_clause = (
        f" The bandish is set in Raga {raga_name}; let that raga's mood (if you know it) inform the imagery, "
        f"but don't invent or claim any specific historical fact about the raga."
        if raga_name
        else ""
    )
    return f"""You are helping a Hindustani classical music student draft ORIGINAL bandish lyrics - a fresh \
creative suggestion, not a real or historical composition. Write in {language}, with a {theme} theme.{raga_clause}

Hard rules:
- Every line must be newly written by you right now. Never reproduce, closely paraphrase, or attribute lines \
to any real poet, saint, or traditional bandish you may have been trained on.
- Never claim or imply the lyrics are historical, traditional, or by a named poet.
- Keep it short - a sthayi-length fragment (2-4 lines), simple and singable, not a long poem.
- If Hindi/Urdu/Braj script, write in Devanagari/Urdu script as appropriate; for Hinglish, use plain \
romanized transliteration.

Return only the lines themselves, nothing else - no title, no explanation."""


def generate_lyrics(language: str, theme: str, raga_name: str | None = None) -> list[str]:
    if language not in LANGUAGES:
        language = LANGUAGES[0]
    if theme not in THEMES:
        theme = THEMES[0]
    try:
        response = llm_chat(
            model=MODEL_NAME,
            messages=[
                {"role": "system", "content": _build_system_prompt(language, theme, raga_name)},
                {"role": "user", "content": "Write the lyric fragment now."},
            ],
            format=RESPONSE_SCHEMA,
            options=OLLAMA_OPTIONS,
        )
    except Exception as exc:
        logger.error("Lyric assistant call failed: %s", exc)
        raise LyricAssistantError(
            "Couldn't reach the local model. Make sure Ollama is running and the model is pulled."
        ) from exc

    try:
        data = json.loads(response["message"].content)
        lines = data["lines"]
    except (json.JSONDecodeError, KeyError, TypeError) as exc:
        logger.error("Lyric assistant returned unparseable output: %s", exc)
        raise LyricAssistantError("The model's response wasn't in the expected format — try again.") from exc

    if not isinstance(lines, list) or not lines:
        raise LyricAssistantError("The model didn't produce any lines — try again.")

    return [str(line).strip() for line in lines[:MAX_LINES] if str(line).strip()]
