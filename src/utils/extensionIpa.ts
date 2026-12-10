// Web: asks the browser extension (extension/) to look a word's IPA up on Google in a background tab,
// so nothing has to be copied. Without the extension nothing answers and the caller falls back to copying
import { APP_SOURCE, EXTENSION_SOURCE } from './extensionImport';

/** How long the extension has to say it got the request before the app assumes it isn't installed */
export const EXTENSION_ACK_MS = 1500;
/** How long the lookup may take in all (the extension gives up after 25 s) */
export const EXTENSION_LOOKUP_MS = 30000;

/** The IPA in an 'ipa-result' message from the extension's bridge for lookup `id`, or null for any other message */
export function ipaResultFromMessage(data: unknown, id: string): string[] | null {
  if (!data || typeof data !== 'object') return null;
  const { source, type, id: messageId, results } = data as { source?: unknown; type?: unknown; id?: unknown; results?: unknown };
  if (source !== EXTENSION_SOURCE || type !== 'ipa-result' || messageId !== id || !Array.isArray(results)) return null;
  return results.filter((r): r is string => typeof r === 'string' && r.length > 0 && r.length <= 60).slice(0, 4);
}

/** Whether a message is the extension's 'ipa-ack' for lookup `id` */
export function isIpaAck(data: unknown, id: string): boolean {
  const d = data as { source?: unknown; type?: unknown; id?: unknown } | null;
  return !!d && d.source === EXTENSION_SOURCE && d.type === 'ipa-ack' && d.id === id;
}

/**
 * Looks `url` (a Google search) up through the extension. Resolves with the IPA found (maybe none),
 * or null when the extension isn't there to answer
 */
export function lookupIpaViaExtension(url: string): Promise<string[] | null> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined') return resolve(null);
    const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    let acked = false;
    const finish = (value: string[] | null) => {
      clearTimeout(ackTimer);
      clearTimeout(doneTimer);
      window.removeEventListener('message', onMessage);
      resolve(value);
    };
    const onMessage = (event: MessageEvent) => {
      if (event.source !== window || event.origin !== window.location.origin) return;
      if (isIpaAck(event.data, id)) acked = true;
      const results = ipaResultFromMessage(event.data, id);
      if (results) finish(results);
    };
    const ackTimer = setTimeout(() => {
      if (!acked) finish(null);
    }, EXTENSION_ACK_MS);
    const doneTimer = setTimeout(() => finish([]), EXTENSION_LOOKUP_MS);
    window.addEventListener('message', onMessage);
    window.postMessage({ source: APP_SOURCE, type: 'ipa-lookup', id, url }, window.location.origin);
  });
}
