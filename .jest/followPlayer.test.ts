import { readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, it } from 'vitest';
import type { Song } from '../src/types';
import { canFollowPlayer, followLabel, followTrack, shouldAutoGet, trackKeyOf } from '../src/utils/followPlayer';

const song = (id: string, songName: string, artistName: string) => ({ id, songName, artistName }) as Song;
const papaoutai = song('a', 'Papaoutai', 'Stromae');
const alors = song('b', 'Alors on danse', 'Stromae');
const songs = [papaoutai, alors];
const playing = (s: Song) => ({ trackName: s.songName, artists: s.artistName ?? '' });
const unknown = { trackName: 'Formidable', artists: 'Stromae' };

describe('following the player (LYR-612)', () => {
  it('opens the saved song playing, then each one the player moves to', () => {
    const first = followTrack(null, playing(papaoutai), songs, undefined, false);
    expect(first.open).toBe(papaoutai);
    expect(followTrack(first.seen, playing(alors), songs, papaoutai, false).open).toBe(alors);
  });

  it('leaves a song picked by hand until the track changes', () => {
    const first = followTrack(null, playing(papaoutai), songs, undefined, false);
    // Alors on danse is opened by hand while Papaoutai keeps playing
    const picked = followTrack(first.seen, playing(papaoutai), songs, alors, true);
    expect(picked.open).toBeNull();
    expect(followTrack(picked.seen, playing(papaoutai), songs, alors, false).open).toBeNull();
    expect(followTrack(null, playing(papaoutai), songs, alors, true).open).toBeNull();
  });

  it('offers the lyrics of a track that is not saved, and opens it once saved', () => {
    const first = followTrack(null, unknown, songs, papaoutai, false);
    expect(first).toMatchObject({ open: null, unsaved: true });
    const formidable = song('c', 'Formidable', 'Stromae');
    expect(followTrack(first.seen, unknown, [...songs, formidable], papaoutai, false).open).toBe(formidable);
  });

  it('drops the offer once a song is picked by hand (LYR-667)', () => {
    const first = followTrack(null, unknown, songs, papaoutai, false);
    const picked = followTrack(first.seen, unknown, songs, alors, true);
    expect(picked.unsaved).toBe(false);
    expect(followTrack(picked.seen, unknown, songs, alors, false).unsaved).toBe(false);
  });

  it('goes back to a song when the player returns to it after an unsaved track', () => {
    const first = followTrack(null, playing(papaoutai), songs, undefined, false);
    const missing = followTrack(first.seen, unknown, songs, papaoutai, false);
    expect(followTrack(missing.seen, playing(papaoutai), songs, alors, false).open).toBe(papaoutai);
  });

  it('stays on the open copy of a song saved twice', () => {
    const copy = song('d', 'Papaoutai', 'Stromae');
    expect(followTrack(null, playing(papaoutai), [papaoutai, copy], copy, false).open).toBeNull();
  });

  it('is named for the source, and not offered for YouTube', () => {
    expect(followLabel('spotify')).toBe('Follow Spotify');
    expect(followLabel('phone')).toBe('Follow the player');
    expect(canFollowPlayer('youtube')).toBe(false);
  });

  it('has its switch in the Songs settings and is followed by Learn', () => {
    const read = (f: string) => readFileSync(join(__dirname, '..', 'src', f), 'utf8');
    expect(read('components/MusicToggles.tsx')).toContain('usePersistedState(FOLLOW_PLAYER_KEY, false');
    expect(read('screens/LearnScreen.tsx')).toContain('useFollowPlayer({');
  });
});

describe('auto get lyrics (LYR-667)', () => {
  const ready = { on: true, offer: unknown, playing: unknown, tried: new Set<string>(), step: undefined, busy: false };

  it('gets a followed unsaved track once', () => {
    expect(shouldAutoGet(ready)).toBe(true);
    expect(shouldAutoGet({ ...ready, tried: new Set([trackKeyOf(unknown)]) })).toBe(false);
  });

  it('waits when off, paused, moved on, busy or while a translation is on its way', () => {
    expect(shouldAutoGet({ ...ready, on: false })).toBe(false);
    expect(shouldAutoGet({ ...ready, playing: null })).toBe(false);
    expect(shouldAutoGet({ ...ready, playing: playing(alors) })).toBe(false);
    expect(shouldAutoGet({ ...ready, busy: true })).toBe(false);
    expect(shouldAutoGet({ ...ready, step: 'translating' })).toBe(false);
  });

  it('has its switch on phones and replaces the bar in Learn', () => {
    const read = (f: string) => readFileSync(join(__dirname, '..', 'src', f), 'utf8');
    expect(read('components/MusicToggles.tsx')).toMatch(/HAS_WEB_TAB && \(\s*<Toggle icon="download"/);
    expect(read('screens/LearnScreen.tsx')).toContain('<GetLyricsButton onPress={getOfferedLyrics} />');
  });
});
