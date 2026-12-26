import { followLineMeanings, isHiddenBare, isHiddenBlank } from '../src/utils/hiddenBlankSense';
import { wordMeanings } from '../src/utils/wordMeanings';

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

// A base form keeps a copy of the auto-filled meaning after the form's line is changed
describe("a base form's old meaning", () => {
  const before = { context: 'nous érigeons une de nos parties', definition: 'to erect', bookId: 'b' };
  const line = { ...before, definition: 'recruited' };
  const base = { context: '', definition: 'to erect', ownerId: 'base' };

  it("isn't counted in Meanings while its card is hidden", () => {
    const shown = [line, base].filter((b) => !isHiddenBare(b, [line, base]));
    expect(wordMeanings(shown).saved.map((m) => m.text)).toEqual(['recruited']);
  });

  it("follows the form's line when its meaning is changed", () => {
    expect(followLineMeanings([before], [line, base])[1].definition).toBe('recruited');
  });

  it('stays while a line still uses it, or when no line had it', () => {
    const other = { ...before, context: 'ils érigeons', occurrence: 2 };
    expect(followLineMeanings([before, other], [line, other, base])[2]).toBe(base);
    expect(followLineMeanings([line], [line, base])[1]).toBe(base);
  });
});
