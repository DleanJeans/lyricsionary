import { APP_SOURCE } from './extensionImport';

/**
 * Web only: asks the browser extension to read the lyrics by itself in the tab about to be opened on this
 * lyrics search, or on a lyrics page reached from it. Without the extension, nothing happens
 */
export function askExtensionToRead(url: string) {
  if (typeof window === 'undefined') return;
  window.postMessage({ source: APP_SOURCE, type: 'auto-read', url }, window.location.origin);
}
