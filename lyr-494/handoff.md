# LYR-494 build handoff: navbar without modes, layout B (one Library)

## Where it stands (Dec 27, 12:33 PM, stopped on request)
- Code: branch `claude/project-thread-lsya7l` of DleanJeans/lyricsionary, 5 commits on top of main at 6a8d1e2, 93 files. Not on main.
- 8435331 Review and Words sources, last-texts store (sections 2 and 4). e71a71f Library, Add, phone bar, sidebar (section 1). 310a00e Read inside Learn, Opened lately, phone header, BookLearn removed (sections 2 and 3). 359941f start-up, Back, modes removed (section 5). 469f009 fixes from the browser check.
- Sonnet wrote it and was stopped during the browser checks, so there is no final report. The code is not reviewed, and the test and type-check results for the last commit are unknown.
- Screenshots from that check: `/mnt/project-files/LYR-494/screens/` (360 and 1440 wide), not looked through by a reviewer.

## Left to do
1. Bring the branch up to date with main, keeping LYR-493's quick switching.
2. Run `pnpm test:unit` and `npx tsc --noEmit`; compare type errors with main's.
3. Review the diff once with Opus against this plan. Look hardest at start-up and resume, what shows when a review ends with a book open last, Seen counts for All, and song counting speed in the All list.
4. Finish the browser checks listed at the end of this plan, 390 wide included.
5. Run the Android emulator test (docs/emulator-test.md) for the new phone header.
6. Push to main, check the builds and the live site, set the ticket In Review.

Approved mockup: https://dleanjeans.github.io/mockups/lyricsionary/LYR-494/ (source: /mnt/project-files/LYR-494/src.html; layout B, `opt==='B'`).
Read AGENTS.md, docs/workflow.md (UI conventions) and docs/plane-workflow.md (Shipping) first. The Songs/Books mode goes away completely: when done, `appMode`, `setAppMode`, `ModeSwitch`, `BookLearn` and `src/utils/appMode.ts`'s mode functions are gone from src (migration reads of old storage keys excepted).

## What the person sees
- Phone bar: Library, Learn, Words, Web (Web only where HAS_WEB_TAB). Wide sidebar: Learn, Words, Library, with Editor as Library's child. No Read, Songs, Books or Snippets rows.
- Library: title "Library", search, one "Add" button, then pills All | Songs | Books | Snippets, then the list.
- Learn: the text opened last (song, book or snippet) | Review | Write. The Read screen shows with the Learn tab lit.
- Review and Words: All | Songs | Books | Snippets, on phones too.

## 1. Library = four sibling tab routes under one header
Do NOT merge SongsScreen and BooksScreen into one component. Keep them as tab routes with a shared header, as ModeSwitch did, so each keeps its state and URL:
- Routes `Library` (new, All, path `library`), `Songs` (`songs`), `Books` (`books`), `Snippets` (new, path `snippets`; SnippetsTab moves out of BooksScreen into it). Keep Songs `lazy: false`.
- New `src/components/LibraryHeader.tsx`: title, `actions` slot (search and so on), Add, pills (TabSwitch). Same height and position on all four, so switching doesn't jump. A pill navigates to its route.
- The last filter is remembered on this device (`@lyricsionary_library_filter`; when unset: `all`). The Library tab opens that route; the tab is lit on all four, and on Editor on phones.
- Add menu (Popover or ActionSheet, shared pieces): "Find lyrics on the web" (HAS_WEB_TAB only, opens Web), "Type or paste lyrics" (Editor), "Import a book" (Books' import), "Paste a snippet" (the snippet dialog). On the web a file picker needs the tap itself: call `pickBookFile()` in the tap handler and hand the result to Books.
- SongsScreen loses its own title row; its search, language and sort controls stay and work as now, including `searchQuery` from Editor and the 100% of search-in-lyrics. BooksScreen loses the title tabs and its import button; grid/list toggle, Check folder and pull to refresh stay.
- All list: songs (not archived), books (linked versions as one entry, `libraryGroups`) and snippets in one virtualized FlatList, newest first by lastOpenedAt ?? importedAt/createdAt (snippets: the recents store below, else createdAt). Cards as in the mockup: ring with % known / cover with progress bar / bubble icon; kind, flag, author, when. Tapping opens exactly as the kind's own screen does (book downloads, reimporting guard, quiz-locked song): share that code, don't copy it. Holding a card goes to its own screen with that item's menu open.
  Never count every song's words in one go: only songs on screen, a few at a time, as SongsScreen does (songsToCount, songsCountBehind). Search matches titles, artists, authors and snippet text.
  Empty: one EmptyState saying nothing is here yet and that Add brings in a song, book or snippet. Search with no match: "No matches".
- `songsCountBehind` must also allow Library.

## 2. The text opened last
New `src/store/useLastTexts.ts`, device-only (`@lyricsionary_last_texts`), not synced: up to 5 `{kind: 'song'|'book'|'snippet', id}`, newest first. Missing key: seed from songs' and books' lastOpenedAt; if the old `@lyricsionary_app_mode` was 'books', the latest book goes first. Deleted texts are skipped when read.
- Recorded when Learn shows a song in Song mode that the person opened (never one a review put there: `byReview`, placeholderSong) and when Read shows a book or snippet that isn't a `peek`.
- Learn tab pressed: goes to whichever of the Learn and Read routes was focused last this session, else to the last text (Read with its bookId for a book or snippet, since currentBookId only knows books after a restart).
- LearnModeSwitch's first segment takes the last text's kind: Song / Book / Snippet with its icon (mockup). In Learn with a book or snippet last, tapping it goes to Read. The disabled/locked Song rules stay for songs.
- A small chevron right after that segment opens "Opened lately" (Popover, shared list rows): icon, title, author; full text, wrapping, nothing cut. Picking one opens it as Library does. A quiz-locked song can't be picked.

## 3. Read inside Learn
- Read stays its own screen. Its header gets the same switch, with Book/Snippet selected. Review: goes to Learn and resumes the hosted review, else starts one with the remembered source. Write: goes to Learn with Write open.
- Phone header, 3 rows (mockup): switch + listen, search, settings | title and author + timer | chapter arrows and name + versions, quick pill, pick words, hide menus. Wide: switch row on top, the rest as now. Extend `readerHeaderLayout`, with its tests. Must fit 360 px wide and font scale 1.3 with no cut text. Hidden UI, footnotes, peek, Android Back order and wide lookup panels are unchanged. Back from a book goes to Books, from a snippet to Snippets.
- BookLearn is removed. `/book-learn` and a saved resume screen 'BookLearn' open Learn. All reviews run in Learn: drop `host` from HostedReview, `getSongsReview` becomes `getHostedReview`.
- When a review ends or is closed and the last text is a book or snippet, don't leave the review's song on screen: go to Read.

## 4. Sources: All | Songs | Books | Snippets
- `type TextSource = 'all'|'songs'|'books'|'snippets'`. A snippet's word has a context whose bookId is a snippet id (`isSnippetBookId`); Books no longer includes it. A word saved from several shows in each. Words from nowhere count as Songs in Words, as now.
- Review: ReviewSourceSwitch on every layout, 4 options, choice remembered (`@lyricsionary_review_source`, default all). Tapping Review uses it. A song's own review and the launch review keep working as now. Empty text for snippets: "No words from your snippets are due."
- Words: same switch on every layout, own key (`@lyricsionary_words_source`, default all), independent of what is open. It filters Saved, Unsaved, Top and the language menu as the wide switch does now. Phone: put it in the row with Filters; it must fit 360 px (wrap if needed).
- Seen: songs = song counts, books = book counts, snippets = the snippets counted the same way, all = the three added per word and ranked again. Labels for all and snippets: "n texts · n lines". WordStanding's Seen pill follows Words' source. Counting must stay in the background as `ensureBookCounts` does; while it runs, show what the books view shows now.
- One language pick for Words (WORDS_LANGUAGES_KEY); drop the books one and `setHasSourceSwitch`. Opening any text sets it, as `followOpenedLanguage` does.
- WordCard's line: from the picked source first; for all, the first context with a line.

## 5. Opening the app
- Lands on Learn or Read by the last text. Last text a song: launch review as today. Book or snippet: straight to the page, no launch review (as Books mode did). Saved review, OTA resume, safe start and web addresses keep today's order of precedence.
- A web reload on any address stays there. `/` follows the last text.
- Settings and Review history Back: where you came from, else Learn's target.

## Must not change
Review and quiz behavior, sync records (nothing new is synced; `app_mode` stays unsynced), backups made earlier still import, openWordDetails rules, SidePanel rules, no clipped text, launch loading screen and its tests' intent.
LYR-493 (44ece64, on main) made switching between the Books and Snippets lists fast (built once, kept mounted, memoized elements, width of a hidden list ignored). Keep that speed between all four Library routes: they stay mounted, their FlatList elements stay memoized, and once a Library screen has been shown for about 800 ms the unvisited siblings are built out of sight. Update `.jest/booksTabSwitch.test.ts` and the Books|Snippets steps in `test_screens` of `e2e/android/run.py` to the new screens.

## Tests and checks
- Vitest for: last texts (seed, migration, dedupe, deleted), Learn tab target, start screen rule, TextSource filters, merged Seen counts, tab bar and sidebar items per platform, header layout. Update tests of removed behavior to the new rule; never delete a test whose behavior still applies.
- `pnpm test:unit` and `npx tsc --noEmit` clean (compare tsc with main first).
- `npx expo export --platform web`, serve dist, and look with Playwright at 360x780, 390x844 and 1440x900: all four Library views, empty Library, Add menu, Learn with each kind, Opened lately, Review picker, Words, reload on each address, start with a book last. Seeding: /tmp/look.js and /mnt/project-files/ticket-testing/h.js.
- Web can't show Android-only flex bugs: never override `flex` with flexBasis/flexGrow longhands.
- docs/workflow.md: update the parts about Songs/Books screens and modes; name no person.
