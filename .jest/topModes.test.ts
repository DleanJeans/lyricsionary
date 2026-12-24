import type { WordEntry } from '../src/types';
import { commonLanguage, commonRank, isTopMode, missedRank, missedWords } from '../src/utils/topModes';

const word = (id: string, text: string, language: string, wrong = 0, correct = 0, lastWrongAt?: number): WordEntry => ({
  id, word: text, language, pronunciation: '', contexts: [], lastLookedUp: 0,
  quiz: wrong || correct ? { streak: 0, correct, wrong, lastWrongAt } as any : undefined,
});

describe('Words › Top modes and the Top #n pill', () => {
  const words = [
    word('1', 'ailleurs', 'French', 6, 1, 50),
    word('2', 'fièvre', 'French', 2, 8, 90),
    word('3', 'lorsque', 'French', 3, 3, 10),
    word('4', 'jamais', 'French'),
    word('5', 'Wörter', 'German', 9, 0, 20),
  ];

  it('lists missed words most missed first, one language or all', () => {
    expect(missedWords(words, 'French').map((w) => w.word)).toEqual(['ailleurs', 'lorsque', 'fièvre']);
    expect(missedWords(words).map((w) => w.word)).toEqual(['Wörter', 'ailleurs', 'lorsque', 'fièvre']);
    expect(missedWords(words, 'fr').length).toBe(3);
  });

  it('ranks a word among its language\'s missed words, none if never missed', () => {
    expect(missedRank(words[2], words)).toBe(2);
    expect(missedRank(words[3], words)).toBeNull();
    expect(missedRank(words[4], words)).toBe(1);
  });

  it('gives Common the place on the frequency list, from 1', () => {
    expect(commonRank({ word: 'de', language: 'French' })).toBe(1);
    expect(commonRank({ word: 'zzzzz', language: 'French' })).toBeNull();
    expect(commonRank({ word: 'です', language: 'Japanese' })).toBeNull();
  });

  it('picks the language Common lists, none under All languages', () => {
    expect(commonLanguage(['German'])).toBe('German');
    expect(commonLanguage(['Japanese', 'French'])).toBe('French');
    expect(commonLanguage(['Japanese'])).toBeNull();
    expect(commonLanguage([])).toBeNull();
  });

  it('ranks a word missed 4 times above one missed once', () => {
    const quiz = (correct: number, wrong: number) => ({ streak: 0, correct, wrong });
    const list = [
      { word: 'bas', language: 'French', quiz: quiz(0, 1) },
      { word: 'compètes', language: 'French', quiz: quiz(3, 4) },
    ];
    expect(missedWords(list).map((w) => w.word)).toEqual(['compètes', 'bas']);
  });

  it('checks a kept mode', () => {
    expect(isTopMode('common')).toBe(true);
    expect(isTopMode('rare')).toBe(false);
  });
});
