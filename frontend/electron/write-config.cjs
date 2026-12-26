// Records where the Python backend lives, for the packaged app to find it.
// Run by `npm run app:mac` before packaging (the app runs your own backend/venv).
const fs = require("fs");
const path = require("path");
const backendDir = path.resolve(__dirname, "..", "..", "backend");
fs.writeFileSync(path.join(__dirname, "app-config.json"), JSON.stringify({ backendDir }, null, 2) + "\n");
console.log("Backend for the app:", backendDir);
