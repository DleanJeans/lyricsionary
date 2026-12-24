import { readFileSync } from 'node:fs';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useStore } from '../src/store/useStore';
import { flushWrites } from '../src/services/storageWrites';
import { senseUidPicker } from '../src/utils/senseCardUids';

vi.mock('@react-native-async-storage/async-storage', async () => ({
  default: (await vi.importActual<any>('@react-native-async-storage/async-storage/jest/async-storage-mock')).default,
}));
let n = 0;
vi.mock('uuid', () => ({ v4: () => `id${++n}` }));

describe('Save word in Word Details (LYR-270)', () => {
  beforeEach(() => useStore.setState({ words: [], activity: {}, ignoredWords: [], knownLists: {}, knownBatches: [] }));

  it('makes every change in memory at once, and writes the words once for all of them', async () => {
    await useStore.getState().addOrUpdateWord('chien', 'French', undefined, undefined, 'Seen');
    await flushWrites();
    const setItem = vi.spyOn(AsyncStorage, 'setItem');
    setItem.mockClear();
    const { addOrUpdateWord, updateWordEntry } = useStore.getState();
    const writes = [addOrUpdateWord('chien', 'French', 'ʃjɛ̃', [{ context: 'un chien', occurrence: 1 }], 'Seen')];
    const id = useStore.getState().words[0].id;
    writes.push(updateWordEntry(id, { note: 'a dog' }));
    // Nothing waited for: the word, its line and its note are there already
    const saved = useStore.getState().words[0];
    expect(saved.pronunciation).toBe('ʃjɛ̃');
    expect(saved.contexts.map((c) => c.context)).toEqual(['un chien']);
    expect(saved.note).toBe('a dog');
    await Promise.all(writes);
    expect(setItem.mock.calls.filter(([key]) => key === '@lyricsionary_words')).toHaveLength(1);
    setItem.mockRestore();
  });

  it('draws the spinner first and does not wait for the writes', () => {
    const screen = readFileSync('src/screens/WordLookupScreen.tsx', 'utf8');
    const handleSave = screen.slice(screen.indexOf('const handleSave = '), screen.indexOf("// The page about to open shows"));
    expect(handleSave.indexOf('setIsSaving(true)')).toBeLessThan(handleSave.indexOf('await afterPaint('));
    expect(handleSave.indexOf('await afterPaint(')).toBeLessThan(handleSave.indexOf('addOrUpdateWord('));
    expect(handleSave).not.toMatch(/await (addOrUpdateWord|updateWordEntry)\(/);
    expect(handleSave.match(/\bawait\b/g)).toHaveLength(1);
  });
});

describe('cards keep their uids when the form is filled in again (LYR-270)', () => {
  let next = 100;
  const mkUid = () => ++next;
  const cards = [
    { uid: 1, context: 'un chien', songId: 's1', occurrence: 1 },
    { uid: 2, context: 'deux chiens', songId: 's1', occurrence: 1 },
    { uid: 3, context: 'un chien', songId: 's1', occurrence: 1, ownerId: 'base' },
  ];

  it('gives a line on screen its card back, once', () => {
    const uidFor = senseUidPicker(cards, mkUid);
    expect(uidFor({ context: 'deux chiens', songId: 's1' })).toBe(2);
    expect(uidFor({ context: 'un chien', songId: 's1', occurrence: 1 })).toBe(1);
    // The same line again is another card
    expect(uidFor({ context: 'un chien', songId: 's1', occurrence: 1 })).toBeGreaterThan(100);
  });

  it('tells cards apart by the word they belong to, their song or book and occurrence', () => {
    const uidFor = senseUidPicker(cards, mkUid);
    expect(uidFor({ context: 'un chien', songId: 's1' }, 'base')).toBe(3);
    expect(uidFor({ context: 'un chien', songId: 's2' })).toBeGreaterThan(100);
    expect(uidFor({ context: 'un chien', songId: 's1', occurrence: 2 })).toBeGreaterThan(100);
    expect(uidFor({ context: 'un chien', bookId: 'b1' })).toBeGreaterThan(100);
  });

  it('gives a new lookup new cards', () => {
    const screen = readFileSync('src/screens/WordLookupScreen.tsx', 'utf8');
    expect(screen).toMatch(/senseUidPicker\(isNewLookup && !reopened \? \[\] : wordSensesRef\.current, mkUid\)/);
  });
});
