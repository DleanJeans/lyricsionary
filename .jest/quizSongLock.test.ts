import { getQuizLockedSong, isQuizSongLocked, lockedSongFor, setQuizLockedSong, songButtonLocked } from '../src/utils/quizSongLock';

describe('lockedSongFor', () => {
  it('locks the asked question\'s song while it is unanswered', () => {
    expect(lockedSongFor({ hasItem: true, finished: false, answered: false }, 's1')).toBe('s1');
    expect(lockedSongFor({ hasItem: true, finished: false }, 's1')).toBe('s1');
  });
  it('unlocks once the question is answered', () => {
    expect(lockedSongFor({ hasItem: true, finished: false, answered: true }, 's1')).toBeNull();
  });
  it('locks nothing with no question, a finished review or no song', () => {
    expect(lockedSongFor({ hasItem: false, finished: false }, 's1')).toBeNull();
    expect(lockedSongFor({ hasItem: true, finished: true }, 's1')).toBeNull();
    expect(lockedSongFor({ hasItem: true, finished: false }, undefined)).toBeNull();
  });
});

describe('quiz song lock', () => {
  afterEach(() => setQuizLockedSong(null));
  it('blocks only the quiz song, so another song stays openable', () => {
    setQuizLockedSong('s1');
    expect(getQuizLockedSong()).toBe('s1');
    expect(isQuizSongLocked('s1')).toBe(true);
    expect(isQuizSongLocked('s2')).toBe(false);
    expect(isQuizSongLocked(undefined)).toBe(false);
  });
  it('opens again when cleared', () => {
    setQuizLockedSong('s1');
    setQuizLockedSong(null);
    expect(isQuizSongLocked('s1')).toBe(false);
  });
});

describe('songButtonLocked', () => {
  it('keeps Song enabled in the line-by-line quiz even with a stale lock', () => {
    expect(songButtonLocked('s1', 's1', false)).toBe(false);
  });
  it('locks Song only for the asked question\'s song during a review', () => {
    expect(songButtonLocked('s1', 's1', true)).toBe(true);
    expect(songButtonLocked('s1', 's2', true)).toBe(false);
    expect(songButtonLocked(null, 's1', true)).toBe(false);
  });
});
