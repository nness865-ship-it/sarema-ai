"""Real DSP-based tempo and beat tracking (librosa onset/beat tracking).

This gives genuine tempo (BPM) and beat-time estimates. It deliberately does
NOT attempt to auto-classify which taal (Teentaal, Ektaal, ...) is playing —
that requires recognising tabla bol/theka patterns, which has no trained
model here. Instead, the user selects a taal from the known-taal table below,
and the backend lays out a matra grid over the detected beats, letting the
user drag the sam marker to align it with what they hear.
"""

from dataclasses import dataclass, field

import librosa
import numpy as np

from app.utils.logging import get_logger

logger = get_logger(__name__)


@dataclass
class TaalDef:
    name: str
    matras: int
    vibhags: list[int]       # how many matras per vibhag (clap section)
    taali: list[int]          # 1-indexed matra numbers that are clapped
    khali: list[int]          # 1-indexed matra numbers that are the "empty" wave
    # The actual bol-per-matra theka, sourced and cross-checked against tabla
    # reference material (getsangat.com/tabla/<taal>) — not guessed. None for
    # a taal whose theka hasn't been verified yet; callers should fall back
    # to a generic sam/taali/khali accent rather than inventing a sequence.
    # This is the single source of truth for theka data — the frontend reads
    # it from GET /api/taals instead of keeping its own copy.
    bols: list[str] | None = None


KNOWN_TAALS: dict[str, TaalDef] = {
    "Teentaal": TaalDef(
        "Teentaal", 16, [4, 4, 4, 4], [1, 5, 13], [9],
        bols=["dha", "dhin", "dhin", "dha", "dha", "dhin", "dhin", "dha", "dha", "tin", "tin", "ta", "ta", "dhin", "dhin", "dha"],
    ),
    "Ektaal": TaalDef("Ektaal", 12, [2, 2, 2, 2, 2, 2], [1, 5, 9, 11], [3, 7]),
    "Jhaptaal": TaalDef(
        "Jhaptaal", 10, [2, 3, 2, 3], [1, 3, 8], [6],
        bols=["dhi", "na", "dhi", "dhi", "na", "ti", "na", "dhi", "dhi", "na"],
    ),
    "Rupak": TaalDef("Rupak", 7, [3, 2, 2], [4, 6], [1], bols=["tin", "tin", "na", "dhi", "na", "dhi", "na"]),
    "Dadra": TaalDef("Dadra", 6, [3, 3], [1], [4], bols=["dha", "dhi", "na", "dha", "tu", "na"]),
    "Keharwa": TaalDef("Keharwa", 8, [4, 4], [1], [5], bols=["dha", "ge", "na", "ti", "na", "ka", "dhi", "na"]),
    "Deepchandi": TaalDef("Deepchandi", 14, [3, 4, 3, 4], [1, 8, 12], [5]),
    "Chautaal": TaalDef("Chautaal", 12, [2, 2, 2, 2, 2, 2], [1, 5, 9, 11], [3, 7]),
    "Tilwada": TaalDef("Tilwada", 16, [4, 4, 4, 4], [1, 5, 13], [9]),
    "Jhoomra": TaalDef("Jhoomra", 14, [3, 4, 3, 4], [1, 8, 12], [5]),
}


@dataclass
class RhythmResult:
    tempo_bpm: float
    beat_times: list[float] = field(default_factory=list)
    onset_strength_available: bool = True
    note: str = (
        "Tempo/beats are detected automatically from onset strength. Taal "
        "identity itself is not auto-classified — select a taal below and "
        "adjust the sam marker to match what you hear."
    )


def detect_tempo_and_beats(y: np.ndarray, sr: int) -> RhythmResult:
    onset_env = librosa.onset.onset_strength(y=y, sr=sr)
    tempo, beat_frames = librosa.beat.beat_track(onset_envelope=onset_env, sr=sr)
    beat_times = librosa.frames_to_time(beat_frames, sr=sr).tolist()
    tempo_val = float(tempo.item() if hasattr(tempo, "item") else tempo)
    logger.info("Rhythm: tempo=%.1f BPM, %d beats detected", tempo_val, len(beat_times))
    return RhythmResult(tempo_bpm=round(tempo_val, 1), beat_times=[round(t, 3) for t in beat_times])


def build_matra_grid(taal_name: str, beat_times: list[float], sam_time: float, duration: float) -> dict:
    """Lay out matra positions for the chosen taal, anchored at sam_time, using
    the detected average beat interval (assumes 1 matra ~= 1 detected beat,
    which holds for many renditions but not all — purely a visual aid)."""
    taal = KNOWN_TAALS.get(taal_name)
    if not taal:
        raise ValueError(f"Unknown taal '{taal_name}'")

    if len(beat_times) >= 2:
        intervals = np.diff(beat_times)
        matra_interval = float(np.median(intervals))
    else:
        matra_interval = 60.0 / 120  # fallback: assume 120 BPM

    matras = []
    # extend backward and forward from sam across the full duration
    t = sam_time
    idx = 0
    while t > 0:
        idx -= 1
        t -= matra_interval
    start_matra_offset = idx

    t = sam_time + start_matra_offset * matra_interval
    matra_number = ((start_matra_offset % taal.matras) + taal.matras) % taal.matras + 1
    while t < duration:
        if t >= 0:
            matras.append(
                {
                    "time": round(float(t), 3),
                    "matra": matra_number,
                    "is_sam": matra_number == 1,
                    "is_taali": matra_number in taal.taali,
                    "is_khali": matra_number in taal.khali,
                }
            )
        t += matra_interval
        matra_number = matra_number % taal.matras + 1

    return {
        "taal": taal.name,
        "matras_per_avartan": taal.matras,
        "taali_matras": taal.taali,
        "khali_matras": taal.khali,
        "matra_interval_seconds": round(matra_interval, 4),
        "grid": matras,
    }
