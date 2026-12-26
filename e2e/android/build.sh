#!/usr/bin/env bash
# Makes e2e-test.apk for the x86_64 emulator from the app in $1. With a cached APK of the same native code ($2),
# only the JavaScript is built and swapped in; otherwise Gradle builds everything and $2 is filled.
set -euo pipefail
app="$(cd "$1" && pwd)"
cache="$2"
out="$PWD/e2e-test.apk"
export APP_VARIANT=preview E2E=1 CI=1
cd "$app"
pnpm install --frozen-lockfile

if [[ ! -f "$cache" ]]; then
  echo "No cached APK for this native code: full build"
  pnpm exec expo prebuild --platform android --no-install
  (cd android && ./gradlew app:assembleRelease -PreactNativeArchitectures=x86_64 --no-daemon)
  mkdir -p "$(dirname "$cache")"
  cp android/app/build/outputs/apk/release/app-release.apk "$cache"
  cp "$cache" "$out"
  exit 0
fi

echo "Cached APK found: swapping in this commit's JavaScript"
work="$(mktemp -d)"
pnpm exec expo export:embed --platform android --dev false --entry-file index.ts \
  --bundle-output "$work/index.js" --assets-dest "$work/res" --reset-cache
hermesc="$(find "$app/node_modules/.pnpm" -path '*/linux64-bin/hermesc' | head -n1)"
mkdir -p "$work/assets"
"$hermesc" -emit-binary -O -out "$work/assets/index.android.bundle" "$work/index.js"
python3 - "$cache" "$work/unsigned.apk" "$work/assets/index.android.bundle" <<'PY'
import sys, zipfile
source, target, bundle = sys.argv[1:]
with zipfile.ZipFile(source) as old, zipfile.ZipFile(target, 'w') as new:
    for info in old.infolist():
        if info.filename.startswith('META-INF/') and info.filename.endswith(('.RSA', '.SF', '.MF', '.DSA', '.EC')):
            continue
        data = open(bundle, 'rb').read() if info.filename == 'assets/index.android.bundle' else old.read(info)
        new.writestr(info, data)
PY
tools="$ANDROID_HOME/build-tools/$(ls "$ANDROID_HOME/build-tools" | sort -V | tail -n1)"
"$tools/zipalign" -p -f 4 "$work/unsigned.apk" "$work/aligned.apk"
keytool -genkeypair -keystore "$work/key.jks" -storepass android -keypass android -alias e2e \
  -keyalg RSA -keysize 2048 -validity 2 -dname CN=e2e >/dev/null 2>&1
"$tools/apksigner" sign --ks "$work/key.jks" --ks-pass pass:android --out "$out" "$work/aligned.apk"
