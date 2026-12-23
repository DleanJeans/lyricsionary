import type { ParagraphPair } from './align';

/**
 * What a reader row draws of the page's moving parts (LYR-305): the reader keeps a row drawn as it was while
 * this and the page's look stay the same, so a tap, a drag or a search match draws again only the rows it touches
 */

type Selected = { word: string; line: number; occurrence: number } | null;

const lowered = new WeakMap<string[], string>();
const fold = (text: string) => text.toLowerCase().replace(/[’ʼ‘`]/g, "'");
/** A paragraph's text in lower case, worked out once per paragraph */
function paragraphText(sentences: string[]): string {
  let text = lowered.get(sentences);
  if (text === undefined) {
    text = fold(sentences.join(' '));
    lowered.set(sentences, text);
  }
  return text;
}

/** Whether a word may show in a row: the selected word is marked in every line that has it */
export function rowMayHave(row: ParagraphPair, paragraphs: string[][], word: string): boolean {
  const w = fold(word);
  return row.a.some((p) => paragraphText(paragraphs[p] ?? []).includes(w));
}

export function readRowSig(
  row: ParagraphPair,
  paragraphs: string[][],
  {
    selected,
    dragRange,
    foundParagraph,
    loadingWords,
  }: {
    selected: Selected;
    dragRange: { paragraph: number; sentence: number; from: number; to: number } | null;
    foundParagraph: number | null;
    loadingWords: ReadonlySet<string>;
  },
): string {
  const parts: string[] = [];
  if (selected) {
    if (row.a.includes(Math.floor(selected.line / 1000))) parts.push(`s${selected.line}:${selected.occurrence}`);
    if (rowMayHave(row, paragraphs, selected.word)) parts.push(`w${selected.word}`);
  }
  if (dragRange && row.a.includes(dragRange.paragraph)) parts.push(`d${dragRange.sentence}:${dragRange.from}:${dragRange.to}`);
  if (foundParagraph !== null && row.a.includes(foundParagraph)) parts.push('f');
  // A word being looked up shows a spinner on its line; the key starts with the line (useTapAutoSave tapKey)
  for (const key of loadingWords) {
    const line = Number(key.slice(0, key.indexOf(':')));
    if (row.a.includes(Math.floor(line / 1000))) parts.push(`l${key}`);
  }
  return parts.join('|');
}

/** A set's contents as a key, so the same contents count as no change */
export const setKey = (set: ReadonlySet<string>): string => [...set].sort().join(',');

/** A map's contents as a key (keys and values), so the same contents count as no change */
export const mapKey = (map: ReadonlyMap<string, unknown> | null | undefined): string =>
  map ? JSON.stringify([...map].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) : '';
