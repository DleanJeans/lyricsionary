import { isHiddenBlank } from '../src/utils/hiddenBlankSense';

// LYR-145: the empty "Not from a song · new" context of a word opened from Words isn't shown
describe('isHiddenBlank', () => {
  it('hides the empty placeholder only', () => {
    expect(isHiddenBlank({ blank: true, context: '', definition: '' })).toBe(true);
    expect(isHiddenBlank({ blank: true, context: '', definition: 'child' })).toBe(false);
    expect(isHiddenBlank({ blank: true, context: 'Ich bin hier', definition: '' })).toBe(false);
    expect(isHiddenBlank({ context: '', definition: '' })).toBe(false);
  });
});
