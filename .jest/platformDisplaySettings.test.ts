import AsyncStorage from '@react-native-async-storage/async-storage';
import { deviceKey, keepDeviceSettings, readDisplaySettings, readPlatformSetting, writeDisplaySettings } from '../src/services/platformSettings';
import { flushWrites } from '../src/services/storageWrites';
import { mergeBooks, SYNCED_KEYS } from '../src/services/sync/records';
import { versionPickChanges } from '../src/utils/books/splitView';
import { besideVersion, linkBooks, NO_VERSION, unlinkBook } from '../src/utils/books/versions';
import { platformKey } from '../src/utils/platformKeys';
import type { Book } from '../src/types';

// LYR-300: Lyrics and Book display settings, Side by side included, are kept apart for the web and the app

vi.mock('@react-native-async-storage/async-storage', async () => ({
  default: (await vi.importActual<any>('@react-native-async-storage/async-storage/jest/async-storage-mock')).default,
}));

const onWeb = () => vi.stubGlobal('document', {});
const onApp = () => vi.unstubAllGlobals();
const book = (id: string, extra: Partial<Book> = {}): Book => ({
  id, title: id, languages: ['German'], format: 'epub', fileHash: id, chapters: [], wordCount: 0, importedAt: 0,
  position: { chapter: 0, paragraph: 0 }, ...extra,
});
const linked = () => linkBooks([book('de'), book('en')], 'de', 'en', () => 'g');
const pick = (books: Book[], picked: string) => books.map((b) => (b.id === 'de' ? { ...b, ...versionPickChanges('en', picked) } : b));

describe('display settings per platform', () => {
  beforeEach(async () => {
    onApp();
    await AsyncStorage.clear();
  });
  afterEach(onApp);

  it('gives the web its own synced keys, started from the shared value', async () => {
    await AsyncStorage.setItem('@lyricsionary_book_settings', 'shared');
    expect(await readPlatformSetting('@lyricsionary_book_settings')).toBe('shared');
    onWeb();
    expect(platformKey('@lyricsionary_book_settings')).toBe('@lyricsionary_book_settings_web');
    expect(await readPlatformSetting('@lyricsionary_book_settings')).toBe('shared');
    await flushWrites();
    await AsyncStorage.setItem('@lyricsionary_book_settings', 'changed on the phone');
    expect(await readPlatformSetting('@lyricsionary_book_settings')).toBe('shared');
    expect(SYNCED_KEYS).toEqual(expect.arrayContaining(['learn_settings', 'learn_settings_web', 'book_settings', 'book_settings_web']));
  });

  it('shows side by side on the web while the app reads the book alone', () => {
    let books = pick(linked(), NO_VERSION);
    expect(besideVersion(books, 'de')).toBeUndefined();
    onWeb();
    expect(besideVersion(books, 'de')?.id).toBe('en');
    books = pick(books, 'en');
    onApp();
    expect(besideVersion(books, 'de')).toBeUndefined();
    expect(unlinkBook(books, 'en').find((b) => b.id === 'de')).toMatchObject({ besideVersionId: undefined, webBesideVersionId: undefined });
  });

  it("keeps each platform's choice when a book changed on both", () => {
    const app = book('de', { besideVersionId: NO_VERSION, webBesideVersionId: NO_VERSION, updatedAt: 2 });
    const web = book('de', { webBesideVersionId: 'en', updatedAt: 1 });
    onWeb();
    expect(mergeBooks(web, app)).toMatchObject({ besideVersionId: NO_VERSION, webBesideVersionId: 'en' });
    onApp();
    expect(mergeBooks(app, web)).toMatchObject({ besideVersionId: NO_VERSION, webBesideVersionId: 'en' });
  });
});

// LYR-446: display settings are each device's own; settings that aren't about the screen still sync
describe('display settings per device', () => {
  const KEY = '@lyricsionary_book_settings';
  const read = async (key: string) => JSON.parse((await AsyncStorage.getItem(key)) ?? 'null');
  const synced = (settings: object) => AsyncStorage.setItem(KEY, JSON.stringify(settings));

  beforeEach(async () => {
    onApp();
    await AsyncStorage.clear();
  });
  afterEach(onApp);

  it('starts a device from the synced settings once, then keeps its own', async () => {
    await synced({ fontSize: 22, listenRate: 1 });
    expect(JSON.parse((await readDisplaySettings(KEY))!)).toEqual({ fontSize: 22, listenRate: 1 });
    await flushWrites();
    // Another device, or an older app, syncs other settings
    await synced({ fontSize: 30, listenRate: 1.25 });
    expect(JSON.parse((await readDisplaySettings(KEY))!)).toEqual({ fontSize: 22, listenRate: 1.25 });
    expect(SYNCED_KEYS.map((k) => `@lyricsionary_${k}`)).not.toContain(deviceKey(KEY));
  });

  it('sends only the settings that are not about the screen', async () => {
    await synced({ fontSize: 22, listenRate: 1 });
    await readDisplaySettings(KEY);
    await writeDisplaySettings(KEY, () => ({ fontSize: 26, listenRate: 1 }), { fontSize: 26 });
    expect(await read(KEY)).toEqual({ fontSize: 22, listenRate: 1 });
    await writeDisplaySettings(KEY, () => ({ fontSize: 26, listenRate: 1.5 }), { listenRate: 1.5 });
    expect(await read(KEY)).toEqual({ fontSize: 22, listenRate: 1.5 });
    expect(await read(deviceKey(KEY))).toEqual({ fontSize: 26, listenRate: 1.5 });
  });

  it('lets a new device with nothing saved start from what syncs later', async () => {
    expect(await readDisplaySettings(KEY)).toBeNull();
    await keepDeviceSettings(KEY);
    await flushWrites();
    await synced({ fontSize: 24 });
    expect(JSON.parse((await readDisplaySettings(KEY))!)).toEqual({ fontSize: 24 });
  });

  it('keeps the web and the app copy apart, so a backup from one leaves the other alone', () => {
    expect(deviceKey(KEY)).toBe('@lyricsionary_book_settings_device');
    onWeb();
    expect(deviceKey(KEY)).toBe('@lyricsionary_book_settings_web_device');
  });
});
