import { googleWebClientId } from './firebaseConfig';
import { isOtherProfilesEmail } from './profiles/accounts';
import { openProfileNow } from './profiles/openProfile';
import { MAIN_PROFILE } from './profiles/types';

/**
 * Google Drive access tokens on the web (LYR-219), from Google Identity Services' token client. A token lasts
 * about an hour and can only be asked for again from a click (Google opens a small window that closes by
 * itself once Drive is allowed), so background work goes without one and Settings shows "Allow Drive".
 */

const GIS_URL = 'https://accounts.google.com/gsi/client';
/** Each profile's own (LYR-602): a token opens its account's Drive */
const storeKey = () => (openProfileNow() === MAIN_PROFILE ? 'lyricsionary-drive-token' : `lyricsionary-drive-token--${openProfileNow()}`);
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
    const json = sessionStorage.getItem(storeKey());
    held = json ? (JSON.parse(json) as Held) : null;
  } catch {
    held = null;
  }
  return held;
}

function keep(next: Held | null) {
  held = next;
  try {
    if (next) sessionStorage.setItem(storeKey(), JSON.stringify(next));
    else sessionStorage.removeItem(storeKey());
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

/** Whose Drive a token opens; null when Google doesn't say */
async function emailOf(token: string): Promise<string | null> {
  try {
    const response = await fetch('https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)', { headers: { Authorization: `Bearer ${token}` } });
    return response.ok ? (((await response.json()) as { user?: { emailAddress?: string } }).user?.emailAddress ?? null) : null;
  } catch {
    return null;
  }
}

/**
 * Google's window lets any account be picked, so an added profile only takes its own account's Drive (LYR-602). The
 * first profile takes any but another profile's
 */
async function mayUseDriveOf(token: string, email: string | null | undefined): Promise<boolean> {
  const picked = await emailOf(token);
  if (openProfileNow() !== MAIN_PROFILE) return !!picked && !!email && picked.toLowerCase() === email.toLowerCase();
  return !picked || !(await isOtherProfilesEmail(picked).catch(() => false));
}

export async function driveToken(scopes: string[], { interactive = false, email }: { interactive?: boolean; email?: string | null } = {}): Promise<string | null> {
  const current = readHeld();
  if (covers(current, scopes)) return current!.token;
  if (!interactive) return null;
  await prepareDriveAuth();
  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2) return null;
  const next = await new Promise<Held | null>((resolve) => {
    const client = oauth2.initTokenClient({
      client_id: googleWebClientId,
      scope: scopes.join(' '),
      include_granted_scopes: true,
      ...(email ? { login_hint: email } : {}),
      callback: (response: TokenResponse) => {
        if (!response.access_token || response.error) return resolve(null);
        const granted = (response.scope ?? '').split(' ').filter(Boolean);
        resolve({ token: response.access_token, expiresAt: Date.now() + Number(response.expires_in ?? 3600) * 1000, scopes: granted });
      },
      error_callback: () => resolve(null),
    });
    client.requestAccessToken({ prompt: '' });
  });
  if (!next || !(await mayUseDriveOf(next.token, email))) return null;
  keep(next);
  return scopes.every((s) => next.scopes.includes(s)) ? next.token : null;
}

export async function forgetDriveToken(token: string): Promise<void> {
  if (readHeld()?.token === token) keep(null);
}
