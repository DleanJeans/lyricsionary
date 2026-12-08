import { quizKeyAction } from '../src/utils/quizKeys';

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
