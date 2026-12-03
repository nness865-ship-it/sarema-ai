"""One-shot structured-output generator that re-sets a bandish's existing
melody (and lyrics, if given) into a DIFFERENT taal's matra structure -
"taal parivartan". Mirrors taal_builder_agent.py's approach (including its
specific, tested degenerate-density repair) but for swars instead of tabla
bols, since it's the same class of problem: a free-text description turned
into a matra-by-matra structure via one schema-constrained model call.

Deliberately does NOT try to supply or "know" any specific traditional
bandish's actual melody from the model's own unverified memory - the melody
and lyrics must come from the user's own description. This tool only does
the (still genuinely creative) compositional re-setting work.
"""

import json
import os

from app.analysis.music_theory import SWAR_DEFS
from app.audio.rhythm_detection import KNOWN_TAALS
from app.llm.provider import chat as llm_chat
from app.utils.logging import get_logger

logger = get_logger(__name__)

MODEL_NAME = os.environ.get("SAREMA_GURU_MODEL", "qwen2.5:14b-instruct")
OLLAMA_OPTIONS = {"num_ctx": 8192}
MAX_MATRAS = 128
MAX_DENSITY = 8
REST_TOKEN = "_"

SWAR_SHORTS = [s.short for s in SWAR_DEFS]

RESPONSE_SCHEMA = {
    "type": "object",
    "properties": {
        "matras": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "role": {"type": "string", "enum": ["sam", "taali", "khali", "none"]},
                    "notes": {
                        "type": "array",
                        "items": {
                            "type": "object",
                            "properties": {
                                "swar": {"type": "string", "enum": [*SWAR_SHORTS, REST_TOKEN]},
                                "syllable": {"type": ["string", "null"]},
                            },
                            "required": ["swar"],
                        },
                    },
                },
                "required": ["role", "notes"],
            },
        }
    },
    "required": ["matras"],
}


class BandishResetError(Exception):
    pass


def _build_system_prompt(target_taal_name: str) -> str:
    taal = KNOWN_TAALS.get(target_taal_name)
    if taal:
        taal_desc = (
            f"{target_taal_name}: {taal.matras} matras, vibhag division {taal.vibhags}, "
            f"taali on matra(s) {taal.taali}, khali on matra(s) {taal.khali}."
        )
    else:
        taal_desc = f"{target_taal_name} (not in the known-taal database - infer its matra count/structure from the user's own description)."

    return f"""You are a Hindustani classical music composition expert doing "taal parivartan" - \
re-setting a bandish's existing melody (and lyrics, if given) into a DIFFERENT taal's rhythmic \
cycle, while keeping the melody and words intact and musically/textually sensible as much as \
possible. This is a real compositional skill, not a mechanical stretch - you may need to adjust \
exactly where a syllable lands, hold or repeat a note, or compress/extend a phrase so it resolves \
naturally on the new taal's sam, the way a performer re-setting a bandish actually would.

Target taal: {taal_desc}

Valid swar codes (use these exact strings - they are standard Hindustani notation short-codes, \
not something to translate or respell): {", ".join(SWAR_SHORTS)}. Use "{REST_TOKEN}" for a \
held/silent beat with no new note.

Output ONE matra per array element, for the FULL target taal length (a multiple of its matra \
count if the description implies more than one avartan). "role" marks sam/taali/khali per the \
target taal's structure above - matra 1 of every avartan is sam. "notes" lists the swar(s) \
landing in that one matra (more than one only if the melody genuinely moves within that beat), \
each optionally paired with the lyric syllable sung on it, or null if this matra just holds a \
previous syllable rather than starting a new one.

Only use melodic/lyrical material the user actually gave you. If they didn't give you enough to \
work with for some part of the bandish, do your best with a continuation that stays in the same \
raga/mood rather than inventing unrelated content, and don't claim certainty you don't have.
"""


def reimagine_bandish(description: str, target_taal_name: str) -> list[dict]:
    if not description.strip():
        raise BandishResetError("Description is empty.")
    try:
        response = llm_chat(
            model=MODEL_NAME,
            messages=[
                {"role": "system", "content": _build_system_prompt(target_taal_name)},
                {"role": "user", "content": description},
            ],
            format=RESPONSE_SCHEMA,
            options=OLLAMA_OPTIONS,
        )
    except Exception as exc:
        logger.error("Bandish reset call failed: %s", exc)
        raise BandishResetError(
            "Couldn't reach the local model. Make sure Ollama is running and the model is pulled."
        ) from exc

    try:
        data = json.loads(response["message"].content)
        raw_matras = data["matras"]
    except (json.JSONDecodeError, KeyError, TypeError) as exc:
        logger.error("Bandish reset returned unparseable output: %s", exc)
        raise BandishResetError("The model's response wasn't in the expected format — try rephrasing.") from exc

    if not isinstance(raw_matras, list) or not raw_matras:
        raise BandishResetError("The model didn't produce any matras — try describing the bandish with more detail.")

    matras: list[dict] = []
    for entry in raw_matras[:MAX_MATRAS]:
        role = entry.get("role") if isinstance(entry, dict) else None
        if role not in ("sam", "taali", "khali", "none"):
            role = "none"
        notes_raw = entry.get("notes") if isinstance(entry, dict) else None
        if not isinstance(notes_raw, list) or not notes_raw:
            notes_raw = [{"swar": REST_TOKEN, "syllable": None}]
        notes: list[dict] = []
        for n in notes_raw[:MAX_DENSITY]:
            swar = n.get("swar") if isinstance(n, dict) else None
            if swar not in SWAR_SHORTS:
                swar = None
            syllable = n.get("syllable") if isinstance(n, dict) else None
            notes.append({"swar": swar, "syllable": syllable if isinstance(syllable, str) else None})
        matras.append({"role": role, "notes": notes})

    matras = _redistribute_notes_evenly(matras)
    matras = _pad_to_full_avartans(matras, target_taal_name)
    return _force_known_taal_roles(matras, target_taal_name)


def _pad_to_full_avartans(matras: list[dict], target_taal_name: str) -> list[dict]:
    """The model doesn't reliably produce a total matra count that's an
    exact multiple of the target taal's own matra count, even when told
    what it is. Pad with trailing rest matras up to the next full avartan
    rather than leave a partial, structurally-broken cycle - losing a few
    matras of silence at the end is much less destructive than truncating
    actual melodic/lyrical content."""
    taal = KNOWN_TAALS.get(target_taal_name)
    if not taal or taal.matras <= 0:
        return matras
    remainder = len(matras) % taal.matras
    if remainder == 0:
        return matras
    pad_count = taal.matras - remainder
    matras.extend({"role": "none", "notes": [{"swar": None, "syllable": None}]} for _ in range(pad_count))
    return matras


def _force_known_taal_roles(matras: list[dict], target_taal_name: str) -> list[dict]:
    """The model is given the exact sam/taali/khali matra numbers for a
    recognized target taal, but empirically still places them wrong fairly
    often (the role equivalent of the degenerate-density bug) - there's no
    reason to trust its judgment on this when we already have verified,
    structured data for the taal, so just override role by position."""
    taal = KNOWN_TAALS.get(target_taal_name)
    if not taal or taal.matras <= 0:
        return matras
    for i, m in enumerate(matras):
        matra_number = (i % taal.matras) + 1
        if matra_number == 1:
            m["role"] = "sam"
        elif matra_number in taal.taali:
            m["role"] = "taali"
        elif matra_number in taal.khali:
            m["role"] = "khali"
        else:
            m["role"] = "none"
    return matras


def _redistribute_notes_evenly(matras: list[dict]) -> list[dict]:
    """Rather than trust the model's own per-matra grouping - which
    empirically ranges from clean to badly uneven, everything piled into one
    or two matras while the rest sit empty - flatten all actual notes in
    order and spread them evenly across the full matra count. This keeps the
    melody's note order and lyric pairing exactly as generated; the only
    thing being corrected is how many matras' worth of time each one gets,
    since that's what the model is unreliable at, not the melodic content
    itself."""
    if len(matras) == 0:
        return matras
    flat = [n for m in matras for n in m["notes"] if n["swar"]]
    if not flat:
        return matras
    total = len(matras)
    base = len(flat) // total
    extra = len(flat) % total
    idx = 0
    for i, m in enumerate(matras):
        count = base + (1 if i < extra else 0)
        if count == 0:
            m["notes"] = [{"swar": None, "syllable": None}]
        else:
            m["notes"] = flat[idx : idx + count]
            idx += count
    return matras
