import { readFileSync } from 'node:fs';
import { holdReviewForLook, releaseReviewFromLook, resumeReview, setReviewResume } from '../src/navigation/reviewResume';

describe('a book sentence opened from Look Up during a review (LYR-407)', () => {
  beforeEach(() => setReviewResume(null));

  it('keeps the review aside when Look Up is left for the reader, for Back to quiz to bring back', () => {
    const show = vi.fn();
    setReviewResume(show);
    holdReviewForLook();
    // Look Up losing focus
    expect(resumeReview('lookup')).toBe(false);
    expect(show).not.toHaveBeenCalled();
    // The pill
    expect(resumeReview()).toBe(true);
    expect(show).toHaveBeenCalledTimes(1);
  });

  it('comes back as before once Back has returned to Look Up and that is closed', () => {
    const show = vi.fn();
    setReviewResume(show);
    holdReviewForLook();
    releaseReviewFromLook();
    expect(resumeReview('lookup')).toBe(true);
    expect(show).toHaveBeenCalledTimes(1);
  });

  it("leaves a review waiting behind a line's song as it is, and does nothing with no review", () => {
    holdReviewForLook();
    releaseReviewFromLook();
    expect(resumeReview()).toBe(false);
    setReviewResume(vi.fn(), 'song');
    holdReviewForLook();
    releaseReviewFromLook();
    expect(resumeReview('lookup')).toBe(false);
  });

  it('is wired to the context card header and the reader Back', () => {
    expect(readFileSync('src/components/WordSenseCard.tsx', 'utf8')).toMatch(/holdReviewForLook\(\);\s*navigation\.navigate\('Read'/);
    expect(readFileSync('src/screens/ReadScreen.tsx', 'utf8')).toMatch(/releaseReviewFromLook\(\);\s*navigation\.navigate\(from\.name/);
  });
});
