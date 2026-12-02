# SaReMa AI — Understand Hindustani Classical Music

An AI-assisted Hindustani classical music analysis platform. Upload a recording and get
pitch tracking, tonic (Sa) detection with manual correction, and swar (note) transcription
relative to the detected tonic, with synchronized playback and interactive visualizations.

**This is Phase 1 of the project** (see "What's implemented" below). It is a real,
working application built on DSP, not a mockup — but it is not yet the full ML-powered
platform (raga ID, taal analysis, taan detection, source separation) described in the
long-term vision. Those stages need trained models and annotated data that don't exist
yet; rather than fake their output, the API and UI expose them as explicitly
unavailable/experimental.

## What's implemented (Phase 1)

| Feature | Status | How |
|---|---|---|
| Audio upload (WAV/MP3/FLAC/M4A/OGG, drag-drop) | ✅ Working | FastAPI + validation |
| Waveform playback, seek, click-to-play swar events | ✅ Working | WaveSurfer.js |
| Pitch tracking | ✅ Working (DSP) | librosa pYIN |
| Tonic (Sa) detection, confidence, alternative candidates | ✅ Working (heuristic) | pitch-class histogram + fifth/fourth interval scoring + octave search |
| Manual tonic correction + re-analysis | ✅ Working | `/api/tonic/correct` |
| Swar transcription (12 positions, octave, cents, confidence, stable vs. ornamented) | ✅ Working (rule-based segmentation) | `app/analysis/swar_transcription.py` |
| Continuous pitch contour (cents from Sa) alongside discrete notes | ✅ Working | not forced into note labels during transitions |
| Swar distribution chart | ✅ Working | |
| Export (CSV, JSON, plain sargam text) | ✅ Working | `/api/export` |
| Long-recording segmentation helper | ✅ Implemented | `app/audio/preprocessing.py` (`iter_segments`), not yet wired into the pitch pipeline (librosa.pyin currently runs on the full track) |
| Background processing + progress polling | ✅ Working | threaded job + `/status` polling |
| Vocal/accompaniment source separation | 🧪 Not implemented | needs Demucs integration (Phase 2+) |
| Raga identification | 🧪 Not implemented | needs raga knowledge base + trained/scored classifier |
| Taan detection | 🧪 Not implemented | needs trained detector + labeled taan data |
| Taal / tempo / matra / sam / khali | 🧪 Not implemented | needs trained rhythm model |
| Alap / section detection | 🧪 Not implemented | needs trained section-boundary model |
| Dataset manager / training pipeline / model training UI | 🧪 Not implemented | Phase 2 |

The app's own "Detected Sa" panel and the unimplemented-features notice are generated
from the same backend contract (`/api/models/status`), so the UI never silently claims
more than the backend can actually do.

## Architecture

```
backend/
  app/
    api/            upload, analyze/status/result, tonic/correct, export, audio stream
    audio/           preprocessing (load/resample/segment), pYIN pitch tracking, tonic detection
    analysis/        music theory (swar/cents/octave tables), swar transcription, pipeline orchestration
    database/        in-memory + JSON-backed job store
    utils/           config, logging, validation
  storage/           uploads/ and results/ (gitignored)
  dataset/, trained_models/   scaffolding for Phase 2 (empty — no model is trained yet)
  requirements.txt

frontend/
  src/
    components/      Uploader, WaveformPlayer, PitchContourChart, SwarTimeline,
                      SwarDistribution, TonicPanel, ExperimentalNotice, ExportMenu, ProgressIndicator
    services/api.ts   typed fetch client
    types/analysis.ts  TS types mirroring the backend result schema
    App.tsx           single-page analysis workspace (upload -> poll -> results)
```

## Setup (macOS)

Requires: Homebrew, Python 3.11 (the system/default `python3` may be newer than ML
libraries currently support — this project pins a 3.11 venv for that reason), Node 18+,
ffmpeg.

```bash
brew install python@3.11 ffmpeg node
```

### Backend

```bash
cd backend
/opt/homebrew/bin/python3.11 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Backend runs at `http://127.0.0.1:8000`. Health check: `curl http://127.0.0.1:8000/api/health`.

### Frontend

```bash
cd frontend
npm install
npm run dev
```

Frontend runs at `http://localhost:5173` and talks to the backend via `VITE_API_BASE`
in `frontend/.env` (defaults to `http://127.0.0.1:8000/api`).

### Using it

1. Open `http://localhost:5173`.
2. Drop in a Hindustani recording (WAV/MP3/FLAC/M4A/OGG).
3. Wait for analysis (pitch tracking -> tonic detection -> swar transcription).
4. If the detected Sa sounds wrong (common with tanpura harmonics/octave ambiguity),
   click "Correct" and either pick a listed alternative candidate or type the right
   Hz — this re-runs transcription against the corrected tonic.
5. Click any swar block in the timeline to jump playback there. Export CSV/JSON/sargam
   text from the top-right menu.

## API

- `POST /api/upload` — multipart file upload, returns `job_id`
- `POST /api/analyze` — `{job_id, manual_tonic_hz?}`, starts background analysis
- `GET /api/analyze/{job_id}/status` — polling: `status`, `stage`, `progress`
- `GET /api/analyze/{job_id}/result` — full result once `status == "completed"`
- `POST /api/tonic/correct` — `{job_id, tonic_hz}`, re-runs transcription with the given tonic
- `POST /api/export` — `{job_id, format: "csv"|"json"|"sargam"}`
- `GET /api/audio/{job_id}` — streams the original uploaded audio for playback
- `GET /api/models/status` — which capabilities are DSP/heuristic vs. trained vs. unavailable

## Known limitations (be upfront about these)

- **Tonic detection is a heuristic, not a trained model.** It scores pitch-class
  histogram peaks by fifth/fourth drone support, which works well on recordings with a
  real tanpura drone and sustained melodic tones, but can pick a harmonic/subdominant on
  short or sparse clips. This is exactly why manual correction exists and is a first-class
  feature, not an afterthought.
- **Swar transcription is rule-based segmentation**, not a trained classifier. It will
  correctly track genuinely held notes but is not a substitute for a model trained on
  annotated Hindustani recordings across singers/registers (Phase 2 of the long-term plan).
- **No source separation.** Pitch tracking runs on the full mixed recording; heavy
  accompaniment (harmonium, sarangi) can pull the pitch track off the vocal line.
- **Raga, taal, taan, and section detection are stubbed as "unavailable"** in the API
  response, not faked. Building them for real requires the dataset/training pipeline and
  knowledge base described in the project's long-term phases.

## Running tests

No automated test suite exists yet. Before adding one, decide what's worth testing at
this stage (music-theory mapping, tonic-candidate scoring, API contract) — happy to add
pytest coverage for `app/analysis/music_theory.py` and the API routes next.
