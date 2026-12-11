import { headerActionsFit } from '../src/utils/splitWidth';

describe('headerActionsFit', () => {
  it('shows the actions as icons when the header is wide enough', () => {
    expect(headerActionsFit(560, 4)).toBe(true);
  });
  it('collapses them into the menu when it is narrow', () => {
    expect(headerActionsFit(340, 4)).toBe(false);
  });
  it('needs less room for fewer actions', () => {
    expect(headerActionsFit(400, 2)).toBe(true);
    expect(headerActionsFit(400, 4)).toBe(false);
  });
  it('shows no icons before the header is measured', () => {
    expect(headerActionsFit(0, 3)).toBe(false);
  });
});

import { headerHasOverflow } from '../src/utils/splitWidth';

describe('headerHasOverflow', () => {
  it('hides the ⋮ menu when every action has an icon', () => {
    expect(headerHasOverflow(true, false)).toBe(false);
  });
  it('shows it when the actions collapsed or an ignored word has Keep IPA', () => {
    expect(headerHasOverflow(false, false)).toBe(true);
    expect(headerHasOverflow(true, true)).toBe(true);
  });
});
