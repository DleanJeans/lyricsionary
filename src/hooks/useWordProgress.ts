import { useMemo } from 'react';
import { removeStressMarks } from '../languages/russian';
import { getLanguageNameFromCode } from '../constants/languages';
import { makeIgnoredWordChecker, type IgnoredWord } from '../store/useStore';
import { Song, WordEntry } from '../types';
import { buildKnownGermanWords, getCompoundParts } from '../languages/german/compounds';
import { isGermanLanguage } from '../languages/german';
import { phraseStartsOf } from '../utils/cjkWords';
import { spellingsOf } from '../utils/wordForms';
import { lyricsToLearn } from '../utils/ignoredLines';
import { countKnownWords, countWords } from '../utils/wordFrequency';
import { makeKnownListChecker, type KnownLists } from '../utils/knownList';
import { automaticIgnoresVersion, isKnownLanguageLine, isKnownPart } from '../utils/automaticIgnores';
import { changedSpellings, SongWordCache } from '../utils/songWordCache';
import { useStoreWhileShown, useWordsLater } from './useStoreWhileShown';

export interface WordProgress {
  known: number;
  total: number;
  percent: number;
  /** Different words not known yet, each counted once however often the song repeats it */
  newWords: number;
  /** e.g. "12/40 words (30%)" */
  label: string;
}

/**
 * The saved words, kept the same until a word is saved, removed, respelled or saved from another
 * song. Which words are known is all progress needs, so answering a quiz, which changes just a word's
 * level, doesn't count every song's words again. Read levels from the store's words, not these.
 * They follow the store a render behind, so a save or merge shows first and every song's progress is
 * counted again after it.
 */
export function useKnownWords(): WordEntry[] {
  return knownWordsOf(useWordsLater());
}

// Shared by every screen and hook, so Learn's progress and next line don't each read every word again
let keptKnownWords: WordEntry[] | null = null;

// What makes a word known where. The store makes a new object of a word that changes, so only that one is read again
const knownKeys = new WeakMap<WordEntry, string>();
function knownKeyOf(entry: WordEntry): string {
  let key = knownKeys.get(entry);
  if (key === undefined) {
    key = [entry.id, entry.language, ...spellingsOf(entry), ...(entry.contexts ?? []).map((c) => c.songId ?? '')].join('\u0001');
    knownKeys.set(entry, key);
  }
  return key;
}

/** The last words given back, while the ones asked about are known by the same words in the same songs */
export function knownWordsOf(words: WordEntry[]): WordEntry[] {
  const kept = keptKnownWords;
  if (kept === words) return words;
  if (kept?.length === words.length && words.every((entry, i) => entry === kept[i] || knownKeyOf(entry) === knownKeyOf(kept[i]))) return kept;
  return (keptKnownWords = words);
}

/**
 * Makes a checker for whether a song's word is known (saved, ignored or a compound of saved words),
 * with the first words of the known phrases (phraseStartsOf) to look for phrases from
 */
type KnownWordChecker = ((song: Song) => (word: string) => boolean) & {
  phraseStarts: Set<string>;
  knownSpellings: Set<string>;
  /** Names and words of a known language the user unignored */
  keptSpellings: Set<string>;
  automatic: number;
  compoundSplits: Record<string, string[]>;
};

function useKnownWordChecker(): KnownWordChecker {
  const words = useKnownWords();
  const ignoredWords = useStoreWhileShown((s) => s.ignoredWords);
  const compoundSplits = useStoreWhileShown((s) => s.compoundSplits);
  const knownLists = useStoreWhileShown((s) => s.knownLists);
  return useMemo(() => knownWordChecker(words, ignoredWords, compoundSplits, knownLists), [words, ignoredWords, compoundSplits, knownLists]);
}

// The last few checkers made, so hooks reading the same words share one
let checkers: { words: WordEntry[]; ignoredWords: IgnoredWord[]; compoundSplits: Record<string, string[]>; knownLists: KnownLists; checker: KnownWordChecker }[] = [];

function knownWordChecker(words: WordEntry[], ignoredWords: IgnoredWord[], compoundSplits: Record<string, string[]>, knownLists: KnownLists): KnownWordChecker {
  const made = checkers.find((c) => c.words === words && c.ignoredWords === ignoredWords && c.compoundSplits === compoundSplits && c.knownLists === knownLists);
  if (made) return made.checker;

  // Saved words keyed by "language\u0000word", with language names normalized like LearnScreen, and
  // by word alone for songs with no language, which Learn matches against saved words in any language
  const savedWordKeys = new Set<string>();
  const savedWordsAnyLanguage = new Set<string>();
  for (const entry of words) {
    const language = (getLanguageNameFromCode(entry.language) ?? entry.language).toLowerCase();
    // A Russian word saved with its stress mark, like любо́вь, is the lyrics' любовь; a merged form is known too
    for (const spelling of spellingsOf(entry)) {
      const word = removeStressMarks(spelling.toLowerCase());
      savedWordKeys.add(`${language}\u0000${word}`);
      savedWordsAnyLanguage.add(word);
    }
  }

  // Whether a German compound splits into saved words, like Learn shows it, e.g. Liebesbrief once
  // Liebe and Brief are saved; cached per word since every song's lyrics are checked
  const knownGermanWords = buildKnownGermanWords(words);
  const compoundCache = new Map<string, boolean>();
  const isKnownCompound = (word: string) => {
    const lower = word.toLowerCase();
    let known = compoundCache.get(lower);
    if (known === undefined) {
      const parts = getCompoundParts(word, compoundSplits, knownGermanWords);
      known = !!parts && parts.every((part) => knownGermanWords.has(part.lemma));
      compoundCache.set(lower, known);
    }
    return known;
  };

  const isIgnored = makeIgnoredWordChecker(ignoredWords);
  // Words on the known list (marked known from a vocabulary test) are known without being saved
  const isListed = makeKnownListChecker(knownLists);
  const phraseStarts = phraseStartsOf([...savedWordsAnyLanguage, ...ignoredWords.filter((w) => !w.kept).map((w) => w.word)]);
  const check = (song: Song) => {
    const languages = (song.originalLanguages ?? []).map((l) => (getLanguageNameFromCode(l) ?? l).toLowerCase());
    const ignoreLanguage = song.originalLanguages?.[0] || 'unknown';
    const isGermanSong = isGermanLanguage(song.originalLanguages);
    const place = { languages: song.originalLanguages };
    // A song that starts in a language the user knows: its other language's words are the ones to learn
    const learned = isKnownPart(ignoreLanguage, song.originalLanguages) ? song.originalLanguages!.find((l) => !isKnownPart(l, song.originalLanguages)) : undefined;
    return (word: string) => {
      const lower = word.toLowerCase();
      return (
        (languages.length === 0
          ? savedWordsAnyLanguage.has(lower)
          : languages.some((language) => savedWordKeys.has(`${language}\u0000${lower}`))) ||
        (learned ? isIgnored(word, learned, { languages: [learned] }) : isIgnored(word, ignoreLanguage, place)) ||
        isListed(word, ignoreLanguage) ||
        (isGermanSong && isKnownCompound(word))
      );
    };
  };
  // Every spelling known in any language, to tell which words a change made known or not
  const knownSpellings = new Set(savedWordsAnyLanguage);
  const keptSpellings = new Set<string>();
  for (const ignored of ignoredWords) (ignored.kept ? keptSpellings : knownSpellings).add(ignored.word.toLowerCase());
  for (const list of Object.values(knownLists)) for (const word of list) knownSpellings.add(word);
  const checker = Object.assign(check, { phraseStarts, knownSpellings, keptSpellings, automatic: automaticIgnoresVersion(), compoundSplits });
  checkers = [{ words, ignoredWords, compoundSplits, knownLists, checker }, ...checkers].slice(0, 3);
  return checker;
}

// Each song's progress, counted again only for the songs with a word that was saved, removed or
// ignored since, so opening a song, which updates just its open count, or ignoring a word doesn't
// count every song's words again. Shared by Learn, the Library and Songs, so a song counted in one is
// there in the others
let progressCache: { checker: KnownWordChecker; bySong: SongWordCache<WordProgress> } | null = null;

function songProgressFor(checker: KnownWordChecker): SongWordCache<WordProgress> {
  if (progressCache?.checker !== checker) {
    const before = progressCache;
    const bySong = before?.checker.compoundSplits === checker.compoundSplits && before.checker.automatic === checker.automatic ? before.bySong : new SongWordCache<WordProgress>();
    if (before) {
      bySong.forget(changedSpellings(before.checker.knownSpellings, checker.knownSpellings));
      bySong.forget(changedSpellings(before.checker.keptSpellings, checker.keptSpellings));
    }
    progressCache = { checker, bySong };
  }
  return progressCache.bySong;
}

/**
 * How many of each song's words are known (saved or ignored), by song id. Computed once per change
 * to the songs or known words, not on every render (typing in a search box re-renders a list).
 */
export function useWordProgress(songs: Song[]): Map<string, WordProgress> {
  const knownChecker = useKnownWordChecker();
  return useMemo(() => {
    const bySong = songProgressFor(knownChecker);
    const progress = new Map<string, WordProgress>();
    for (const song of songs) {
      const songProgress = bySong.count(song, (asking) => {
        const lyrics = lyricsToLearn(song);
        const total = countWords(lyrics);
        const unknown = new Set<string>();
        const isKnown = knownChecker(song);
        // Lines all in a language the user knows, e.g. English ones in German lyrics, have nothing to learn
        const isKnownLine = (line: string) => isKnownLanguageLine(line, song.originalLanguages);
        const known = countWords(lyrics.split('\n').filter(isKnownLine).join('\n')) + countKnownWords(
          lyrics.split('\n').filter((line) => !isKnownLine(line)).join('\n'),
          (word) => {
            asking(word);
            return isKnown(word);
          },
          song.originalLanguages,
          (word) => unknown.add(word.toLowerCase()),
          knownChecker.phraseStarts
        );
        const percent = total > 0 ? Math.floor((known / total) * 100) : 0;
        return { known, total, percent, newWords: unknown.size, label: `${known}/${total} words (${percent}%)` };
      });
      progress.set(song.id, songProgress);
    }
    return progress;
  }, [songs, knownChecker]);
}
