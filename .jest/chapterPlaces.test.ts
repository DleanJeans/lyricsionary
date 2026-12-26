import { readFileSync } from 'node:fs';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { chapterPlace, loadChapterPlaces, noteChapterPlace } from '../src/services/chapterPlaces';

vi.mock('@react-native-async-storage/async-storage', async () => ({
  default: (await vi.importActual<any>('@react-native-async-storage/async-storage/jest/async-storage-mock')).default,
}));

const KEY = '@lyricsionary_chapter_places';

describe('each chapter keeps its reading place (LYR-355)', () => {
  beforeAll(async () => {
    vi.useFakeTimers();
    await AsyncStorage.setItem(KEY, JSON.stringify({ old: { textAt: 0, chapters: { 1: 8 } }, b1: { textAt: 0, chapters: { 5: 2 } } }));
    noteChapterPlace('b1', undefined, 0, 12);
    await loadChapterPlaces();
  });
  afterAll(() => vi.useRealTimers());

  it('gives back the place of each chapter, and the start of one not read', () => {
    noteChapterPlace('b1', undefined, 1, 30);
    expect(chapterPlace('b1', undefined, 0)).toBe(12);
    expect(chapterPlace('b1', undefined, 1)).toBe(30);
    expect(chapterPlace('b1', undefined, 2)).toBe(0);
  });

  it('keeps the stored places when one is noted before they are read', () => {
    expect(chapterPlace('b1', undefined, 5)).toBe(2);
    expect(chapterPlace('old', undefined, 1)).toBe(8);
  });

  it('is written to the device', async () => {
    await vi.advanceTimersByTimeAsync(600);
    const stored = JSON.parse((await AsyncStorage.getItem(KEY))!);
    expect(stored.b1.chapters).toEqual({ 0: 12, 1: 30, 5: 2 });
    expect(stored.old.chapters).toEqual({ 1: 8 });
  });

  it("forgets the places once the book's text is rebuilt", () => {
    expect(chapterPlace('b1', 100, 0)).toBe(0);
    noteChapterPlace('b1', 100, 2, 4);
    expect(chapterPlace('b1', 100, 2)).toBe(4);
    expect(chapterPlace('b1', 100, 1)).toBe(0);
  });

  it('the reader notes them, restores them on a switch, and reads on from the start', () => {
    const screen = readFileSync('src/screens/ReadScreen.tsx', 'utf8');
    expect(screen).toContain('noteChapterPlace(currentBook.current.id, currentBook.current.textAt, chapter, visible.from)');
    expect(screen).toContain('chapterPlace(book.id, book.textAt, next)');
    expect(screen).toContain('pickChapter(chapter + 1, 0)');
  });
});
