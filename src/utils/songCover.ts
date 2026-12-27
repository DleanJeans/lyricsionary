import type { CoverArt, Song } from '../types';
import { isSameTrack, sameTitle } from './syncedLyrics';

/** A cover to pick from, with what it's the cover of */
export interface CoverOption extends CoverArt {
  title: string;
  artist: string;
  album: string;
}

/** What was found for a song by itself, kept on this device so it's looked up once (LYR-550) */
export interface CoverEntry {
  /** The title and artist it was looked up by; another one is looked up again */
  of: string;
  art: CoverArt | null;
  /** Spotify was asked too, so connecting it later doesn't ask again */
  triedSpotify: boolean;
}

type Named = Pick<Song, 'songName' | 'artistName'>;

export const coverKeyOf = (song: Named) => `${song.songName}\n${song.artistName ?? ''}`;

/** Spotify's search results as covers: the middle size, about 300px */
export function spotifyCoverOptions(tracks: any[]): CoverOption[] {
  return tracks.flatMap((track) => {
    const images: any[] = track?.album?.images ?? [];
    const image = images.find((i) => i?.width && i.width <= 320 && i.width >= 200) ?? images[0];
    if (!track?.uri || !image?.url) return [];
    return [{
      url: image.url,
      link: track.uri,
      source: 'spotify' as const,
      title: track.name ?? '',
      artist: (track.artists ?? []).map((a: { name: string }) => a.name).join(', '),
      album: track.album.name ?? '',
    }];
  });
}

/** iTunes search results as covers, asked for at 300px instead of the 100px listed */
export function itunesCoverOptions(results: any[]): CoverOption[] {
  return results.flatMap((r) => {
    if (!r?.artworkUrl100 || !r.trackViewUrl) return [];
    return [{
      url: String(r.artworkUrl100).replace(/\d+x\d+bb/, '300x300bb'),
      link: String(r.trackViewUrl),
      source: 'itunes' as const,
      title: r.trackName ?? '',
      artist: r.artistName ?? '',
      album: r.collectionName ?? '',
    }];
  });
}

/**
 * The cover to show by itself: only of a track with the song's title and artist, as a search can answer
 * with another song. A song with no artist gets none. A live recording's only when there's no other.
 */
export function matchingCover(options: CoverOption[], song: Named): CoverArt | null {
  if (!song.artistName?.trim()) return null;
  const matches = options.filter((o) => sameTitle(song.songName, o.title) && isSameTrack(song.songName, song.artistName, o.title, o.artist));
  const found = matches.find((o) => !/\b(live|concert|unplugged)\b/i.test(`${o.title} ${o.album}`)) ?? matches[0];
  return found ? { url: found.url, link: found.link, source: found.source } : null;
}

/** Whether a song still has something to ask a service */
export function needsCoverLookup(song: Song, entry: CoverEntry | undefined, spotify: boolean): boolean {
  if (song.coverPick) return false;
  if (!entry || entry.of !== coverKeyOf(song)) return true;
  return spotify && !entry.triedSpotify && entry.art?.source !== 'spotify';
}

/** The cover a card shows: null for none, undefined while it's still to be found */
export function shownCover(song: Song, entry: CoverEntry | undefined): CoverArt | null | undefined {
  if (song.coverPick) return song.coverPick === 'none' ? null : song.coverPick;
  return entry && entry.of === coverKeyOf(song) ? entry.art : undefined;
}
