import AsyncStorage from '@react-native-async-storage/async-storage';
import { FRAME_PADDING_DEFAULT } from '../utils/framePadding';
import { perfMark } from '../utils/perfLog';
import { pointsEarned } from '../utils/earnedPoints';
import { v4 as uuidv4 } from 'uuid';
import { create } from 'zustand';
import { GOOGLE_SEARCH_URL } from '../constants/urls';
import { persist, allowWrites, noteLoaded, noteLoadFailed, loadFailed } from '../services/storageWrites';
import { forgetSynced } from '../services/sync/wiped';
import { replaceEmDashes } from '../utils/deeplTranslation';
import { fixLookalikes, fixWordLookalikes, hasCyrillic } from '../utils/lookalikes';
import { trimRunOnContext } from '../utils/books/sentences';
import { languagesOrGuess } from '../utils/guessSongLanguage';
import { isAutomaticallyIgnored, setAutomaticIgnoreEnv, type WordPlace } from '../utils/automaticIgnores';
import { followOpenedLanguage } from '../utils/openedLanguage';
import { MASTERY_LEVELS, MasteryLevel, Song, toMasteryLevel, Translation, WordContext, AnswerDetails, WordEntry } from '../types';
import type { WiktionaryAudio } from '../utils/wiktionary';
import { answerChanges, lineAnswerChanges, QuizKind, sayItChanges, streakDay } from '../utils/wordQuiz';
import { ActivityLog, addActivity, DayActivity } from '../utils/activity';
import { findCaseTwin, findSavedWord, hasSpelling, linkForms, lowercaseEntry, mergeWordEntries, savedWordFinder, splitForm, withCaseTwin } from '../utils/wordForms';
import { phraseTogether } from '../utils/splitGap';
import { mergeCaseTwins } from '../utils/caseTwins';
import { getLanguageNameFromCode, isSameLanguage, languageKey, withLanguageName } from '../constants/languages';
import type { PortugueseVariant } from '../languages/portuguese';
import { answerEvent, levelChangeEvent, rekeyHistory, withWordEvent } from '../utils/wordHistory';
import { logReviewAnswer, wordMeaning } from '../utils/reviewLog';
import { setLineTypingEnv } from '../utils/lineTyping';
import { canPlayLinesByEar, type MusicSourceId } from '../utils/musicSources';
import { setCurrentMusicSource } from '../services/musicSource';
import type { PageAnswer } from '../utils/vocabTest';
import { languagesBelowA1 } from '../utils/cefr';
import { addToKnownList, isBareKnownWord, makeKnownListChecker, relistDeletedWords, removeFromKnownList, type KnownBatch, type KnownLists } from '../utils/knownList';
import { SKILLS } from '../utils/skills';
import { sayLineEarn } from '../utils/sayLine';
import { wordSaidChanges } from '../utils/sayWord';
import { afterLineBoost, afterSayBonus, afterRetryMiss, askedMeaningKey, sayItType, definitionInLine, skillPoints, migrateToSkills, rekeySenses, scoreLevel, splitSenses, setBelowA1, setSpeakingOff, skillsForLevel, skillsForAll, skillsForSetting, skillsForGuess, skillScores, wordScore, type PickedChange, type Skill, type SkillChanges, type SkillSetting } from '../utils/skills';
import type { DeeplTitle } from '../utils/deeplTranslation';
import { LEARN_SETTINGS_KEY, readDisplaySettings, noteDisplaySettings, writeDisplaySettings } from '../services/platformSettings';

const SONGS_KEY = '@lyricsionary_songs';
export const WORDS_KEY = '@lyricsionary_words';
const SKILLS_MIGRATED_KEY = '@lyricsionary_skills_migrated';
// Words with several meanings got a Meaning bar for each (LYR-80), once
const SENSES_MIGRATED_KEY = '@lyricsionary_senses_migrated';
const CASE_TWINS_MERGED_KEY = '@lyricsionary_case_twins_merged';
const SPEAKING_OFF_KEY = '@lyricsionary_speaking_off';

/** An answer as the review log keeps it */
const logItem = (w: WordEntry, at: number, correct: boolean, type?: string, hinted?: boolean) => ({
  wordId: w.id,
  word: w.word,
  language: w.language,
  ...(wordMeaning(w) ? { meaning: wordMeaning(w) } : {}),
  ...(type ? { type } : {}),
  correct,
  ...(hinted ? { hinted } : {}),
  at,
});

/** A word whose contexts were edited: an edited definition keeps its meaning's progress and answers (LYR-80) */
const keepEditedMeaning = (before: WordEntry, next: WordEntry): WordEntry => ({
  ...next,
  ...(next.senses ? { senses: rekeySenses(before, next) } : {}),
  ...rekeyHistory(before, next),
});

/** The skill points an answer moved a word by, all its skills added up */
const pointsMoved = (before: WordEntry, after: WordEntry) => {
  const sum = (w: WordEntry) => Object.values(skillScores(w)).reduce((a, b) => a + (b ?? 0), 0);
  return sum(after) - sum(before);
};

/**
 * Puts an answer its word already has into the running review's log, when it isn't there: it was saved just before the
 * review was left, or on the other device that held the review (LYR-682)
 */
export function logSavedAnswer(before: WordEntry, saved: WordEntry, answeredAt: number) {
  const e = saved.history?.find((x) => typeof x.correct === 'boolean' && !x.retry && x.at >= answeredAt);
  if (e) void logReviewAnswer({ ...logItem(saved, e.at, !!e.correct, e.type, e.hinted), points: pointsMoved(before, saved) });
}

/** What puts a word's skills back to how they are now */
const skillsUndo = (get: () => AppState, id: string): (() => Promise<void>) | undefined => {
  const word = get().words.find((w) => w.id === id);
  if (!word) return undefined;
  const { quizTypes, skillCarry, refresh, senses } = word;
  return () => get().restoreWordSkills(id, { quizTypes, skillCarry, refresh, senses });
};

/** The word with the level its score stands for (skills.ts) */
const withScoreLevel = (w: WordEntry): WordEntry => {
  const masteryLevel = scoreLevel(wordScore(w));
  return masteryLevel === w.masteryLevel ? w : { ...w, masteryLevel };
};
const IGNORED_WORDS_KEY = '@lyricsionary_ignored_words';
const KNOWN_LISTS_KEY = '@lyricsionary_known_lists';
const KNOWN_BATCHES_KEY = '@lyricsionary_known_batches';
const VOCAB_RESULTS_KEY = '@lyricsionary_vocab_results';
const BARE_KNOWN_MOVED_KEY = '@lyricsionary_bare_known_moved';
const EXCLUDED_LANGUAGES_KEY = '@lyricsionary_excluded_languages';
const COMPOUND_SPLITS_KEY = '@lyricsionary_compound_splits';
const ACTIVITY_KEY = '@lyricsionary_activity';
const REVIEW_REMINDER_KEY = '@lyricsionary_review_reminder';
const AUTO_UPDATE_KEY = '@lyricsionary_auto_update_on_resume';
const APPLY_NEXT_LAUNCH_KEY = '@lyricsionary_apply_updates_next_launch';
const WORD_QUIZ_NOTIFICATION_KEY = '@lyricsionary_word_quiz_notification';

export interface IgnoredWord {
  word: string;
  language: string;
  // Still shows (and fetches) its IPA above the word in Learn, e.g. city names
  keepIpa?: boolean;
  // Not ignored: a name or a word of a known language the user unignored (automaticIgnores.ts, LYR-641)
  kept?: boolean;
}

// Automatic lyrics + translation flow started from the now playing notification
export interface AutoFetch {
  songName: string;
  artistName: string;
  step: 'lyrics' | 'translation' | 'translating';
  /** The song saved when its lyrics arrived, which the translation is filled into */
  songId?: string;
}

/** Whether a word is ignored, by the user or as a name or a word of a language they know; `place` tells the last better */
export const isWordIgnored = (ignoredWords: IgnoredWord[], word: string, language: string, place?: WordPlace) => {
  const own = ignoredWords.find((w) => w.word === word.toLowerCase() && w.language === language);
  return own ? !own.kept : isAutomaticallyIgnored(word, language, place);
};

/** Whether a language (name or code) is left out of Review and CEFR levels, e.g. one loaded just to try */
export const isLanguageExcluded = (excludedLanguages: string[], language: string) =>
  excludedLanguages.includes(languageKey(language));

export const isIpaKept = (ignoredWords: IgnoredWord[], word: string, language: string) =>
  ignoredWords.some((w) => w.keepIpa && w.word === word.toLowerCase() && w.language === language);

// isWordIgnored for checking many words, e.g. every word of every song, with one lookup each
export type IgnoredWordChecker = (word: string, language: string, place?: WordPlace) => boolean;
export function makeIgnoredWordChecker(ignoredWords: IgnoredWord[]): IgnoredWordChecker {
  const keys = new Map(ignoredWords.map((w) => [`${w.language}\u0000${w.word}`, !w.kept]));
  return (word, language, place) => keys.get(`${language}\u0000${word.toLowerCase()}`) ?? isAutomaticallyIgnored(word, language, place);
}

// Learn display settings kept across app restarts. Not showTranslations, which follows the
// current song's selected translation languages.
const LEARN_SETTINGS = ['fontSize', 'blurTranslations', 'showMasteryLevelColors', 'showIpa', 'showIpaBrackets', 'showEmoji', 'showLineFlags', 'showMeaning', 'showSections', 'reverseLyrics', 'wideWordSpacing', 'annotationGap', 'framePadding', 'highlightNewWords', 'quietKnownWords', 'autoLineByLine', 'autoPlayAudio', 'autoSave', 'portugueseVariant', 'titleAsLyrics'] as const;
export type LearnSettings = Pick<AppState, (typeof LEARN_SETTINGS)[number]>;

interface AppState {
  songs: Song[];
  words: WordEntry[];
  ignoredWords: IgnoredWord[];
  /** Words known at 100% kept as plain spellings per language, not saved words (knownList.ts) */
  knownLists: KnownLists;
  /** The words added to the known lists together, newest last, to take back together */
  knownBatches: KnownBatch[];
  /** The last vocabulary test's answers for each language, to use its result again without redoing it */
  vocabResults: Record<string, { at: number; answers: PageAnswer[]; rebuilt?: boolean }>;
  saveVocabResult: (language: string, answers: PageAnswer[], rebuilt?: boolean) => Promise<void>;
  excludedLanguages: string[];  // languageKey of the languages left out of Review and CEFR levels
  compoundSplits: Record<string, string[]>;  // Manual compound word splits, keyed by lowercase word
  currentSongId: string | null;
  webUrl: string;
  webSite: { url: string; favicon: string | null; translating: boolean };  // What the Web tab's page is, for the tab icon
  scrapeTargetTab: number;
  scrapeTargetLanguage: string | null;  // The target translation tab's language, null for the original
  editorFilledTabs: number[];  // The Editor's tabs with lyrics (0 the original), which Web doesn't fill on its own
  deeplLineMap: number[] | null;  // Stores line mapping for DeepL translation
  deeplFillLines: number[] | null;  // When only some lines are translated: the original line each translated line fills
  deeplTitle: DeeplTitle | null;  // The song's title was sent too: as the first line, or on its own
  deeplChunks: string[] | null;  // Stores chunks for multi-chunk DeepL translation
  deeplCurrentChunk: number;  // Current chunk index being translated
  deeplTranslatedChunks: string[];  // Stores translated chunks
  fontSize: number;
  showTranslations: boolean;
  selectedTranslationLanguages: string[];
  blurTranslations: boolean;
  showMasteryLevelColors: boolean;
  showIpa: boolean;
  showIpaBrackets: boolean;  // Slashes or brackets around the IPA above words
  showEmoji: boolean;
  /** Multilingual songs: a flag in front of each line, and around words in another language (LYR-70) */
  showLineFlags: boolean;
  setShowLineFlags: (show: boolean) => void;
  showMeaning: boolean;  // The word's first saved meaning above it, cut short
  showSections: boolean;
  /** Learn shows the translation and blurs the original, to recall it from the meaning */
  reverseLyrics: boolean;
  /** More room between Learn's words, for easier tapping on a phone */
  wideWordSpacing: boolean;
  /** Space in px on each side of the meaning, IPA and emoji above a word, so neighbors don't touch */
  annotationGap: number;
  framePadding: number;
  setFramePadding: (framePadding: number) => void;
  /** Learn dims saved words and shows the new ones bright, instead of level colors */
  highlightNewWords: boolean;
  /** Learn's header draws the song title as a lyric line: level colors, meanings, IPA, tappable words */
  titleAsLyrics: boolean;
  /** Known words drop their IPA and emoji, which they no longer need */
  quietKnownWords: boolean;
  autoLineByLine: boolean;
  autoPlayAudio: boolean;
  /** Learn: a tapped word is saved at Seen with its line; off, only its card or Word Editor saves it */
  autoSave: boolean;
  portugueseVariant: PortugueseVariant;  // Which Portuguese IPA goes first: Brazilian or European
  matchedSongsSearchQuery: string | null;
  matchedSongsCount: number;
  isLoadingSong: boolean;
  autoFetch: AutoFetch | null;

  // Song actions
  loadSongs: () => Promise<void>;
  saveSong: (songName: string, artistName: string, originalLyrics: string, originalLanguages: string[], translations: Translation[], sourceUrl?: string, sourceUrlTitle?: string) => Promise<Song>;
  updateSong: (id: string, updates: Partial<Omit<Song, 'id' | 'createdAt'>>) => Promise<void>;
  deleteSong: (id: string) => Promise<void>;
  setCurrentSongId: (id: string | null) => void;
  trackSongOpen: (id: string) => Promise<void>;
  setMatchedSongs: (searchQuery: string | null, count: number) => void;
  setIsLoadingSong: (isLoading: boolean) => void;

  // Web actions
  setWebUrl: (url: string) => void;
  setWebSite: (site: Partial<AppState['webSite']>) => void;
  setScrapeTargetTab: (tab: number, language?: string | null) => void;
  setEditorFilledTabs: (tabs: number[]) => void;
  setDeeplLineMap: (lineMap: number[] | null) => void;
  setDeeplFillLines: (lines: number[] | null) => void;
  setDeeplTitle: (sent: DeeplTitle | null) => void;
  setDeeplChunks: (chunks: string[] | null) => void;
  setDeeplCurrentChunk: (index: number) => void;
  addDeeplTranslatedChunk: (translation: string) => void;
  resetDeeplTranslation: () => void;
  setAutoFetch: (autoFetch: AutoFetch | null) => void;

  // Learn actions
  setFontSize: (size: number) => void;
  toggleTranslations: () => void;
  setSelectedTranslationLanguages: (languages: string[]) => void;
  toggleBlurTranslations: () => void;
  toggleShowMasteryLevelColors: () => void;
  setShowIpa: (show: boolean) => void;
  toggleShowIpaBrackets: () => void;
  setShowEmoji: (show: boolean) => void;
  setShowMeaning: (show: boolean) => void;
  toggleShowSections: () => void;
  toggleReverseLyrics: () => void;
  cycleAnnotationGap: () => void;
  toggleWideWordSpacing: () => void;
  toggleHighlightNewWords: () => void;
  toggleTitleAsLyrics: () => void;
  toggleQuietKnownWords: () => void;
  toggleAutoLineByLine: () => void;
  setPortugueseVariant: (variant: PortugueseVariant) => void;
  toggleAutoPlayAudio: () => void;
  toggleAutoSave: () => void;
  loadLearnSettings: () => Promise<void>;

  // Word actions
  loadWords: () => Promise<void>;
  /** Languages (languageKey) Speaking is switched off for: its quizzes aren't asked and it's left out of scores */
  speakingOff: string[];
  setSpeakingOn: (language: string, on: boolean) => Promise<void>;
  addOrUpdateWord: (
    word: string,
    language: string,
    pronunciation?: string,
    contexts?: WordContext[],
    masteryLevel?: MasteryLevel,
    audio?: WiktionaryAudio[],
    pronunciationPT?: string
  ) => Promise<void>;
  /** Saves fetched recordings, leaving out ones flagged as wrong */
  setWordAudio: (id: string, audio: WiktionaryAudio[]) => Promise<void>;
  /** Flags a recording as wrong: removes it and keeps it from coming back; undo = restore */
  removeWordAudio: (id: string, url: string) => Promise<void>;
  restoreWordAudio: (id: string, item: WiktionaryAudio, index: number) => Promise<void>;
  /** Stars the recording that plays first and autoplays; undefined clears it */
  setWordMainAudio: (id: string, url: string | undefined) => Promise<void>;
  deleteWord: (id: string) => Promise<void>;
  /** Bulk edit in Words: many words at once */
  deleteWords: (ids: string[]) => Promise<void>;
  setWordsLevel: (ids: string[], level: MasteryLevel) => Promise<void>;
  /** One skill of a word set by hand to 0, 50 or 100 points (skillsForSetting) */
  /** `meaning` (a meaningKey) sets Meaning for one of a word's meanings only */
  /** Both give back what undoes them */
  setWordSkill: (id: string, skill: Skill, value: SkillSetting, meaning?: string) => Promise<(() => Promise<void>) | undefined>;
  /** Undo of a skill set by hand: the word's progress as it was (LYR-424) */
  restoreWordSkills: (id: string, progress: SkillChanges) => Promise<void>;
  /** All of a word's skills set to one value (the score ring's buttons) */
  setAllWordSkills: (id: string, value: SkillSetting) => Promise<(() => Promise<void>) | undefined>;
  /** The same skill of many words set at once */
  setWordsSkill: (ids: string[], skill: Skill, value: SkillSetting) => Promise<void>;
  /**
   * Picked words in Learn set all at once, one skill or all of them: saved ones change, the others are saved
   * with it, and none stay ignored. One change and one write, however many words, so the lyrics redraw once
   */
  setPickedWordsSkills: (
    picked: { word: string; pronunciation?: string; context: WordContext; savedId?: string }[],
    language: string,
    change: PickedChange
  ) => Promise<(() => Promise<void>) | undefined>;
  /** Merges a form saved apart into a word, e.g. voulez into veux, keeping its contexts and quiz answers */
  /** Links words as forms of a base word (or unlinks them when baseId is undefined); each stays its own saved word */
  linkForms: (ids: string[], baseId: string | undefined) => Promise<void>;
  /** Lowercases a saved word and its meanings; merges into the lowercase word when one is saved. Returns the word it ended up as */
  lowercaseWord: (id: string) => Promise<WordEntry | undefined>;
  /** Splits a merged form back out as its own word, with the contexts whose line has it */
  unmergeForm: (id: string, form: string) => Promise<void>;
  /** Puts a deleted word back as it was, e.g. on Undo */
  restoreWord: (entry: WordEntry) => Promise<void>;
  /** Changes saved word fields without counting it as a look up, e.g. a word type found later */
  updateWordEntry: (id: string, changes: Partial<Omit<WordEntry, 'id'>>) => Promise<void>;
  /** Several words' changes, by id, saved with one write */
  updateWordEntries: (changes: Map<string, Partial<Omit<WordEntry, 'id'>>>) => Promise<void>;
  /** Saves a word quiz answer, moving the word up a level when it has enough; returns the word before */
  /** `definition` is the meaning asked about, which gets the Meaning of a word with several (LYR-80) */
  /** A new word's meaning guessed on its card (LYR-335): 50 or 100 fills Meaning, 0 only notes the miss */
  guessMeaning: (id: string, points: 0 | 50 | 100, meaning: string | undefined, replaces?: number) => Promise<number | undefined>;
  recordQuizAnswer: (id: string, kind: QuizKind, correct: boolean, points?: number, hinted?: boolean, quizType?: string, definition?: string, hintPoints?: number, details?: AnswerDetails) => Promise<WordEntry | undefined>;
  /** The word said into the mic after a right review answer (LYR-205): counts as Say the word, 5 points less for each hint */
  recordSayIt: (id: string, hints: number) => Promise<void>;
  /** A saved word said right from Word Details (LYR-375): its next Speaking quiz type, unless Speaking rests or is full */
  recordWordSaid: (id: string, bonus?: boolean) => Promise<void>;
  /** Each saved word's result in a whole-line typing quiz (line-listen, line-translate), saved with one write */
  recordLineAnswer: (lineTypeId: string, results: { id: string; correct: boolean; noQuickBonus?: boolean }[], line?: string, details?: AnswerDetails) => Promise<void>;
  /** Gives the words a little Meaning (a right Fill in the blank on `by`, another word in their line), noted in their history; returns them as they were, for Don't count */
  boostLineMeaning: (ids: string[], by?: string, line?: string) => Promise<WordEntry[]>;
  /** The whole line said after a review answer (LYR-374): extra Speaking for its saved words */
  boostLineSpeaking: (ids: string[]) => Promise<void>;
  /** A word missed again in a review's Once more round: takes away its last tick for the missed quiz type's skills (skills.ts afterRetryMiss) */
  recordRetryMiss: (id: string, typeId: string, kind: QuizKind, definition?: string, details?: AnswerDetails) => Promise<void>;
  /** What was done each day, for the sidebar's progress card */
  activity: ActivityLog;
  loadActivity: () => Promise<void>;
  recordActivity: (changes: DayActivity) => Promise<void>;
  /** A 7 PM notification when words are due */
  reviewReminder: boolean;
  setReviewReminder: (on: boolean) => Promise<void>;
  /** Looks for an update when the app comes back to the front, and restarts into it when nothing is in progress */
  autoUpdateOnResume: boolean;
  setAutoUpdateOnResume: (on: boolean) => Promise<void>;
  /** A downloaded update waits for the next launch (or a tap on the update button) instead of restarting the app (LYR-191) */
  applyUpdatesOnNextLaunch: boolean;
  setApplyUpdatesOnNextLaunch: (on: boolean) => Promise<void>;
  /** An update is downloaded (or, on web, deployed) and waits for a tap on the sidebar's reload button */
  updateReady: boolean;
  setUpdateReady: (ready: boolean) => void;
  /** The one-word quiz notification: on or off and how often it's sent */
  wordQuizNotification: { on: boolean; everyHours: 2 | 4 | 8 };
  setWordQuizNotification: (changes: Partial<{ on: boolean; everyHours: 2 | 4 | 8 }>) => Promise<void>;
  /** Signed in to Spotify, for seeking it by lyric line in Learn */
  spotifyConnected: boolean;
  setSpotifyConnected: (connected: boolean) => void;
  /** What plays songs on this device, picked in the sidebar's Songs tab. Whether it can play: musicReady (utils/musicSources) */
  musicSource: MusicSourceId;
  setMusicSource: (source: MusicSourceId) => void;
  /** Android lets the app see the phone's music apps (notification access) */
  phonePlayerAllowed: boolean;
  setPhonePlayerAllowed: (allowed: boolean) => void;

  // Ignore list actions
  loadIgnoredWords: () => Promise<void>;
  loadExcludedLanguages: () => Promise<void>;
  toggleExcludedLanguage: (language: string) => Promise<void>;
  toggleIgnoredWord: (word: string, language: string, place?: WordPlace) => Promise<void>;
  /** Has every screen ask again which words are ignored, after the known languages changed */
  refreshIgnoredWords: () => void;
  /** Ignores many words at once, with one change and one write */
  ignoreWords: (words: string[], language: string) => Promise<void>;
  toggleKeepIpa: (word: string, language: string) => Promise<void>;

  // Known list actions
  loadKnownLists: () => Promise<void>;
  /** Adds words to a language's known list as one batch; returns it, or null when every word was there */
  addKnownWords: (language: string, words: string[], source: string) => Promise<KnownBatch | null>;
  /** Takes a batch's words off the known list (the ones still on it) */
  removeKnownBatch: (id: string) => Promise<void>;
  /** The known lists with deleted words that came off them put back (knownList.ts), given the words left */
  relistedLists: (left: WordEntry[], deleted: { word: string; language: string }[]) => KnownLists;
  /** Takes words off a language's known list, e.g. one tapped in Learn and saved as a real word */
  unlistKnownWords: (language: string, words: string[]) => Promise<void>;
  /** Once: saved words at 100% with nothing of their own (isBareKnownWord) move to the known lists */
  moveBareKnownWords: () => Promise<void>;

  // Compound word actions
  loadCompoundSplits: () => Promise<void>;
  setCompoundSplit: (word: string, parts: string[] | null) => Promise<void>;
}

function pickLearnSettings(state: LearnSettings): LearnSettings {
  return Object.fromEntries(LEARN_SETTINGS.map((key) => [key, state[key]])) as unknown as LearnSettings;
}

function setLearnSettings(settings: Partial<LearnSettings>) {
  useStore.setState(settings);
  writeDisplaySettings(LEARN_SETTINGS_KEY, () => pickLearnSettings(useStore.getState()), settings).catch((e) =>
    console.error('Failed to save Learn settings', e)
  );
}

let songsLoading: Promise<void> | null = null;
let wordsLoading: Promise<void> | null = null;

export const useStore = create<AppState>((set, get) => ({
  songs: [],
  words: [],
  ignoredWords: [],
  knownLists: {},
  knownBatches: [],
  vocabResults: {},
  excludedLanguages: [],
  compoundSplits: {},
  currentSongId: null,
  webUrl: GOOGLE_SEARCH_URL,
  webSite: { url: GOOGLE_SEARCH_URL, favicon: null, translating: false },
  scrapeTargetTab: 0,
  scrapeTargetLanguage: null,
  editorFilledTabs: [],
  deeplLineMap: null,
  deeplFillLines: null,
  deeplTitle: null,
  deeplChunks: null,
  deeplCurrentChunk: 0,
  deeplTranslatedChunks: [],
  fontSize: 18,
  showTranslations: true,
  selectedTranslationLanguages: [],
  blurTranslations: true,
  showMasteryLevelColors: true,
  showIpa: true,
  showIpaBrackets: true,
  showEmoji: true,
  showLineFlags: true,
  showMeaning: false,
  showSections: true,
  reverseLyrics: false,
  wideWordSpacing: false,
  annotationGap: 1.5,
  framePadding: FRAME_PADDING_DEFAULT,
  highlightNewWords: false,
  titleAsLyrics: false,
  quietKnownWords: true,
  autoLineByLine: true,
  autoPlayAudio: false,
  autoSave: true,
  portugueseVariant: 'br',
  matchedSongsSearchQuery: null,
  matchedSongsCount: 0,
  isLoadingSong: false,
  autoFetch: null,

  // Asked again while it reads, it waits for that read
  loadSongs: () => (songsLoading ??= (async () => {
    try {
      const json = await AsyncStorage.getItem(SONGS_KEY);
      if (json === null) await forgetSynced('song');
      if (json) {
        const songs = JSON.parse(json);
        allowWrites(SONGS_KEY);
        // Migration: Initialize lastOpenedAt and openCount for existing songs
        const migratedSongs = songs.map((song: Song) => fixLookalikes({
          ...song,
          lastOpenedAt: song.lastOpenedAt ?? song.updatedAt ?? song.createdAt,
          openCount: song.openCount ?? 0,
          // A song saved with no language gets the one its lyrics are in, so its words aren't "unknown"
          originalLanguages: languagesOrGuess(song.originalLanguages, song.originalLyrics),
          // Replace em dashes in saved translations (e.g. from DeepL) with commas
          translations: (song.translations ?? []).map((t) =>
            t.lyrics?.includes('—') ? { ...t, lyrics: replaceEmDashes(t.lyrics) } : t
          ),
        }));
        set({ songs: migratedSongs });
        if (JSON.stringify(migratedSongs) !== JSON.stringify(songs)) {
          await persist(SONGS_KEY, () => JSON.stringify(migratedSongs));
        }
      }
      noteLoaded(SONGS_KEY);
    } catch (e) {
      noteLoadFailed(SONGS_KEY);
      console.error('Failed to load songs', e);
    }
  })().finally(() => {
    songsLoading = null;
  })),

  saveSong: async (songName, artistName, originalLyrics, originalLanguages, translations, sourceUrl, sourceUrlTitle) => {
    const song: Song = fixLookalikes<Song>({
      id: uuidv4(),
      songName,
      artistName,
      originalLyrics,
      originalLanguages: languagesOrGuess(originalLanguages, originalLyrics) ?? [],
      sourceUrl,
      sourceUrlTitle,
      translations,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      lastOpenedAt: Date.now(),
      openCount: 0,
    });
    const songs = [...get().songs, song];
    set({ songs, currentSongId: song.id });
    void followOpenedLanguage('songs', song.id, song.originalLanguages?.[0]);
    await persist(SONGS_KEY, () => JSON.stringify(songs));
    return song;
  },

  updateSong: async (id, updates) => {
    const songs = get().songs.map((s) => {
      if (s.id !== id) return s;
      const song = fixLookalikes({ ...s, ...updates, updatedAt: Date.now() });
      if (song.originalLanguages?.length || !('originalLanguages' in updates || 'originalLyrics' in updates)) return song;
      return { ...song, originalLanguages: languagesOrGuess(song.originalLanguages, song.originalLyrics) };
    });
    set({ songs });
    await persist(SONGS_KEY, () => JSON.stringify(songs));
  },

  deleteSong: async (id) => {
    const songs = get().songs.filter((s) => s.id !== id);
    set({ songs });
    if (get().currentSongId === id) set({ currentSongId: null });
    await persist(SONGS_KEY, () => JSON.stringify(songs));
  },

  setCurrentSongId: (id) => {
    set({ currentSongId: id });
    const song = id ? get().songs.find((s) => s.id === id) : undefined;
    if (song) void followOpenedLanguage('songs', song.id, song.originalLanguages?.[0]);
  },

  trackSongOpen: async (id) => {
    const songs = get().songs.map((s) =>
      s.id === id
        ? { ...s, lastOpenedAt: Date.now(), openCount: (s.openCount ?? 0) + 1 }
        : s
    );
    set({ songs });
    await persist(SONGS_KEY, () => JSON.stringify(songs));
    await get().recordActivity({ opened: 1 });
  },

  setMatchedSongs: (searchQuery, count) => set({ matchedSongsSearchQuery: searchQuery, matchedSongsCount: count }),

  setIsLoadingSong: (isLoading) => set({ isLoadingSong: isLoading }),

  setWebUrl: (url) => set({ webUrl: url }),
  setWebSite: (site) => set((state) => {
    const next = { ...state.webSite, ...site };
    const same = next.url === state.webSite.url && next.favicon === state.webSite.favicon && next.translating === state.webSite.translating;
    return same ? state : { webSite: next };
  }),
  setScrapeTargetTab: (tab, language = null) => set({ scrapeTargetTab: tab, scrapeTargetLanguage: language }),
  setEditorFilledTabs: (tabs) => set({ editorFilledTabs: tabs }),
  setDeeplLineMap: (lineMap) => set({ deeplLineMap: lineMap }),
  setDeeplFillLines: (lines) => set({ deeplFillLines: lines }),
  setDeeplTitle: (sent) => set({ deeplTitle: sent }),
  setDeeplChunks: (chunks) => set({ deeplChunks: chunks }),
  setDeeplCurrentChunk: (index) => set({ deeplCurrentChunk: index }),
  addDeeplTranslatedChunk: (translation) => set((state) => ({
    deeplTranslatedChunks: [...state.deeplTranslatedChunks, translation],
  })),
  resetDeeplTranslation: () => set({
    deeplChunks: null,
    deeplCurrentChunk: 0,
    deeplTranslatedChunks: [],
    deeplLineMap: null,
    deeplFillLines: null,
    deeplTitle: null,
  }),

  setAutoFetch: (autoFetch) => set({ autoFetch }),

  setFontSize: (size) => setLearnSettings({ fontSize: Math.max(12, Math.min(32, size)) }),

  toggleTranslations: () => set((s) => ({ showTranslations: !s.showTranslations })),

  setSelectedTranslationLanguages: (languages) => set({ selectedTranslationLanguages: languages }),

  toggleBlurTranslations: () => setLearnSettings({ blurTranslations: !get().blurTranslations }),

  toggleShowMasteryLevelColors: () => setLearnSettings({ showMasteryLevelColors: !get().showMasteryLevelColors }),

  setShowIpa: (showIpa) => setLearnSettings({ showIpa }),

  toggleShowIpaBrackets: () => setLearnSettings({ showIpaBrackets: !get().showIpaBrackets }),

  setShowEmoji: (showEmoji) => setLearnSettings({ showEmoji }),
  setShowLineFlags: (showLineFlags) => setLearnSettings({ showLineFlags }),
  setShowMeaning: (showMeaning) => setLearnSettings({ showMeaning }),

  toggleShowSections: () => setLearnSettings({ showSections: !get().showSections }),

  toggleReverseLyrics: () => setLearnSettings({ reverseLyrics: !get().reverseLyrics }),

  cycleAnnotationGap: () => {
    const steps = [0, 1.5, 3, 6];
    const i = steps.indexOf(get().annotationGap);
    setLearnSettings({ annotationGap: steps[(i + 1) % steps.length] });
  },
  setFramePadding: (framePadding) => {
    if (get().framePadding !== framePadding) setLearnSettings({ framePadding });
  },
  toggleWideWordSpacing: () => setLearnSettings({ wideWordSpacing: !get().wideWordSpacing }),
  toggleHighlightNewWords: () => setLearnSettings({ highlightNewWords: !get().highlightNewWords }),
  toggleTitleAsLyrics: () => setLearnSettings({ titleAsLyrics: !get().titleAsLyrics }),
  toggleQuietKnownWords: () => setLearnSettings({ quietKnownWords: !get().quietKnownWords }),

  toggleAutoLineByLine: () => setLearnSettings({ autoLineByLine: !get().autoLineByLine }),
  setPortugueseVariant: (portugueseVariant) => setLearnSettings({ portugueseVariant }),
  toggleAutoPlayAudio: () => setLearnSettings({ autoPlayAudio: !get().autoPlayAudio }),
  toggleAutoSave: () => setLearnSettings({ autoSave: !get().autoSave }),

  loadLearnSettings: async () => {
    try {
      const json = await readDisplaySettings(LEARN_SETTINGS_KEY);
      noteDisplaySettings(LEARN_SETTINGS_KEY, true);
      if (!json) return;
      const saved = JSON.parse(json) as Partial<LearnSettings>;
      const defaults = pickLearnSettings(get());
      const settings: Partial<LearnSettings> = {};
      // Skip values of the wrong type, e.g. from an older or corrupted save
      for (const key of LEARN_SETTINGS) {
        if (typeof saved[key] === typeof defaults[key]) Object.assign(settings, { [key]: saved[key] });
      }
      set(settings);
    } catch (e) {
      noteDisplaySettings(LEARN_SETTINGS_KEY, false);
      console.error('Failed to load Learn settings', e);
    }
  },

  loadWords: () => (wordsLoading ??= (async () => {
    try {
      const json = await AsyncStorage.getItem(WORDS_KEY);
      if (json === null) await forgetSynced('word');
      if (json) {
        const loadedWords: WordEntry[] = JSON.parse(json);
        allowWrites(WORDS_KEY);
        // Migrate old words that don't have definitions array or masteryLevel, or have an old level
        let migratedWords = loadedWords.map(w => {
          const contexts = w.contexts || [];
          const needsMigration = contexts.length === 0 && (w.definitions || []).length > 0;
          let migratedContexts = contexts;
          if (needsMigration) {
            migratedContexts = (w.definitions || []).map(d => ({
              context: d.lyricsLine || '',
              emoji: w.emoji || undefined,
              ipa: undefined,
              definition: d.text,
              songId: d.songId,
              songName: d.songName,
              fromSong: !!d.songId,
            }));
          }
          // Migrate contexts missing fromSong
          migratedContexts = migratedContexts.map(c => ({
            ...c,
            fromSong: c.fromSong ?? (!!c.songId && !!c.context),
          }));
          // Also migrate global emoji to contexts if word has emoji but some contexts don't
          if (w.emoji && migratedContexts.length > 0) {
            migratedContexts = migratedContexts.map(c => ({
              ...c,
              emoji: c.emoji || w.emoji,
            }));
          }
          // If still no contexts but has global emoji, create a default context
          if (migratedContexts.length === 0 && w.emoji) {
            migratedContexts = [{ context: '', emoji: w.emoji }];
          }
          // A book context saved as two sentences run together ("etc. Next…") keeps the one with the word
          migratedContexts = migratedContexts.map(c => trimRunOnContext(c, w.word));
          return {
            ...withLanguageName(w),
            definitions: w.definitions || [],
            contexts: migratedContexts,
            // Also renames the old levels, e.g. Mastered -> Known
            masteryLevel: toMasteryLevel(w.masteryLevel),
          };
        });
        const speakingOff: string[] = JSON.parse((await AsyncStorage.getItem(SPEAKING_OFF_KEY)) ?? '[]');
        setSpeakingOff(speakingOff);
        set({ speakingOff });
        // Words saved before skills move over once, keeping their level's color
        if (!(await AsyncStorage.getItem(SKILLS_MIGRATED_KEY))) {
          const now = Date.now();
          migratedWords = migratedWords.map((w, i) => migrateToSkills(w, now, (i % 30) / 30));
          await persist(WORDS_KEY, () => JSON.stringify(migratedWords));
          await AsyncStorage.setItem(SKILLS_MIGRATED_KEY, '1');
        }
        // Words with several meanings get a Meaning bar for each, every one starting from the word's Meaning so far
        if (!(await AsyncStorage.getItem(SENSES_MIGRATED_KEY))) {
          migratedWords = migratedWords.map((w) => splitSenses(w));
          await persist(WORDS_KEY, () => JSON.stringify(migratedWords));
          await AsyncStorage.setItem(SENSES_MIGRATED_KEY, '1');
        }
        // German words saved twice with another case and the same meaning (er and Er, both "he") become one, once (LYR-207)
        if (!(await AsyncStorage.getItem(CASE_TWINS_MERGED_KEY))) {
          const { words: merged, merged: count } = mergeCaseTwins(migratedWords);
          if (count) {
            migratedWords = merged;
            await persist(WORDS_KEY, () => JSON.stringify(migratedWords));
          }
          await AsyncStorage.setItem(CASE_TWINS_MERGED_KEY, '1');
        }
        // Words saved with a lyrics site's Cyrillic look-alike letters, e.g. tragе (LYR-273)
        if (hasCyrillic(json)) migratedWords = fixWordLookalikes(migratedWords) as typeof migratedWords;
        set({ words: migratedWords });
        if (JSON.stringify(migratedWords) !== JSON.stringify(loadedWords)) {
          await persist(WORDS_KEY, () => JSON.stringify(migratedWords));
        }
      }
      noteLoaded(WORDS_KEY);
    } catch (e) {
      noteLoadFailed(WORDS_KEY);
      console.error('Failed to load words', e);
    }
  })().finally(() => {
    wordsLoading = null;
  })),

  addOrUpdateWord: async (word, givenLanguage, pronunciation, contexts, masteryLevel, audio, pronunciationPT) => {
    // A song can give its language as a code, e.g. "de"
    const language = getLanguageNameFromCode(givenLanguage) ?? givenLanguage;
    const existing = findSavedWord(get().words, word, language);
    // A phrase whose words sit apart, e.g. komm … vor, is saved with its words together (komm vor), as Look Up
    // saves it, and keeps the words apart as a form, so the line shows it saved
    const together = phraseTogether(word);
    const apartForm = together !== word ? word : undefined;
    let words: WordEntry[];
    // The same word with another case and the same meaning, e.g. a line-opening Er for the saved er (LYR-207), takes
    // the new line and spelling instead of being saved twice; its level and recordings stay as they were
    const twin = existing ? undefined : findCaseTwin(get().words, word, language, contexts);
    const levelChange = existing ? levelChangeEvent(existing.masteryLevel, masteryLevel, Date.now()) : null;
    if (twin) {
      words = get().words.map((w) =>
        w.id === twin.id
          ? {
              ...w,
              ...withCaseTwin(w, word, contexts),
              lastLookedUp: Date.now(),
              pronunciation: w.pronunciation || pronunciation || '',
              audio: w.audio ?? audio,
            }
          : w
      );
    } else if (existing) {
      words = get().words.map((w) => {
        if (w.id !== existing.id) return w;
        const next: WordEntry = {
              ...w,
              lastLookedUp: Date.now(),
              // An editor save is authoritative: removed contexts stay removed,
              // and an explicitly cleared pronunciation stays cleared.
              pronunciation: pronunciation !== undefined ? pronunciation : w.pronunciation,
              pronunciationPT: pronunciationPT !== undefined ? pronunciationPT || undefined : w.pronunciationPT,
              contexts: contexts !== undefined
                ? contexts.filter(c => c.context || c.emoji || c.ipa || c.definition)
                : w.contexts,
              masteryLevel: masteryLevel !== undefined ? masteryLevel : w.masteryLevel,
              ...(levelChange && masteryLevel ? skillsForLevel(w, masteryLevel, Date.now()) : {}),
              ...(levelChange ? withWordEvent(w, levelChange) : {}),
              audio: audio ?? w.audio,
              ...(apartForm && !hasSpelling(w, apartForm) ? { forms: [...(w.forms ?? []), apartForm] } : {}),
        };
        return contexts !== undefined ? withScoreLevel(keepEditedMeaning(w, next)) : next;
      });
    } else {
      const entry: WordEntry = {
        id: uuidv4(),
        word: together,
        ...(apartForm ? { forms: [apartForm] } : {}),
        language,
        pronunciation: pronunciation ?? '',
        ...(pronunciationPT ? { pronunciationPT } : {}),
        contexts: (contexts ?? []).filter(c => c.context || c.emoji || c.ipa || c.definition),
        lastLookedUp: Date.now(),
        savedAt: Date.now(),
        masteryLevel: masteryLevel || 'Seen',
        ...(masteryLevel && masteryLevel !== 'Seen' ? skillsForLevel({ language }, masteryLevel, Date.now()) : {}),
        history: [{ at: Date.now(), level: masteryLevel || 'Seen', saved: true }],
        audio,
      };
      words = [...get().words, entry];
    }
    // A word on the known list is now a saved word of its own, and leaves the list in the same change,
    // so the screens are drawn once for it, not once for the word and again for the list
    const before = get().knownLists;
    const isNew = !existing && !twin;
    const knownLists = isNew && makeKnownListChecker(before)(word, language) ? removeFromKnownList(before, language, [word]) : before;
    set(knownLists !== before ? { words, knownLists } : { words });
    // Counted at once too, not after the words were written (a write waits a moment and can take a while)
    const saves = [persist(WORDS_KEY, () => JSON.stringify(words))];
    if (knownLists !== before) saves.push(persist(KNOWN_LISTS_KEY, () => JSON.stringify(knownLists)));
    if (isNew) saves.push(get().recordActivity({ saved: 1 }));
    await Promise.all(saves);
  },

  speakingOff: [],

  setSpeakingOn: async (language, on) => {
    const key = languageKey(language);
    const speakingOff = on ? get().speakingOff.filter((l) => l !== key) : [...new Set([...get().speakingOff, key])];
    setSpeakingOff(speakingOff);
    // Scores leave Speaking out when it's off, so the words' levels change
    const words = get().words.map((w) => (languageKey(w.language) === key ? { ...w, masteryLevel: scoreLevel(wordScore(w)) } : w));
    set({ speakingOff, words });
    await Promise.all([persist(SPEAKING_OFF_KEY, () => JSON.stringify(speakingOff)), persist(WORDS_KEY, () => JSON.stringify(words))]);
  },

  setWordAudio: async (id, audio) => {
    const words = get().words.map((w) => (w.id === id ? withScoreLevel({ ...w, audio: audio.filter((a) => !w.removedAudio?.includes(a.url)) }) : w));
    set({ words });
    await persist(WORDS_KEY, () => JSON.stringify(words));
  },

  removeWordAudio: async (id, url) => {
    const words = get().words.map((w) =>
      w.id === id ? { ...w, audio: (w.audio ?? []).filter((a) => a.url !== url), removedAudio: [...new Set([...(w.removedAudio ?? []), url])] } : w
    );
    set({ words });
    await persist(WORDS_KEY, () => JSON.stringify(words));
  },

  restoreWordAudio: async (id, item, index) => {
    const words = get().words.map((w) => {
      if (w.id !== id) return w;
      const audio = (w.audio ?? []).filter((a) => a.url !== item.url);
      audio.splice(Math.min(index, audio.length), 0, item);
      return { ...w, audio, removedAudio: (w.removedAudio ?? []).filter((u) => u !== item.url) };
    });
    set({ words });
    await persist(WORDS_KEY, () => JSON.stringify(words));
  },

  setWordMainAudio: async (id, url) => {
    const words = get().words.map((w) => {
      if (w.id !== id) return w;
      const { mainAudio: _old, ...rest } = w;
      return url ? { ...rest, mainAudio: url } : rest;
    });
    set({ words });
    await persist(WORDS_KEY, () => JSON.stringify(words));
  },

  updateWordEntry: (id, changes) => get().updateWordEntries(new Map([[id, changes]])),

  updateWordEntries: async (byId) => {
    if (!get().words.some((w) => byId.has(w.id))) return;
    // A new IPA, line or recording changes which quiz types the word can take, so its score
    const words = get().words.map((w) => {
      const changes = byId.get(w.id);
      if (!changes) return w;
      const next = { ...w, ...changes };
      // An edited definition keeps its meaning's progress (LYR-80)
      return withScoreLevel(changes.contexts ? keepEditedMeaning(w, next) : next);
    });
    set({ words });
    await persist(WORDS_KEY, () => JSON.stringify(words));
  },

  recordQuizAnswer: async (id, kind, correct, points = 1, hinted = false, quizType, definition, hintPoints = 0, details) => {
    const before = get().words.find((w) => w.id === id);
    if (!before) return undefined;
    const now = details?.at ?? Date.now();
    perfMark('answer saved');
    const after = answerChanges(before, kind, correct, now, points, hinted, quizType, definition, hintPoints, details?.noQuickBonus ? undefined : details?.seconds, details?.firstTry);
    const answered = withWordEvent(before, answerEvent({ at: now, kind, correct, type: quizType, hinted, ...details, meaningKey: askedMeaningKey(before, quizType, definition) }));
    pointsEarned({ before: [before] });
    await get().updateWordEntry(id, { ...after, ...answered });
    const saved = get().words.find((w) => w.id === id);
    void logReviewAnswer({ ...logItem(before, now, correct, quizType, hinted), points: saved ? pointsMoved(before, saved) : undefined });
    await get().recordActivity({ answers: 1 });
    return before;
  },

  guessMeaning: async (id, points, meaning, replaces) => {
    const before = get().words.find((w) => w.id === id);
    if (!before) return undefined;
    const now = Date.now();
    // "My answer was right" takes the miss's place in the history, not a second answer after it
    const kept = replaces === undefined ? before.history : before.history?.filter((e) => e.at !== replaces);
    const answered = withWordEvent({ ...before, history: kept }, answerEvent({ at: now, kind: 'meaning', correct: points > 0, type: points === 50 ? 'meaning' : undefined, meaningKey: meaning }));
    const words = get().words.map((w) => (w.id === id ? withScoreLevel({ ...w, ...(points ? skillsForGuess(w, points, now, meaning) : {}), ...answered }) : w));
    pointsEarned({ before: [before], after: words.filter((w) => w.id === id) });
    set({ words });
    await persist(WORDS_KEY, () => JSON.stringify(words));
    if (replaces === undefined) await get().recordActivity({ answers: 1 });
    return now;
  },

  recordSayIt: async (id, hints) => {
    const before = get().words.find((w) => w.id === id);
    if (!before) return;
    const now = Date.now();
    const type = sayItType(before, now);
    const answered = withWordEvent(before, answerEvent({ at: now, kind: 'meaning', correct: true, type, hinted: hints > 0, hints, meaningKey: askedMeaningKey(before, type) }));
    pointsEarned({ before: [before] });
    await get().updateWordEntry(id, { ...sayItChanges(before, hints, now), ...answered });
  },

  recordWordSaid: async (id, bonus) => {
    const before = get().words.find((w) => w.id === id);
    const now = Date.now();
    if (!before || sayLineEarn(before, now).earn !== 'points') return;
    const { changes, type } = wordSaidChanges(before, now, bonus);
    const answered = withWordEvent(before, answerEvent({ at: now, kind: 'meaning', correct: true, type, meaningKey: askedMeaningKey(before, type) }));
    pointsEarned({ before: [before] });
    await get().updateWordEntry(id, { ...changes, ...answered });
    void logReviewAnswer({ ...logItem(before, now, true, type), points: pointsMoved(before, { ...before, ...changes }) });
    await get().recordActivity({ answers: 1 });
  },

  recordLineAnswer: async (lineTypeId, results, line, details) => {
    const now = Date.now();
    const byId = new Map(results.map((r) => [r.id, r.correct]));
    const noQuick = new Set(results.filter((r) => r.noQuickBonus).map((r) => r.id));
    const words = get().words.map((w) => {
      const correct = byId.get(w.id);
      if (correct === undefined) return w;
      const definition = line ? definitionInLine(w.contexts, line) : undefined;
      const answered = withWordEvent(w, answerEvent({ at: now, kind: 'lyric', correct, type: lineTypeId, ...details, meaningKey: askedMeaningKey(w, lineTypeId, definition) }));
      return withScoreLevel({ ...w, ...lineAnswerChanges(w, lineTypeId, correct, now, definition, noQuick.has(w.id) ? undefined : details?.seconds), ...answered });
    });
    const before = new Map(get().words.map((w) => [w.id, w]));
    pointsEarned({ before: get().words.filter((w) => byId.has(w.id)), after: words.filter((w) => byId.has(w.id)) });
    set({ words });
    for (const w of words) {
      const was = before.get(w.id);
      const correct = byId.get(w.id);
      if (was && correct !== undefined) void logReviewAnswer({ ...logItem(was, now, correct, lineTypeId), points: pointsMoved(was, w) });
    }
    await persist(WORDS_KEY, () => JSON.stringify(words));
    await get().recordActivity({ answers: results.length });
  },

  recordRetryMiss: async (id, typeId, kind, definition, details) => {
    const before = get().words.find((w) => w.id === id);
    if (!before) return;
    const now = Date.now();
    const skills = afterRetryMiss(before, typeId, now, definition);
    const answered = withWordEvent(before, answerEvent({ at: now, kind, correct: false, type: typeId, ...details, meaningKey: askedMeaningKey(before, typeId, definition), retry: true }));
    await get().updateWordEntry(id, { ...skills, masteryLevel: scoreLevel(wordScore({ ...before, ...skills })), ...answered });
  },

  boostLineMeaning: async (ids, by, line) => {
    if (!ids.length) return [];
    const now = Date.now();
    const wanted = new Set(ids);
    const before: WordEntry[] = [];
    const words = get().words.map((w) => {
      if (!wanted.has(w.id)) return w;
      const skills = afterLineBoost(w, now, line ? definitionInLine(w.contexts, line) : undefined);
      if (skills.skillCarry === w.skillCarry && skills.senses === w.senses) return w;
      before.push(w);
      const boost = { skill: 'meaning' as const, from: skillPoints(w, 'meaning') ?? 0, to: skillPoints({ ...w, ...skills }, 'meaning') ?? 0, ...(by ? { by } : {}) };
      return withScoreLevel({ ...w, ...skills, ...withWordEvent(w, { at: now, boost }) });
    });
    if (!before.length) return [];
    pointsEarned({ before });
    set({ words });
    await persist(WORDS_KEY, () => JSON.stringify(words));
    return before;
  },

  boostLineSpeaking: async (ids) => {
    const now = Date.now();
    const wanted = new Set(ids);
    let changed = false;
    const words = get().words.map((w) => {
      if (!wanted.has(w.id)) return w;
      const skills = afterSayBonus(w, now);
      if (skills.skillCarry === w.skillCarry) return w;
      changed = true;
      const boost = { skill: 'speaking' as const, from: skillPoints(w, 'speaking') ?? 0, to: skillPoints({ ...w, ...skills }, 'speaking') ?? 0 };
      return withScoreLevel({ ...w, ...skills, ...withWordEvent(w, { at: now, boost }) });
    });
    if (!changed) return;
    pointsEarned({ before: get().words.filter((w) => wanted.has(w.id)) });
    set({ words });
    await persist(WORDS_KEY, () => JSON.stringify(words));
  },

  activity: {},

  loadActivity: async () => {
    try {
      const [json, reminder, quizNotification, autoUpdate, nextLaunch] = await Promise.all([
        AsyncStorage.getItem(ACTIVITY_KEY),
        AsyncStorage.getItem(REVIEW_REMINDER_KEY),
        AsyncStorage.getItem(WORD_QUIZ_NOTIFICATION_KEY),
        AsyncStorage.getItem(AUTO_UPDATE_KEY),
        AsyncStorage.getItem(APPLY_NEXT_LAUNCH_KEY),
      ]);
      if (autoUpdate) set({ autoUpdateOnResume: JSON.parse(autoUpdate) === true });
      if (nextLaunch) set({ applyUpdatesOnNextLaunch: JSON.parse(nextLaunch) !== false });
      if (quizNotification) set({ wordQuizNotification: { ...get().wordQuizNotification, ...JSON.parse(quizNotification) } });
      if (json) set({ activity: JSON.parse(json) });
      if (reminder) set({ reviewReminder: JSON.parse(reminder) === true });
      noteLoaded(ACTIVITY_KEY);
    } catch (e) {
      noteLoadFailed(ACTIVITY_KEY);
      console.error('Failed to load activity', e);
    }
  },

  reviewReminder: false,
  // Per device, never synced: the phone updates and reloads by itself, the web waits for a tap on Reload
  autoUpdateOnResume: typeof document === 'undefined', // no document = phone
  updateReady: false,
  setUpdateReady: (updateReady) => set({ updateReady }),
  setAutoUpdateOnResume: async (on) => {
    set({ autoUpdateOnResume: on });
    await persist(AUTO_UPDATE_KEY, () => JSON.stringify(on));
  },
  // Per device, never synced; on by default so an update never reloads the app mid-use (LYR-191)
  applyUpdatesOnNextLaunch: true,
  setApplyUpdatesOnNextLaunch: async (on) => {
    set({ applyUpdatesOnNextLaunch: on });
    await persist(APPLY_NEXT_LAUNCH_KEY, () => JSON.stringify(on));
  },
  wordQuizNotification: { on: false, everyHours: 4 },

  setWordQuizNotification: async (changes) => {
    const next = { ...get().wordQuizNotification, ...changes };
    set({ wordQuizNotification: next });
    await persist(WORD_QUIZ_NOTIFICATION_KEY, () => JSON.stringify(next));
  },

  spotifyConnected: false,
  setSpotifyConnected: (connected) => set({ spotifyConnected: connected }),

  musicSource: 'spotify',
  setMusicSource: (source) => {
    setCurrentMusicSource(source);
    set({ musicSource: source });
  },
  phonePlayerAllowed: false,
  setPhonePlayerAllowed: (allowed) => set({ phonePlayerAllowed: allowed }),

  setReviewReminder: async (on) => {
    set({ reviewReminder: on });
    await persist(REVIEW_REMINDER_KEY, () => JSON.stringify(on));
  },

  recordActivity: async (changes) => {
    const activity = addActivity(get().activity, changes, Date.now());
    set({ activity });
    await persist(ACTIVITY_KEY, () => JSON.stringify(activity));
  },

  deleteWord: async (id) => {
    const before = get().knownLists;
    const deleted = get().words.find((w) => w.id === id);
    const words = get()
      .words.filter((w) => w.id !== id)
      .map((w) => (w.baseId === id ? { ...w, baseId: undefined, noAutoBase: true } : w));
    // Put back on the known list in the same change, so Learn never sees it unsaved and off the list
    const knownLists = get().relistedLists(words, deleted ? [deleted] : []);
    set({ words, knownLists });
    // Written side by side, and counted at once: not one write after another, each waiting a moment (LYR-159)
    const saves = [persist(WORDS_KEY, () => JSON.stringify(words))];
    if (knownLists !== before) saves.push(persist(KNOWN_LISTS_KEY, () => JSON.stringify(knownLists)));
    // A word saved and removed the same day, e.g. replaced by a phrase grown from it, wasn't learned
    if (deleted?.savedAt && streakDay(deleted.savedAt) === streakDay(Date.now())) saves.push(get().recordActivity({ saved: -1 }));
    await Promise.all(saves);
  },

  deleteWords: async (ids) => {
    const remove = new Set(ids);
    const today = streakDay(Date.now());
    const savedToday = get().words.filter((w) => remove.has(w.id) && w.savedAt && streakDay(w.savedAt) === today).length;
    const deleted = get().words.filter((w) => remove.has(w.id));
    const words = get()
      .words.filter((w) => !remove.has(w.id))
      .map((w) => (w.baseId && remove.has(w.baseId) ? { ...w, baseId: undefined, noAutoBase: true } : w));
    const before = get().knownLists;
    const knownLists = get().relistedLists(words, deleted);
    set({ words, knownLists });
    const saves = [persist(WORDS_KEY, () => JSON.stringify(words))];
    if (knownLists !== before) saves.push(persist(KNOWN_LISTS_KEY, () => JSON.stringify(knownLists)));
    if (savedToday) saves.push(get().recordActivity({ saved: -savedToday }));
    await Promise.all(saves);
  },

  setWordsSkill: async (ids, skill, value) => {
    const change = new Set(ids);
    const now = Date.now();
    const words = get().words.map((w) => (change.has(w.id) ? withScoreLevel({ ...w, ...skillsForSetting(w, skill, value, now) }) : w));
    set({ words });
    await persist(WORDS_KEY, () => JSON.stringify(words));
  },

  setWordSkill: async (id, skill, value, meaning) => {
    const now = Date.now();
    const undo = skillsUndo(get, id);
    const words = get().words.map((w) => (w.id === id ? withScoreLevel({ ...w, ...skillsForSetting(w, skill, value, now, meaning) }) : w));
    set({ words });
    await persist(WORDS_KEY, () => JSON.stringify(words));
    return undo;
  },

  restoreWordSkills: async (id, progress) => {
    const words = get().words.map((w) => (w.id === id ? withScoreLevel({ ...w, ...progress }) : w));
    set({ words });
    await persist(WORDS_KEY, () => JSON.stringify(words));
  },

  setAllWordSkills: async (id, value) => {
    const now = Date.now();
    const undo = skillsUndo(get, id);
    const words = get().words.map((w) => (w.id === id ? withScoreLevel({ ...w, ...skillsForAll(w, value, now) }) : w));
    set({ words });
    await persist(WORDS_KEY, () => JSON.stringify(words));
    return undo;
  },

  setWordsLevel: async (ids, level) => {
    const change = new Set(ids);
    const now = Date.now();
    const words = get().words.map((w) => {
      if (!change.has(w.id)) return w;
      const event = levelChangeEvent(w.masteryLevel, level, now);
      return event ? { ...w, ...skillsForLevel(w, level, now), masteryLevel: level, ...withWordEvent(w, event) } : w;
    });
    set({ words });
    await persist(WORDS_KEY, () => JSON.stringify(words));
  },

  setPickedWordsSkills: async (picked, language, { skill, value }) => {
    const now = Date.now();
    const change = (w: WordEntry): WordEntry =>
      withScoreLevel({ ...w, ...(skill ? skillsForSetting(w, skill, value, now) : skillsForAll(w, value, now)) });
    const byId = new Map<string, WordEntry>();
    const added: WordEntry[] = [];
    const before = new Map(get().words.map((w) => [w.id, w]));
    let words = get().words;
    const entries = new Map(words.map((w) => [w.id, w]));
    let finder = savedWordFinder(words, language);
    for (const item of picked) {
      const existing = item.savedId ? entries.get(item.savedId) : finder.find(item.word);
      if (existing) {
        byId.set(existing.id, existing);
        continue;
      }
      const context = [item.context].filter((c) => c.context || c.emoji || c.ipa || c.definition);
      // The same word with another case and the same meaning takes the line and spelling instead (LYR-207)
      const twin = finder.twin(item.word, context);
      if (twin) {
        const merged = { ...twin, ...withCaseTwin(twin, item.word, context) };
        words = words.map((w) => (w.id === twin.id ? merged : w));
        entries.set(twin.id, merged);
        finder = savedWordFinder(words, language);
        byId.set(twin.id, merged);
        continue;
      }
      // A phrase whose words sit apart is saved with them together, the words apart as a form (komm vor, komm … vor)
      const together = phraseTogether(item.word);
      const entry = change({
        id: uuidv4(),
        word: together,
        ...(together !== item.word ? { forms: [item.word] } : {}),
        language: getLanguageNameFromCode(language) ?? language,
        pronunciation: item.pronunciation ?? '',
        contexts: context,
        lastLookedUp: now,
        savedAt: now,
        masteryLevel: 'Seen',
      });
      added.push({ ...entry, history: [{ at: now, level: entry.masteryLevel!, saved: true }] });
    }
    words = words.map((w) => {
      if (!byId.has(w.id)) return w;
      const next = change(w);
      const event = levelChangeEvent(w.masteryLevel, next.masteryLevel, now);
      return event ? { ...next, ...withWordEvent(w, event) } : next;
    });
    if (added.length) words = [...words, ...added];
    // A word set by hand is no longer ignored
    const unignore = new Set(picked.map((item) => item.word.toLowerCase()));
    const current = get().ignoredWords;
    const isUnignored = (w: IgnoredWord) => !w.kept && w.language === language && unignore.has(w.word);
    const ignoredWords = current.some(isUnignored) ? current.filter((w) => !isUnignored(w)) : current;
    const activity = added.length ? addActivity(get().activity, { saved: added.length }, now) : get().activity;
    set({ words, ignoredWords, activity });
    await Promise.all([
      persist(WORDS_KEY, () => JSON.stringify(words)),
      ignoredWords !== current ? persist(IGNORED_WORDS_KEY, () => JSON.stringify(ignoredWords)) : null,
      added.length ? persist(ACTIVITY_KEY, () => JSON.stringify(activity)) : null,
    ]);
    // Puts the words back as they were, and takes out the ones this saved
    const changed = new Map(words.flatMap((w) => (before.has(w.id) && before.get(w.id) !== w ? [[w.id, before.get(w.id)!] as const] : [])));
    const addedIds = new Set(added.map((w) => w.id));
    const unignored = current.filter((w) => !ignoredWords.includes(w));
    return async () => {
      const restored = get().words.filter((w) => !addedIds.has(w.id)).map((w) => changed.get(w.id) ?? w);
      const ignored = [...get().ignoredWords, ...unignored];
      const log = added.length ? addActivity(get().activity, { saved: -added.length }, now) : get().activity;
      set({ words: restored, ignoredWords: ignored, activity: log });
      await Promise.all([
        persist(WORDS_KEY, () => JSON.stringify(restored)),
        unignored.length ? persist(IGNORED_WORDS_KEY, () => JSON.stringify(ignored)) : null,
        added.length ? persist(ACTIVITY_KEY, () => JSON.stringify(log)) : null,
      ]);
    };
  },

  linkForms: async (ids, baseId) => {
    const words = linkForms(get().words, ids, baseId);
    set({ words });
    await persist(WORDS_KEY, () => JSON.stringify(words));
  },

  lowercaseWord: async (id) => {
    const entry = get().words.find((w) => w.id === id);
    if (!entry) return undefined;
    const lowered = lowercaseEntry(entry);
    const twin = get().words.find(
      (w) => w.id !== id && isSameLanguage(w.language, entry.language) && w.word === lowered.word
    );
    const keepId = twin ? twin.id : id;
    const result = twin ? mergeWordEntries(lowercaseEntry(twin), lowered) : lowered;
    const words = get()
      .words.filter((w) => w.id !== id || !twin)
      .map((w) => (w.id === keepId ? { ...result, id: keepId } : w));
    set({ words });
    await persist(WORDS_KEY, () => JSON.stringify(words));
    return words.find((w) => w.id === keepId);
  },

  unmergeForm: async (id, form) => {
    const entry = get().words.find((w) => w.id === id);
    if (!entry?.forms?.includes(form)) return;
    const [kept, rawSplit] = splitForm(entry, form, uuidv4(), Date.now());
    const split = { ...rawSplit, baseId: entry.baseId ?? entry.id };
    const words = [...get().words.map((w) => (w.id === id ? kept : w)), split];
    set({ words });
    await persist(WORDS_KEY, () => JSON.stringify(words));
  },

  restoreWord: async (entry) => {
    if (get().words.some((w) => w.id === entry.id)) return;
    const words = [...get().words, entry];
    set({ words });
    await persist(WORDS_KEY, () => JSON.stringify(words));
    await get().unlistKnownWords(entry.language, [entry.word]);
    if (entry.savedAt && streakDay(entry.savedAt) === streakDay(Date.now())) await get().recordActivity({ saved: 1 });
  },

  loadIgnoredWords: async () => {
    try {
      const json = await AsyncStorage.getItem(IGNORED_WORDS_KEY);
      if (json) set({ ignoredWords: JSON.parse(json) });
      noteLoaded(IGNORED_WORDS_KEY);
    } catch (e) {
      noteLoadFailed(IGNORED_WORDS_KEY);
      console.error('Failed to load ignored words', e);
    }
  },

  loadKnownLists: async () => {
    try {
      const [lists, batches, results] = await Promise.all([
        AsyncStorage.getItem(KNOWN_LISTS_KEY), AsyncStorage.getItem(KNOWN_BATCHES_KEY), AsyncStorage.getItem(VOCAB_RESULTS_KEY),
      ]);
      set({ knownLists: lists ? JSON.parse(lists) : {}, knownBatches: batches ? JSON.parse(batches) : [], vocabResults: results ? JSON.parse(results) : {} });
      noteLoaded(KNOWN_LISTS_KEY);
      noteLoaded(KNOWN_BATCHES_KEY);
      noteLoaded(VOCAB_RESULTS_KEY);
    } catch (e) {
      noteLoadFailed(KNOWN_LISTS_KEY);
      noteLoadFailed(KNOWN_BATCHES_KEY);
      noteLoadFailed(VOCAB_RESULTS_KEY);
      console.error('Failed to load known lists', e);
    }
  },

  saveVocabResult: async (language, answers, rebuilt) => {
    const vocabResults = { ...get().vocabResults, [languageKey(language)]: { at: Date.now(), answers, ...(rebuilt ? { rebuilt } : {}) } };
    set({ vocabResults });
    await persist(VOCAB_RESULTS_KEY, () => JSON.stringify(vocabResults));
  },

  addKnownWords: async (language, words, source) => {
    const before = get().knownLists;
    const knownLists = addToKnownList(before, language, words);
    const key = languageKey(language);
    const had = new Set(before[key] ?? []);
    const added = (knownLists[key] ?? []).filter((w) => !had.has(w));
    if (!added.length) return null;
    const batch: KnownBatch = { id: uuidv4(), language: key, at: Date.now(), words: added, source };
    const knownBatches = [...get().knownBatches, batch];
    set({ knownLists, knownBatches });
    await Promise.all([
      persist(KNOWN_LISTS_KEY, () => JSON.stringify(knownLists)),
      persist(KNOWN_BATCHES_KEY, () => JSON.stringify(knownBatches)),
    ]);
    return batch;
  },

  removeKnownBatch: async (id) => {
    const batch = get().knownBatches.find((b) => b.id === id);
    if (!batch) return;
    const knownLists = removeFromKnownList(get().knownLists, batch.language, batch.words);
    const knownBatches = get().knownBatches.filter((b) => b.id !== id);
    set({ knownLists, knownBatches });
    await Promise.all([
      persist(KNOWN_LISTS_KEY, () => JSON.stringify(knownLists)),
      persist(KNOWN_BATCHES_KEY, () => JSON.stringify(knownBatches)),
    ]);
  },

  relistedLists: (left, deleted) => {
    // A deleted word that came off the known list, e.g. from a vocabulary test, shows as known again,
    // unless another saved word of the same spelling is still there or it was deleted to be ignored
    const gone = deleted.filter((d) => !findSavedWord(left, d.word, d.language) && !isWordIgnored(get().ignoredWords, d.word, d.language));
    const relisted = relistDeletedWords(get().knownLists, get().knownBatches, gone);
    // A single word deleted while at 100% stays known too, even if no kept batch listed it (e.g. Mark 100%,
    // or a saved word the vocabulary test raised), so it doesn't fall back to "Not saved"
    return gone.reduce((lists, d) => {
      const entry = d as Partial<WordEntry>;
      return entry.contexts && wordScore(entry as WordEntry) >= 100 && !/\s/.test(d.word.trim()) ? addToKnownList(lists, d.language, [d.word]) : lists;
    }, relisted);
  },

  unlistKnownWords: async (language, words) => {
    const knownLists = removeFromKnownList(get().knownLists, language, words);
    if (knownLists === get().knownLists) return;
    set({ knownLists });
    await persist(KNOWN_LISTS_KEY, () => JSON.stringify(knownLists));
  },

  moveBareKnownWords: async () => {
    try {
      if (loadFailed(KNOWN_LISTS_KEY) || loadFailed(WORDS_KEY)) return;
      if (await AsyncStorage.getItem(BARE_KNOWN_MOVED_KEY)) return;
      const all = get().words;
      const bare = all.filter((w) => isBareKnownWord(w, all));
      if (bare.length) {
        const byLanguage = new Map<string, string[]>();
        for (const w of bare) byLanguage.set(w.language, [...(byLanguage.get(w.language) ?? []), w.word]);
        let knownLists = get().knownLists;
        const knownBatches = [...get().knownBatches];
        for (const [language, list] of byLanguage) {
          const had = new Set(knownLists[languageKey(language)] ?? []);
          knownLists = addToKnownList(knownLists, language, list);
          const added = (knownLists[languageKey(language)] ?? []).filter((w) => !had.has(w));
          if (added.length) knownBatches.push({ id: uuidv4(), language: languageKey(language), at: Date.now(), words: added, source: 'Saved words at 100% with nothing else to them' });
        }
        const drop = new Set(bare.map((w) => w.id));
        const words = all.filter((w) => !drop.has(w.id));
        set({ words, knownLists, knownBatches });
        await Promise.all([
          persist(WORDS_KEY, () => JSON.stringify(words)),
          persist(KNOWN_LISTS_KEY, () => JSON.stringify(knownLists)),
          persist(KNOWN_BATCHES_KEY, () => JSON.stringify(knownBatches)),
        ]);
      }
      await AsyncStorage.setItem(BARE_KNOWN_MOVED_KEY, String(Date.now()));
    } catch (e) {
      console.error('Failed to move bare known words', e);
    }
  },

  loadExcludedLanguages: async () => {
    try {
      const json = await AsyncStorage.getItem(EXCLUDED_LANGUAGES_KEY);
      if (json) set({ excludedLanguages: JSON.parse(json) });
      noteLoaded(EXCLUDED_LANGUAGES_KEY);
    } catch (e) {
      noteLoadFailed(EXCLUDED_LANGUAGES_KEY);
      console.error('Failed to load excluded languages', e);
    }
  },

  toggleExcludedLanguage: async (language) => {
    const key = languageKey(language);
    const current = get().excludedLanguages;
    const excludedLanguages = current.includes(key) ? current.filter((k) => k !== key) : [...current, key];
    set({ excludedLanguages });
    await persist(EXCLUDED_LANGUAGES_KEY, () => JSON.stringify(excludedLanguages));
  },

  refreshIgnoredWords: () => set({ ignoredWords: [...get().ignoredWords] }),

  toggleIgnoredWord: async (word, language, place) => {
    const lower = word.toLowerCase();
    const current = get().ignoredWords;
    const others = current.filter((w) => !(w.word === lower && w.language === language));
    // A word ignored on its own, e.g. a name, is kept out of that by saying so
    const ignoredWords: IgnoredWord[] = !isWordIgnored(current, lower, language, place)
      ? [...others, { word: lower, language }]
      : isAutomaticallyIgnored(lower, language, place) ? [...others, { word: lower, language, kept: true }] : others;
    set({ ignoredWords });
    await persist(IGNORED_WORDS_KEY, () => JSON.stringify(ignoredWords));
  },

  ignoreWords: async (words, language) => {
    const current = get().ignoredWords;
    const has = makeIgnoredWordChecker(current);
    const lower = [...new Set(words.map((w) => w.toLowerCase()))].filter((w) => !has(w, language));
    if (!lower.length) return;
    const again = new Set(lower);
    const ignoredWords = [...current.filter((w) => !(w.language === language && again.has(w.word))), ...lower.map((word) => ({ word, language }))];
    set({ ignoredWords });
    await persist(IGNORED_WORDS_KEY, () => JSON.stringify(ignoredWords));
  },

  toggleKeepIpa: async (word, language) => {
    const lower = word.toLowerCase();
    const current = get().ignoredWords;
    const isIt = (w: IgnoredWord) => w.word === lower && w.language === language;
    // One ignored on its own has no entry yet to say it on
    const ignoredWords = current.some(isIt)
      ? current.map((w) => (isIt(w) ? { ...w, keepIpa: !w.keepIpa } : w))
      : [...current, { word: lower, language, keepIpa: true }];
    set({ ignoredWords });
    await persist(IGNORED_WORDS_KEY, () => JSON.stringify(ignoredWords));
  },

  loadCompoundSplits: async () => {
    try {
      const json = await AsyncStorage.getItem(COMPOUND_SPLITS_KEY);
      if (json) set({ compoundSplits: JSON.parse(json) });
      noteLoaded(COMPOUND_SPLITS_KEY);
    } catch (e) {
      noteLoadFailed(COMPOUND_SPLITS_KEY);
      console.error('Failed to load compound splits', e);
    }
  },

  setCompoundSplit: async (word, parts) => {
    const compoundSplits = { ...get().compoundSplits };
    if (parts) {
      compoundSplits[word.toLowerCase()] = parts;
    } else {
      delete compoundSplits[word.toLowerCase()];
    }
    set({ compoundSplits });
    await persist(COMPOUND_SPLITS_KEY, () => JSON.stringify(compoundSplits));
  },

}));

// Review's whole-line typing quizzes read the ignored words and whether the music source can play a line
let lineEnvIgnored: IgnoredWord[] | null = null;
let lineEnvByEar: boolean | null = null;
const syncLineTypingEnv = (state: AppState) => {
  // Saved words and the known list aren't ignored on their own (LYR-641)
  setAutomaticIgnoreEnv({ words: state.words, knownLists: state.knownLists });
  if (state.ignoredWords !== lineEnvIgnored) {
    lineEnvIgnored = state.ignoredWords;
    setLineTypingEnv({ isIgnored: makeIgnoredWordChecker(state.ignoredWords) });
  }
  const byEar = canPlayLinesByEar(state);
  if (byEar !== lineEnvByEar) {
    lineEnvByEar = byEar;
    setLineTypingEnv({ linesByEar: byEar });
  }
};
syncLineTypingEnv(useStore.getState());
useStore.subscribe(syncLineTypingEnv);

// Review asks a language below A1 its words by themselves first (LYR-592). Listening before any screen does, so what
// they work out from new words goes by the level those words make
let levelWords: WordEntry[] | null = null;
let levelLists: KnownLists | null = null;
useStore.subscribe(({ words, knownLists }) => {
  if (words === levelWords && knownLists === levelLists) return;
  levelWords = words;
  levelLists = knownLists;
  setBelowA1(languagesBelowA1(words, knownLists));
});
