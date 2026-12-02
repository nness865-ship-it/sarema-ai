"""Fundamental-frequency tracking via pYIN.

pYIN gives a probabilistic monophonic pitch estimate per frame plus a
voiced/unvoiced flag — appropriate for a single predominant melodic line
(voice or lead instrument). It will still pick up tanpura/drone energy when
the melodic source is silent, which is why callers should gate on `voiced_flag`
and, where available, use the vocal-isolated stem rather than raw audio.
"""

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
    n_voiced = int(np.sum(voiced_flag))
    logger.info("Pitch tracking: %d/%d frames voiced", n_voiced, len(f0))
    return PitchTrack(times=times, f0_hz=f0, voiced_flag=voiced_flag, voiced_prob=voiced_prob)


def hz_to_cents(f0_hz: np.ndarray, reference_hz: float) -> np.ndarray:
    """Convert an array of frequencies (Hz, may contain NaN) to cents relative
    to a reference frequency (typically the detected Sa)."""
    with np.errstate(invalid="ignore", divide="ignore"):
        cents = 1200.0 * np.log2(f0_hz / reference_hz)
    return cents
