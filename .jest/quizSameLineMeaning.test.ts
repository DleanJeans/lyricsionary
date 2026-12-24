import type { WordEntry } from '../src/types';
import { contextForTranslation } from '../src/utils/meaningInTranslation';
import { buildReviewItems, otherSongLines } from '../src/utils/reviewQuiz';

// LYR-128: so is saved as "just" from "Alles gut so wie es ist", "so" from Müde and "that" from amore
// abgrundtief; Pick the meaning on the Schlaf gut line asked "that" instead of "just"
const A = 'Alles gut so wie es ist';
const B = 'Oh, es ist so heiß, mach die Fenster auf';
const C = 'Und die ganze scheiß Filiale, Coco kaufst du einfach so';
const EN_A = 'Everything is fine just the way it is';
const EN_C = 'And the whole damn branch, you just buy Coco like that';
const song = (id: string, lyrics: string, english: string) => ({
  id,
  songName: id,
  originalLyrics: lyrics,
  originalLanguages: ['de'],
  translations: [{ language: 'English', lyrics: english }],
});
const songs = [song('schlaf', A, EN_A), song('mude', B, "Oh, it's so hot, open the windows"), song('amore', C, EN_C)];
const so = (first?: { context: string; songId: string }): WordEntry => ({
  id: 'so',
  word: 'so',
  language: 'de',
  pronunciation: '',
  lastLookedUp: 0,
  contexts: [
    ...(first ? [{ ...first, definition: 'just' }] : []),
    { context: B, definition: 'so', songId: 'mude' },
    { context: C, definition: 'that', songId: 'amore' },
  ],
});
const others = ['Haus', 'Hund', 'Katze', 'Baum', 'Tisch'].map((w, i): WordEntry => ({
  id: `o${i}`,
  word: w,
  language: 'de',
  pronunciation: '',
  lastLookedUp: 0,
  contexts: [{ context: '', definition: `meaning ${i}` }],
}));
const meaningQuiz = { id: 'meaning', way: 'meaning', kind: 'meaning' } as any;
const ask = (entry: WordEntry, r: number) => buildReviewItems([entry], [entry, ...others], () => r, new Map(), songs, meaningQuiz)[0];
const expected: Record<string, string> = { [A]: 'just', [B]: 'so', [C]: 'that' };

describe('Pick the meaning asks the meaning saved with the line shown (LYR-128)', () => {
  it.each([0, 0.3, 0.6, 0.99])('each saved line asks its own meaning (random %s)', (r) => {
    const item = ask(so({ context: A, songId: 'schlaf' }), r);
    expect(item.target?.answer).toBe(expected[item.line!]);
    expect(item.unsaved).toBeUndefined();
  });

  it('keeps the line\'s saved meaning when the translation shows it, even if another fits too', () => {
    const contexts = so({ context: A, songId: 'schlaf' }).contexts;
    // "just" is in the amore translation too, but "that" is saved for that line and is there
    expect(contextForTranslation(contexts, contexts[2], EN_C)?.definition).toBe('that');
  });

  it('a line saved with other punctuation or from another copy of the song is not asked as unsaved', () => {
    const entry = so({ context: 'Alles gut, so wie es ist', songId: 'old-copy' });
    expect(otherSongLines(entry, songs).map((l) => l.line)).toEqual([]);
    for (const r of [0, 0.3, 0.6, 0.99]) {
      const item = ask(entry, r);
      expect(item.unsaved).toBeUndefined();
      expect(item.target?.answer).toBe(expected[item.line === 'Alles gut, so wie es ist' ? A : item.line!]);
    }
  });

  it('an unsaved line is not asked with a small-word meaning its translation lacks', () => {
    // Before "just" was saved: neither "so" nor "that" is in "Everything is fine just the way it is"
    const entry = so();
    for (const r of [0, 0.3, 0.6, 0.99]) {
      const item = ask(entry, r);
      expect(item.line).not.toBe(A);
    }
  });
});
