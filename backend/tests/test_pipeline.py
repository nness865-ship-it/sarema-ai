from dataclasses import dataclass, field

import numpy as np
import pytest

import app.analysis.pipeline as pipeline
import app.database.repository as repository
from app.audio.preprocessing import LoadedAudio
from app.audio.source_separation import SeparationUnavailable


def make_audio(sr=22050, n=100):
    return LoadedAudio(y=np.zeros(n), sr=sr, duration_seconds=n / sr, original_sr=44100, original_channels=2)


@dataclass
class FakeEvent:
    swar: str = "Sa"


@dataclass
class FakeTranscription:
    events: list = field(default_factory=lambda: [FakeEvent()])
    contour: list = field(default_factory=list)
    tonic_hz: float = 130.0


@dataclass
class FakeTonicCandidate:
    frequency_hz: float = 130.0
    confidence: float = 0.8


class FakeTonicResult:
    def __init__(self, detected_hz=130.0, confidence=0.8, method="heuristic-multi-evidence"):
        self.detected_hz = detected_hz
        self.confidence = confidence
        self.method = method
        self.candidates = [FakeTonicCandidate()]


@dataclass
class FakeRagaCandidate:
    name: str = "Yaman"


@dataclass
class FakeRhythm:
    tempo_bpm: float = 120.0


@dataclass
class FakeTaan:
    index: int = 0


@dataclass
class FakeSection:
    label: str = "alap"


class TestRunAnalysis:
    def _setup(self, monkeypatch, tmp_path):
        monkeypatch.setattr(repository, "_jobs", {})
        monkeypatch.setattr(repository, "RESULTS_DIR", tmp_path)
        job_id = "job-1"
        repository.create_job(job_id, "song.wav", "/tmp/song.wav")

        monkeypatch.setattr(pipeline, "load_audio", lambda path: make_audio())
        monkeypatch.setattr(
            pipeline, "separate_vocals", lambda jid, path: {"vocals_path": "v.wav", "accompaniment_path": "a.wav"}
        )
        monkeypatch.setattr(pipeline, "track_pitch", lambda y, sr: object())
        monkeypatch.setattr(pipeline, "detect_tonic", lambda pt, **kw: FakeTonicResult())
        monkeypatch.setattr(pipeline, "transcribe_swars", lambda pt, tonic_hz: FakeTranscription())
        monkeypatch.setattr(pipeline, "swar_distribution", lambda events: {"Sa": 1.0})
        monkeypatch.setattr(pipeline, "identify_raga", lambda events: [FakeRagaCandidate()])
        monkeypatch.setattr(pipeline, "detect_tempo_and_beats", lambda y, sr: FakeRhythm())
        monkeypatch.setattr(pipeline, "detect_taans", lambda events: [FakeTaan()])
        monkeypatch.setattr(pipeline, "detect_sections", lambda events, duration: [FakeSection()])
        return job_id

    def test_completes_successfully_with_vocal_separation_available(self, monkeypatch, tmp_path):
        job_id = self._setup(monkeypatch, tmp_path)
        pipeline.run_analysis(job_id, "/tmp/song.wav")
        job = repository.get_job(job_id)
        assert job.status == "completed"
        assert job.progress == 1.0
        assert job.result["pitch_analysis_source"] == "vocals"
        assert job.result["tonic"]["detected_hz"] == 130.0
        assert job.result["swar_distribution"] == {"Sa": 1.0}
        assert job.result["raga_candidates"] == [{"name": "Yaman"}]
        assert job.result["rhythm"] == {"tempo_bpm": 120.0}
        assert job.result["experimental_modules"]["source_separation"]["status"] == "available"

    def test_falls_back_to_the_full_mix_when_separation_is_unavailable(self, monkeypatch, tmp_path):
        job_id = self._setup(monkeypatch, tmp_path)
        monkeypatch.setattr(
            pipeline, "separate_vocals", lambda jid, path: (_ for _ in ()).throw(SeparationUnavailable("no model"))
        )
        pipeline.run_analysis(job_id, "/tmp/song.wav")
        job = repository.get_job(job_id)
        assert job.status == "completed"
        assert job.result["pitch_analysis_source"] == "full_mix"
        assert job.separation_status == "failed"
        assert job.separation_error == "no model"
        assert job.result["experimental_modules"]["source_separation"]["status"] == "unavailable"

    def test_honors_a_manual_tonic_override(self, monkeypatch, tmp_path):
        job_id = self._setup(monkeypatch, tmp_path)
        pipeline.run_analysis(job_id, "/tmp/song.wav", manual_tonic_hz=150.0)
        job = repository.get_job(job_id)
        assert job.result["tonic"]["detected_hz"] == 150.0
        assert job.result["tonic"]["confidence"] == 1.0
        assert job.result["tonic"]["method"] == "manual-override"

    def test_fails_the_job_when_no_tonic_can_be_detected(self, monkeypatch, tmp_path):
        job_id = self._setup(monkeypatch, tmp_path)
        monkeypatch.setattr(pipeline, "detect_tonic", lambda pt, **kw: FakeTonicResult(detected_hz=0.0, confidence=0.0))
        pipeline.run_analysis(job_id, "/tmp/song.wav")
        job = repository.get_job(job_id)
        assert job.status == "failed"
        assert "tonic" in job.error.lower()

    def test_a_failed_rhythm_detection_does_not_fail_the_whole_job(self, monkeypatch, tmp_path):
        job_id = self._setup(monkeypatch, tmp_path)

        def raise_err(y, sr):
            raise RuntimeError("beat tracking blew up")

        monkeypatch.setattr(pipeline, "detect_tempo_and_beats", raise_err)
        pipeline.run_analysis(job_id, "/tmp/song.wav")
        job = repository.get_job(job_id)
        assert job.status == "completed"
        assert job.result["rhythm"] is None

    def test_an_unexpected_exception_anywhere_fails_the_job_with_its_message(self, monkeypatch, tmp_path):
        job_id = self._setup(monkeypatch, tmp_path)
        monkeypatch.setattr(pipeline, "load_audio", lambda path: (_ for _ in ()).throw(OSError("disk read failed")))
        pipeline.run_analysis(job_id, "/tmp/song.wav")
        job = repository.get_job(job_id)
        assert job.status == "failed"
        assert job.error == "disk read failed"
        assert job.progress == 1.0
