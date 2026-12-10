import { shouldLeaveAfterSave } from '../src/navigation/embeddedLookup';

describe('shouldLeaveAfterSave', () => {
  it('keeps Word Details open after Save in the wide Learn panel', () => {
    expect(shouldLeaveAfterSave(true)).toBe(false);
  });
  it('leaves the screen after Save otherwise', () => {
    expect(shouldLeaveAfterSave(false)).toBe(true);
  });
});
