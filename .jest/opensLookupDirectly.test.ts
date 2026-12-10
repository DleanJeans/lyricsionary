import { opensLookupDirectly } from '../src/utils/splitWidth';

describe('opensLookupDirectly', () => {
  it('skips the word card on wide layouts', () => {
    expect(opensLookupDirectly(true, false, false)).toBe(true);
  });
  it('keeps the word card on phones', () => {
    expect(opensLookupDirectly(false, false, false)).toBe(false);
  });
  it('leaves quizzes and the gap or dictation panels alone', () => {
    expect(opensLookupDirectly(true, true, false)).toBe(false);
    expect(opensLookupDirectly(true, false, true)).toBe(false);
  });
});
