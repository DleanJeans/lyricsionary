import { googleSigninIfAny } from './cloudAuth';

/**
 * Google Drive access tokens on the phone (LYR-219), from the Google sign-in module already in the APK: it adds
 * Drive's scopes to the signed-in Google account (Google asks once) and hands out fresh tokens after that.
 * An APK whose module can't add scopes gets no token, and books just stay on the device. Web: driveAuth.web.ts.
 */

/** Whether this build can ask Google for Drive access */
export function canUseDrive(): boolean {
  const module = googleSigninIfAny();
  return !!module && typeof module.GoogleSignin.addScopes === 'function' && typeof module.GoogleSignin.getTokens === 'function';
}

/** Nothing to load ahead on the phone */
export async function prepareDriveAuth(): Promise<void> {}

/**
 * An access token with these scopes, or null. Without `interactive`, it doesn't show Google's Allow screen: a
 * scope not allowed yet gives null, for the caller to show "Allow Drive".
 */
export async function driveToken(scopes: string[], { interactive = false }: { interactive?: boolean; email?: string | null } = {}): Promise<string | null> {
  const module = googleSigninIfAny();
  if (!module || !canUseDrive()) return null;
  const { GoogleSignin } = module;
  let user = GoogleSignin.getCurrentUser();
  if (!user) {
    const silent = await GoogleSignin.signInSilently().catch(() => null);
    user = silent?.type === 'success' ? silent.data : null;
  }
  if (!user) return null;
  const missing = scopes.filter((s) => !(user.scopes ?? []).includes(s));
  if (missing.length > 0) {
    if (!interactive) return null;
    const added = await GoogleSignin.addScopes({ scopes: missing });
    if (!added || added.type !== 'success') return null;
  }
  return (await GoogleSignin.getTokens()).accessToken;
}

/** Drops a token Drive turned down, so the next one is fresh */
export async function forgetDriveToken(token: string): Promise<void> {
  await googleSigninIfAny()?.GoogleSignin.clearCachedAccessToken(token).catch(() => {});
}
