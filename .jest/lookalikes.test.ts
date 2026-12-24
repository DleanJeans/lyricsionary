import AsyncStorage from '@react-native-async-storage/async-storage';
import { useStore } from '../src/store/useStore';
import { fixLookalikes } from '../src/utils/lookalikes';
import { romanizeLine } from '../src/utils/romanize';

vi.mock('@react-native-async-storage/async-storage', async () => ({
  default: (await vi.importActual<any>('@react-native-async-storage/async-storage/jest/async-storage-mock')).default,
}));
let id = 0;
vi.mock('uuid', () => ({ v4: () => `id${++id}` }));

// Cyrillic е (U+0435) inside German words, as Genius hides it (LYR-273)
const line = "Ich trag', was ich trag\u0435";

describe('Cyrillic look-alike letters', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    useStore.setState({ songs: [], words: [] });
  });

  it('turns them into Latin letters in mixed words only', () => {
    expect(fixLookalikes(line)).toBe("Ich trag', was ich trage");
    expect(romanizeLine(fixLookalikes(line))).toBeNull();
    for (const text of ['Я не знаю', 'IP-адрес', 'Fujiяma']) expect(fixLookalikes(text)).toBe(text);
  });

  it('cleans a song as it is saved, line notes included', async () => {
    const song = await useStore.getState().saveSong('s', 'a', line, ['German'], []);
    expect(song.originalLyrics).toBe("Ich trag', was ich trage");
    await useStore.getState().updateSong(song.id, { lineNotes: { [line]: 'n' } });
    expect(useStore.getState().songs[0].lineNotes).toEqual({ "Ich trag', was ich trage": 'n' });
  });

  it('repairs saved songs and words, merging a word saved both ways', async () => {
    const word = (id: string, text: string, context: string) =>
      ({ id, word: text, language: 'German', contexts: [{ context }], definitions: [], pronunciation: '', lastLookedUp: 1, masteryLevel: 'Seen' });
    await AsyncStorage.setItem('@lyricsionary_songs', JSON.stringify([{ id: 's', originalLyrics: line, originalLanguages: ['German'], translations: [], createdAt: 1 }]));
    await AsyncStorage.setItem('@lyricsionary_words', JSON.stringify([word('1', 'trag\u0435', line), word('2', 'trage', 'Ich trage'), word('3', 'k\u00fcndig\u0435', 'x')]));
    await useStore.getState().loadSongs();
    await useStore.getState().loadWords();
    expect(useStore.getState().songs[0].originalLyrics).toBe("Ich trag', was ich trage");
    const words = useStore.getState().words;
    expect(words.map((w) => w.word)).toEqual(['trage', 'kündige']);
    expect(words[0].contexts.map((c) => c.context)).toEqual(['Ich trage', "Ich trag', was ich trage"]);
    expect(await AsyncStorage.getItem('@lyricsionary_words')).not.toContain('\u0435');
  });
});
