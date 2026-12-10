import { headerButtonsBesideSwitch } from '../src/utils/splitWidth';

describe('headerButtonsBesideSwitch', () => {
  it('puts the buttons next to the switch on wide layouts', () => {
    expect(headerButtonsBesideSwitch(true, true, false)).toBe(true);
  });
  it('keeps them at the top right on narrow layouts', () => {
    expect(headerButtonsBesideSwitch(false, true, false)).toBe(false);
  });
  it('has no buttons beside the switch in a quiz or without a switch', () => {
    expect(headerButtonsBesideSwitch(true, true, true)).toBe(false);
    expect(headerButtonsBesideSwitch(true, false, false)).toBe(false);
  });
});
