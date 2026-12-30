import { canHear } from './voiceAvailable';
import { cachedText } from './cachedText';
import { shuffle } from './shuffle';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { isSameLanguage, languageKey } from '../constants/languages';
import type { MasteryLevel, Song, WordContext, WordEntry } from '../types';
import type { SavedAnswer } from './reviewProgress';
import { removeSpecialChars } from './cleanLyrics';
import { isCjkWord } from './cjkWords';
import { contextTranslation, lineTranslation } from './wordOfTheDay';
import { bestMeaningFor, contextForTranslation, hasEnglishTranslation, meaningInTranslation, meaningMatchScore } from './meaningInTranslation';
import { canAskSpeaking } from '../services/speechRecognition';
import { firstIpa } from './ipaList';
import { isLineInLanguage, lineWordFinder, wordLanguagesOf } from './lineLanguage';
import { buildLyricQuiz, buildMeaningQuiz, dueSkillMask, dueTypes, isCoolingDown, isDue, isSkillCoolingDown, isTricky, localDay, Quiz, QuizKind, followsElision, type QuizTarget } from './wordQuiz';
import { afterLineBoost, askableTypes, definitionInLine, isBelowA1, skillMask, skillPoints, skillType, SKILLS, weakestMeanings, WORD_ALONE_TYPES, type Skill } from './skills';
import { meaningKey } from './wordMeanings';
import { buildLangCtx, type LangCtx } from './langCtx';
import { canListenToLines, isIgnoredForLines, lineTypingSetup, LINE_TYPE_IDS, type LineTypingMode, type LineTypingSetup } from './lineTyping';
import { shownDefinition } from './partOfSpeech';
import { lineWordsAt } from './lineQuiz';
import { frequencyRank } from './vocabTest';
import type { TopMode } from './topModes';

export interface ReviewItem {
  entry: WordEntry;
  kind: QuizKind;
  quiz: Quiz;
  /** The lyric line the word was saved from, if it has one */
  line?: string;
  /** Where the word is in the line, to bold it or blank it out */
  wordAt?: { start: number; end: number };
  /** The line's translation, or the word's meaning when the line has none, to fill the gap from */
  hint?: string;
  /** Asked from the word's recording instead of its line: "Which word did you hear?" */
  listen?: boolean;
  /**
   * Asked from the word's IPA alone, with no line, translation or meaning shown: a lyric quiz has the
   * word typed from it (spelling), a meaning quiz picks the word's meaning
   */
  ipa?: string;
  /** Asked by saying the word out loud, which the speech recognizer checks */
  speak?: boolean;
  /** Asked from the quiz types list, so whatever the word's level and cooldown */
  forced?: boolean;
  /** Asked without the line's translation or meaning to go by, until answered */
  noTranslation?: boolean;
  /** Asked by its meaning alone: its line and the line's translation come with the answer (LYR-592) */
  lineAfter?: boolean;
  /** Asked with no audio button, until a hint shows it (say the word) */
  blindAudio?: boolean;
  /** The quiz type it's asked as (QUIZ_TYPES), which its answer ticks off */
  typeId?: string;
  /** The word is typed instead of picked from options */
  typed?: boolean;
  /** How the word is asked (reviewWays) */
  way?: ReviewWay;
  /** Brought back after a reload as it was built, so it isn't built again when shown */
  restored?: boolean;
  /** Brought back after a reload with its result showing: how it was answered (LYR-165) */
  resumedAnswer?: SavedAnswer;
  /** What the quiz was built from, to build it again when it's shown (rebuildReviewQuiz) */
  target?: QuizTarget;
  /**
   * The line is from another song the word is in but wasn't saved from (otherSongLines), so it has
   * no saved context: the session shows that song and its translation of the line, and offers to save it
   */
  unsaved?: { songId: string; songName: string; artistName?: string; translation?: string; definition: string; partOfSpeech?: WordContext['partOfSpeech'] };
  /**
   * The whole line is typed (lineTyping.ts), from hearing it or from its translation, and each saved
   * word under 100% in it counts; `entry` is the due word it was picked for
   */
  /** The line's English translation its meaning was fitted to (contextForTranslation), to fit an edited meaning the same way */
  lineTranslation?: string;
  lineTyping?: LineTypingSetup & { mode: LineTypingMode; songId: string; language: string; translation?: string };
}

/** What the review reads from a song: its lyrics to find a word's other lines in, and its name */
export type ReviewSong = Pick<Song, 'id'> &
  Partial<Pick<Song, 'songName' | 'artistName' | 'originalLyrics' | 'originalLanguages' | 'lineLanguages' | 'translations' | 'archivedAt' | 'lastOpenedAt'>>;

/** The line's words, also split at apostrophes, e.g. amour in l'amour */
export const lineWords = (line: string) =>
  line.split(/[\s'’]+/).map(removeSpecialChars).filter(Boolean);

/** A line by its words alone, to tell the same line from another however it's punctuated */
const lineKey = cachedText((line: string) => lineWords(line).join(' ').toLowerCase());

const isLetter = (char: string | undefined) => !!char && /[\p{L}\p{N}]/u.test(char);

/**
 * A short piece stuck to the end of the word before it with an apostrophe, like the n of Frau'n or
 * the s of geht's, so it isn't a word on its own (unlike amour in l'amour, whose apostrophe follows the piece)
 */
function isClippedFragment(line: string, start: number, end: number): boolean {
  if (end - start > 2 || !/['’]/.test(line[start - 1] ?? '')) return false;
  let before = start - 1;
  while (before > 0 && isLetter(line[before - 1])) before--;
  return start - 1 - before >= 3;
}

/** Where the word is in the line, ignoring case, as a whole word unless it's written without spaces */
export function findWordInLine(line: string, word: string): { start: number; end: number } | null {
  const lowerLine = line.toLowerCase();
  const lowerWord = word.toLowerCase();
  const wholeWord = !isCjkWord(word);
  for (let start = lowerLine.indexOf(lowerWord); start !== -1; start = lowerLine.indexOf(lowerWord, start + 1)) {
    const end = start + lowerWord.length;
    if (!wholeWord || (!isLetter(line[start - 1]) && !isLetter(line[end]) && !isClippedFragment(line, start, end))) return { start, end };
  }
  return null;
}

interface IndexedLine {
  song: ReviewSong;
  line: string;
}

// Each language's song lines by the words in them, built once for each list of songs (the store
// makes a new list when a song changes), so finding a word's lines doesn't read every song's lyrics
const lineIndexes = new WeakMap<object, Map<string, Map<string, IndexedLine[]>>>();

/** Whether the songs' lines are indexed, so a word's sentences (wordSentences) are found at once */
export const isLineIndexBuilt = (songs: ReviewSong[]) => lineIndexes.has(songs);

/** Indexes the songs' lines ahead of a word's sentences being asked for, e.g. while a quiz is asked */
export function buildLineIndex(songs: ReviewSong[]): void {
  lineIndex(songs);
}

function lineIndex(songs: ReviewSong[]): Map<string, Map<string, IndexedLine[]>> {
  const kept = lineIndexes.get(songs);
  if (kept) return kept;
  const index = new Map<string, Map<string, IndexedLine[]>>();
  for (const song of songs) {
    // A song in several languages has its lines under each of them (and under any a line was set to);
    // which one a line is in is told apart from the saved words when it's looked up (isLineInLanguage)
    const languages = new Set([...(song.originalLanguages ?? []), ...Object.values(song.lineLanguages ?? {})].map(languageKey));
    // A song with no language has its lines under "unknown", as Words › Top lists its words, so their Word
    // Details still show the song to open and set its language from
    if (!languages.size) languages.add(languageKey('unknown'));
    if (song.archivedAt || !song.originalLyrics) continue;
    const lines = new Set(song.originalLyrics.split('\n').map((l) => l.trim()).filter(Boolean));
    for (const key of languages) {
      let byWord = index.get(key);
      if (!byWord) index.set(key, (byWord = new Map()));
      for (const line of lines) {
        for (const token of new Set(lineWords(line).map((w) => w.toLowerCase()))) {
          let list = byWord.get(token);
          if (!list) byWord.set(token, (list = []));
          list.push({ song, line });
        }
      }
    }
  }
  lineIndexes.set(songs, index);
  return index;
}

/**
 * The word's lines in songs of its language it wasn't saved from, one line per lyric (a line two
 * songs share comes once), in the word's language when the song has several. Archived songs are skipped. Words written without spaces aren't looked for,
 * as their lines can't be split into words.
 */
export function otherSongLines(entry: WordEntry, songs: ReviewSong[], words?: WordEntry[]): IndexedLine[] {
  if (!songs.length || !entry.language || isCjkWord(entry.word)) return [];
  const first = lineWords(entry.word)[0]?.toLowerCase();
  if (!first) return [];
  const savedSongs = new Set((entry.contexts ?? []).map((c) => c.songId).filter(Boolean));
  // A line is compared by its words alone, so a saved "Alles gut, so wie es ist" (or one saved from
  // another copy of the song) isn't asked again as an unsaved line with another line's meaning (LYR-128)
  const savedLines = new Set(
    (entry.contexts ?? [])
      .flatMap((c) => (c.context ?? '').split('\n'))
      .map(lineKey)
      .filter(Boolean)
  );
  const found: IndexedLine[] = [];
  for (const spot of lineIndex(songs).get(languageKey(entry.language))?.get(first) ?? []) {
    const lower = lineKey(spot.line);
    if (savedSongs.has(spot.song.id) || savedLines.has(lower) || !findWordInLine(spot.line, entry.word)) continue;
    if (!isLineInLanguage(spot.song, spot.line, entry.language, words, entry.word)) continue;
    savedLines.add(lower);
    found.push(spot);
  }
  return found;
}

/**
 * How common the word is in the songs: the distinct sentences it's in and the songs they're from.
 * A sentence sung again (a chorus) counts once, however many times or in how many songs it comes,
 * matched by its text ignoring case and punctuation. The lines it was saved from count too.
 */
export interface WordSentence {
  line: string;
  /** The songs the sentence is sung in; the first is shown */
  songs: { id: string; name: string; artist?: string; song?: ReviewSong; translation?: string }[];
}

/** The distinct sentences the word is in (see wordFrequency), each with the songs it's in */
export function wordSentences(entry: Pick<WordEntry, 'word' | 'language' | 'contexts'>, songs: ReviewSong[], words?: WordEntry[]): WordSentence[] {
  const found = new Map<string, WordSentence>();
  const add = (line: string, id: string, name: string, song?: ReviewSong, artist?: string, saved?: string) => {
    const k = lineKey(line);
    let sentence = found.get(k);
    if (!sentence) found.set(k, (sentence = { line, songs: [] }));
    if (id && sentence.songs.some((x) => x.id === id)) return;
    const translation = contextTranslation(song as Song | undefined, line, saved);
    sentence.songs.push({ id, name, artist: artist ?? song?.artistName, song, translation });
  };
  for (const context of entry.contexts ?? []) {
    if (context.context?.trim() && findWordInLine(context.context, entry.word)) {
      const song = context.songId ? songs.find((x) => x.id === context.songId) : undefined;
      add(context.context.trim(), context.songId ?? '', song?.songName || context.songName || 'Untitled', song, undefined, context.translation);
    }
  }
  const first = entry.language && !isCjkWord(entry.word) ? lineWords(entry.word)[0]?.toLowerCase() : undefined;
  if (first && songs.length) {
    for (const spot of lineIndex(songs).get(languageKey(entry.language))?.get(first) ?? []) {
      if (findWordInLine(spot.line, entry.word) && isLineInLanguage(spot.song, spot.line, entry.language, words, entry.word)) add(spot.line, spot.song.id, spot.song.songName || 'Untitled', spot.song);
    }
  }
  return [...found.values()];
}

export function wordFrequency(entry: WordEntry, songs: ReviewSong[], words?: WordEntry[]): { lines: number; songs: number } {
  const sentences = wordSentences(entry, songs, words);
  return { lines: sentences.length, songs: new Set(sentences.flatMap((x) => x.songs.map((y) => y.id).filter(Boolean))).size };
}

/** Words in more distinct sentences and songs rank higher; steps of doubling, so waiting longest still breaks ties */
export function frequencyTier(entry: WordEntry, songs: ReviewSong[], words?: WordEntry[]): number {
  const { lines, songs: n } = wordFrequency(entry, songs, words);
  return Math.floor(Math.log2(1 + lines + 2 * n));
}

/** One of the items, picked at random; no random number is taken when there's only one */
const pickOne = <T,>(items: T[], random: () => number): T =>
  items.length === 1 ? items[0] : items[Math.min(items.length - 1, Math.floor(random() * items.length))];

/**
 * The line to ask the word from: a song picked at random among the ones it has a line in, saved or
 * not, then one of its lines, so the same line doesn't come up every time
 */
function pickLine(
  entry: WordEntry,
  songs: ReviewSong[],
  random: () => number,
  words?: WordEntry[],
  /** Only lines using one of these meanings (meaningKey), for a word with several (LYR-80) */
  meanings?: string[]
): { context: WordContext; song?: undefined } | { context?: undefined; song: ReviewSong; line: string; match: WordContext } | 'mismatched' | null {
  type Choice = { context: WordContext } | { song: ReviewSong; line: string; match: WordContext };
  const mismatched = { value: false };
  const bySong = new Map<string, Choice[]>();
  const add = (key: string, choice: Choice) => {
    const list = bySong.get(key);
    if (list) list.push(choice);
    else bySong.set(key, [choice]);
  };
  (entry.contexts ?? []).forEach((context, i) => {
    if (context.definition?.trim() && context.context?.trim() && findWordInLine(context.context, entry.word)) {
      // A line saved from a song in several languages that's in another language than the word's isn't
      // asked, e.g. a French line for the Portuguese de
      const song = context.songId ? songs.find((x) => x.id === context.songId) : undefined;
      if (song && !isLineInLanguage(song, context.context.trim(), entry.language, words, entry.word)) return;
      // A line whose English translation has none of the saved meaning uses the word in another sense
      // there (kiffes "smoke hashish" in "The girl you're into..."), so it isn't asked
      const translation = hasEnglishTranslation(song) ? contextTranslation(song as Song, context.context.trim(), context.translation) : undefined;
      // Another saved meaning that fits the line better is asked instead: um saved from "Ich schau
      // mich einmal um" as "at" is asked as "around" (also saved) when the line means "I look around"
      const fitted = translation ? contextForTranslation(entry.contexts ?? [], context, translation) : context;
      const asked = fitted && fitted !== context ? { ...context, definition: fitted.definition, partOfSpeech: fitted.partOfSpeech } : context;
      // A line using another of the word's meanings waits for that meaning's turn
      if (meanings && !meanings.includes(meaningKey(asked.definition))) return;
      if (translation && !meaningInTranslation(asked.definition, translation)) {
        mismatched.value = true;
        return;
      }
      add(context.songId ?? `context ${i}`, { context: asked });
    }
  });
  // Another song's line is asked only when its translation shows one of a saved meaning (nach meaning
  // "past" in a line about smelling smoke, or da "there" when the saved meaning is "all that", isn't a
  // match); a line with no translation can't be checked, so it isn't asked. That meaning's context
  // is the one asked about.
  const fits = (song: ReviewSong, line: string): WordContext | undefined => {
    const translation = song.originalLyrics && song.translations && hasEnglishTranslation(song) ? lineTranslation(song as Song, line) : null;
    if (!translation) return undefined;
    // The saved meaning the line uses: um saved as "at", "to" and "around" is asked as "around" in
    // "I look around for a moment", not as the first one saved
    // Only a meaning the translation shows: so saved as "that" (a small word) isn't asked in "Everything
    // is fine just the way it is", where it can't be told (LYR-128)
    const best = bestMeaningFor(entry.contexts ?? [], translation);
    if (meanings && !meanings.includes(meaningKey(best?.definition))) return undefined;
    return best && meaningMatchScore(best.definition, translation) >= 2 ? best : undefined;
  };
  for (const spot of otherSongLines(entry, songs, words)) {
    const match = fits(spot.song, spot.line);
    if (match) add(spot.song.id, { ...spot, match });
  }
  if (!bySong.size) return mismatched.value ? 'mismatched' : null;
  const choice = pickOne(pickOne([...bySong.values()], random), random);
  return 'context' in choice ? { context: choice.context } : { song: choice.song, line: choice.line, match: choice.match };
}

// The context to ask about: the first with a lyric line and a meaning, otherwise the first with a meaning
const pickContext = (entry: WordEntry, meanings?: string[]): WordContext | undefined => {
  const contexts = (entry.contexts ?? []).filter((c) => !meanings || meanings.includes(meaningKey(c.definition)));
  return (
    contexts.find((c) => c.definition?.trim() && c.context?.trim() && findWordInLine(c.context, entry.word)) ??
    contexts.find((c) => c.definition?.trim())
  );
};

// The meaning a word's quiz asks for, from the context it's asked about
const answerFor = (entry: WordEntry, context: WordContext | undefined) =>
  context?.definition?.trim() || entry.definitions?.find((d) => d.text.trim())?.text.trim();

/**
 * The meaning a quiz asks for as the word is saved now (after an edit in Look up): the saved context
 * of the asked line, else the one the quiz was made from. Undefined when it reads the same as before; a type set to
 * or from verb changes how it reads ("the" or "to the").
 */
export function editedMeaning(item: ReviewItem, words: WordEntry[]): string | undefined {
  const fresh = words.find((w) => w.id === item.entry.id);
  if (!fresh || !item.target) return undefined;
  const line = item.line?.trim();
  const savedLine = line ? fresh.contexts?.find((c) => c.context?.trim() === line && (!item.target!.songId || c.songId === item.target!.songId)) : undefined;
  const context =
    (savedLine && item.lineTranslation ? contextForTranslation(fresh.contexts ?? [], savedLine, item.lineTranslation) : savedLine) ??
    // Another song's line: the saved meaning its translation shows, as when it was asked
    (item.lineTranslation ? bestMeaningFor(fresh.contexts ?? [], item.lineTranslation) : undefined) ??
    pickContext(fresh);
  const now = answerFor(fresh, context);
  if (!now) return undefined;
  const shown = shownDefinition(now, context?.partOfSpeech);
  return shown === shownDefinition(item.target.answer, item.target.partOfSpeech) ? undefined : shown;
}

/**
 * The IPA the word is asked from, without slashes or brackets: the word's own, since a merged form's
 * line has the form's, else the asked context's
 */
export const reviewIpa = (entry: WordEntry, context: WordContext | undefined): string | undefined =>
  firstIpa(entry.pronunciation || context?.ipa).replace(/[/[\]]/g, '').trim() || undefined;

/**
 * The ways a quiz can ask a word. A meaning quiz: from the word itself ('meaning'), its IPA alone
 * ('meaning-ipa') or its recording ('meaning-listen'). A lyric quiz: from the line's gap, or the
 * meaning when the line lacks the word ('lyric'), its recording ('lyric-listen') or typed from its
 * IPA alone ('lyric-ipa'). The word can also be typed or picked from its meaning alone ('word'). Either can also be said out loud ('speak') where the device can recognize speech.
 */
const SPEAK_PAUSE_KEY = '@lyricsionary_speak_paused_until';
const SPEAK_PAUSE_MS = 5 * 60 * 1000;
let speakPausedUntil = 0;
AsyncStorage.getItem(SPEAK_PAUSE_KEY)
  .then((v) => {
    const t = Number(v);
    if (t > speakPausedUntil) speakPausedUntil = t;
  })
  .catch(() => {});

/** Stop asking speaking quizzes for 10 minutes, e.g. after "Can't use the mic?" is tapped. */
export function pauseSpeakingQuizzes(): void {
  speakPausedUntil = Date.now() + SPEAK_PAUSE_MS;
  AsyncStorage.setItem(SPEAK_PAUSE_KEY, String(speakPausedUntil)).catch(() => {});
}

export const speakingPaused = () => Date.now() < speakPausedUntil;

/**
 * What replaces a speaking quiz the mic can't answer: the word's next quiz type not done yet (never
 * a speaking one, call pauseSpeakingQuizzes first), or null when none fits so Pick the meaning is used
 */
export function fallbackForSpeaking(item: ReviewItem, words: WordEntry[], songs: ReviewSong[] = [], random = Math.random): ReviewItem | null {
  const entry = words.find((w) => w.id === item.entry.id) ?? item.entry;
  const next = reviewItems([entry], words, random, new Map(), songs, undefined, { lines: false }).next().value;
  return next && !next.speak && !next.lineTyping ? next : null;
}

/**
 * What takes the place of a quiz dropped from a review (its line set to another language, or a voice
 * quiz the mic can't answer), so the review keeps its size and each language its count: the next due
 * word of the same language, else another saved word of that language (`extras`, made only when
 * needed), else the next due word of any language. Speaking quizzes are passed over while paused.
 */
export function pickSwapItem(language: string, remaining: readonly ReviewItem[], extras: () => Iterable<ReviewItem>, avoidSpeak = speakingPaused()): ReviewItem | null {
  const fits = (i: ReviewItem) => !(avoidSpeak && i.speak);
  const sameLanguage = (i: ReviewItem) => isSameLanguage(i.entry.language, language);
  const due = remaining.find((i) => sameLanguage(i) && fits(i));
  if (due) return due;
  for (const extra of extras()) if (sameLanguage(extra) && fits(extra)) return extra;
  return remaining.find(fits) ?? null;
}

export type ReviewWay = 'meaning' | 'meaning-ipa' | 'meaning-listen' | 'lyric' | 'lyric-listen' | 'lyric-ipa' | 'word' | 'speak' | 'line-listen' | 'line-translate';

/**
 * The ways a word can be asked: IPA ones need its IPA, listening ones a recording, and the others a
 * quiz with options. A lyric quiz whose line lacks the word is always heard when it can be.
 */
export function reviewWays(
  kind: QuizKind,
  has: { hasQuiz: boolean; hasLine: boolean; hasAudio: boolean; hasIpa: boolean; canSpeak?: boolean }
): ReviewWay[] {
  const ways: ReviewWay[] = [];
  const listenOnly = kind === 'lyric' && !has.hasLine && has.hasAudio;
  if (has.hasQuiz && !listenOnly) ways.push(kind);
  if (has.hasQuiz && has.hasAudio) ways.push(`${kind}-listen`);
  if (has.hasIpa && (has.hasQuiz || kind === 'lyric')) ways.push(`${kind}-ipa`);
  if (has.canSpeak) ways.push('speak');
  return ways;
}

const buildQuiz = (kind: QuizKind, target: QuizTarget, words: WordEntry[], random: () => number, now: number) =>
  kind === 'meaning' ? buildMeaningQuiz(target, words, random, now) : buildLyricQuiz(target, words, random, now);

/**
 * The item's quiz built again from the saved words as they are now, for when it's shown: a session's
 * quizzes are built when it starts, so a word answered right earlier in the session would still be
 * another quiz's wrong option. Keeps the quiz it has if a new one can't be made.
 */
export function rebuildReviewQuiz(item: ReviewItem, words: WordEntry[], random = Math.random, now = Date.now()): Quiz {
  if (!item.target) return item.quiz;
  return buildQuiz(item.kind, { ...item.target, entry: words.find((w) => w.id === item.entry.id) ?? item.entry }, words, random, now) ?? item.quiz;
}

/**
 * Whether a due word can be reviewed: its level has a quiz and it has a meaning to ask for. Cheap,
 * for counting a song's due words without building their quizzes, which compare every saved word.
 */
export const canReview = (entry: WordEntry) => !!answerFor(entry, pickContext(entry));

/**
 * Whether the word was already quizzed today. Due words not asked yet today come before these, so
 * the words a review puts first (missed, common) don't take every session while the rest wait.
 */
export const answeredToday = (entry: WordEntry, now: number) =>
  entry.quiz?.lastAnsweredAt !== undefined && localDay(entry.quiz.lastAnsweredAt) === localDay(now);

/** Due words in the order they're asked: ones not asked yet today first, then tricky ones, then the ones not quizzed for longest */
export function orderDueWords(dueWords: WordEntry[], songs: ReviewSong[] = [], words?: WordEntry[]): WordEntry[] {
  const now = Date.now();
  const tier = new Map(dueWords.map((w) => [w.id, frequencyTier(w, songs, words)]));
  return [...dueWords].sort(
    (a, b) =>
      Number(answeredToday(a, now)) - Number(answeredToday(b, now)) ||
      Number(isTricky(b.quiz, now)) - Number(isTricky(a.quiz, now)) ||
      tier.get(b.id)! - tier.get(a.id)! ||
      (a.quiz?.lastAnsweredAt ?? 0) - (b.quiz?.lastAnsweredAt ?? 0)
  );
}

/**
 * The order "more words" asks saved words that aren't due: the ones not answered in the last few
 * hours first (orderDueWords), then the ones still cooling down, answered longest ago first, so
 * words just asked (and missed) don't come straight back
 */
export function orderExtraWords(words: WordEntry[], songs: ReviewSong[] = [], all?: WordEntry[], now = Date.now()): WordEntry[] {
  const cooling = words.filter((w) => isCoolingDown(w.quiz, now));
  const rested = words.filter((w) => !isCoolingDown(w.quiz, now));
  return [
    ...orderDueWords(rested, songs, all),
    ...cooling.sort((a, b) => (a.quiz?.lastAnsweredAt ?? 0) - (b.quiz?.lastAnsweredAt ?? 0)),
  ];
}

/** What the review picker puts first ("Prioritize Most"): missed words, words seen in more of the user's lines and songs, or words high on the language's frequency list (vocabTest.ts) */
export type ReviewFirst = TopMode;
export const REVIEW_FIRSTS: readonly ReviewFirst[] = ['missed', 'seen', 'common'];

/** Prioritize Most one of them, then newest or oldest saved */
export interface ReviewPriority {
  most: ReviewFirst;
  saved: 'newest' | 'oldest';
}

/**
 * As kept before (LYR-140): checkboxes, first {missed, common, saved} where common meant what Seen is now,
 * then {missed, seen, common, saved}
 */
interface LegacyReviewPriority {
  missed: boolean;
  seen?: boolean;
  common: boolean;
  saved: 'newest' | 'oldest';
}
export type StoredReviewPriority = ReviewPriority | LegacyReviewPriority;

export const DEFAULT_REVIEW_PRIORITY: ReviewPriority = { most: 'missed', saved: 'newest' };
/** Where the review picker keeps its Prioritize choice; the Top #n pill reads it too */
export const REVIEW_PRIORITY_KEY = '@lyricsionary_review_priority';

export const isReviewPriority = (v: unknown): v is StoredReviewPriority => {
  if (!v || typeof v !== 'object') return false;
  const p = v as Partial<ReviewPriority & LegacyReviewPriority>;
  if (p.saved !== 'newest' && p.saved !== 'oldest') return false;
  if (p.most !== undefined) return REVIEW_FIRSTS.includes(p.most);
  return typeof p.missed === 'boolean' && typeof p.common === 'boolean' && (p.seen === undefined || typeof p.seen === 'boolean');
};

/** A kept choice in today's shape: the first box that was ticked (missed, then seen, then common) becomes the one picked */
export function normalizeReviewPriority(p: StoredReviewPriority): ReviewPriority {
  if ('most' in p && REVIEW_FIRSTS.includes(p.most)) return { most: p.most, saved: p.saved };
  const old = p as LegacyReviewPriority;
  const seen = old.seen === undefined ? old.common : old.seen;
  const common = old.seen === undefined ? false : old.common;
  return { most: old.missed ? 'missed' : seen ? 'seen' : common ? 'common' : 'missed', saved: old.saved };
}

/** Words on the frequency list come before ones off it (or in a language without one); same place: no order */
const byRank = (a: number | undefined, b: number | undefined) =>
  a === undefined ? (b === undefined ? 0 : 1) : b === undefined ? -1 : a - b;

/**
 * The items again in the picker's order: the ones not asked today first, then the picked Prioritize Most
 * (missed ones, the most seen, or the most common on the frequency list), then newest or oldest saved,
 * then the ones not asked for longest
 */
export function prioritizeItems<T extends { entry: WordEntry }>(items: T[], priority: ReviewPriority, songs: ReviewSong[] = [], words?: WordEntry[]): T[] {
  const now = Date.now();
  const tier = new Map<string, number>();
  if (priority.most === 'seen') for (const i of items) if (!tier.has(i.entry.id)) tier.set(i.entry.id, frequencyTier(i.entry, songs, words));
  const rank = new Map<string, number | undefined>();
  if (priority.most === 'common') for (const i of items) if (!rank.has(i.entry.id)) rank.set(i.entry.id, frequencyRank(i.entry));
  const saved = (e: WordEntry) => e.savedAt ?? e.lastLookedUp ?? 0;
  const dir = priority.saved === 'newest' ? -1 : 1;
  const most = (a: WordEntry, b: WordEntry) =>
    priority.most === 'missed' ? Number(isTricky(b.quiz, now)) - Number(isTricky(a.quiz, now))
    : priority.most === 'seen' ? tier.get(b.id)! - tier.get(a.id)!
    : byRank(rank.get(a.id), rank.get(b.id));
  return [...items].sort(
    (a, b) =>
      Number(answeredToday(a.entry, now)) - Number(answeredToday(b.entry, now)) ||
      most(a.entry, b.entry) ||
      dir * (saved(a.entry) - saved(b.entry)) ||
      (a.entry.quiz?.lastAnsweredAt ?? 0) - (b.entry.quiz?.lastAnsweredAt ?? 0)
  );
}

// Learn's word lookups for each language, made once for each list of saved words
const langCtxs = new WeakMap<object, Map<string, LangCtx>>();
function langCtxFor(words: WordEntry[], language: string): LangCtx {
  let byLanguage = langCtxs.get(words);
  if (!byLanguage) langCtxs.set(words, (byLanguage = new Map()));
  let ctx = byLanguage.get(language);
  if (!ctx) byLanguage.set(language, (ctx = buildLangCtx(words, [language])));
  return ctx;
}

/** Where a line breaks into parts: a comma or other stop before a space or the end, or a CJK or Arabic one anywhere (LYR-291) */
const PART_BREAK = /[,;.!?…]+(?=\s|$)|[，、。；！？،؛؟]+/;

/** How many words on each side of the asked word count as its neighbors (LYR-291) */
export const BOOST_REACH = 2;

/**
 * The saved words next to the asked one (ids, each once), which a right Fill in the blank answer
 * gives a little Meaning (skills.ts afterLineBoost): those up to BOOST_REACH words before or after it,
 * not past a comma (LYR-291), so none when it isn't found. The asked word itself is left out.
 */
export function lineBoostIds(line: string, language: string, words: WordEntry[], askedId: string): string[] {
  const { findSavedEntry } = langCtxFor(words, language);
  const ids = new Set<string>();
  for (const part of line.split(PART_BREAK)) {
    const entries = lineWordsAt(part, (candidate) => !!findSavedEntry(candidate)).map((word) => findSavedEntry(word.text));
    const asked = entries.flatMap((e, i) => (e?.id === askedId ? [i] : []));
    entries.forEach((entry, i) => {
      if (entry && entry.id !== askedId && isSameLanguage(entry.language, language) && asked.some((at) => Math.abs(at - i) <= BOOST_REACH)) ids.add(entry.id);
    });
  }
  return [...ids];
}

/**
 * The line a Review's right Fill in the blank answer shares Meaning points along: none for a meaning
 * quiz, nor when saying the word (Speaking) follows the answer, with the line's meaning on screen (LYR-373)
 */
export const reviewBoostLine = (kind: QuizKind, line: string | undefined, sayItFollows: boolean): string | undefined =>
  kind === 'lyric' && line && !sayItFollows ? line : undefined;

/** A word a right Fill in the blank gives Meaning points to, with its Meaning before and after */
export interface LineBoostGain {
  entry: WordEntry;
  from: number;
  to: number;
}

/** What a right Fill in the blank on the asked word gives the line's other saved words: only those whose Meaning goes up */
export function lineBoostGains(line: string, language: string, words: WordEntry[], askedId: string, now: number): LineBoostGain[] {
  const byId = new Map(words.map((w) => [w.id, w]));
  const gains: LineBoostGain[] = [];
  for (const id of lineBoostIds(line, language, words, askedId)) {
    const entry = byId.get(id);
    if (!entry) continue;
    const from = skillPoints(entry, 'meaning') ?? 0;
    const to = skillPoints({ ...entry, ...afterLineBoost(entry, now, definitionInLine(entry.contexts, line)) }, 'meaning') ?? 0;
    if (to > from) gains.push({ entry, from, to });
  }
  return gains;
}

/** Lines typed whole move at least this many due words along at once */
const LINE_MIN_DUE = 2;

/**
 * A whole-line typing quiz for the word (lineTyping.ts): one of its saved lines whose every word is
 * saved (or ignored) and known well enough, with more than half its words under 100% and at least
 * LINE_MIN_DUE of them due and not asked yet in this review. Heard from Spotify when it's signed in,
 * typed from the translation when there is one, whichever has come up less.
 */
function lineTypingItem(
  entry: WordEntry,
  songs: ReviewSong[],
  words: WordEntry[],
  due: ReadonlySet<string>,
  covered: ReadonlySet<string>,
  counts: Map<ReviewWay, number>,
  random: () => number
): ReviewItem | null {
  type Found = { song: ReviewSong; line: string; language: string; setup: LineTypingSetup; translation?: string; modes: LineTypingMode[] };
  const found: Found[] = [];
  for (const context of entry.contexts ?? []) {
    const song = context.songId ? songs.find((x) => x.id === context.songId) : undefined;
    const line = context.context?.trim();
    if (!song || !line || song.archivedAt || found.some((f) => f.line === line && f.song.id === song.id)) continue;
    if (!isLineInLanguage(song, line, entry.language, words, entry.word)) continue;
    const language = entry.language;
    // Each word of a line that mixes the song's languages is found and ignored in its own (LYR-13)
    const finder = lineWordFinder(song, line, words);
    const setup = lineTypingSetup(line, finder.findEntry, (w) => isIgnoredForLines(w, finder.languageOf(w) ?? language, { languages: wordLanguagesOf(song, line, w, words), line }));
    if (!setup || !setup.graded.some((g) => g.entry.id === entry.id)) continue;
    if (setup.graded.filter((g) => due.has(g.entry.id) && !covered.has(g.entry.id)).length < LINE_MIN_DUE) continue;
    const translation = contextTranslation(song as Song, line, context.translation) || undefined;
    const modes: LineTypingMode[] = [...(canListenToLines() ? (['listen'] as const) : []), ...(translation ? (['translate'] as const) : [])];
    if (modes.length) found.push({ song, line, language, setup, translation, modes });
  }
  if (!found.length) return null;
  const { song, line, language, setup, translation, modes } = pickOne(found, random);
  const wayOf = (m: LineTypingMode): ReviewWay => (m === 'listen' ? 'line-listen' : 'line-translate');
  const fewest = Math.min(...modes.map((m) => counts.get(wayOf(m)) ?? 0));
  const least = modes.filter((m) => (counts.get(wayOf(m)) ?? 0) === fewest);
  const mode = pickOne(least, random);
  const way = wayOf(mode);
  counts.set(way, fewest + 1);
  return {
    entry,
    kind: 'lyric',
    quiz: { options: [], answerIndex: 0 },
    line,
    way,
    typeId: LINE_TYPE_IDS[mode],
    typed: true,
    lineTyping: { ...setup, mode, songId: song.id, language, translation },
  };
}

/**
 * A quiz for each word that's due (isDue), tricky ones (isTricky) first, then the ones in more
 * distinct sentences and songs (frequencyTier), then the ones not quizzed for longest. Each word is asked the way asked least so far among the ones it has (reviewWays), so
 * every way comes up about as often; `counts` keeps how often each was. A word whose quiz can't be
 * made, e.g. one with no meaning or too few other saved words in its language, is left out.
 */
export function buildReviewItems(
  dueWords: WordEntry[],
  words: WordEntry[],
  random = Math.random,
  counts: Map<ReviewWay, number> = new Map(),
  songs: ReviewSong[] = [],
  force?: QuizPlan,
  options: { lines?: boolean } = {}
): ReviewItem[] {
  return [...reviewItems(dueWords, words, random, counts, songs, force, options)];
}

/**
 * buildReviewItems one item at a time, each quiz built only when it's asked for: building every due
 * word's quiz compares each with all the saved words, so taking the first few of a long list this way
 * skips most of that work.
 */
export function* reviewItems(
  dueWords: WordEntry[],
  words: WordEntry[],
  random = Math.random,
  counts: Map<ReviewWay, number> = new Map(),
  songs: ReviewSong[] = [],
  force?: QuizPlan,
  { lines = true, keepOrder = false, skills, types }: { lines?: boolean; keepOrder?: boolean; skills?: readonly Skill[]; /** Only these quiz types, with no typed fallback (the sidebar's Quick quiz, LYR-480) */ types?: readonly string[] } = {}
): Generator<ReviewItem, void, undefined> {
  const now = Date.now();
  // keepOrder: the words come already in the order to ask them (e.g. the review picker's Prioritize)
  const ordered = keepOrder ? dueWords : orderDueWords(dueWords, songs, words);
  // Whole-line quizzes ask several due words at once: the ones a line has asked aren't asked again
  const due = new Set(dueWords.map((w) => w.id));
  const covered = new Set<string>();
  for (const entry of ordered) {
    if (covered.has(entry.id)) continue;
    // The quiz types to try, best first: the one forced, or the ones its skills ask next (skills.ts)
    // Skills still cooling down (LYR-209) come last, so a due word is asked about a skill that's rested
    const allAskable = force ? [] : askableTypes(entry, now, skills).filter((t) => !types || types.includes(t.id));
    const askable = [
      ...allAskable.filter((t) => !isSkillCoolingDown(entry.quiz, t.skills[0], now)),
      ...allAskable.filter((t) => isSkillCoolingDown(entry.quiz, t.skills[0], now)),
    ];
    const plans: QuizPlan[] = force
      ? [force]
      : askable.flatMap((t) => {
          const type = ALL_QUIZ_TYPES.find((q) => q.id === t.id);
          return type ? [planOf(type)] : [];
        });
    // A word with several meanings is asked Meaning about one it knows least, from a line using it (LYR-80);
    // a quiz type tried by hand keeps every line
    const focusType = skillType(askable[0]?.id);
    const weakest = !force && focusType?.skills.includes('meaning') ? weakestMeanings(entry) : [];
    const focus = weakest.length ? weakest : undefined;
    if (!plans.length) continue;
    // Below A1 a word is asked by itself before any line of it is typed (LYR-592)
    const aloneFirst = isBelowA1(entry.language) && WORD_ALONE_TYPES.includes(askable[0]?.id);
    // Whole-line quizzes count toward several skills, so they're left out while some skill is unticked
    if (lines && !force && !skills && !aloneFirst) {
      const lineItem = lineTypingItem(entry, songs, words, due, covered, counts, random);
      if (lineItem) {
        yield lineItem;
        lineItem.lineTyping!.graded.forEach((g) => covered.add(g.entry.id));
        continue;
      }
    }
    // The line is one of the word's saved ones or another song's it wasn't saved from; that one asks
    // for the meaning saved first
    const pickedLine = pickLine(entry, songs, random, words, focus);
    // Every line the word was saved from uses it in another sense than its saved meaning: the word is
    // asked with no line shown, since it still counts as due (LYR-198: faro "lighthouse" from "Ô Faro")
    const picked = pickedLine === 'mismatched' ? null : pickedLine;
    const context = picked?.context ?? picked?.match ?? pickContext(entry, focus);
    const answer = answerFor(entry, context);
    if (!answer) continue;
    const other = picked?.song;
    // With no line picked, the saved ones are in another language than the word's, so none is shown
    let line = (other ? picked.line : picked ? context?.context?.trim() : undefined) || undefined;
    const wordAt = line ? findWordInLine(line, entry.word) ?? undefined : undefined;
    // A clipped piece like the n of Frau'n isn't in its line as a word, so the line isn't shown for it
    if (line && !wordAt && lineWords(entry.word).join('').length <= 2) line = undefined;
    const targetFor = (kind: QuizKind): QuizTarget => ({
      entry,
      answer,
      partOfSpeech: context?.partOfSpeech,
      songId: other ? other.id : context?.songId,
      // Words the line shows can't be what's missing from it
      excludeWords:
        kind === 'lyric' && wordAt && line ? [...line.split(/\s+/).map(removeSpecialChars), ...lineWords(line)] : undefined,
      afterElision: kind === 'lyric' && !!line && followsElision(line, entry.word),
    });
    const ipaText = reviewIpa(entry, context);
    // Each kind's quiz is built once, since it compares every saved word
    const builtFor = new Map<QuizKind, { target: QuizTarget; built: Quiz | null; ways: ReviewWay[] }>();
    const prepared = (kind: QuizKind) => {
      let ready = builtFor.get(kind);
      if (!ready) {
        const target = targetFor(kind);
        const built = buildQuiz(kind, target, words, random, now);
        const ways = reviewWays(kind, { hasQuiz: !!built, hasLine: !!wordAt, hasAudio: canHear(entry), hasIpa: !!ipaText, canSpeak: canAskSpeaking() && !!built && !speakingPaused() });
        builtFor.set(kind, (ready = { target, built, ways }));
      }
      return ready;
    };
    // Pick the word: options that mean something else, whether or not the line has them
    let wordPick: { target: QuizTarget; built: Quiz | null } | undefined;
    const preparedPick = () => {
      if (!wordPick) {
        const target: QuizTarget = { ...targetFor('meaning'), byMeaning: true };
        wordPick = { target, built: buildQuiz('lyric', target, words, random, now) };
      }
      return wordPick;
    };
    // The first plan the word can be asked: its way is one it has, with the line it needs
    let plan = plans.find((p) => {
      // No line to ask it from: its options aren't worked out just to find that out (LYR-520)
      if (p.needsLine && !wordAt) return false;
      // From the meaning alone, which every word here has: typed, or picked when there are other words to pick from
      if (p.way === 'word') return !!p.typed || !!preparedPick().built;
      return prepared(p.kind).ways.includes(p.way);
    });
    // With one or two saved words there are too few others to pick from, so the word is typed (LYR-420)
    if (!plan && !force && !types && !prepared('meaning').built && !prepared('lyric').built) plan = typedPlan();
    if (!plan) continue;
    const { kind, way } = plan;
    counts.set(way, (counts.get(way) ?? 0) + 1);
    if (way === 'word' && plan.typed) {
      // No line at all, so the meaning is one of the word's own, not another song's
      const own = pickContext(entry, focus);
      const meaning = answerFor(entry, own) ?? answer;
      const target: QuizTarget = { entry, answer: meaning, partOfSpeech: own?.partOfSpeech, songId: own?.songId };
      // Other words are only for the hint's Pick from 4
      const options = buildLyricQuiz(target, words, random, now) ?? { options: [entry.word], answerIndex: 0 };
      yield { way, listen: false, speak: false, entry, kind, quiz: options, typeId: plan.id, typed: true, hint: meaning, target };
      continue;
    }
    const { target: seen, built } = way === 'word' ? preparedPick() : prepared(kind);
    const ipa = way.endsWith('ipa') ? ipaText : undefined;
    const speak = way === 'speak';
    const listen = way.endsWith('listen');
    // Heard, words said the same way can't be options, so those quizzes pick again
    const target: QuizTarget = listen ? { ...seen, byEar: true } : seen;
    // Spelling is typed, so it needs no options, but other words make it one when there are enough
    const quiz = (listen ? buildQuiz(kind, target, words, random, now) : null) ?? built ?? { options: [entry.word], answerIndex: 0 };
    const otherTranslation =
      other && line && other.originalLyrics && other.translations ? lineTranslation(other as Song, line) ?? undefined : undefined;
    const lineSong = other ?? (context?.songId ? songs.find((x) => x.id === context.songId) : undefined);
    const englishLine = line && hasEnglishTranslation(lineSong) ? (other ? otherTranslation : contextTranslation(lineSong as Song, line, context?.translation)) : undefined;
    yield {
      way,
      listen,
      speak,
      ipa,
      entry,
      kind,
      quiz,
      line,
      wordAt,
      typeId: plan.id,
      typed: plan.typed,
      noTranslation: plan.noTranslation,
      lineAfter: way === 'word' || undefined,
      blindAudio: plan.blindAudio,
      hint: way === 'word' ? answer : kind === 'lyric' ? (wordAt && (other ? otherTranslation : context?.translation?.trim())) || answer : undefined,
      target,
      lineTranslation: englishLine,
      unsaved: other
        ? {
            songId: other.id,
            songName: other.songName || 'Untitled',
            artistName: other.artistName || undefined,
            translation: otherTranslation,
            definition: answer,
            partOfSpeech: context?.partOfSpeech,
          }
        : undefined,
    };
  }
}

/** The first `size` items, the rest not built */
function firstItems(items: Iterator<ReviewItem>, size: number): ReviewItem[] {
  const taken: ReviewItem[] = [];
  while (taken.length < size) {
    const next = items.next();
    if (next.done) break;
    taken.push(next.value);
  }
  return taken;
}

const phraseWordKey = (word: string) => removeSpecialChars(word).replace(/['’]/g, '').toLowerCase();

/** The words (lowercased, no apostrophes) of the saved phrases, by language, e.g. dreh and durch for "dreh' durch" */
function phraseWordsOf(words: WordEntry[]): Map<string, Set<string>> {
  const result = new Map<string, Set<string>>();
  for (const w of words) {
    if (isCjkWord(w.word) || !/\s/.test(w.word.trim())) continue;
    const set = result.get(w.language) ?? new Set<string>();
    lineWords(w.word).forEach((part) => set.add(phraseWordKey(part)));
    result.set(w.language, set);
  }
  return result;
}

/** Whether a word is asked by itself: not a single word that is part of a saved phrase of its language */
export function askedAlone(all: WordEntry[]): (w: WordEntry) => boolean {
  const inPhrases = phraseWordsOf(all);
  return (w) => isCjkWord(w.word) || /\s/.test(w.word.trim()) || !inPhrases.get(w.language)?.has(phraseWordKey(w.word));
}

/** Whether Review asks a word on its own at all, due or not: not one ignored in lines, or part of a saved phrase */
export const asksWord = (all: WordEntry[]) => {
  const alone = askedAlone(all);
  return (w: WordEntry) => !isIgnoredForLines(w.word, w.language) && alone(w);
};

/**
 * The words due for review. A single word that is part of a saved phrase of the same language
 * (`all` is every saved word, by default `words`) isn't asked on its own: the phrase is.
 */
export const dueWords = (words: WordEntry[], now: number, all: WordEntry[] = words, skills?: readonly Skill[]) => {
  const alone = askedAlone(all);
  return words.filter((w) => {
    if (!isDue(w, now) || isIgnoredForLines(w.word, w.language)) return false;
    // Words whose ticked skills are all full add no points, so they're not asked
    if (skills && !dueTypes(w, now, skills).length) return false;
    return alone(w);
  });
};

/** How many words are due in each language, as the review picker shows them, leaving out excluded languages */
export function dueCountsByLanguage(words: WordEntry[], now: number, isExcluded: (language: string) => boolean = () => false, skills?: readonly Skill[]): Record<string, number> {
  const due: Record<string, number> = {};
  for (const w of dueWords(words, now, words, skills)) {
    if (canReview(w) && !isExcluded(w.language)) due[w.language] = (due[w.language] ?? 0) + 1;
  }
  return due;
}

/**
 * Words by language and by the skills they could be asked about now (dueSkillMask, 0 to 15): row[mask]
 * is how many. Worked out once, so the review picker's skill toggles count from it without going through
 * every saved word's quiz types again on each tap.
 */
export type SkillTally = Record<string, number[]>;

export function tallyBySkills(words: readonly WordEntry[], now: number): SkillTally {
  const tally: SkillTally = {};
  for (const w of words) (tally[w.language] ??= new Array(1 << SKILLS.length).fill(0))[dueSkillMask(w, now)]++;
  return tally;
}

/** The due words of tallyBySkills for the picker: dueCountsByLanguage's words, before the skill filter */
export function dueTally(words: WordEntry[], now: number, isExcluded: (language: string) => boolean = () => false): SkillTally {
  return tallyBySkills(dueWords(words, now, words).filter((w) => canReview(w) && !isExcluded(w.language)), now);
}

/**
 * How many words of each language a tally has for the ticked skills, the same as filtering by
 * dueTypes(word, now, skills); with no skills (all four ticked) every word counts
 */
export function countsForSkills(tally: SkillTally, skills?: readonly Skill[]): Record<string, number> {
  const want = skills ? skillMask(skills) : 0;
  const counts: Record<string, number> = {};
  for (const [language, row] of Object.entries(tally)) {
    const n = row.reduce((sum, count, mask) => sum + (!skills || mask & want ? count : 0), 0);
    if (n) counts[language] = n;
  }
  return counts;
}

/** Review session sizes to pick from when more words are due than the smallest */
export const REVIEW_SIZES = [5, 10, 20];

/** How many words the Review done screen's "more" button adds */
export const MORE_REVIEW_SIZE = REVIEW_SIZES[0];

/** The Review done button's label */
export const moreWordsLabel = (count: number) => `${count} more ${count === 1 ? 'word' : 'words'}`;

/** How many words "more words" asks: the size of the round just done, even under 5 (5 only when nothing says) */
export function moreRoundSize(sessionLength: number, startSize: number, pickedSize: number): number {
  return Math.max(sessionLength, startSize, pickedSize) || MORE_REVIEW_SIZE;
}

/**
 * The words for a session of `size`: the ones waiting longest (buildReviewItems' order), shuffled
 * so one language's words don't all come in a row
 */
export function pickReviewItems(items: ReviewItem[], size: number, random = Math.random): ReviewItem[] {
  return shuffle(items.slice(0, size), random);
}

/** How many words the review shown when the app opens asks */
export const LAUNCH_REVIEW_SIZE = 10;

/** Words in a session started from the song that's playing */
export const SONG_REVIEW_SIZE = 8;

/** The song's saved words that are due and can be asked */
export const songDueWords = (songId: string, words: WordEntry[], now = Date.now()) =>
  dueWords(
    words.filter((w) => w.contexts?.some((c) => c.songId === songId)),
    now,
    words
  ).filter(canReview);

/** A review of the song's due words, the ones needing it most first, capped at SONG_REVIEW_SIZE */
export function buildSongReview(songId: string, words: WordEntry[], songs: ReviewSong[], size = SONG_REVIEW_SIZE): ReviewItem[] {
  return buildDueReview(songDueWords(songId, words), words, songs, size);
}

/** Quizzes for the first `size` of these due words, the ones needing it most first */
export function buildDueReview(due: WordEntry[], words: WordEntry[], songs: ReviewSong[], size: number): ReviewItem[] {
  return due.length ? firstItems(reviewItems(due, words, undefined, undefined, songs), size) : [];
}

/** Songs opened within this long count as recent for the launch review */
export const RECENT_SONG_MS = 7 * 24 * 60 * 60 * 1000;
/** After a longer absence, this many songs opened before it count as recent */
export const RECENT_SONGS_AFTER_ABSENCE = 3;

/**
 * Picks for the review shown when the app opens, one at a time from each song's queue. `queue` lists what
 * can be asked for some due words, and `idsOf` the words one pick asks, so none is asked twice
 */
function pickLaunch<T>(
  { songs, words, now, size }: { songs: ReviewSong[]; words: WordEntry[]; now: number; size: number },
  queue: (due: WordEntry[]) => Iterable<T>,
  idsOf: (item: T) => string[],
  onTake?: (item: T) => void
): T[] {
  const due = dueWords(words, now, words).filter(canReview);
  if (!due.length) return [];
  const sorted = songs.filter((s) => !s.archivedAt).sort((a, b) => (b.lastOpenedAt ?? 0) - (a.lastOpenedAt ?? 0));
  let recentCount = sorted.filter((s) => now - (s.lastOpenedAt ?? 0) <= RECENT_SONG_MS).length;
  if (!recentCount) recentCount = RECENT_SONGS_AFTER_ABSENCE;
  const picked: T[] = [];
  const taken = new Set<string>();
  // Items come one at a time, so only the quizzes the review takes are built
  const queueFor = (from: WordEntry[]): Iterator<T> | null => (from.length ? queue(from)[Symbol.iterator]() : null);
  const songQueue = (song: { id: string }) => queueFor(due.filter((w) => w.contexts?.some((c) => c.songId === song.id)));
  /** Takes the queue's next item whose words aren't asked yet; false when there is none left */
  const takeNext = (from: Iterator<T>): boolean => {
    for (let next = from.next(); !next.done; next = from.next()) {
      const ids = idsOf(next.value);
      if (ids.some((id) => taken.has(id))) continue;
      picked.push(next.value);
      ids.forEach((id) => taken.add(id));
      onTake?.(next.value);
      return true;
    }
    return false;
  };
  const fillFrom = (from: Iterator<T> | null) => {
    while (from && picked.length < size && takeNext(from));
  };
  // Recent songs share the review a word at a time; older ones fill what is left one song at a time
  const recentQueues = sorted.slice(0, recentCount).map(songQueue).filter((q): q is Iterator<T> => !!q);
  while (picked.length < size && recentQueues.length) {
    for (let i = 0; i < recentQueues.length && picked.length < size; ) {
      if (takeNext(recentQueues[i])) i++;
      else recentQueues.splice(i, 1);
    }
  }
  for (const song of sorted.slice(recentCount)) {
    if (picked.length >= size) break;
    fillFrom(songQueue(song));
  }
  // Still short (e.g. words saved from Look Up, or whose song was deleted): due words in no song
  // asked yet, leaving out ones from archived songs
  if (picked.length < size) {
    const archived = new Set(songs.filter((s) => s.archivedAt).map((s) => s.id));
    fillFrom(queueFor(due.filter((w) => !taken.has(w.id) && !w.contexts?.some((c) => c.songId && archived.has(c.songId)))));
  }
  return picked;
}

/**
 * The review to show when the app opens: due words from the songs opened in the last 7 days,
 * taken from each in turn so one song doesn't fill the review. If the last song was opened longer
 * ago than that (the user was away), the 3 songs opened last count as recent instead. What is
 * left over is topped up from older songs, most recent first. Archived songs are skipped. Each
 * song's words keep buildReviewItems' order, tricky ones and the ones waiting longest first; the
 * session shuffles them.
 */
export function buildLaunchReview(
  songs: ReviewSong[],
  words: WordEntry[],
  now = Date.now(),
  size = LAUNCH_REVIEW_SIZE,
  random = Math.random
): ReviewItem[] {
  // The ways words are asked are balanced over the whole review, not each song's part
  const counts = new Map<ReviewWay, number>();
  return pickLaunch(
    { songs, words, now, size },
    (due) => reviewItems(due, words, random, new Map(counts), songs),
    (item) => [item.entry.id, ...(item.lineTyping?.graded.map((g) => g.entry.id) ?? [])],
    (item) => {
      if (item.way) counts.set(item.way, (counts.get(item.way) ?? 0) + 1);
    }
  );
}

/**
 * The words buildLaunchReview would ask, in its order, without building any quiz: building one
 * compares the word with every saved word, so the review picker builds them one at a time instead
 * and shows the first quiz at once. A word whose quiz can't be made is skipped when it's built.
 */
export function launchReviewWords(songs: ReviewSong[], words: WordEntry[], now = Date.now(), size = LAUNCH_REVIEW_SIZE): WordEntry[] {
  return pickLaunch({ songs, words, now, size }, (due) => orderDueWords(due, songs, words), (w) => [w.id]);
}

/** Every way Review can ask a word, to try one out: how it's asked, and which words suit it */
export interface QuizType {
  id: string;
  label: string;
  description: string;
  icon: string;
  way: ReviewWay;
  kind: QuizKind;
  /** The levels of words that take it, since a Recalled word's lyric quiz is typed and the others picked */
  levels?: MasteryLevel[];
  needsLine?: boolean;
  /** Asked without the translation shown, which earns more */
  noTranslation?: boolean;
  /** Asked without the word's audio to hear, which earns more; a hint shows it and halves the points */
  blindAudio?: boolean;
  /** The word is typed instead of picked from options */
  typed?: boolean;
}

/** How a quiz type is asked, for building it */
export interface QuizPlan {
  id?: string;
  way: ReviewWay;
  kind: QuizKind;
  needsLine?: boolean;
  typed?: boolean;
  noTranslation?: boolean;
  blindAudio?: boolean;
}

const planOf = (type: QuizType): QuizPlan => ({
  id: type.id,
  way: type.way,
  kind: type.kind,
  needsLine: type.needsLine,
  typed: type.typed,
  noTranslation: type.noTranslation,
  blindAudio: type.blindAudio,
});

/** Type the word: the one quiz that needs no other words */
const typedPlan = () => planOf(ALL_QUIZ_TYPES.find((q) => q.id === 'meaning-typed')!);

const ALL_QUIZ_TYPES: QuizType[] = [
  { id: 'meaning', label: 'Pick the meaning', description: 'See the word, pick what it means', icon: 'list-outline', way: 'meaning', kind: 'meaning' },
  { id: 'meaning-ipa', label: 'Meaning from IPA', description: 'See only the IPA, pick the meaning', icon: 'text-outline', way: 'meaning-ipa', kind: 'meaning' },
  { id: 'meaning-listen', label: 'Meaning from audio', description: 'Hear the word, pick the meaning', icon: 'ear-outline', way: 'meaning-listen', kind: 'meaning' },
  { id: 'say-word', label: 'Say the word', description: 'See the word and say it out loud', icon: 'mic-outline', way: 'speak', kind: 'meaning' },
  { id: 'say-word-blind', label: 'Say the word: no audio', description: 'The same, without the recording to hear; Hint plays it', icon: 'mic-off-outline', way: 'speak', kind: 'meaning', blindAudio: true },
  { id: 'lyric', label: 'Fill in the blank: pick', description: 'A lyric line with the word blanked out, pick it from options', icon: 'ellipsis-horizontal', way: 'lyric', kind: 'lyric', needsLine: true },
  { id: 'lyric-blind', label: 'Fill in the blank: no translation', description: 'The same, without the translation to go by', icon: 'eye-off-outline', way: 'lyric', kind: 'lyric', needsLine: true, noTranslation: true },
  { id: 'lyric-typed-blind', label: 'Type in the blank: no translation', description: 'Typed, without the translation to go by', icon: 'eye-off-outline', way: 'lyric', kind: 'lyric', needsLine: true, noTranslation: true, typed: true },
  { id: 'word-pick', label: 'Pick the word', description: 'See only the meaning, pick the word', icon: 'swap-horizontal-outline', way: 'word', kind: 'lyric' },
  { id: 'meaning-typed', label: 'Type the word', description: 'See only the meaning and type the word', icon: 'create-outline', way: 'word', kind: 'lyric', typed: true },
  { id: 'lyric-typed', label: 'Type in the blank', description: 'The same, typed', icon: 'create-outline', way: 'lyric', kind: 'lyric', needsLine: true, typed: true },
  { id: 'lyric-listen', label: 'Hear the word', description: 'Hear the word, pick it from options', icon: 'ear-outline', way: 'lyric-listen', kind: 'lyric' },
  { id: 'lyric-listen-typed', label: 'Type what you hear', description: 'Hear the word and type it', icon: 'ear-outline', way: 'lyric-listen', kind: 'lyric', typed: true },
  { id: 'lyric-ipa', label: 'Spell from IPA', description: 'See the IPA and type the word', icon: 'text-outline', way: 'lyric-ipa', kind: 'lyric' },
  { id: 'say-gap', label: 'Say the missing word', description: 'A line with a gap and its translation, say the word that fits', icon: 'mic-outline', way: 'speak', kind: 'lyric', needsLine: true },
  { id: 'say-gap-blind', label: 'Say the missing word: no translation', description: 'The same, without the translation to go by', icon: 'mic-off-outline', way: 'speak', kind: 'lyric', needsLine: true, noTranslation: true },
];

/**
 * Quiz type ids from easiest to hardest, the one place the difficulty order lives: the quiz types list
 * follows it, and picking types by mastery level can reuse it (low levels the first ones, high the last).
 * Picking from options beats producing the answer; having the translation beats going without it.
 */
export const QUIZ_TYPE_ORDER: string[] = [
  'meaning', // word shown, pick the meaning from options
  'word-pick', // only the meaning, pick the word from options
  'lyric', // line with a gap and its translation, pick the word
  'meaning-listen', // only the sound, but picking the meaning from options
  'lyric-listen', // only the sound, pick the spelling from options
  'lyric-listen-typed', // only the sound, type the word
  'meaning-ipa', // only the IPA, pick the meaning from options
  'say-word', // word shown, say it: no options, but it's read aloud
  'lyric-blind', // gap line without the translation, pick the word
  'lyric-typed', // gap line with the translation, type the word
  'meaning-typed', // only the meaning, type the word
  'say-gap', // gap line with the translation, say the word from memory
  'lyric-ipa', // IPA shown, type the spelling with no options
  'lyric-typed-blind', // gap line without the translation, type the word
  'say-gap-blind', // gap line without the translation, say the word from memory
];

/** 0 for the easiest quiz type, up; unknown ids sort last */
export const quizTypeRank = (id: string) => {
  const i = QUIZ_TYPE_ORDER.indexOf(id);
  return i < 0 ? QUIZ_TYPE_ORDER.length : i;
};

export const QUIZ_TYPES: QuizType[] = [...ALL_QUIZ_TYPES].sort((a, b) => quizTypeRank(a.id) - quizTypeRank(b.id));

/** A round of one quiz type with words of the language that suit it; answers count like a review's */
export function buildTypeItems(type: QuizType, language: string, words: WordEntry[], songs: ReviewSong[], size = 5): ReviewItem[] {
  const pool = words.filter((w) => w.language === language && !isIgnoredForLines(w.word, w.language) && (!type.levels || type.levels.includes(w.masteryLevel ?? 'Seen')));
  const shuffled = shuffle(pool);
  // Built a few words at a time, since every quiz is compared with all the saved words and building
  // them all is slow; most words suit a type, so the first few are enough
  const force = planOf(type);
  const counts = new Map<ReviewWay, number>();
  const items: ReviewItem[] = [];
  const chunk = Math.max(size * 2, 4);
  for (let i = 0; i < shuffled.length && items.length < size; i += chunk) {
    items.push(...buildReviewItems(shuffled.slice(i, i + chunk), words, Math.random, counts, songs, force).map((it) => ({ ...it, forced: true })));
  }
  return items.slice(0, size);
}

/** One word asked as the given quiz type, to preview it; null when the word can't take it */
export function buildPreviewItem(typeId: string, entry: WordEntry, words: WordEntry[], songs: ReviewSong[]): ReviewItem | null {
  const type = ALL_QUIZ_TYPES.find((t) => t.id === typeId);
  if (!type) return null;
  const item = buildReviewItems([entry], words, Math.random, new Map(), songs, planOf(type))[0];
  return item ? { ...item, forced: true } : null;
}

/**
 * One remembered word of a review carried on after a reload or restart: asked as the quiz type it was
 * going to be asked as when the word still takes it, else as its next one. Never a whole-line quiz,
 * which would ask several remembered words at once and shrink the review's count.
 */
export function resumedReviewItem(
  entry: WordEntry,
  typeId: string | undefined,
  words: WordEntry[],
  songs: ReviewSong[],
  counts: Map<ReviewWay, number> = new Map(),
  skills?: readonly Skill[]
): ReviewItem | null {
  const type = typeId ? ALL_QUIZ_TYPES.find((t) => t.id === typeId) : undefined;
  if (type) {
    const same = reviewItems([entry], words, Math.random, counts, songs, planOf(type)).next();
    if (!same.done) return same.value;
  }
  const next = reviewItems([entry], words, Math.random, counts, songs, undefined, { lines: false, keepOrder: true, skills }).next();
  return next.done ? null : next.value;
}

/** The picked version of each typed gap quiz, which its Hint can switch to (same word and line) */
const PICK_VERSIONS: Record<string, string> = { 'lyric-typed': 'lyric', 'lyric-typed-blind': 'lyric-blind', 'lyric-listen-typed': 'lyric-listen', 'meaning-typed': 'meaning-typed' };

/**
 * The same quiz asked as picking from 4 options, for a typed one that has options to pick from; null
 * when it can't be (not typed, spelled from IPA, said aloud, a whole line, or no other words for options).
 * The answer is then a hinted one: it's worth less and ticks no quiz type off.
 */
export function pickVersionOf<T extends { typeId?: string; typed?: boolean; speak?: boolean; lineTyping?: unknown; quiz: Quiz }>(item: T): T | null {
  const typeId = item.typeId && PICK_VERSIONS[item.typeId];
  if (!typeId || !item.typed || item.speak || item.lineTyping || item.quiz.options.length < 2) return null;
  return { ...item, typed: false, typeId };
}

/** The quiz type a question was asked as, from how WordQuiz was set up; the id is one of QUIZ_TYPES */
export function quizTypeId(o: { kind: QuizKind; spoken?: boolean; ipa?: boolean; listen?: boolean; typed?: boolean; blind?: boolean; wordOnly?: boolean; switched?: boolean }): string {
  // Type the word stays itself when its Hint switched it to picking from 4
  if (o.wordOnly) return o.typed || o.switched ? 'meaning-typed' : 'word-pick';
  if (o.spoken) return o.kind === 'meaning' ? (o.blind ? 'say-word-blind' : 'say-word') : o.blind ? 'say-gap-blind' : 'say-gap';
  if (o.ipa) return o.kind === 'meaning' ? 'meaning-ipa' : 'lyric-ipa';
  if (o.listen) return o.kind === 'meaning' ? 'meaning-listen' : o.typed ? 'lyric-listen-typed' : 'lyric-listen';
  if (o.kind === 'meaning') return 'meaning';
  if (o.typed) return o.blind ? 'lyric-typed-blind' : 'lyric-typed';
  return o.blind ? 'lyric-blind' : 'lyric';
}

/** The skills the review picker asks about, kept for next time: all four to start with */
export const DEFAULT_REVIEW_SKILLS: Skill[] = [...SKILLS];
export const isReviewSkills = (v: unknown): v is Skill[] =>
  Array.isArray(v) && v.every((s) => SKILLS.includes(s as Skill));
/** The ticked skills in skill order, or undefined (no filter) when all four are ticked */
export const skillFilter = (picked: readonly Skill[]): Skill[] | undefined => {
  const ticked = SKILLS.filter((s) => picked.includes(s));
  return ticked.length === SKILLS.length ? undefined : ticked;
};
/** Ticks or unticks a skill; the last one can be unticked too (the picker then disables Start review) */
export const toggleSkill = (picked: readonly Skill[], skill: Skill): Skill[] =>
  picked.includes(skill) ? picked.filter((s) => s !== skill) : SKILLS.filter((s) => s === skill || picked.includes(s));

/**
 * The saved words "more words" falls back on once nothing is due: the round's languages, not already in
 * the round. With skills ticked (the picker's filter), only words with a quiz left for them.
 */
export function extraPool(words: WordEntry[], inRound: ReadonlySet<string>, languages: ReadonlySet<string>, isExcluded: (language: string) => boolean, now: number, skills?: readonly Skill[]): WordEntry[] {
  return words.filter(
    (w) => !inRound.has(w.id) && languages.has(w.language) && !isIgnoredForLines(w.word, w.language) && canReview(w) && !isExcluded(w.language) && (!skills || askableTypes(w, now, skills).length > 0)
  );
}
