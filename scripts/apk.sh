#!/usr/bin/env bash
# Request a preview APK build on EAS cloud from the command line (no GitHub Actions needed):  pnpm apk
# Needs `eas login` (the Mac) or EXPO_TOKEN. Queues the build and returns; the APK link shows on expo.dev
# or via `pnpm dlx eas-cli@latest build:list --platform android --limit 1`.
set -euo pipefail
cd "$(dirname "$0")/.."
export APP_VARIANT=preview
pnpm dlx eas-cli@latest build --platform android --profile preview --no-wait --non-interactive
