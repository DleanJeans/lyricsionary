import type { WordMemory } from '../utils/memory';
import type { Refresh, SenseSkill, SkillCarry, TypeResult } from '../utils/skills';
import type { PartOfSpeech } from '../utils/partOfSpeech';
import type { WiktionaryAudio } from '../utils/wiktionary';
import type { QuizStats } from '../utils/wordQuiz';

export interface Song {
  id: string;
  songName: string;
  artistName: string;
  originalLyrics: string;
  originalLanguages?: string[];
  sourceUrl?: string;
  sourceUrlTitle?: string;
  translations: Translation[];
  /** Other versions of the original lyrics, e.g. from another site. `originalLyrics` stays the main one */
  extraOriginals?: ExtraOriginal[];
  /** Which original Learn shows: an extra's id, or the main one when unset */
  learnOriginalId?: string;
  createdAt: number;
  updatedAt: number;
  lastOpenedAt?: number;
  openCount?: number;
  /** Where the singing starts, in seconds, for scrolling lyrics with no synced timings (LYR-662) */
  singingStart?: number;
  /** Notes on lines, by the line's text so every repeat of a line shares one */
  lineNotes?: Record<string, string>;
  /** Lines left out of learning, by the line's text: their words aren't colored, counted or quizzed */
  ignoredLines?: string[];
  /** Lines set to another language than the song's, by the line's text: their words are looked up and saved in it */
  lineLanguages?: Record<string, string>;
  /** Hidden from the Songs list, with its words kept */
  archivedAt?: number;
  /** The YouTube video picked for it, and how much later than the synced lyrics' times its lines are sung */
  youtube?: { videoId: string; title?: string; offsetMs?: number };
  /** The cover picked by hand in Songs, or none at all (LYR-550). Unset: the one found by itself */
  coverPick?: CoverArt | 'none';
}

export interface CoverArt {
  /** The image, loaded from its service */
  url: string;
  /** Where it's from, linked beside it: a spotify:track: URI, or the song's iTunes page */
  link: string;
  source: 'spotify' | 'itunes';
}

export interface ExtraOriginal {
  id: string;
  /** Names the version, e.g. "Genius"; the site's name when unset */
  label?: string;
  lyrics: string;
  sourceUrl?: string;
  sourceUrlTitle?: string;
}

export type SnippetSourceKind = 'youtube' | 'reddit' | 'message' | 'other';

/**
 * A short pasted text (LYR-488): a comment, a message, a paragraph. The reader shows each as its own one-chapter
 * book (utils/snippets) that is never listed with the books
 */
export interface Snippet {
  id: string;
  text: string;
  /** A language's name, as in LANGUAGES */
  language: string;
  sourceKind?: SnippetSourceKind;
  /** Who wrote it, e.g. "@sonnenfan" */
  sourceName?: string;
  /** The song it is about, and its title and artist as they were */
  songId?: string;
  songName?: string;
  songArtist?: string;
  createdAt: number;
  updatedAt: number;
}

export interface Translation {
  language: string;
  /** Tells apart several translations in one language, e.g. "Genius" and "DeepL" */
  label?: string;
  lyrics: string;
  /** The song's title in this language */
  title?: string;
  sourceUrl?: string;
  sourceUrlTitle?: string;
}

/** A run of words picked in a translation: `at` is where it starts in the line's translations joined by newlines */
export interface HighlightPart {
  at: number;
  text: string;
}

export interface WordContext {
  context: string;
  emoji?: string;
  ipa?: string;
  definition?: string;
  /** The meaning isn't shown above this line's word in Learn, though quizzes still use it */
  hideAbove?: boolean;
  songId?: string;
  songName?: string;
  fromSong?: boolean;
  occurrence?: number;
  translation?: string;
  /** Where the definition was picked in the translation, so a word that's there twice keeps the one picked */
  definitionAt?: number;
  /** The translation words picked to highlight when they aren't the meaning as one piece: "been my truth" for "be true", or words apart (LYR-461) */
  highlight?: HighlightPart[];
  /** The type of word this sense is, e.g. "noun" for Leben "life" and "verb" for Leben "to live" */
  partOfSpeech?: PartOfSpeech;
  /** A context from a book (Books mode, LYR-187): `context` is its one sentence, and fromSong stays true */
  bookId?: string;
  bookTitle?: string;
  /** Where the sentence is in the book, to open it there */
  bookAt?: BookPlace;
  /** The ids of books it was saved under before moving to this one (LYR-405) */
  movedFrom?: string[];
}

/** The book and place a tapped word came from, passed to Look Up in place of a song */
export interface BookRef {
  bookId: string;
  bookTitle?: string;
  bookAt?: BookPlace;
}

/** A place in a book's text: chapter, paragraph and sentence, each counted from 0 */
export interface BookPlace {
  chapter: number;
  paragraph: number;
  sentence?: number;
}

/** A footnote in a chapter (LYR-314): where its mark goes, and what it says */
export interface BookNote {
  paragraph: number;
  sentence: number;
  /** How many of the sentence's characters come before the mark */
  at: number;
  /** The mark as the book writes it, e.g. 1 or * */
  label: string;
  text: string;
}

/** A run of a sentence the book prints in italics, bold or small capitals (LYR-358) */
export interface BookTextSpan {
  /** Its characters in the sentence, from the first up to the one after the last */
  from: number;
  to: number;
  italic?: boolean;
  bold?: boolean;
  caps?: boolean;
}

/** How the book prints a paragraph, where that differs from plain text (LYR-358) */
export interface BookParagraphStyle {
  paragraph: number;
  /** Times the text size, e.g. 1.5 for a title */
  size?: number;
  /** The whole paragraph is bold */
  bold?: boolean;
  align?: 'center' | 'right';
  /** In a box with a border: its first paragraph, or one that goes on in the same box */
  box?: 'start' | 'more';
  /** Set in from the left, as a quote without a box */
  inset?: boolean;
  /** The next paragraph is only its next line (a <br>), so it sits close */
  tight?: boolean;
  spans?: (BookTextSpan & { sentence: number })[];
}

/** A chapter of a book's text: its title and its paragraphs, each a list of sentences */
export interface BookChapter {
  title: string;
  paragraphs: string[][];
  /** Its footnotes; their marks aren't part of the sentences (LYR-314) */
  notes?: BookNote[];
  /** Its paragraphs that aren't plain text; a book imported before LYR-358 has none */
  styles?: BookParagraphStyle[];
  /** How deep the table of contents nests it: unset for the top level, 1 for a chapter inside a part (LYR-227) */
  level?: number;
}

/** A book's text, kept apart from the store (services/bookText), since a book is far bigger than its record */
export interface BookText {
  bookId: string;
  chapters: BookChapter[];
}

/** A book in Books mode (LYR-187); its text is stored apart, under the same id */
export interface Book {
  id: string;
  title: string;
  /** The title it was imported with, kept once it's renamed (LYR-552) */
  fileTitle?: string;
  author?: string;
  languages: string[];
  format: 'epub' | 'pdf';
  /** Tells the same file imported again */
  fileHash: string;
  /** The cover as a data: URI, kept in the record by books imported before LYR-216 */
  cover?: string;
  /** The cover is stored apart (services/bookCover), under the same id */
  hasCover?: boolean;
  /** When the cover was last replaced, to redraw it */
  coverAt?: number;
  chapters: { title: string; paragraphs: number; level?: number }[];
  wordCount: number;
  importedAt: number;
  lastOpenedAt?: number;
  openCount?: number;
  /** Where the reader was last: chapter and paragraph */
  position: BookPlace;
  archivedAt?: number;
  /** Books with the same group are versions of each other, e.g. an original and its translations (LYR-217) */
  versionGroup?: string;
  /** The version the reader shows beside this book; 'none' for this book alone, unset for the one opened last */
  besideVersionId?: string;
  /** The version shown last before the book was set to be read alone, which the Read screen's quick switch brings back (LYR-229) */
  lastBesideVersionId?: string;
  /** The web's own besideVersionId and lastBesideVersionId: Side by side is kept per platform (LYR-300) */
  webBesideVersionId?: string;
  webLastBesideVersionId?: string;
  /** When the book's list entry last changed (reading place, title...), to keep the newer one when two devices sync (LYR-219) */
  updatedAt?: number;
  /** When the book's text was last rebuilt from its file imported again (LYR-227), to save it to Drive again and download it on other devices */
  textAt?: number;
  /** The importer's version its text was made with, so an older one is read again from its file (LYR-314) */
  parser?: number;
  /** When the book's text was saved to the app's Google Drive folder, so other devices can download it (LYR-219) */
  driveAt?: number;
  /** The coverAt of the cover saved to Drive, to save it again once it's replaced */
  driveCoverAt?: number;
  /** The size of the book's text file in Drive, in bytes */
  textBytes?: number;
  /** The Drive file it was imported from (the import folder), so it isn't imported again */
  driveFileId?: string;
  /** Another file was picked for it since (LYR-359): Reimport doesn't go back to the Drive one */
  driveFileReplaced?: boolean;
  /** The app uploaded that file (LYR-484), so deleting the book may offer to trash it */
  driveUploaded?: boolean;
  /** Only on this device: the book came from another device and its text isn't here until it's downloaded. Never synced */
  notHere?: boolean;
}

/** All | Songs | Books | Snippets: where words were saved from (LYR-494) */
export type TextSource = 'all' | 'songs' | 'books' | 'snippets';
/** A text that can be opened */
export type TextKind = 'song' | 'book' | 'snippet';

// Seen: saved, not tested yet. Recognized: picks its meaning from a few. Recalled: comes up with the
// word from its meaning or the lyric. Known: still right after a couple of weeks.
export type MasteryLevel = 'Seen' | 'Recognized' | 'Recalled' | 'Known';
export const MASTERY_LEVELS: MasteryLevel[] = ['Seen', 'Recognized', 'Recalled', 'Known'];

/** The level of a word saved with the old levels, e.g. Learning -> Recognized */
export function toMasteryLevel(level?: string): MasteryLevel {
  switch (level) {
    case 'Recognized':
    case 'Learning':
      return 'Recognized';
    case 'Recalled':
      return 'Recalled';
    case 'Known':
    case 'Mastered':
      return 'Known';
    default:
      return 'Seen';
  }
}

/** Something that happened to a saved word: a quiz answer, or its level set by hand or when saved */
export interface WordEvent {
  at: number;
  /** A quiz answer: which quiz and whether it was right */
  kind?: 'meaning' | 'lyric';
  correct?: boolean;
  /** The quiz type's id (QUIZ_TYPES in reviewQuiz.ts), e.g. 'lyric-typed'; older answers have none */
  type?: string;
  /** The answer was given with a hint, which halves its points */
  hinted?: boolean;
  /** How many hints were taken */
  hints?: number;
  /** The meaning asked about (skills.ts meaningKey), for a word with several */
  meaningKey?: string;
  /** Seconds from the quiz being ready to the pick, the mic tap or a typed answer's Check, writing left out (answerTimer.ts) */
  seconds?: number;
  /** A second miss in a review's Once more round: it lost points, but isn't a first try, so isn't counted */
  retry?: boolean;
  /** The level the word went to, when this changed it */
  level?: MasteryLevel;
  /** The word was saved, at `level` */
  saved?: boolean;
  /** Extra points that aren't a quiz answer: Meaning from a right Fill in the blank on another word (`by`) in its line, or Speaking for saying a whole line in Review */
  boost?: { skill: 'meaning' | 'speaking'; from: number; to: number; by?: string };
}

/** What a quiz tells about how an answer was given, kept on its history event */
export interface AnswerDetails {
  /** When it was answered: an answer two devices both save, for one review, is the same answer (LYR-682) */
  at?: number;
  hints?: number;
  seconds?: number;
  /** A spoken answer on its first try, for the First try bonus (LYR-603) */
  firstTry?: boolean;
  /** The word was in an earlier quiz's line this review, so being quick adds nothing */
  noQuickBonus?: boolean;
}

export interface WordEntry {
  id: string;
  word: string;
  language: string;
  pronunciation: string;
  /** Portuguese words: the European IPA, while `pronunciation` is the Brazilian one */
  pronunciationPT?: string;
  /** Set on a copy in Learn whose pronunciation and pronunciationPT are swapped to put European first, never saved */
  ptFirst?: boolean;
  contexts: WordContext[];
  lastLookedUp: number;
  /** When the word was first saved, for the sidebar's count of words saved this week */
  savedAt?: number;
  masteryLevel?: MasteryLevel;
  /** Word quiz answers, which move the word up a level */
  quiz?: QuizStats;
  emoji?: string;
  /** Quiz answers and level changes, oldest first */
  history?: WordEvent[];
  /** Each skill's memory after the answers that no longer fit in `history` (memory.ts, LYR-281) */
  memory?: WordMemory;
  /** The saved word this one is a form of, e.g. voulez of vouloir; each form keeps its own IPA, audio, level and contexts */
  baseId?: string;
  /** Its base form was removed by hand, so Wiktionary doesn't set it again */
  noAutoBase?: boolean;
  /** Other spellings merged into this word, e.g. veux and voulez for vouloir */
  forms?: string[];
  /** The IPA each merged form had of its own, by spelling, e.g. voulez: /vule/ for vouloir */
  formIpas?: Record<string, string>;
  /** The user's own note, e.g. a mnemonic or a grammar tip */
  note?: string;
  definitions?: { text: string; songId?: string; songName?: string; lyricsLine?: string }[];
  /** Wiktionary's pronunciation recordings, kept so the word doesn't fetch them again; empty when it has none */
  audio?: WiktionaryAudio[];
  /** Recordings flagged as wrong, so fetching again skips them */
  removedAudio?: string[];
  /** The recording picked with the star: shown first and the one that autoplays; the first one plays when unset or gone */
  mainAudio?: string;
  /** Each quiz type's last result (skills.ts): right ticks it off, wrong has it asked again */
  quizTypes?: Record<string, TypeResult>;
  /** Credit carried over from the level the word had before skills */
  skillCarry?: SkillCarry;
  /** When the word, once at 100%, is next asked one of its hard types again */
  refresh?: Refresh;
  /** A word with two or more meanings: each meaning's own Meaning progress, by meaningKey (skills.ts, LYR-80) */
  senses?: Record<string, SenseSkill>;
}

export type RootTabParamList = {
  Editor: { blankKey?: number; songId?: string; lineIndex?: number; lineKey?: number; translationLanguage?: string } | undefined;
  Web: { url?: string } | undefined;
  /** fillIn: open the song with its saved words to recall as gaps */
  /** focus: select a word on a line, e.g. one opened from another song's word card */
  /** focus without a word just goes to the line, e.g. one found by searching the lyrics */
  Learn: { songId?: string; fillIn?: boolean; openKey?: number; /** Opens Write (the reader's switch) */ write?: number; /** The song is only shown for a review's quiz, so the address stays /learn */ byReview?: boolean; focus?: { word?: string; line: string; occurrence?: number } } | undefined;
  Library: undefined;
  Snippets: undefined;
  Songs: { searchQuery?: string } | undefined;
  /** The Library's list of books (LYR-187) */
  Books: undefined;
  /** The reader, part of Learn (LYR-494); at: a place to open, e.g. from a word's context */
  Read: { bookId?: string; at?: BookPlace; word?: string; openKey?: number; /** A look from a saved context: the reading place isn't saved (utils/books/peek) */ peek?: boolean; from?: { name: string; params?: object } } | undefined;
  Words: undefined;
  WordLookup: {
    word: string;
    wordId?: string;
    songId?: string;
    songName?: string;
    artistName?: string;
    lyricsLine?: string;
    translationLine?: string;
    originalLanguages?: string[];
    // A language from the web address (/word/haus?lang=German), used like originalLanguages
    lang?: string;
    source?: 'Learn' | 'Words';
    occurrence?: number;
    // Opened from a review quiz's line, so the line counts as the word's context like one from Learn
    quizLine?: boolean;
    // IPA the Look Up card already found, so the page doesn't have to be read again
    ipa?: string[];
    // Opened from a book's sentence in the reader: the context saved is from that book
    bookId?: string;
    bookTitle?: string;
    bookAt?: BookPlace;
    // Set once a word in a context's line replaced the page's word: where Word Details was first opened from,
    // which is where closing it goes
    openedFrom?: { source?: 'Learn' | 'Words'; songId?: string; bookId?: string };
    // The screen Word Details was pulled up over, which Back returns to (LYR-572); set by openWordDetails
    openedOn?: string;
  } | undefined;
  /** from: the tab Settings was opened from, to go back to */
  Settings: { from?: string } | undefined;
  /** Past reviews (LYR-67); id: the one opened; from: the tab to go back to */
  ReviewHistory: { id?: string; from?: string } | undefined;
  Changelog: { from?: string } | undefined;
};
