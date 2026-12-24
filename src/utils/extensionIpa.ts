// Web: asks the browser extension (extension/) to look a word's IPA up on Google in a background tab,
// so nothing has to be copied. Without the extension nothing answers and the caller falls back to copying
import { EXTENSION_SOURCE } from './extensionImport';
import { requestFromExtension } from './extensionRequest';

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

/**
 * Looks `url` (a Google search) up through the extension. Resolves with the IPA found (maybe none),
 * or null when the extension isn't there to answer
 */
export function lookupIpaViaExtension(url: string): Promise<string[] | null> {
  return requestFromExtension({
    message: { type: 'ipa-lookup', url },
    ackType: 'ipa-ack',
    read: ipaResultFromMessage,
    ackMs: EXTENSION_ACK_MS,
    timeoutMs: EXTENSION_LOOKUP_MS,
    onTimeout: [],
  });
}
