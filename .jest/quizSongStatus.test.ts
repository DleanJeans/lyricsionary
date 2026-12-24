import { getQuizSongStatus, isQuizSongPlaying, pillForState, pillTapAction, resetQuizSongSkip, setQuizSongStatus, skipQuizSong } from '../src/services/quizSongStatus';

describe('pillForState', () => {
  it('spins "Starting song…" while the first try runs', () => {
    expect(pillForState('starting')).toEqual({ label: 'Starting song…', tone: 'busy', busy: true });
  });
  it('spins "Opening" after a tap on Open Spotify & play', () => {
    expect(pillForState('opening').busy).toBe(true);
  });
  it('shows "Playing" in green', () => {
    expect(pillForState('playing')).toEqual({ label: 'Playing', tone: 'ok', busy: false });
  });
  it('calls every failure "Can\'t play"', () => {
    for (const s of ['no-device', 'not-found', 'premium'] as const) expect(pillForState(s)).toEqual({ label: "Can't play", tone: 'warn', busy: false });
  });
});

describe('skip', () => {
  afterEach(() => {
    resetQuizSongSkip();
    setQuizSongStatus(null);
  });
  it('hides the starting pill after "Quiz without the song"', () => {
    skipQuizSong();
    setQuizSongStatus({ songName: 'a', artistName: 'b', state: 'starting' });
    expect(getQuizSongStatus()).toBeNull();
  });
  it('shows the starting pill otherwise', () => {
    setQuizSongStatus({ songName: 'a', artistName: 'b', state: 'starting' });
    expect(getQuizSongStatus()?.state).toBe('starting');
  });
});

describe('playing', () => {
  it('stays shown, with no timer to clear it', () => {
    vi.useFakeTimers();
    setQuizSongStatus({ songName: 'a', artistName: 'b', state: 'playing' });
    vi.advanceTimersByTime(60000);
    expect(getQuizSongStatus()?.state).toBe('playing');
    setQuizSongStatus(null);
    vi.useRealTimers();
  });
});

describe('isQuizSongPlaying', () => {
  const on = { isPlaying: true, trackName: 'Menteuse', artists: 'Lorenzo' };
  it('is true when Spotify already plays the song', () => {
    expect(isQuizSongPlaying(on, 'Menteuse', 'Lorenzo')).toBe(true);
  });
  it('is false when paused, another song, or nothing', () => {
    expect(isQuizSongPlaying({ ...on, isPlaying: false }, 'Menteuse', 'Lorenzo')).toBe(false);
    expect(isQuizSongPlaying({ ...on, trackName: 'Other' }, 'Menteuse', 'Lorenzo')).toBe(false);
    expect(isQuizSongPlaying(null, 'Menteuse', 'Lorenzo')).toBe(false);
  });
});

describe('signed-out', () => {
  it('shows an orange "Connect to autoplay" pill', () => {
    expect(pillForState('signed-out')).toEqual({ label: 'Connect to autoplay', tone: 'disconnected', busy: false });
  });
  it('is hidden after "Quiz without the song"', () => {
    skipQuizSong();
    setQuizSongStatus({ songName: 'a', artistName: 'b', state: 'signed-out' });
    expect(getQuizSongStatus()).toBeNull();
    resetQuizSongSkip();
  });
});

describe('Connect to autoplay pill', () => {
  it('shows for a signed-out status even when song mode is off', () => {
    resetQuizSongSkip();
    setQuizSongStatus({ songName: 'a', artistName: 'b', state: 'signed-out' });
    expect(getQuizSongStatus()?.state).toBe('signed-out');
    setQuizSongStatus(null);
  });
});

describe('pillForState paused', () => {
  it('shows "Paused" when Spotify paused the playing song', () => {
    expect(pillForState('playing', true).label).toBe('Paused');
    expect(pillForState('playing', false).label).toBe('Playing');
    expect(pillForState('opening', true).label).toBe('Opening');
  });
});

describe('pillTapAction', () => {
  it('pauses a playing song and resumes a paused one', () => {
    expect(pillTapAction(false)).toBe('pause');
    expect(pillTapAction(true)).toBe('resume');
  });
});
