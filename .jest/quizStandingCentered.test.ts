import { readFileSync } from 'fs';

// LYR-200: the Top #n pill is centred in Listening and Speaking review quizzes
describe('QuizStandingPill centring', () => {
  const review = readFileSync('src/components/ReviewSession.tsx', 'utf8');
  const standing = readFileSync('src/components/WordStanding.tsx', 'utf8');
  it('is centred for listen and speak quizzes only', () => {
    expect(review).toContain('<QuizStandingPill entry={entry} isWide={isWide} centered={listen || speak} />');
  });
  it('centres its row when asked', () => {
    expect(standing).toContain("quizRowCentered: { alignSelf: 'center' }");
    expect(standing).toContain('centered && styles.quizRowCentered');
  });
});
