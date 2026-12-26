import { vi } from 'vitest';

vi.mock('@react-native-async-storage/async-storage', () => import('@react-native-async-storage/async-storage/jest/async-storage-mock'));

import AsyncStorage from '@react-native-async-storage/async-storage';
import { docId, hashText, localRecords, mergeRecord, planSync } from '../src/services/sync/records';
import { flushWrites } from '../src/services/storageWrites';
import { applySyncedLookups, EMPTY_LOOKUP_DAYS, hasKnownDefinitions, KNOWN_LOOKUP_KEYS, knownLookupTexts, loadKnownLookups, mergeLookups, packLookup, rememberLookup, resetKnownLookupsForTests, unpackLookup, type KnownLookup } from '../src/utils/knownLookups';
import { wantsFittingMeaning } from '../src/utils/fittingMeaning';
import { getWiktionaryDefinitions, getWiktionaryLemmas, peekWiktionaryDefinitions, WIKTIONARY_SUGGESTIONS_VERSION as V } from '../src/utils/wiktionary';
import { resetWiktionaryFetchForTests } from '../src/utils/wiktionaryFetch';
import type { WordEntry } from '../src/types';

const day = Math.floor(Date.now() / 86_400_000);
const lookup = (word: string, extra: Partial<KnownLookup> = {}): KnownLookup => ({
  word, language: 'french', v: V, day, definitions: [{ partOfSpeech: 'Noun', text: 'thing' }], ...extra,
});
const page = (text: string) => ({ fr: [{ partOfSpeech: 'Noun', language: 'French', definitions: [{ definition: text }] }] });
const fetches = (answer: (url: string) => unknown) => {
  const mock = vi.fn(async (url: string) => {
    const json = answer(decodeURIComponent(url));
    return { ok: json !== null, status: json === null ? 404 : 200, json: async () => json };
  });
  vi.stubGlobal('fetch', mock);
  return mock;
};

beforeEach(async () => {
  await flushWrites();
  resetKnownLookupsForTests();
  resetWiktionaryFetchForTests();
  await AsyncStorage.clear();
});

describe("Known words' Wiktionary lookups (LYR-467)", () => {
  it('packs small, and reads back the same', () => {
    const full = lookup('voulez', { lemmas: ['vouloir'], ipa: '/vu.le/', definitions: [{ partOfSpeech: 'Verb', text: 'want' }, { partOfSpeech: 'Name', text: 'V', description: 'a name' }] });
    expect(unpackLookup(packLookup(full))).toEqual(full);
    expect(unpackLookup(packLookup(lookup('x', { definitions: [] })))?.definitions).toEqual([]);
    expect(unpackLookup('nonsense')).toBeUndefined();
    expect(unpackLookup('{"w":1}')).toBeUndefined();
  });

  it('is used in place of asking Wiktionary after a restart, also when there was nothing', async () => {
    const mock = fetches(() => null);
    rememberLookup({ word: 'gardé1', language: 'French', definitions: [{ partOfSpeech: 'Noun', text: 'kept' }], lemmas: ['garder'] });
    rememberLookup({ word: 'gardé2', language: 'French', definitions: [] });
    await flushWrites();
    resetKnownLookupsForTests();
    await loadKnownLookups();
    expect(await getWiktionaryDefinitions('gardé1', 'French')).toEqual([{ partOfSpeech: 'Noun', text: 'kept' }]);
    expect(await getWiktionaryLemmas('gardé1', 'fr')).toEqual(['garder']);
    expect(await getWiktionaryDefinitions('gardé2', 'French')).toEqual([]);
    expect(mock).not.toHaveBeenCalled();
    expect(hasKnownDefinitions('fr', 'gardé1')).toBe(true);
  });

  it('asks again for what an older build read, and for an old empty answer', async () => {
    applySyncedLookups([
      packLookup(lookup('ancien', { v: V - 1 })),
      packLookup(lookup('vide', { definitions: [], day: day - EMPTY_LOOKUP_DAYS })),
      packLookup(lookup('neuf', { v: V + 1 })),
    ]);
    expect(peekWiktionaryDefinitions('ancien', 'French')).toBeUndefined();
    expect(peekWiktionaryDefinitions('vide', 'French')).toBeUndefined();
    expect(peekWiktionaryDefinitions('neuf', 'French')).toHaveLength(1);
    // This build doesn't replace what a newer one read
    rememberLookup({ word: 'neuf', language: 'French', definitions: [] });
    expect(knownLookupTexts().map((t) => unpackLookup(t.data)!).find((k) => k.word === 'neuf')).toMatchObject({ v: V + 1, definitions: [{ text: 'thing' }] });
  });

  it('opening a word reads old or empty meanings again, and keeps them when offline', async () => {
    applySyncedLookups([packLookup(lookup('vieux', { day: day - 60 })), packLookup(lookup('frais')), packLookup(lookup('horsligne', { day: day - 60 }))]);
    const mock = fetches((url) => {
      if (url.includes('horsligne')) throw new Error('offline');
      return page('fresh');
    });
    expect((await getWiktionaryDefinitions('vieux', 'French'))![0].text).toBe('thing');
    expect((await getWiktionaryDefinitions('frais', 'French', { recheck: true }))![0].text).toBe('thing');
    expect(mock).not.toHaveBeenCalled();
    expect((await getWiktionaryDefinitions('vieux', 'French', { recheck: true }))![0].text).toBe('fresh');
    expect((await getWiktionaryDefinitions('horsligne', 'French', { recheck: true }))![0].text).toBe('thing');
  });

  it('merges the same way on both devices', () => {
    const a = lookup('mot', { ipa: '/mo/' });
    const b = lookup('mot', { day: day + 1, lemmas: ['mots'] });
    expect(packLookup(mergeLookups(a, b))).toBe(packLookup(mergeLookups(b, a)));
    expect(mergeLookups(a, b)).toMatchObject({ day: day + 1, ipa: '/mo/', lemmas: ['mots'] });
    expect(mergeLookups(lookup('mot', { v: V + 1, day: 1 }), b).v).toBe(V + 1);
    const rec = (k: KnownLookup) => ({ kind: 'lookup' as const, id: 'french~mot', data: packLookup(k) });
    expect(mergeRecord(rec(a), rec(b)).data).toBe(mergeRecord(rec(b), rec(a)).data);
  });

  it('syncs each as its own record, and a lost cache deletes nothing in the cloud', () => {
    rememberLookup({ word: 'mot', language: 'French', definitions: [] });
    const records = localRecords([], [], {}, [], knownLookupTexts());
    expect(records.map((r) => docId(r.kind, r.id))).toEqual(['lookup~french~mot']);
    expect(planSync(records, [], {}).push).toHaveLength(1);
    const hashes = { 'lookup~french~mot': hashText(records[0].data), 'word~w': 'x' };
    expect(planSync(records, [], hashes).push.map((r) => r.kind)).toEqual(['word']);
    expect(planSync([], [], hashes).push.map((r) => r.kind)).toEqual(['word']);
  });

  it('writes only the part a new lookup is in', async () => {
    rememberLookup({ word: 'seul', language: 'French', definitions: [] });
    await flushWrites();
    expect((await AsyncStorage.getAllKeys()).filter((k) => KNOWN_LOOKUP_KEYS.includes(k))).toHaveLength(1);
  });

  it("needs Wiktionary only when the saved meaning isn't in the translation", () => {
    const entry = { id: 'a', word: 'auch', language: 'German', pronunciation: '', lastLookedUp: 0, contexts: [{ context: '', definition: 'even' }] } as WordEntry;
    expect(wantsFittingMeaning(entry, null, 'I think you are, too')).toBe(true);
    expect(wantsFittingMeaning(entry, null, 'Not even you')).toBe(false);
    expect(wantsFittingMeaning(entry, null, undefined)).toBe(false);
  });
});
