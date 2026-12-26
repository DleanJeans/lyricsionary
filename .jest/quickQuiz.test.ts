import type { WordEntry } from '../src/types';
import { gapLine, QUICK_QUIZ_TYPES, quickQuizItem, quickQuizWords } from '../src/utils/quickQuiz';
import { holdReviewingWords, reviewingWords } from '../src/utils/reviewingWords';

// LYR-480: the sidebar's Quick quiz asks due words, picked from options only
const word = (text: string, definition: string, language = 'fr'): WordEntry => ({
  id: text,
  word: text,
  language,
  pronunciation: '',
  contexts: [{ context: `Je vois ${text}`, definition, songId: 's1' }],
  lastLookedUp: 0,
  savedAt: 0,
  audio: [],
});

const french = [word('porte', 'door'), word('chat', 'cat'), word('chien', 'dog'), word('pomme', 'apple')];
const all = [...french, word('Haus', 'house', 'de')];
const none = () => false;

describe('quick quiz', () => {
  it('groups the due words by language, without skipped words or excluded languages', () => {
    const byLanguage = quickQuizWords(all, Date.now(), (l) => l === 'de', new Set(['chat']));
    expect([...byLanguage.keys()]).toEqual(['fr']);
    expect(byLanguage.get('fr')!.map((w) => w.id)).toEqual(['porte', 'chien', 'pomme']);
  });

  it('asks only pick-from-options types', () => {
    for (let i = 0; i < 10; i++) {
      const item = quickQuizItem(french, all, [])!;
      expect(QUICK_QUIZ_TYPES).toContain(item.typeId);
      expect(item.typed).toBeFalsy();
      expect(item.quiz.options.length).toBeGreaterThan(1);
    }
  });

  it('asks nothing when there are too few words to pick from, rather than typing one', () => {
    const one = [word('porte', 'door')];
    expect(quickQuizItem(one, one, [])).toBeNull();
  });

  it('blanks every whole-word copy of the word', () => {
    expect(gapLine('Zimmer, mein Zimmer (Zimmerei)', { start: 0, end: 6 })).toBe('_____, mein _____ (Zimmerei)');
  });

  it('holds the words a review is asking until it lets go, unless a later question took over', () => {
    const first = holdReviewingWords(['a']);
    const second = holdReviewingWords(['b']);
    first();
    expect(reviewingWords()).toEqual(['b']);
    second();
    expect(reviewingWords()).toEqual([]);
  });
});
