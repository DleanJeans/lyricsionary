import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';

const src = (path: string) => readFileSync(`src/${path}`, 'utf8');

describe('Ignore under the skills is centered (LYR-542)', () => {
  it('in Look Up', () => {
    expect(src('components/MeaningGuess.tsx')).toMatch(/\bignore: \{[^}]*justifyContent: 'center'/);
  });

  it('in the bulk picker', () => {
    expect(src('components/PickWordsBar.tsx')).toMatch(/\bmenuItem: \{[^}]*justifyContent: 'center'/);
  });

  it('names the bulk picker "Pick multiple words"', () => {
    expect(src('components/PickWordsBar.tsx')).toContain("'Pick multiple words'");
    expect(src('screens/LearnScreen.tsx')).toContain("label: 'Pick multiple words'");
  });
});
