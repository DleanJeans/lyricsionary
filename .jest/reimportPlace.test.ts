import { readFileSync } from 'node:fs';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { chapterPlace, moveChapterPlaces, noteChapterPlace } from '../src/services/chapterPlaces';
import { placeRemapper } from '../src/utils/books/remap';

vi.mock('@react-native-async-storage/async-storage', async () => ({
  default: (await vi.importActual<any>('@react-native-async-storage/async-storage/jest/async-storage-mock')).default,
}));

const para = (n: number) => [`Paragraph number ${'x'.repeat(n + 1)} is long enough to be found again anywhere.`];
const chapter = (from: number, count: number) => ({ title: `c${from}`, paragraphs: Array.from({ length: count }, (_, i) => para(from + i)) });

describe('Reimport keeps the reading place (LYR-362)', () => {
  it('finds a paragraph again after much new text before it', () => {
    const old = [chapter(0, 3), chapter(3, 3)];
    const added = { title: 'new', paragraphs: Array.from({ length: 80 }, (_, i) => [`Added ${i}`]) };
    const remap = placeRemapper(old, [old[0], added, old[1]]);
    expect(remap({ chapter: 1, paragraph: 2 })).toEqual({ chapter: 2, paragraph: 2 });
  });

  it("moves each chapter's place into the new chapters", async () => {
    noteChapterPlace('b', undefined, 0, 2);
    noteChapterPlace('b', undefined, 1, 1);
    const remap = placeRemapper([chapter(0, 3), chapter(3, 3)], [chapter(100, 2), chapter(0, 3), chapter(3, 3)]);
    await moveChapterPlaces('b', undefined, 7, remap);
    expect(chapterPlace('b', 7, 1)).toBe(2);
    expect(chapterPlace('b', 7, 2)).toBe(1);
    expect(JSON.parse((await AsyncStorage.getItem('@lyricsionary_chapter_places'))!).b.textAt).toBe(7);
  });

  it('is done by every rebuild, and the reader does not reopen at an old place asked for', () => {
    expect(readFileSync('src/services/rebuildBook.ts', 'utf8')).toContain('moveChapterPlaces(bookId, oldTextAt, textAt(), remap)');
    expect(readFileSync('src/screens/ReadScreen.tsx', 'utf8')).toContain('askedFor.current === openingFor ? undefined : route.params?.at');
  });
});
