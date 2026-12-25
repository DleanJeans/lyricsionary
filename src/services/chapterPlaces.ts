import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Where each chapter of a book was left (LYR-355), so switching back to it opens there. Kept on this device only:
 * the book's own position (the chapter being read) is what syncs.
 */

const KEY = '@lyricsionary_chapter_places';

/** A book's places by chapter; `textAt` tells them apart from those of the text before it was rebuilt */
interface BookPlaces {
  textAt: number;
  chapters: Record<number, number>;
}

let places: Record<string, BookPlaces> = {};
let loading: Promise<void> | null = null;
let saveTimer: ReturnType<typeof setTimeout> | null = null;

export function loadChapterPlaces(): Promise<void> {
  return (loading ??= AsyncStorage.getItem(KEY)
    .then((json) => {
      const stored = JSON.parse(json ?? '{}') as Record<string, BookPlaces>;
      // Places noted while this was read are newer than the stored ones
      for (const [bookId, book] of Object.entries(places)) {
        const old = stored[bookId];
        stored[bookId] = old?.textAt === book.textAt ? { textAt: book.textAt, chapters: { ...old.chapters, ...book.chapters } } : book;
      }
      places = stored;
    })
    .catch(() => {}));
}

/** The paragraph a chapter was left at, its start when it wasn't read */
export function chapterPlace(bookId: string, textAt: number | undefined, chapter: number): number {
  const book = places[bookId];
  return book && book.textAt === (textAt ?? 0) ? (book.chapters[chapter] ?? 0) : 0;
}

/** Remembers the paragraph, written to storage a moment after scrolling stops */
export function noteChapterPlace(bookId: string, textAt: number | undefined, chapter: number, paragraph: number): void {
  const at = textAt ?? 0;
  const old = places[bookId];
  const chapters = old?.textAt === at ? old.chapters : {};
  if (old?.textAt === at && chapters[chapter] === paragraph) return;
  places[bookId] = { textAt: at, chapters: { ...chapters, [chapter]: paragraph } };
  if (saveTimer) clearTimeout(saveTimer);
  // Read first, so the other books' stored places aren't written over
  saveTimer = setTimeout(() => void loadChapterPlaces().then(() => AsyncStorage.setItem(KEY, JSON.stringify(places))).catch(() => {}), 500);
}

/**
 * A book's text was rebuilt (a reimport): each chapter's place moves to the same paragraph in the new chapters,
 * instead of being forgotten (LYR-362). Where two old places end up in one chapter, the further one stays.
 */
export async function moveChapterPlaces(
  bookId: string,
  oldTextAt: number | undefined,
  textAt: number | undefined,
  remap: (place: { chapter: number; paragraph: number }) => { chapter: number; paragraph: number },
): Promise<void> {
  await loadChapterPlaces();
  const old = places[bookId];
  if (!old || old.textAt !== (oldTextAt ?? 0)) return;
  const chapters: Record<number, number> = {};
  for (const [chapter, paragraph] of Object.entries(old.chapters)) {
    // A chapter left at its start has nothing to keep
    if (!paragraph) continue;
    const to = remap({ chapter: Number(chapter), paragraph });
    chapters[to.chapter] = Math.max(to.paragraph, chapters[to.chapter] ?? 0);
  }
  places[bookId] = { textAt: textAt ?? 0, chapters };
  await AsyncStorage.setItem(KEY, JSON.stringify(places)).catch(() => {});
}
