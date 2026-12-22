import { readFileSync } from 'fs';
import { join } from 'path';

// LYR-255: taking a word off the saved list is called "Unsave", never "Delete"
const read = (file: string) => readFileSync(join(__dirname, '..', 'src', file), 'utf8');

describe('unsave word texts', () => {
  it.each([
    ['screens/WordLookupScreen.tsx', ['label="Unsave word"', '>Unsave word</Text>', 'title="Unsave Word"', 'confirmText="Unsave"']],
    ['screens/WordsScreen.tsx', ['                Unsaved\n']],
    ['components/BulkEditBar.tsx', ['"Unsave selected words"', 'title={`Unsave ${count}', 'confirmText="Unsave"']],
    ['components/MasteryLevelSelector.tsx', ['"Unsave word"', '>Unsave</Text>']],
    ['components/WordCard.tsx', ['`Unsave ${item.word}`']],
    ['components/HoldToDeleteButton.tsx', ["'Hold to\\nunsave'", '"Hold to unsave"']],
    ['components/RowUndoButton.tsx', ['`Undo unsave of ${word}']],
  ])('%s says Unsave', (file, texts) => {
    const source = read(file);
    for (const text of texts) expect(source).toContain(text);
    expect(source).not.toMatch(/Delete (word|Word|selected words|\$\{)|>Delete<|"Delete"/);
  });
});
