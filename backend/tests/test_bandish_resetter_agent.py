import json

import pytest

from app.llm import bandish_resetter_agent as agent
from app.llm.bandish_resetter_agent import (
    BandishResetError,
    _force_known_taal_roles,
    _pad_to_full_avartans,
    _redistribute_notes_evenly,
    reimagine_bandish,
)


class FakeMessage:
    def __init__(self, content):
        self.content = content


def set_llm_response(monkeypatch, data):
    monkeypatch.setattr(agent, "llm_chat", lambda **kw: {"message": FakeMessage(json.dumps(data))})


def matra(role="none", notes=None):
    return {"role": role, "notes": notes if notes is not None else [{"swar": "Sa", "syllable": None}]}


class TestReimagineBandish:
    def test_rejects_an_empty_description(self):
        with pytest.raises(BandishResetError):
            reimagine_bandish("   ", "Teentaal")

    def test_raises_a_friendly_error_when_the_llm_call_fails(self, monkeypatch):
        def boom(**kw):
            raise RuntimeError("down")
        monkeypatch.setattr(agent, "llm_chat", boom)
        with pytest.raises(BandishResetError):
            reimagine_bandish("a simple bandish", "Teentaal")

    def test_raises_a_friendly_error_on_invalid_json(self, monkeypatch):
        monkeypatch.setattr(agent, "llm_chat", lambda **kw: {"message": FakeMessage("not json")})
        with pytest.raises(BandishResetError):
            reimagine_bandish("a simple bandish", "Teentaal")

    def test_raises_a_friendly_error_when_matras_is_missing_or_empty(self, monkeypatch):
        set_llm_response(monkeypatch, {"matras": []})
        with pytest.raises(BandishResetError):
            reimagine_bandish("a simple bandish", "Teentaal")

    def test_maps_an_unknown_swar_code_to_none(self, monkeypatch):
        set_llm_response(monkeypatch, {"matras": [{"role": "sam", "notes": [{"swar": "Zz", "syllable": "la"}]}] * 16})
        result = reimagine_bandish("a simple bandish", "Teentaal")
        assert all(n["swar"] is None for m in result for n in m["notes"])

    def test_discards_a_non_string_syllable(self, monkeypatch):
        set_llm_response(monkeypatch, {"matras": [{"role": "sam", "notes": [{"swar": "Sa", "syllable": 123}]}] * 16})
        result = reimagine_bandish("a simple bandish", "Teentaal")
        assert all(n["syllable"] is None for m in result for n in m["notes"])

    def test_overrides_roles_to_match_the_known_taal_structure(self, monkeypatch):
        # even if the model sends every role as "none", the real Teentaal
        # taali/khali/sam positions should be forced onto the output.
        set_llm_response(monkeypatch, {"matras": [{"role": "none", "notes": [{"swar": "Sa", "syllable": None}]}] * 16})
        result = reimagine_bandish("a simple bandish", "Teentaal")
        assert result[0]["role"] == "sam"  # matra 1
        assert result[4]["role"] == "taali"  # matra 5
        assert result[8]["role"] == "khali"  # matra 9
        assert result[12]["role"] == "taali"  # matra 13
        assert result[1]["role"] == "none"


class TestPadToFullAvartans:
    def test_pads_a_partial_cycle_up_to_the_next_full_avartan(self):
        matras = [matra() for _ in range(18)]  # 18 is not a multiple of Teentaal's 16
        padded = _pad_to_full_avartans(matras, "Teentaal")
        assert len(padded) == 32

    def test_leaves_an_exact_multiple_untouched(self):
        matras = [matra() for _ in range(16)]
        padded = _pad_to_full_avartans(matras, "Teentaal")
        assert len(padded) == 16

    def test_leaves_an_unknown_taal_name_untouched(self):
        matras = [matra() for _ in range(5)]
        padded = _pad_to_full_avartans(matras, "NotARealTaal")
        assert len(padded) == 5


class TestForceKnownTaalRoles:
    def test_leaves_an_unknown_taal_name_untouched(self):
        matras = [matra(role="none") for _ in range(5)]
        result = _force_known_taal_roles(matras, "NotARealTaal")
        assert all(m["role"] == "none" for m in result)

    def test_cycles_roles_correctly_across_more_than_one_avartan(self):
        matras = [matra(role="none") for _ in range(32)]  # 2 full Teentaal avartans
        result = _force_known_taal_roles(matras, "Teentaal")
        assert result[0]["role"] == "sam"
        assert result[16]["role"] == "sam"  # start of the second avartan
        assert result[24]["role"] == "khali"  # matra 9 of the second avartan


class TestRedistributeNotesEvenly:
    def test_leaves_an_empty_matra_list_untouched(self):
        assert _redistribute_notes_evenly([]) == []

    def test_leaves_matras_untouched_when_nothing_has_a_swar(self):
        matras = [matra(notes=[{"swar": None, "syllable": None}]) for _ in range(3)]
        result = _redistribute_notes_evenly(matras)
        assert result == matras

    def test_spreads_a_dumped_note_sequence_evenly_across_all_matras(self):
        notes = [{"swar": s, "syllable": None} for s in ["Sa", "Re", "Ga", "Ma"]]
        matras = [matra(notes=notes), matra(notes=[{"swar": None, "syllable": None}])]
        result = _redistribute_notes_evenly(matras)
        assert [n["swar"] for n in result[0]["notes"]] == ["Sa", "Re"]
        assert [n["swar"] for n in result[1]["notes"]] == ["Ga", "Ma"]

    def test_gives_a_matra_a_rest_when_notes_run_out(self):
        notes = [{"swar": "Sa", "syllable": None}]
        matras = [matra(notes=notes), matra(notes=[{"swar": None, "syllable": None}])]
        result = _redistribute_notes_evenly(matras)
        assert result[0]["notes"] == [{"swar": "Sa", "syllable": None}]
        assert result[1]["notes"] == [{"swar": None, "syllable": None}]

    def test_preserves_note_order_and_syllable_pairing(self):
        notes = [
            {"swar": "Sa", "syllable": "sa"},
            {"swar": "Re", "syllable": "re"},
        ]
        matras = [matra(notes=notes)]
        result = _redistribute_notes_evenly(matras)
        assert result[0]["notes"] == notes
