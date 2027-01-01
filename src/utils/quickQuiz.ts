import type { Song, WordEntry } from '../types';
import { isIgnoredForLines } from './lineTyping';
import { askedAlone, canReview, reviewItems, type ReviewItem, type ReviewSong } from './reviewQuiz';
import { dueTypes } from './wordQuiz';
import { contextTranslation } from './wordOfTheDay';
import { findMeaningHighlight, findPickedHighlight } from './definitionHighlight';
import { peekSynonyms } from './meaningSynonyms';
import { isBelowA1 } from './skills';
import { isSnippetBookId } from './snippets/ids';

/** The sidebar's Quick quiz (LYR-480) asks only Review's pick-from-options types about a word and its line */
export const QUICK_READ_TYPES = ['meaning', 'word-pick', 'lyric', 'lyric-blind'];
/** And the ones picked by ear (LYR-555): Meaning from audio comes up twice as often as Hear the word */
export const QUICK_LISTEN_TYPES = ['meaning-listen', 'lyric-listen'];
export const QUICK_QUIZ_TYPES = [...QUICK_READ_TYPES, ...QUICK_LISTEN_TYPES];

/** How often the question shown has an audio one lined up to follow it */
export const LISTEN_SHARE = 0.3;
/** Of the others, how often Fill in the blank is looked for, over whatever the first word is asked next */
export const BLANK_SHARE = 2 / 7;
/** How long "Can't listen now" keeps audio questions away */
export const NO_LISTEN_MS = 15 * 60_000;

/**
 * Whether the question's sound plays by itself (LYR-656): one asked by ear as it starts, one read once it's
 * answered, unless answered after "Can't listen now". Once each, and not behind a closed sidebar.
 */
export const quickSaysItself = ({ listen, answered, silent = false, heard, hidden }: { listen: boolean; answered: boolean; silent?: boolean; heard: boolean; hidden: boolean }): boolean =>
  !hidden && !heard && (listen ? !answered : answered && !silent);

const pickable = (w: WordEntry, now: number) => dueTypes(w, now).some((t) => QUICK_QUIZ_TYPES.includes(t.id)) && canReview(w);

/**
 * Which words could be picked, kept for a minute (a changed word is a new object): after an answer only the words it
 * changed are checked again, not every saved one (LYR-513). A word that can be asked stays so as time passes, until
 * it's answered, so only the others are checked again after the minute (LYR-520)
 */
const KEPT_MS = 60_000;
const checked = new WeakMap<WordEntry, { at: number; can: boolean }>();
function canPick(w: WordEntry, now: number): boolean {
  const kept = checked.get(w);
  if (kept && now >= kept.at && (kept.can || now - kept.at < KEPT_MS)) return kept.can;
  const can = pickable(w, now);
  checked.set(w, { at: now, can });
  return can;
}

/** The due words the Quick quiz can ask, by language. `skip` has the words shown or asked elsewhere */
export function quickQuizWords(
  words: WordEntry[],
  now: number,
  isExcluded: (language: string) => boolean,
  skip: ReadonlySet<string> = new Set()
): Map<string, WordEntry[]> {
  const byLanguage = new Map<string, WordEntry[]>();
  const alone = askedAlone(words);
  for (const w of words) {
    if (skip.has(w.id) || isExcluded(w.language) || !canPick(w, now) || isIgnoredForLines(w.word, w.language) || !alone(w)) continue;
    const list = byLanguage.get(w.language);
    if (list) list.push(w);
    else byLanguage.set(w.language, [w]);
  }
  return byLanguage;
}

/** Words answered here whose answer the counted words don't have yet: the word they have, and what the answer makes it */
export type GivenAnswers = ReadonlyMap<WordEntry, WordEntry>;

/** One more answer; only the last few can still be on their way */
export const withGiven = (given: GivenAnswers, was: WordEntry, after: WordEntry): GivenAnswers =>
  new Map([...given].filter(([w]) => w !== was).slice(-9).concat([[was, after]]));

/**
 * The due words with the answers just given: an answered word leaves its list at once, before every saved word is
 * counted again (LYR-513). The same map when none of them are on their way.
 */
export function withAnswers(byLanguage: Map<string, WordEntry[]>, given: GivenAnswers, now: number): Map<string, WordEntry[]> {
  if (!given.size) return byLanguage;
  let changed = false;
  const result = new Map<string, WordEntry[]>();
  for (const [language, list] of byLanguage) {
    if (!list.some((w) => given.has(w))) {
      result.set(language, list);
      continue;
    }
    changed = true;
    const left = list.map((w) => given.get(w) ?? w).filter((w, i) => w === list[i] || pickable(w, now));
    if (left.length) result.set(language, left);
  }
  return changed ? result : byLanguage;
}

/** The next question for one language's words, in Review's order, or null when none can be built */
export function quickQuizItem(list: WordEntry[], words: WordEntry[], songs: ReviewSong[], now = Date.now(), random = Math.random, types: readonly string[] = QUICK_READ_TYPES): ReviewItem | null {
  for (const item of reviewItems(list, words, random, new Map(), songs, undefined, { lines: false, types })) {
    // A type still cooling down would add no points
    if (!item.typed && item.quiz.options.length > 1 && dueTypes(item.entry, now).some((t) => t.id === item.typeId)) return item;
  }
  return null;
}

/** A question to read: now and then a Fill in the blank is looked for first, for more of them, but not below A1 (LYR-592) */
export function quickReadItem(list: WordEntry[], words: WordEntry[], songs: ReviewSong[], now = Date.now(), random = Math.random): ReviewItem | null {
  const blank = !isBelowA1(list[0]?.language ?? '') && random() < BLANK_SHARE ? quickQuizItem(list, words, songs, now, random, ['lyric', 'lyric-blind']) : null;
  return blank ?? quickQuizItem(list, words, songs, now, random);
}

/** A question answered by ear, of either kind when the other can't be asked */
export function quickListenItem(list: WordEntry[], words: WordEntry[], songs: ReviewSong[], now = Date.now(), random = Math.random): ReviewItem | null {
  const first = QUICK_LISTEN_TYPES[random() < 2 / 3 ? 0 : 1];
  return quickQuizItem(list, words, songs, now, random, [first]) ?? quickQuizItem(list, words, songs, now, random, QUICK_LISTEN_TYPES);
}

/**
 * The language Next word goes to (LYR-655): the one after the language just `asked` among the due `languages` (sorted),
 * going round. The flag button beside it stays in the asked one
 */
export function nextQuizLanguage(languages: string[], asked: string): string | undefined {
  return languages.find((l) => l > asked) ?? languages[0];
}

/** The saved context of the question's line; another song's line has none */
const lineContext = ({ entry, line, unsaved }: ReviewItem) => (unsaved ? undefined : entry.contexts?.find((c) => c.context?.trim() === line));

/** The translation of the question's line, shown once it's answered, as in Review (LYR-526) */
export function quickQuizTranslation(item: ReviewItem, songs: ReviewSong[]): string | undefined {
  const { line, unsaved } = item;
  if (!line) return undefined;
  const context = lineContext(item);
  const songId = unsaved?.songId ?? context?.songId;
  const song = songs.find((s) => s.id === songId) as Song | undefined;
  return unsaved?.translation || contextTranslation(song, line, context?.translation);
}

/** Where that translation says the word, to highlight it once answered, as in Review */
export function quickQuizHighlight(item: ReviewItem, translation: string): Array<[number, number]> | null {
  const context = lineContext(item);
  // A meaning question's right option is a meaning too; a gap question's is the word itself
  const option = item.kind === 'meaning' ? item.quiz.options[item.quiz.answerIndex] : undefined;
  const definitions = [context?.definition, item.target?.answer, item.unsaved?.definition, option].filter((d): d is string => !!d?.trim());
  if (!definitions.length) return null;
  const synonyms = peekSynonyms(definitions.map((text) => ({ text })), item.entry.language);
  return findPickedHighlight(translation, context) ?? findMeaningHighlight(translation, definitions, synonyms);
}

const blankWord = (text: string, word: string) => {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return text.replace(new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'giu'), '_____');
};

/** The line with every whole-word copy of the word blanked out */
export function gapLine(line: string, wordAt: { start: number; end: number }): string {
  return blankWord(line, line.slice(wordAt.start, wordAt.end));
}

/**
 * Where the question's line is from, shown with it: "Song · Artist", or the book or snippet it was saved from.
 * With `gapped` (the missing word not picked yet), a title that has the word doesn't give it away
 */
export function quickQuizSource(item: ReviewItem, songs: ReviewSong[], gapped = false): string | undefined {
  const { line, wordAt, unsaved } = item;
  if (!line) return undefined;
  const context = lineContext(item);
  const songId = unsaved?.songId ?? context?.songId;
  const song = songs.find((s) => s.id === songId);
  const name = unsaved ? unsaved.songName : context?.songName || song?.songName || context?.bookTitle;
  if (!name) return undefined;
  const artist = unsaved ? unsaved.artistName : song?.artistName;
  const title = gapped && wordAt ? blankWord(name, line.slice(wordAt.start, wordAt.end)) : name;
  return artist ? `${title} · ${artist}` : title;
}

/** The icon before that name, as on a Words card: a song, a book or a snippet */
export function quickQuizSourceIcon(item: ReviewItem): 'musical-note' | 'book' | 'chatbubble-ellipses' {
  const bookId = item.unsaved ? undefined : lineContext(item)?.bookId;
  return isSnippetBookId(bookId) ? 'chatbubble-ellipses' : bookId ? 'book' : 'musical-note';
}
