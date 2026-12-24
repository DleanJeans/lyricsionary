import { getLanguageNameFromCode, languageKey } from '../constants/languages';
import { toMasteryLevel, type MasteryLevel, type WordContext, type WordEntry } from '../types';
import { meaningKey } from './wordMeanings';

/**
 * Export to Anki (LYR-139): saved words as a text file Anki imports with File > Import. It uses Anki's own
 * "Basic" note type, so nothing needs setting up there, and its header lines put each language in its own
 * deck (Lyricsionary::French). Each note has a fixed id (guid), so exporting again updates the notes already
 * in Anki and keeps their reviews.
 */
export interface AnkiExportOptions {
  /** Language keys (languageKey) to export */
  languages: string[];
  levels: MasteryLevel[];
  /** Also a meaning -> word card for each word */
  reverse: boolean;
  /** The lyric line the word was saved from (with its translation) on the back */
  lyricLine: boolean;
}

export interface AnkiLanguage {
  key: string;
  name: string;
  count: number;
}

export const ANKI_DEFAULT_LEVELS: MasteryLevel[] = ['Seen', 'Recognized', 'Recalled'];

export const ankiLevel = (word: WordEntry): MasteryLevel => toMasteryLevel(word.masteryLevel);

const languageName = (language: string) => getLanguageNameFromCode(language) ?? language;

/** The saved words' languages, most words first, for the language chips */
export function ankiLanguages(words: WordEntry[]): AnkiLanguage[] {
  const byKey = new Map<string, AnkiLanguage>();
  for (const word of words) {
    if (!word.language) continue;
    const key = languageKey(word.language);
    const found = byKey.get(key);
    if (found) found.count++;
    else byKey.set(key, { key, name: languageName(word.language), count: 1 });
  }
  return [...byKey.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

/** The words an export with these options holds */
export function ankiWords(words: WordEntry[], options: Pick<AnkiExportOptions, 'languages' | 'levels'>): WordEntry[] {
  const languages = new Set(options.languages);
  const levels = new Set(options.levels);
  return words.filter((w) => w.word?.trim() && w.language && languages.has(languageKey(w.language)) && levels.has(ankiLevel(w)));
}

export const ankiDeckName = (language: string) => `Lyricsionary::${languageName(language)}`;

export const ankiFileName = (now = new Date()) => {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `lyricsionary-anki-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.txt`;
};

const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** One column of the file: quoted, so tabs, quotes and line breaks inside can't split it */
const field = (text: string) => `"${text.replace(/[\t\r\n]+/g, ' ').replace(/"/g, '""')}"`;

/** A tag: no spaces, which separate Anki's tags */
const tag = (text: string) => text.trim().replace(/\s+/g, '_').replace(/["]/g, '');

const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The lyric line with the word (or one of its merged forms) in bold, HTML-escaped */
export function boldWord(line: string, spellings: string[]): string {
  const names = spellings.filter((s) => s?.trim()).sort((a, b) => b.length - a.length);
  if (names.length === 0) return escapeHtml(line);
  const re = new RegExp(`(?<![\\p{L}\\p{M}])(${names.map(escapeRegex).join('|')})(?![\\p{L}\\p{M}])`, 'giu');
  let out = '';
  let last = 0;
  for (const m of line.matchAll(re)) {
    out += escapeHtml(line.slice(last, m.index)) + `<b>${escapeHtml(m[0])}</b>`;
    last = m.index! + m[0].length;
  }
  return out + escapeHtml(line.slice(last));
}

/** Up to three of the word's saved meanings, most used first, as saved (verbs keep their "to" on a flashcard) */
export function ankiMeaning(word: WordEntry): string {
  const byKey = new Map<string, { text: string; count: number }>();
  for (const { definition } of word.contexts ?? []) {
    const key = meaningKey(definition);
    if (!key) continue;
    const found = byKey.get(key);
    if (found) found.count++;
    else byKey.set(key, { text: definition!.trim(), count: 1 });
  }
  const saved = [...byKey.values()].sort((a, b) => b.count - a.count).map((m) => m.text);
  const texts = saved.length > 0 ? saved : (word.definitions ?? []).map((d) => d.text).filter(Boolean);
  return texts.slice(0, 3).join('; ');
}

/** The context to show: one from a song with a lyric line, else any with a line */
const lyricContext = (word: WordEntry): WordContext | undefined =>
  word.contexts?.find((c) => c.context?.trim() && c.songName) ?? word.contexts?.find((c) => c.context?.trim());

const muted = (html: string, size = '0.85em') => `<div style="color:#999;font-size:${size}">${html}</div>`;

function backDetails(word: WordEntry, lyricLine: boolean): string {
  const parts: string[] = [];
  const ctx = lyricLine ? lyricContext(word) : undefined;
  if (ctx) {
    parts.push(`<div style="margin-top:12px"><i>${boldWord(ctx.context.trim(), [word.word, ...(word.forms ?? [])])}</i></div>`);
    if (ctx.translation?.trim()) parts.push(muted(escapeHtml(ctx.translation.trim())));
    if (ctx.songName) parts.push(muted(`🎵 ${escapeHtml(ctx.songName)}`, '0.75em'));
  }
  if (word.note?.trim()) parts.push(muted(`📝 ${escapeHtml(word.note.trim())}`));
  return parts.join('');
}

const ipaLine = (word: WordEntry) => (word.pronunciation?.trim() ? muted(escapeHtml(word.pronunciation.trim()), '1em') : '');

const meaningLine = (word: WordEntry) => {
  const meaning = ankiMeaning(word);
  const text = [word.emoji, meaning && escapeHtml(meaning)].filter(Boolean).join(' ');
  return text ? `<div style="font-size:1.3em;margin:6px 0">${text}</div>` : '';
};

const HEADER = ['#separator:tab', '#html:true', '#notetype:Basic', '#guid column:1', '#deck column:2', '#tags column:5'];

/** The file Anki imports, and how many words and cards it holds */
/**
 * How many words and cards an export makes, without building its text: Settings shows it on the button,
 * and building the whole file each time a word changed (an answer, a save) slowed the app down
 */
export function ankiExportCounts(words: WordEntry[], options: AnkiExportOptions): { words: number; cards: number } {
  const picked = ankiWords(words, options);
  const reversed = options.reverse ? picked.filter((word) => !!meaningLine(word)).length : 0;
  return { words: picked.length, cards: picked.length + reversed };
}

export function buildAnkiExport(words: WordEntry[], options: AnkiExportOptions): { text: string; words: number; cards: number } {
  const picked = ankiWords(words, options);
  const rows: string[] = [];
  for (const word of picked) {
    const deck = ankiDeckName(word.language);
    const songs = [...new Set((word.contexts ?? []).map((c) => c.songName).filter((s): s is string => !!s?.trim()))];
    const tags = [`lyricsionary::${ankiLevel(word)}`, ...songs.map((s) => `song::${tag(s)}`)].join(' ');
    const details = backDetails(word, options.lyricLine);
    const front = escapeHtml(word.word.trim());
    rows.push([`lyr-${word.id}`, deck, front, ipaLine(word) + meaningLine(word) + details, tags].map(field).join('\t'));
    const meaning = meaningLine(word);
    if (options.reverse && meaning) {
      const reverseFront = meaning + muted(escapeHtml(languageName(word.language)), '0.8em');
      const reverseBack = `<div style="font-size:1.6em">${front}</div>` + ipaLine(word) + details;
      rows.push([`lyr-${word.id}-r`, deck, reverseFront, reverseBack, tags].map(field).join('\t'));
    }
  }
  return { text: [...HEADER, ...rows].join('\n') + '\n', words: picked.length, cards: rows.length };
}
