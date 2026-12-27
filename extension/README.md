# Lyricsionary Importer (Chrome and Firefox)

A toolbar button that sends the lyrics on the page you're viewing to the Lyricsionary web app
(https://lyricsionary.expo.app), for sites that won't open in the web app's Web screen.

- The popup runs the app's own scrapers (`src/utils/scrapeLyricsJS.ts`, `detectLyricsJS.ts`) on the page, only when
  you press **Read this page** in the popup (`activeTab`), except as below. The popup shows the installed version. Fix a scraper there and rebuild: the extension picks it up.
- **Send to Lyricsionary** focuses the app's tab or opens one, and the song opens as a new song in the Editor,
  with the page's translations (Genius versions, LyricsTranslate, Musixmatch, Letras). Lyrics.com and LyricFind are read too.
- **Get lyrics / Search lyrics on Google** in the app: the new tab is read without a click. The extension watches it,
  through the pages you open there, and sends the first one with lyrics to the app (for 10 minutes). That is why it
  may read Google and the lyrics sites it knows.
- **Find IPA on Google** in the app: `app-bridge.js` passes the request to `background.js`, which opens the Google search in a background tab, `google-ipa.js` reads the IPA out of it, and the tab closes. Without the extension the app falls back to copying the IPA by hand.
- **DeepL on the web app** (Write mode, the Editor's translation): DeepL can't load inside the web app, so `app-bridge.js` passes
  the text to `background.js`, which opens DeepL in a background tab, and `deepl.js` reads the translation and sends it back.
  Write mode keeps its tab open for the next sentence (closed when you leave Write); the Editor's tab closes once read.
  Without the extension (or with a version before 0.3.0) the Editor falls back to opening DeepL in a tab to copy from.
  Write mode on the web is locked until the extension answers and its bridge can reach `background.js` (0.3.1+ says so;
  after the extension is updated or reloaded, the app's tab must be reloaded to connect again).
- **Word Editor's Open in new tab**: the web app can't read where its Wiktionary or Google frame has got to, so `frame-url.js`
  tells it, and the page on screen opens rather than the word's entry. Without the extension (before 0.8.0) the entry opens.
- `app-bridge.js` runs only on the app's site (and localhost) and hands the song to the page with `postMessage`;
  the app takes it in `src/hooks/useExtensionImport.ts`. Nothing leaves your browser.

## Build

    pnpm build:extension

Writes `extension/dist/chrome`, `extension/dist/firefox` and a zip of each for the stores.
Bump `extension/version.json` before uploading a new version to a store.

## Install unpacked

- **Chrome / Edge / Brave:** `chrome://extensions` → Developer mode on → Load unpacked → `extension/dist/chrome`.
  After a rebuild, press the reload icon on the extension's card.
- **Firefox (128+):** `about:debugging#/runtime/this-firefox` → Load Temporary Add-on → `extension/dist/firefox/manifest.json`.
  Firefox removes it on restart; a signed self-distributed .xpi from addons.mozilla.org keeps it.
  If Firefox lists the app's site under the extension's permissions as not granted, allow it there.

## Automatic updates on a Mac (Chrome, Edge, Brave)

No store needed. In Terminal, once per computer:

    curl -fsSL https://lyricsionary.expo.app/extension/update-mac.sh | bash

It downloads the extension into `~/Lyricsionary-extension` (load that folder unpacked once), and macOS checks for a
newer build every 15 minutes. The extension sees the changed files within a minute and reloads itself
(`src/self-update.js`, which compares `build.json`); reload the app's tab afterwards. Remove it with:

    bash ~/"Library/Application Support/Lyricsionary/update-mac.sh" uninstall

The setup script itself doesn't update: run the first command again to get a newer one.
Firefox can't do this, as it drops an unsigned add-on on every restart.

## Files

- `src/popup.*`: the toolbar popup. `?tab=<id>` makes it read another tab (for testing it as a page).
- `src/background.js`: finds or opens the app's tab and passes the song on.
- `src/self-update.js`: reloads an unpacked install when its folder holds a newer build.
- `update-mac.sh`: downloads new builds into that folder; served at `/extension/update-mac.sh`.
- `src/app-bridge.js`: content script on the app's site.
- `src/deepl.js`: content script on DeepL; reads only tabs the extension opened for the app.
- Generated at build: `scrapers.js` (the app's scrapers as plain functions, as MV3 allows no eval), `config.js`, `manifest.json`.
