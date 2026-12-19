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

  it('says which review, where it is, and the answered word', () => {
    expect(backToReviewText({ index: 3, total: 10, word: 'veux', language: 'fr', answered: true }, name)).toEqual({ title: 'Reviewing French · 4 of 10', word: 'veux', progress: 0.4 });
  });

  it('shows no word before the quiz is answered, and never more than the total', () => {
    const t = backToReviewText({ index: 4, total: 3, word: 'veux', language: 'xx', answered: false }, name);
    expect(t.title).toBe('Reviewing · 5 of 5');
    expect(t.word).toBeUndefined();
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
