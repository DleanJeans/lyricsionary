import { canSpeakWith, voiceFor, type SpeakOptions, type SpeechEnd } from '../utils/speechFallback';

// Web: the browser's own speech synthesis
const synth = (): SpeechSynthesis | null => (typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null);

/** The browser's voices; Chrome lists none until voiceschanged, so wait a moment for them */
function loadVoices(): Promise<SpeechSynthesisVoice[]> {
  const s = synth();
  if (!s) return Promise.resolve([]);
  const now = s.getVoices();
  if (now.length > 0) return Promise.resolve(now);
  return new Promise((resolve) => {
    const done = () => resolve(s.getVoices());
    s.addEventListener('voiceschanged', done, { once: true });
    setTimeout(done, 1500);
  });
}

export const hasTextToSpeech = () => !!synth();

export const listVoices = loadVoices;

export async function canSpeak(lang: string): Promise<boolean> {
  if (!synth()) return false;
  return canSpeakWith(await loadVoices(), lang);
}

let stopCurrent: (() => void) | null = null;

export function speak(text: string, lang: string, onDone: (why: SpeechEnd) => void, { rate = 1, onWord, onStart }: SpeakOptions = {}): () => void {
  const s = synth();
  if (!s) {
    onDone('error');
    return () => {};
  }
  stopCurrent?.();
  let done = false;
  let safety: ReturnType<typeof setTimeout> | undefined;
  const finish = (why: SpeechEnd) => {
    if (done) return;
    done = true;
    clearTimeout(safety);
    if (stopCurrent === stop) stopCurrent = null;
    onDone(why);
  };
  const stop = () => {
    finish('stopped');
    s.cancel();
  };
  stopCurrent = stop;
  void loadVoices().then((list) => {
    if (done) return;
    const utterance = new SpeechSynthesisUtterance(text);
    const voice = voiceFor(list, lang);
    utterance.lang = voice?.lang ?? lang;
    if (voice) utterance.voice = voice;
    utterance.rate = rate;
    if (onStart) utterance.onstart = () => !done && onStart();
    // Voices that live online, e.g. Chrome's Google ones, never report their words
    if (onWord) utterance.onboundary = (e) => !done && e.name !== 'sentence' && onWord(e.charIndex);
    utterance.onend = () => finish('done');
    utterance.onerror = (e) => finish(e?.error === 'interrupted' || e?.error === 'canceled' ? 'stopped' : 'error');
    // Cancelling when nothing is speaking makes Firefox on macOS click, so only cut off a voice that is still going
    if (s.speaking || s.pending) s.cancel();
    s.speak(utterance);
    // Some browsers never fire onend, which would leave the button lit
    safety = setTimeout(() => finish('done'), 4000 + (text.length * 150) / Math.min(rate, 1));
  });
  return () => {
    done = true;
    clearTimeout(safety);
    if (stopCurrent === stop) {
      stopCurrent = null;
      s.cancel();
    }
  };
}
