import { vi } from 'vitest';

vi.mock('@react-native-async-storage/async-storage', () => import('@react-native-async-storage/async-storage/jest/async-storage-mock'));

import { readdirSync, readFileSync } from 'node:fs';
import { startKnownWordLookups } from '../src/services/knownWordLookups';
import { useStore } from '../src/store/useStore';
import type { WordEntry } from '../src/types';
import { knownLookupTexts, unpackLookup } from '../src/utils/knownLookups';
import { preloadedIpaKey, setPreloadedWord } from '../src/utils/preloadedIpa';
import { getWiktionaryDefinitions } from '../src/utils/wiktionary';

const kept = () => knownLookupTexts().map((t) => unpackLookup(t.data)!);

it('keeps lookups of saved and listed words only, and fills missing word types from them', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => ({
    ok: true, status: 200, json: async () => ({ fr: [{ partOfSpeech: 'Noun', language: 'French', definitions: [{ definition: 'night' }] }] }),
  })));
  const saved = { id: 'n', word: 'nuit', language: 'French', pronunciation: '', lastLookedUp: 0, contexts: [{ context: 'la nuit', definition: 'night' }] } as WordEntry;
  useStore.setState({ words: [saved], knownLists: { french: ['feu'] } });
  startKnownWordLookups();
  expect(fetch).not.toHaveBeenCalled();
  await getWiktionaryDefinitions('nuit', 'French');
  await getWiktionaryDefinitions('inconnu', 'French');
  setPreloadedWord(preloadedIpaKey('French', 'feu'), { ipa: '/fø/', language: 'French', definitions: [{ partOfSpeech: 'Noun', text: 'fire' }] });
  setPreloadedWord(preloadedIpaKey('French', 'autre'), { ipa: '/otʁ/', language: 'French' });
  expect(kept().map((k) => k.word).sort()).toEqual(['feu', 'nuit']);
  expect(kept().find((k) => k.word === 'feu')).toMatchObject({ ipa: '/fø/', language: 'french' });
  await vi.waitFor(() => expect(useStore.getState().words[0].contexts[0].partOfSpeech).toBe('noun'));
});

it('no hook looks through all the saved words on Wiktionary in the background', () => {
  for (const file of readdirSync('src/hooks')) {
    const text = readFileSync(`src/hooks/${file}`, 'utf8');
    expect(/for \(const .* of .*words\.filter[\s\S]*getWiktionaryDefinitions/.test(text), file).toBe(false);
  }
});
