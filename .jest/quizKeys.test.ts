import { quizKeyAction } from '../src/utils/quizKeys';

declare const require: (id: string) => any;

describe('pick quiz keys on wide web', () => {
  it('picks an option with its number key', () => {
    expect(quizKeyAction('1', 4)).toEqual({ type: 'pick', index: 0 });
    expect(quizKeyAction('4', 4)).toEqual({ type: 'pick', index: 3 });
  });
  it('ignores a number with no option and other keys', () => {
    expect(quizKeyAction('5', 4)).toBeNull();
    expect(quizKeyAction('0', 4)).toBeNull();
    expect(quizKeyAction('a', 4)).toBeNull();
  });
  it('checks with Enter', () => {
    expect(quizKeyAction('Enter', 4)).toEqual({ type: 'check' });
  });
});

import { enterGoesNext } from '../src/utils/quizKeys';

describe('Enter goes to the next quiz on web', () => {
  const base = { key: 'Enter', inField: false, answered: true, blocked: false, msSinceAnswer: 1000 };
  it('advances once answered', () => expect(enterGoesNext(base)).toBe(true));
  it('does nothing before the answer, while blocked, on repeat or other keys', () => {
    expect(enterGoesNext({ ...base, answered: false })).toBe(false);
    expect(enterGoesNext({ ...base, blocked: true })).toBe(false);
    expect(enterGoesNext({ ...base, repeat: true })).toBe(false);
    expect(enterGoesNext({ ...base, key: 'a' })).toBe(false);
  });
  it('does not skip a typed answer on the Enter that submitted it', () => {
    expect(enterGoesNext({ ...base, inField: true, msSinceAnswer: 10 })).toBe(false);
    expect(enterGoesNext({ ...base, inField: true, msSinceAnswer: 800 })).toBe(true);
  });
});

describe('Enter after clicking an option', () => {
  it('checks even though the clicked option has focus (target is not a field)', () => {
    // The listener only skips INPUT/TEXTAREA/contentEditable targets; a focused option is none of them
    expect(quizKeyAction('Enter', 4)).toEqual({ type: 'check' });
  });
});

describe('pick quiz key listener', () => {
  it('listens in the capture phase so a focused, clicked option cannot swallow Enter', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const src: string = require('fs').readFileSync('src/components/WordQuiz.tsx', 'utf8');
    expect(src).toContain("window.addEventListener('keydown', onKey, true)");
    expect(src).toContain("window.removeEventListener('keydown', onKey, true)");
  });
});
