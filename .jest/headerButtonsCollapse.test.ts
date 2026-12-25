import { headerButtonsCollapse } from '../src/utils/splitWidth';

// LYR-383: three 44pt buttons with 8pt gaps need 148, plus 12 beside the switch
describe('headerButtonsCollapse', () => {
  it('keeps the buttons in a row while they fit beside the switch', () => {
    expect(headerButtonsCollapse(382, 222, 3)).toBe(false);
  });
  it('makes them one menu as soon as they would stack', () => {
    expect(headerButtonsCollapse(381, 222, 3)).toBe(true);
  });
  it('waits for both widths', () => {
    expect(headerButtonsCollapse(0, 222, 3)).toBe(false);
    expect(headerButtonsCollapse(300, 0, 3)).toBe(false);
  });
});
