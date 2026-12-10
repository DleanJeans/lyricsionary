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

import { lookupEffectAction } from '../src/utils/splitWidth';

describe('lookupEffectAction', () => {
  it('opens Look Up for a tapped word when it opens directly (never closes it after)', () => {
    expect(lookupEffectAction(true, true)).toBe('open');
  });
  it('closes an open Look Up when a word is tapped and it does not open directly', () => {
    expect(lookupEffectAction(false, true)).toBe('close');
  });
  it('leaves it alone with no word', () => {
    expect(lookupEffectAction(false, false)).toBe('none');
  });
});
