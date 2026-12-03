from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api import raga


def make_client():
    app = FastAPI()
    app.include_router(raga.router, prefix="/api")
    return TestClient(app)


class TestGetRagaLibrary:
    def test_returns_an_entry_for_every_known_raga(self):
        client = make_client()
        resp = client.get("/api/raga/library")
        assert resp.status_code == 200
        body = resp.json()
        assert len(body) > 0
        names = [r["name"] for r in body]
        assert "Yaman" in names

    def test_each_entry_resolves_vadi_and_samvadi_to_full_swar_info(self):
        client = make_client()
        resp = client.get("/api/raga/library")
        yaman = next(r for r in resp.json() if r["name"] == "Yaman")
        assert yaman["vadi"]["sargam"]
        assert yaman["vadi"]["display"]
        assert yaman["samvadi"]["sargam"]

    def test_varjit_list_only_includes_resolvable_swars(self):
        client = make_client()
        resp = client.get("/api/raga/library")
        bhupali = next(r for r in resp.json() if r["name"] == "Bhupali")
        assert len(bhupali["varjit"]) > 0
        for v in bhupali["varjit"]:
            assert v["sargam"]


class TestGetRagaLibraryPhrase:
    def test_returns_the_pakad_by_default(self):
        client = make_client()
        resp = client.get("/api/raga/library/Yaman/phrase")
        assert resp.status_code == 200
        body = resp.json()
        assert body["raga"] == "Yaman"
        assert body["phrase_type"] == "pakad"
        assert len(body["notes"]) > 0

    def test_returns_a_different_phrase_type_when_requested(self):
        client = make_client()
        resp = client.get("/api/raga/library/Yaman/phrase", params={"phrase_type": "aroh"})
        assert resp.json()["phrase_type"] == "aroh"

    def test_returns_a_generated_taan_phrase(self):
        client = make_client()
        resp = client.get("/api/raga/library/Yaman/phrase", params={"phrase_type": "taan"})
        assert resp.status_code == 200
        assert len(resp.json()["notes"]) > 0

    def test_404s_for_an_unknown_raga(self):
        client = make_client()
        resp = client.get("/api/raga/library/NotARealRaga/phrase")
        assert resp.status_code == 404

    def test_400s_for_an_unknown_phrase_type(self):
        client = make_client()
        resp = client.get("/api/raga/library/Yaman/phrase", params={"phrase_type": "not_a_real_type"})
        assert resp.status_code == 400

    def test_each_note_in_the_response_carries_sargam_display_and_semitone(self):
        client = make_client()
        resp = client.get("/api/raga/library/Yaman/phrase")
        for note in resp.json()["notes"]:
            assert set(note.keys()) == {"short", "sargam", "display", "semitone"}
