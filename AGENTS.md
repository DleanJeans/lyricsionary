# Rules
- Never add package-lock.json to commit
- Update pnpm-lock.yaml when there is change to package.json
- If the APK needs an update (e.g. new native deps or permissions), add `build-apk` to the commit message
- Commit and push straight to main; no feature branches or PRs needed. DJ pulls and verifies from there
- Add or update a Vitest test (in .jest/, using `vi.*` not `jest.*`) with each fix or feature, and run `pnpm test:unit` before pushing. CI runs Vitest before every OTA/APK and skips the build if a test fails
- Read [docs/linear-workflow.md](docs/linear-workflow.md) (issues in team LYR, In Review after push, never Done, push comments, commit format `LYR-n: [screen or UI element] — [description]`, `git pull --rebase` before pushing, mockup before new UI) and [docs/workflow.md](docs/workflow.md) (CI timing, UI conventions, language rules) before any task
- Web UI: on any screen with an empty right side, tapping a word opens it in the right-side panel (like the Words screen), not fullscreen. How: `useEmbeddedLookup().setHosted('<Screen>')` while focused and wide, open with `useEmbeddedLookup.getState().open(params)`, and render `<WordLookupScreen embedded />` on the right (see Words, Review history)
- Every push to main publishes the OTA and web deploy through EAS Workflows (`.eas/workflows/ota.yml`) while GitHub Actions is out of minutes; check with `eas workflow:runs`. Only if that run failed or never started, run `pnpm ota` (Mac with `eas login`, or a cloud thread with EXPO_TOKEN and expo.dev access) — running it otherwise publishes the OTA twice
