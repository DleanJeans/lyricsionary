import { isHiddenBare, isHiddenBlank } from '../src/utils/hiddenBlankSense';

// LYR-145: the empty "Not from a song · new" context of a word opened from Words isn't shown
describe('isHiddenBlank', () => {
  it('hides the empty placeholder only', () => {
    expect(isHiddenBlank({ blank: true, context: '', definition: '' })).toBe(true);
    expect(isHiddenBlank({ blank: true, context: '', definition: 'child' })).toBe(false);
    expect(isHiddenBlank({ blank: true, context: 'Ich bin hier', definition: '' })).toBe(false);
    expect(isHiddenBlank({ context: '', definition: '' })).toBe(false);
  });
});

// LYR-299: a word tapped in a book showed a second context with only the meaning (its base form's)
describe('isHiddenBare', () => {
  const line = { context: 'ils nous rejetteraient.', definition: 'throw back', bookId: 'b' };
  const bare = { context: '', definition: 'Throw back' };

  it("hides the base form's meaning on the form's page", () => {
    const base = { ...bare, definition: 'reject', ownerId: 'base' };
    expect(isHiddenBare(base, [line, base])).toBe(true);
  });

  it('hides a meaning a line has already, not one of its own', () => {
    expect(isHiddenBare(bare, [bare, line])).toBe(true);
    const other = { ...bare, definition: 'refute' };
    expect(isHiddenBare(other, [other, line])).toBe(false);
  });

  it('keeps it with no line to show instead, while being added, or with more than the meaning', () => {
    expect(isHiddenBare({ ...bare, ownerId: 'base' }, [bare])).toBe(false);
    expect(isHiddenBare({ ...bare, isNew: true }, [line])).toBe(false);
    expect(isHiddenBare({ ...bare, songId: 's' }, [line])).toBe(false);
    expect(isHiddenBare(line, [line])).toBe(false);
  });
});
