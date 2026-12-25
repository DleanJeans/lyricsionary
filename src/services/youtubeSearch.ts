import type { Song } from '../types';
import { isoDurationMs, plainTitle } from '../utils/youtube';
import { firebaseConfig } from './firebaseConfig';

/**
 * Finding a song's video through YouTube's Data API. The whole app shares 100 searches a day, so a song is
 * searched once per run and only in the Pick a video dialog. It uses the Firebase project's web key, which
 * needs "YouTube Data API v3" turned on for it (docs/music-sources.md); until then, and once the day's
 * searches are used up, the search answers null and a link is pasted instead.
 */

const API = 'https://www.googleapis.com/youtube/v3';

export interface YouTubeVideo {
  id: string;
  title: string;
  channel: string;
  thumbnail: string;
  durationMs: number;
}

const searches = new Map<string, Promise<YouTubeVideo[] | null>>();

async function get(path: string, params: Record<string, string>): Promise<any> {
  const response = await fetch(`${API}/${path}?${new URLSearchParams({ ...params, key: firebaseConfig.apiKey })}`);
  if (!response.ok) throw new Error(`YouTube ${response.status}`);
  return response.json();
}

async function search(query: string): Promise<YouTubeVideo[]> {
  const found = await get('search', { part: 'snippet', type: 'video', videoEmbeddable: 'true', maxResults: '6', q: query });
  const items: any[] = (found.items ?? []).filter((item: any) => item?.id?.videoId);
  if (!items.length) return [];
  const details = await get('videos', { part: 'contentDetails', id: items.map((item) => item.id.videoId).join(',') });
  const lengths = new Map<string, string>((details.items ?? []).map((item: any) => [item.id, item.contentDetails?.duration ?? '']));
  return items.map((item) => ({
    id: item.id.videoId,
    title: plainTitle(item.snippet?.title ?? ''),
    channel: plainTitle(item.snippet?.channelTitle ?? '').replace(/\s+-\s+Topic$/, ''),
    thumbnail: item.snippet?.thumbnails?.medium?.url ?? '',
    durationMs: isoDurationMs(lengths.get(item.id.videoId) ?? ''),
  }));
}

/** Videos that could be the song's, or null when YouTube can't be searched from the app */
export function searchYouTube(song: Pick<Song, 'songName' | 'artistName'>): Promise<YouTubeVideo[] | null> {
  const query = youTubeQuery(song);
  let found = searches.get(query);
  if (!found) {
    found = search(query).catch(() => {
      searches.delete(query);
      return null;
    });
    searches.set(query, found);
  }
  return found;
}

export const youTubeQuery = (song: Pick<Song, 'songName' | 'artistName'>) => `${song.artistName ?? ''} ${song.songName}`.trim();

/** YouTube's own search page for the song, to copy a link from */
export const youTubeSearchUrl = (song: Pick<Song, 'songName' | 'artistName'>) =>
  `https://www.youtube.com/results?search_query=${encodeURIComponent(youTubeQuery(song))}`;
