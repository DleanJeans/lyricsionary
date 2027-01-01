import AsyncStorage from '@react-native-async-storage/async-storage';
import { useStore, WORDS_KEY } from '../src/store/useStore';
import { dueReviewSetup } from '../src/utils/dueReviewSetup';
import type { WordEntry } from '../src/types';

// LYR-681: German showed as two rows of the review picker, its words saved as "German" and as "de"

vi.mock('@react-native-async-storage/async-storage', async () => ({
  default: (await vi.importActual<any>('@react-native-async-storage/async-storage/jest/async-storage-mock')).default,
}));

const entry = (id: string, language: string): WordEntry => ({
  id, word: id, language, pronunciation: '', lastLookedUp: 1, savedAt: 1, masteryLevel: 'Seen',
  contexts: [{ context: `${id} hier`, definition: 'here', songId: 's1', songName: 'Song', fromSong: true }],
});

describe('a language saved as a code', () => {
  it('is counted with its name, from saved words and from new ones', async () => {
    await AsyncStorage.setItem(WORDS_KEY, JSON.stringify([entry('a', 'German'), entry('b', 'de'), entry('c', 'german'), entry('d', 'de-DE'), entry('e', 'unknown')]));
    await useStore.getState().loadWords();
    await useStore.getState().addOrUpdateWord('neu', 'de', undefined, [], 'Seen');

    const { words } = useStore.getState();
    expect(words.map((w) => w.language)).toEqual(['German', 'German', 'German', 'German', 'unknown', 'German']);
    const saved: WordEntry[] = JSON.parse((await AsyncStorage.getItem(WORDS_KEY))!);
    expect(saved.map((w) => w.language)).toEqual(words.map((w) => w.language));
    const setup = dueReviewSetup({ words, songs: [], excludedLanguages: [] }, () => false, (w) => w.language !== 'unknown', Date.now() + 1000);
    expect(Object.keys(setup.dueTotals)).toEqual(['German']);
  });
});
