#!/usr/bin/env bash
# Build the combined frontend + dashboard site for a Vercel project whose
# Root Directory is the repository root.
#
# This script resolves paths from its own location, so it works even when it is
# called from another directory. It only builds the frontend and dashboard
# workspaces (never the Docker backend) and copies both apps into ./dist with
# the dashboard served under /dashboard/.
set -euo pipefail

# Stop Git Bash on Windows from rewriting env values like VITE_BASE_PATH=/dashboard/.
export MSYS_NO_PATHCONV=1

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

if [ ! -f package.json ] || [ ! -d frontend ] || [ ! -d dashboard ]; then
  echo "vercel-build: run this script from the Guides-Nepal repository." >&2
  exit 1
fi

npm install
npm run build:frontend
VITE_BASE_PATH=/dashboard/ npm run build --workspace=dashboard

rm -rf dist
mkdir -p dist/dashboard
cp -R frontend/dist/. dist/
cp -R dashboard/dist/. dist/dashboard/
