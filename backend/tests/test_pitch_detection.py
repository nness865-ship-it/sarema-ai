import numpy as np

from app.audio.pitch_detection import hz_to_cents


def test_hz_to_cents_same_as_reference_is_zero():
    cents = hz_to_cents(np.array([220.0]), reference_hz=220.0)
    assert cents[0] == 0.0


def test_hz_to_cents_one_octave_up_is_1200():
    cents = hz_to_cents(np.array([440.0]), reference_hz=220.0)
    assert np.isclose(cents[0], 1200.0)


def test_hz_to_cents_one_octave_down_is_minus_1200():
    cents = hz_to_cents(np.array([110.0]), reference_hz=220.0)
    assert np.isclose(cents[0], -1200.0)


def test_hz_to_cents_handles_nan_without_raising():
    cents = hz_to_cents(np.array([np.nan, 220.0]), reference_hz=220.0)
    assert np.isnan(cents[0])
    assert np.isclose(cents[1], 0.0)


def test_hz_to_cents_perfect_fifth_is_about_702_cents():
    # A 3:2 frequency ratio (perfect fifth) is ~702 cents in 12-TET.
    cents = hz_to_cents(np.array([330.0]), reference_hz=220.0)
    assert np.isclose(cents[0], 701.96, atol=0.1)


# --- clean_pitch_track -----------------------------------------------------

from app.audio.pitch_detection import PitchTrack, clean_pitch_track

DT = 256 / 22050


def _track(hz_values):
    f0 = np.array(hz_values, dtype=float)
    voiced = np.isfinite(f0)
    return PitchTrack(times=np.arange(len(f0)) * DT, f0_hz=f0, voiced_flag=voiced, voiced_prob=voiced.astype(float))


def test_clean_folds_brief_octave_errors_back():
    hz = [220.0] * 40
    hz[18:22] = [440.0] * 4  # pYIN doubling for 4 frames
    hz[30:32] = [110.0] * 2  # and halving for 2
    out = clean_pitch_track(_track(hz))
    assert np.allclose(out.f0_hz, 220.0)


def test_clean_keeps_a_real_held_octave_leap():
    hz = [220.0] * 60 + [440.0] * 60 + [220.0] * 60  # ~0.7s each: Sa, taar Sa, Sa
    out = clean_pitch_track(_track(hz))
    assert np.allclose(out.f0_hz, hz)


def test_clean_drops_voiced_blips_too_short_to_be_notes():
    hz = [np.nan] * 20 + [300.0] * 2 + [np.nan] * 20 + [220.0] * 30
    out = clean_pitch_track(_track(hz))
    assert not out.voiced_flag[20:22].any()
    assert np.isnan(out.f0_hz[20:22]).all()
    assert out.voiced_flag[42:].all()


def test_clean_leaves_ordinary_singing_untouched():
    rng = np.random.default_rng(0)
    cents = np.concatenate([np.full(40, c) for c in (0, 200, 400, 500, 700, 900, 1100, 1200)]) + rng.normal(0, 5, 320)
    hz = 220.0 * 2 ** (cents / 1200)
    out = clean_pitch_track(_track(hz))
    assert np.allclose(out.f0_hz, hz)
