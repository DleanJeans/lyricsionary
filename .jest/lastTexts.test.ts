import AsyncStorage from '@react-native-async-storage/async-storage';
import { LAST_TEXTS_KEY, seedLastTexts, useLastTexts, withOpened } from '../src/store/useLastTexts';
import { learnTarget, liveTexts, readerId } from '../src/utils/lastTexts';
import { snippetBookId } from '../src/utils/snippets/ids';

vi.mock('@react-native-async-storage/async-storage', async () => ({
  default: (await vi.importActual<any>('@react-native-async-storage/async-storage/jest/async-storage-mock')).default,
}));

// LYR-494: the texts opened last, which Learn and the app's start follow

const songs = [{ id: 's1', lastOpenedAt: 30 }, { id: 's2', lastOpenedAt: 10 }, { id: 'never' }];
const books = [{ id: 'b1', lastOpenedAt: 20 }, { id: 'b2', lastOpenedAt: 5 }];
const ids = (texts: { id: string }[]) => texts.map((t) => t.id);

describe('the last texts list', () => {
  it('is seeded from when songs and books were opened, newest first', () => {
    expect(ids(seedLastTexts(songs, books, null))).toEqual(['s1', 'b1', 's2', 'b2']);
    expect(ids(seedLastTexts(songs, books, 'songs'))).toEqual(['s1', 'b1', 's2', 'b2']);
  });

  it('puts the latest book first for an app left in Books mode', () => {
    expect(ids(seedLastTexts(songs, books, 'books'))).toEqual(['b1', 's1', 's2', 'b2']);
    expect(ids(seedLastTexts(songs, [], 'books'))).toEqual(['s1', 's2']);
  });

  it('keeps five, newest first, each once', () => {
    let texts = seedLastTexts(songs, books, null);
    texts = withOpened(texts, { kind: 'book', id: 'b2', at: 40 });
    expect(ids(texts)).toEqual(['b2', 's1', 'b1', 's2']);
    texts = withOpened(withOpened(texts, { kind: 'snippet', id: 'n1', at: 41 }), { kind: 'snippet', id: 'n2', at: 42 });
    expect(ids(texts)).toEqual(['n2', 'n1', 'b2', 's1', 'b1']);
    // A book and a song with the same id are two texts
    expect(ids(withOpened(texts, { kind: 'song', id: 'n2', at: 43 }))).toEqual(['n2', 'n2', 'n1', 'b2', 's1']);
  });

  it('skips deleted texts when read', () => {
    const texts = seedLastTexts(songs, books, null);
    const live = liveTexts(texts, {
      songs: [{ id: 's2', songName: 'Two', artistName: 'A' }] as any,
      books: [{ id: 'b1', title: 'Book', author: 'W' }] as any,
      snippets: [],
    });
    expect(live.map((t) => [t.id, t.title, t.author])).toEqual([['b1', 'Book', 'W'], ['s2', 'Two', 'A']]);
    expect(readerId({ kind: 'snippet', id: 'x' })).toBe('snippet-x');
    expect(readerId({ kind: 'book', id: 'x' })).toBe('x');
  });

  it('is migrated once from the old keys, then saved', async () => {
    await AsyncStorage.setItem('@lyricsionary_app_mode', 'books');
    await useLastTexts.getState().load(songs, books);
    expect(ids(useLastTexts.getState().texts)).toEqual(['b1', 's1', 's2', 'b2']);
    expect(JSON.parse((await AsyncStorage.getItem(LAST_TEXTS_KEY))!)).toHaveLength(4);
    useLastTexts.getState().record('song', 's2');
    expect(ids(useLastTexts.getState().texts)).toEqual(['s2', 'b1', 's1', 'b2']);
  });
});

describe('the Learn tab (LYR-494)', () => {
  it('goes back to whichever of Learn and the reader showed last', () => {
    expect(learnTarget('Read', { kind: 'song', id: 's' })).toEqual({ name: 'Read' });
    expect(learnTarget('Learn', { kind: 'book', id: 'b' })).toEqual({ name: 'Learn' });
  });

  it('else opens the text opened last', () => {
    expect(learnTarget(null, { kind: 'song', id: 's' })).toEqual({ name: 'Learn', params: { songId: 's' } });
    expect(learnTarget(null, { kind: 'book', id: 'b' })).toEqual({ name: 'Read', params: { bookId: 'b' } });
    expect(learnTarget(null, { kind: 'snippet', id: 'n' })).toEqual({ name: 'Read', params: { bookId: snippetBookId('n') } });
    expect(learnTarget(null, undefined)).toEqual({ name: 'Learn' });
  });
});
