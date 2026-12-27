import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';
import { arranged, chipId, NO_SLOTS, suggestionKey, swapped, swapPartner } from '../src/utils/suggestionSlots';

const meaning = (text: string, partOfSpeech = 'adjective') => ({ text, partOfSpeech });
const all = ['eternal', 'endless', 'everlasting'].map((t) => meaning(t));
const shown = (slots: typeof NO_SLOTS, definition: string) =>
  arranged(all, slots).filter((s) => s.text !== definition).map((s) => s.text);

describe('LYR-563 picking a Wiktionary meaning', () => {
  it('puts the old meaning in the picked chip, keeping the others in place', () => {
    expect(shown(NO_SLOTS, 'eternal')).toEqual(['endless', 'everlasting']);
    expect(swapPartner(all, 'eternal', all[2])).toBe(all[0]);
    const slots = swapped(NO_SLOTS, suggestionKey(all[2]), suggestionKey(all[0]));
    expect(shown(slots, 'everlasting')).toEqual(['endless', 'eternal']);
    expect(chipId(slots, suggestionKey(all[0]))).toBe(suggestionKey(all[2]));
    // Offered again, the picked one has a chip of its own
    expect(chipId(slots, suggestionKey(all[2]))).not.toBe(suggestionKey(all[2]));
  });

  it('does not swap a meaning typed by hand or of another word type', () => {
    expect(swapPartner(all, 'forever', all[1])).toBeUndefined();
    expect(swapPartner(all, '', all[1])).toBeUndefined();
    expect(swapPartner([...all, meaning('age', 'noun')], 'age', all[1])).toBeUndefined();
  });

  it('animates the pick in the card', () => {
    const card = readFileSync('src/components/WordSenseCard.tsx', 'utf8');
    expect(card).toContain('onPress={() => pickSuggestion(suggestion)}');
    expect(card).toContain('<PickGhosts flight={flight} />');
    expect(card).toContain('layout={LinearTransition');
  });
});
