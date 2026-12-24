import { songOpenedMidReview } from '../src/utils/quizSongLock';

describe('songOpenedMidReview', () => {
  it('is not a song opened from elsewhere when the first song shows up after a reload (LYR-154)', () => {
    expect(songOpenedMidReview(undefined, 'a', undefined)).toBe(false);
  });
  it('is when another song replaces the one showing', () => {
    expect(songOpenedMidReview('a', 'b', undefined)).toBe(true);
  });
  it('is not when the review itself moved to that song', () => {
    expect(songOpenedMidReview('a', 'b', 'b')).toBe(false);
  });
  it('is not when nothing changed or no song shows', () => {
    expect(songOpenedMidReview('a', 'a', undefined)).toBe(false);
    expect(songOpenedMidReview('a', undefined, undefined)).toBe(false);
  });
});
