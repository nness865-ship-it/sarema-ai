"""Audio loading, normalisation, and segmentation for long recordings."""

from dataclasses import dataclass

import librosa
import numpy as np

from app.utils.config import FRAME_LENGTH, HOP_LENGTH, SEGMENT_OVERLAP_SECONDS, SEGMENT_SECONDS, TARGET_SR
from app.utils.logging import get_logger

logger = get_logger(__name__)


@dataclass
class LoadedAudio:
    y: np.ndarray
    sr: int
    duration_seconds: float
    original_sr: int
    original_channels: int


def load_audio(path: str) -> LoadedAudio:
    """Load an audio file, detect its native sample rate/channel count, then
    downmix to mono and resample to TARGET_SR for analysis."""
    probe_y, probe_sr = librosa.load(path, sr=None, mono=False)
    original_channels = 1 if probe_y.ndim == 1 else probe_y.shape[0]

    y, sr = librosa.load(path, sr=TARGET_SR, mono=True)
    duration = float(len(y) / sr)
    logger.info(
        "Loaded audio: duration=%.2fs native_sr=%d channels=%d -> analysis_sr=%d",
        duration, probe_sr, original_channels, sr,
    )
    return LoadedAudio(y=y, sr=sr, duration_seconds=duration, original_sr=probe_sr, original_channels=original_channels)


def iter_segments(y: np.ndarray, sr: int):
    """Yield (start_time, segment_array) chunks so long recordings can be
    processed without holding the full pitch-analysis buffers in memory at once.
    Segments overlap slightly so pitch tracking isn't discontinuous at boundaries.
    """
    seg_len = int(SEGMENT_SECONDS * sr)
    overlap = int(SEGMENT_OVERLAP_SECONDS * sr)
    if len(y) <= seg_len:
        yield 0.0, y
        return

    start = 0
    while start < len(y):
        end = min(start + seg_len, len(y))
        yield start / sr, y[start:end]
        if end == len(y):
            break
        start = end - overlap


def frame_times(n_frames: int, sr: int, hop_length: int = HOP_LENGTH) -> np.ndarray:
    return librosa.frames_to_time(np.arange(n_frames), sr=sr, hop_length=hop_length)
