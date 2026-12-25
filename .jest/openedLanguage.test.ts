import AsyncStorage from '@react-native-async-storage/async-storage';
import { useStore } from '../src/store/useStore';
import { useBooks } from '../src/store/useBooks';
import { flushWrites } from '../src/services/storageWrites';
import { followOpenedLanguage, setHasSourceSwitch, WORDS_BOOK_LANGUAGES_KEY, WORDS_LANGUAGES_KEY } from '../src/utils/openedLanguage';

vi.mock('@react-native-async-storage/async-storage', async () => ({
  default: (await vi.importActual<any>('@react-native-async-storage/async-storage/jest/async-storage-mock')).default,
}));
vi.mock('uuid', () => ({ v4: () => 'id' }));
vi.mock('../src/services/bookText', () => ({}));
vi.mock('../src/services/bookCover', () => ({}));
vi.mock('../src/hooks/useBookCover', () => ({ rememberBookCover: () => {}, forgetBookCover: () => {} }));

const pick = async (key: string) => {
  // Lets the follow queued by a store action run, then the delayed write
  await followOpenedLanguage.settled();
  await flushWrites();
  return JSON.parse((await AsyncStorage.getItem(key)) ?? 'null');
};
const byHand = async (key: string, value: string[]) => AsyncStorage.setItem(key, JSON.stringify(value));
const song = (id: string, languages: string[]) => ({ id, songName: id, originalLanguages: languages, translations: [] });

describe('Words follows the opened song or book', () => {
  beforeAll(() => {
    useStore.setState({ songs: [song('a', ['French', 'English']), song('b', ['de'])] as any });
    useBooks.setState({ books: [{ id: 'k', languages: ['Italian'] }] as any });
  });

  it('picks the main language of the opened song, keeping a pick by hand until another opens', async () => {
    useStore.getState().setCurrentSongId('a');
    expect(await pick(WORDS_LANGUAGES_KEY)).toEqual(['French']);

    await byHand(WORDS_LANGUAGES_KEY, ['Spanish']);
    useStore.getState().setCurrentSongId('a');
    expect(await pick(WORDS_LANGUAGES_KEY)).toEqual(['Spanish']);

    // A code is named, as saved words are
    useStore.getState().setCurrentSongId('b');
    expect(await pick(WORDS_LANGUAGES_KEY)).toEqual(['German']);
  });

  it('keeps a book to its own pick beside the Songs | Books switch', async () => {
    setHasSourceSwitch(true);
    await byHand(WORDS_LANGUAGES_KEY, ['Spanish']);
    useBooks.getState().openBook('k');
    expect(await pick(WORDS_BOOK_LANGUAGES_KEY)).toEqual(['Italian']);
    expect(await pick(WORDS_LANGUAGES_KEY)).toEqual(['Spanish']);
    setHasSourceSwitch(false);
    useStore.getState().setCurrentSongId('b');
  });

  it('sets a book to both picks on phones, which show only one', async () => {
    useBooks.getState().openBook('k');
    expect(await pick(WORDS_BOOK_LANGUAGES_KEY)).toEqual(['Italian']);
    expect(await pick(WORDS_LANGUAGES_KEY)).toEqual(['Italian']);

    // The song again is another opening than the book
    useStore.getState().setCurrentSongId('a');
    expect(await pick(WORDS_LANGUAGES_KEY)).toEqual(['French']);
  });
});
