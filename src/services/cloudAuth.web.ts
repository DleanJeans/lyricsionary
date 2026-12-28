import { getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { firebaseApp, firebaseAppOf } from './firebase';

export type CloudUser = Pick<User, 'uid' | 'displayName' | 'email' | 'photoURL'>;

const auth = () => getAuth(firebaseApp());

/** Whether this build can sign in to Google */
export const canSignIn = true;

export async function signInWithGoogle(): Promise<CloudUser> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  return (await signInWithPopup(auth(), provider)).user;
}

export const signOutCloud = () => signOut(auth());

/** Forgets the sign-in of a profile that's being removed (LYR-602) */
export const signOutProfile = (profile: string): Promise<void> => signOut(getAuth(firebaseAppOf(profile)));

export const onCloudUser = (callback: (user: CloudUser | null) => void) => onAuthStateChanged(auth(), callback);
