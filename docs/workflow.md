# Workflow and project rules

Read this before starting any task. Short rules live in `AGENTS.md`; the details are here.
Several people work on this project. Times in Linear comments are GMT+7.

## Linear
- Issues live in Linear team LYR (https://linear.app/dleanjeans/team/LYR/all), not in GitHub issues.
- When someone reports an app bug or feature, file an LYR issue first (unless a similar one exists), then work on it. Skip this for questions (read the code first; file an issue only if a change is needed) and for ops work such as docs or project setup.
- Write issue keys as links: `[LYR-n](https://linear.app/dleanjeans/issue/LYR-n)`.
- Put screenshots and mockup images from the original prompt at the top of the issue description. For later prompts while the issue is In Review, post the requester's text (and images) as a comment.
- Backlink the Claude thread on the issue, labeled with the requester's name (e.g. "<name>'s Claude thread"), so threads of different people can be told apart. Mention the requester as @name.
- Status flow: In Progress when coding starts, In Review after pushing. Never mark Done; the requester does.
- If one thread takes on several issues, put every key in the thread title: "LYR-28 LYR-32: …".

## Building and shipping
- New UI: show a mockup first (HTML artifact) and wait for the requester's approval before coding.
- Once a change is built and tested, push it without waiting for an OK. Only the mockup approval for new UI is a gate.
- Commit straight to main, no branches or PRs. Run `git pull --rebase` before pushing (threads push in parallel).
- Commit message: `LYR-n: [screen or UI element] — [description]` (em dash, issue key first).
- Every fix or feature needs a Jest test in `.jest/`; run `pnpm test:unit` before pushing. CI skips the build if Jest fails.
- pnpm only: never commit `package-lock.json`; update `pnpm-lock.yaml` when `package.json` changes.
- Add `build-apk` to the commit message when the APK needs an update (new native deps or permissions). The APK job only reads the pushed head commit's message; if that run fails, start `eas.yml` with workflow_dispatch on main.
- CI: `web.yml` deploys the web app on main; `eas.yml` does OTA/APK. Find your run with `gh api repos/DleanJeans/lyricsionary/actions/runs?head_sha=<sha>`.
- After pushing, check CI: OTA first at 2 min, then every 2 min until done (usually under 2–3 min, max about 5). APK takes about 28 min (max 30), so check at about 32 min. Jest failures die early (1–1.5 min). Fix failures and push again until green. A web run shown as "cancelled" because a newer push superseded it is normal.
- After each push, comment once on the Linear issue and edit that comment as runs finish. Format (12-hour time, no zone label, no issue title, commit message without the `LYR-n: ` prefix, with the hash link after the message in parentheses):

  ```
  message ([hash](commit url))
  Pushed: 3:26 AM
  - [Mobile OTA](run url) ⏳
  ```
  When a run ends, change its line to `- [Mobile OTA](run url) ✅ 3:29 AM` (also `- [Web](run url) ✅ 3:28 AM`). Icons: ✅ passed, ❌ failed, ⏳ running, ⏭️ skipped. The icon is the only status; no separate "CI passed" comment. Add `- [Mobile APK](run url) …` when a build-apk run exists. The run label is always a link.
- Push comment: no extra words or parentheses. Only the lines in the format above; do not add notes like "(Expo Workflows tab)". With EAS Workflows, label each run line `Mobile OTA` / `Web` and link it to the run (or the Workflows page if the run URL is unknown).
- Follow-up prompts from the requester on an In Review issue: post their words as-is (no explanation, no mention of what you did) in one comment, with their screenshots attached to that comment.
- When you report a result with screenshots from your own testing (e.g. Playwright shots of a web build), also post them as a comment on the Linear issue. Upload with `prepare_file_upload`, copying the file off `/mnt/project-files` to `/tmp` first.

## UI conventions
- Settings go in `src/screens/SettingsScreen.tsx` (opened by the cog in the sidebar account row), not in the sidebar. The sidebar shows progress only, plus Updates and Restart/Reload.
- Web: on any screen with an empty right side, tapping a word opens it in the right-side panel (like the Words screen), not fullscreen.
- Device text-to-speech fallback: `src/utils/speechFallback.ts` and `src/services/textToSpeech(.web).ts`; voice items use `speech:` URLs.
- Mixed-language songs use per-word language, with the line language as fallback (`src/utils/lineLanguage.ts`, `wordLanguagesOf`).

## Language rules
- Rules unique to one language go in `src/languages`: `german/`, `french.ts`, `spanish.ts`, `portuguese.ts`, `korean.ts`, `russian.ts`, `chinese.ts`, and `romance.ts` for rules shared by Romance languages.
- Check languages only with `isLanguage` / `hasLanguage` from `src/languages/index.ts`, never with hand-written lists like `['french','fr']`. `.jest/languageRules.test.ts` guards this.
- Tables covering many languages (accent keys, CEFR, lineLanguage words) stay in one place.
