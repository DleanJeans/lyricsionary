import { GOOGLE_SEARCH_URL } from '../constants/urls';

export function lyricsSearchQuery(songName: string, artistName: string, romanized = false): string {
  return [songName.trim(), artistName.trim(), romanized ? 'romanized' : '', 'lyrics'].filter(Boolean).join(' ');
}

// In the app's Web screen Google needs igu=1 to load in a frame; a browser tab gets the plain search
export function lyricsSearchUrl(query: string, inNewTab: boolean): string {
  const q = encodeURIComponent(query);
  return inNewTab ? `https://www.google.com/search?q=${q}` : `${GOOGLE_SEARCH_URL}&q=${q}`;
}

