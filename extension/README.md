# Lyricsionary Importer (Chrome and Firefox)

A toolbar button that sends the lyrics on the page you're viewing to the Lyricsionary web app
(https://lyricsionary.expo.app), for sites that won't open in the web app's Web screen.

- The popup runs the app's own scrapers (`src/utils/scrapeLyricsJS.ts`, `detectLyricsJS.ts`) on the page, only when
  you click the button (`activeTab`). Fix a scraper there and rebuild: the extension picks it up.
- **Send to Lyricsionary** focuses the app's tab or opens one, and the song opens as a new song in the Editor,
  with the page's translations (Genius versions, LyricsTranslate, Musixmatch, Letras).
- **Find IPA on Google** in the app: `app-bridge.js` passes the request to `background.js`, which opens the Google search in a background tab, `google-ipa.js` reads the IPA out of it, and the tab closes. Without the extension the app falls back to copying the IPA by hand.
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

## Files

- `src/popup.*`: the toolbar popup. `?tab=<id>` makes it read another tab (for testing it as a page).
- `src/background.js`: finds or opens the app's tab and passes the song on.
- `src/app-bridge.js`: content script on the app's site.
- Generated at build: `scrapers.js` (the app's scrapers as plain functions, as MV3 allows no eval), `config.js`, `manifest.json`.
