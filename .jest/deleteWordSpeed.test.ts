import { readFileSync } from 'node:fs';
import { useStore } from '../src/store/useStore';
import { savedTapAfter } from '../src/utils/autoSavedWord';

vi.mock('@react-native-async-storage/async-storage', async () => ({
  default: (await vi.importActual<any>('@react-native-async-storage/async-storage/jest/async-storage-mock')).default,
}));
let n = 0;
vi.mock('uuid', () => ({ v4: () => `id${++n}` }));

describe('deleting a word (LYR-159)', () => {
  beforeEach(() => useStore.setState({ words: [], activity: {}, ignoredWords: [], knownLists: {}, knownBatches: [] }));

  it('takes the word out and uncounts it at once, without waiting for the writes', async () => {
    await useStore.getState().addOrUpdateWord('chien', 'French', undefined, undefined, 'Seen');
    const counted = JSON.stringify(useStore.getState().activity);
    const id = useStore.getState().words[0].id;
    const deleting = useStore.getState().deleteWord(id);
    expect(useStore.getState().words).toEqual([]);
    expect(JSON.stringify(useStore.getState().activity)).not.toBe(counted);
    await deleting;
  });

  it('does the same for several words', async () => {
    await useStore.getState().addOrUpdateWord('chien', 'French', undefined, undefined, 'Seen');
    await useStore.getState().addOrUpdateWord('chat', 'French', undefined, undefined, 'Seen');
    const counted = JSON.stringify(useStore.getState().activity);
    const deleting = useStore.getState().deleteWords(useStore.getState().words.map((w) => w.id));
    expect(useStore.getState().words).toEqual([]);
    expect(JSON.stringify(useStore.getState().activity)).not.toBe(counted);
    await deleting;
  });

  it('closes the Delete Word dialog on the tap, deleting after that frame', () => {
    const screen = readFileSync('src/screens/WordLookupScreen.tsx', 'utf8');
    const handleDelete = screen.slice(screen.indexOf('const handleDelete = '), screen.indexOf('const switchToGoogle = '));
    expect(handleDelete).not.toMatch(/\bawait\b/);
    expect(handleDelete).toMatch(/afterPaint\(\(\) => deleteWord\(/);
    expect(handleDelete.indexOf('setShowDeleteConfirm(false)')).toBeLessThan(handleDelete.indexOf('afterPaint('));
  });
});

describe('Learn does not save a deleted word again while it stays selected', () => {
  const tap = 'chien\u00003\u00001';

  it('remembers a tap once its word is saved, and keeps it after the word is deleted', () => {
    let saved = savedTapAfter(null, tap, false, false);
    expect(saved).toBeNull();
    saved = savedTapAfter(saved, tap, true, false);
    expect(saved).toBe(tap);
    // Deleted in Word Details: same tap, now unsaved
    expect(savedTapAfter(saved, tap, false, false)).toBe(tap);
  });

  it('forgets it for another tap, a closed card, or an ignored word', () => {
    expect(savedTapAfter(tap, 'chat\u00003\u00001', false, false)).toBeNull();
    expect(savedTapAfter(tap, null, false, false)).toBeNull();
    expect(savedTapAfter(tap, tap, false, true)).toBeNull();
  });

  it('skips the tap autosave for a tap whose word was saved', () => {
    // Learn's tap autosave moved to the hook it shares with the reader (LYR-224)
    const learn = readFileSync('src/hooks/useTapAutoSave.ts', 'utf8');
    const effect = learn.slice(learn.indexOf('const savedTapRef = useRef'), learn.indexOf('// A word on the known list, e.g. marked known'));
    expect(effect).toMatch(/savedTapAfter\(/);
    expect(effect).toMatch(/if \(savedBefore\) return;/);
  });
});
