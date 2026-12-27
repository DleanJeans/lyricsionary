import fs from 'fs';
import path from 'path';
import { FRAME_URL_REQUEST, readFrameUrl } from '../src/utils/frameUrl';

// The extension's script in a frame on `href`, with what it posts to the parent
function runFrameScript(href: string, title: string) {
  const posted: { data: unknown; origin: string }[] = [];
  const listeners: Record<string, (event?: unknown) => void> = {};
  const parent = { postMessage: (data: unknown, origin: string) => posted.push({ data, origin }) };
  const window = { parent, addEventListener: (type: string, fn: (event?: unknown) => void) => (listeners[type] = fn) };
  const location = { href };
  const script = fs.readFileSync(path.join(__dirname, '../extension/src/frame-url.js'), 'utf8');
  new Function('window', 'location', 'document', script)(window, location, { title });
  const ask = (origin: string) => listeners.message({ source: parent, origin, data: FRAME_URL_REQUEST });
  return { posted, ask, listeners, location };
}

describe('where the Word Editor frame is (Open in new tab)', () => {
  const page = 'https://en.m.wiktionary.org/wiki/Herz#German';

  it('tells the app the page it is on, and again after a jump to a heading', () => {
    const frame = runFrameScript(page, 'Herz');
    frame.ask('https://lyricsionary.expo.app');
    expect(frame.posted[0].origin).toBe('https://lyricsionary.expo.app');
    expect(readFrameUrl(frame.posted[0].data)).toEqual({ url: page, title: 'Herz' });
    frame.location.href = 'https://en.m.wiktionary.org/wiki/Herz#Noun';
    frame.listeners.hashchange();
    expect(readFrameUrl(frame.posted[1].data)?.url).toBe(frame.location.href);
  });

  it('tells no other site', () => {
    const frame = runFrameScript(page, 'Herz');
    frame.ask('https://example.com');
    expect(frame.posted).toEqual([]);
  });

  it('ignores other messages and addresses', () => {
    expect(readFrameUrl({ source: 'lyricsionary-extension', type: 'ipa-result' })).toBeNull();
    expect(readFrameUrl({ source: 'lyricsionary-extension', type: 'frame-url', url: 'javascript:alert(1)' })).toBeNull();
  });
});
