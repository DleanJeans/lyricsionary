import type { User } from 'firebase/auth';

export type CloudUser = Pick<User, 'uid' | 'displayName' | 'email' | 'photoURL'>;

// Google sign-in on Android needs a native module, which comes with the next APK. Until then the phone
// keeps using Export / Import all data, and the sidebar says sign-in is on the way.
export const canSignIn = false;

export async function signInWithGoogle(): Promise<CloudUser> {
  throw new Error('Google sign-in comes with the next app update');
}

export const signOutCloud = async () => {};

export const onCloudUser = (callback: (user: CloudUser | null) => void) => {
  callback(null);
  return () => {};
};
