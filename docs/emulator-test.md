# Android emulator test

Runs the app on an Android emulator on GitHub Actions, for what web checks can't see (LYR-483). Cloud threads have no
hardware for an emulator of their own.

## When to use it
- Before a version goes to testers.
- After a change that can behave differently on Android: layout styles, gestures, files and storage, native modules,
  anything about importing or saving books.
- Not on every push, and not for what a web check already covers.

It can't check real touch feel, a phone maker's own quirks, or anything that needs a Google or Spotify sign-in.

## Running it
```bash
gh api -X POST repos/DleanJeans/lyricsionary/actions/workflows/emulator.yml/dispatches -f ref=main \
  -f 'inputs[ref]=<commit sha>' -f 'inputs[tests]='
gh api 'repos/DleanJeans/lyricsionary/actions/workflows/emulator.yml/runs?per_page=3' --jq '.workflow_runs[]|[.id,.status,.conclusion]|@tsv'
```
`inputs[ref]` is the app to test; the test itself comes from `ref`. `inputs[tests]` picks some of
`screens header phrase frame reimport` (empty: all).

## Reading the results
Screenshots, `summary.md` and `logcat.txt` are on the `emulator-results` prerelease as `run-<run id>.zip` (Actions
artifacts and job logs are on a host cloud threads can't reach). The last 10 runs are kept.

```bash
asset=$(gh api repos/DleanJeans/lyricsionary/releases/tags/emulator-results --jq '.assets[]|select(.name=="run-<run id>.zip").id')
mkdir -p /tmp/emu && gh api -H 'Accept: application/octet-stream' repos/DleanJeans/lyricsionary/releases/assets/$asset > /tmp/emu/run.zip
unzip -q -o /tmp/emu/run.zip -d /tmp/emu/run
```
Look at the screenshots, not only the passes: a check only sees what it was written to see.

## How it works
- `e2e/android/build.sh` builds a release APK for x86_64 with updates off (`E2E=1`, app.config.js), so it runs the
  commit's own code. The APK is cached by everything native; when only JavaScript changed, the cached APK gets the new
  bundle and is signed again.
- `e2e/android/run.py` drives it with adb (`device.py`). Data is made up (`fixtures.py`) and written straight into
  the app's storage. Words drawn inside a paragraph are found by reading the screenshot (tesseract).
- The repository and results are public: never add real songs, books, backups, sign-ins or secrets.

## Adding a check
Add a `test_*` function to `run.py` and to its `tests` list. It starts from whatever the one before left, so open the
screen it needs itself.
