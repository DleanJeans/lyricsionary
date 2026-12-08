import { buildLyricQuiz, followsElision } from '../src/utils/wordQuiz';

const word = (id: string, w: string): any => ({ id, word: w, language: 'French', contexts: [], definitions: [] });

describe('followsElision', () => {
  it('sees a word after an apostrophe', () => {
    expect(followsElision("Sans toi je m'égare", 'égare')).toBe(true);
    expect(followsElision('Sans toi je m’égare', 'égare')).toBe(true);
    expect(followsElision('Sans toi je égare', 'égare')).toBe(false);
    expect(followsElision("m'égares", 'égare')).toBe(false);
  });
});

describe('buildLyricQuiz after an elision', () => {
  const answer = word('a', 'égare');
  const words = [answer, word('1', 'foutre'), word('2', 'Faire'), word('3', 'écroule'), word('4', 'aime'), word('5', 'ouvre'), word('6', 'imagine'), word('7', 'hante')];
  it('picks only vowel-starting options when there are enough', () => {
    for (let i = 0; i < 20; i++) {
      const quiz = buildLyricQuiz({ entry: answer, answer: 'égare', afterElision: true }, words)!;
      expect(quiz.options.filter((o) => o !== 'égare').every((o) => /^[aeiouyéh]/i.test(o))).toBe(true);
    }
  });
  it('still builds a quiz when too few vowel words exist', () => {
    const few = [answer, word('1', 'foutre'), word('2', 'Faire'), word('3', 'écroule')];
    expect(buildLyricQuiz({ entry: answer, answer: 'égare', afterElision: true }, few)).not.toBeNull();
  });
});
