import { stripAboveLookup } from '../src/utils/splitWidth';

describe('stripAboveLookup', () => {
  it('stacks the strip above Word Details when a tapped word opened it', () => {
    expect(stripAboveLookup(true, true, true)).toBe(true);
  });
  it('shows Look Up alone when it was opened by a button or there is no strip', () => {
    expect(stripAboveLookup(true, false, true)).toBe(false);
    expect(stripAboveLookup(true, true, false)).toBe(false);
    expect(stripAboveLookup(false, true, true)).toBe(false);
  });
});
