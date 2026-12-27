import { useStore } from '../store/useStore';
import type { WordEntry } from '../types';
import { mainAudioFirst } from './audioLabels';
import { isSpeechUrl } from './speechFallback';
import { hasVoiceFor } from './voiceAvailable';
import { getWiktionaryPronunciation } from './wiktionary';
import { appRequestInit } from './wiktionaryFetch';

/**
 * A listening quiz's sound loaded ahead, while the quiz before it shows (LYR-555): the word's recordings are
 * looked up if it has none saved, and the one that plays first is downloaded, so it plays at once. The players
 * (AudioPlayer) take the downloaded copy through loadedAudio.
 */
export type AudioState = 'loading' | 'ready' | 'failed';

/** A recording not here by then won't be waited for */
export const AUDIO_TIMEOUT_MS = 10_000;
/** A failed one is tried again after this, e.g. once back online */
const RETRY_MS = 60_000;
const KEPT = 40;

/** Downloaded recordings by their address: a blob: address on web, the file itself as data: on a phone */
const files = new Map<string, string>();
const tries = new Map<string, { state: AudioState; at: number; done: Promise<AudioState> }>();

export const loadedAudio = (url: string): string | undefined => files.get(url);

type Heard = Pick<WordEntry, 'id' | 'language' | 'audio' | 'mainAudio' | 'word'>;

const firstUrl = (word: Pick<WordEntry, 'audio' | 'mainAudio'>) => mainAudioFirst(word.audio ?? [], word.mainAudio)[0]?.url;

/** Where the word's sound is: undefined when nothing has asked for it */
export function audioState(word: Heard): AudioState | undefined {
  const url = firstUrl(word);
  if (url && files.has(url)) return 'ready';
  // No recording to wait for: the device's voice says it
  if (word.audio && (!url || isSpeechUrl(url))) return hasVoiceFor(word.language) ? 'ready' : 'failed';
  return tries.get(word.id)?.state;
}

async function download(url: string): Promise<string> {
  const response = await fetch(url, appRequestInit());
  if (!response.ok) throw new Error(`Recording ${response.status}`);
  const blob = await response.blob();
  if (typeof document !== 'undefined') return URL.createObjectURL(blob);
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

function keep(url: string, local: string) {
  files.set(url, local);
  for (const [old, source] of files) {
    if (files.size <= KEPT) break;
    files.delete(old);
    if (source.startsWith('blob:')) URL.revokeObjectURL(source);
  }
}

async function load(word: Heard): Promise<AudioState> {
  let { audio } = word;
  if (!audio) {
    const found = await getWiktionaryPronunciation(word.word, word.language);
    if (found) {
      audio = found.audio;
      void useStore.getState().setWordAudio(word.id, found.audio);
    }
  }
  const url = firstUrl({ audio, mainAudio: word.mainAudio });
  if (!url || isSpeechUrl(url)) return hasVoiceFor(word.language) ? 'ready' : 'failed';
  if (!files.has(url)) keep(url, await download(url));
  return 'ready';
}

/** Loads the word's sound, once. A recording that won't come still counts as ready where a voice can say it */
export function preloadAudio(word: Heard, now = Date.now()): Promise<AudioState> {
  const state = audioState(word);
  if (state === 'ready') return Promise.resolve(state);
  const last = tries.get(word.id);
  if (last && (last.state === 'loading' || (last.state === 'failed' && now - last.at < RETRY_MS))) return last.done;
  const entry = { state: 'loading' as AudioState, at: now, done: Promise.resolve('loading' as AudioState) };
  tries.set(word.id, entry);
  let timer: ReturnType<typeof setTimeout>;
  const late = new Promise<AudioState>((resolve) => {
    timer = setTimeout(() => resolve('failed'), AUDIO_TIMEOUT_MS);
  });
  const failed = (): AudioState => 'failed';
  entry.done = Promise.race([load(word).catch(failed), late]).then((result) => {
    clearTimeout(timer);
    entry.state = result === 'failed' && hasVoiceFor(word.language) ? 'ready' : result;
    return entry.state;
  });
  return entry.done;
}

/**
 * A review's order when Next is pressed: a listening quiz at `at` whose sound isn't here yet goes after the
 * next quiz that can be shown now, which follows it. Unchanged when its sound is here, or none can go first.
 */
export function moveReadyFirst<T>(items: T[], at: number, ready: (item: T) => boolean): T[] {
  if (at >= items.length || ready(items[at])) return items;
  const j = items.findIndex((item, i) => i > at && ready(item));
  if (j < 0) return items;
  return [...items.slice(0, at), items[j], ...items.slice(at, j), ...items.slice(j + 1)];
}

/** For tests */
export function resetAudioPreload() {
  files.clear();
  tries.clear();
}
