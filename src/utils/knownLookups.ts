import AsyncStorage from '@react-native-async-storage/async-storage';
import { languageKey } from '../constants/languages';
import { persist } from '../services/storageWrites';
import { meaningsKey } from './meaningsWiktionary';
import { seedWiktionaryRead, WIKTIONARY_SUGGESTIONS_VERSION, type WiktionaryDefinition } from './wiktionary';

/**
 * What Wiktionary answered for words the user knows (saved, or on the known list), kept across restarts and
 * synced between devices (LYR-467), so a known word is looked up once and not in every session on every device.
 * Only what was read from the pages is kept (meanings, base forms, IPA), about 200 characters a word, never the
 * pages. services/knownWordLookups.ts decides which words go in; services/sync sends each as a 'lookup' record.
 */
export interface KnownLookup {
  word: string;
  /** meaningsKey of the language it was looked up in: Vietnamese meanings are kept apart from English ones (LYR-539) */
  language: string;
  /** The WIKTIONARY_SUGGESTIONS_VERSION it was read with: an older one isn't used, and is replaced once the word is looked up again */
  v: number;
  /** The day it was read, in days since 1970 */
  day: number;
  /** Empty when Wiktionary has none; undefined when they weren't read */
  definitions?: WiktionaryDefinition[];
  /** The words it's a form of */
  lemmas?: string[];
  /** For a word on the known list, which has no saved word to keep its IPA */
  ipa?: string;
}

const STORAGE_PREFIX = '@lyricsionary_known_lookups_';
/** Kept in parts, so a new lookup doesn't write thousands of others again */
const SHARDS = 16;
export const KNOWN_LOOKUP_KEYS = Array.from({ length: SHARDS }, (_, i) => `${STORAGE_PREFIX}${i}`);
export const isKnownLookupKey = (key: string): boolean => key.startsWith(STORAGE_PREFIX);

const DAY_MS = 86_400_000;
/** A word Wiktionary had nothing for is asked again after this long: someone may have added it */
export const EMPTY_LOOKUP_DAYS = 30;

const today = () => Math.floor(Date.now() / DAY_MS);
const idOf = (language: string, word: string) => `${languageKey(language)}~${word}`;

const lookups = new Map<string, KnownLookup>();
let loading: Promise<void> | undefined;
const listeners = new Set<(lookup: KnownLookup) => void>();

/** Calls back with each lookup that comes from storage or another device, once it can be used */
export function onKnownLookup(listener: (lookup: KnownLookup) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function shardOf(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (Math.imul(h, 31) + id.charCodeAt(i)) >>> 0;
  return h % SHARDS;
}

type Packed = { w: string; l: string; v: number; at: number; d?: string[][]; b?: string[]; i?: string };

/** The text a lookup is kept and synced as: always the same for the same lookup, so a sync sees no change where there's none */
export function packLookup(k: KnownLookup): string {
  const packed: Packed = {
    w: k.word,
    l: k.language,
    v: k.v,
    at: k.day,
    ...(k.definitions && { d: k.definitions.map((d) => (d.description ? [d.partOfSpeech, d.text, d.description] : [d.partOfSpeech, d.text])) }),
    ...(k.lemmas && { b: k.lemmas }),
    ...(k.ipa && { i: k.ipa }),
  };
  return JSON.stringify(packed);
}

/** Undefined for text that isn't a lookup */
export function unpackLookup(text: string): KnownLookup | undefined {
  try {
    const p = JSON.parse(text) as Partial<Packed> | null;
    if (typeof p?.w !== 'string' || typeof p.l !== 'string' || typeof p.v !== 'number' || typeof p.at !== 'number') return undefined;
    return {
      word: p.w,
      language: p.l,
      v: p.v,
      day: p.at,
      ...(Array.isArray(p.d) && { definitions: p.d.map(([partOfSpeech, definition, description]) => ({ partOfSpeech, text: definition, ...(description && { description }) })) }),
      ...(Array.isArray(p.b) && { lemmas: p.b }),
      ...(typeof p.i === 'string' && p.i && { ipa: p.i }),
    };
  } catch {
    return undefined;
  }
}

/** Two lookups of a word: the one read by the newer build, else the later one, with what only the other has. The same either way round */
export function mergeLookups(a: KnownLookup, b: KnownLookup): KnownLookup {
  if (a.v !== b.v) return a.v > b.v ? a : b;
  const [older, newer] = a.day !== b.day ? (a.day < b.day ? [a, b] : [b, a]) : packLookup(a) < packLookup(b) ? [a, b] : [b, a];
  return { ...older, ...newer };
}

const isCurrent = (k: KnownLookup) => k.v >= WIKTIONARY_SUGGESTIONS_VERSION;
const isEmpty = (k: KnownLookup) => !k.definitions?.length && !k.lemmas?.length && !k.ipa;

/** Lets the app use a lookup in place of asking Wiktionary */
function use(k: KnownLookup): void {
  if (!isCurrent(k) || (isEmpty(k) && today() - k.day >= EMPTY_LOOKUP_DAYS)) return;
  seedWiktionaryRead({ word: k.word, language: k.language, definitions: k.definitions, lemmas: k.lemmas, at: k.day * DAY_MS });
  listeners.forEach((listener) => listener(k));
}

function save(ids: Iterable<string>): void {
  for (const shard of new Set([...ids].map(shardOf))) {
    void persist(KNOWN_LOOKUP_KEYS[shard], () =>
      JSON.stringify([...lookups].filter(([id]) => shardOf(id) === shard).map(([, k]) => packLookup(k)))
    ).catch((e) => console.warn('Saving known words\' lookups failed', e));
  }
}

/** Reads the lookups kept by earlier sessions, once */
export function loadKnownLookups(): Promise<void> {
  loading ??= AsyncStorage.multiGet(KNOWN_LOOKUP_KEYS)
    .then((entries) => {
      for (const [, json] of entries) {
        if (!json) continue;
        try {
          for (const text of JSON.parse(json) as string[]) {
            const kept = unpackLookup(text);
            if (!kept) continue;
            const id = idOf(kept.language, kept.word);
            const now = lookups.get(id);
            lookups.set(id, now ? mergeLookups(now, kept) : kept);
            use(kept);
          }
        } catch {
          // A part that can't be read is looked up again
        }
      }
    })
    .catch((e) => console.warn('Failed to load known words\' lookups', e));
  return loading;
}

/** Keeps what was just read about a word the user knows; `language` as its meaningsKey */
export function rememberLookup(read: Pick<KnownLookup, 'word' | 'language' | 'definitions' | 'lemmas' | 'ipa'>): void {
  const id = idOf(read.language, read.word);
  const kept = lookups.get(id);
  // Read by a newer build on another device: its way of reading stays
  if (kept && kept.v > WIKTIONARY_SUGGESTIONS_VERSION) return;
  const base = kept && isCurrent(kept) ? kept : undefined;
  const next: KnownLookup = {
    ...base,
    word: read.word,
    language: languageKey(read.language),
    v: WIKTIONARY_SUGGESTIONS_VERSION,
    day: today(),
    ...(read.definitions && { definitions: read.definitions }),
    ...(read.lemmas && { lemmas: read.lemmas }),
    ...(read.ipa && { ipa: read.ipa }),
  };
  if (base && packLookup(base) === packLookup(next)) return;
  lookups.set(id, next);
  save([id]);
}

/** Whether the word's meanings are kept, read the current way */
export function hasKnownDefinitions(language: string, word: string): boolean {
  const kept = lookups.get(idOf(meaningsKey(language), word));
  return !!kept?.definitions && isCurrent(kept);
}

// Each lookup's text, by the object itself: a changed one is a new object
const texts = new WeakMap<KnownLookup, string>();

/** Every lookup as cloud sync sends it */
export function knownLookupTexts(): { id: string; data: string }[] {
  return [...lookups].map(([id, k]) => {
    let data = texts.get(k);
    if (!data) texts.set(k, (data = packLookup(k)));
    return { id, data };
  });
}

/** Takes lookups another device made */
export function applySyncedLookups(synced: string[]): void {
  const changed: string[] = [];
  for (const text of synced) {
    const theirs = unpackLookup(text);
    if (!theirs) continue;
    const id = idOf(theirs.language, theirs.word);
    const mine = lookups.get(id);
    const next = mine ? mergeLookups(mine, theirs) : theirs;
    lookups.set(id, next);
    changed.push(id);
    use(next);
  }
  if (changed.length) save(changed);
}

/** Forgets everything between tests */
export function resetKnownLookupsForTests(): void {
  lookups.clear();
  loading = undefined;
}
