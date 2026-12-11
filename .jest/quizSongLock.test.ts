import { getQuizLockedSong, isQuizSongLocked, lockedSongFor, setQuizLockedSong } from '../src/utils/quizSongLock';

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
