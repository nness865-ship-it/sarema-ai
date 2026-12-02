"""Rule-based raga candidate ranking against the knowledge base in raga_knowledge.py.

This is explicitly NOT a trained classifier. It compares the swar set actually
sounded in the transcription (weighted by duration) against each candidate
raga's allowed swars, vadi/samvadi emphasis, and varjit (forbidden) swars, and
produces a ranked list with a transparent, inspectable score — not a
fabricated statistical probability. The UI must not present `match_score` as
a calibrated confidence percentage; it is a ranking signal only.
"""

from dataclasses import dataclass, field

from app.analysis.music_theory import SWAR_DEFS
from app.analysis.raga_knowledge import RAGAS, RagaDef
from app.analysis.swar_transcription import SwarEvent

SHORT_TO_DISPLAY = {s.short: s.display for s in SWAR_DEFS}
DISPLAY_TO_SHORT = {s.display: s.short for s in SWAR_DEFS}


def _clean_swar_set(swars: list[str]) -> set[str]:
    """Strip octave/annotation suffixes like '(aroh)' or '(lower)' used for
    musicological notes in raga_knowledge.py, leaving bare swar short codes."""
    out = set()
    for s in swars:
        base = s.split("(")[0].strip()
        if base in SHORT_TO_DISPLAY:
            out.add(base)
    return out


def _signature(raga: RagaDef) -> tuple:
    # Deliberately vadi/samvadi-agnostic: two ragas with the same swar set are
    # indistinguishable by swar-set matching alone even if textbooks assign
    # them different vadi/samvadi (e.g. Marwa vs. Puriya Kalyan) — that's
    # exactly the ambiguity this is meant to surface.
    return frozenset(_clean_swar_set(raga.aroh) | _clean_swar_set(raga.avroh))


def _ragas_sharing_swar_set() -> dict[str, list[str]]:
    """Ragas built from the exact same swar set cannot be told apart by
    swar-set matching alone (e.g. Marwa vs. Puriya Kalyan) — that distinction
    lives in phrase-level movement (chalan) and vadi/samvadi emphasis, which
    this heuristic does not analyze. Maps raga name -> names of other ragas
    sharing its signature, so identify_raga() can disclose the ambiguity
    honestly."""
    by_sig: dict[tuple, list[str]] = {}
    for r in RAGAS:
        by_sig.setdefault(_signature(r), []).append(r.name)
    sharing: dict[str, list[str]] = {}
    for names in by_sig.values():
        if len(names) > 1:
            for n in names:
                sharing[n] = [o for o in names if o != n]
    return sharing


_SHARED_SIGNATURE = _ragas_sharing_swar_set()


@dataclass
class RagaCandidate:
    raga: str
    thaat: str
    match_score: float  # ranking signal only, NOT a calibrated probability
    matched_swars: list[str] = field(default_factory=list)
    missing_swars: list[str] = field(default_factory=list)
    unexpected_swars: list[str] = field(default_factory=list)
    vadi_present: bool = False
    samvadi_present: bool = False
    reasoning: str = ""


def _score_raga(raga: RagaDef, performed: set[str], weighted: dict[str, float]) -> RagaCandidate:
    allowed = _clean_swar_set(raga.aroh) | _clean_swar_set(raga.avroh)
    varjit = _clean_swar_set(raga.varjit)

    matched = performed & allowed
    missing = allowed - performed
    unexpected = performed - allowed  # swars sounded that the raga doesn't use at all

    total_duration = sum(weighted.values()) or 1.0
    matched_duration = sum(weighted.get(s, 0.0) for s in matched)
    coverage = matched_duration / total_duration  # fraction of performance time explained by this raga

    allowed_coverage = len(matched) / max(1, len(allowed))  # how much of the raga's scale was actually used

    vadi_present = raga.vadi.split("(")[0].strip() in performed
    samvadi_present = raga.samvadi.split("(")[0].strip() in performed

    # Penalize by how much performance TIME falls outside the raga's scale,
    # not by how many distinct stray swar types appear — otherwise one note
    # sung for half a second counts exactly as "bad" as a note that's 15% of
    # the whole performance, which let a raga with a big chunk of time on a
    # single wrong note (but few distinct wrong notes) outscore a raga that
    # actually fit the performance much better but had several small,
    # incidental out-of-scale touches (ornamentation, pitch-tracking noise).
    varjit_duration = sum(weighted.get(s, 0.0) for s in (unexpected & varjit))
    other_unexpected_duration = sum(weighted.get(s, 0.0) for s in (unexpected - varjit))
    varjit_fraction = varjit_duration / total_duration
    other_unexpected_fraction = other_unexpected_duration / total_duration
    penalty = 0.6 * varjit_fraction + 0.35 * other_unexpected_fraction
    bonus = 0.12 * vadi_present + 0.06 * samvadi_present

    score = max(0.0, coverage * 0.6 + allowed_coverage * 0.4 + bonus - penalty)

    reasons = []
    if matched:
        reasons.append(f"uses {len(matched)}/{len(allowed)} of this raga's swars")
    if vadi_present:
        reasons.append(f"vadi ({SHORT_TO_DISPLAY.get(raga.vadi.split('(')[0], raga.vadi)}) is present")
    if samvadi_present:
        reasons.append(f"samvadi ({SHORT_TO_DISPLAY.get(raga.samvadi.split('(')[0], raga.samvadi)}) is present")
    if unexpected:
        disp = [SHORT_TO_DISPLAY.get(s, s) for s in unexpected]
        reasons.append(f"performance also uses {', '.join(disp)}, outside this raga's scale")

    shared = _SHARED_SIGNATURE.get(raga.name)
    if shared:
        reasons.append(
            f"note: {', '.join(shared)} use this exact same swar set — swar-set matching alone "
            f"cannot distinguish them, since that requires recognizing characteristic phrases (chalan), "
            f"which this heuristic does not analyze"
        )

    return RagaCandidate(
        raga=raga.name,
        thaat=raga.thaat,
        match_score=round(score, 3),
        matched_swars=[SHORT_TO_DISPLAY.get(s, s) for s in sorted(matched)],
        missing_swars=[SHORT_TO_DISPLAY.get(s, s) for s in sorted(missing)],
        unexpected_swars=[SHORT_TO_DISPLAY.get(s, s) for s in sorted(unexpected)],
        vadi_present=vadi_present,
        samvadi_present=samvadi_present,
        reasoning="; ".join(reasons) if reasons else "insufficient overlap with this raga's scale",
    )


def identify_raga(events: list[SwarEvent], top_n: int = 5) -> list[RagaCandidate]:
    weighted: dict[str, float] = {}
    for e in events:
        short = DISPLAY_TO_SHORT.get(e.swar)
        if short:
            weighted[short] = weighted.get(short, 0.0) + e.duration
    performed = set(weighted.keys())

    if not performed:
        return []

    candidates = [_score_raga(r, performed, weighted) for r in RAGAS]
    candidates.sort(key=lambda c: -c.match_score)
    return candidates[:top_n]
