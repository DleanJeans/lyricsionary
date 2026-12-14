#!/usr/bin/env bash
# Publish the OTA (and web deploy) from a thread's cloud container, for when GitHub Actions / EAS Workflows can't.
# Run after pushing to main:  pnpm ota
# Needs EXPO_TOKEN in the environment and network access to expo.dev, api.expo.dev, u.expo.dev.
set -euo pipefail
cd "$(dirname "$0")/.."

if [[ -z "${EXPO_TOKEN:-}" ]]; then
  echo "EXPO_TOKEN is not set. Add it to the cloud environment's variables (Project settings > Cloud environment)." >&2
  exit 1
fi

msg="$(git log -1 --pretty=%s)"
export APP_VARIANT=preview
eas() { pnpm dlx eas-cli@latest "$@"; }

status=ok
notify() {
  [[ -z "${NTFY_TOPIC:-}" ]] && return 0
  curl -fsS -m 10 -H "Title: Lyricsionary: $1" -H "Tags: $2" -d "$msg" "https://ntfy.sh/$NTFY_TOPIC" >/dev/null || true
}

pnpm test:unit || { notify "tests failed, no OTA" x; exit 1; }

if eas update --platform android --branch preview --environment preview --message "$msg" --non-interactive; then
  notify "OTA published" rocket
else
  status=failed; notify "OTA failed" x
fi

# Web deploy (same as the web job in .eas/workflows/ota.yml)
if [[ "${SKIP_WEB:-}" != 1 ]]; then
  pnpm exec expo export --platform web && eas deploy --prod --non-interactive || { echo "Web deploy failed" >&2; status=failed; }
fi

[[ $status == ok ]]
