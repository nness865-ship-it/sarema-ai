"""Hindustani swar (note) theory: positions, cents-from-Sa, and octave naming.

All swar positions are defined relative to the tonic (Sa), using 12-tone
equal-tempered semitone offsets as a *classification grid* — real Hindustani
intonation (shruti) bends continuously around these positions, which is why
the transcription engine also keeps a continuous cents-from-Sa pitch contour
alongside the discrete swar labels (see swar_transcription.py).
"""

from dataclasses import dataclass


@dataclass(frozen=True)
class SwarDef:
    short: str          # e.g. "Re_komal"
    display: str         # e.g. "Komal Re"
    # Piano-key case convention: capitalized = natural/"white key" position
    # (Sa, Re, Ga, Ma, Pa, Dha, Ni), lowercase = altered/"black key" position
    # (komal Re/Ga/Dha/Ni and tivra Ma) — not the traditional Bhatkhande
    # convention, chosen because it's immediately legible without having to
    # know which swars are normally flattened.
    sargam: str           # e.g. "re"
    semitone: int         # semitones above Sa, 0-11


SWAR_DEFS: list[SwarDef] = [
    SwarDef("Sa", "Sa", "Sa", 0),
    SwarDef("Re_komal", "Komal Re", "re", 1),
    SwarDef("Re", "Shuddha Re", "Re", 2),
    SwarDef("Ga_komal", "Komal Ga", "ga", 3),
    SwarDef("Ga", "Shuddha Ga", "Ga", 4),
    SwarDef("Ma", "Shuddha Ma", "Ma", 5),
    SwarDef("Ma_tivra", "Tivra Ma", "ma", 6),
    SwarDef("Pa", "Pa", "Pa", 7),
    SwarDef("Dha_komal", "Komal Dha", "dha", 8),
    SwarDef("Dha", "Shuddha Dha", "Dha", 9),
    SwarDef("Ni_komal", "Komal Ni", "ni", 10),
    SwarDef("Ni", "Shuddha Ni", "Ni", 11),
]

SEMITONE_TO_SWAR = {s.semitone: s for s in SWAR_DEFS}
CENTS_PER_SEMITONE = 100

OCTAVE_LABELS = {
    -2: "ati-mandra",
    -1: "mandra",
    0: "madhya",
    1: "taar",
    2: "ati-taar",
}


def nearest_swar(cents_from_sa: float) -> tuple[SwarDef, int, float]:
    """Map a cents-from-Sa value to the nearest swar, octave, and deviation (cents).

    octave: integer offset from madhya saptak (0 = madhya, 1 = taar, -1 = mandra, ...)
    deviation: signed cents distance from the ideal 12-TET swar position (shruti bend)
    """
    octave = 0
    c = cents_from_sa
    while c >= 1200:
        c -= 1200
        octave += 1
    while c < 0:
        c += 1200
        octave -= 1

    nearest_semitone = round(c / CENTS_PER_SEMITONE)
    deviation = c - nearest_semitone * CENTS_PER_SEMITONE
    if nearest_semitone == 12:
        nearest_semitone = 0
        octave += 1
    swar = SEMITONE_TO_SWAR[nearest_semitone]
    return swar, octave, deviation


def octave_label(octave: int) -> str:
    if octave in OCTAVE_LABELS:
        return OCTAVE_LABELS[octave]
    return "ati-taar" if octave > 2 else "ati-mandra"
