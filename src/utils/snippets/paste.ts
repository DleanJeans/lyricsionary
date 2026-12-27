import type { SnippetSourceKind } from '../../types';

/** A pasted text without the line that says who wrote it, which becomes its source (LYR-488) */
export interface Pasted {
  text: string;
  name?: string;
  kind?: SnippetSourceKind;
}

/** "3 years ago", with or without "(edited)" */
const AGO = /\b(?:\d+|an?)\s+(?:second|minute|hour|day|week|month|year)s?\s+ago(?:\s*\([^)]*\))?/i;
const AGO_LINE = new RegExp(`^${AGO.source}$`, 'i');

function sourceName(line: string): string | undefined {
  const name = line.match(/^(@[^\s•·]{2,40}|u\/[A-Za-z0-9_-]{2,30})/)?.[1];
  if (!name) return undefined;
  const rest = line.slice(name.length).trim();
  // Nothing after it, a short "• 3 years ago" in any language, or the English time
  if (!rest || /^[•·].{0,40}$/.test(rest) || AGO_LINE.test(rest)) return name;
  return undefined;
}

export function parsePasted(raw: string): Pasted {
  const text = raw.replace(/\r\n?/g, '\n').trim();
  const lines = text.split('\n');
  const name = sourceName(lines[0].trim());
  if (!name) return { text };
  let start = 1;
  if (AGO_LINE.test(lines[start]?.trim() ?? '') || /^[•·].{0,40}$/.test(lines[start]?.trim() ?? '')) start++;
  const rest = lines.slice(start).join('\n').trim();
  // A name alone is the text itself
  if (!rest) return { text };
  return { text: rest, name, kind: name.startsWith('@') ? 'youtube' : 'reddit' };
}

/** Its parts between blank lines */
export const paragraphsOf = (text: string): string[] => text.split(/\n[ \t]*\n/).map((p) => p.trim()).filter(Boolean);
