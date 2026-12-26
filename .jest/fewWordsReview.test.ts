import type { WordEntry } from '../src/types';
import { buildReviewItems } from '../src/utils/reviewQuiz';

// LYR-420: with one or two saved words nothing could be asked, so Start review did nothing
const word = (text: string, definition: string): WordEntry => ({
  id: text,
  word: text,
  language: 'fr',
  pronunciation: '',
  contexts: [{ context: `Je vois ${text}`, definition, songId: 's1' }],
  lastLookedUp: 0,
  savedAt: 0,
  audio: [],
});

describe('review with too few words to pick from', () => {
  it.each([1, 2])('asks %i saved words by typing them', (n) => {
    const words = [word('porte', 'door'), word('chat', 'cat')].slice(0, n);
    const items = buildReviewItems(words, words);
    expect(items).toHaveLength(n);
    expect(items.every((i) => i.typeId === 'meaning-typed' && i.typed)).toBe(true);
  });

  it('still asks to pick once there are enough words', () => {
    const words = [word('porte', 'door'), word('chat', 'cat'), word('chien', 'dog'), word('pomme', 'apple')];
    expect(buildReviewItems(words, words).every((i) => i.typeId !== 'meaning-typed')).toBe(true);
  });
});
