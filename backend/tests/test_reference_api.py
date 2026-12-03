from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api import reference


def make_client():
    app = FastAPI()
    app.include_router(reference.router, prefix="/api")
    return TestClient(app)


class TestGetForms:
    def test_queries_the_performance_structure_source_with_the_expected_headings(self, monkeypatch):
        captured = {}

        def fake_get_chunks_by_heading(source, headings):
            captured["source"] = source
            captured["headings"] = headings
            return []

        monkeypatch.setattr(reference, "get_chunks_by_heading", fake_get_chunks_by_heading)
        make_client().get("/api/reference/forms")
        assert captured["source"] == "performance_structure"
        assert captured["headings"] == reference.FORM_HEADINGS

    def test_reorders_results_to_match_form_headings_regardless_of_corpus_order(self, monkeypatch):
        # the underlying knowledge base can return chunks in any order -
        # the reference page must always present them in FORM_HEADINGS order.
        out_of_order = [
            {"source": "performance_structure", "heading": "Tappa", "text": "..."},
            {"source": "performance_structure", "heading": "Khayal", "text": "..."},
            {"source": "performance_structure", "heading": "Dhrupad", "text": "..."},
        ]
        monkeypatch.setattr(reference, "get_chunks_by_heading", lambda source, headings: out_of_order)
        resp = make_client().get("/api/reference/forms")
        assert resp.status_code == 200
        headings = [item["heading"] for item in resp.json()]
        assert headings == ["Khayal", "Dhrupad", "Tappa"]

    def test_silently_omits_a_heading_that_is_missing_from_the_knowledge_base(self, monkeypatch):
        only_khayal = [{"source": "performance_structure", "heading": "Khayal", "text": "..."}]
        monkeypatch.setattr(reference, "get_chunks_by_heading", lambda source, headings: only_khayal)
        resp = make_client().get("/api/reference/forms")
        assert resp.status_code == 200
        assert [item["heading"] for item in resp.json()] == ["Khayal"]

    def test_returns_an_empty_list_when_nothing_matches(self, monkeypatch):
        monkeypatch.setattr(reference, "get_chunks_by_heading", lambda source, headings: [])
        resp = make_client().get("/api/reference/forms")
        assert resp.status_code == 200
        assert resp.json() == []

    def test_requires_no_authentication(self, monkeypatch):
        monkeypatch.setattr(reference, "get_chunks_by_heading", lambda source, headings: [])
        resp = make_client().get("/api/reference/forms")
        assert resp.status_code == 200
