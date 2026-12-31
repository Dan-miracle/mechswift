#!/bin/sh
cd "$(dirname "$0")" || exit 1
command -v node >/dev/null || { echo "Install Node.js 22 or newer from https://nodejs.org, then run this again."; exit 1; }
[ -d node_modules ] || npm install
(sleep 2; open http://localhost:3000 2>/dev/null || xdg-open http://localhost:3000 2>/dev/null) &
npm run demo
