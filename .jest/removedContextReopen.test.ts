declare const require: (id: string) => any;
const { readFileSync } = require('fs');

// LYR-256: a context deleted and saved came back with "Undo remove" when the word was looked up again,
// as the full screen stays mounted and kept the form it had
describe('Word Details after deleting a context', () => {
  const screen: string = readFileSync('src/screens/WordLookupScreen.tsx', 'utf8');

  it('keeps the removed context card after saving, until Word Details is left', () => {
    const save = screen.slice(screen.indexOf('const handleSave = async'), screen.indexOf('const backToPage ='));
    expect(save).not.toContain('setUndoData');
    // Saving changes the words, which must not fill the form in again under the removed card
    expect(screen).toContain('if (!isNewLookup && (wordId || !existingWord || undoData)) return;');
  });

  it('fills the form in afresh after it is left with nothing unsaved', () => {
    expect(screen).toMatch(/addListener\('blur', \(\) => \{\s*if \(!nothingUnsavedRef\.current\) return;\s*filledLookupRef\.current = undefined;\s*setLeftCount/);
    expect(screen).toContain('nothingUnsavedRef.current = !hasChanges;');
    expect(screen).toMatch(/cardIpa, leftCount\]\);/);
  });
});
