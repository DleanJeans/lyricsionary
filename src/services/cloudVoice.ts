// Word audio from our server (LYR-649, functions/): Google's voice, which beats the device's own, saved after its
// first play and shared by everyone. Where it can't be had (offline, the month's free allowance used up, a language
// Google has no voice for), the device's voice says the word as before

export const CLOUD_VOICE_URL = 'https://us-central1-lyricsionary.cloudfunctions.net/speak';
/** The server's own limit (functions/lib/speak.js): words and short phrases */
const MAX_CHARS = 100;
/** A clip that failed isn't asked for again this long */
export const RETRY_MS = 10 * 60_000;
/** This many failures in a row and the server is left alone for a while, so each new word doesn't wait on it */
const FAILS_TO_PAUSE = 3;

const failed = new Map<string, number>();
let failures = 0;
let pausedUntil = 0;

/** The clip's address, or undefined when the device should say it */
export function cloudClipUrl(text: string, lang: string, now = Date.now()): string | undefined {
  const clean = text.normalize('NFC').replace(/\s+/g, ' ').trim();
  if (!clean || [...clean].length > MAX_CHARS || now < pausedUntil) return undefined;
  const url = `${CLOUD_VOICE_URL}?lang=${encodeURIComponent(lang)}&text=${encodeURIComponent(clean)}`;
  const at = failed.get(url);
  return at !== undefined && now - at < RETRY_MS ? undefined : url;
}

export const isCloudClipUrl = (url: string) => url.startsWith(`${CLOUD_VOICE_URL}?`);

/** How a clip's play ended */
export function cloudClipPlayed(url: string, ok: boolean, now = Date.now()) {
  if (ok) {
    failures = 0;
    failed.delete(url);
    return;
  }
  failed.set(url, now);
  if (++failures >= FAILS_TO_PAUSE) {
    pausedUntil = now + RETRY_MS;
    failures = 0;
  }
}

/** For tests */
export function resetCloudVoice() {
  failed.clear();
  failures = 0;
  pausedUntil = 0;
}
