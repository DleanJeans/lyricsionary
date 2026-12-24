#!/bin/bash
# Keeps the unpacked Lyricsionary extension (Chrome, Edge, Brave) on the latest version, without a store.
# The latest build is downloaded into one folder, and the extension reloads itself when its files change.
#
#   Set up:  curl -fsSL https://lyricsionary.expo.app/extension/update-mac.sh | bash
#   Remove:  bash ~/"Library/Application Support/Lyricsionary/update-mac.sh" uninstall
set -euo pipefail

# Everything is in functions, called on the last line, so a half-downloaded script runs nothing
APP_URL="${LYRICSIONARY_URL:-https://lyricsionary.expo.app}"
SUPPORT="$HOME/Library/Application Support/Lyricsionary"
LABEL="app.lyricsionary.extension-update"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
EVERY_SECONDS=900
TMP=""

fail() {
  echo "$1" >&2
  exit 1
}

# Downloads the latest build into the folder, if it isn't there already
update() {
  local dir="$1" file
  TMP="$(mktemp -d)"
  trap 'rm -rf "$TMP"' EXIT
  curl -fsSL "$APP_URL/extension/lyricsionary-chrome.zip" -o "$TMP/extension.zip"
  unzip -q "$TMP/extension.zip" -d "$TMP/new"
  grep -q 'Lyricsionary Importer' "$TMP/new/manifest.json" 2>/dev/null && [ -f "$TMP/new/build.json" ] ||
    fail "The download isn't the Lyricsionary extension, nothing changed"
  if cmp -s "$TMP/new/build.json" "$dir/build.json"; then
    return 0
  fi
  # Files are removed below, so only an empty folder or an earlier copy of the extension will do
  if [ -n "$(ls -A "$dir" 2>/dev/null)" ] && ! grep -q 'Lyricsionary Importer' "$dir/manifest.json" 2>/dev/null; then
    fail "$dir has other files in it, nothing changed"
  fi
  mkdir -p "$dir"
  # build.json goes last: the extension reloads once it changes, when everything else is in place
  mv "$TMP/new/build.json" "$TMP/build.json"
  cp -R "$TMP/new/." "$dir/"
  (cd "$dir" && find . -type f) | while IFS= read -r file; do
    [ -e "$TMP/new/$file" ] || [ "$file" = "./build.json" ] || rm "$dir/$file"
  done
  mv -f "$TMP/build.json" "$dir/build.json"
  echo "$(date '+%Y-%m-%d %H:%M') Updated $dir"
}

# Has macOS run the update every 15 minutes and at login
schedule() {
  local dir="$1"
  mkdir -p "$(dirname "$PLIST")"
  cat > "$PLIST" <<PLIST_END
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$LABEL</string>
  <key>ProgramArguments</key>
  <array>
    <string>/bin/bash</string>
    <string>$SUPPORT/update-mac.sh</string>
    <string>update</string>
    <string>$dir</string>
  </array>
  <key>StartInterval</key><integer>$EVERY_SECONDS</integer>
  <key>RunAtLoad</key><true/>
  <key>StandardOutPath</key><string>$SUPPORT/update.log</string>
  <key>StandardErrorPath</key><string>$SUPPORT/update.log</string>
</dict>
</plist>
PLIST_END
  launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
  launchctl bootstrap "gui/$(id -u)" "$PLIST"
}

main() {
  # Not in Downloads, Desktop or Documents: macOS keeps background jobs out of those
  local command="${1:-install}" dir="${2:-$HOME/Lyricsionary-extension}"
  case "$command" in
    update)
      update "$dir"
      ;;
    install)
      [ "$(uname)" = "Darwin" ] || fail "This setup is for a Mac"
      update "$dir"
      mkdir -p "$SUPPORT"
      curl -fsSL "$APP_URL/extension/update-mac.sh" -o "$SUPPORT/update-mac.sh"
      schedule "$dir"
      echo
      echo "Done. The extension is in $dir and now updates itself."
      echo "One more step, once: open chrome://extensions, turn on Developer mode, remove the old"
      echo "Lyricsionary Importer if it's there, click Load unpacked and pick that folder."
      ;;
    uninstall)
      launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
      rm -f "$PLIST"
      rm -rf "$SUPPORT"
      echo "Automatic updates are off. The extension's folder is left where it is."
      ;;
    *)
      fail "Usage: update-mac.sh [install|update|uninstall] [folder]"
      ;;
  esac
}

main "$@"
