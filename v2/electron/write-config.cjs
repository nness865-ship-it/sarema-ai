// Records where the Python engine lives, so the packaged app (in /Applications)
// can find it. Runs automatically before `npm run dist:mac`.
const fs = require("fs");
const path = require("path");
const backendDir = process.env.SAREMA_BACKEND_DIR || path.resolve(__dirname, "..", "..", "backend");
fs.writeFileSync(path.join(__dirname, "app-config.json"), JSON.stringify({ backendDir }, null, 2));
console.log(`Engine location recorded: ${backendDir}${fs.existsSync(backendDir) ? "" : "  (not found yet)"}`);
