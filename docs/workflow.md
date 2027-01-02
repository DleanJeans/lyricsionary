# Lyricsionary workflow and project rules

Read this before starting any task. Short rules live in `AGENTS.md`; the details are here.
The Plane workflow (issues, status, push comments, commit format) is in [plane-workflow.md](plane-workflow.md), with `<TEAM>` = `LYR` and `<workspace>` = `lyricsionary`. Project page: https://app.plane.so/lyricsionary/projects/

## Building and shipping
- Commit straight to main, no branches or PRs.
- Every fix or feature needs a Vitest test in `.jest/` (the folder kept its old name; use `vi.fn`/`vi.mock`, not `jest.*`; vitest.config.ts runs files that mock modules or change globals in isolation and the rest in shared workers, so a test that changes shared state in another way needs `vi.stubGlobal` or `vi.mock` to be isolated too); run `pnpm test:unit` before pushing. Tests run only in the cloud thread; the workflows have no test step, so a failing test does not stop the OTA.
- `pnpm test:coverage` writes a coverage report to `coverage/index.html`. No test renders a screen, so a button's code showing as not run is expected and a run line does not mean the button was pressed.
- `pnpm press` (after `pnpm expo export --platform web`) presses every button of the web build with made-up data and reports crashes and uncaught errors (LYR-578, `scripts/press-buttons.js`). `.github/workflows/buttons.yml` runs it on each push (only the screens the change can touch) and nightly (all), apart from the deploys. It cannot see Android-only code or long presses. A new screen needs an entry in `scripts/press/affected.js` and a route in `scripts/press-buttons.js`.
- Add your ticket's Plane work item id to `src/data/planeIds.json` (`"<number>": "<uuid>"`) before pushing: the owner's Changelog card opens the ticket with it (LYR-644). The commit message is the text users read there.
- pnpm only: never commit `package-lock.json`; update `pnpm-lock.yaml` when `package.json` changes.
- Add `build-apk` to the commit message when the APK needs an update (new native deps or permissions). The APK job only reads the pushed head commit's message; if that run fails, start `eas.yml` with workflow_dispatch on main.
- Threads never publish OTA or web themselves; the pushed workflows do. `pnpm ota` is a manual fallback for DJ only.
- CI: `web.yml` deploys the web app on main; `eas.yml` does OTA/APK. Find your run with `gh api repos/DleanJeans/lyricsionary/actions/runs?head_sha=<sha>`.
- CI check timing: OTA first at 2 min after the push, then every 2 min until done (usually under 2–3 min, max about 5). APK takes about 28 min (max 30), so check at about 32 min.
- Push comment run labels: `Mobile OTA` / `Web` / `Mobile APK`, each linked to its run.
- iPhone builds: [ios-build.md](ios-build.md).

## UI conventions
- Settings go in `src/screens/SettingsScreen.tsx` (opened by the cog in the sidebar account row), not in the sidebar, in the tab they fit: General (account, app), Learning, Books, Anki, Data or Dev (developer tools, LYR-491) (LYR-306; tabs in `src/utils/panelTabs.ts`). The exception is the Songs settings (Spotify, its switches, the browser extension), which are in the sidebar's Songs tab (LYR-368, `src/components/SongsSettings.tsx`). The sidebar's other tabs, Today and Progress, show progress, plus Updates and Restart/Reload; Today also has the Quick quiz (LYR-480, `src/components/QuickQuiz.tsx`: one due word picked from options, counting like Review).
- Web: on any screen with an empty right side, Word Editor (Look Up) opens in the right-side panel (like the Words screen), never full screen. Open it ONLY with `openWordDetails(params, { navigation?, beforeScreen? })` (src/navigation/embeddedLookup.ts): it uses the panel whenever a screen hosts one, else the full screen. Never `navigate('WordLookup')` or check `hosted === '<Screen>'` by hand (this regressed in LYR-112 and LYR-123); `.jest/wordDetailsPanel.test.ts` fails on it. A screen with a panel calls `hostLookupWhile('<Screen>', isWide && focused)` and renders `<WordLookupScreen embedded />` on the right (see Words, Review history).
- Wide screens ask a tapped word's meaning quiz in the Word Editor's place first (`LookupQuizPanel`, `useLookupQuiz`, LYR-444), by the same rules as the phone's word card; Skip or an answer opens the Word Editor there. A new place that shows the Word Editor for a tapped word shows the quiz first too.
- Word Editor (`WordLookupScreen`) has three tabs (LYR-332, `WORD_TABS` in `src/utils/panelTabs.ts`): Word (language, IPA, recordings, forms, note), Meanings (meanings, contexts) and Skills (skills, facts, history). It opens on the one used last (`src/store/useWordTab.ts`). New parts go in the tab they fit, never above the tabs; the word, score, IPA and play button stay above, and the browser sheet and Save below.
- No text in the UI may be clipped or truncated with "..." (no `numberOfLines`/`ellipsizeMode` truncation, no `text-overflow: ellipsis`, no fixed widths that cut text). Layouts must fit the full text: use `minWidth`, `flexShrink`, wrapping or a smaller font. `.jest/noClippedText.test.ts` guards the time tracker (`UsageTime`).
- Device text-to-speech fallback: `src/utils/speechFallback.ts` and `src/services/textToSpeech(.web).ts`; voice items use `speech:` URLs.
- Mixed-language songs use per-word language, with the line language as fallback (`src/utils/lineLanguage.ts`, `wordLanguagesOf`).
- There are no Songs and Books modes (LYR-494). The Library is four tab routes (All, Songs, Books, Snippets) under one `LibraryHeader` with Add; the tab bar is Library, Learn, Words (the phone app's Web screen opens from Add, the Editor and Word Editor, LYR-566). Learn holds the text opened last (`store/useLastTexts`): a song in Learn, a book or snippet in the Read screen, which shows Learn's switch and lights the Learn tab. The app opens on it too. All opens items through `navigation/openText.ts`, as each kind's own list does
- Snippets (LYR-488, short pasted texts) are read by the Read screen as one-chapter books with id `snippet-<id>` (utils/snippets) that are never in `useBooks.books`. Code that looks a `bookId` up in the books must handle them (`useBookOrSnippet`, `isSnippetBookId`).
- The common UI patterns, what they're called and which component does each are listed in [ui-patterns.md](ui-patterns.md); add a new shared one there.
- Build UI from the shared pieces in src/components instead of drawing a new one: Dialog (popups), ActionSheet (menus from the bottom), Popover (small menus by a button), LanguageSelect / MultiLanguageSelect (a LanguageDropdown, never a dialog), FindBar (search in a text), SwitchRow (settings switches), Chip, BackHeader, SliderTrack / RangeSlider, NoteEditor, LinePanel (Learn's line panels). `.jest/sharedUi.test.ts` fails on a second copy; helpers are guarded by `.jest/sharedHelpers.test.ts`.
- iOS drops what's asked for while a popup is still closing (LYR-528 to 530): a popup is `AppModal`, never React Native's `Modal` (it waits), and it goes inside an open popup, not beside it. A menu, sheet or popover that closes to open another screen or app does that in `afterModalsClose` (src/utils/modalClose.ts).
- Back: add a screen's listener with `appBack.addEventListener` (src/utils/appBack.ts), never `BackHandler` itself, so an iPhone's swipe from the left edge reaches it too (LYR-536). A full screen `Modal` also wraps its content in `<SwipeBack onBack={...}>`.
- Web keyboard shortcuts (LYR-474): a new sidebar item or header button takes a key with `shortcut()` (src/utils/webShortcuts.ts). Letters for buttons, numbers for tabs, ⇧ for the Word Editor, Esc for back or close.

- Below A1 in Meaning (`isBelowA1`, kept up by the store) Review and the Quick quiz ask Pick the meaning and Pick the word (`word-pick`, asked only there) first, and the quizzes that need the line last (LYR-592). Pick the meaning shows the word's line when there is one (LYR-625); Pick the word shows it once answered (`lineAfter`). Pick the word is `extra`, so no score goes down for lacking it.
- A new screen or section spinner is a `TimedSpinner` (or its screen calls `useLoadTimer`), so the loading timer in Settings > Dev times it (LYR-491); spinners inside buttons aren't timed.

- A review left half way (`src/utils/reviewProgress.ts`) keeps everything Review done needs of its answered words: the words with their lines, missed words still to repeat, its log, and the moved words as they were at its start (LYR-682). Anything new on Review done that comes from the round's answers is kept there too, or it's missing after a quit or on another device.

## Profiles (LYR-602)
- Each profile has its own words, songs, books, settings and Google sign-in (`src/services/profiles`). The first one, `main`, keeps the storage keys, databases and files the app always used, so nothing was moved; an added one has its own: keys with a prefix (`raw/scopedAsyncStorage`, put in place of AsyncStorage by metro.config.js), its own IndexedDB databases on web, and files under `profiles/<id>`.
- The open profile is read once at the start and never changes while the app runs; opening another restarts the app (`switchProfile`).
- Keep it that way: save through AsyncStorage, `createWebStore` (a new database also goes in `databases.ts`) and `profileFolder`, never `Paths.document`, `indexedDB` or another store directly. `.jest/profilesApart.test.ts` guards this. `sessionStorage` keys that hold account data need the profile in them (driveAuth.web).
- One Google account per profile and one profile per account (`accounts.ts`): a sign-in counts only once it's linked, and every sync asks again. Tests of the whole app with two profiles go in `.jest/profiles/`.

## New profiles (LYR-610, LYR-636)
- An empty profile opens on two questions, its native language and the languages to learn (`ProfileSetup.tsx`), drawn by `App.tsx` in the navigator's place. `profileSetupNeeded` decides: nothing saved, never asked before, and all of its data could be read. A profile with anything in it never sees them.
- The languages being learned (`useLearningLanguages`) are always listed in the sidebar's Streaks and Time, and come first in every language picker through `LanguageSelect` and `MultiLanguageSelect`; a picker of the language translated into passes `learningFirst={false}`.
- The Russian alphabet shows or not only through `useShowsLetters`: the switch in Settings > Learning, or while it's unset, whether there's anything Russian. Turned off, its progress is kept.

## Wiktionary requests
- Every request goes through `wiktionaryFetch` (src/utils/wiktionaryFetch.ts). What was read about a known word (saved or on the known list) is kept and synced by `src/utils/knownLookups.ts` (LYR-467); raise `WIKTIONARY_SUGGESTIONS_VERSION` when the way pages are read changes, so kept words are read again as they come on screen.
- Meanings of a language learned from Vietnamese (Settings > Learning > Learn from) come from vi.wiktionary.org, with the English one for words it lacks (LYR-539, `src/utils/meaningsWiktionary.ts`); IPA, recordings and base forms stay on the English one. Keep anything read from Wiktionary under `meaningsKey(language)`, never the bare language, so English and Vietnamese meanings don't mix.
- Synonyms (LYR-568): `src/utils/synonymPages.ts` reads each English or Vietnamese page once and keeps its synonyms on the device, sense by sense. `synonymFamily.ts` follows them up to 4 steps, only through senses that list the meaning itself or two of the words found so far, or they drift (weak → susceptible). Whatever matches a Wiktionary meaning (a guess, a translation, a quiz's wrong options, a word type) must match its synonyms too: `peekSynonyms` for the kept ones (lists, lines), `useSynonyms` or `fetchSynonyms` for an opened word.
- Never fetch for known words that aren't on screen, and never loop over all the saved words.

## Language rules
- Rules unique to one language go in `src/languages`: `german/`, `french.ts`, `spanish.ts`, `portuguese.ts`, `korean.ts`, `russian.ts`, `chinese.ts`, and `romance.ts` for rules shared by Romance languages.
- Check languages only with `isLanguage` / `hasLanguage` from `src/languages/index.ts`, never with hand-written lists like `['french','fr']`. `.jest/languageRules.test.ts` guards this.
- Tables covering many languages (accent keys, CEFR, lineLanguage words) stay in one place.

## Automatic ignores (LYR-641)
- Names, and words of a language the user knows in lyrics of another (English in German or French), are ignored without being asked to: `src/utils/automaticIgnores.ts`. Known languages are the native ones plus the one the language is translated into (`knownLanguages.ts`). They're worked out each time and never saved; only an unignored one is, as `kept` in the ignored words.
- When unsure, a word isn't ignored: one both languages have (Hand, so), a saved one and one on the known list never are. In a line all in the known language ("I'm not the only one") the shared words are ignored too.
- Ask whether a word is ignored only with `isWordIgnored` or `makeIgnoredWordChecker`, with the word's place (its languages, and the line for lyrics) where there is one.
- A wrong guess is fixed in `scripts/build-known-words.py`, which builds `src/data/knownWords.json`, with the word added to `.jest/automaticIgnores.test.ts`.

## Model choice
- Pick the AI model per thread by complexity, and say why in the thread.
- Use the stronger, most capable model (Claude: Opus) for a new design or redesign (big overhaul), and for complex bugs or features (hard-to-diagnose bugs, cross-cutting changes).
- Use the faster, cheaper model (Claude: Sonnet) for contained bugs and features.
- If a different company's models are used, apply the same split with their strongest and their faster/cheaper tiers.

## Project phase
- The project is in its prototype phase, so pushing straight to main is the default (no feature branches or PRs).

## Result reports
- When a change is done, put the report in an artifact (what changed, screenshots, checks, links) and reply with its link in a line or two. The Plane push comment stays as it is. Made-up data only in screenshots. Put screenshots in a table, one column each (e.g. Before and After), on a dark or transparent background, never white.

## Design mockups
- Show HTML designs and mockups as an artifact first; upload to GitHub Pages only after "build it" or "go ahead" (see [plane-workflow.md](plane-workflow.md), Screenshots and mockups).
