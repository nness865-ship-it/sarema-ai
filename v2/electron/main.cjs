// SaReMa Studio — Electron main process.
//
// The UI is served from dist/ over a private `app://` scheme registered as
// secure, so the microphone, fetch() of samples and Web Audio all work
// without a local web server. In development it loads the Vite dev server.
//
// The Python analysis engine (FastAPI: recordings, ragas, lessons, Guru) runs
// as a child process. The page reaches it at app://studio/api/*, which this
// process forwards to the engine's private port.

const { app, BrowserWindow, protocol, net, session, shell, systemPreferences, Menu, dialog } = require("electron");
const { spawn } = require("child_process");
const fs = require("fs");
const netMod = require("net");
const path = require("path");
const { pathToFileURL } = require("url");

const DIST = path.join(__dirname, "..", "dist");
const DEV_URL = process.env.SAREMA_DEV_URL;

protocol.registerSchemesAsPrivileged([
  { scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
]);

// Keep audio scheduling precise when the window is in the background.
app.commandLine.appendSwitch("disable-background-timer-throttling");
app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");

// ------------------------------------------------------------------ engine

/** Where the Python backend lives: env var, else recorded at build time, else next to this project. */
function backendDir() {
  if (process.env.SAREMA_BACKEND_DIR) return process.env.SAREMA_BACKEND_DIR;
  try {
    const cfg = JSON.parse(fs.readFileSync(path.join(__dirname, "app-config.json"), "utf8"));
    if (cfg.backendDir && fs.existsSync(cfg.backendDir)) return cfg.backendDir;
  } catch {
    /* running from source */
  }
  return path.resolve(__dirname, "..", "..", "backend");
}

function freePort() {
  return new Promise((resolve, reject) => {
    const s = netMod.createServer();
    s.unref();
    s.on("error", reject);
    s.listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });
}

let engine = null;
let enginePort = null;
let engineLog = "";
let quitting = false;

async function startEngine() {
  const dir = backendDir();
  const python = path.join(dir, "venv", "bin", "python");
  if (!fs.existsSync(python)) {
    engineLog = `No Python environment at ${path.join(dir, "venv")}.`;
    return;
  }
  // Dev uses the fixed port the Vite proxy points at.
  enginePort = DEV_URL ? 8000 : await freePort();
  engine = spawn(python, ["-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", String(enginePort)], {
    cwd: dir,
    env: { ...process.env, PYTHONUNBUFFERED: "1" },
  });
  const keep = (b) => (engineLog = (engineLog + b.toString()).slice(-20000));
  engine.stdout.on("data", keep);
  engine.stderr.on("data", keep);
  engine.on("exit", (code) => {
    engine = null;
    if (!quitting && code !== 0) {
      dialog.showErrorBox(
        "SaReMa Studio — analysis engine stopped",
        "Recording analysis, ragas, lessons and Guru need the engine; restart the app to try again. Tanpura, tuner, taal and the other practice tools keep working.\n\n" +
          engineLog.slice(-1500),
      );
    }
  });
}

function stopEngine() {
  if (engine) engine.kill("SIGTERM");
  engine = null;
}

async function proxyToEngine(req, url) {
  if (!engine || !enginePort) {
    return new Response(JSON.stringify({ detail: engineLog || "Analysis engine is not running." }), {
      status: 503,
      headers: { "Content-Type": "application/json" },
    });
  }
  const target = `http://127.0.0.1:${enginePort}${url.pathname}${url.search}`;
  const init = { method: req.method, headers: req.headers, redirect: "manual" };
  if (req.method !== "GET" && req.method !== "HEAD") {
    init.body = req.body;
    init.duplex = "half";
  }
  try {
    return await net.fetch(target, init);
  } catch {
    return new Response(JSON.stringify({ detail: "Analysis engine is starting — try again in a moment." }), {
      status: 503,
      headers: { "Content-Type": "application/json" },
    });
  }
}

// ------------------------------------------------------------------ protocol

function registerAppProtocol() {
  protocol.handle("app", (req) => {
    const url = new URL(req.url);
    if (url.pathname === "/api" || url.pathname.startsWith("/api/")) return proxyToEngine(req, url);
    const { pathname } = url;
    let rel = decodeURIComponent(pathname);
    if (rel === "/" || rel === "") rel = "/index.html";
    const file = path.normalize(path.join(DIST, rel));
    if (!file.startsWith(DIST)) return new Response("Forbidden", { status: 403 });
    return net.fetch(pathToFileURL(file).toString());
  });
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1360,
    height: 880,
    minWidth: 1000,
    minHeight: 640,
    title: "SaReMa Studio",
    backgroundColor: "#000000",
    titleBarStyle: "hiddenInset",
    trafficLightPosition: { x: 18, y: 18 },
    webPreferences: {
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });

  const origin = DEV_URL ?? "app://studio";
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (!url.startsWith(origin)) shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (e, url) => {
    if (!url.startsWith(origin)) {
      e.preventDefault();
      shell.openExternal(url);
    }
  });

  win.loadURL(DEV_URL ?? "app://studio/index.html");
}

app.whenReady().then(() => {
  registerAppProtocol();
  startEngine().catch((e) => (engineLog = String(e)));

  // Mic for the tuner and sur feedback: macOS asks once, then remembers.
  session.defaultSession.setPermissionRequestHandler(async (_wc, permission, cb) => {
    if (permission !== "media") return cb(false);
    if (process.platform === "darwin") return cb(await systemPreferences.askForMediaAccess("microphone"));
    cb(true);
  });
  session.defaultSession.setPermissionCheckHandler((_wc, permission) => permission === "media");

  if (process.platform === "darwin") {
    Menu.setApplicationMenu(
      Menu.buildFromTemplate([
        { role: "appMenu" },
        { role: "editMenu" },
        { label: "View", submenu: [{ role: "reload" }, { role: "toggleDevTools" }, { type: "separator" }, { role: "resetZoom" }, { role: "zoomIn" }, { role: "zoomOut" }, { type: "separator" }, { role: "togglefullscreen" }] },
        { role: "windowMenu" },
      ]),
    );
  }

  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("before-quit", () => {
  quitting = true;
  stopEngine();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
