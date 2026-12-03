import io

import numpy as np
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api import tuner
from app.audio.pitch_detection import PitchTrack
from app.audio.preprocessing import LoadedAudio


def make_client():
    app = FastAPI()
    app.include_router(tuner.router, prefix="/api")
    return TestClient(app)


def fake_pitch_track(hz_values, voiced):
    n = len(hz_values)
    return PitchTrack(
        times=np.arange(n, dtype=float),
        f0_hz=np.array(hz_values, dtype=float),
        voiced_flag=np.array(voiced, dtype=bool),
        voiced_prob=np.full(n, 0.9),
    )


def patch_pipeline(monkeypatch, pitch_track):
    monkeypatch.setattr(tuner, "load_audio", lambda path: LoadedAudio(
        y=np.zeros(100), sr=16000, duration_seconds=1.0, original_sr=16000, original_channels=1,
    ))
    monkeypatch.setattr(tuner, "track_pitch", lambda y, sr: pitch_track)


def post_chunk(client, tonic_hz=261.6):
    return client.post(
        "/api/tuner/detect",
        files={"file": ("chunk.webm", io.BytesIO(b"fake audio bytes"), "audio/webm")},
        data={"tonic_hz": str(tonic_hz)},
    )


class TestDetectPitch:
    def test_rejects_a_non_positive_tonic(self):
        client = make_client()
        resp = post_chunk(client, tonic_hz=0)
        assert resp.status_code == 400

    def test_rejects_a_negative_tonic(self):
        client = make_client()
        resp = post_chunk(client, tonic_hz=-10)
        assert resp.status_code == 400

    def test_reports_unvoiced_when_no_frame_is_voiced(self, monkeypatch):
        patch_pipeline(monkeypatch, fake_pitch_track([np.nan, np.nan], [False, False]))
        client = make_client()
        resp = post_chunk(client)
        assert resp.status_code == 200
        assert resp.json() == {"voiced": False}

    def test_reports_the_tonic_itself_as_sa_at_zero_cents(self, monkeypatch):
        patch_pipeline(monkeypatch, fake_pitch_track([261.6, 261.6], [True, True]))
        client = make_client()
        resp = post_chunk(client, tonic_hz=261.6)
        assert resp.status_code == 200
        body = resp.json()
        assert body["voiced"] is True
        assert body["sargam"] == "Sa"
        assert abs(body["cents_from_sa"]) < 1.0

    def test_response_has_the_full_voiced_shape(self, monkeypatch):
        patch_pipeline(monkeypatch, fake_pitch_track([261.6, 261.6], [True, True]))
        client = make_client()
        resp = post_chunk(client)
        body = resp.json()
        assert set(body.keys()) == {
            "voiced", "hz", "cents_from_sa", "swar", "sargam", "octave",
            "octave_label", "deviation_cents", "confidence",
        }

    def test_ignores_leading_unvoiced_frames_and_averages_only_recent_voiced_ones(self, monkeypatch):
        # a stray early unvoiced NaN frame, then stable voiced frames at the tonic -
        # the reading should reflect the voiced tail, not be skewed by the NaN.
        patch_pipeline(monkeypatch, fake_pitch_track(
            [np.nan, 523.2, 261.6, 261.6, 261.6],
            [False, True, True, True, True],
        ))
        client = make_client()
        resp = post_chunk(client, tonic_hz=261.6)
        body = resp.json()
        assert body["voiced"] is True
        # dominated by the three 261.6Hz frames, not the single octave-high outlier
        assert abs(body["cents_from_sa"]) < 300

    def test_returns_422_when_the_audio_chunk_cannot_be_decoded(self, monkeypatch):
        def boom(path):
            raise RuntimeError("not a real audio file")
        monkeypatch.setattr(tuner, "load_audio", boom)
        client = make_client()
        resp = post_chunk(client)
        assert resp.status_code == 422

    def test_rejects_a_chunk_over_the_size_cap(self, monkeypatch):
        monkeypatch.setattr(tuner, "MAX_CHUNK_BYTES", 10)
        client = make_client()
        resp = post_chunk(client)
        assert resp.status_code == 400
