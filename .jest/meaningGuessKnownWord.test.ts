import { readFileSync } from 'fs';

const src = (path: string) => readFileSync(`src/${path}`, 'utf8');

describe('A known word under the meaning guess (LYR-508)', () => {
  const quiz = src('components/MeaningGuess.tsx');

  it('shows its skills with the all skills buttons already open, and Ignore', () => {
    expect(quiz).toMatch(/<WordSkillBars\s+entry=\{entry\}\s+bare\s+showAll/);
    expect(quiz).toContain('accessibilityLabel="Ignore this word"');
    expect(src('components/WordSkills.tsx')).toContain("(showAll || editing === 'all') && onSetAll");
  });

  it('is there only while the quiz is unanswered', () => {
    const answered = quiz.slice(quiz.indexOf('if (result) {'), quiz.indexOf('const canPick'));
    expect(answered).not.toContain('<KnownWord');
    expect(quiz.slice(quiz.indexOf('const canPick'))).toContain('<KnownWord');
  });

  it('is not quizzed again by the Learn card once its skills are set', () => {
    expect(src('screens/LearnScreen.tsx')).toContain('onSetSkills={() => setAnsweredMeanings(');
  });
});
