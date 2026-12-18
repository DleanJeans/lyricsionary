import { readFileSync } from 'fs';
import { join } from 'path';
import { wordSheetActions } from '../src/utils/wordSheetActions';

describe('Words › Top held-row sheet (LYR-149)', () => {
  it('offers Mark 100% and Ignore for a word not at 100%', () => {
    expect(wordSheetActions({ known: false, ignored: false })).toEqual(['mark100', 'ignore']);
  });
  it('offers only Ignore for a word already at 100%', () => {
    expect(wordSheetActions({ known: true, ignored: false })).toEqual(['ignore']);
  });
  it('offers Unignore for an ignored word', () => {
    expect(wordSheetActions({ known: false, ignored: true })).toEqual(['mark100', 'unignore']);
  });
  it('rows have no tick button or long-press hint; a long press opens the sheet', () => {
    const src = readFileSync(join(__dirname, '../src/screens/WordsScreen.tsx'), 'utf8');
    expect(src).not.toContain('Long press a word to ignore it');
    expect(src).not.toMatch(/label=\{`Mark \$\{item\.word\} Known`\}/);
    // Seen/Unsaved rows hold through FrequencyRow's actions (LYR-146), Common rows set it directly
    expect(src.match(/onHold=\{\(\) => (setHeld|actions\.hold)\(/g)?.length).toBe(2);
    expect(src).toContain('<WordActionSheet');
  });
});
