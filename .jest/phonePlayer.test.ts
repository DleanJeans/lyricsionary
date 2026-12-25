const phone = vi.hoisted(() => ({
  getState: vi.fn(),
  play: vi.fn(async () => true),
  pause: vi.fn(async () => true),
  seekTo: vi.fn(async (_ms: number) => true),
  playFromSearch: vi.fn(async () => true),
  openAndPlay: vi.fn(async () => true),
}));
vi.mock('expo', () => ({ requireOptionalNativeModule: () => phone }));
vi.mock('react-native', () => ({ Platform: { OS: 'android' } }));
vi.mock('../src/services/mediaNotification', () => ({ hasNotificationPermission: async () => true }));

import { getPhonePlayback, playSongOnPhone, seekPhone } from '../src/services/phonePlayer';

const on = (title: string, isPlaying = true) => ({ packageName: 'com.google.android.apps.youtube.music', appName: 'YouTube Music', title, artist: 'A', durationMs: 200_000, positionMs: 5000, isPlaying });

/** Runs it with the waits skipped */
async function settle<T>(work: Promise<T>): Promise<T | Error> {
  const done = work.catch((e: Error) => e);
  await vi.runAllTimersAsync();
  return done;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  phone.playFromSearch.mockResolvedValue(true);
});
afterEach(() => vi.useRealTimers());

// LYR-164
describe("Phone's player", () => {
  it('reads the song and the app playing it', async () => {
    phone.getState.mockResolvedValue(on('One'));
    expect(await getPhonePlayback()).toMatchObject({ trackName: 'One', artists: 'A', appName: 'YouTube Music', progressMs: 5000, isPlaying: true });
    phone.getState.mockResolvedValue(null);
    expect(await getPhonePlayback()).toBeNull();
  });

  it('moves within the song already on, and plays it when paused', async () => {
    phone.getState.mockResolvedValue(on('One', false));
    await settle(playSongOnPhone('One', 'A', 30_000));
    expect(phone.seekTo).toHaveBeenCalledWith(30_000);
    expect(phone.play).toHaveBeenCalled();
    expect(phone.playFromSearch).not.toHaveBeenCalled();
  });

  it('asks the open app for another song, then goes to the line once it plays', async () => {
    phone.getState.mockResolvedValueOnce(on('One')).mockResolvedValueOnce(on('One')).mockResolvedValue(on('Two'));
    expect(await settle(playSongOnPhone('Two', 'A', 30_000))).toBeUndefined();
    expect(phone.playFromSearch).toHaveBeenCalledWith('Two', 'A');
    expect(phone.seekTo).toHaveBeenCalledWith(30_000);
    expect(phone.openAndPlay).not.toHaveBeenCalled();
  });

  it('never brings another app to the front unless the user asked', async () => {
    phone.getState.mockResolvedValue(on('One'));
    phone.playFromSearch.mockResolvedValue(false);
    expect(await settle(playSongOnPhone('Two', 'A'))).toMatchObject({ kind: 'not-found', message: "YouTube Music didn't start Two. Play it there yourself." });
    expect(phone.openAndPlay).not.toHaveBeenCalled();
    await settle(playSongOnPhone('Two', 'A', 0, true));
    expect(phone.openAndPlay).toHaveBeenCalledWith('Two', 'A');
  });

  it('says when no app is open, or the open one cannot seek', async () => {
    phone.getState.mockResolvedValue(null);
    phone.playFromSearch.mockResolvedValue(false);
    expect(await settle(playSongOnPhone('Two', 'A'))).toMatchObject({ kind: 'no-player' });
    phone.getState.mockResolvedValue(on('One'));
    phone.seekTo.mockResolvedValueOnce(false);
    await expect(seekPhone(1000)).rejects.toThrow("YouTube Music doesn't let other apps move through the song.");
  });
});
