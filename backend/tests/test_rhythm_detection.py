import pytest

from app.audio.rhythm_detection import KNOWN_TAALS, build_matra_grid


def test_build_matra_grid_unknown_taal_raises():
    with pytest.raises(ValueError):
        build_matra_grid("NotARealTaal", [0.0, 0.5, 1.0], sam_time=0.0, duration=2.0)


def test_build_matra_grid_known_taal_metadata_passthrough():
    taal = KNOWN_TAALS["Teentaal"]
    grid = build_matra_grid("Teentaal", [0.0, 0.5, 1.0, 1.5], sam_time=0.0, duration=4.0)
    assert grid["taal"] == "Teentaal"
    assert grid["matras_per_avartan"] == taal.matras
    assert grid["taali_matras"] == taal.taali
    assert grid["khali_matras"] == taal.khali


def test_build_matra_grid_sam_is_matra_one_and_flagged():
    grid = build_matra_grid("Teentaal", [0.0, 0.5, 1.0, 1.5], sam_time=0.0, duration=4.0)
    sam_entries = [m for m in grid["grid"] if abs(m["time"] - 0.0) < 1e-6]
    assert len(sam_entries) == 1
    assert sam_entries[0]["matra"] == 1
    assert sam_entries[0]["is_sam"] is True
    assert sam_entries[0]["is_taali"] is True  # matra 1 is always also a taali in Teentaal


def test_build_matra_grid_matra_numbers_cycle_within_taal_length():
    grid = build_matra_grid("Rupak", [0.0, 1.0, 2.0], sam_time=0.0, duration=14.0)
    matra_numbers = [m["matra"] for m in grid["grid"]]
    assert max(matra_numbers) <= 7  # Rupak has 7 matras
    assert min(matra_numbers) >= 1


def test_build_matra_grid_khali_flag_matches_taal_definition():
    taal = KNOWN_TAALS["Teentaal"]
    grid = build_matra_grid("Teentaal", [0.0, 0.5, 1.0, 1.5], sam_time=0.0, duration=2.0)
    for m in grid["grid"]:
        assert m["is_khali"] == (m["matra"] in taal.khali)
        assert m["is_taali"] == (m["matra"] in taal.taali)
        assert m["is_sam"] == (m["matra"] == 1)


def test_build_matra_grid_handles_sam_not_at_zero():
    # sam_time in the middle of the clip must still produce matras covering
    # the full [0, duration) range, including before sam_time.
    grid = build_matra_grid("Dadra", [], sam_time=2.0, duration=5.0)
    times = [m["time"] for m in grid["grid"]]
    assert all(0 <= t < 5.0 for t in times)
    assert any(abs(t - 2.0) < 1e-6 for t in times)


def test_build_matra_grid_falls_back_to_120bpm_with_insufficient_beats():
    grid = build_matra_grid("Keharwa", [0.3], sam_time=0.0, duration=1.0)
    assert grid["matra_interval_seconds"] == pytest.approx(60.0 / 120, abs=1e-6)
