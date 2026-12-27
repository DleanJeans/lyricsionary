import AsyncStorage from '@react-native-async-storage/async-storage';
import { booksWithoutText, createBackup, parseBackup, restoreBackup, summarizeBackup } from '../src/services/backup';

const files = vi.hoisted(() => ({ texts: new Map<string, any>(), covers: new Map<string, string>() }));
vi.mock('../src/services/bookText', () => ({
  loadBookText: async (id: string) => files.texts.get(id) ?? null,
  saveBookText: async (text: any) => void files.texts.set(text.bookId, text),
}));
vi.mock('../src/services/bookCover', () => ({
  loadBookCover: async (id: string) => files.covers.get(id) ?? null,
  saveBookCover: async (id: string, cover: string) => void files.covers.set(id, cover),
}));

vi.mock('@react-native-async-storage/async-storage', async () => ({
  default: (await vi.importActual<any>('@react-native-async-storage/async-storage/jest/async-storage-mock')).default,
}));

describe('Backup', () => {
  beforeEach(() => AsyncStorage.clear());

  it('exports saved data but not what this phone last played', async () => {
    await AsyncStorage.multiSet([
      ['@lyricsionary_songs', '[{"id":"a"},{"id":"b"}]'],
      ['@lyricsionary_words', '[{"id":"w"}]'],
      ['@lyricsionary_songs_sort', '"title"'],
      ['@lyricsionary_last_media', '{"title":"x"}'],
      ['other_library_key', '1'],
    ]);

    const backup = await createBackup('Lyricsionary');

    expect(Object.keys(backup.data).sort()).toEqual([
      '@lyricsionary_songs',
      '@lyricsionary_songs_sort',
      '@lyricsionary_words',
    ]);
    expect(summarizeBackup(backup)).toEqual({ songs: 2, words: 1, books: 0, snippets: 0 });
  });

  it('keeps the snippets when the backup is from before them (LYR-488)', async () => {
    await AsyncStorage.clear();
    const backup = parseBackup(JSON.stringify(await createBackup('Lyricsionary')));
    await AsyncStorage.multiSet([['@lyricsionary_snippets', '[{"id":"mine"}]']]);
    await restoreBackup(backup);
    expect(await AsyncStorage.getItem('@lyricsionary_snippets')).toBe('[{"id":"mine"}]');
  });

  it('replaces the data on import and keeps the device-only keys', async () => {
    await AsyncStorage.multiSet([
      ['@lyricsionary_songs', '[{"id":"prod"}]'],
      ['@lyricsionary_words', '[]'],
    ]);
    const backup = parseBackup(JSON.stringify(await createBackup('Lyricsionary')));

    await AsyncStorage.clear();
    await AsyncStorage.multiSet([
      ['@lyricsionary_songs', '[{"id":"dev"}]'],
      ['@lyricsionary_ignored_words', '[{"word":"la","language":"fr"}]'],
      ['@lyricsionary_last_media', '{"title":"x"}'],
    ]);
    await restoreBackup(backup);

    expect(await AsyncStorage.getItem('@lyricsionary_songs')).toBe('[{"id":"prod"}]');
    expect(await AsyncStorage.getItem('@lyricsionary_words')).toBe('[]');
    expect(await AsyncStorage.getItem('@lyricsionary_ignored_words')).toBeNull();
    expect(await AsyncStorage.getItem('@lyricsionary_last_media')).toBe('{"title":"x"}');
  });

  it('names the books it has no text for, and takes a text read from Drive (LYR-307)', async () => {
    const book = (id: string, title: string) => ({ id, title, languages: ['english'], chapters: [], position: { chapter: 0, paragraph: 0 }, notHere: true, driveAt: 1 });
    await AsyncStorage.setItem('@lyricsionary_books', JSON.stringify([book('a', 'Away'), book('d', 'In Drive')]));
    const fetchedTexts = new Map([['d', { bookId: 'd', chapters: [] }]]);

    const backup = await createBackup('Lyricsionary', { fetchedTexts });

    expect(booksWithoutText(backup)).toEqual(['Away']);
    expect(backup.books?.[1].text).toEqual({ bookId: 'd', chapters: [] });
  });

  it('rejects text that is not a backup', () => {
    expect(() => parseBackup('hello')).toThrow("This isn't a Lyricsionary backup.");
    expect(() => parseBackup('{"songs":[]}')).toThrow("This isn't a Lyricsionary backup.");
    expect(() => parseBackup('{"format":"lyricsionary-backup","version":2,"data":{}}')).toThrow(/newer version/);
  });

  it('drops keys a backup should not set', () => {
    const backup = parseBackup(
      JSON.stringify({
        format: 'lyricsionary-backup',
        version: 1,
        data: { '@lyricsionary_words': '[]', '@lyricsionary_last_media': '{}', other: 'x' },
      })
    );
    expect(backup.data).toEqual({ '@lyricsionary_words': '[]' });
  });
});

declare const require: (path: string) => any;

describe('backup reminder banner', () => {
  it('is gone from the sidebar now that cloud sync covers it', () => {
    const fs = require('fs');
    expect(fs.existsSync('src/components/BackupNudge.tsx')).toBe(false);
    expect(fs.readFileSync('src/navigation/DrawerContent.tsx', 'utf8')).not.toContain('BackupNudge');
  });
});

describe('Backup file for seeding the web build (LYR-88)', () => {
  it('is a JSON file whose data values are all strings, as scripts/verify-web.js --seed expects', async () => {
    await AsyncStorage.clear();
    await AsyncStorage.setItem('@lyricsionary_songs', '[{"id":"a"}]');
    const file = JSON.parse(JSON.stringify(await createBackup('Lyricsionary')));
    expect(file.format).toBe('lyricsionary-backup');
    expect(Object.values(file.data).every((v) => typeof v === 'string')).toBe(true);
    expect(parseBackup(JSON.stringify(file)).data).toEqual(file.data);
  });
});

describe('Backup books (LYR-302)', () => {
  const book = (id: string, extra: object = {}) => ({
    id,
    title: `Book ${id}`,
    languages: ['fr'],
    format: 'epub',
    fileHash: id,
    chapters: [{ title: 'One', paragraphs: 1 }],
    wordCount: 1,
    importedAt: 1,
    position: { chapter: 0, paragraph: 0 },
    ...extra,
  });
  const text = (id: string, line = 'Bonjour') => ({ bookId: id, chapters: [{ title: 'One', paragraphs: [line] }] });
  const listed = async () => JSON.parse((await AsyncStorage.getItem('@lyricsionary_books')) ?? '[]');
  const save = (books: object[]) => AsyncStorage.setItem('@lyricsionary_books', JSON.stringify(books));
  const roundTrip = async () => parseBackup(JSON.stringify(await createBackup('Lyricsionary')));

  beforeEach(async () => {
    await AsyncStorage.clear();
    files.texts.clear();
    files.covers.clear();
  });

  it("exports each book's text and cover, and restores them on an empty install", async () => {
    await save([book('a', { hasCover: true }), book('old', { cover: 'data:old' })]);
    files.texts.set('a', text('a'));
    files.texts.set('old', text('old'));
    files.covers.set('a', 'data:a');
    const backup = await roundTrip();
    expect(summarizeBackup(backup).books).toBe(2);
    expect(backup.data['@lyricsionary_books']).toBeUndefined();

    await AsyncStorage.clear();
    files.texts.clear();
    files.covers.clear();
    await restoreBackup(backup);

    expect((await listed()).map((b: any) => [b.id, b.hasCover, b.cover])).toEqual([['a', true, undefined], ['old', true, undefined]]);
    expect(files.texts.get('a')).toEqual(text('a'));
    expect([files.covers.get('a'), files.covers.get('old')]).toEqual(['data:a', 'data:old']);
  });

  it('keeps books that are only here, and those of a backup without books', async () => {
    await save([book('a')]);
    files.texts.set('a', text('a'));
    const backup = await roundTrip();
    await save([book('b')]);
    await restoreBackup(backup);
    expect((await listed()).map((b: any) => b.id)).toEqual(['b', 'a']);

    await restoreBackup(parseBackup('{"format":"lyricsionary-backup","version":1,"data":{}}'));
    expect((await listed()).map((b: any) => b.id)).toEqual(['b', 'a']);
  });

  it('saves a book deleted since the export to Drive again, and keeps what is known about one still here', async () => {
    const onDrive = { driveAt: 5, driveCoverAt: 0, textBytes: 10 };
    await save([book('a', onDrive), book('b', onDrive)]);
    files.texts.set('a', text('a'));
    files.texts.set('b', text('b'));
    const backup = await roundTrip();
    await save([book('b', onDrive)]);
    files.texts.set('b', text('b', 'Salut'));
    await restoreBackup(backup);

    const byId = Object.fromEntries((await listed()).map((b: any) => [b.id, b]));
    expect(byId.a.driveAt).toBeUndefined();
    expect(byId.b.driveAt).toBe(5);
    expect(byId.b.textAt).toBeGreaterThan(5);
  });

  it('lists a book whose text was never on the exporting device only when Drive has it', async () => {
    await save([book('drive', { notHere: true, driveAt: 5 }), book('lost', { notHere: true })]);
    const backup = await roundTrip();
    await AsyncStorage.clear();
    await restoreBackup(backup);
    expect((await listed()).map((b: any) => [b.id, b.notHere])).toEqual([['drive', true]]);
  });

  it('can leave books out, for the phone clipboard', async () => {
    await save([book('a')]);
    expect((await createBackup('Lyricsionary', { books: false })).books).toBeUndefined();
  });
});
