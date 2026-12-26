import { LANGUAGES } from '../constants/languages';
import type { WiktionaryAudio } from './wiktionary';

// Words and phrases without a Wiktionary recording are spoken by the device's text-to-speech instead.
// The spoken "recording" is an audio item with a speech: URL, so the play buttons, autoplay and the
// quizzes treat it like any other recording.

const PREFIX = 'speech:';

/** Why a voice went quiet: it said it all, it couldn't, or something else cut it off */
export type SpeechEnd = 'done' | 'error' | 'stopped';

export interface SpeakOptions {
  /** 1 is the voice's own speed */
  rate?: number;
  /** Where in the text the word being said starts, from the voices that report it */
  onWord?: (at: number) => void;
  onStart?: () => void;
  /** No toast about a muted phone, e.g. for each sentence of a book after its first */
  quiet?: boolean;
}

/** The BCP 47 tag text-to-speech wants for a saved word's language, given as a name or a code */
export function speechLang(language: string): string {
  const lower = language.trim().toLowerCase().replace(/_/g, '-');
  const found = LANGUAGES.find((l) => l.code === lower || l.name.toLowerCase() === lower) ?? LANGUAGES.find((l) => l.code === lower.split('-')[0]);
  const code = found?.code ?? lower;
  return code === 'zh' ? 'zh-CN' : code === 'yue' ? 'zh-HK' : code;
}

export const isSpeechUrl = (url: string) => url.startsWith(PREFIX);

/** e.g. speech:de:guten%20Tag */
export function speechUrl(text: string, language: string): string {
  return `${PREFIX}${speechLang(language)}:${encodeURIComponent(text.trim())}`;
}

export function parseSpeechUrl(url: string): { text: string; lang: string } | null {
  if (!isSpeechUrl(url)) return null;
  const rest = url.slice(PREFIX.length);
  const colon = rest.indexOf(':');
  if (colon < 0) return null;
  try {
    const text = decodeURIComponent(rest.slice(colon + 1));
    return text ? { lang: rest.slice(0, colon), text } : null;
  } catch {
    return null;
  }
}

const norm = (tag: string) => tag.toLowerCase().replace(/_/g, '-');

/** The voice that speaks this language: the exact tag first (zh-CN), then any of the same language (de-AT for de) */
export function voiceFor<V extends { language?: string; lang?: string }>(voices: V[], lang: string): V | undefined {
  const want = norm(lang);
  const base = want.split('-')[0];
  const tagOf = (v: V) => norm(v.language ?? v.lang ?? '');
  const baseOf = (v: V) => tagOf(v).split('-')[0];
  const exact = voices.find((v) => tagOf(v) === want);
  if (exact) return exact;
  // Cantonese voices are listed as zh-HK or yue, and a Mandarin voice must not stand in for them (or back)
  if (want === 'zh-hk') return voices.find((v) => baseOf(v) === 'yue');
  if (base === 'zh') return voices.find((v) => baseOf(v) === 'zh' && !tagOf(v).endsWith('-hk'));
  return voices.find((v) => baseOf(v) === base);
}

/**
 * Whether the device can speak this language. An empty voice list means the engine didn't say (some
 * browsers fill it in late), so it gets a try rather than no button at all.
 */
export function canSpeakWith(voices: { language?: string; lang?: string }[], lang: string): boolean {
  return voices.length === 0 || !!voiceFor(voices, lang);
}

/** Speech label shown on the button, so it reads as a voice rather than a recording */
export const SPEECH_LABEL = 'Voice';

/** The recordings, or when there are none, one spoken item for the word or phrase */
export function withSpeechFallback(audio: WiktionaryAudio[], text: string | undefined, language: string | undefined, canSpeak: boolean): WiktionaryAudio[] {
  if (audio.length > 0 || !canSpeak || !text?.trim() || !language) return audio;
  return [{ title: '', url: speechUrl(text, language), label: SPEECH_LABEL }];
}
