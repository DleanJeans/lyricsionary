import type { Song, WordEntry } from '../types';
import { lyricsToLearn } from './ignoredLines';
import { makeKnownListChecker, type KnownLists } from './knownList';
import { countKnownWords } from './wordFrequency';
import { songWordIndex } from './lyricGaps';

/**
 * Finds a song's saved words (in its lyrics, or saved from it) and how many of its other words are on the
 * known list, as the song's card in Songs counts them
 */
export function songSavedWords(songs: Song[], words: WordEntry[], knownLists: KnownLists) {
  const byId = new Map(songs.map((s) => [s.id, s]));
  const isListed = makeKnownListChecker(knownLists);
  const indexes = new Map<string, Map<string, WordEntry>>();
  return (songId: string): { ids: ReadonlySet<string>; listed: number } => {
    const ids = new Set(words.filter((w) => w.contexts?.some((c) => c.songId === songId)).map((w) => w.id));
    const song = byId.get(songId);
    if (!song) return { ids, listed: 0 };
    const key = (song.originalLanguages ?? []).join('\u0000');
    let index = indexes.get(key);
    if (!index) indexes.set(key, (index = songWordIndex(words, song.originalLanguages)));
    const saved = index;
    const listed = new Set<string>();
    const language = song.originalLanguages?.[0] || 'unknown';
    countKnownWords(lyricsToLearn(song), (word) => {
      const entry = saved.get(word.toLowerCase());
      if (entry) ids.add(entry.id);
      else if (isListed(word, language)) listed.add(word.toLowerCase());
      return !!entry;
    }, song.originalLanguages);
    return { ids, listed: listed.size };
  };
}
