import { APP_SOURCE, EXTENSION_SOURCE } from './extensionImport';

/** Whether a message is the extension saying it got request `id` */
export function isExtensionAck(data: unknown, type: string, id: string): boolean {
  const d = data as { source?: unknown; type?: unknown; id?: unknown } | null;
  return !!d && d.source === EXTENSION_SOURCE && d.type === type && d.id === id;
}

interface ExtensionRequest<T> {
  /** What to ask, without the source and id */
  message: { type: string; [key: string]: unknown };
  ackType: string;
  /** The answer in a message for request `id`, or null for any other message */
  read: (data: unknown, id: string) => T | null;
  /** How long the extension has to say it got the request before it's taken as not installed */
  ackMs: number;
  /** How long the answer may take in all, and what counts as the answer after that */
  timeoutMs: number;
  onTimeout: T;
}

/** Asks the browser extension something (web). Resolves with its answer, or null when it isn't there to answer */
export function requestFromExtension<T>({ message, ackType, read, ackMs, timeoutMs, onTimeout }: ExtensionRequest<T>): Promise<T | null> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined') return resolve(null);
    const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    let acked = false;
    const finish = (value: T | null) => {
      clearTimeout(ackTimer);
      clearTimeout(doneTimer);
      window.removeEventListener('message', onMessage);
      resolve(value);
    };
    const onMessage = (event: MessageEvent) => {
      if (event.source !== window || event.origin !== window.location.origin) return;
      if (isExtensionAck(event.data, ackType, id)) acked = true;
      const answer = read(event.data, id);
      if (answer !== null) finish(answer);
    };
    const ackTimer = setTimeout(() => {
      if (!acked) finish(null);
    }, ackMs);
    const doneTimer = setTimeout(() => finish(onTimeout), timeoutMs);
    window.addEventListener('message', onMessage);
    window.postMessage({ source: APP_SOURCE, id, ...message }, window.location.origin);
  });
}
