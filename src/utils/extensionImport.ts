// Songs sent from the browser extension (extension/ in the repo). Its popup runs the Web screen's own
// scrapers on the page the user is viewing, and app-bridge.js posts the scraper's message into the web app
import { cleanGeniusLyrics } from './cleanLyrics';
import { GeniusVersion, splitGeniusVersions, translationLanguageOf } from './geniusVersions';

export const APP_SOURCE = 'lyricsionary-app';
export const EXTENSION_SOURCE = 'lyricsionary-extension';

/** The scraper's message, as the Web screen gets it: { type: 'lyrics', text, title, languageCode, ... } plus the page's url */
export interface ExtensionImport {
  type: 'lyrics';
  text: string;
  title?: string;
  url?: string;
  languageCode?: string;
  translation?: string;
  translationLanguage?: string;
  geniusVersions?: GeniusVersion[];
}

/** The song in an import message from app-bridge.js, or null for any other message */
export function importFromMessage(data: unknown): ExtensionImport | null {
  if (!data || typeof data !== 'object') return null;
  const { source, type, payload } = data as {
    source?: unknown;
    type?: unknown;
    payload?: any;
  };
  if (source !== EXTENSION_SOURCE || type !== 'import' || !payload || payload.type !== 'lyrics') return null;
  if (typeof payload.text !== 'string') return null;
  if (!payload.text.trim() && !(typeof payload.translation === 'string' && payload.translation.trim())) return null;
  return payload as ExtensionImport;
}

const SITE_SUFFIX =
  /\s*[|–—-]\s*(genius lyrics|genius|musixmatch|letras\.mus\.br|letras\.com|letras|lyricstranslate\.com|lyricstranslate|lyricsify|paroles-musique\.com|songlyrics\.com|songlyrics|lyrics\.com)\s*$/i;

/**
 * The song and artist from a lyrics page's title, best effort (the user can fix them in the Editor):
 * "Aimer – 残響散歌 Lyrics | Genius Lyrics", "Artist - Song lyrics + English translation" (LyricsTranslate),
 * "Song - Artist - LETRAS.MUS.BR", "Song Lyrics by Artist"
 */
export function songFromPageTitle(
  title: string,
  url = '',
): {
  songName: string;
  artistName: string;
} {
  const none = {
    songName: '',
    artistName: '',
  };
  if (!title || /google\./i.test(url)) return none;
  let t = title.trim();
  for (let i = 0; i < 2; i++) t = t.replace(SITE_SUFFIX, '');
  const by = t.match(/^(.+?)\s+lyrics\s+by\s+(.+)$/i);
  if (by)
    return {
      songName: by[1].trim(),
      artistName: by[2].trim(),
    };
  // "lyrics", "lyrics + English translation", "Lyrics & Translation", "(tradução)" and the like
  t = t
    .replace(/\s+(lyrics|letra|paroles|songtext)\b.*$/i, '')
    .replace(/\s*\((tradução|traducción|translation|traduction)\)/i, '')
    .trim();
  const parts = t.split(/\s+[–—-]\s+/);
  if (parts.length < 2)
    return {
      ...none,
      songName: t,
    };
  const [first, ...rest] = parts;
  const second = rest.join(' - ');
  // Letras puts the song first
  if (/letras\./i.test(url))
    return {
      songName: first.trim(),
      artistName: second.trim(),
    };
  return {
    songName: second.trim(),
    artistName: first.trim(),
  };
}

/**
 * The song and artist for a song sent from the extension. A page that names neither (a Google search)
 * keeps the form's: when the form has no lyrics yet, or the page's title mentions its song
 */
export function namesForImport(
  imported: { songName: string; artistName: string },
  form: { songName: string; artistName: string; lyrics: string },
  pageTitle: string,
): { songName: string; artistName: string } {
  if (imported.songName || imported.artistName) return imported;
  const song = form.songName.trim().toLowerCase();
  if (!form.lyrics.trim() || (song && pageTitle.toLowerCase().includes(song)))
    return { songName: form.songName, artistName: form.artistName };
  return imported;
}

/**
 * Whether the languages picked in the form go with a song sent from the extension: the page is about the
 * form's song (it names no other), or the form has no song or lyrics yet, only the pick
 */
export function keepsFormLanguages(
  imported: { songName: string; artistName: string },
  form: { songName: string; artistName: string; lyrics: string },
  pageTitle: string,
): boolean {
  const song = form.songName.trim().toLowerCase();
  if (song && `${pageTitle}\n${imported.songName}`.toLowerCase().includes(song)) return true;
  if (form.lyrics.trim()) return false;
  return (!imported.songName && !imported.artistName) || (!song && !form.artistName.trim());
}

/** The original tab a lyrics search was started from, so what the extension reads goes back there */
export interface LyricsRequest {
  songId?: string;
  /** The other version it was for, or undefined for the main original */
  extraId?: string;
}

/**
 * The version of the open song (0 is the main original) that lyrics searched for from it fill in: the one
 * the search was for, or a new version when that one is gone or was filled meanwhile. Null when they start
 * a new song: not asked for from this song, or a new form with nothing in it but names and languages
 */
export function versionForImport(
  request: LyricsRequest | null,
  form: { songId?: string; lyrics: string; extras: { id: string; lyrics: string }[]; hasTranslations: boolean },
): number | null {
  if (!request || request.songId !== form.songId) return null;
  if (!form.songId && !form.lyrics.trim() && !form.extras.length && !form.hasTranslations) return null;
  if (!request.extraId) return form.lyrics.trim() ? form.extras.length + 1 : 0;
  const index = form.extras.findIndex((e) => e.id === request.extraId);
  return index >= 0 && !form.extras[index].lyrics.trim() ? index + 1 : form.extras.length + 1;
}

/** The Editor's params for an import: a new song, filled in as the Web screen's Get lyrics would */
export function editorParamsFromImport(data: ExtensionImport) {
  const url = data.url ?? '';
  const isGenius = /genius\.com/i.test(url);
  const newSong = songFromPageTitle(data.title ?? '', url);
  const common = {
    scrapedNewSong: newSong,
    scrapedTargetTab: 0,
  };

  // Genius's other versions come along; one the extension couldn't read (captcha) is left out
  const versions = (data.geniusVersions ?? []).filter((v) => v && typeof v.url === 'string');
  if (isGenius && versions.length && data.text) {
    // On a translation's page with an original Genius didn't let through, the page's own version stands in for it
    const originalMissing = !versions.some((v) => v.isOriginal && v.text);
    const usable = originalMissing
      ? versions.map((v, i) => ({
          ...v,
          isOriginal: i === 0,
        }))
      : versions;
    const { original, translations } = splitGeniusVersions(usable);
    return {
      ...common,
      scrapedLyrics: cleanGeniusLyrics((original.text ?? data.text).trim()),
      scrapedSourceUrl: original.url,
      scrapedPageTitle: original.title ?? data.title ?? '',
      scrapedLanguageCode: translationLanguageOf(original) ?? original.language,
      scrapedTranslations: translations.map((t) => ({
        ...t,
        lyrics: cleanGeniusLyrics(t.lyrics.trim()),
      })),
    };
  }

  const translation = typeof data.translation === 'string' ? data.translation.trim() : '';
  // A translation page with no original (LyricsTranslate) still gives the Editor lyrics, in the Latin alphabet or not
  let lyrics = data.text.trim() || translation;
  if (isGenius) lyrics = cleanGeniusLyrics(lyrics);
  const hasBoth = !!data.text.trim() && !!translation;
  return {
    ...common,
    scrapedLyrics: lyrics,
    scrapedSourceUrl: url,
    scrapedPageTitle: data.title ?? '',
    scrapedLanguageCode: data.text.trim() ? (data.languageCode ?? '') : '',
    scrapedTranslations: hasBoth
      ? [
          {
            language: data.translationLanguage ?? '',
            lyrics: translation,
            url,
            title: data.title ?? '',
          },
        ]
      : undefined,
  };
}
