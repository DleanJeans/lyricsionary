#!/usr/bin/env bash
# Build the free iPhone version on this Mac and install it on the plugged-in iPhone:  pnpm iphone
# For a free Apple account, so it stops opening after 7 days: run this again, and the app keeps its data.
# First time: docs/ios-build.md.
set -euo pipefail
cd "$(dirname "$0")/.."
[[ "$(uname)" == Darwin ]] || { echo "This needs a Mac with Xcode." >&2; exit 1; }
export APP_VARIANT=free
pnpm install --frozen-lockfile
# From scratch each time, so changed native settings always get in
pnpm exec expo prebuild --platform ios --clean
# Release: the app carries its own code and opens without this Mac
pnpm exec expo run:ios --device --configuration Release --no-bundler
