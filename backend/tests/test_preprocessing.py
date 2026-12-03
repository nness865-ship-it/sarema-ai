import wave

import numpy as np
import pytest

from app.audio.preprocessing import load_audio
from app.utils.config import TARGET_SR


def write_wav(path, sr, channels, duration_s, freq=440.0):
    n = int(sr * duration_s)
    t = np.arange(n) / sr
    tone = (0.5 * np.sin(2 * np.pi * freq * t)).astype(np.float32)
    pcm = (tone * 32767).astype(np.int16)
    if channels == 2:
        pcm = np.column_stack([pcm, pcm]).reshape(-1)
    with wave.open(str(path), "w") as w:
        w.setnchannels(channels)
        w.setsampwidth(2)
        w.setframerate(sr)
        w.writeframes(pcm.tobytes())


class TestLoadAudio:
    def test_reports_the_correct_duration(self, tmp_path):
        path = tmp_path / "a.wav"
        write_wav(path, 44100, 1, 1.0)
        audio = load_audio(str(path))
        assert audio.duration_seconds == pytest.approx(1.0, abs=0.01)

    def test_reports_the_original_sample_rate_and_channel_count(self, tmp_path):
        path = tmp_path / "a.wav"
        write_wav(path, 44100, 2, 0.5)
        audio = load_audio(str(path))
        assert audio.original_sr == 44100
        assert audio.original_channels == 2

    def test_resamples_to_the_target_sample_rate(self, tmp_path):
        path = tmp_path / "a.wav"
        write_wav(path, 44100, 1, 1.0)
        audio = load_audio(str(path))
        assert audio.sr == TARGET_SR

    def test_leaves_a_mono_recording_already_at_the_target_rate_the_same_length(self, tmp_path):
        path = tmp_path / "a.wav"
        write_wav(path, TARGET_SR, 1, 0.5)
        audio = load_audio(str(path))
        assert audio.original_channels == 1
        assert len(audio.y) == pytest.approx(TARGET_SR * 0.5, abs=2)

    def test_downmixes_stereo_to_mono(self, tmp_path):
        path = tmp_path / "a.wav"
        write_wav(path, TARGET_SR, 2, 0.5)
        audio = load_audio(str(path))
        assert audio.y.ndim == 1

    def test_duration_matches_sample_count_over_analysis_sample_rate(self, tmp_path):
        path = tmp_path / "a.wav"
        write_wav(path, 44100, 1, 2.0)
        audio = load_audio(str(path))
        assert audio.duration_seconds == pytest.approx(len(audio.y) / audio.sr, abs=0.001)
