import { getLanguageNameFromCode } from '../constants/languages';

/** Vietnamese tone keys: the key's label and the combining mark it adds to the letter before the cursor */
export const TONE_MARKS: Record<string, string> = {
  '◌̀': '̀', // huyền
  '◌́': '́', // sắc
  '◌̉': '̉', // hỏi
  '◌̃': '̃', // ngã
  '◌̣': '̣', // nặng
};

// Letters hard to type on a computer keyboard, by language name, the most used first. Languages not
// here (English, or ones typed with the system's input method like Japanese) get no key row.
const ACCENT_KEYS: Record<string, string[]> = {
  French: ['é', 'è', 'ê', 'ë', 'à', 'â', 'ç', 'î', 'ï', 'ô', 'û', 'ù', 'ü', 'œ'],
  German: ['ä', 'ö', 'ü', 'ß'],
  Spanish: ['á', 'é', 'í', 'ó', 'ú', 'ñ', 'ü', '¿', '¡'],
  Portuguese: ['ã', 'õ', 'á', 'â', 'à', 'ç', 'é', 'ê', 'í', 'ó', 'ô', 'ú'],
  Italian: ['à', 'è', 'é', 'ì', 'ò', 'ù'],
  Vietnamese: ['ă', 'â', 'đ', 'ê', 'ô', 'ơ', 'ư', ...Object.keys(TONE_MARKS)],
  Turkish: ['ç', 'ğ', 'ı', 'İ', 'ö', 'ş', 'ü'],
  Polish: ['ą', 'ć', 'ę', 'ł', 'ń', 'ó', 'ś', 'ź', 'ż'],
  Catalan: ['à', 'è', 'é', 'í', 'ï', 'ò', 'ó', 'ú', 'ü', 'ç', '·'],
  Romanian: ['ă', 'â', 'î', 'ș', 'ț'],
  Czech: ['á', 'č', 'ď', 'é', 'ě', 'í', 'ň', 'ó', 'ř', 'š', 'ť', 'ú', 'ů', 'ý', 'ž'],
  Swedish: ['å', 'ä', 'ö'],
  Norwegian: ['å', 'æ', 'ø'],
  Danish: ['å', 'æ', 'ø'],
  Finnish: ['ä', 'ö', 'å'],
  Icelandic: ['á', 'ð', 'é', 'í', 'ó', 'ú', 'ý', 'þ', 'æ', 'ö'],
  Hungarian: ['á', 'é', 'í', 'ó', 'ö', 'ő', 'ú', 'ü', 'ű'],
  Dutch: ['é', 'ë', 'ï', 'ö', 'ü'],
};

/** The special letter keys for a language, given as a name or a code; empty when it needs none */
export function accentKeysFor(language: string): string[] {
  const name = getLanguageNameFromCode(language) ?? language;
  return ACCENT_KEYS[name] ?? [];
}

/** A key's capital, as ⇧ types it; tone marks and signs stay as they are */
export function capitalKey(key: string): string {
  if (TONE_MARKS[key]) return key;
  if (key === 'ß') return 'ẞ';
  if (key === 'ı') return 'I';
  return key.toUpperCase();
}

/**
 * Types a key over the selection from start to end: a letter goes in at the cursor, a tone mark joins the
 * letter before it (ơ then ◌́ gives ớ). Returns the new text and where the cursor goes.
 */
export function typeAccentKey(text: string, start: number, end: number, key: string, capital = false): { text: string; cursor: number } {
  const from = Math.max(0, Math.min(start, end, text.length));
  const to = Math.min(text.length, Math.max(start, end));
  const added = TONE_MARKS[key] ?? (capital ? capitalKey(key) : key);
  const before = (text.slice(0, from) + added).normalize('NFC');
  return { text: before + text.slice(to), cursor: before.length };
}

/** The key that Alt + a number key types: 1 to 9, then 0, are the row's first ten keys. `code` is the event's physical key, e.g. Digit1, as Alt changes what `key` says. */
export function accentKeyForDigit(code: string, keys: string[]): string | null {
  const match = /^(?:Digit|Numpad)(\d)$/.exec(code);
  if (!match) return null;
  const index = (Number(match[1]) + 9) % 10; // 1 -> 0 ... 9 -> 8, 0 -> 9
  return keys[index] ?? null;
}

/** The number shown on the key at this place in the row, for its Alt shortcut: 1 to 9, then 0; none after the tenth */
export function shortcutLabel(index: number): string | null {
  return index >= 0 && index < 10 ? String((index + 1) % 10) : null;
}
