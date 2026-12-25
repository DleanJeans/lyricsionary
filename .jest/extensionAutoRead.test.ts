import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const source = fs.readFileSync(path.resolve(__dirname, '../extension/src/background.js'), 'utf8');

// background.js run with a stand-in for chrome: one app tab, and lyrics on whatever page `page` names
function background(page: { hasLyrics: boolean; fallback?: boolean }) {
  const listeners: Record<string, ((...args: any[]) => any)[]> = { updated: [], removed: [], message: [] };
  const storage: Record<string, unknown> = {};
  const sent: any[] = [];
  const event = (name: string) => ({ addListener: (fn: (...args: any[]) => any) => listeners[name].push(fn) });
  const chrome = {
    storage: {
      session: {
        get: async (key: string) => structuredClone({ [key]: storage[key] }),
        set: async (values: object) => Object.assign(storage, structuredClone(values)),
      },
    },
    scripting: {
      executeScript: async ({ func }: { func?: () => unknown }) => [{ result: func && answer(String(func)) }],
    },
    tabs: {
      query: async () => [{ id: 1, url: 'https://lyricsionary.expo.app/editor' }],
      update: async () => {},
      sendMessage: async (_: number, message: unknown) => sent.push(message),
      onUpdated: event('updated'),
      onRemoved: event('removed'),
    },
    windows: { update: async () => {} },
    runtime: { onMessage: event('message') },
  };
  const answer = (func: string) =>
    func.includes('Detect') ? page.hasLyrics : { type: 'lyrics', text: 'La la', fallback: !!page.fallback, logs: [] };
  vm.runInNewContext(source, {
    chrome,
    URL,
    setTimeout,
    LYRICSIONARY_APP_URL: 'https://lyricsionary.expo.app/',
    LYRICSIONARY_APP_MATCHES: ['https://lyricsionary.expo.app/*'],
  });
  const settle = () => new Promise((resolve) => setTimeout(resolve, 20));
  return {
    sent,
    ask: async (url: string) => {
      listeners.message.forEach((fn) => fn({ type: 'auto-read', url }, { tab: { id: 1 } }, () => {}));
      await settle();
    },
    load: async (id: number, url: string) => {
      listeners.updated.forEach((fn) => fn(id, { status: 'complete' }, { id, url }));
      await settle();
    },
  };
}

const search = "https://www.google.com/search?q=L'amour%20lyrics";

describe('extension auto read', () => {
  it('sends the lyrics of the search the app opened, without a click', async () => {
    const page = { hasLyrics: true };
    const ext = background(page);
    await ext.ask(search);
    await ext.load(2, 'https://www.google.com/search?q=L%27amour+lyrics');
    expect(ext.sent).toEqual([{ type: 'lyricsionary-import', payload: { type: 'lyrics', text: 'La la' } }]);
    // Once only
    await ext.load(2, 'https://genius.com/song');
    expect(ext.sent).toHaveLength(1);
  });

  it('keeps watching the tab until a page has lyrics', async () => {
    const page = { hasLyrics: false };
    const ext = background(page);
    await ext.ask(search);
    await ext.load(2, search);
    expect(ext.sent).toHaveLength(0);
    page.hasLyrics = true;
    await ext.load(2, 'https://genius.com/song');
    expect(ext.sent).toHaveLength(1);
  });

  it('leaves other tabs and whole-page text alone', async () => {
    const page = { hasLyrics: true, fallback: true };
    const ext = background(page);
    await ext.ask(search);
    await ext.load(3, 'https://www.google.com/search?q=something+else');
    await ext.load(2, search);
    expect(ext.sent).toHaveLength(0);
  });
});
