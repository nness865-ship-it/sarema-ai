"""Fundamental-frequency tracking via pYIN.

pYIN gives a probabilistic monophonic pitch estimate per frame plus a
voiced/unvoiced flag — appropriate for a single predominant melodic line
(voice or lead instrument). It will still pick up tanpura/drone energy when
the melodic source is silent, which is why callers should gate on `voiced_flag`
and, where available, use the vocal-isolated stem rather than raw audio.
"""

import warnings
from dataclasses import dataclass

import librosa
import numpy as np

from app.utils.config import FMAX_HZ, FMIN_HZ, FRAME_LENGTH, HOP_LENGTH
from app.utils.logging import get_logger

logger = get_logger(__name__)


@dataclass
class PitchTrack:
    times: np.ndarray          # seconds
    f0_hz: np.ndarray          # NaN where unvoiced
    voiced_flag: np.ndarray    # bool
    voiced_prob: np.ndarray    # 0-1 confidence from pYIN


def track_pitch(y: np.ndarray, sr: int) -> PitchTrack:
    f0, voiced_flag, voiced_prob = librosa.pyin(
        y,
        fmin=FMIN_HZ,
        fmax=FMAX_HZ,
        sr=sr,
        frame_length=FRAME_LENGTH,
        hop_length=HOP_LENGTH,
        fill_na=np.nan,
    )
    times = librosa.frames_to_time(np.arange(len(f0)), sr=sr, hop_length=HOP_LENGTH)
    track = clean_pitch_track(PitchTrack(times=times, f0_hz=f0, voiced_flag=voiced_flag, voiced_prob=voiced_prob))
    n_voiced = int(np.sum(track.voiced_flag))
    logger.info("Pitch tracking: %d/%d frames voiced", n_voiced, len(f0))
    return track


# --- pitch-track cleanup --------------------------------------------------

# Neighbourhood (seconds, each side) used to judge where the voice "really" is.
OCTAVE_FIX_HALF_WINDOW_S = 0.25
# A frame this close to exactly an octave away from its neighbourhood is
# treated as a pYIN octave error and folded back, not as a real leap.
OCTAVE_FIX_TOLERANCE_CENTS = 150.0
# Voiced runs shorter than this are blips (breath, consonant, bleed), not notes.
MIN_VOICED_RUN_S = 0.035


def _voiced_runs(voiced: np.ndarray) -> list[tuple[int, int]]:
    runs, i, n = [], 0, len(voiced)
    while i < n:
        if voiced[i]:
            j = i
            while j < n and voiced[j]:
                j += 1
            runs.append((i, j))
            i = j
        else:
            i += 1
    return runs


def clean_pitch_track(track: PitchTrack) -> PitchTrack:
    """Fix the two pYIN failure modes that show up as wrong swaras/saptaks.

    1. Octave errors: pYIN sometimes reports half or double the true pitch for
       a few frames (sub-harmonics in a breathy voice, a strong 2nd harmonic,
       tanpura bleed). Real singing doesn't jump exactly an octave and back
       within a quarter second, so a frame sitting ~1200 cents from the
       median of its neighbourhood is folded back into it. Repeated twice so
       a run of errors can't drag its own neighbourhood median along.
    2. Blips: voiced runs shorter than MIN_VOICED_RUN_S are unvoiced — too
       short to be a sung note, and they otherwise become stray swar events.

    Genuine octave leaps (Sa to taar Sa, held) survive: once held for longer
    than the half-window, the neighbourhood median moves with them.
    """
    f0 = np.array(track.f0_hz, dtype=float, copy=True)
    voiced = np.array(track.voiced_flag, dtype=bool, copy=True) & np.isfinite(f0) & (f0 > 0)
    times = np.asarray(track.times, dtype=float)
    n = len(f0)
    if n < 3 or not np.any(voiced):
        return PitchTrack(times=track.times, f0_hz=f0, voiced_flag=voiced, voiced_prob=track.voiced_prob)
    dt = float(np.median(np.diff(times)))
    half = max(1, int(round(OCTAVE_FIX_HALF_WINDOW_S / dt)))

    for _ in range(2):
        cents = np.full(n, np.nan)
        cents[voiced] = 1200.0 * np.log2(f0[voiced])
        padded = np.concatenate([np.full(half, np.nan), cents, np.full(half, np.nan)])
        windows = np.lib.stride_tricks.sliding_window_view(padded, 2 * half + 1)
        with warnings.catch_warnings():  # all-NaN windows (silence) are expected
            warnings.simplefilter("ignore", category=RuntimeWarning)
            local = np.nanmedian(windows, axis=1)
        diff = cents - local
        up = voiced & (np.abs(diff - 1200.0) < OCTAVE_FIX_TOLERANCE_CENTS)
        down = voiced & (np.abs(diff + 1200.0) < OCTAVE_FIX_TOLERANCE_CENTS)
        if not (np.any(up) or np.any(down)):
            break
        f0[up] /= 2.0
        f0[down] *= 2.0

    min_run = max(1, int(round(MIN_VOICED_RUN_S / dt)))
    for i, j in _voiced_runs(voiced):
        if j - i < min_run:
            voiced[i:j] = False
    f0[~voiced] = np.nan
    return PitchTrack(times=track.times, f0_hz=f0, voiced_flag=voiced, voiced_prob=track.voiced_prob)


def hz_to_cents(f0_hz: np.ndarray, reference_hz: float) -> np.ndarray:
    """Convert an array of frequencies (Hz, may contain NaN) to cents relative
    to a reference frequency (typically the detected Sa)."""
    with np.errstate(invalid="ignore", divide="ignore"):
        cents = 1200.0 * np.log2(f0_hz / reference_hz)
    return cents
