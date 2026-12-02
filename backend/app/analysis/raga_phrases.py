"""Phrase selection for the Guru tutor: turns a raga's existing aroh/avroh/
pakad data (raga_knowledge.py) into displayable, playable note sequences.

No new musicological data is introduced here — this only reshapes what
raga_knowledge.py already has, which is the same textbook-reference data
raga_identification.py uses for matching.
"""

from dataclasses import dataclass

from app.analysis.raga_knowledge import RAGA_BY_NAME, RagaDef
from app.analysis.music_theory import SWAR_DEFS

SHORT_TO_SARGAM = {s.short: s.sargam for s in SWAR_DEFS}
SHORT_TO_DISPLAY = {s.short: s.display for s in SWAR_DEFS}
SHORT_TO_SEMITONE = {s.short: s.semitone for s in SWAR_DEFS}
SARGAM_TO_DISPLAY = {s.sargam: s.display for s in SWAR_DEFS}

PHRASE_TYPES = ("aroh", "avroh", "pakad", "taan")
MAX_TAAN_NOTES = 32


@dataclass
class PhraseNote:
    short: str
    sargam: str
    display: str
    semitone: int


def list_ragas() -> list[RagaDef]:
    return list(RAGA_BY_NAME.values())


def get_raga(raga_name: str) -> RagaDef:
    raga = RAGA_BY_NAME.get(raga_name)
    if not raga:
        raise ValueError(f"Unknown raga: {raga_name}")
    return raga


def _resolve_notes(sequence: list[str]) -> list[PhraseNote]:
    notes: list[PhraseNote] = []
    for entry in sequence:
        base = entry.split("(")[0].strip()
        if base not in SHORT_TO_SARGAM:
            continue
        notes.append(
            PhraseNote(
                short=base,
                sargam=SHORT_TO_SARGAM[base],
                display=SHORT_TO_DISPLAY[base],
                semitone=SHORT_TO_SEMITONE[base],
            )
        )
    return notes


def _palta_run(notes: list[PhraseNote]) -> list[PhraseNote]:
    """Builds a climbing (or, given avroh notes, descending) 4-note turn
    pattern — e.g. Sa Re Ga Re, Re Ga Ma Ga, Ga Ma Pa Ma — the standard
    palta/alankar technique described in the practice_riyaz knowledge-base
    entry, walked one scale step at a time across the raga's own aroh/avroh.
    This is what the generated "taan" phrase type is: a fast melodic run
    built mechanically from the raga's real notes using a real, named
    practice technique — not a specific traditional taan transcribed from a
    performance, which this app has no data source for.
    """
    run: list[PhraseNote] = []
    for i in range(len(notes) - 2):
        run.extend([notes[i], notes[i + 1], notes[i + 2], notes[i + 1]])
    return run


def generate_taan(raga: RagaDef) -> list[PhraseNote]:
    aroh_notes = _resolve_notes(raga.aroh)
    avroh_notes = _resolve_notes(raga.avroh)
    if len(aroh_notes) < 3 or len(avroh_notes) < 3:
        return aroh_notes + avroh_notes

    ascending = _palta_run(aroh_notes)
    descending = _palta_run(avroh_notes)
    taan = ascending + descending
    if len(taan) > MAX_TAAN_NOTES:
        half = MAX_TAAN_NOTES // 2
        taan = ascending[:half] + descending[:half]
    return taan


def get_phrase(raga_name: str, phrase_type: str) -> list[PhraseNote]:
    raga = get_raga(raga_name)
    if phrase_type not in PHRASE_TYPES:
        raise ValueError(f"Unknown phrase_type: {phrase_type!r} (expected one of {PHRASE_TYPES})")

    if phrase_type == "taan":
        notes = generate_taan(raga)
    else:
        notes = _resolve_notes(getattr(raga, phrase_type))

    if not notes:
        raise ValueError(f"Raga {raga_name!r} has no usable notes for phrase type {phrase_type!r}")
    return notes
