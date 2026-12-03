from app.analysis.music_theory import nearest_swar, octave_label


def test_nearest_swar_exact_positions():
    for semitone in range(12):
        swar, octave, deviation = nearest_swar(semitone * 100.0)
        assert swar.semitone == semitone
        assert octave == 0
        assert deviation == 0


def test_nearest_swar_negative_cents_wraps_to_lower_octave():
    # -100 cents from Sa is equivalent to 1100 cents (shuddha Ni), one
    # octave down from madhya.
    swar, octave, deviation = nearest_swar(-100.0)
    assert swar.short == "Ni"
    assert octave == -1
    assert deviation == 0


def test_nearest_swar_above_one_octave_wraps_up():
    # 1300 cents = 1200 (one full octave) + 100 (komal Re).
    swar, octave, deviation = nearest_swar(1300.0)
    assert swar.short == "Re_komal"
    assert octave == 1
    assert deviation == 0


def test_nearest_swar_rounds_to_next_octave_boundary():
    # 1150 cents is 50 cents short of a full octave (1200) — closer to the
    # octave-up Sa (semitone 12, which must wrap to semitone 0, octave+1)
    # than to Ni (semitone 11, 100 cents away).
    swar, octave, deviation = nearest_swar(1150.0)
    assert swar.short == "Sa"
    assert octave == 1
    assert deviation == -50


def test_nearest_swar_deviation_is_signed_shruti_bend():
    swar, octave, deviation = nearest_swar(30.0)  # 30 cents sharp of Sa
    assert swar.short == "Sa"
    assert deviation == 30
    assert octave == 0


def test_nearest_swar_two_semitones_flat_wraps_to_lower_octave():
    # -200 cents = 1000 cents one octave down = komal Ni.
    swar, octave, deviation = nearest_swar(-200.0)
    assert swar.short == "Ni_komal"
    assert octave == -1
    assert deviation == 0


def test_octave_label_known_values():
    assert octave_label(0) == "madhya"
    assert octave_label(1) == "taar"
    assert octave_label(-1) == "mandra"
    assert octave_label(2) == "ati-taar"
    assert octave_label(-2) == "ati-mandra"


def test_octave_label_out_of_range_falls_back_by_sign():
    assert octave_label(5) == "ati-taar"
    assert octave_label(-5) == "ati-mandra"
