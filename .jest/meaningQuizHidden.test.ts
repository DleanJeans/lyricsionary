import { meaningQuizHidden } from '../src/utils/meaningDisplay';

describe('meaningQuizHidden', () => {
  it('hides the word meaning quiz while meanings show above the words', () => {
    expect(meaningQuizHidden(true, false, false)).toBe(true);
  });
  it('asks it when nothing gives the answer away', () => {
    expect(meaningQuizHidden(false, false, false)).toBe(false);
  });
  it('still hides it after the translation was seen or Look Up opened', () => {
    expect(meaningQuizHidden(false, true, false)).toBe(true);
    expect(meaningQuizHidden(false, false, true)).toBe(true);
  });
});
