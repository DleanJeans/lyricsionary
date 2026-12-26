import { readFileSync } from 'fs';
import { join } from 'path';
import { lookupStep } from '../src/utils/lookupQuiz';
import { popoverPlace } from '../src/utils/books/wordDetailsPlace';

const src = (path: string) => readFileSync(join(__dirname, '..', 'src', path), 'utf8');

describe('the meaning quiz before the Word Editor on wide screens (LYR-444)', () => {
  const base = { isWide: true, tapped: true, opened: false, asking: false, saving: false, givenAway: false };

  it('asks first, then opens the Word Editor for good', () => {
    expect(lookupStep({ ...base, asking: true })).toBe('quiz');
    // Skipped or answered: it stays open even if the word could be asked again
    expect(lookupStep({ ...base, asking: true, opened: true })).toBe('editor');
  });

  it('opens the Word Editor right away with nothing to ask, or on a phone', () => {
    expect(lookupStep(base)).toBe('editor');
    expect(lookupStep({ ...base, tapped: false })).toBe('editor');
    expect(lookupStep({ ...base, isWide: false, asking: true })).toBe('editor');
  });

  it("waits for a new word's meaning, unless it's in sight", () => {
    expect(lookupStep({ ...base, saving: true })).toBe('loading');
    expect(lookupStep({ ...base, saving: true, givenAway: true })).toBe('editor');
  });

  it("takes the Word Editor's place in songs and in every place of the book reader", () => {
    const read = src('screens/ReadScreen.tsx');
    // Only once, in wordEditor, so no place shows the Word Editor without the quiz first
    expect(read.match(/<WordLookupScreen/g)).toHaveLength(1);
    expect(read).toContain('<LookupQuizPanel');
    expect(src('screens/LearnScreen.tsx')).toContain('<LookupQuizPanel');
  });

  it('opens the Word Editor on Meanings once answered, by button or Enter (LYR-470)', () => {
    const quiz = src('components/MeaningGuess.tsx');
    expect(quiz).toMatch(/const openMeanings = \(\) => \{\s*useWordTab\.getState\(\)\.set\('meanings'\);\s*onOpenEditor\?\.\(\);/);
    expect(quiz).toContain('act(openMeanings)');
    expect(quiz).toContain('onPress={openMeanings}');
    // Skip keeps the tab used last
    expect(quiz).toContain('<SkipButton onPress={onOpenEditor} />');
  });

  it('has a button that just says Skip', () => {
    expect(src('components/MeaningGuess.tsx')).toContain('>Skip</Text>');
  });

  it("makes the popover only as tall as the quiz, and grows back to the Word Editor's height", () => {
    const word = { x: 300, y: 40, width: 60, height: 20 };
    const area = { width: 1000, height: 800 };
    expect(popoverPlace(word, area, { height: 370 })?.height).toBe(370);
    expect(popoverPlace(word, area, {})?.height).toBe(600);
  });
});
