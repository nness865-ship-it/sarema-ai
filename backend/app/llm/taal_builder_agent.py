"""One-shot structured-output generator that turns a free-text description of
a taal/kaida ("teentaal, 4 avartans, density climbing 4/5/6/7 per beat...")
into the matra structure the Custom Taal Builder needs. Separate from the
conversational Guru loop (local_agent.py) since this is a single,
schema-constrained task that Ollama's structured JSON output mode handles
far more reliably than free-form chat with tool calls.
"""

import json
import os

from app.audio.rhythm_detection import KNOWN_TAALS
from app.llm.provider import chat as llm_chat
from app.utils.logging import get_logger

logger = get_logger(__name__)

MODEL_NAME = os.environ.get("SAREMA_GURU_MODEL", "qwen2.5:14b-instruct")
OLLAMA_OPTIONS = {"num_ctx": 8192}
MAX_MATRAS = 128
MAX_DENSITY = 8

# Must match frontend/src/utils/tablaBols.ts's BOL_NAMES exactly.
BOL_NAMES = [
    "dha", "dhin", "dhit", "dhun", "ga", "tin", "ta", "na", "ge", "ti", "ke", "tun",
    "tu", "te", "ra", "re", "din", "ghe", "gha", "ka", "ki", "kat", "dhi",
    "tak", "thap", "kath", "tete", "tita", "tirakita", "dhere", "kran", "traka",
    "gina", "dhinna", "gadi", "gana", "kita", "taka",
]
REST_TOKEN = "_"

RESPONSE_SCHEMA = {
    "type": "object",
    "properties": {
        "matras": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "role": {"type": "string", "enum": ["sam", "taali", "khali", "none"]},
                    "bols": {"type": "array", "items": {"type": "string", "enum": [*BOL_NAMES, REST_TOKEN]}},
                },
                "required": ["role", "bols"],
            },
        }
    },
    "required": ["matras"],
}


def _build_system_prompt() -> str:
    taal_counts = ", ".join(f"{t.name}={t.matras} matras" for t in KNOWN_TAALS.values())
    return f"""You are a tabla composition expert helping build a custom taal/kaida structure for a \
practice app. You will be given a free-text description of a taal or kaida and must output its \
full matra-by-matra structure.

Valid bol names (lowercase, exact spelling, never invent another spelling): {", ".join(BOL_NAMES)}. \
Use "{REST_TOKEN}" for an explicit rest/silence within a matra.

Known taal matra counts, if the description names one of these: {taal_counts}.

Rules:
- Output one entry per matra, in order, for the FULL thing described. If it names a taal and \
describes several avartans (repetitions/rounds), output every avartan's matras concatenated in \
order - the full length should be a multiple of that taal's matra count (one multiple per avartan).
- "role": "sam" for matra 1 of each avartan, "khali" for a described khali vibhag, "taali" for a \
clapped vibhag, "none" for every other matra.
- "bols": the bols for that one matra, in the order they're played. If the description says a beat \
has N notes/strokes (a kaida compressing more strokes into one matra - laykari), that matra's \
"bols" array must have exactly N entries. If density isn't mentioned for a matra, use exactly 1 \
entry. Never leave "bols" empty - use ["{REST_TOKEN}"] for a silent matra.
- Use ONLY the exact bol spellings listed above (or "{REST_TOKEN}") - do not invent new names.
"""


class TaalGenerationError(Exception):
    pass


def generate_taal_structure(description: str) -> list[dict]:
    if not description.strip():
        raise TaalGenerationError("Description is empty.")

    try:
        response = llm_chat(
            model=MODEL_NAME,
            messages=[
                {"role": "system", "content": _build_system_prompt()},
                {"role": "user", "content": description},
            ],
            format=RESPONSE_SCHEMA,
            options=OLLAMA_OPTIONS,
        )
    except Exception as exc:
        logger.error("Taal structure generation call failed: %s", exc)
        raise TaalGenerationError(
            "Couldn't reach the local model. Make sure Ollama is running and the model is pulled."
        ) from exc

    try:
        data = json.loads(response["message"].content)
        raw_matras = data["matras"]
    except (json.JSONDecodeError, KeyError, TypeError) as exc:
        logger.error("Taal structure generation returned unparseable output: %s", exc)
        raise TaalGenerationError("The model's response wasn't in the expected format — try rephrasing.") from exc

    if not isinstance(raw_matras, list) or not raw_matras:
        raise TaalGenerationError("The model didn't produce any matras — try describing it differently.")

    matras: list[dict] = []
    for entry in raw_matras[:MAX_MATRAS]:
        role = entry.get("role") if isinstance(entry, dict) else None
        if role not in ("sam", "taali", "khali", "none"):
            role = "none"
        bols_raw = entry.get("bols") if isinstance(entry, dict) else None
        if not isinstance(bols_raw, list) or not bols_raw:
            bols_raw = [REST_TOKEN]
        bols = [b if (b in BOL_NAMES) else None for b in bols_raw[:MAX_DENSITY]]
        matras.append({"role": role, "bols": bols})

    return _repair_degenerate_density(matras)


def _repair_degenerate_density(matras: list[dict]) -> list[dict]:
    """A common, specific failure mode for a plain "N matras, theka: ..."
    request: the model dumps the whole bol sequence into one matra (as if it
    were all one dense beat) - sometimes duplicating it into a second matra
    too - and leaves the rest empty, instead of spreading one bol per matra.
    Detectable whenever one matra's own bol count exactly equals the total
    matra count (a strong sign it's meant to be "one bol per matra, for the
    whole taal") while most other matras are empty; fixable by taking that
    one matra's bols as the real sequence and redistributing them 1-per-matra,
    keeping each matra's original role (sam/khali placement is usually
    correct even when the bol distribution isn't)."""
    if len(matras) <= 1:
        return matras
    non_empty_matras = sum(1 for m in matras if any(b is not None for b in m["bols"]))
    if non_empty_matras >= len(matras):
        return matras
    dense = next(
        (m["bols"] for m in matras if len([b for b in m["bols"] if b is not None]) == len(matras)),
        None,
    )
    if dense is not None:
        for m, bol in zip(matras, dense):
            m["bols"] = [bol]
    return matras
