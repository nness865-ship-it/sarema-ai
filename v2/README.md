# SaReMa Studio (v2)

SaReMa AI rebuilt as a **macOS app** for Hindustani classical
music practice and analysis, using a true-black "Raat" theme.

## Run it

**Preview while you work:** double-click `Preview.command`. The app opens in your browser at http://localhost:5199 with live reload (and the analysis engine, if `../backend/venv` exists). Close the Terminal window to stop.

**Make the Mac app:** double-click `Build DMG.command`. It makes the DMG with Apple's own tools.

```bash
# unzip into your SaReMaPa folder so it sits next to frontend/ and backend/
cd ~/Documents/SaReMaPa/v2
cp -R ../frontend/public/samples public/   # reuse v1's tanpura/tabla/harmonium recordings
npm install          # run on your Mac (installs the macOS Electron + native build tools)
npm run dev:app      # Vite + Electron with hot reload (starts the Python engine on :8000)
npm run app          # production build in an Electron window
npm run dist:mac     # builds release/SaReMa Studio-<version>.dmg
npm test             # unit tests (music core, tanpura DSP)
```

The audio samples live in `public/samples/` (tanpura, tabla and harmonium recordings
carried over from v1, with their credits files).

## Structure

```
electron/main.cjs        window, app:// protocol (secure origin for mic), mic permission
src/
  app/                   shell: routes, sidebar, ⌘K palette, error boundary
  theme/theme.css        all colour/typography tokens (black + saffron accent)
  ui/kit.tsx             Panel, Button, Segmented, Slider, PageHeader, Stat
  core/
    music/               pure, tested maths: swar ↔ Hz, taal library, YIN pitch
    audio/engine.ts      the ONE AudioContext: drone / rhythm / melody buses → limiter
    audio/scheduler.ts   look-ahead beat scheduler (sample-accurate)
    audio/mic.ts         mic → YIN, one estimate per frame
    storage/persist.ts   versioned localStorage
    session.ts           the singer's Sa, shared by every tool
  features/<tool>/       each tool owns its engine, store and page
```

What changed from v1:

- **One audio engine and one clock** instead of each tool creating its own nodes, so tanpura, taal and
  (later) phrase playback share timing and a master limiter.
- **Feature folders** instead of 50 files in `utils/`, with the state for each tool in its own small store.
- **Sa is set once** and every tool follows it. The tanpura retunes live when you change it.
- **No local web server.** Electron serves the UI over a secure `app://` scheme.
- **No login.** It's a single-user desktop app. Local profiles come in phase 8.
- **Taal data fixed.** Deepchandi and Jhoomra had taali/khali on matras where no vibhag starts.
  They are now X·2·0·3 on 1·4·8·11, and a test checks this for every taal.

The analysis engine is the Python backend in `../backend` (its `venv` must exist). The app
starts it on a private port and forwards `app://studio/api/*` to it; `npm run dist:mac` records
its location in `electron/app-config.json`.

See `ROADMAP.md`.
