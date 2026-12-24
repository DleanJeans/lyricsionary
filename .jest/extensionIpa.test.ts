import { isExtensionAck } from '../src/utils/extensionRequest';
import { lookupIpaViaExtension, ipaResultFromMessage, EXTENSION_ACK_MS } from '../src/utils/extensionIpa';

const ext = (extra: object) => ({ source: 'lyricsionary-extension', ...extra });

describe('ipaResultFromMessage', () => {
  it('reads the IPA of the matching lookup', () => {
    expect(ipaResultFromMessage(ext({ type: 'ipa-result', id: 'a', results: ['/a.muʁ/', 5, ''] }), 'a')).toEqual(['/a.muʁ/']);
  });
  it('ignores other lookups, sources and shapes', () => {
    expect(ipaResultFromMessage(ext({ type: 'ipa-result', id: 'b', results: [] }), 'a')).toBeNull();
    expect(ipaResultFromMessage({ source: 'evil', type: 'ipa-result', id: 'a', results: ['/x/'] }, 'a')).toBeNull();
    expect(ipaResultFromMessage(ext({ type: 'ipa-result', id: 'a', results: 'x' }), 'a')).toBeNull();
    expect(ipaResultFromMessage(null, 'a')).toBeNull();
  });
});

describe('isExtensionAck', () => {
  it('matches only the extension ack for the id', () => {
    expect(isExtensionAck(ext({ type: 'ipa-ack', id: 'a' }), 'ipa-ack', 'a')).toBe(true);
    expect(isExtensionAck(ext({ type: 'ipa-ack', id: 'b' }), 'ipa-ack', 'a')).toBe(false);
  });
});

describe('lookupIpaViaExtension', () => {
  const listeners: ((e: any) => void)[] = [];
  const win: any = {
    location: { origin: 'https://x.test' },
    addEventListener: (_: string, l: any) => listeners.push(l),
    removeEventListener: (_: string, l: any) => listeners.splice(listeners.indexOf(l), 1),
    postMessage: vi.fn(),
  };
  beforeEach(() => {
    vi.useFakeTimers();
    (globalThis as any).window = win;
    win.postMessage.mockClear();
  });
  afterEach(() => {
    vi.useRealTimers();
    delete (globalThis as any).window;
  });

  it('resolves null when no extension acknowledges', async () => {
    const p = lookupIpaViaExtension('https://www.google.com/search?q=x');
    vi.advanceTimersByTime(EXTENSION_ACK_MS + 1);
    await expect(p).resolves.toBeNull();
    expect(listeners).toHaveLength(0);
  });

  it('resolves with the IPA the extension sends back', async () => {
    const p = lookupIpaViaExtension('https://www.google.com/search?q=x');
    const { id } = win.postMessage.mock.calls[0][0];
    const send = (data: object) => listeners.forEach((l) => l({ source: win, origin: win.location.origin, data }));
    send(ext({ type: 'ipa-ack', id }));
    vi.advanceTimersByTime(EXTENSION_ACK_MS + 1);
    send(ext({ type: 'ipa-result', id, results: ['/a.muʁ/'] }));
    await expect(p).resolves.toEqual(['/a.muʁ/']);
  });
});
