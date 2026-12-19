import { backToReviewText, dismissBackToReview, markWordsFromReview, setReviewPlace, useBackToReview } from '../src/navigation/backToReview';
import { endReview, startReview } from '../src/navigation/reviewHost';

vi.mock('../src/navigation/navigationRef', () => ({ navigationRef: { isReady: () => false } }));

const names: Record<string, string> = { fr: 'French' };
const name = (c: string) => names[c] ?? null;

describe('Words back-to-review strip', () => {
  afterEach(() => {
    endReview();
    setReviewPlace(null);
    dismissBackToReview();
  });

  it('says which review on the first line, and where it is with the answered word on the second', () => {
    expect(backToReviewText({ index: 6, total: 20, word: 'de', language: 'fr', answered: true, correct: true }, name)).toEqual({ title: 'Reviewing French', count: '7 of 20', word: 'de', verdict: 'right', progress: 0.35 });
  });

  it('says Wrong when the quiz was answered wrong', () => {
    expect(backToReviewText({ index: 3, total: 10, word: 'veux', language: 'fr', answered: true, correct: false }, name).verdict).toBe('wrong');
  });

  it('shows no word before the quiz is answered, and never more than the total', () => {
    const t = backToReviewText({ index: 4, total: 3, word: 'veux', language: 'xx', answered: false }, name);
    expect(t.title).toBe('Reviewing');
    expect(t.count).toBe('5 of 5');
    expect(t.word).toBeUndefined();
    expect(t.verdict).toBeUndefined();
    expect(t.progress).toBe(0.8);
  });

  it('only shows when the Top #n pill is tapped during a review with a quiz on screen', () => {
    expect(markWordsFromReview()).toBe(false);
    startReview({ dueItems: [] });
    expect(markWordsFromReview()).toBe(false);
    setReviewPlace({ index: 0, total: 5, word: 'y', language: 'fr', answered: true });
    expect(markWordsFromReview()).toBe(true);
    expect(useBackToReview.getState().fromReview).toBe(true);
    dismissBackToReview();
    expect(useBackToReview.getState().fromReview).toBe(false);
  });
});
