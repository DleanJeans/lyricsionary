import { describe, expect, it, vi } from 'vitest';
import { isGivenNameDefinition } from '../src/utils/givenName';
import { meaningAbove } from '../src/utils/meaningDisplay';
import { getWiktionaryDefinitions } from '../src/utils/wiktionary';
import type { WordEntry } from '../src/types';

const described = 'a female given name from Elisabeth';

describe('given name meanings', () => {
  it('spots given name definitions only', () => {
    for (const text of [described, 'A male given name.', 'a diminutive of the female given name Elizabeth', 'a male or female given name', 'a unisex given name']) {
      expect(isGivenNameDefinition(text), text).toBe(true);
    }
    for (const text of ['A given name', 'to give a given name to', 'the first name']) {
      expect(isGivenNameDefinition(text), text).toBe(false);
    }
  });

  it('gives the name as the meaning from Wiktionary, keeping the description', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true,
      status: 200,
      headers: { get: () => null },
      json: async () => ({ en: [{ partOfSpeech: 'Proper noun', language: 'English', definitions: [{ definition: described }] }] }),
    })));
    expect(await getWiktionaryDefinitions('lisa', 'English')).toEqual([{ partOfSpeech: 'Proper noun', text: 'Lisa', description: described }]);
    vi.unstubAllGlobals();
  });

  it('shows the name above a word saved with the description', () => {
    const entry = { word: 'Lisa', contexts: [{ context: '', definition: described }] } as unknown as WordEntry;
    expect(meaningAbove(entry, entry.contexts[0])).toBe('Lisa');
  });
});
