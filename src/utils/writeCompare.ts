import { getLanguageNameFromCode } from '../constants/languages';
import { editDistance } from './editDistance';
import { shuffle } from './shuffle';

/**
 * Write mode (Learn's third tab): what you wrote in the language you're learning, compared word by
 * word with DeepL's translation of what you meant. Words match in any order and any case. A word in
 * another form (a different ending, a missing accent, a small slip, or a form of the same saved word)
 * is "close" and worth half a point. Nothing is taken away for a wrong word.
 */

export type GuessStatus = 'right' | 'close' | 'hinted' | 'wrong';
export type TranslationStatus = 'right' | 'close' | 'hinted' | 'missed';

export interface WriteToken<S> {
  text: string;
  /** A word, or what sits between words (spaces, punctuation), which is drawn as it is */
  word: boolean;
  status?: S;
  /** The word on the other side this one matched, e.g. konnte for kann */
  match?: string;
}

export interface WriteResult {
  guess: WriteToken<GuessStatus>[];
  translation: WriteToken<TranslationStatus>[];
  right: number;
  close: number;
  hinted: number;
  missed: number;
  /** The translation's words */
  total: number;
  /** One for each right word, a half for each close one */
  points: number;
  /** The matched words come in another order than the translation's */
  orderDiffers: boolean;
  /** Yours put back into your language says what you wrote, so all of it counts (acceptWriting) */
  accepted?: boolean;
  /** Put together from DeepL's scrambled words (Build it from words): half points */
  built?: boolean;
  /**
   * Translate (LYR-190): `translation` holds the foreign text you translated, its words marked by whether your
   * translation, put back into that language, carried them over
   */
  foreign?: boolean;
}

// Han, kana and Hangul syllables are compared one character at a time, as they have no spaces
const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
const WORD = /[\p{L}\p{M}\p{N}]+(?:['’][\p{L}\p{M}\p{N}]+)*/gu;

/** Splits a text into words and what's between them, keeping every character */
export function tokenize(text: string): { text: string; word: boolean }[] {
  const tokens: { text: string; word: boolean }[] = [];
  let at = 0;
  const pushGap = (end: number) => {
    if (end > at) tokens.push({ text: text.slice(at, end), word: false });
  };
  for (const m of text.matchAll(WORD)) {
    const start = m.index ?? 0;
    pushGap(start);
    const piece = m[0];
    if (CJK.test(piece)) {
      // Each CJK character on its own, runs of other letters (e.g. Latin in Japanese) kept together
      for (const part of piece.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]|[^\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]+/gu) ?? []) {
        tokens.push({ text: part, word: true });
      }
    } else tokens.push({ text: piece, word: true });
    at = start + piece.length;
  }
  pushGap(text.length);
  return tokens;
}

export const normalizeWord = (word: string) => word.normalize('NFC').replace(/’/g, "'").toLowerCase();
const plain = (word: string) => normalizeWord(word).normalize('NFD').replace(/\p{M}/gu, '');

/**
 * Whether two different words are close: the same but for accents, a slip of a letter or two,
 * another ending on the same stem (schreibe, schreiben) or another vowel (kann, konnte), e.g. not die and das
 */
export function isCloseWord(a: string, b: string): boolean {
  const x = plain(a);
  const y = plain(b);
  if (x === y) return true;
  const shorter = Math.min([...x].length, [...y].length);
  const longer = Math.max([...x].length, [...y].length);
  if (shorter < 3) return false;
  const edits = editDistance(x, y);
  if (edits <= (longer >= 7 ? 2 : 1) && shorter >= 4) return true;
  let prefix = 0;
  while (prefix < x.length && prefix < y.length && x[prefix] === y[prefix]) prefix++;
  if (prefix >= 4 && prefix >= (shorter * 2) / 3) return true;
  // Another vowel and an ending on the same consonants, e.g. kann and konnte, sing and sang
  const sx = skeleton(x);
  const sy = skeleton(y);
  if (shorter < 4 || Math.min(sx.length, sy.length) < 2 || x[0] !== y[0]) return false;
  // The same consonants (sing, sang), or a short stem with an ending (kann, konnte) but not schon, schneit
  return sx === sy || (Math.min(sx.length, sy.length) <= 2 && Math.abs(sx.length - sy.length) <= 1 && (sx.startsWith(sy) || sy.startsWith(sx)));
}

// A word's consonants, with doubled ones once, e.g. knt for konnte
const skeleton = (word: string) => word.replace(/[aeiouyäöü]/g, '').replace(/(.)\1+/g, '$1');

/**
 * Compares what you wrote with the translation.
 * - hints: words Hint filled in, matched without points
 * - sameWord: whether two words are forms of one saved word (e.g. kann and konnte under können), which makes them close
 */
export function compareWriting(
  guessText: string,
  translationText: string,
  options: { hints?: string[]; sameWord?: (a: string, b: string) => boolean } = {}
): WriteResult {
  const guess: WriteToken<GuessStatus>[] = tokenize(guessText);
  const translation: WriteToken<TranslationStatus>[] = tokenize(translationText);
  const gWords = guess.map((t, i) => (t.word ? i : -1)).filter((i) => i >= 0);
  const tWords = translation.map((t, i) => (t.word ? i : -1)).filter((i) => i >= 0);
  const taken = new Set<number>();
  // Which translation word each written word matched, to tell the order
  const matchedAt: number[] = [];
  const hints = new Map<string, number>();
  for (const h of options.hints ?? []) hints.set(normalizeWord(h), (hints.get(normalizeWord(h)) ?? 0) + 1);

  const link = (g: number, t: number, kind: 'right' | 'close') => {
    taken.add(t);
    const key = normalizeWord(translation[t].text);
    const hinted = kind === 'right' && (hints.get(key) ?? 0) > 0;
    if (hinted) hints.set(key, (hints.get(key) ?? 0) - 1);
    guess[g].status = hinted ? 'hinted' : kind;
    translation[t].status = hinted ? 'hinted' : kind;
    guess[g].match = translation[t].text;
    translation[t].match = guess[g].text;
    matchedAt[g] = t;
  };

  // Same word first, the nearest unmatched one in the translation's order
  for (const g of gWords) {
    const key = normalizeWord(guess[g].text);
    const t = tWords.find((i) => !taken.has(i) && normalizeWord(translation[i].text) === key);
    if (t !== undefined) link(g, t, 'right');
  }
  // Then close words, the most alike pairs first
  const pairs: { g: number; t: number; score: number }[] = [];
  for (const g of gWords) {
    if (guess[g].status) continue;
    for (const t of tWords) {
      if (taken.has(t)) continue;
      const a = guess[g].text;
      const b = translation[t].text;
      if (isCloseWord(a, b) || options.sameWord?.(a, b)) {
        pairs.push({ g, t, score: -editDistance(plain(a), plain(b)) - Math.abs(gWords.indexOf(g) - tWords.indexOf(t)) / 100 });
      }
    }
  }
  pairs.sort((a, b) => b.score - a.score);
  for (const p of pairs) if (!guess[p.g].status && !taken.has(p.t)) link(p.g, p.t, 'close');

  for (const g of gWords) guess[g].status ??= 'wrong';
  for (const t of tWords) translation[t].status ??= 'missed';

  const count = (s: TranslationStatus) => tWords.filter((t) => translation[t].status === s).length;
  const right = count('right');
  const close = count('close');
  const order = gWords.map((g) => matchedAt[g]).filter((t) => t !== undefined);
  return {
    guess,
    translation,
    right,
    close,
    hinted: count('hinted'),
    missed: count('missed'),
    total: tWords.length,
    points: right + close / 2,
    orderDiffers: order.some((t, i) => i > 0 && t < order[i - 1]),
  };
}

/** The translation's first word not written yet, which Hint adds to what you wrote */
export function nextHint(guessText: string, translationText: string, hints: string[] = []): string | undefined {
  const { translation } = compareWriting(guessText, translationText, { hints });
  return translation.find((t) => t.word && t.status === 'missed')?.text;
}

/** Points as shown, with a half as ½, e.g. 10½ */
export const formatPoints = (points: number) => {
  const whole = Math.floor(points);
  return points - whole >= 0.5 ? (whole ? `${whole}½` : '½') : String(whole);
};

/**
 * The lines tried one at a time: each written line with its line of DeepL's translation. DeepL keeps
 * line breaks, but when its lines don't line up with yours, the whole text is one line.
 */
export function writeLines(source: string, translation?: string | null): { source: string; translation?: string }[] {
  const lines = source.split('\n').map((l) => l.trim()).filter(Boolean);
  if (!translation) return lines.map((l) => ({ source: l }));
  const translated = translation.split('\n').map((l) => l.trim()).filter(Boolean);
  if (translated.length === lines.length) return lines.map((l, i) => ({ source: l, translation: translated[i] }));
  return [{ source: lines.join(' '), translation: translated.join(' ') }];
}

// English short forms written out, so "couldn't" reads the same as "could not"
const expandContractions = (text: string) =>
  text
    .replace(/’/g, "'")
    .replace(/\bcan't\b/gi, 'can not')
    .replace(/\bwon't\b/gi, 'will not')
    .replace(/\bcannot\b/gi, 'can not')
    .replace(/\b(it|that|what|there|here|where|who|he|she)'s\b/gi, '$1 is')
    .replace(/\blet's\b/gi, 'let us')
    .replace(/n't\b/gi, ' not')
    .replace(/'re\b/gi, ' are')
    .replace(/'m\b/gi, ' am')
    .replace(/'ve\b/gi, ' have')
    .replace(/'ll\b/gi, ' will')
    .replace(/'d\b/gi, ' would');

/**
 * Whether you wrote DeepL's line word for word (case and punctuation aside). Then putting yours back into the
 * other language can't change the grade, so Check needn't wait for it
 */
export function isExactMatch(guessText: string, translationText: string): boolean {
  const words = (text: string) => tokenize(text).filter((t) => t.word).map((t) => normalizeWord(t.text)).join(' ');
  const written = words(guessText);
  return !!written && written === words(translationText);
}

/**
 * Whether your translation, put back into the language you wrote in, says what you wrote: every word
 * of your sentence is there (in any order, another form counts) and nothing else is
 */
export function meansTheSame(backTranslation: string, source: string): boolean {
  const r = compareWriting(expandContractions(backTranslation), expandContractions(source));
  return r.total > 0 && r.missed === 0 && r.guess.every((t) => !t.word || t.status !== 'wrong');
}

/**
 * Your words differ from DeepL's only by a slip: a word in another form (close), or a wrong word that is
 * a letter or two off one DeepL has (a for as). Then it's the same sentence with a mistake, not another way to say it
 */
export function nearMiss(result: WriteResult): boolean {
  if (result.close > 0) return true;
  const wrong = result.guess.filter((t) => t.word && t.status === 'wrong').map((t) => plain(t.text));
  const missed = result.translation.filter((t) => t.word && t.status === 'missed').map((t) => plain(t.text));
  return wrong.some((w) => missed.some((m) => editDistance(w, m) <= Math.max(1, Math.floor(Math.max(w.length, m.length) / 4))));
}

/**
 * Whether to take your translation as right though it isn't DeepL's: it reads back as what you wrote
 * and it is said another way, not DeepL's sentence with a slip in it
 */
export function shouldAccept(result: WriteResult, backTranslation: string | undefined | null, source: string): boolean {
  const imperfect = result.missed + result.close > 0 || result.guess.some((t) => t.word && t.status === 'wrong');
  return !!backTranslation && imperfect && !nearMiss(result) && meansTheSame(backTranslation, source);
}

/**
 * A translation that means the same as what you wrote, though DeepL put it another way: every word
 * of yours counts as right (but for hinted ones), and DeepL's line is shown only as another way to say it
 */
export function acceptWriting(result: WriteResult): WriteResult {
  const guess = result.guess.map((t) => (t.word && t.status !== 'hinted' ? { ...t, status: 'right' as const } : t));
  const words = guess.filter((t) => t.word);
  const right = words.filter((t) => t.status === 'right').length;
  return { ...result, guess, right, close: 0, missed: 0, hinted: words.length - right, total: words.length, points: right, orderDiffers: false, accepted: true };
}

/** What a check writes to a saved sentence */
export interface WriteAttempt {
  source: string;
  guess: string;
  translation: string;
  hints?: string[];
  back?: string;
  built?: boolean;
}

/**
 * A saved sentence after trying it again: the new attempt replaces what was saved, so its score
 * updates, unless it scores lower or is of another sentence (then null)
 */
export function retriedEntry<E extends WriteAttempt>(entry: E, attempt: WriteAttempt, before: WriteResult, after: WriteResult): E | null {
  const same = (text: string) => text.trim().replace(/\s+/g, ' ');
  const share = (r: WriteResult) => (r.total ? r.points / r.total : 0);
  if (same(entry.source) !== same(attempt.source) || share(after) < share(before)) return null;
  const { guess, translation, hints, back, built } = attempt;
  return { ...entry, guess, translation, hints, back, built };
}

/** DeepL's words in a scrambled order, for building the sentence from them (no punctuation) */
export function scrambleWords(translation: string, random: () => number = Math.random): string[] {
  const words = tokenize(translation).filter((t) => t.word).map((t) => t.text);
  if (words.length < 2) return words;
  const same = (a: string[]) => a.every((w, i) => w === words[i]);
  let out = words;
  for (let tries = 0; tries < 5 && same(out); tries++) {
    out = shuffle(words, random);
  }
  // Still in DeepL's order (e.g. all the same word or a stuck random): move the first word to the end
  return same(out) ? [...words.slice(1), words[0]] : out;
}

/** A sentence built from the scrambled words is worth half of what writing it would be */
export function builtFromWords(result: WriteResult): WriteResult {
  return { ...result, points: result.points / 2, built: true };
}

/** Try again stays hidden this long after a saved sentence's translation was revealed */
export const RETRY_COOLDOWN_MS = 15 * 60 * 1000;

/** Milliseconds until Try again shows again for a sentence revealed at `revealedAt` (0 when it shows) */
export function retryCooldownLeft(revealedAt: number | undefined, now: number): number {
  if (revealedAt === undefined) return 0;
  return Math.max(0, revealedAt + RETRY_COOLDOWN_MS - now);
}

export const SAVED_WAIT_MS = 12 * 60 * 60 * 1000;

/** Milliseconds until a sentence saved at `savedAt` may be tried again: 12 hours (0 when it may) */
export function savedWaitLeft(savedAt: number, now: number): number {
  return Math.max(0, savedAt + SAVED_WAIT_MS - now);
}

/** Short text for a wait: "4h", "35m", "<1m" (rounded up to the next unit) */
export function formatWaitLeft(ms: number): string {
  const minutes = Math.ceil(ms / 60000);
  if (minutes < 1) return '<1m';
  if (minutes < 60) return `${minutes}m`;
  return `${Math.ceil(minutes / 60)}h`;
}

/**
 * Translate (LYR-190): foreign text pasted from anywhere, one sentence a line, so DeepL keeps a line for each
 * and they are tried one at a time. Line breaks already there stay.
 */
export function splitSentences(text: string): string {
  return text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .flatMap((l) => l.split(/(?<=[.!?…。！？]["“”»«']?)\s+(?=\S)/u))
    .map((l) => l.trim())
    .filter(Boolean)
    .join('\n');
}

/**
 * Translate (LYR-190): grades how much of a foreign sentence your translation understood. DeepL puts yours
 * back into the foreign language, and each word of the original that comes back is right (in another form,
 * close). When yours means the same as DeepL's translation, every word counts. Each Hint takes a word's point.
 * Without the way back (DeepL too slow), yours is compared with DeepL's translation word by word instead.
 */
export function compareTranslating(
  foreignText: string,
  guessText: string,
  translationText: string,
  backTranslation: string | null | undefined,
  options: { hints?: string[]; sameWord?: (a: string, b: string) => boolean } = {}
): WriteResult {
  const hints = options.hints ?? [];
  if (!backTranslation?.trim()) return { ...compareWriting(guessText, translationText, { hints }), foreign: false };
  const read = compareWriting(backTranslation, foreignText, { sameWord: options.sameWord });
  const sameMeaning = meansTheSame(guessText, translationText);
  const translation = sameMeaning ? read.translation.map((t) => (t.word ? { ...t, status: 'right' as const } : t)) : read.translation;
  const words = translation.filter((t) => t.word);
  const rightAll = words.filter((t) => t.status === 'right').length;
  const close = words.filter((t) => t.status === 'close').length;
  const hinted = Math.min(hints.length, rightAll + close);
  const right = Math.max(0, rightAll - hinted);
  const closeLeft = close - Math.max(0, hinted - rightAll);
  return {
    guess: tokenize(guessText),
    translation,
    right,
    close: closeLeft,
    hinted,
    missed: words.length - rightAll - close,
    total: words.length,
    points: right + closeLeft / 2,
    orderDiffers: false,
    foreign: true,
  };
}

/** A link where pasted text came from, shown short: the site's name, e.g. reddit.com */
export function linkLabel(link: string): string {
  const host = link.trim().replace(/^[a-z]+:\/\//i, '').replace(/^www\./i, '').split(/[/?#]/)[0];
  return host || link.trim();
}

/** A link as typed, made openable (https:// added when it has no scheme) */
export function linkUrl(link: string): string {
  const trimmed = link.trim();
  return /^[a-z]+:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

/** Translate (LYR-190): the foreign words you didn't get (missed or close) that aren't saved yet, once each */
export function newWordsToSave(result: WriteResult, isSaved: (word: string) => boolean): string[] {
  if (!result.foreign) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const t of result.translation) {
    if (!t.word || (t.status !== 'missed' && t.status !== 'close') || /^\p{N}+$/u.test(t.text)) continue;
    const key = normalizeWord(t.text);
    if (seen.has(key) || isSaved(t.text)) continue;
    seen.add(key);
    out.push(t.text);
  }
  return out;
}

/**
 * The languages Write's picker lists first (LYR-157), by name: the two in use, the song's, English and every
 * language with a saved sentence, so switching to one's Saved list never takes a search
 */
export function writePickerLanguages(entries: { from: string; to: string }[], from: string, to: string, songLanguage?: string): string[] {
  const all = [from, to, songLanguage, 'English', ...entries.flatMap((e) => [e.to, e.from])];
  return [...new Set(all.filter((l): l is string => !!l).map((l) => getLanguageNameFromCode(l) ?? l))];
}

/** DeepL's translation and the text it's of. `savedPair` (e.g. "English/German"): kept with a saved sentence */
export interface DeepLTranslation<D extends string> {
  source: string;
  text: string;
  dir: D;
  savedPair?: string;
}

/** A saved sentence's own DeepL translation, shown again when it is opened or tried again */
export function savedTranslation<D extends 'write' | 'translate'>(
  entry: { source: string; translation: string; from: string; to: string },
  dir: D
): DeepLTranslation<D> {
  return dir === 'translate'
    ? { source: splitSentences(entry.source), text: entry.translation, dir, savedPair: `${entry.to}/${entry.from}` }
    : { source: entry.source, text: entry.translation, dir, savedPair: `${entry.from}/${entry.to}` };
}

/**
 * What Write mode's DeepL card shows. Loading waits until typing has paused (that's also when the text goes
 * to DeepL), or Check was pressed; until then the card stays as it is when empty (LYR-21).
 */
export function deeplCardState(source: string, translation: string | null, typingPaused: boolean, checking: boolean): 'ready' | 'loading' | 'idle' {
  if (translation) return 'ready';
  return source.trim() && (typingPaused || checking) ? 'loading' : 'idle';
}

/**
 * The translation on hand for what's in the box, and the text to send DeepL: nothing for a saved sentence,
 * as its translation is kept with it and asking again only opens DeepL (LYR-345)
 */
export function knownTranslation<D extends string>(
  deepl: DeepLTranslation<D> | null,
  sourceText: string,
  dir: D,
  from: string,
  to: string
): { translation: string | null; send: string } {
  const same = (a: string, b: string) => a.trim().replace(/\s+/g, ' ') === b.trim().replace(/\s+/g, ' ');
  const matches =
    !!deepl &&
    deepl.dir === dir &&
    !!sourceText.trim() &&
    same(deepl.source, sourceText) &&
    (!deepl.savedPair || deepl.savedPair === `${from}/${to}`);
  return { translation: matches ? deepl.text : null, send: matches && deepl.savedPair ? '' : sourceText };
}
