"""API for the raga library (Ch.22): searchable profiles — aroh, avroh,
vadi, samvadi, thaat, pakad, and varjit (dropped) swars — plus phrase
playback data, reusing the exact same reference knowledge base and phrase
generator the Guru tutor and raga-identification matcher already use. No
new musicological data is introduced here, only a fuller, library-shaped
view of what raga_knowledge.py already has.
"""

from dataclasses import asdict

from fastapi import APIRouter, HTTPException

from app.analysis.raga_knowledge import RAGA_BY_NAME
from app.analysis.raga_phrases import PHRASE_TYPES, SHORT_TO_SARGAM, SHORT_TO_DISPLAY, get_phrase, list_ragas

router = APIRouter()


def _swar_info(short: str) -> dict | None:
    base = short.split("(")[0].strip()
    if base not in SHORT_TO_SARGAM:
        return None
    return {"short": base, "sargam": SHORT_TO_SARGAM[base], "display": SHORT_TO_DISPLAY[base]}


@router.get("/raga/library")
def get_raga_library():
    return [
        {
            "name": r.name,
            "thaat": r.thaat,
            "jati": r.jati,
            "notes": r.notes,
            "vadi": _swar_info(r.vadi),
            "samvadi": _swar_info(r.samvadi),
            "varjit": [v for v in (_swar_info(s) for s in r.varjit) if v],
            "time_of_day": r.time_of_day,
            "season": r.season,
        }
        for r in list_ragas()
    ]


@router.get("/raga/library/{raga_name}/phrase")
def get_raga_library_phrase(raga_name: str, phrase_type: str = "pakad"):
    if raga_name not in RAGA_BY_NAME:
        raise HTTPException(status_code=404, detail=f"Unknown raga: {raga_name}")
    if phrase_type not in PHRASE_TYPES:
        raise HTTPException(status_code=400, detail=f"phrase_type must be one of {PHRASE_TYPES}")
    try:
        notes = get_phrase(raga_name, phrase_type)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {"raga": raga_name, "phrase_type": phrase_type, "notes": [asdict(n) for n in notes]}
