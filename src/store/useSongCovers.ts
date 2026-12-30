import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { searchItunesCovers, searchSpotifyCovers } from '../services/coverSearch';
import { isSpotifyConnected } from '../services/spotify';
import type { Song } from '../types';
import { coverKeyOf, matchingCover, needsCoverLookup, type CoverEntry } from '../utils/songCover';

export const SONG_COVERS_KEY = '@lyricsionary_song_covers';

interface SongCoversState {
  /** By song id */
  entries: Record<string, CoverEntry>;
  /** Songs whose lookup couldn't be asked, by their title and artist: not tried again until the app restarts */
  failed: Record<string, string>;
  /** Looks up these songs' covers, one at a time; a later call's songs replace the ones still waiting */
  find: (songs: Song[]) => void;
  /** Looks up one more song's cover first, keeping the ones waiting */
  findOne: (song: Song) => void;
}

let waiting: Song[] = [];
/** Asked for one at a time, so a list's `find` doesn't drop them */
let first: Song[] = [];
let working = false;
let loaded: Promise<void> | null = null;
/** Lookups made this run, so one that didn't settle isn't asked again and again */
const asked = new Set<string>();

export const useSongCovers = create<SongCoversState>((set, get) => {
  const load = () =>
    (loaded ??= AsyncStorage.getItem(SONG_COVERS_KEY)
      .then((raw) => set({ entries: { ...JSON.parse(raw ?? '{}'), ...get().entries } }))
      .catch(() => {}));

  const lookUp = async (song: Song, spotify: boolean) => {
    const of = coverKeyOf(song);
    const before = get().entries[song.id]?.of === of ? get().entries[song.id] : undefined;
    const query = `${song.songName} ${song.artistName ?? ''}`.trim();
    let art = before?.art ?? null;
    let triedSpotify = before?.triedSpotify ?? false;
    // With no artist nothing can be matched, so nothing is asked
    if (song.artistName?.trim()) {
      let found = null;
      if (spotify) {
        try {
          found = matchingCover(await searchSpotifyCovers(query), song);
          triedSpotify = true;
        } catch {
          // Spotify is busy, or this account isn't one its app allows: iTunes is asked
        }
      }
      art = found ?? (before ? art : matchingCover(await searchItunesCovers(query), song));
    }
    set((s) => ({ entries: { ...s.entries, [song.id]: { of, art, triedSpotify } } }));
    await AsyncStorage.setItem(SONG_COVERS_KEY, JSON.stringify(get().entries));
  };

  const work = async () => {
    if (working) return;
    working = true;
    try {
      await load();
      while (first.length || waiting.length) {
        const spotify = await isSpotifyConnected().catch(() => false);
        const song = first.shift() ?? waiting.shift();
        if (!song || !needsCoverLookup(song, get().entries[song.id], spotify)) continue;
        const key = `${song.id}\n${coverKeyOf(song)}\n${spotify}`;
        if (asked.has(key)) continue;
        asked.add(key);
        try {
          await lookUp(song, spotify);
        } catch {
          set((s) => ({ failed: { ...s.failed, [song.id]: coverKeyOf(song) } }));
        }
      }
    } finally {
      working = false;
    }
  };

  return {
    entries: {},
    failed: {},
    find: (songs) => {
      waiting = [...songs];
      void work();
    },
    findOne: (song) => {
      first.push(song);
      void work();
    },
  };
});
