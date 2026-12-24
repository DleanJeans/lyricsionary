import AsyncStorage from '@react-native-async-storage/async-storage';
import { useStore } from '../src/store/useStore';
import { mergeCaseTwins } from '../src/utils/caseTwins';
import { skillsForLevel, wordScore } from '../src/utils/skills';
import { findSavedWord } from '../src/utils/wordForms';
import type { WordContext, WordEntry } from '../src/types';

vi.mock('@react-native-async-storage/async-storage', async () => ({
  default: (await vi.importActual<any>('@react-native-async-storage/async-storage/jest/async-storage-mock')).default,
}));

const line = (context: string, definition: string, partOfSpeech?: WordContext['partOfSpeech']): WordContext => ({
  context, definition, songId: 's1', songName: 'Song', fromSong: true, occurrence: 1, ...(partOfSpeech ? { partOfSpeech } : {}),
});
const entry = (id: string, word: string, contexts: WordContext[], extra: Partial<WordEntry> = {}): WordEntry => ({
  id, word, language: 'German', pronunciation: 'eːɐ̯', contexts, lastLookedUp: 1, savedAt: 1, masteryLevel: 'Seen', ...extra,
});

describe('merging German words saved twice with another case (LYR-207)', () => {
  it('merges Er into er, keeping the one with more progress and both spellings', () => {
    const er = entry('a', 'er', [line('Da er nämlich genau wusste', 'he')], { savedAt: 2 });
    const Er = entry('b', 'Er', [line('Er kam nach Hause', 'he')], { ...skillsForLevel({ language: 'German' }, 'Recognized', 5) });
    const { words, merged } = mergeCaseTwins([er, Er, entry('c', 'sie', [line('was sie muss', 'she')])]);
    expect(merged).toBe(1);
    expect(words.map((w) => w.word)).toEqual(['er', 'sie']);
    const kept = words[0];
    expect(kept.id).toBe('b');
    expect(kept.forms).toEqual(['Er']);
    expect(kept.contexts.map((c) => c.context)).toEqual(['Er kam nach Hause', 'Da er nämlich genau wusste']);
    expect(wordScore(kept)).toBe(wordScore(Er));
    expect(findSavedWord(words, 'Er', 'German')?.id).toBe('b');
    expect(findSavedWord(words, 'er', 'German')?.id).toBe('b');
  });

  it('leaves words with another meaning, other languages and lone words as they are', () => {
    const words = [
      entry('a', 'leben', [line('Wir leben', 'to live', 'verb')]),
      entry('b', 'Leben', [line('Das Leben', 'life', 'noun')]),
      entry('c', 'sie', [line('was sie muss', 'she')]),
      entry('d', 'Sie', [line('Kommen Sie', 'you')]),
      { ...entry('e', 'Er', [line('x', 'he')]), language: 'French' },
      { ...entry('f', 'er', [line('y', 'he')]), language: 'French' },
    ];
    const result = mergeCaseTwins(words);
    expect(result.merged).toBe(0);
    expect(result.words).toBe(words);
  });

  it('keeps a noun capitalized and moves linked forms to the kept word', () => {
    const Haus = entry('a', 'Haus', [line('Das Haus', 'house', 'noun')], { ...skillsForLevel({ language: 'German' }, 'Recognized', 5) });
    const haus = entry('b', 'haus', [line('mein haus', 'house')]);
    const linked = entry('c', 'hauses', [line('des hauses', 'house')], { baseId: 'b' });
    const { words } = mergeCaseTwins([Haus, haus, linked]);
    expect(words.map((w) => w.word)).toEqual(['Haus', 'hauses']);
    expect(words[0].forms).toEqual(['haus']);
    expect(words[1].baseId).toBe('a');
  });

  it('merges once when the words load', async () => {
    await AsyncStorage.clear();
    const er = entry('a', 'er', [line('Da er nämlich genau wusste', 'he')]);
    const Er = entry('b', 'Er', [line('Er kam nach Hause', 'he')], { savedAt: 2 });
    await AsyncStorage.setItem('@lyricsionary_words', JSON.stringify([er, Er]));
    await useStore.getState().loadWords();
    expect(useStore.getState().words.map((w) => w.word)).toEqual(['er']);
    expect(JSON.parse((await AsyncStorage.getItem('@lyricsionary_words'))!).map((w: WordEntry) => w.word)).toEqual(['er']);
    // Not again: a pair saved apart later on purpose stays
    await AsyncStorage.setItem('@lyricsionary_words', JSON.stringify([er, Er]));
    await useStore.getState().loadWords();
    expect(useStore.getState().words.map((w) => w.word)).toEqual(['er', 'Er']);
  });
});
