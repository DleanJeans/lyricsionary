import type { HighlightPart } from '../types';

// What a card keeps about where its meaning is in the translation
export interface PickedPlace {
  definition?: string;
  definitionAt?: number;
  highlight?: HighlightPart[];
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export const wordsOfPick = (parts: HighlightPart[]) => parts.map((part) => part.text).join(' ');

// Words apart are written with … between them
export const labelOfPick = (parts: HighlightPart[]) => parts.map((part) => part.text).join(' … ');

// The words picked for a meaning, whether or not they are the meaning itself
export function pickedParts({ definition, definitionAt, highlight }: PickedPlace): HighlightPart[] | undefined {
  if (highlight?.length) return highlight;
  return definition && definitionAt !== undefined ? [{ at: definitionAt, text: definition }] : undefined;
}

/**
 * Where the pick stays when the meaning changes to `value`. `at` and `highlight` come from a pick in the
 * translation (`highlight` null drops it); without them the meaning was typed or chosen elsewhere, and the
 * words picked before stay highlighted.
 */
export function placeAfterChange(old: PickedPlace, value: string, at?: number, highlight?: HighlightPart[] | null): Pick<PickedPlace, 'definitionAt' | 'highlight'> {
  if (highlight !== undefined) return { definitionAt: at, highlight: highlight ?? undefined };
  if (at !== undefined) return { definitionAt: at, highlight: undefined };
  if (same(value, old.definition ?? '')) return { definitionAt: old.definitionAt, highlight: old.highlight };
  return { definitionAt: undefined, highlight: pickedParts(old) };
}

/** As saved: a highlight that is just the meaning is only the meaning's place, and no meaning keeps neither */
export function placeToSave({ definition, definitionAt, highlight }: PickedPlace): Pick<PickedPlace, 'definitionAt' | 'highlight'> {
  if (!definition) return { definitionAt: undefined, highlight: undefined };
  if (highlight?.length === 1 && same(highlight[0].text, definition)) return { definitionAt: highlight[0].at, highlight: undefined };
  return highlight?.length ? { definitionAt: undefined, highlight } : { definitionAt, highlight: undefined };
}
