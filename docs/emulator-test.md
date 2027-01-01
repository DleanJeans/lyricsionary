# Android emulator test

Runs the app on an Android emulator on GitHub Actions, for what web checks can't see (LYR-483). Cloud threads have no
hardware for an emulator of their own.

## When to use it
- Before a version goes to testers.
- After a change that can behave differently on Android: layout styles, gestures, files and storage, native modules,
  anything about importing or saving books.
- Not on every push, and not for what a web check already covers.
- After the push, never before: once the unit tests and the type check pass, push, then run it on the pushed commit, so
  the requester gets the update at once and can test it too. Fix what it finds in another push. The thread's report says
  the emulator run is still going, and the thread comes back only if it finds something.

It can't check real touch feel, a phone maker's own quirks, or anything that needs a Google or Spotify sign-in.

## What it checks, and how long it takes
| Test | What it does |
| --- | --- |
| screens | Songs, Words, a song in Learn and the sidebar open; times how soon the first screen is drawn |
| import | A big German book (120 chapters, made up) imports through Android's file picker |
| header | The Read header's chapter button is neither a sliver nor stretched (LYR-479) |
| phrase | A phrase dragged across loses a word when it's held, and gets it back (LYR-471) |
| frame | A word at the page margin is tapped, to look at its frame (LYR-463) |
| drag | A drag across justified words to a line's end and past it, to look at their frames (LYR-498) |
| edge | Only when named: slanted and quick swipes by the right edge and You in the bar open the sidebar over a book, while scrolls, drags across words and Android's Back stay theirs (LYR-609) |
| panel | The word card asking to guess, in a book and a song, keyboard down and up, then a wrong and a right answer with motion on, to look at (LYR-537) |
| tabs | Only when named: films switching between Books and Snippets (`tabs-1.mp4`, `tabs-2.mp4`), to time it (LYR-493) |
| slides | Only when named: films the Library's and the Word Editor's tabs sliding (`slides-library.mp4`, `slides-word.mp4`), to look for a frame with both tabs in the same place (LYR-584) |
| library | Only when named: the Library's pills and filter rows sliding away and back as Songs scrolls (LYR-553) |
| bars | Only when named: the solid bars over Read, Songs, Words and the Word Editor, at the top, scrolled down and back up, with menus, the page and Save, to look at (LYR-566) |
| base | Only when named: how soon the Word Editor shows a base form, from the real Wiktionary (LYR-500) |
| load | Only when named: loading times with 2,300 saved words, 116 songs and a 110,000-word book (made up): opening the book and Settings' Books tab, from the app's loading timer |
| suggest | Only when named: films picking a Wiktionary meaning in the Word Editor, from the real Wiktionary (LYR-563); the chips stay in place and show once, in the open card or behind the line above it (LYR-629) |
| shake | Only when named: films words of a context card opened in turn, its header scrolled away: the card and the bar over Save must not jump (LYR-564) |
| synonyms | Only when named: synonyms of synonyms in the Word Editor and in a guess, from the real Wiktionary (LYR-568) |
| streaks | Only when named: the Streak calendar's language buttons, tapped there and back (LYR-577) |
| linemenu | Only when named: a held translation opens the line menu clear of the line and the system's buttons, and the lyrics come back where they were (LYR-585) |
| press | Only when named, and nightly (with streaks): every button Android can list on the main screens, up to 40 minutes (LYR-578) |
| level | Only when named: a new CEFR level after a guess in a song, at Review done, and of the average, without and with motion, to look at (LYR-580) |
| step | Only when named: a tenth of a CEFR level after a guess in a song and at Review done, without and with motion, and the places a level shows, to look at (LYR-583); the button to the next tenth starts its review from Review setup and the sidebar (LYR-591) |
| beginner | Only when named: below A1, Review asks Pick the meaning with the word's line (LYR-625), then Pick the word, whose line comes with the answer (LYR-592) |
| profiles | Only when named: a profile added, its languages answered in the setup (LYR-610), used with a book of its own, left and removed: every key and file of the first one stays identical (LYR-602) |
| quizscroll | Only when named: the sidebar's Quick quiz answered and moved on with Next word: the sidebar must not move; films it (`quizscroll-*.mp4`, LYR-658) |
| reimport | The book is reimported with 2.5 MB of saved words, the app is closed half way, then it's reimported again (LYR-468, LYR-475) |

Every run fails on a crash, a crash screen or "not responding". A run of everything takes about 15 minutes, one test
about 9. The first run after anything native changes (packages, plugins, app config) builds the whole app and takes
about 25.

## Running it
```bash
gh api -X POST repos/DleanJeans/lyricsionary/actions/workflows/emulator.yml/dispatches -f ref=main \
  -f 'inputs[ref]=<commit sha>' -f 'inputs[tests]='
gh api 'repos/DleanJeans/lyricsionary/actions/workflows/emulator.yml/runs?per_page=3' --jq '.workflow_runs[]|[.id,.status,.conclusion]|@tsv'
```
`inputs[ref]` is the app to test; the test itself comes from `ref`. `inputs[tests]` picks some of
`screens header phrase frame drag panel reimport load` (empty: all).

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

## Things that trip it up
- The screen's text can't be read while the app is busy (parsing a book), so an empty reading is not "gone".
- A swipe from the screen's very edge is Android's Back.
- The emulator draws in software, so times are slower than on a phone. Compare runs with each other.
- Where the reload lands in the reimport differs from run to run; `summary.md` says the percent and which text the
  book had.

## Adding a check
Add a `test_*` function to `run.py` and to its `tests` list. It starts from whatever the one before left, so open the
screen it needs itself.
