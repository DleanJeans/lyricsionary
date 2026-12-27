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
