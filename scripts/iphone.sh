#!/usr/bin/env bash
# Build the free iPhone version on this Mac and install it on the plugged-in iPhone:  pnpm iphone
# `pnpm iphone --clean` rebuilds ios/ from scratch.
# For a free Apple account, so it stops opening after 7 days: run this again, and the app keeps its data.
# First time: docs/ios-build.md.
set -euo pipefail
cd "$(dirname "$0")/.."
[[ "$(uname)" == Darwin ]] || { echo "This needs a Mac with Xcode." >&2; exit 1; }
export APP_VARIANT=free
pnpm install --frozen-lockfile
# Rebuilding ios/ reinstalls CocoaPods, so only do it when something that shapes it has changed
# (find fails on a path that isn't there, such as a plist never downloaded, so that's ignored)
inputs="$({ find package.json pnpm-lock.yaml app.json app.config.js plugins patches assets GoogleService-Info-free.plist \
  -type f ! -name .DS_Store 2>/dev/null || true; } | LC_ALL=C sort | xargs shasum | shasum)"
stamp=ios/.native-inputs
if [[ "${1:-}" != --clean && -f $stamp && "$(cat "$stamp")" == "$inputs" ]]; then
  echo "No native changes: reusing ios/ (pnpm iphone --clean rebuilds it)"
else
  pnpm exec expo prebuild --platform ios --clean
  echo "$inputs" > "$stamp"
fi
# Release: the app carries its own code and opens without this Mac
pnpm exec expo run:ios --device --configuration Release --no-bundler
