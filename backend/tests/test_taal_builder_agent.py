import json

import pytest

from app.llm import taal_builder_agent as agent
from app.llm.taal_builder_agent import TaalGenerationError, generate_taal_structure, _repair_degenerate_density


class FakeMessage:
    def __init__(self, content):
        self.content = content


def fake_response(data):
    return {"message": FakeMessage(json.dumps(data))}


def set_llm_response(monkeypatch, data):
    monkeypatch.setattr(agent, "llm_chat", lambda **kw: fake_response(data))


class TestGenerateTaalStructure:
    def test_rejects_an_empty_description(self):
        with pytest.raises(TaalGenerationError):
            generate_taal_structure("   ")

    def test_raises_a_friendly_error_when_the_llm_call_fails(self, monkeypatch):
        def boom(**kw):
            raise RuntimeError("connection refused")
        monkeypatch.setattr(agent, "llm_chat", boom)
        with pytest.raises(TaalGenerationError):
            generate_taal_structure("teentaal, 1 avartan")

    def test_raises_a_friendly_error_on_invalid_json(self, monkeypatch):
        monkeypatch.setattr(agent, "llm_chat", lambda **kw: {"message": FakeMessage("not json")})
        with pytest.raises(TaalGenerationError):
            generate_taal_structure("teentaal")

    def test_raises_a_friendly_error_when_matras_key_is_missing(self, monkeypatch):
        set_llm_response(monkeypatch, {"not_matras": []})
        with pytest.raises(TaalGenerationError):
            generate_taal_structure("teentaal")

    def test_raises_a_friendly_error_when_matras_is_empty(self, monkeypatch):
        set_llm_response(monkeypatch, {"matras": []})
        with pytest.raises(TaalGenerationError):
            generate_taal_structure("teentaal")

    def test_raises_a_friendly_error_when_matras_is_not_a_list(self, monkeypatch):
        set_llm_response(monkeypatch, {"matras": "not a list"})
        with pytest.raises(TaalGenerationError):
            generate_taal_structure("teentaal")

    def test_normalizes_an_invalid_role_to_none(self, monkeypatch):
        set_llm_response(monkeypatch, {"matras": [{"role": "bogus", "bols": ["dha"]}]})
        result = generate_taal_structure("one beat")
        assert result[0]["role"] == "none"

    def test_keeps_a_valid_role(self, monkeypatch):
        set_llm_response(monkeypatch, {"matras": [{"role": "sam", "bols": ["dha"]}]})
        result = generate_taal_structure("one beat")
        assert result[0]["role"] == "sam"

    def test_fills_a_missing_bols_list_with_a_single_rest_slot(self, monkeypatch):
        # the rest token itself isn't a valid BOL_NAMES entry, so it is
        # sanitized down to a single None slot, same as any unknown bol.
        set_llm_response(monkeypatch, {"matras": [{"role": "none", "bols": []}]})
        result = generate_taal_structure("one silent beat")
        assert result[0]["bols"] == [None]

    def test_maps_an_unknown_bol_name_to_none(self, monkeypatch):
        set_llm_response(monkeypatch, {"matras": [{"role": "none", "bols": ["not_a_real_bol"]}]})
        result = generate_taal_structure("one beat")
        assert result[0]["bols"] == [None]

    def test_keeps_a_known_bol_name(self, monkeypatch):
        set_llm_response(monkeypatch, {"matras": [{"role": "none", "bols": ["dha", "ge"]}]})
        result = generate_taal_structure("one beat")
        assert result[0]["bols"] == ["dha", "ge"]

    def test_truncates_to_max_matras(self, monkeypatch):
        many = [{"role": "none", "bols": ["dha"]} for _ in range(agent.MAX_MATRAS + 10)]
        set_llm_response(monkeypatch, {"matras": many})
        result = generate_taal_structure("a very long taal")
        assert len(result) == agent.MAX_MATRAS

    def test_truncates_bols_per_matra_to_max_density(self, monkeypatch):
        dense_matra = {"role": "none", "bols": ["dha"] * (agent.MAX_DENSITY + 5)}
        set_llm_response(monkeypatch, {"matras": [dense_matra]})
        result = generate_taal_structure("one very dense beat")
        assert len(result[0]["bols"]) == agent.MAX_DENSITY

    def test_treats_a_malformed_matra_entry_as_an_empty_one(self, monkeypatch):
        set_llm_response(monkeypatch, {"matras": ["not a dict"]})
        result = generate_taal_structure("one beat")
        assert result[0] == {"role": "none", "bols": [None]}


class TestRepairDegenerateDensity:
    def test_leaves_a_single_matra_untouched(self):
        matras = [{"role": "sam", "bols": ["dha"]}]
        assert _repair_degenerate_density(matras) == matras

    def test_leaves_an_already_fully_populated_sequence_untouched(self):
        matras = [{"role": "sam", "bols": ["dha"]}, {"role": "none", "bols": ["ge"]}]
        assert _repair_degenerate_density(matras) == matras

    def test_redistributes_a_dumped_sequence_one_bol_per_matra(self):
        matras = [
            {"role": "sam", "bols": ["dha", "ge", "na"]},
            {"role": "taali", "bols": [None]},
            {"role": "none", "bols": [None]},
        ]
        repaired = _repair_degenerate_density(matras)
        assert [m["bols"] for m in repaired] == [["dha"], ["ge"], ["na"]]
        # roles (sam/taali placement) are preserved, not overwritten
        assert [m["role"] for m in repaired] == ["sam", "taali", "none"]

    def test_leaves_the_sequence_untouched_when_no_matra_holds_the_full_dump(self):
        matras = [
            {"role": "sam", "bols": ["dha", "ge"]},
            {"role": "none", "bols": [None]},
            {"role": "none", "bols": [None]},
        ]
        assert _repair_degenerate_density(matras) == matras
