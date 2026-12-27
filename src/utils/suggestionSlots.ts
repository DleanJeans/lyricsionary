import type { WiktionaryDefinition } from './wiktionary';
import { normalizePartOfSpeech } from './partOfSpeech';

/**
 * LYR-563: where each Wiktionary meaning sits among the chips. Picking one while another is the meaning swaps them: the
 * old meaning takes the picked one's place, in the same chip, so the chip resizes instead of one going and one coming.
 */
export interface SuggestionSlots {
  /** Pairs of meanings that traded places, oldest first */
  swaps: [string, string][];
  /** The chip a meaning is drawn in, when it isn't its own */
  chips: Record<string, string>;
}

export const NO_SLOTS: SuggestionSlots = { swaps: [], chips: {} };

export const suggestionKey = (s: WiktionaryDefinition) => `${s.partOfSpeech}-${s.description ?? s.text}`;

export const chipId = (slots: SuggestionSlots, key: string) => slots.chips[key] ?? key;

/** The meanings in the order their chips show */
export function arranged(definitions: WiktionaryDefinition[], { swaps }: SuggestionSlots): WiktionaryDefinition[] {
  const result = [...definitions];
  for (const [a, b] of swaps) {
    const i = result.findIndex((s) => suggestionKey(s) === a);
    const j = result.findIndex((s) => suggestionKey(s) === b);
    if (i >= 0 && j >= 0) [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/** The meaning in the box, when it is one of Wiktionary's of the picked one's word type, so the two can trade places */
export function swapPartner(definitions: WiktionaryDefinition[], definition: string, picked: WiktionaryDefinition) {
  const type = normalizePartOfSpeech(picked.partOfSpeech);
  return definitions.find((s) => (s.description ?? s.text) === definition && normalizePartOfSpeech(s.partOfSpeech) === type);
}

export function swapped(slots: SuggestionSlots, picked: string, old: string): SuggestionSlots {
  return {
    swaps: [...slots.swaps, [picked, old]],
    // The picked meaning gets a new chip for when it's offered again
    chips: { ...slots.chips, [old]: chipId(slots, picked), [picked]: `${picked}#${slots.swaps.length}` },
  };
}
