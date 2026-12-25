import type { Song } from '../src/types';
import { clockTime, isoDurationMs, plainTitle, sameLength, songTime, timingLabel, videoTime, youTubeErrorText, youTubeVideoId } from '../src/utils/youtube';

const ID = 'M7lc1UVf-VE';

describe('YouTube links', () => {
  it.each([
    ID,
    `https://www.youtube.com/watch?v=${ID}`,
    `https://m.youtube.com/watch?app=desktop&v=${ID}&t=10s`,
    `https://music.youtube.com/watch?v=${ID}&si=abc`,
    `https://youtu.be/${ID}?si=abc`,
    `youtu.be/${ID}`,
    `https://www.youtube.com/shorts/${ID}`,
    `https://www.youtube.com/embed/${ID}`,
    `Listen to this https://youtu.be/${ID}`,
  ])('finds the video in %s', (link) => expect(youTubeVideoId(link)).toBe(ID));

  it.each(['', 'https://vimeo.com/12345678901', 'https://www.youtube.com/@channel', 'https://youtu.be/short', 'hello world'])('finds none in "%s"', (link) => expect(youTubeVideoId(link)).toBeNull());
});

describe('YouTube times', () => {
  it('reads and writes lengths', () => {
    expect(isoDurationMs('PT3M42S')).toBe(222_000);
    expect(isoDurationMs('PT1H2S')).toBe(3_602_000);
    expect(isoDurationMs('')).toBe(0);
    expect(clockTime(222_000)).toBe('3:42');
    expect(clockTime(3_602_000)).toBe('1:00:02');
    expect(sameLength(222_000, 223_000)).toBe(true);
    expect(sameLength(245_000, 222_000)).toBe(false);
    expect(sameLength(245_000, null)).toBe(false);
  });

  it('shifts the lyrics', () => {
    expect(timingLabel(4000)).toBe('4 s later');
    expect(timingLabel(-500)).toBe('0.5 s earlier');
    expect(timingLabel(0)).toBe('As in the lyrics');
    // The video sings a line 4 seconds after the lyrics' time
    expect(songTime(14_000, 4000)).toBe(10_000);
    expect(videoTime(10_000, 4000)).toBe(14_000);
    // The video's intro is before the song
    expect(songTime(1000, 4000)).toBe(-3000);
  });

  it('says why a video cannot play, and reads titles', () => {
    expect(youTubeErrorText(150)).toMatch(/only allows it on YouTube/);
    expect(plainTitle('L&#39;été &amp; &quot;toi&quot;')).toBe('L\'été & "toi"');
  });
});

describe("the video in Learn", () => {
  const song = (id: string, offsetMs?: number, videoId = `video-${id}`) =>
    ({ id, songName: `Song ${id}`, artistName: 'A', originalLyrics: 'x', translations: [], createdAt: 0, updatedAt: 0, youtube: { videoId, offsetMs } }) as Song;
  const controls = () => ({ load: vi.fn(), play: vi.fn(), pause: vi.fn(), seek: vi.fn() });
  const player = async () => import('../src/services/youtubePlayer');
  beforeEach(() => vi.resetModules());

  it('waits on its picture until played', async () => {
    const yt = await player();
    const c = controls();
    yt.showYouTubeSong(song('a'), c);
    expect(c.load).toHaveBeenCalledWith('video-a', 0, false);
    expect(await yt.getYouTubePlayback()).toBeNull();
    yt.reportYouTubeStatus(c, { playing: true, ended: false, seconds: 14, duration: 200 });
    expect(await yt.getYouTubePlayback()).toMatchObject({ trackName: 'Song a', isPlaying: true, progressMs: 14_000, durationMs: 200_000 });
  });

  it('starts a song asked for before its video was on screen, and only that one', async () => {
    const yt = await player();
    await yt.playSongOnYouTube([song('a'), song('b', 2000)], 'Song b', 'A', 10_000);
    const c = controls();
    yt.showYouTubeSong(song('a'), c);
    expect(c.load).toHaveBeenLastCalledWith('video-a', 0, false);
    yt.showYouTubeSong(song('b', 2000), c);
    expect(c.load).toHaveBeenLastCalledWith('video-b', 12, true);
  });

  it('keeps playing when only the timing changes, and seeks by it', async () => {
    const yt = await player();
    const c = controls();
    yt.showYouTubeSong(song('a'), c);
    yt.showYouTubeSong(song('a', 4000), c);
    expect(c.load).toHaveBeenCalledTimes(1);
    await yt.seekYouTube(10_000);
    expect(c.seek).toHaveBeenCalledWith(14);
  });

  it('plays the video picked just now, not the one still shown', async () => {
    const yt = await player();
    const c = controls();
    yt.showYouTubeSong(song('a'), c);
    const changed = song('a', undefined, 'new');
    await yt.playSongOnYouTube([changed], 'Song a', 'A');
    expect(c.play).not.toHaveBeenCalled();
    yt.showYouTubeSong(changed, c);
    expect(c.load).toHaveBeenLastCalledWith('new', 0, true);
  });

  it('repeats, and has nothing to play once it left the screen', async () => {
    const yt = await player();
    const c = controls();
    yt.showYouTubeSong(song('a'), c);
    await yt.setYouTubeRepeat(true);
    yt.reportYouTubeStatus(c, { playing: false, ended: true, seconds: 200, duration: 200 });
    expect(c.seek).toHaveBeenCalledWith(0);
    expect(c.play).toHaveBeenCalled();
    yt.hideYouTubeSong(c);
    expect(await yt.getYouTubePlayback()).toBeNull();
    await expect(yt.pauseYouTube()).rejects.toMatchObject({ kind: 'no-player' });
  });

  it('asks for a video when the song has none', async () => {
    const yt = await player();
    await expect(yt.playSongOnYouTube([{ ...song('a'), youtube: undefined }], 'Song a', 'A')).rejects.toMatchObject({ kind: 'not-found' });
  });
});
