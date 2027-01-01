import AsyncStorage from '@react-native-async-storage/async-storage';
import { setPersistedState } from '../hooks/usePersistedState';
import { BOOKS_KEY, useBooks } from '../store/useBooks';
import { SNIPPETS_KEY, useSnippets } from '../store/useSnippets';
import { useStore, WORDS_KEY } from '../store/useStore';
import { currentLearnFrom, LEARN_FROM_KEY } from '../utils/learnFrom';
import { currentLearningLanguages, LEARNING_LANGUAGES_KEY } from '../utils/learningLanguages';
import { isNativeLanguageList, NATIVE_LANGUAGES_KEY } from '../utils/nativeLanguages';
import { deviceLanguage, isEmptyProfile, PROFILE_SETUP_KEY } from '../utils/profileSetup';
import { ALPHABET_KEYS } from '../utils/alphabetSetting';
import { setProfileNative } from './profiles/list';
import { openProfile } from './profiles/openProfile';
import { MAIN_PROFILE } from './profiles/types';
import { flushWrites, hasLoaded } from './storageWrites';
import { CACHED_USER_KEY } from './sync/cloudSync';

const SONGS_KEY = '@lyricsionary_songs';

export interface SetupStart {
  /** The language picked to begin with: the one saved, else the device's, else English */
  native: string;
  /** The device's own, listed on top */
  device?: string;
  /** An added profile was made on purpose, so it isn't asked to sign in instead */
  added: boolean;
  /** Signed in already, its data not here yet: the sync goes first */
  signedIn: boolean;
}

/** Whether anything is in the open profile, or it says what it learns: the setup has nothing to ask it then */
export function profileHasContent(): boolean {
  return !isEmptyProfile({
    songs: useStore.getState().songs,
    words: useStore.getState().words,
    books: useBooks.getState().books,
    snippets: useSnippets.getState().snippets,
    learning: currentLearningLanguages(),
  });
}

async function savedNative(): Promise<string[]> {
  try {
    const saved: unknown = JSON.parse((await AsyncStorage.getItem(NATIVE_LANGUAGES_KEY)) ?? '[]');
    return isNativeLanguageList(saved) ? saved : [];
  } catch {
    return [];
  }
}

/** The native language a sync may have brought */
export const syncedNative = async (): Promise<string | undefined> => (await savedNative())[0];

/** What the setup of a new profile starts with (LYR-610), once the saved data is loaded; null when there's nothing to set up */
export async function profileSetupNeeded(): Promise<SetupStart | null> {
  // Data that couldn't be read looks empty too
  if (![SONGS_KEY, WORDS_KEY, BOOKS_KEY, SNIPPETS_KEY].every(hasLoaded) || profileHasContent()) return null;
  if ((await AsyncStorage.getItem(PROFILE_SETUP_KEY)) !== null) return null;
  const device = deviceLanguage();
  return {
    native: (await savedNative())[0] ?? device ?? 'English',
    device,
    added: (await openProfile()) !== MAIN_PROFILE,
    signedIn: (await AsyncStorage.getItem(CACHED_USER_KEY)) !== null,
  };
}

export interface SetupAnswers {
  native: string;
  learning: string[];
  russianAlphabet: boolean;
  koreanAlphabet: boolean;
}

/** Saves the setup's answers, or only that it was asked when it's skipped or a sync brought everything */
export async function finishProfileSetup(answers?: SetupAnswers): Promise<void> {
  // Read first: from here on everything is set at once, before the app's screens draw
  const before = answers ? await savedNative() : [];
  const saves = [setPersistedState(PROFILE_SETUP_KEY, true)];
  if (answers) {
    const { native, learning, russianAlphabet, koreanAlphabet } = answers;
    saves.push(
      setPersistedState(NATIVE_LANGUAGES_KEY, [native, ...before.filter((l) => l !== native)]),
      setPersistedState(LEARN_FROM_KEY, { ...currentLearnFrom(), default: native }),
      setPersistedState(LEARNING_LANGUAGES_KEY, learning),
      setProfileNative(native).catch((e) => console.warn("The profile's language wasn't saved in the list", e)),
    );
    if (learning.includes('Russian')) saves.push(setPersistedState(ALPHABET_KEYS.russian, russianAlphabet));
    if (learning.includes('Korean')) saves.push(setPersistedState(ALPHABET_KEYS.korean, koreanAlphabet));
  }
  void flushWrites();
  await Promise.all(saves);
}
