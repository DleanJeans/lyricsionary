import { googleWebClientId } from './firebaseConfig';

/**
 * Google Drive access tokens on the web (LYR-219), from Google Identity Services' token client. A token lasts
 * about an hour and can only be asked for again from a click (Google opens a small window that closes by
 * itself once Drive is allowed), so background work goes without one and Settings shows "Allow Drive".
 */

const GIS_URL = 'https://accounts.google.com/gsi/client';
const STORE_KEY = 'lyricsionary-drive-token';
/** A token this close to running out counts as gone */
const MARGIN_MS = 60_000;

interface Held {
  token: string;
  expiresAt: number;
  scopes: string[];
}

interface TokenResponse {
  access_token?: string;
  expires_in?: number | string;
  scope?: string;
  error?: string;
}

interface TokenClient {
  requestAccessToken: (overrides?: { prompt?: string }) => void;
}

declare global {
  interface Window {
    google?: { accounts?: { oauth2?: { initTokenClient: (config: Record<string, unknown>) => TokenClient } } };
  }
}

let held: Held | null = null;
let gisPromise: Promise<void> | null = null;

function readHeld(): Held | null {
  if (held) return held;
  try {
    const json = sessionStorage.getItem(STORE_KEY);
    held = json ? (JSON.parse(json) as Held) : null;
  } catch {
    held = null;
  }
  return held;
}

function keep(next: Held | null) {
  held = next;
  try {
    if (next) sessionStorage.setItem(STORE_KEY, JSON.stringify(next));
    else sessionStorage.removeItem(STORE_KEY);
  } catch {
    // Private mode: the token stays in memory
  }
}

/** Loads Google's script ahead, so a click's ask opens its window at once (a window opened after a wait is blocked) */
export function prepareDriveAuth(): Promise<void> {
  if (typeof document === 'undefined') return Promise.resolve();
  gisPromise ??= new Promise<void>((resolve, reject) => {
    if (window.google?.accounts?.oauth2) return resolve();
    const script = document.createElement('script');
    script.src = GIS_URL;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gisPromise = null;
      reject(new Error("Google's sign-in script didn't load"));
    };
    document.head.appendChild(script);
  });
  return gisPromise;
}

export const canUseDrive = () => (googleWebClientId as string) !== '';

const covers = (h: Held | null, scopes: string[]) => !!h && h.expiresAt - MARGIN_MS > Date.now() && scopes.every((s) => h.scopes.includes(s));

export async function driveToken(scopes: string[], { interactive = false, email }: { interactive?: boolean; email?: string | null } = {}): Promise<string | null> {
  const current = readHeld();
  if (covers(current, scopes)) return current!.token;
  if (!interactive) return null;
  await prepareDriveAuth();
  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2) return null;
  return new Promise<string | null>((resolve) => {
    const client = oauth2.initTokenClient({
      client_id: googleWebClientId,
      scope: scopes.join(' '),
      include_granted_scopes: true,
      ...(email ? { login_hint: email } : {}),
      callback: (response: TokenResponse) => {
        if (!response.access_token || response.error) return resolve(null);
        const granted = (response.scope ?? '').split(' ').filter(Boolean);
        keep({ token: response.access_token, expiresAt: Date.now() + Number(response.expires_in ?? 3600) * 1000, scopes: granted });
        resolve(scopes.every((s) => granted.includes(s)) ? response.access_token : null);
      },
      error_callback: () => resolve(null),
    });
    client.requestAccessToken({ prompt: '' });
  });
}

export async function forgetDriveToken(token: string): Promise<void> {
  if (readHeld()?.token === token) keep(null);
}
