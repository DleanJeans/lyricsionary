import { describe, expect, it } from 'vitest';
import type { WordEntry } from '../src/types';
import { fittingMeaning } from '../src/utils/fittingMeaning';
import { findDefinitionHighlight, withWordForms } from '../src/utils/definitionHighlight';
import { contextForTranslation, meaningsToMark } from '../src/utils/meaningInTranslation';
import { meaningAbove } from '../src/utils/meaningDisplay';

// LYR-676: denen saved as "which" showed "the" above it and marked "the (losers)"
const LINE = 'Aus denen resultierend wir beide die Verlierer sind';
const EN = 'Resulting in both of us being the losers';
const ctx = { context: LINE, definition: 'which' };
const denen: WordEntry = {
  id: 'denen', word: 'denen', language: 'German', pronunciation: '', lastLookedUp: 0,
  contexts: [ctx, { context: 'x', definition: 'the' }],
  definitions: [{ text: 'the' }, { text: 'those' }] as WordEntry['definitions'],
};
const wiktionary = [{ text: 'the', partOfSpeech: 'Article' }] as Parameters<typeof fittingMeaning>[3];

describe('a small word does not replace the saved meaning (LYR-676)', () => {
  it('shows the saved meaning above the word', () => {
    const fit = fittingMeaning(denen, ctx, EN, wiktionary);
    expect(fit).toBeNull();
    expect(meaningAbove(denen, ctx, fit)).toBe('which');
  });

  it('asks the saved meaning', () => {
    expect(contextForTranslation(denen.contexts, denen.contexts[0], EN)?.definition).toBe('which');
  });

  it('marks nothing in the translation for the "the" it does not mean', () => {
    const marked = meaningsToMark([ctx.definition], ['the', 'those']);
    expect(marked).toEqual(['which', 'those']);
    expect(findDefinitionHighlight(EN, withWordForms(marked))).toBeNull();
  });

  it('still marks a small-word definition for a word with no meaning on the line', () => {
    expect(meaningsToMark([null, undefined], ['the'])).toEqual(['the']);
  });
});
