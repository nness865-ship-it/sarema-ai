// SaReMa AI desktop app (Electron).
//
// The website, unchanged, in its own window:
//  - A small local web server serves the built site (dist/) and forwards
//    /api/* to the Python backend, so the page talks to one origin only
//    (no CORS, and http://127.0.0.1 counts as secure, so the mic works).
//  - The Python backend (FastAPI) is started on a free port when the app
//    opens and stopped when it quits. Riyaz tools (tanpura, Sur Feedback,
//    Tuner, taal) run in the page itself and work even while it starts.

const { app, BrowserWindow, dialog, session, shell, systemPreferences } = require("electron");
const { spawn } = require("child_process");
const fs = require("fs");
const http = require("http");
const net = require("net");
const path = require("path");

const IS_WIN = process.platform === "win32";
const DIST = path.join(__dirname, "..", "dist");

/** Where the Python backend lives: SAREMA_BACKEND_DIR, else recorded at build time, else next to the frontend. */
function backendDir() {
  if (process.env.SAREMA_BACKEND_DIR) return process.env.SAREMA_BACKEND_DIR;
  try {
    const cfg = JSON.parse(fs.readFileSync(path.join(__dirname, "app-config.json"), "utf8"));
    if (cfg.backendDir && fs.existsSync(cfg.backendDir)) return cfg.backendDir;
  } catch {
    /* no build-time config: running from the source tree */
  }
  return path.resolve(__dirname, "..", "..", "backend");
}

function pythonIn(dir) {
  const p = IS_WIN ? path.join(dir, "venv", "Scripts", "python.exe") : path.join(dir, "venv", "bin", "python");
  return fs.existsSync(p) ? p : null;
}

function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.unref();
    s.on("error", reject);
    s.listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });
}

// ---------------------------------------------------------------- backend

let backend = null; // child process
let backendPort = null;
let backendLog = "";

async function startBackend() {
  const dir = backendDir();
  const python = pythonIn(dir);
  if (!python) {
    backendLog = `No Python environment found at ${path.join(dir, "venv")}.`;
    return;
  }
  backendPort = await freePort();
  backend = spawn(python, ["-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", String(backendPort)], {
    cwd: dir,
    env: { ...process.env, PYTHONUNBUFFERED: "1" },
    windowsHide: true,
  });
  const keep = (b) => {
    backendLog = (backendLog + b.toString()).slice(-20_000);
  };
  backend.stdout.on("data", keep);
  backend.stderr.on("data", keep);
  backend.on("exit", (code) => {
    backend = null;
    if (!quitting && code !== 0) {
      dialog.showErrorBox(
        "SaReMa AI — analysis server stopped",
        "Recording analysis, separation and Guru won't work until the app is restarted. The riyaz tools still work.\n\n" +
          backendLog.slice(-1500),
      );
    }
  });
}

function stopBackend() {
  if (!backend) return;
  if (IS_WIN) spawn("taskkill", ["/pid", String(backend.pid), "/t", "/f"]);
  else backend.kill("SIGTERM");
  backend = null;
}

// ------------------------------------------------------------ local server

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".ico": "image/x-icon",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".ogg": "audio/ogg",
  ".m4a": "audio/mp4",
  ".wasm": "application/wasm",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
};

function serveStatic(req, res) {
  const url = new URL(req.url, "http://x");
  let rel = decodeURIComponent(url.pathname);
  let file = path.normalize(path.join(DIST, rel));
  if (!file.startsWith(DIST)) {
    res.writeHead(403).end();
    return;
  }
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(DIST, "index.html"); // single-page app
  const stat = fs.statSync(file);
  const type = MIME[path.extname(file).toLowerCase()] ?? "application/octet-stream";
  // Ranges, so audio can seek.
  const range = req.headers.range && /bytes=(\d*)-(\d*)/.exec(req.headers.range);
  if (range) {
    const start = range[1] ? Number(range[1]) : 0;
    const end = range[2] ? Number(range[2]) : stat.size - 1;
    res.writeHead(206, {
      "Content-Type": type,
      "Content-Range": `bytes ${start}-${end}/${stat.size}`,
      "Content-Length": end - start + 1,
      "Accept-Ranges": "bytes",
    });
    fs.createReadStream(file, { start, end }).pipe(res);
    return;
  }
  res.writeHead(200, { "Content-Type": type, "Content-Length": stat.size, "Accept-Ranges": "bytes" });
  fs.createReadStream(file).pipe(res);
}

function proxyApi(req, res) {
  if (!backendPort) {
    res.writeHead(503, { "Content-Type": "application/json" }).end(JSON.stringify({ detail: backendLog || "Analysis server is not running." }));
    return;
  }
  const up = http.request(
    { host: "127.0.0.1", port: backendPort, method: req.method, path: req.url, headers: { ...req.headers, host: `127.0.0.1:${backendPort}` } },
    (r) => {
      res.writeHead(r.statusCode ?? 502, r.headers);
      r.pipe(res);
    },
  );
  up.on("error", () => {
    if (!res.headersSent) res.writeHead(503, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ detail: "Analysis server is still starting — try again in a few seconds." }));
  });
  req.pipe(up);
}

function startServer() {
  const server = http.createServer((req, res) => {
    if (req.url.startsWith("/api/") || req.url === "/api") proxyApi(req, res);
    else serveStatic(req, res);
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server.address().port)));
}

// ------------------------------------------------------------------ window

let quitting = false;

async function createWindow(port) {
  const win = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 900,
    minHeight: 600,
    title: "SaReMa AI",
    backgroundColor: "#141311",
    webPreferences: { contextIsolation: true, sandbox: true, backgroundThrottling: false },
  });
  // Links to other sites open in the normal browser.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (!url.startsWith(`http://127.0.0.1:${port}`)) shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (e, url) => {
    if (!url.startsWith(`http://127.0.0.1:${port}`)) {
      e.preventDefault();
      shell.openExternal(url);
    }
  });
  await win.loadURL(`http://127.0.0.1:${port}/`);
}

app.whenReady().then(async () => {
  // The microphone (Sur Feedback, Tuner, recording) is the app's own page asking.
  session.defaultSession.setPermissionRequestHandler(async (_wc, permission, cb) => {
    if (permission !== "media") return cb(permission === "clipboard-sanitized-write");
    // macOS asks the user once ("SaReMa AI would like to access the microphone").
    if (process.platform === "darwin") return cb(await systemPreferences.askForMediaAccess("microphone"));
    cb(true);
  });
  session.defaultSession.setPermissionCheckHandler((_wc, permission) => permission === "media");

  startBackend().catch((e) => {
    backendLog = String(e);
  });
  const port = await startServer();
  await createWindow(port);
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow(port);
  });
});

app.on("before-quit", () => {
  quitting = true;
  stopBackend();
});
app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
