import { canSpeakWith, speechLang } from './speechFallback';

// Which languages the device's text-to-speech can say, kept where the skills can ask without waiting:
// a word with no recording is still heard, by the computer voice (LYR-320)

type Voice = { language?: string; lang?: string };

// null: no text-to-speech (or not looked yet); []: the engine lists none, so any language gets a try
let voices: Voice[] | null = null;
const known = new Map<string, boolean>();
let changes = 0;
/** Goes up when the device's voices change, so what was worked out from them is worked out again */
export const voicesVersion = () => changes;

export function setDeviceVoices(list: Voice[] | null) {
  voices = list;
  changes++;
  known.clear();
}

export function hasVoiceFor(language: string): boolean {
  if (!voices || !language) return false;
  let has = known.get(language);
  if (has === undefined) known.set(language, (has = canSpeakWith(voices, speechLang(language))));
  return has;
}

/** Whether the word can be heard: it has a recording, or the device has a voice for its language */
export const canHear = (word: { audio?: readonly unknown[]; language: string }) => !!word.audio?.length || hasVoiceFor(word.language);
