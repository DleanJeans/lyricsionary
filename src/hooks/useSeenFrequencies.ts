import { useMemo } from 'react';
import { useSnippets } from '../store/useSnippets';
import { makeIgnoredWordChecker, useStore, type IgnoredWord } from '../store/useStore';
import type { Snippet, Song, TextSource } from '../types';
import { snippetTexts } from '../utils/bookFrequency';
import { countWordOccurrences, mergeFrequencies, rankSavedWords, type WordFrequency } from '../utils/wordFrequency';
import { useBookFrequencies } from './useBookFrequencies';

// Kept for every screen showing them: a ranking's places are remembered by the list itself
let snippetRanking: { snippets: Snippet[]; ignored: IgnoredWord[]; list: WordFrequency[] } | null = null;
let allRanking: { parts: WordFrequency[][]; list: WordFrequency[] } | null = null;

function rankSnippets(snippets: Snippet[], ignored: IgnoredWord[]): WordFrequency[] {
  if (snippetRanking?.snippets !== snippets || snippetRanking.ignored !== ignored) {
    snippetRanking = { snippets, ignored, list: countWordOccurrences(snippetTexts(snippets), makeIgnoredWordChecker(ignored)) };
  }
  return snippetRanking.list;
}

function rankAll(parts: WordFrequency[][]): WordFrequency[] {
  if (!allRanking || parts.some((p, i) => p !== allRanking!.parts[i])) allRanking = { parts, list: mergeFrequencies(parts) };
  return allRanking.list;
}

/**
 * The words of a source's texts by how often they come up (Words' Seen and Unsaved, and the Top #n pill):
 * songs by song, books by chapter (LYR-313), snippets by snippet, and All the three added up. Null while not
 * asked for, or while the books' words are still being counted
 */
export function useSeenFrequencies(source: TextSource, enabled: boolean): WordFrequency[] | null {
  const songs = useStore((s) => s.songs);
  const ignored = useStore((s) => s.ignoredWords);
  const snippets = useSnippets((s) => s.snippets);
  const books = useBookFrequencies(enabled && (source === 'books' || source === 'all'));
  return useMemo(() => {
    if (!enabled) return null;
    if (source === 'books') return books;
    if (source === 'snippets') return rankSnippets(snippets, ignored);
    const fromSongs = rankSavedWords(songs, ignored, makeIgnoredWordChecker);
    if (source === 'songs') return fromSongs;
    return books && rankAll([fromSongs, books, rankSnippets(snippets, ignored)]);
  }, [enabled, source, songs, ignored, snippets, books]);
}
