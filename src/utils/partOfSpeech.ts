import type { WiktionaryDefinition } from './wiktionary';

export const PARTS_OF_SPEECH = [
  'noun',
  'verb',
  'adjective',
  'adverb',
  'pronoun',
  'preposition',
  'conjunction',
  'determiner',
  'interjection',
  'numeral',
  'particle',
  'phrase',
  'other',
] as const;

export type PartOfSpeech = (typeof PARTS_OF_SPEECH)[number];

// Wiktionary headings that belong to a broader type, e.g. "Proper noun" is a noun
const HEADING_TYPES: Record<string, PartOfSpeech> = {
  'proper noun': 'noun',
  article: 'determiner',
  participle: 'adjective',
  'past participle': 'adjective',
  'present participle': 'adjective',
  contraction: 'phrase',
  'prepositional phrase': 'phrase',
  idiom: 'phrase',
  proverb: 'phrase',
  number: 'numeral',
  postposition: 'preposition',
  circumposition: 'preposition',
  'relative pronoun': 'pronoun',
  'personal pronoun': 'pronoun',
};

/** The type of a Wiktionary part-of-speech heading, e.g. "Proper noun" -> noun, "Letter" -> other */
export function normalizePartOfSpeech(heading?: string): PartOfSpeech | undefined {
  const lower = heading?.trim().toLowerCase();
  if (!lower) return undefined;
  if ((PARTS_OF_SPEECH as readonly string[]).includes(lower)) return lower as PartOfSpeech;
  return HEADING_TYPES[lower] ?? 'other';
}

/** Items by word type, types in the order they first come up; those with no type come last, under undefined */
export function groupByType<T extends { partOfSpeech?: string }>(items: T[]): { type?: PartOfSpeech; items: T[] }[] {
  const groups = new Map<PartOfSpeech | undefined, T[]>();
  for (const item of items) {
    const type = normalizePartOfSpeech(item.partOfSpeech);
    const group = groups.get(type);
    if (group) group.push(item);
    else groups.set(type, [item]);
  }
  return [...groups]
    .map(([type, grouped]) => ({ type, items: grouped }))
    .sort((a, b) => Number(!a.type) - Number(!b.type));
}

// The meanings of a definition, without a verb's "to", e.g. "to liberate; to free" -> liberate, free
export const meanings = (text: string): string[] =>
  text
    .toLowerCase()
    .split(/[;,]/)
    .map((part) => part.trim().replace(/^to\s+/, '').replace(/[.!?]+$/, ''))
    .filter(Boolean);

/**
 * The type of a saved definition, from the Wiktionary definition it was picked from or shares a
 * meaning with, or the only type the word has. Undefined when it can't tell, e.g. Leben "life" when
 * the definition typed was "living".
 */
export function findPartOfSpeech(
  definition: string | undefined,
  suggestions: WiktionaryDefinition[]
): PartOfSpeech | undefined {
  const types = suggestions.map((s) => normalizePartOfSpeech(s.partOfSpeech));
  if (definition?.trim()) {
    const wanted = meanings(definition);
    const whole = wanted.join(';');
    const exact = suggestions.findIndex((s) => meanings(s.text).join(';') === whole);
    if (exact >= 0 && types[exact]) return types[exact];
    const shared = suggestions.findIndex((s) => meanings(s.text).some((m) => wanted.includes(m)));
    if (shared >= 0 && types[shared]) return types[shared];
  }
  const distinct = new Set(types.filter(Boolean));
  return distinct.size === 1 ? [...distinct][0] : undefined;
}

/**
 * The contexts with a word type found for each definition that has none, or null when none was
 * found, for words saved before types were
 */
export function fillPartsOfSpeech<T extends { definition?: string; partOfSpeech?: PartOfSpeech }>(
  contexts: T[],
  suggestions: WiktionaryDefinition[]
): T[] | null {
  let changed = false;
  const filled = contexts.map((context) => {
    if (context.partOfSpeech || !context.definition?.trim()) return context;
    const partOfSpeech = findPartOfSpeech(context.definition, suggestions);
    if (!partOfSpeech) return context;
    changed = true;
    return { ...context, partOfSpeech };
  });
  return changed ? filled : null;
}

// A verb's "to" at the start of each meaning, e.g. "to take from; to hold"
const INFINITIVE_TO = /(^|[;,]\s*)to\s+(?=\S)/gi;

/**
 * A definition as shown, without a verb's "to", e.g. "to take from; to hold" -> "take from; hold".
 * Saved definitions keep their "to", which tells verbs apart when highlighting the translation.
 * Only with the type verb: with none yet, "to" can be the meaning's own word, e.g. iusques "to the" (LYR-414).
 */
export function shownDefinition(text: string, partOfSpeech?: string): string {
  if (normalizePartOfSpeech(partOfSpeech) !== 'verb') return text;
  return text.replace(INFINITIVE_TO, '$1');
}

/**
 * The definition to save from one typed over its shown form: the "to" it had is put back, so
 * editing "take" of "to take" into "take off" saves "to take off"
 */
export function typedDefinition(typed: string, saved: string, partOfSpeech?: string): string {
  const hidden = shownDefinition(saved, partOfSpeech) !== saved && /^to\s/i.test(saved.trimStart());
  return hidden && typed.trim() ? `to ${typed.trimStart()}` : typed;
}

/**
 * The definition and type to save from typing over a shown definition. A "to" put back stays hidden only for a
 * verb, so the type stays too, or "to" would appear in the field in the middle of typing. Text that is a meaning
 * of another type, e.g. "house" typed over "take", is saved as typed.
 */
export function typedOver(
  typed: string,
  saved: string,
  partOfSpeech: string | undefined,
  suggestions: WiktionaryDefinition[] = []
): { definition: string; partOfSpeech?: PartOfSpeech } {
  const definition = typedDefinition(typed, saved, partOfSpeech);
  if (definition === typed) return { definition };
  const found = findPartOfSpeech(typed, suggestions);
  return found && found !== 'verb' ? { definition: typed } : { definition, partOfSpeech: 'verb' };
}

/** The type a word's contexts save a definition with, for one shown apart from its own context */
export function savedTypeOf(
  definition: string,
  contexts: { definition?: string; partOfSpeech?: PartOfSpeech }[] | undefined
): PartOfSpeech | undefined {
  const text = definition.trim();
  return contexts?.find((c) => c.partOfSpeech && c.definition?.trim() === text)?.partOfSpeech;
}
