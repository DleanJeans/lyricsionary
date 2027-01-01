import AsyncStorage from '@react-native-async-storage/async-storage';
import { useStore } from '../src/store/useStore';
import { flushWrites } from '../src/services/storageWrites';

vi.mock('@react-native-async-storage/async-storage', async () => ({
  default: (await vi.importActual<any>('@react-native-async-storage/async-storage/jest/async-storage-mock')).default,
}));
// uuid ships ES modules only, which Jest doesn't transform
vi.mock('uuid', () => ({ v4: () => 'id' }));

const KEY = '@lyricsionary_learn_settings_device';
// Saves wait a moment before they're written
const flush = () => flushWrites();

describe('Learn settings', () => {
  beforeEach(() => AsyncStorage.clear());

  it('saves changes and loads them back after a restart', async () => {
    const store = useStore.getState();
    store.setFontSize(22);
    store.toggleBlurTranslations();
    store.setShowIpa(false);
    store.toggleShowSections();
    store.toggleReverseLyrics();
    store.toggleAutoSave();
    store.toggleTitleAsLyrics();
    await flush();

    expect(JSON.parse((await AsyncStorage.getItem(KEY)) ?? '{}')).toEqual({
      fontSize: 22,
      blurTranslations: false,
      showMasteryLevelColors: true,
      showIpa: false,
      showIpaBrackets: true,
      showEmoji: true,
      showLineFlags: true,
      showSections: false,
      reverseLyrics: true,
      wideWordSpacing: false,
      highlightNewWords: false,
      quietKnownWords: true,
      annotationGap: 1.5,
      framePadding: 3,
      autoLineByLine: true,
      autoPlayAudio: false,
      autoSave: false,
      portugueseVariant: 'br',
      showMeaning: false,
      titleAsLyrics: true,
    });

    useStore.setState({ fontSize: 18, blurTranslations: true, showIpa: true, showSections: true, reverseLyrics: false, titleAsLyrics: false });
    await useStore.getState().loadLearnSettings();
    expect(useStore.getState()).toMatchObject({ fontSize: 22, blurTranslations: false, showIpa: false, showSections: false, reverseLyrics: true, titleAsLyrics: true });
  });

  it('keeps defaults for missing or malformed values', async () => {
    useStore.setState({ fontSize: 18, showEmoji: true, showTranslations: true });
    await AsyncStorage.setItem(KEY, JSON.stringify({ fontSize: 'big', showEmoji: false }));
    await useStore.getState().loadLearnSettings();
    expect(useStore.getState()).toMatchObject({ fontSize: 18, showEmoji: false, showTranslations: true });
  });
});
