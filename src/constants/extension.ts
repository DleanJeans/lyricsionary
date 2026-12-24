// The browser extension's downloads, built and served with the web app by web.yml (pnpm build:extension),
// so they match the app that's live. The file name carries the version, to tell downloads apart
import { version } from '../../extension/version.json';

export const EXTENSION_DOWNLOADS = {
  chrome: `/extension/lyricsionary-chrome-${version}.zip`,
  firefox: `/extension/lyricsionary-firefox-${version}.zip`,
};
export const EXTENSION_RELEASES_URL = 'https://github.com/DleanJeans/lyricsionary/releases?q=extension&expanded=true';

export type Browser = 'chrome' | 'firefox';

export const EXTENSION_STEPS: Record<
  Browser,
  {
    text: string;
    copy?: string;
  }[]
> = {
  chrome: [
    {
      text: 'Download the zip and unzip it',
    },
    {
      text: 'Open chrome://extensions (edge://extensions in Edge)',
      copy: 'chrome://extensions',
    },
    {
      text: 'Turn on Developer mode, top right',
    },
    {
      text: 'Click Load unpacked and pick the unzipped folder',
    },
    {
      text: 'Pin it from the puzzle icon in the toolbar',
    },
  ],
  firefox: [
    {
      text: 'Download the zip (no need to unzip it)',
    },
    {
      text: 'Open about:debugging#/runtime/this-firefox',
      copy: 'about:debugging#/runtime/this-firefox',
    },
    {
      text: 'Click Load Temporary Add-on and pick the zip',
    },
    {
      text: 'Firefox removes it when it restarts: load it again then',
    },
  ],
};

