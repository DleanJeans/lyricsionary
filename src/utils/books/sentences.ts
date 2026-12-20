import { isLanguage } from '../../languages';

/**
 * Splits a book's paragraph into sentences, once at import (Books mode, LYR-187). Rule-based, since the phone's
 * JS engine may not have Intl.Segmenter: a sentence ends at . ! ? … (or 。！？) followed by a space and a capital,
 * a digit, a quote or a dash; closing quotes and brackets stay with their sentence; common abbreviations and
 * initials don't end one.
 */

// Abbreviations that end with a dot but not a sentence, lower case without the dot, by language
const COMMON_ABBREVIATIONS = ['mr', 'mrs', 'ms', 'dr', 'prof', 'st', 'vs', 'etc', 'e.g', 'i.e', 'cf', 'no', 'vol', 'p', 'pp', 'ch', 'fig'];
const ABBREVIATIONS: Record<string, string[]> = {
  German: ['z.b', 'd.h', 'u.a', 'usw', 'bzw', 'ca', 'vgl', 'nr', 'hr', 'fr', 'dr', 'prof', 'str', 's', 'z', 'u', 'd', 'evtl', 'ggf', 'inkl', 'sog'],
  French: ['m', 'mm', 'mme', 'mlle', 'dr', 'p.ex', 'cf', 'etc', 'av', 'st', 'ste'],
  Spanish: ['sr', 'sra', 'srta', 'dr', 'dra', 'ud', 'uds', 'p.ej', 'etc', 'pág'],
  Portuguese: ['sr', 'sra', 'dr', 'dra', 'p.ex', 'etc', 'pág', 'v'],
  Italian: ['sig', 'sigg', 'dott', 'prof', 'ecc', 'p.es', 'pag'],
  Russian: ['т.е', 'т.к', 'и т.д', 'г', 'гг', 'см', 'стр', 'им'],
};

function abbreviationsFor(language: string | undefined): Set<string> {
  const set = new Set(COMMON_ABBREVIATIONS);
  if (language) {
    for (const [name, list] of Object.entries(ABBREVIATIONS)) {
      if (isLanguage(language, name)) for (const a of list) set.add(a);
    }
  }
  return set;
}

const END_MARKS = '.!?…';
const CJK_END_MARKS = '。！？';
const CLOSERS = '"\'”’»«)]}›‹」』';
const OPENERS = /["'“‘«»(\[¿¡„‚‹›「『\-–—\p{Lu}\p{Lt}\p{N}]/u;

/** The word just before position `end` (the end mark's index), lower case, e.g. "z.b" in "z.B." */
function wordBefore(text: string, end: number): string {
  let start = end;
  while (start > 0 && !/\s/.test(text[start - 1])) start--;
  return text.slice(start, end).replace(/^[("'“‘«„]+/, '').toLowerCase();
}

export function splitSentences(paragraph: string, language?: string): string[] {
  const text = paragraph.replace(/\s+/g, ' ').trim();
  if (!text) return [];
  const abbreviations = abbreviationsFor(language);
  const sentences: string[] = [];
  let start = 0;
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (CJK_END_MARKS.includes(ch)) {
      let end = i + 1;
      while (end < text.length && (CJK_END_MARKS.includes(text[end]) || CLOSERS.includes(text[end]))) end++;
      sentences.push(text.slice(start, end).trim());
      start = end;
      i = end;
      continue;
    }
    if (!END_MARKS.includes(ch)) {
      i++;
      continue;
    }
    // A run of marks and closers, e.g. ?!« or ...")
    let end = i + 1;
    while (end < text.length && (END_MARKS.includes(text[end]) || CLOSERS.includes(text[end]))) end++;
    if (end >= text.length) break;
    // Must be followed by a space, then something that can start a sentence
    if (text[end] !== ' ' || !OPENERS.test(text[end + 1] ?? '')) {
      i = end;
      continue;
    }
    if (ch === '.') {
      const before = wordBefore(text, i);
      // Abbreviations (Dr.), initials (J. R.) and numbers in lists (1.) don't end a sentence
      if (abbreviations.has(before) || /^\p{L}$/u.test(before) || /^\d+$/.test(before)) {
        i = end;
        continue;
      }
    }
    sentences.push(text.slice(start, end).trim());
    start = end + 1;
    i = end + 1;
  }
  const rest = text.slice(start).trim();
  if (rest) sentences.push(rest);
  return sentences;
}
