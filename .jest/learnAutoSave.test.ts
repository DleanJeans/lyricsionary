import { tapRun } from '../src/utils/autoSavedWord';

describe('Learn auto save', () => {
  it('saves a tapped unsaved word only while on', () => {
    expect(tapRun(true, false, false, undefined)).toBe('save');
    expect(tapRun(false, false, false, undefined)).toBe('none');
    expect(tapRun(true, true, false, { contexts: [] })).toBe('none');
  });

  it('gives a word saved from its card its line while off', () => {
    expect(tapRun(false, true, true, { contexts: [] })).toBe('fromCard');
  });

  it('leaves a word that was saved before the tap, or has a line, as it is', () => {
    expect(tapRun(false, true, false, { contexts: [] })).toBe('none');
    expect(tapRun(false, true, true, { contexts: [{}] })).toBe('none');
  });
});
