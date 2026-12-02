"""Heuristic taan detection: finds runs of short, rapid swar events in the
transcription and reports them as taan candidates.

This is NOT a trained classifier distinguishing taan types (aakar/sargam/bol/
vakra/sapaat) — it flags fast melodic passages by note-rate alone and leaves
type classification to the user. A fast passage is not necessarily a taan
(it could be a rapid gamak or an ornamented transition), so results are
explicitly "candidates" with the evidence shown, not a certainty.
"""

from dataclasses import dataclass, field

from app.analysis.swar_transcription import SwarEvent

MIN_NOTES_IN_TAAN = 5
MAX_AVG_NOTE_DURATION_S = 0.16   # notes shorter than this, sustained, suggest a fast run
MAX_GAP_BETWEEN_NOTES_S = 0.12   # breaks in the run if the gap exceeds this


@dataclass
class TaanCandidate:
    start_time: float
    end_time: float
    duration: float
    swar_sequence: list[str] = field(default_factory=list)
    note_count: int = 0
    notes_per_second: float = 0.0
    direction: str = "mixed"  # "ascending" | "descending" | "mixed"


def _direction(cents_sequence: list[float]) -> str:
    if len(cents_sequence) < 2:
        return "mixed"
    diffs = [b - a for a, b in zip(cents_sequence, cents_sequence[1:])]
    up = sum(1 for d in diffs if d > 0)
    down = sum(1 for d in diffs if d < 0)
    if up >= 0.75 * len(diffs):
        return "ascending"
    if down >= 0.75 * len(diffs):
        return "descending"
    return "mixed"


def detect_taans(events: list[SwarEvent]) -> list[TaanCandidate]:
    candidates: list[TaanCandidate] = []
    run: list[SwarEvent] = []

    def flush():
        if len(run) >= MIN_NOTES_IN_TAAN:
            total_dur = run[-1].end_time - run[0].start_time
            avg_dur = sum(e.duration for e in run) / len(run)
            if avg_dur <= MAX_AVG_NOTE_DURATION_S and total_dur > 0:
                candidates.append(
                    TaanCandidate(
                        start_time=round(run[0].start_time, 3),
                        end_time=round(run[-1].end_time, 3),
                        duration=round(total_dur, 3),
                        swar_sequence=[e.sargam for e in run],
                        note_count=len(run),
                        notes_per_second=round(len(run) / total_dur, 2),
                        direction=_direction([e.cents_from_sa for e in run]),
                    )
                )

    for e in events:
        if e.duration > MAX_AVG_NOTE_DURATION_S * 1.8:
            flush()
            run = []
            continue
        if run and (e.start_time - run[-1].end_time) > MAX_GAP_BETWEEN_NOTES_S:
            flush()
            run = []
        run.append(e)
    flush()

    return candidates
