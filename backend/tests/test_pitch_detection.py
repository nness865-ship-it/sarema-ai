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
