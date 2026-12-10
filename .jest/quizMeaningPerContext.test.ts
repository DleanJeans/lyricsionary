import type { WordEntry } from '../src/types';
import { buildReviewItems } from '../src/utils/reviewQuiz';

const L1 = 'Jeder will wer sein';
const L2 = "Wer kennt's?";
const song = (id: string, lyrics: string, english: string) => ({
  id,
  songName: id,
  originalLyrics: lyrics,
  originalLanguages: ['de'],
  translations: [{ language: 'English', lyrics: english }],
});
const wer: WordEntry = {
  id: 'wer',
  word: 'wer',
  language: 'de',
  pronunciation: '',
  lastLookedUp: 0,
  contexts: [
    { context: L1, definition: 'someone', songId: 'egoist' },
    { context: L2, definition: 'who', songId: 'carpe' },
  ],
};
const others = ['Haus', 'Hund', 'Katze', 'Baum', 'Tisch'].map((w, i): WordEntry => ({
  id: `o${i}`, word: w, language: 'de', pronunciation: '', lastLookedUp: 0, contexts: [{ context: '', definition: `meaning ${i}` }],
}));
const songs = [song('egoist', L1, 'Everyone wants to be someone'), song('carpe', L2, 'Who knows?')];

describe('a quiz asks the meaning saved with the line it shows', () => {
  it.each([0, 0.3, 0.6, 0.99])('wer (random %s)', (r) => {
    for (const kind of ['meaning', 'lyric'] as const) {
      const [item] = buildReviewItems([wer], [wer, ...others], () => r, new Map(), songs, { id: kind, way: kind, kind } as any);
      if (!item) continue;
      const expected = item.line === L2 ? 'who' : 'someone';
      expect(item.target?.answer).toBe(expected);
    }
  });
});

import { lineContext } from '../src/utils/lineQuiz';

describe('lineContext picks the meaning saved with the line shown', () => {
  it('matches the saved line exactly', () => {
    expect(lineContext(wer, 'carpe', L2)?.definition).toBe('who');
    expect(lineContext(wer, 'egoist', L1)?.definition).toBe('someone');
  });
  it('matches a line that differs in case or punctuation', () => {
    expect(lineContext(wer, 'carpe', 'wer kennt’s')?.definition).toBe('who');
  });
  it('matches the same line sung in another song', () => {
    expect(lineContext(wer, 'other-song', L2)?.definition).toBe('who');
  });
  it('matches by the saved song when the line text is not found', () => {
    expect(lineContext(wer, 'carpe', 'Etwas ganz anderes')?.definition).toBe('who');
  });
});
