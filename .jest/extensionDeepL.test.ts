import {
  DEEPL_ACK_MS,
  closeDeepLSession,
  deeplResultFromMessage,
  hasExtensionDeepL,
  isDeepLAck,
  isDeepLFeatureMessage,
  isDeepLTranslatorUrl,
  translateViaExtension,
  watchExtensionDeepL,
} from '../src/utils/extensionDeepL';
import { deeplTabUrl } from '../src/utils/deeplTranslation';

declare const require: (path: string) => any;
const fs = require('fs');
const path = require('path');
const build = require('../scripts/build-extension.js');

const ext = (extra: object) => ({ source: 'lyricsionary-extension', ...extra });

describe('isDeepLTranslatorUrl', () => {
  it('takes only DeepL translator addresses with text in them', () => {
    expect(isDeepLTranslatorUrl(deeplTabUrl('https://www.deepl.com/en/translator', 'en', 'de', 'so cold'))).toBe(true);
    expect(isDeepLTranslatorUrl('https://www.deepl.com/en/translator#en/de/hi')).toBe(true);
    expect(isDeepLTranslatorUrl('https://evil.test/translator#en/de/hi')).toBe(false);
    expect(isDeepLTranslatorUrl('https://www.deepl.com/en/translator')).toBe(false);
    expect(isDeepLTranslatorUrl(5)).toBe(false);
  });
});

describe('deeplResultFromMessage', () => {
  it('reads the translation of the matching request', () => {
    expect(deeplResultFromMessage(ext({ type: 'deepl-result', id: 'a', text: 'so kalt', from: 'so cold' }), 'a')).toEqual({
      source: 'so cold',
      text: 'so kalt',
    });
  });
  it('ignores other requests, sources and shapes', () => {
    expect(deeplResultFromMessage(ext({ type: 'deepl-result', id: 'b', text: 'x' }), 'a')).toBeNull();
    expect(deeplResultFromMessage({ source: 'evil', type: 'deepl-result', id: 'a', text: 'x' }, 'a')).toBeNull();
    expect(deeplResultFromMessage(ext({ type: 'deepl-result', id: 'a', text: 3 }), 'a')).toBeNull();
    expect(deeplResultFromMessage(null, 'a')).toBeNull();
  });
});

describe('isDeepLAck / isDeepLFeatureMessage', () => {
  it('matches only the extension messages', () => {
    expect(isDeepLAck(ext({ type: 'deepl-ack', id: 'a' }), 'a')).toBe(true);
    expect(isDeepLAck(ext({ type: 'deepl-ack', id: 'b' }), 'a')).toBe(false);
    expect(isDeepLFeatureMessage(ext({ type: 'features', deepl: true }))).toBe(true);
    expect(isDeepLFeatureMessage(ext({ type: 'features' }))).toBe(false);
    expect(isDeepLFeatureMessage({ source: 'evil', type: 'features', deepl: true })).toBe(false);
  });
});

describe('translateViaExtension', () => {
  const listeners: ((e: any) => void)[] = [];
  const win: any = {
    location: { origin: 'https://x.test' },
    addEventListener: (_: string, l: any) => listeners.push(l),
    removeEventListener: (_: string, l: any) => listeners.splice(listeners.indexOf(l), 1),
    postMessage: vi.fn(),
  };
  const send = (data: object) => [...listeners].forEach((l) => l({ source: win, origin: win.location.origin, data }));
  const url = 'https://www.deepl.com/translator#en/de/so%20cold';
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('window', win);
    win.postMessage.mockClear();
    listeners.length = 0;
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('resolves null when no extension acknowledges', async () => {
    const p = translateViaExtension({ url, text: 'so cold' });
    vi.advanceTimersByTime(DEEPL_ACK_MS + 1);
    await expect(p).resolves.toBeNull();
    expect(listeners).toHaveLength(0);
  });

  it('resolves null at once for an address that is not DeepL', async () => {
    await expect(translateViaExtension({ url: 'https://evil.test/', text: 'x' })).resolves.toBeNull();
    expect(win.postMessage).not.toHaveBeenCalled();
  });

  it('sends the text, url and session, and resolves with the translation', async () => {
    const p = translateViaExtension({ url, text: 'so cold', session: 'write-1' });
    const request = win.postMessage.mock.calls[0][0];
    expect(request).toMatchObject({ source: 'lyricsionary-app', type: 'deepl-translate', url, text: 'so cold', session: 'write-1' });
    send(ext({ type: 'deepl-ack', id: request.id }));
    vi.advanceTimersByTime(DEEPL_ACK_MS + 1);
    send(ext({ type: 'deepl-result', id: request.id, text: 'so kalt', from: 'so cold' }));
    await expect(p).resolves.toBe('so kalt');
  });

  it('closes a session', () => {
    closeDeepLSession('write-1');
    expect(win.postMessage.mock.calls[0][0]).toEqual({ source: 'lyricsionary-app', type: 'deepl-close', session: 'write-1' });
  });

  it('learns from the extension that it does DeepL', () => {
    expect(hasExtensionDeepL()).toBe(false);
    watchExtensionDeepL();
    expect(win.postMessage.mock.calls[0][0]).toEqual({ source: 'lyricsionary-app', type: 'ping' });
    send(ext({ type: 'features', deepl: true }));
    expect(hasExtensionDeepL()).toBe(true);
  });
});

describe('extension: DeepL', () => {
  const src = (file: string) => fs.readFileSync(path.join(__dirname, '../extension/src', file), 'utf8');

  it('runs deepl.js on DeepL pages', () => {
    for (const browser of ['chrome', 'firefox']) {
      const manifest = build.manifestFor(browser, '1.0.0');
      const deepl = manifest.content_scripts.find((c: any) => c.js.includes('deepl.js'));
      expect(deepl.matches).toEqual(['https://www.deepl.com/*']);
    }
  });

  it('the bridge answers the app and passes DeepL requests on', () => {
    const bridge = src('app-bridge.js');
    expect(bridge).toContain("type: 'features', deepl: true");
    expect(bridge).toContain("type: 'deepl-ack'");
    expect(bridge).toContain("type: 'deepl-translate'");
    expect(bridge).toContain("'lyricsionary-deepl-result'");
  });

  it('the background script only opens DeepL translator addresses', () => {
    const background = src('background.js');
    const match = background.match(/const isDeepLUrl = \(url\) => (.+);\n/);
    const isDeepLUrl = new Function('url', `return ${match[1]}`);
    expect(isDeepLUrl('https://www.deepl.com/translator#en/de/hi')).toBe(true);
    expect(isDeepLUrl('https://www.deepl.com.evil.test/translator#en/de/hi')).toBe(false);
    expect(isDeepLUrl('javascript:alert(1)')).toBe(false);
  });

  it('deepl.js reads a translation only once it is of the text asked for', () => {
    const script = src('deepl.js');
    const match = script.match(/const translationReady = \(source, expected, target\) =>\s*([\s\S]+?);\n/);
    const norm = (s: string) => String(s || '').replace(/\s+/g, ' ').trim();
    const ready = new Function('norm', 'source', 'expected', 'target', `return ${match[1]}`).bind(null, norm);
    expect(ready('so cold', 'so cold', 'so kalt')).toBe(true);
    expect(ready('so', 'so cold', 'so kalt')).toBe(false);
    expect(ready('so cold', 'so cold', '[...]')).toBe(false);
    expect(ready('so cold', 'so cold', '')).toBe(false);
    expect(ready('so  cold\n', 'so cold', 'so kalt')).toBe(true);
  });
});
