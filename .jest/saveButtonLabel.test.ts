import { saveButtonLabel } from '../src/utils/saveSnapshot';

// LYR-321: Word Details' button names what pressing it does
describe('Word Details save button', () => {
  it('reads "Save word" for an unsaved word and "Save changes" for a saved one', () => {
    expect(saveButtonLabel(false)).toBe('Save word');
    expect(saveButtonLabel(true)).toBe('Save changes');
  });
});
