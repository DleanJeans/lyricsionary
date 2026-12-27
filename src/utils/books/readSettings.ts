/**
 * Book reading settings (LYR-214): the Read screen's own copy of Learn's display settings, so a bigger text
 * or Meaning off for reading doesn't change how songs look. A book starts from Learn's values the first time.
 */

import { splitHyphenSentence, splitLyricTokens } from '../cleanLyrics';
import { isCjkWord } from '../cjkWords';
import { clampMargin, MARGIN_SLIDERS, PAGE_MARGIN_DEFAULTS, PAGE_WIDTHS, type PageMarginSettings } from './margins';
import { clampSplitRatio, SPLIT_RATIO_DEFAULT } from './splitView';
import { validGoal } from './readingSession';
import { DEFAULT_SPEEDS, LISTEN_PAUSES, snapSpeed, validSpeeds } from './listen';
import { findBookFont } from './bookFonts';
import { clampFramePadding } from '../framePadding';

export type LineSpacing = 'compact' | 'normal' | 'roomy';

/** Page width and the four margins (LYR-264) come from PageMarginSettings */
export interface BookSettings extends PageMarginSettings {
  fontSize: number;
  lineSpacing: LineSpacing;
  /** LYR-274: each line of a paragraph but the last reaches the right margin */
  justifyText: boolean;
  /** LYR-287: the version beside is blurred, but for the sentence of the selected word */
  blurTranslation: boolean;
  showEmoji: boolean;
  showMeaning: boolean;
  showIpa: boolean;
  showIpaBrackets: boolean;
  wideWordSpacing: boolean;
  annotationGap: number;
  /** LYR-463: how far a selected word's frame stands off it */
  framePadding: number;
  highlightNewWords: boolean;
  quietKnownWords: boolean;
  showMasteryLevelColors: boolean;
  autoPlayAudio: boolean;
  /** A tap on the page, away from a word, hides the menus and the tab bar or brings them back (LYR-214) */
  tapToHideMenus: boolean;
  /** LYR-234: seconds without scrolling before the corner "show the menus" button fades out (scrolling brings it back) */
  hideButtonDelay: number;
  /** Side by side as a top/bottom split (LYR-229): the top pane's share of the height, as last dragged */
  splitRatio: number;
  /** LYR-247: where Word Details opens on a wide web screen: the right panel, a popover by the word, or the left */
  wordDetailsPlace: WordDetailsPlace;
  /** LYR-473: wide screens keep the right panel open with nothing in it to show, so the text doesn't move */
  keepPanel: boolean;
  /** LYR-482: the Google font a book's text is drawn in, '' for the app's own */
  font: string;
  /** LYR-482: the fonts added from Google Fonts; each device downloads their files itself */
  fonts: string[];
  /** LYR-357: the session timer's goal in minutes, 0 for none */
  timerGoal: number;
  /** LYR-357: the session timer stays in the corner while the menus are hidden */
  timerWhenHidden: boolean;
  /** LYR-478: what the session timer shows: m:ss, or whole minutes ("<1m", "12m") */
  timerFace: TimerFace;
  /** LYR-419: the listening voice's speed, 1 for its own */
  listenRate: number;
  /** LYR-487: the speed dialog's five quick speeds, slowest first */
  listenSpeeds: number[];
  /** LYR-419: seconds of quiet after each sentence */
  listenPause: number;
  /** LYR-419: with a version beside, its sentence is said after the book's */
  listenVersion: boolean;
  /** LYR-419: at a chapter's end the voice goes on with the next one */
  listenNextChapter: boolean;
}

export type WordDetailsPlace = 'right' | 'popover' | 'left';

export type TimerFace = 'clock' | 'minutes';

export const TIMER_FACES: { value: TimerFace; label: string }[] = [
  { value: 'clock', label: 'mm:ss' },
  { value: 'minutes', label: 'Minutes' },
];

/** LYR-247: the choices in Book Display Settings, left to right as the panels sit (LYR-288); Right side is the default */
export const WORD_DETAILS_PLACES: { value: WordDetailsPlace; label: string }[] = [
  { value: 'left', label: 'Left' },
  { value: 'popover', label: 'Popover' },
  { value: 'right', label: 'Right side' },
];

export const LINE_SPACINGS: { value: LineSpacing; label: string }[] = [
  { value: 'compact', label: 'Compact' },
  { value: 'normal', label: 'Normal' },
  { value: 'roomy', label: 'Roomy' },
];

/** A row's height as a multiple of the text size (renderLyricLine's lineHeightRatio; Learn's is 1.6) */
export const LINE_HEIGHT_RATIO: Record<LineSpacing, number> = { compact: 1.35, normal: 1.6, roomy: 1.95 };
/** The space under a paragraph as a multiple of the text size */
export const PARAGRAPH_GAP_RATIO: Record<LineSpacing, number> = { compact: 0.6, normal: 0.9, roomy: 1.3 };

export const HIDE_BUTTON_DELAY_MIN = 0.5;
export const HIDE_BUTTON_DELAY_MAX = 5;
export const HIDE_BUTTON_DELAY_STEP = 0.5;
export const HIDE_BUTTON_DELAY_DEFAULT = 1.5;
export const clampHideButtonDelay = (seconds: number) =>
  Math.max(HIDE_BUTTON_DELAY_MIN, Math.min(HIDE_BUTTON_DELAY_MAX, Math.round(seconds / HIDE_BUTTON_DELAY_STEP) * HIDE_BUTTON_DELAY_STEP));

export const BOOK_FONT_MIN = 12;
export const BOOK_FONT_MAX = 32;
/** Label gap steps, as in Learn's cycleAnnotationGap */
export const ANNOTATION_GAP_STEPS = [0, 1.5, 3, 6];

/** Settings Learn doesn't have, which start at their own defaults */
type BookOnlySetting = 'justifyText' | 'blurTranslation' | 'lineSpacing' | 'tapToHideMenus' | 'hideButtonDelay' | 'splitRatio' | keyof PageMarginSettings | 'wordDetailsPlace' | 'timerGoal' | 'timerWhenHidden' | 'timerFace' | 'listenRate' | 'listenSpeeds' | 'listenPause' | 'listenVersion' | 'listenNextChapter' | 'keepPanel' | 'font' | 'fonts';
const BOOK_ONLY: BookOnlySetting[] = ['justifyText', 'blurTranslation', 'lineSpacing', 'tapToHideMenus', 'hideButtonDelay', 'splitRatio', 'pageWidth', 'marginTop', 'marginBottom', 'marginLeft', 'marginRight', 'wordDetailsPlace', 'timerGoal', 'timerWhenHidden', 'timerFace', 'listenRate', 'listenSpeeds', 'listenPause', 'listenVersion', 'listenNextChapter', 'keepPanel', 'font', 'fonts'];

const KEYS: (keyof BookSettings)[] = [
  'fontSize', 'lineSpacing', 'justifyText', 'blurTranslation', 'showEmoji', 'showMeaning', 'showIpa', 'showIpaBrackets', 'wideWordSpacing',
  'annotationGap', 'framePadding', 'highlightNewWords', 'quietKnownWords', 'showMasteryLevelColors', 'autoPlayAudio', 'tapToHideMenus', 'hideButtonDelay', 'splitRatio',
  'pageWidth', 'marginTop', 'marginBottom', 'marginLeft', 'marginRight', 'wordDetailsPlace', 'timerGoal', 'timerWhenHidden', 'timerFace',
  'listenRate', 'listenSpeeds', 'listenPause', 'listenVersion', 'listenNextChapter', 'keepPanel', 'font', 'fonts',
];

/** A justified paragraph's word spaces are gaps between its words, so none is left at a line's end (LYR-274) */
export const justifiedWordGap = (fontSize: number, wideWordSpacing: boolean) => fontSize * (wideWordSpacing ? 0.88 : 0.28);

/**
 * Chinese, Japanese and Thai are laid out a character at a time with no spaces, so gaps would break their words apart.
 * The same goes for a sentence written with hyphens: justifying would spread space after each of its hyphens
 */
export const canJustify = (sentences: string[]) => !sentences.some((sentence) =>
  splitLyricTokens(sentence).some(isCjkWord) || sentence.split(/\s+/).some((token) => splitHyphenSentence(token).length > 1));

export const clampBookFontSize = (size: number) => Math.max(BOOK_FONT_MIN, Math.min(BOOK_FONT_MAX, Math.round(size)));

export const nextAnnotationGap = (gap: number) => ANNOTATION_GAP_STEPS[(ANNOTATION_GAP_STEPS.indexOf(gap) + 1) % ANNOTATION_GAP_STEPS.length];

/** The book settings Learn's values give, for a first open */
export function bookSettingsFromLearn(learn: Omit<BookSettings, BookOnlySetting>): BookSettings {
  const settings = { lineSpacing: 'normal', justifyText: false, blurTranslation: false, tapToHideMenus: true, hideButtonDelay: HIDE_BUTTON_DELAY_DEFAULT, splitRatio: SPLIT_RATIO_DEFAULT, ...PAGE_MARGIN_DEFAULTS, wordDetailsPlace: 'right', timerGoal: 0, timerWhenHidden: true, timerFace: 'clock', listenRate: 1, listenSpeeds: DEFAULT_SPEEDS, listenPause: 0, listenVersion: false, listenNextChapter: true, keepPanel: false, font: '', fonts: [] as string[] } as BookSettings;
  for (const key of KEYS) if (!BOOK_ONLY.includes(key as BookOnlySetting)) (settings as any)[key] = learn[key as keyof typeof learn];
  return settings;
}

/**
 * Saved book settings read back: a value missing or of the wrong kind (an older or broken save) takes
 * Learn's, so a setting added later starts where Learn is
 */
export function readBookSettings(json: string | null, learn: Omit<BookSettings, BookOnlySetting>): BookSettings {
  const base = bookSettingsFromLearn(learn);
  let saved: Record<string, unknown> = {};
  try {
    const parsed = json ? JSON.parse(json) : null;
    if (parsed && typeof parsed === 'object') saved = parsed;
  } catch {
    // A broken save starts from Learn's values
  }
  const out = { ...base };
  for (const key of KEYS) {
    const value = saved[key];
    if (value !== undefined && typeof value === typeof base[key]) (out as any)[key] = value;
  }
  if (!LINE_SPACINGS.some((s) => s.value === out.lineSpacing)) out.lineSpacing = 'normal';
  if (!WORD_DETAILS_PLACES.some((p) => p.value === out.wordDetailsPlace)) out.wordDetailsPlace = 'right';
  out.timerGoal = validGoal(out.timerGoal);
  if (!TIMER_FACES.some((f) => f.value === out.timerFace)) out.timerFace = 'clock';
  out.listenRate = Number.isFinite(out.listenRate) ? snapSpeed(out.listenRate) : 1;
  out.listenSpeeds = validSpeeds(out.listenSpeeds);
  if (!LISTEN_PAUSES.includes(out.listenPause)) out.listenPause = 0;
  out.fonts = Array.isArray(out.fonts) ? [...new Set(out.fonts.filter((f) => !!findBookFont(f)))] : [];
  if (out.font && !findBookFont(out.font)) out.font = '';
  out.fontSize = clampBookFontSize(out.fontSize);
  out.hideButtonDelay = clampHideButtonDelay(out.hideButtonDelay);
  out.splitRatio = clampSplitRatio(out.splitRatio);
  if (!PAGE_WIDTHS.some((w) => w.value === out.pageWidth)) out.pageWidth = 'column';
  for (const { key } of MARGIN_SLIDERS) out[key] = clampMargin(key, out[key]);
  if (!ANNOTATION_GAP_STEPS.includes(out.annotationGap)) out.annotationGap = base.annotationGap;
  out.framePadding = clampFramePadding(out.framePadding);
  return out;
}

export const pickBookSettings = (state: BookSettings): BookSettings =>
  Object.fromEntries(KEYS.map((key) => [key, state[key]])) as unknown as BookSettings;

/** The settings a Look Up context card draws its line with: a book's line follows Book settings, a song's Learn's (LYR-226) */
export type LineDisplaySettings = Pick<
  BookSettings,
  'showIpa' | 'showIpaBrackets' | 'showEmoji' | 'showMeaning' | 'showMasteryLevelColors' | 'quietKnownWords' | 'highlightNewWords' | 'wideWordSpacing' | 'annotationGap' | 'framePadding'
>;

export const LINE_DISPLAY_KEYS: (keyof LineDisplaySettings)[] = [
  'showIpa', 'showIpaBrackets', 'showEmoji', 'showMeaning', 'showMasteryLevelColors', 'quietKnownWords', 'highlightNewWords', 'wideWordSpacing', 'annotationGap', 'framePadding',
];

export function lineDisplaySettings(fromBook: boolean | undefined, learn: LineDisplaySettings, book: LineDisplaySettings): LineDisplaySettings {
  const from = fromBook ? book : learn;
  return Object.fromEntries(LINE_DISPLAY_KEYS.map((key) => [key, from[key]])) as unknown as LineDisplaySettings;
}

/** Height an annotation row adds above a word: the 10px text's line, and the space is 14px minus a -6px margin */
const ANNOTATION_ROW = 12;
const ANNOTATION_SPACE = 8;

/** Extra height each line of the book's text gets from IPA / meaning shown above its words (LYR-246) */
export function annotationExtra(showIpa: boolean, showMeaning: boolean): number {
  const rows = (showIpa ? 1 : 0) + (showMeaning ? 1 : 0);
  return Math.max(ANNOTATION_SPACE, rows * ANNOTATION_ROW - 6);
}

/** The version beside the book is drawn with the book's own font size and line height; on web the height
 * IPA or a meaning above the words adds is added too, so both columns' lines stay level (LYR-246) */
export function versionTextStyle(fontSize: number, lineSpacing: LineSpacing, extra = 0) {
  return { fontSize, lineHeight: Math.round(fontSize * LINE_HEIGHT_RATIO[lineSpacing] + extra) };
}
