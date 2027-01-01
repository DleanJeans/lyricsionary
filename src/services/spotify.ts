import type { Song } from '../types';
import type { MusicPlayback } from '../utils/musicSources';
import { createListeners } from '../utils/listeners';
import { spotifyCoverOptions } from '../utils/songCover';
import { playQuizTrackVia } from '../utils/quizTrackPlayback';
import { isSameTrack, lineEndTime, matchSyncedLines, parseLrc } from '../utils/syncedLyrics';
import { getSyncedLyrics } from './syncedLyrics';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { AppState, Linking, Platform } from 'react-native';
import { asciiBytes, base64Url, sha256 } from '../utils/sha256';
import { getQuizSongStatus, isQuizSongLoaded, isQuizSongPlaying, setQuizSongStatus } from './quizSongStatus';
import { createVolumeDucker } from '../utils/volumeDuck';
import { flushPendingQuizSaves } from '../utils/pendingQuizSaves';
import { flushWrites } from './storageWrites';

/**
 * Spotify's Web API, signed in with PKCE (no client secret): what's playing, and seeking within
 * it. Uses Lyricsionary's own Spotify app unless the user pastes their own app's client ID in the
 * sidebar.
 * Seeking and playing need Spotify Premium.
 */

const CLIENT_ID_KEY = '@lyricsionary_spotify_client_id';
/** Lyricsionary's app at developer.spotify.com; PKCE needs no secret, so this is safe to ship */
export const DEFAULT_SPOTIFY_CLIENT_ID = '6636d3a1fd7c4a32a287f2afe619ad88';
const AUTH_KEY = '@lyricsionary_spotify_auth';
const PENDING_KEY = '@lyricsionary_spotify_pending';
/** Web: the page the sign-in was started from, kept in this tab's sessionStorage */
const RETURN_KEY = '@lyricsionary_spotify_return';
const SCOPE = 'user-read-playback-state user-modify-playback-state playlist-read-private playlist-read-collaborative';
const API = 'https://api.spotify.com/v1';

interface SpotifyAuth {
  accessToken: string;
  refreshToken?: string;
  expiresAt: number;
  /** What the sign-in allowed; private playlists need a sign-in from after they were added */
  scope?: string;
}

export type SpotifyPlayback = MusicPlayback;

export class SpotifyError extends Error {
  constructor(
    readonly kind: 'signed-out' | 'premium' | 'no-device' | 'not-found' | 'rate-limit' | 'failed',
    message: string
  ) {
    super(message);
  }
}

/** Where Spotify sends the sign-in back to: this app's scheme, or the web page's own address */
export function spotifyRedirectUri(): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined') return `${window.location.origin}/spotify-callback`;
  return `${Constants.expoConfig?.scheme ?? 'lyricsionary'}://spotify-callback`;
}

export const isSpotifyCallback = (url: string) => url.includes('spotify-callback');

export async function getSpotifyClientId(): Promise<string> {
  return (
    (await AsyncStorage.getItem(CLIENT_ID_KEY))?.trim() ||
    process.env.EXPO_PUBLIC_SPOTIFY_CLIENT_ID?.trim() ||
    DEFAULT_SPOTIFY_CLIENT_ID
  );
}

/** Saves the user's own app's client ID; blank goes back to Lyricsionary's app */
export const setSpotifyClientId = (clientId: string) =>
  clientId.trim() ? AsyncStorage.setItem(CLIENT_ID_KEY, clientId.trim()) : AsyncStorage.removeItem(CLIENT_ID_KEY);

/** The client ID the user pasted, or '' when using Lyricsionary's app */
export const getCustomSpotifyClientId = async () => ((await AsyncStorage.getItem(CLIENT_ID_KEY)) ?? '').trim();

export async function isSpotifyConnected(): Promise<boolean> {
  return !!(await AsyncStorage.getItem(AUTH_KEY));
}

const signOut = createListeners();
/** Runs when the saved sign-in is dropped (Disconnect, or Spotify refusing the token), so the app's "connected" flag follows */
export const onSpotifySignOut = signOut.subscribe;

export async function signOutOfSpotify(): Promise<void> {
  await AsyncStorage.removeItem(AUTH_KEY);
  signOut.notify();
}

const randomString = (length: number) => {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~';
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => chars[b % chars.length]).join('');
};

/**
 * Web: Spotify sends the tab to /spotify-callback. Puts the address back to the page the sign-in was
 * started from, before the app reads it, so that page opens again (its review too). The callback itself
 * is still read from Linking.getInitialURL, which keeps the address the tab loaded with.
 */
export function restoreSpotifyReturnPath(): void {
  if (Platform.OS !== 'web' || typeof window === 'undefined' || !isSpotifyCallback(window.location.pathname)) return;
  let back: string | null = null;
  try {
    back = window.sessionStorage.getItem(RETURN_KEY);
    window.sessionStorage.removeItem(RETURN_KEY);
  } catch {}
  window.history.replaceState(null, '', back?.startsWith('/') && !isSpotifyCallback(back) ? back : '/');
}

/** Opens Spotify's sign-in page; it comes back through completeSpotifySignIn */
export async function startSpotifySignIn(): Promise<void> {
  const clientId = await getSpotifyClientId();
  if (!clientId) throw new SpotifyError('signed-out', 'Paste your Spotify client ID first.');
  const verifier = randomString(64);
  const state = randomString(16);
  await AsyncStorage.setItem(PENDING_KEY, JSON.stringify({ verifier, state }));
  const params = new URLSearchParams({
    client_id: clientId,
    response_type: 'code',
    redirect_uri: spotifyRedirectUri(),
    code_challenge_method: 'S256',
    code_challenge: base64Url(sha256(asciiBytes(verifier))),
    scope: SCOPE,
    state,
  });
  const url = `https://accounts.spotify.com/authorize?${params.toString()}`;
  if (Platform.OS !== 'web') {
    await Linking.openURL(url);
    return;
  }
  // In this tab (Linking.openURL opens a new one on web), so signing in ends where it started
  await flushPendingQuizSaves().then(flushWrites).catch(() => {});
  try {
    window.sessionStorage.setItem(RETURN_KEY, window.location.pathname + window.location.search);
  } catch {}
  window.location.assign(url);
}

const queryOf = (url: string) => new URLSearchParams(url.includes('?') ? url.slice(url.indexOf('?') + 1).split('#')[0] : '');

async function saveTokens(response: Response, refreshToken?: string, previousScope?: string): Promise<SpotifyAuth> {
  if (!response.ok) throw new SpotifyError('failed', `Spotify sign-in failed (${response.status}).`);
  const body = await response.json();
  const auth: SpotifyAuth = {
    accessToken: body.access_token,
    refreshToken: body.refresh_token ?? refreshToken,
    // A minute early, so a token doesn't run out mid-request
    expiresAt: Date.now() + (body.expires_in - 60) * 1000,
    scope: body.scope ?? previousScope,
  };
  await AsyncStorage.setItem(AUTH_KEY, JSON.stringify(auth));
  return auth;
}

/** Finishes signing in from the redirect URL; true once signed in */
export async function completeSpotifySignIn(url: string): Promise<boolean> {
  const query = queryOf(url);
  const pending = JSON.parse((await AsyncStorage.getItem(PENDING_KEY)) ?? 'null');
  const code = query.get('code');
  if (!pending || !code || query.get('state') !== pending.state) return false;
  await AsyncStorage.removeItem(PENDING_KEY);
  const response = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: await getSpotifyClientId(),
      grant_type: 'authorization_code',
      code,
      redirect_uri: spotifyRedirectUri(),
      code_verifier: pending.verifier,
    }).toString(),
  });
  await saveTokens(response);
  return true;
}

/** A token refresh in flight, shared by requests sent together, as a refresh token works only once */
let refreshing: Promise<string> | null = null;

async function accessToken(): Promise<string> {
  const auth: SpotifyAuth | null = JSON.parse((await AsyncStorage.getItem(AUTH_KEY)) ?? 'null');
  if (!auth) throw new SpotifyError('signed-out', 'Connect Spotify in the sidebar.');
  if (Date.now() < auth.expiresAt) return auth.accessToken;
  if (!auth.refreshToken) throw new SpotifyError('signed-out', 'Connect Spotify again in the sidebar.');
  refreshing ??= refreshAccessToken(auth).finally(() => (refreshing = null));
  return refreshing;
}

async function refreshAccessToken(auth: SpotifyAuth): Promise<string> {
  const response = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: await getSpotifyClientId(),
      grant_type: 'refresh_token',
      refresh_token: auth.refreshToken!,
    }).toString(),
  });
  if (response.status === 400 || response.status === 401) {
    await signOutOfSpotify();
    throw new SpotifyError('signed-out', 'Connect Spotify again in the sidebar.');
  }
  return (await saveTokens(response, auth.refreshToken, auth.scope)).accessToken;
}

async function api(path: string, init: RequestInit = {}): Promise<Response> {
  const response = await fetch(`${API}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${await accessToken()}`, 'Content-Type': 'application/json', ...init.headers },
  });
  if (response.ok || response.status === 204) return response;
  if (response.status === 401) {
    await signOutOfSpotify();
    throw new SpotifyError('signed-out', 'Connect Spotify again in the sidebar.');
  }
  if (response.status === 403) throw await refusal(response);
  if (response.status === 404) {
    // Only the player's 404 means no device; elsewhere the thing asked for is closed to the app
    if (path.startsWith('/me/player')) throw new SpotifyError('no-device', 'Start Spotify on a device first.');
    throw new SpotifyError('not-found', "Spotify doesn't let other apps open this. Playlists made by Spotify are closed to them.");
  }
  if (response.status === 429) throw new SpotifyError('rate-limit', 'Spotify asked to slow down. Try again in a moment.');
  throw new SpotifyError('failed', `Spotify didn't respond (${response.status}).`);
}

/** Why Spotify said 403: no Premium, or whatever else it gives as the reason */
async function refusal(response: Response): Promise<SpotifyError> {
  const error: any = (await response.json().catch(() => null))?.error;
  const message: string = typeof error?.message === 'string' ? error.message : '';
  if (error?.reason === 'PREMIUM_REQUIRED' || /premium/i.test(message)) return new SpotifyError('premium', 'This needs Spotify Premium.');
  return new SpotifyError('failed', `Spotify refused this (403)${message ? `: ${message}` : '.'}`);
}

/** What Spotify is playing, or null when nothing is */
export async function getSpotifyPlayback(): Promise<SpotifyPlayback | null> {
  const response = await api('/me/player?additional_types=track');
  if (response.status === 204) return null;
  const body = await response.json();
  if (!body?.item) return null;
  return {
    isPlaying: !!body.is_playing,
    progressMs: body.progress_ms ?? 0,
    durationMs: body.item.duration_ms ?? 0,
    trackName: body.item.name ?? '',
    trackUri: body.item.uri ?? '',
    coverUrl: spotifyCoverOptions([body.item])[0]?.url,
    artists: (body.item.artists ?? []).map((a: { name: string }) => a.name).join(', '),
    repeat: body.repeat_state === 'track' || body.repeat_state === 'context' ? body.repeat_state : 'off',
    contextType: typeof body.context?.type === 'string' ? body.context.type : null,
    readAt: Date.now(),
  };
}

/** Repeats the playing track, or turns repeat off */
export async function setSpotifyRepeat(state: 'track' | 'off'): Promise<void> {
  await api(`/me/player/repeat?state=${state}`, { method: 'PUT' });
}

export async function seekSpotify(positionMs: number): Promise<void> {
  await api(`/me/player/seek?position_ms=${Math.max(0, Math.round(positionMs))}`, { method: 'PUT' });
}

export async function pauseSpotify(): Promise<void> {
  await api('/me/player/pause', { method: 'PUT' });
}

export async function resumeSpotify(): Promise<void> {
  // Paused on a computer: the phone app takes it over to the phone, where it stopped
  if (Platform.OS !== 'web') {
    const devices = await getSpotifyDevices().catch(() => []);
    const active = devices.find((d) => d.isActive);
    const phone = active && !isComputer(active) ? undefined : phoneAppDevice(devices);
    if (phone) {
      await api('/me/player', { method: 'PUT', body: JSON.stringify({ device_ids: [phone.id], play: true }) });
      return;
    }
  }
  await api('/me/player/play', { method: 'PUT' });
}

/** Spotify's tracks for a search, as it answers them */
export async function searchSpotifyTracks(query: string): Promise<any[]> {
  const search = await api(`/search?type=track&limit=10&q=${encodeURIComponent(query)}`);
  return (await search.json())?.tracks?.items ?? [];
}

/** Tracks the app found for a song, so it knows the one it started even when Spotify names the artists another way */
const foundTracks = new Set<string>();
const foundKey = (songName: string, artistName: string, uri: string) => `${songName}\n${artistName}\n${uri}`.toLowerCase();

/** Whether the playing track is the one the app found (and so started) for this song */
export function isFoundTrack(songName: string, artistName: string, trackUri: string): boolean {
  return !!trackUri && foundTracks.has(foundKey(songName, artistName, trackUri));
}

/** The song's Spotify track URI: by title and artist, then by a looser search */
export async function findSpotifyTrack(songName: string, artistName: string): Promise<{ uri: string; durationMs: number }> {
  const queries = artistName ? [`track:${songName} artist:${artistName}`, `${songName} ${artistName}`] : [songName];
  for (const q of queries) {
    const items = await searchSpotifyTracks(q);
    // Skip live recordings (in the track or album title) so the studio version plays
    const isLive = (t: any) => /\b(live|en vivo|ao vivo|en direct|konzert|unplugged|concert)\b/i.test(`${t?.name ?? ''} ${t?.album?.name ?? ''}`);
    const track = items.find((t) => t?.uri && !isLive(t)) ?? items[0];
    if (track?.uri) {
      // The title has to fit: the looser search can answer with another song
      if (isSameTrack(songName, '', track.name ?? '', '')) foundTracks.add(foundKey(songName, artistName, track.uri));
      return { uri: track.uri, durationMs: track.duration_ms ?? 0 };
    }
  }
  throw new SpotifyError('not-found', `Couldn't find ${songName} on Spotify.`);
}

/** Track lookups for this run of the app, so a song quizzed again (or prepared ahead) isn't searched again */
const trackLookups = new Map<string, Promise<{ uri: string; durationMs: number }>>();

/** findSpotifyTrack, remembered per song; a failed lookup is tried again next time */
export function findSpotifyTrackOnce(songName: string, artistName: string): Promise<{ uri: string; durationMs: number }> {
  const key = `${songName}\n${artistName}`.toLowerCase();
  let found = trackLookups.get(key);
  if (!found) {
    found = findSpotifyTrack(songName, artistName);
    trackLookups.set(key, found);
    found.catch(() => trackLookups.delete(key));
  }
  return found;
}

export const findSpotifyTrackUri = async (songName: string, artistName: string) => (await findSpotifyTrack(songName, artistName)).uri;

interface SpotifyDevice {
  id: string;
  isActive: boolean;
  type: string;
}

/** The devices Spotify is open on, even ones not playing yet */
export async function getSpotifyDevices(): Promise<SpotifyDevice[]> {
  const body: any = await (await api('/me/player/devices')).json();
  return (body?.devices ?? [])
    .filter((d: any) => d?.id && !d.is_restricted)
    .map((d: any) => ({ id: d.id, isActive: !!d.is_active, type: d.type ?? '' }));
}

const isComputer = (d: SpotifyDevice) => d.type.toLowerCase() === 'computer';
const ofType = (devices: SpotifyDevice[], type: string) => devices.find((d) => d.type.toLowerCase() === type);

/**
 * Where the phone app starts a song: a speaker, car, TV or phone Spotify is already on, else this phone.
 * Never a computer, so one left open doesn't take the song from the phone (LYR-664).
 */
function phoneAppDevice(devices: SpotifyDevice[]): SpotifyDevice | undefined {
  return (
    devices.find((d) => d.isActive && !isComputer(d)) ??
    ofType(devices, 'smartphone') ??
    ofType(devices, 'tablet') ??
    devices.find((d) => !isComputer(d))
  );
}

/** Whether the phone app has to name the device to start a song, as Spotify would start it on a computer */
async function spotifyOnComputer(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  const active = (await getSpotifyDevices()).find((d) => d.isActive);
  return !active || isComputer(active);
}

/**
 * Plays a track. The phone app picks the device (see phoneAppDevice); the web plays where Spotify is
 * active, else on a computer.
 */
export async function playSpotifyTrack(uri: string, positionMs = 0): Promise<void> {
  const body = JSON.stringify({ uris: [uri], position_ms: Math.round(positionMs) });
  const playOn = (device: SpotifyDevice) => api(`/me/player/play?device_id=${encodeURIComponent(device.id)}`, { method: 'PUT', body });
  if (Platform.OS !== 'web') {
    const device = phoneAppDevice(await getSpotifyDevices());
    if (!device) throw new SpotifyError('no-device', 'Open Spotify on your phone first.');
    await playOn(device);
    return;
  }
  try {
    await api('/me/player/play', { method: 'PUT', body });
  } catch (e) {
    if (!(e instanceof SpotifyError) || e.kind !== 'no-device') throw e;
    const devices = await getSpotifyDevices();
    const device = devices.find((d) => d.isActive) ?? ofType(devices, 'computer') ?? devices[0];
    if (!device) throw e;
    await playOn(device);
  }
}

/** Adds a track to the end of the play queue (needs Spotify open on a device) */
export async function queueSpotifyTrack(uri: string): Promise<void> {
  await api(`/me/player/queue?uri=${encodeURIComponent(uri)}`, { method: 'POST' });
}

/** Jumps to the first track in the queue; Spotify has no way to reorder the queue */
export async function skipSpotifyToNext(): Promise<void> {
  await api('/me/player/next', { method: 'POST' });
}

/** Plays a queued track right away, leaving the rest of the queue as it is */
export async function playQueuedTrackNow(uri: string): Promise<void> {
  const body: any = await (await api('/me/player/queue')).json();
  const first = body?.queue?.[0]?.uri;
  // Next in line: skipping reaches it and nothing is dropped; otherwise starting it directly keeps the queue
  if (first === uri) await skipSpotifyToNext();
  else await playSpotifyTrack(uri);
}

/** Songs played as quiz songs, so one playing isn't mistaken for a playlist song and queued back */
const quizSongUris = new Set<string>();

/** Plays a quiz song, staying in the playlist or album Spotify is on (see playQuizTrackVia) */
export const playQuizTrack = async (uri: string, startMs: number, playback: SpotifyPlayback | null, beforeSwitch?: Promise<unknown>) => {
  // Only a playlist's own song is queued back, not an earlier quiz song
  const current = playback?.trackUri && !quizSongUris.has(playback.trackUri) ? playback.trackUri : undefined;
  quizSongUris.add(uri);
  // Queueing and skipping act on the active device, so off a computer the song is played directly
  const contextType = playback?.contextType && !(await spotifyOnComputer()) ? playback.contextType : null;
  return playQuizTrackVia(
    {
      play: playSpotifyTrack,
      queue: queueSpotifyTrack,
      queueUris: async () => (((await (await api('/me/player/queue')).json()) as any)?.queue ?? []).map((t: { uri?: string }) => t?.uri ?? ''),
      skipToNext: skipSpotifyToNext,
      seek: seekSpotify,
      sleep,
    },
    uri,
    startMs,
    contextType,
    current,
    beforeSwitch,
  );
};

/** Opens a track in the Spotify app, or on open.spotify.com without it */
export async function openSpotifyTrack(uri: string): Promise<void> {
  const web = `https://open.spotify.com/track/${uri.split(':').pop()}`;
  if (Platform.OS === 'web') {
    window.open(web, '_blank');
    return;
  }
  try {
    await Linking.openURL(uri);
  } catch {
    await Linking.openURL(web);
  }
}

/** Finds the song on Spotify and plays it from a position */
export async function playSongOnSpotify(songName: string, artistName: string, positionMs = 0): Promise<void> {
  await playSpotifyTrack(await findSpotifyTrackUri(songName, artistName), positionMs);
}

export interface SpotifyPlaylist {
  id: string;
  name: string;
  trackCount: number;
}

export interface SpotifyTrack {
  name: string;
  /** Every artist, joined with ", " like the playback */
  artists: string;
}

/** Whether the sign-in can read private playlists; a sign-in from before they were added can't */
export async function canReadPrivatePlaylists(): Promise<boolean> {
  const auth: SpotifyAuth | null = JSON.parse((await AsyncStorage.getItem(AUTH_KEY)) ?? 'null');
  return !!auth?.scope?.includes('playlist-read-private');
}

/** The user's playlists, their own and followed ones */
export async function getSpotifyPlaylists(): Promise<SpotifyPlaylist[]> {
  const playlists: SpotifyPlaylist[] = [];
  let path: string | null = '/me/playlists?limit=50';
  while (path && playlists.length < 200) {
    const body: any = await (await api(path)).json();
    for (const item of body?.items ?? []) {
      if (item?.id) playlists.push({ id: item.id, name: item.name ?? '', trackCount: item.items?.total ?? item.tracks?.total ?? 0 });
    }
    path = body?.next ? body.next.replace(API, '') : null;
  }
  return playlists;
}

/** A playlist's songs, up to 500 */
export async function getSpotifyPlaylistTracks(id: string): Promise<SpotifyTrack[]> {
  const tracks: SpotifyTrack[] = [];
  let path: string | null = `/playlists/${id}/items?limit=100&fields=next,items(item(name,artists(name)))`;
  while (path && tracks.length < 500) {
    const body: any = await (await api(path)).json();
    for (const entry of body?.items ?? []) {
      // Spotify's February 2026 API calls the song `item`; `track` is the old name
      const track = entry?.item ?? entry?.track;
      if (!track?.name) continue;
      tracks.push({ name: track.name, artists: (track.artists ?? []).map((a: { name: string }) => a.name).join(', ') });
    }
    path = body?.next ? body.next.replace(API, '') : null;
  }
  return tracks;
}

export const spotifyErrorMessage = (error: unknown) =>
  error instanceof SpotifyError ? error.message : 'Something went wrong talking to Spotify.';

const AUTOPLAY_KEY = '@lyricsionary_spotify_autoplay';
export const SPOTIFY_AUTOPLAY_KEY = AUTOPLAY_KEY;

/**
 * Starts a song on Spotify when it's opened from Songs, if the setting (on by default) allows. Leaves
 * a song Spotify is already on alone, and fails quietly when Spotify is closed or has no match. On a
 * playlist or album it queues the song and skips to it, so the playlist carries on (see playQuizTrackVia).
 */
export async function autoPlaySpotifySong(songName: string, artistName: string): Promise<void> {
  try {
    if (JSON.parse((await AsyncStorage.getItem(AUTOPLAY_KEY)) ?? 'true') === false) return;
    if (!(await isSpotifyConnected())) return;
    const playback = await getSpotifyPlayback();
    if (playback && (isSameTrack(songName, artistName, playback.trackName, playback.artists) || isFoundTrack(songName, artistName, playback.trackUri))) return;
    await playQuizTrack(await findSpotifyTrackUri(songName, artistName), 0, playback);
  } catch {
    // No open Spotify, no Premium or no match: the Play button in Learn says why
  }
}

export const SPOTIFY_SONG_MODE_KEY = '@lyricsionary_quiz_song_mode';

let songModeCache = false;
export const songModeOn = async () => {
  try {
    songModeCache = JSON.parse((await AsyncStorage.getItem(SPOTIFY_SONG_MODE_KEY)) ?? 'false') === true;
  } catch {
    songModeCache = false;
  }
  return songModeCache;
};
/** The setting as last read, for code that can't wait for storage */
export const songModeOnNow = () => songModeCache;
void songModeOn();

/**
 * Where to start the song so the quizzed line isn't played: just after it, by its synced time, else
 * estimated from its place among the lines (also when LRCLIB takes longer than `lrcWaitMs`). A line that comes back (a chorus) starts from the beginning.
 */
export async function startAfterLine(song: Song, line: string, durationMs: number, lrcWaitMs?: number): Promise<number> {
  try {
    const norm = (text: string) => text.trim().toLowerCase();
    const target = norm(line);
    const lines = song.originalLyrics.split('\n');
    const contentLines = lines.map((l, i) => ({ l: norm(l), i })).filter((x) => x.l);
    const matches = contentLines.filter((x) => x.l === target);
    if (!target || matches.length !== 1) return 0;
    const index = matches[0].i;
    // A slow LRCLIB doesn't hold the song back: it starts from the estimate, and the lyrics are kept for next time
    const lyrics = getSyncedLyrics(song, durationMs);
    const lrc = lrcWaitMs === undefined ? await lyrics : await Promise.race([lyrics, sleep(lrcWaitMs).then(() => null)]);
    if (lrc) {
      const times = matchSyncedLines(lines, parseLrc(lrc));
      if (times[index] != null) {
        const end = lineEndTime(times, index, durationMs);
        return end !== null && (!durationMs || end < durationMs - 5000) ? end : 0;
      }
    }
    if (!durationMs) return 0;
    const position = contentLines.findIndex((x) => x.i === index);
    const start = ((position + 1) / contentLines.length) * durationMs;
    return start < durationMs - 5000 ? start : 0;
  } catch {
    return 0;
  }
}

/** Volume steps of a fade. Each is a request, which already takes about 100-200 ms, so steps aren't spaced out further */
const FADE_OUT_STEPS = 3;
const FADE_IN_STEPS = 4;
/** How long the song waits for LRCLIB's synced lyrics before starting from the estimated time */
export const LRC_WAIT_MS = 1200;
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const setSpotifyVolume = (percent: number) =>
  api(`/me/player/volume?volume_percent=${Math.max(0, Math.min(100, Math.round(percent)))}`, { method: 'PUT' });

/** The playing device's volume, or null when it can't be set from here (Spotify blocks that on many phones) */
async function fadableVolume(): Promise<number | null> {
  try {
    const body: any = await (await api('/me/player/devices')).json();
    const device = (body?.devices ?? []).find((d: any) => d?.is_active);
    return device && !device.is_restricted && device.supports_volume !== false && typeof device.volume_percent === 'number'
      ? device.volume_percent
      : null;
  } catch {
    return null;
  }
}

async function rampVolume(from: number, to: number, steps: number): Promise<void> {
  for (let i = 1; i <= steps; i++) await setSpotifyVolume(from + ((to - from) * i) / steps);
}

/** What Spotify is playing and its fadable volume, read together where they can be */
interface FadeStart {
  playing: SpotifyPlayback | null;
  volume: number | null;
}

/**
 * Runs `change` (switching or pausing the song) between a fade out and, when `fadeBack`, a fade in. Falls
 * back to a plain cut when nothing is playing or the device's volume can't be set, and always puts the
 * volume back.
 */
async function fadeAround(change: (fadedOut: Promise<void>) => Promise<void>, fadeBack: boolean, known?: Promise<FadeStart>): Promise<void> {
  fading++;
  try {
    // A replay's lowered volume must not be taken for the user's own (playQuizSong restores it before reading `known`)
    if (!known) await quizSongDucker.restoreNow();
    return await fadeAroundInner(change, fadeBack, known);
  } finally {
    fading--;
  }
}

async function readFadeStart(): Promise<FadeStart> {
  const playing = await getSpotifyPlayback().catch(() => null);
  return { playing, volume: playing?.isPlaying ? await fadableVolume() : null };
}

/** Fades running, so a listening replay doesn't take a mid-fade volume for the user's own */
let fading = 0;

async function fadeAroundInner(change: (fadedOut: Promise<void>) => Promise<void>, fadeBack: boolean, known?: Promise<FadeStart>): Promise<void> {
  // The change can get ready while the volume is read and faded out, as long as it waits for `fadedOut` to be heard
  const start = known ?? readFadeStart();
  const fadedOut = start.then(({ volume }) => (volume === null || volume < 5 ? undefined : rampVolume(volume, 0, FADE_OUT_STEPS))).catch(() => {});
  const changed = change(fadedOut);
  changed.catch(() => {}); // still awaited below; this only keeps an early failure from being reported as unhandled
  const { volume } = await start.catch(() => ({ volume: null }));
  if (volume === null || volume < 5) return changed;
  try {
    await changed;
    if (fadeBack) {
      await sleep(100);
      await rampVolume(0, volume, FADE_IN_STEPS);
    }
  } finally {
    // Not left silent, e.g. when the new song wasn't found
    await setSpotifyVolume(volume).catch(() => {});
  }
}

/**
 * Song mode: plays a quiz's context song from the start, fading out the one playing and the new one in
 * where the device allows. With `keepPlaying`, a song Spotify is already playing is left alone. Does
 * nothing when the setting is off or Spotify isn't connected. When Spotify is closed, has no match or
 * needs Premium, the quiz goes on without the song and Learn's header shows a "Can't play" pill saying why. While it tries, the pill says "Starting song…".
 */
export async function playQuizSong(songName: string, artistName: string, keepPlaying = false, skipPast?: { song: Song; line: string }): Promise<void> {
  let uri: string | undefined;
  try {
    if (!songName) return;
    const songMode = await songModeOn();
    if (!(await isSpotifyConnected())) {
      // Spotify isn't connected, so the song can't autoplay: the header pill says to connect it
      setQuizSongStatus({ songName, artistName, state: 'signed-out' });
      return;
    }
    if (!songMode) return;
    // Every request below waits on Spotify, so the ones that don't need each other are sent together (LYR-169)
    const track = findSpotifyTrackOnce(songName, artistName);
    track.catch(() => {});
    // A replay's lowered volume must not be read as the user's own
    await quizSongDucker.restoreNow();
    // The volume is read alongside, so the fade out can start as soon as both are in
    const volumeRead = fadableVolume();
    const playback = await getSpotifyPlayback().catch(() => null);
    if (keepPlaying && isQuizSongLoaded(playback, songName, artistName)) {
      // Back-to-back quizzes from one song: carry on instead of restarting (paused by a listening quiz)
      if (!playback?.isPlaying) await resumeSpotify().catch(() => {});
      clearQuizSongStatus();
      return;
    }
    setQuizSongStatus({ songName, artistName, state: 'starting' });
    const fadeStart = volumeRead.then((volume) => ({ playing: playback, volume: playback?.isPlaying ? volume : null }));
    await fadeAround(
      async (fadedOut) => {
        // The old song fades out while the new one is found
        const found = await track;
        uri = found.uri;
        const startMs = skipPast ? await startAfterLine(skipPast.song, skipPast.line, found.durationMs, LRC_WAIT_MS) : 0;
        await playQuizTrack(found.uri, startMs, playback, fadedOut);
        // "Playing" as soon as it plays, not once the fade in is done
        showPlaying(songName, artistName, found.uri);
      },
      true,
      fadeStart,
    );
  } catch (e) {
    // The quiz goes on without the song; the header pill says why, for the reasons the user can act on
    const kind = e instanceof SpotifyError ? e.kind : null;
    if (kind === 'no-device' || kind === 'not-found' || kind === 'premium' || kind === 'signed-out') setQuizSongStatus({ songName, artistName, state: kind, uri });
    else clearQuizSongStatus();
  }
}

/**
 * Song mode: gets the next quiz's song ready while the current answer shows (its Spotify track and
 * synced lyrics), so playQuizSong only has to switch to it. Never throws.
 */
export async function prepareQuizSong(songName: string, artistName: string, skipPast?: { song: Song; line: string }): Promise<void> {
  try {
    if (!songName || !(await songModeOn()) || !(await isSpotifyConnected())) return;
    const found = await findSpotifyTrackOnce(songName, artistName);
    if (skipPast) await startAfterLine(skipPast.song, skipPast.line, found.durationMs);
  } catch {
    // playQuizSong tries again and says why
  }
}

/** The pill stays on "Playing" until the review ends or another song starts */
function showPlaying(songName: string, artistName: string, uri?: string) {
  if (getQuizSongStatus()?.state !== 'starting') return clearQuizSongStatus();
  setQuizSongStatus({ songName, artistName, uri, state: 'playing' });
}

/** The pill goes, unless it's showing "Playing" */
function clearQuizSongStatus() {
  if (getQuizSongStatus()?.state !== 'playing') setQuizSongStatus(null);
}

/**
 * The pill's Open Spotify & play: opens the song in the Spotify app on this phone, and once the user
 * comes back (Spotify is then a device), starts it from the start. Resolves true when it plays.
 */
export async function openSpotifyAndPlayQuizSong(): Promise<boolean> {
  const status = getQuizSongStatus();
  if (!status) return false;
  const { songName, artistName } = status;
  try {
    const uri = status.uri ?? (await findSpotifyTrack(songName, artistName)).uri;
    setQuizSongStatus({ songName, artistName, uri, state: 'opening' });
    await openSpotifyTrack(uri);
    await waitForAppActive();
    // Spotify can take a moment to show up as a device after it opens
    for (let i = 0; i < 4; i++) {
      try {
        // Opening the song in Spotify already starts it: don't restart it
        const playing = isQuizSongPlaying(await getSpotifyPlayback().catch(() => null), songName, artistName);
        if (!playing || (await spotifyOnComputer())) await playSpotifyTrack(uri, 0);
        setQuizSongStatus({ songName, artistName, uri, state: 'playing' });
        return true;
      } catch (e) {
        if (!(e instanceof SpotifyError) || e.kind !== 'no-device') throw e;
        await sleep(1500);
      }
    }
    throw new SpotifyError('no-device', 'Start Spotify on a device first.');
  } catch (e) {
    const kind = e instanceof SpotifyError && (e.kind === 'not-found' || e.kind === 'premium') ? e.kind : 'no-device';
    setQuizSongStatus({ songName, artistName, uri: status.uri, state: kind });
    return false;
  }
}

/** Resolves once Lyricsionary is in front again (right away on the web, which doesn't leave) */
function waitForAppActive(): Promise<void> {
  if (Platform.OS === 'web') return sleep(3000);
  return new Promise((resolve) => {
    let left = AppState.currentState !== 'active';
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') left = true;
      else if (left) {
        sub.remove();
        resolve();
      }
    });
    // Spotify may not have opened over the app (e.g. it was already in front on another screen)
    setTimeout(() => {
      if (!left && AppState.currentState === 'active') {
        sub.remove();
        resolve();
      }
    }, 4000);
  });
}

/** The pill's Search on Spotify, for a song Spotify found no match for */
export async function searchSpotifyForSong(songName: string, artistName: string): Promise<void> {
  const q = `${songName} ${artistName}`.trim();
  if (Platform.OS === 'web') {
    window.open(`https://open.spotify.com/search/${encodeURIComponent(q)}`, '_blank');
    return;
  }
  try {
    await Linking.openURL(`spotify:search:${encodeURIComponent(q)}`);
  } catch {
    await Linking.openURL(`https://open.spotify.com/search/${encodeURIComponent(q)}`);
  }
}

const quizSongDucker = createVolumeDucker({
  getVolume: async () => {
    if (fading || !(await songModeOn()) || !(await isSpotifyConnected())) return null;
    if (!(await getSpotifyPlayback().catch(() => null))?.isPlaying) return null;
    return fadableVolume();
  },
  setVolume: (percent) => setSpotifyVolume(percent),
});

/**
 * Song mode on the web: a listening quiz's recording played again while the song plays lowers Spotify's
 * volume (on the Spotify desktop app or web player) instead of talking over it. Phones keep the pause the
 * quiz starts with, as Spotify won't let most phones' volume be set from here. Never throws.
 */
export function duckQuizSong(): void {
  if (Platform.OS !== 'web') return;
  void quizSongDucker.duck();
}

/** Puts Spotify's volume back once the replayed recording ends (a moment later, in case of another replay) */
export function unduckQuizSong(): void {
  void quizSongDucker.restore();
}

/** Puts Spotify's volume back right away, e.g. when the quiz goes */
export function restoreQuizSongVolume(): void {
  void quizSongDucker.restoreNow();
}

/** Song mode: fades the song out and stops it so it doesn't talk over a listening quiz's recording */
export async function pauseQuizSong(): Promise<void> {
  try {
    if (!(await songModeOn()) || !(await isSpotifyConnected())) return;
    if ((await getSpotifyPlayback())?.isPlaying)
      await fadeAround(async (fadedOut) => {
        await fadedOut;
        await pauseSpotify();
      }, false);
  } catch {
    // Nothing playing or no Spotify: nothing to pause
  }
}
