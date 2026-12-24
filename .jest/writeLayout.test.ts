import { isCheckShortcut, writeLayout, WRITE_PANEL_WIDTH, WRITE_SIDE_BY_SIDE_WIDTH } from '../src/utils/writeLayout';

describe('writeLayout (LYR-144)', () => {
  it('keeps the phone layout on a phone held upright and before it is measured', () => {
    expect(writeLayout(0)).toEqual({ sideBySide: false, panel: false });
    expect(writeLayout(390)).toEqual({ sideBySide: false, panel: false });
  });

  it('puts the two boxes side by side on a phone in landscape, with Saved still a tab', () => {
    expect(writeLayout(844)).toEqual({ sideBySide: true, panel: false });
    // Beside the 220px sidebar too
    expect(writeLayout(844 - 220)).toEqual({ sideBySide: true, panel: false });
    expect(writeLayout(WRITE_SIDE_BY_SIDE_WIDTH)).toEqual({ sideBySide: true, panel: false });
  });

  it('opens Saved in a right panel on a wide web window', () => {
    expect(writeLayout(WRITE_PANEL_WIDTH)).toEqual({ sideBySide: true, panel: true });
    expect(writeLayout(1440)).toEqual({ sideBySide: true, panel: true });
  });
});

describe('isCheckShortcut', () => {
  it('takes Ctrl+Enter and Cmd+Enter, not a plain Enter (that makes a new line)', () => {
    expect(isCheckShortcut({ key: 'Enter', ctrlKey: true })).toBe(true);
    expect(isCheckShortcut({ key: 'Enter', metaKey: true })).toBe(true);
    expect(isCheckShortcut({ key: 'Enter' })).toBe(false);
    expect(isCheckShortcut({ key: 'a', ctrlKey: true })).toBe(false);
    expect(isCheckShortcut(undefined)).toBe(false);
  });
});
