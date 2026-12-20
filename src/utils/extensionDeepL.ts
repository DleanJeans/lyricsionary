// Web: DeepL can't load inside the web app, so the browser extension (extension/) opens DeepL's page in a
// background tab, puts the text in, reads the translation and sends it back. Without the extension nothing
// answers and the caller falls back (the Editor opens DeepL in a tab to copy from)
import { APP_SOURCE, EXTENSION_SOURCE } from './extensionImport';

/** How long the extension has to say it got the request before the app assumes it isn't installed */
export const DEEPL_ACK_MS = 1500;
/** How long one translation may take in all (the extension gives up after 40 s) */
export const DEEPL_TRANSLATE_MS = 45000;

/** Whether `url` is a DeepL translator page the extension may open */
export function isDeepLTranslatorUrl(url: unknown): url is string {
  return typeof url === 'string' && /^https:\/\/www\.deepl\.com\/([a-z]{2}\/)?translator#/.test(url);
}

/** The translation in a 'deepl-result' message from the extension's bridge for request `id`, or null for any other message */
export function deeplResultFromMessage(data: unknown, id: string): { source: string; text: string } | null {
  if (!data || typeof data !== 'object') return null;
  const { source, type, id: messageId, text, from } = data as { source?: unknown; type?: unknown; id?: unknown; text?: unknown; from?: unknown };
  if (source !== EXTENSION_SOURCE || type !== 'deepl-result' || messageId !== id || typeof text !== 'string') return null;
  return { source: typeof from === 'string' ? from : '', text };
}

/** Whether a message is the extension's 'deepl-ack' for request `id` */
export function isDeepLAck(data: unknown, id: string): boolean {
  const d = data as { source?: unknown; type?: unknown; id?: unknown } | null;
  return !!d && d.source === EXTENSION_SOURCE && d.type === 'deepl-ack' && d.id === id;
}

export interface DeepLRequest {
  /** DeepL's page with the languages and text in its address (deeplTabUrl) */
  url: string;
  /** The text in the url, which the translation must be of */
  text: string;
  /**
   * Keeps one DeepL tab open for many requests (Write mode's live translation): later text is put into
   * the same tab. Without it, the tab closes once the translation is read
   */
  session?: string;
}

/**
 * Translates through the extension. Resolves with DeepL's translation (empty if it found none in time),
 * or null when the extension isn't there to answer
 */
export function translateViaExtension({ url, text, session }: DeepLRequest): Promise<string | null> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !isDeepLTranslatorUrl(url)) return resolve(null);
    const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    let acked = false;
    const finish = (value: string | null) => {
      clearTimeout(ackTimer);
      clearTimeout(doneTimer);
      window.removeEventListener('message', onMessage);
      resolve(value);
    };
    const onMessage = (event: MessageEvent) => {
      if (event.source !== window || event.origin !== window.location.origin) return;
      if (isDeepLAck(event.data, id)) acked = true;
      const result = deeplResultFromMessage(event.data, id);
      if (result) finish(result.text);
    };
    const ackTimer = setTimeout(() => {
      if (!acked) finish(null);
    }, DEEPL_ACK_MS);
    const doneTimer = setTimeout(() => finish(''), DEEPL_TRANSLATE_MS);
    window.addEventListener('message', onMessage);
    window.postMessage({ source: APP_SOURCE, type: 'deepl-translate', id, url, text, session }, window.location.origin);
  });
}

/** Closes a session's DeepL tab (Write mode closed) */
export function closeDeepLSession(session: string) {
  if (typeof window === 'undefined') return;
  window.postMessage({ source: APP_SOURCE, type: 'deepl-close', session }, window.location.origin);
}

/**
 * Whether the extension can translate with DeepL for this page:
 * - checking: asked, no answer yet
 * - missing: no answer (not installed, too old, or not allowed on this site)
 * - disconnected: installed, but this page's bridge can't reach the extension (it was updated or reloaded
 *   since the page loaded), so the page must be reloaded
 * - ready: it answered and can open DeepL tabs
 */
export type ExtensionDeepLStatus = 'checking' | 'missing' | 'disconnected' | 'ready';

let status: ExtensionDeepLStatus = 'checking';
let listening = false;
let missingTimer: ReturnType<typeof setTimeout> | null = null;
const subscribers = new Set<(s: ExtensionDeepLStatus) => void>();

function setStatus(next: ExtensionDeepLStatus) {
  if (next === status) return;
  status = next;
  subscribers.forEach((fn) => fn(next));
}

/** Whether a message is the extension saying it can translate with DeepL */
export function isDeepLFeatureMessage(data: unknown): boolean {
  const d = data as { source?: unknown; type?: unknown; deepl?: unknown } | null;
  return !!d && d.source === EXTENSION_SOURCE && d.type === 'features' && d.deepl === true;
}

/**
 * The status a 'features' message from the extension stands for, or null for any other message. Extensions
 * before 0.3.1 don't say whether they're connected: taken as connected, as they answered
 */
export function statusFromFeatureMessage(data: unknown): ExtensionDeepLStatus | null {
  if (!isDeepLFeatureMessage(data)) return null;
  return (data as { connected?: unknown }).connected === false ? 'disconnected' : 'ready';
}

/** Asks the extension what it can do, and takes it as missing if it doesn't answer in time */
function ping() {
  if (missingTimer) clearTimeout(missingTimer);
  missingTimer = setTimeout(() => {
    missingTimer = null;
    if (status === 'checking') setStatus('missing');
  }, DEEPL_ACK_MS);
  window.postMessage({ source: APP_SOURCE, type: 'ping' }, window.location.origin);
}

/**
 * Starts listening for the extension saying it can do DeepL, and asks it. Called on start-up (App.tsx), so
 * the Editor knows on a click whether to use the extension or open DeepL in a tab (which only a click may do),
 * and Write mode whether it can run on the web
 */
export function watchExtensionDeepL() {
  if (listening || typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
  listening = true;
  window.addEventListener('message', (event: MessageEvent) => {
    if (event.source !== window || event.origin !== window.location.origin) return;
    const next = statusFromFeatureMessage(event.data);
    if (!next) return;
    if (missingTimer) clearTimeout(missingTimer);
    missingTimer = null;
    setStatus(next);
  });
  ping();
}

/** Asks the extension again, e.g. after it was installed (Write mode's Check again) */
export function recheckExtensionDeepL() {
  if (typeof window === 'undefined' || typeof window.postMessage !== 'function') return;
  if (!listening) return watchExtensionDeepL();
  setStatus('checking');
  ping();
}

export function getExtensionDeepLStatus(): ExtensionDeepLStatus {
  return status;
}

/** Calls `fn` with each new status; returns the unsubscribe */
export function subscribeExtensionDeepL(fn: (s: ExtensionDeepLStatus) => void): () => void {
  subscribers.add(fn);
  return () => {
    subscribers.delete(fn);
  };
}

/** Whether the installed extension can translate with DeepL (false until it says so) */
export function hasExtensionDeepL(): boolean {
  return status === 'ready';
}

/**
 * What Write mode shows on the web (LYR-184): DeepL can't load inside the web app, so Write mode runs only
 * once the extension is installed and connected. A test's stand-in DeepL (__fakeDeepL) lets it run too.
 * Elsewhere (the phone app) DeepL loads in a hidden WebView, so there's no lock
 */
export function writeModeLock(isWeb: boolean, s: ExtensionDeepLStatus, hasFakeDeepL = false): ExtensionDeepLStatus | null {
  if (!isWeb || hasFakeDeepL || s === 'ready') return null;
  return s;
}
