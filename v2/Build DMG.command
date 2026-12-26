#!/bin/bash
# Double-click to build SaReMa Studio.dmg with Apple's own tools.
cd "$(dirname "$0")" || exit 1
echo "== SaReMa Studio: building the Mac app =="
if ! command -v npm >/dev/null 2>&1; then
  echo "Node.js isn't installed. Get it from https://nodejs.org (LTS), then double-click this again."
  read -n 1 -s -r -p "Press any key to close."; exit 1
fi
# Samples come from the v1 app next door if they're missing.
[ -d public/samples ] || cp -R ../frontend/public/samples public/
rm -rf release
npm install || { echo "npm install failed"; read -n 1 -s -r -p "Press any key to close."; exit 1; }
npm run dist:mac || { echo "Build failed (scroll up for the error)"; read -n 1 -s -r -p "Press any key to close."; exit 1; }
DMG=$(ls release/*.dmg | head -1)
echo
echo "Done: $DMG"
cp "$DMG" ../ && echo "Copied to the SaReMaPa folder."
open -R "../$(basename "$DMG")"
read -n 1 -s -r -p "Press any key to close."
