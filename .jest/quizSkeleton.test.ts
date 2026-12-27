import { readFileSync } from 'fs';
import { join } from 'path';

const src = (path: string) => readFileSync(join(__dirname, '..', 'src', 'components', path), 'utf8');

describe('the skeleton while a tapped word is looked up (LYR-458)', () => {
  it('stands in for both spinners of the quiz panel', () => {
    const panel = src('LookupQuizPanel.tsx');
    expect(panel).not.toContain('ActivityIndicator');
    expect(panel).toContain('<MeaningGuessSkeleton word={shownWord} onSkip={onSkip} />');
    expect(panel).toMatch(/\n\s+skeleton\n/);
    expect(src('WordDetailsLine.tsx')).toContain('<Bone raised style={styles.ipaBone} />');
  });

  it('asks the question at once and keeps Skip under the shapes', () => {
    const quiz = src('MeaningGuess.tsx');
    const skeleton = quiz.slice(quiz.indexOf('function MeaningGuessSkeleton'), quiz.indexOf('export function SkipButton'));
    expect(skeleton).toContain('mean here?');
    expect(skeleton).toContain('<SkipButton onPress={onSkip} short />');
  });

  it('focuses the answer box once the quiz is in, only on wide screens and never over other typing', () => {
    expect(src('MeaningGuess.tsx')).toContain('if (wide && !result && !typingSomewhere()) inputRef.current?.focus();');
  });

  it('stays still with reduced motion', () => {
    expect(src('Bone.tsx')).toContain('useReducedMotion');
  });
});
