import fs from 'fs';
import path from 'path';
import { FRAME_URL_REQUEST, readFrameLeaving, readFrameUrl } from '../src/utils/frameUrl';

// The extension's script in a frame on `href`, with what it posts to the parent
function runFrameScript(href: string, title: string) {
  const posted: { data: unknown; origin: string }[] = [];
  const listeners: Record<string, (event?: unknown) => void> = {};
  const parent = { postMessage: (data: unknown, origin: string) => posted.push({ data, origin }) };
  const window = { parent, addEventListener: (type: string, fn: (event?: unknown) => void) => (listeners[type] = fn) };
  const location = { href };
  const script = fs.readFileSync(path.join(__dirname, '../extension/src/frame-url.js'), 'utf8');
  const document = { title, addEventListener: (type: string, fn: (event?: unknown) => void) => (listeners[type] = fn) };
  new Function('window', 'location', 'document', script)(window, location, document);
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

  it('says where a followed link goes, in case that page refuses the frame', () => {
    const frame = runFrameScript(page, 'Herz');
    frame.ask('https://lyricsionary.expo.app');
    const href = 'https://en.wiktionary.org/w/index.php?title=Herz&action=edit';
    const click = (link: { href: string; target?: string }) => frame.listeners.click({ button: 0, target: { closest: () => link } });
    click({ href });
    expect(readFrameLeaving(frame.posted[frame.posted.length - 1].data)).toBe(href);
    const sent = frame.posted.length;
    click({ href: 'https://en.m.wiktionary.org/wiki/Herz#Noun' });
    click({ href, target: '_blank' });
    expect(frame.posted.length).toBe(sent);
  });

  it('ignores other messages and addresses', () => {
    expect(readFrameUrl({ source: 'lyricsionary-extension', type: 'ipa-result' })).toBeNull();
    expect(readFrameUrl({ source: 'lyricsionary-extension', type: 'frame-url', url: 'javascript:alert(1)' })).toBeNull();
  });
});
