import { readFileSync } from 'node:fs';
import { backToReviewText, reviewPlaceOf } from '../src/navigation/backToReview';

vi.mock('../src/navigation/navigationRef', () => ({ navigationRef: { isReady: () => false } }));

const read = (f: string) => readFileSync(f, 'utf8');

describe("Learn > Song: Words' review card while the song shows (LYR-623)", () => {
  it('says the same as Words from the review status', () => {
    const status = { index: 20, total: 55, item: { entry: { word: 'adolescente', language: 'pt' } }, answered: true, correct: true };
    expect(backToReviewText(reviewPlaceOf(status), () => 'Portuguese')).toEqual({ title: 'Reviewing Portuguese', count: '21 of 55', word: 'adolescente', verdict: 'right', progress: 21 / 55 });
  });

  it('draws that card, with the level a review goes for, in place of the old banner', () => {
    const learn = read('src/screens/LearnScreen.tsx');
    expect(learn).toMatch(/<ReviewCard\s+place=\{reviewPlaceOf\(reviewStatus\)\}\s+goal=\{reviewStatus\.goal\}\s+onBack=\{showQuiz\}/);
    expect(learn).not.toContain("' · Go back'");
    expect(read('src/components/ReviewSession.tsx')).toContain('goal: until && toStep ? reviewLabel : undefined');
  });
});
