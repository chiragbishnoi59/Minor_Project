#!/usr/bin/env bash
# prepmaTE one-command startup (mac/linux)
set -e
cd "$(dirname "$0")"
if ! command -v npm >/dev/null 2>&1; then
  echo "Node.js not found. Install it from https://nodejs.org and run again."
  exit 1
fi
[ -d node_modules ] || npm install
npm run dev
