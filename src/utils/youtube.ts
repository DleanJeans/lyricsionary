/** YouTube links, times and errors (LYR-164) */

const ID = /^[\w-]{11}$/;

/** The video's ID from any kind of YouTube link, or from the ID itself; null when it's neither */
export function youTubeVideoId(input: string): string | null {
  const text = input.trim();
  if (ID.test(text)) return text;
  // Shared text can have words around the link
  const link = /(?:https?:\/\/)?(?:[\w-]+\.)?(?:youtube(?:-nocookie)?\.com|youtu\.be)\/\S+/i.exec(text)?.[0];
  if (!link) return null;
  const [path, query = ''] = link.replace(/^https?:\/\//i, '').split('#')[0].split('?');
  const parts = path.split('/').filter(Boolean);
  const inQuery = new URLSearchParams(query).get('v');
  const id = /youtu\.be$/i.test(parts[0]) ? parts[1] : inQuery ?? (['shorts', 'embed', 'live', 'v'].includes(parts[1]) ? parts[2] : undefined);
  return id && ID.test(id) ? id : null;
}

/** YouTube shows no player smaller than this */
export const MIN_VIDEO_HEIGHT = 200;

/** The player's height in a box this wide: 16:9, and taller (with black bars) rather than wider than the box */
export const videoHeight = (width: number): number => Math.max(MIN_VIDEO_HEIGHT, Math.round((width * 9) / 16));

/** "PT3M42S" as milliseconds */
export function isoDurationMs(iso: string): number {
  const [, d, h, m, s] = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(iso) ?? [];
  return ((+(d ?? 0) * 24 + +(h ?? 0)) * 3600 + +(m ?? 0) * 60 + +(s ?? 0)) * 1000;
}

/** 222000 as "3:42" */
export function clockTime(ms: number): string {
  const total = Math.round(ms / 1000);
  const [h, m, s] = [Math.floor(total / 3600), Math.floor(total / 60) % 60, total % 60];
  const two = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`;
}

/** Near enough in length for the synced lyrics to fit without shifting them */
export const sameLength = (videoMs: number, lyricsMs: number | null) => !!lyricsMs && Math.abs(videoMs - lyricsMs) <= 2000;

/** YouTube's titles come with HTML entities */
export const plainTitle = (title: string) =>
  title
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(+code))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');

/** How far the lyrics are shifted: "4 s later", "0.5 s earlier" */
export function timingLabel(offsetMs: number): string {
  if (!offsetMs) return 'As in the lyrics';
  return `${Math.abs(offsetMs) / 1000} s ${offsetMs > 0 ? 'later' : 'earlier'}`;
}

export const TIMING_STEP_MS = 500;
export const MAX_TIMING_MS = 120_000;

/** What the player's error codes mean for the user */
export function youTubeErrorText(code: number): string {
  if (code === 101 || code === 150) return "This video's owner only allows it on YouTube. Pick another one.";
  if (code === 100) return 'This video was removed or is private. Pick another one.';
  if (code === 2) return "This isn't a video YouTube knows. Pick another one.";
  return `YouTube couldn't play this video (${code}).`;
}

/** A moment of the video as a moment of the song in its synced lyrics (negative before the song starts), and back */
export const songTime = (videoMs: number, offsetMs = 0) => videoMs - offsetMs;
export const videoTime = (songMs: number, offsetMs = 0) => Math.max(0, songMs + offsetMs);
