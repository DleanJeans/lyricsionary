import { APP_SOURCE, EXTENSION_SOURCE } from './extensionImport';

/** Asks the page in a frame where it is: the browser extension in it answers (extension/src/frame-url.js) */
export const FRAME_URL_REQUEST = { source: APP_SOURCE, type: 'frame-url?' } as const;

/** The address and title in the extension's answer, or null for any other message */
export function readFrameUrl(data: unknown): { url: string; title: string } | null {
  const d = data as { source?: unknown; type?: unknown; url?: unknown; title?: unknown } | null;
  if (!d || d.source !== EXTENSION_SOURCE || d.type !== 'frame-url') return null;
  if (typeof d.url !== 'string' || !/^https?:\/\//.test(d.url)) return null;
  return { url: d.url, title: typeof d.title === 'string' ? d.title : '' };
}

/** Where a link clicked in the frame goes, or null for any other message */
export function readFrameLeaving(data: unknown): string | null {
  const d = data as { source?: unknown; type?: unknown; url?: unknown } | null;
  if (!d || d.source !== EXTENSION_SOURCE || d.type !== 'frame-leaving') return null;
  return typeof d.url === 'string' && /^https?:\/\//.test(d.url) ? d.url : null;
}

/** How long a loaded page has to say where it is before it's taken as one the frame couldn't show */
export const FRAME_ANSWER_MS = 1500;
