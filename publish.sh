#!/usr/bin/env bash
# Build the card and publish it to GitHub Pages (account mmroberto100).
set -euo pipefail
cd "$(dirname "$0")"
node build.mjs
git add -A
if git diff --cached --quiet; then echo "Nothing new to publish."; exit 0; fi
git commit -q -m "Update card"
GH_TOKEN="$(gh auth token -u mmroberto100)" \
  git -c http.postBuffer=157286400 -c credential.helper= -c 'credential.helper=!gh auth git-credential' push -q origin main
echo "Published. GitHub Pages refreshes in about a minute (same link, same QR)."
