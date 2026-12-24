import { useStore } from '../store/useStore';
import { hasVoiceFor, setDeviceVoices } from '../utils/voiceAvailable';
import { hasTextToSpeech, listVoices } from './textToSpeech';

/** Looks up the device's voices once at startup, for the Listening skill of words with no recording */
export function loadDeviceVoices() {
  if (!hasTextToSpeech()) return;
  // Assumed to speak everything until the list is in, so scores don't move while the app opens
  setDeviceVoices([]);
  void listVoices().then((list) => {
    setDeviceVoices(list);
    // A language with no voice loses its Listening: redraw those words, whose scores are cached
    const { words } = useStore.getState();
    const silent = words.filter((w) => !w.audio?.length && !hasVoiceFor(w.language));
    if (silent.length > 0) useStore.setState({ words: words.map((w) => (silent.includes(w) ? { ...w } : w)) });
  });
}
