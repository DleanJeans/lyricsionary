import { Platform } from 'react-native';
import { itunesCoverOptions, spotifyCoverOptions, type CoverOption } from '../utils/songCover';
import { searchSpotifyTracks } from './spotify';

/** Apple allows about 20 searches a minute */
export const ITUNES_GAP_MS = 3100;
let itunesFree = 0;

/** The web asks by a script tag (JSONP), as Apple's Search API offers: its answers aren't promised to pass CORS */
function jsonp(url: string): Promise<any> {
  return new Promise((resolve, reject) => {
    const name = `lyricsionaryItunes${Date.now()}${Math.floor(Math.random() * 1e6)}`;
    const script = document.createElement('script');
    const done = (settle: () => void) => {
      clearTimeout(timer);
      delete (window as any)[name];
      script.remove();
      settle();
    };
    const timer = setTimeout(() => done(() => reject(new Error("iTunes didn't respond."))), 10000);
    (window as any)[name] = (body: any) => done(() => resolve(body));
    script.onerror = () => done(() => reject(new Error("iTunes didn't respond.")));
    script.src = `${url}&callback=${name}`;
    document.head.appendChild(script);
  });
}

export async function searchItunesCovers(query: string): Promise<CoverOption[]> {
  const wait = itunesFree - Date.now();
  itunesFree = Math.max(Date.now(), itunesFree) + ITUNES_GAP_MS;
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
  const url = `https://itunes.apple.com/search?media=music&entity=song&limit=10&term=${encodeURIComponent(query)}`;
  let body: any;
  if (Platform.OS === 'web') body = await jsonp(url);
  else {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`iTunes didn't respond (${response.status}).`);
    body = await response.json();
  }
  return itunesCoverOptions(body?.results ?? []);
}

export const searchSpotifyCovers = async (query: string) => spotifyCoverOptions(await searchSpotifyTracks(query));
