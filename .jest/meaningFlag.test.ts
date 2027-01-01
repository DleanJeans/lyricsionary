// @ts-nocheck
import { readFileSync } from 'fs';
import { afterEach, describe, expect, it } from 'vitest';
import { setCurrentLearnFrom, NO_LEARN_FROM } from '../src/utils/learnFrom';
import { meaningLanguage } from '../src/utils/meaningsWiktionary';

// LYR-657: a meaning asked on its own ("a") has its language's flag before it
describe('the flag before a meaning', () => {
  afterEach(() => setCurrentLearnFrom(NO_LEARN_FROM));

  it('is English unless the meanings are read in Vietnamese', () => {
    expect(meaningLanguage('Portuguese')).toBe('English');
    // Another native language still reads English Wiktionary, so its meanings are English
    setCurrentLearnFrom({ default: 'French', except: [] });
    expect(meaningLanguage('Portuguese')).toBe('English');
    setCurrentLearnFrom({ default: 'Vietnamese', except: [] });
    expect(meaningLanguage('Portuguese')).toBe('Vietnamese');
  });

  it("shows before the Quick quiz's Pick the word meaning, with the half US half British picture", () => {
    expect(readFileSync('src/components/QuickQuiz.tsx', 'utf8')).toContain('<MeaningFlag language={entry.language} />');
    expect(readFileSync('src/components/MeaningFlag.tsx', 'utf8')).toContain("require('../../assets/flags/english.png')");
    // PNG, drawn by scripts/english-flag.py
    expect(readFileSync('assets/flags/english.png').subarray(1, 4).toString()).toBe('PNG');
  });
});
