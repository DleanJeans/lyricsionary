#!/usr/bin/env bash
# Publish the OTA and web deploy by hand (no CI workflow does this).
# Run after pushing to main:  pnpm ota
# Needs `eas login` (the Mac) or EXPO_TOKEN, and network access to expo.dev, api.expo.dev, u.expo.dev.
set -euo pipefail
cd "$(dirname "$0")/.."

msg="$(git log -1 --pretty=%s)"
export APP_VARIANT=preview
eas() { pnpm dlx eas-cli@latest "$@"; }
eas whoami >/dev/null || { echo "Not signed in to Expo: run 'eas login', or set EXPO_TOKEN." >&2; exit 1; }

status=ok
notify() {
  # Expo push to the phone (EXPO_PUSH_TOKEN: Settings > Notifications > copy push token), ntfy as fallback
  if [[ -n "${EXPO_PUSH_TOKEN:-}" ]]; then
    local title="Lyricsionary: $1" body="$msg"
    curl -fsS -m 10 -H "Content-Type: application/json" https://api.expo.dev/v2/push/send \
      -d "$(printf '{"to":"%s","title":"%s","body":"%s","sound":"default"}' "$EXPO_PUSH_TOKEN" "${title//\"/\\\"}" "${body//\"/\\\"}")" >/dev/null && return 0
    echo "Expo push failed, trying ntfy" >&2
  fi
  [[ -z "${NTFY_TOPIC:-}" ]] && return 0
  local auth=()
  [[ -n "${NTFY_TOKEN:-}" ]] && auth=(-H "Authorization: Bearer $NTFY_TOKEN")
  curl -fsS -m 10 "${auth[@]}" -H "Title: Lyricsionary: $1" -H "Tags: $2" -d "$msg" "https://ntfy.sh/$NTFY_TOPIC" >/dev/null || echo "ntfy failed (rate limit? set NTFY_TOKEN)" >&2
}

pnpm test:unit || { notify "tests failed, no OTA" x; exit 1; }

# The iPhone has the free version (scripts/iphone.sh), whose app config differs
if eas update --platform android --branch preview --environment preview --message "$msg" --non-interactive &&
  APP_VARIANT=free eas update --platform ios --branch preview --environment preview --message "$msg" --non-interactive; then
  notify "OTA published" rocket
else
  status=failed; notify "OTA failed" x
fi

# Web deploy, with the browser extension zips the site links to (as in .github/workflows/web.yml)
if [[ "${SKIP_WEB:-}" != 1 ]]; then
  pnpm exec expo export --platform web && pnpm build:extension && mkdir -p dist/extension &&
    cp extension/dist/lyricsionary-*.zip dist/extension/ && cp extension/update-mac.sh dist/extension/ && eas deploy --prod --non-interactive || { echo "Web deploy failed" >&2; status=failed; }
fi

[[ $status == ok ]]
