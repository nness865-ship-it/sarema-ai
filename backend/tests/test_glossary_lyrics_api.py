from dataclasses import asdict

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.analysis.glossary import GLOSSARY
from app.api import glossary, lyrics
from app.llm.lyric_assistant_agent import LANGUAGES, LyricAssistantError, THEMES

app = FastAPI()
app.include_router(glossary.router, prefix="/api")
app.include_router(lyrics.router, prefix="/api")
client = TestClient(app)


class TestGlossaryApi:
    def test_returns_every_glossary_entry(self):
        resp = client.get("/api/glossary")
        assert resp.status_code == 200
        assert resp.json() == [asdict(g) for g in GLOSSARY]

    def test_returns_a_list_with_the_same_length_as_the_source_glossary(self):
        resp = client.get("/api/glossary")
        assert len(resp.json()) == len(GLOSSARY)


class TestLyricsOptionsApi:
    def test_returns_the_known_languages_and_themes(self):
        resp = client.get("/api/lyrics/options")
        assert resp.status_code == 200
        body = resp.json()
        assert body["languages"] == list(LANGUAGES)
        assert body["themes"] == list(THEMES)


class TestGenerateLyricsApi:
    def test_returns_the_generated_lines_on_success(self, monkeypatch):
        monkeypatch.setattr(lyrics, "generate_lyrics", lambda language, theme, raga_name: ["line one", "line two"])
        resp = client.post("/api/lyrics/generate", json={"language": "Hindi", "theme": "devotion"})
        assert resp.status_code == 200
        assert resp.json() == {"lines": ["line one", "line two"]}

    def test_passes_the_optional_raga_name_through(self, monkeypatch):
        captured = {}

        def fake_generate(language, theme, raga_name):
            captured["raga_name"] = raga_name
            return []

        monkeypatch.setattr(lyrics, "generate_lyrics", fake_generate)
        client.post("/api/lyrics/generate", json={"language": "Hindi", "theme": "devotion", "raga_name": "Yaman"})
        assert captured["raga_name"] == "Yaman"

    def test_defaults_the_raga_name_to_none_when_omitted(self, monkeypatch):
        captured = {}

        def fake_generate(language, theme, raga_name):
            captured["raga_name"] = raga_name
            return []

        monkeypatch.setattr(lyrics, "generate_lyrics", fake_generate)
        client.post("/api/lyrics/generate", json={"language": "Hindi", "theme": "devotion"})
        assert captured["raga_name"] is None

    def test_maps_a_lyric_assistant_error_to_a_422(self, monkeypatch):
        def fake_generate(language, theme, raga_name):
            raise LyricAssistantError("the model returned malformed lyrics")

        monkeypatch.setattr(lyrics, "generate_lyrics", fake_generate)
        resp = client.post("/api/lyrics/generate", json={"language": "Hindi", "theme": "devotion"})
        assert resp.status_code == 422
        assert resp.json()["detail"] == "the model returned malformed lyrics"

    def test_rejects_a_request_missing_required_fields(self):
        resp = client.post("/api/lyrics/generate", json={"language": "Hindi"})
        assert resp.status_code == 422
