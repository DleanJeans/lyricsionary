import { isQuizSongLoaded } from '../src/services/quizSongStatus';

describe('isQuizSongLoaded', () => {
  const playing = { trackName: 'Hello', artists: 'Adele' };
  it('is true for the same song even when paused, so back-to-back quizzes do not restart it', () => {
    expect(isQuizSongLoaded(playing, 'Hello', 'Adele')).toBe(true);
  });
  it('is false for another song or nothing playing', () => {
    expect(isQuizSongLoaded(playing, 'Skyfall', 'Adele')).toBe(false);
    expect(isQuizSongLoaded(null, 'Hello', 'Adele')).toBe(false);
  });
});
