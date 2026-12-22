import AsyncStorage from '@react-native-async-storage/async-storage';
import { TurboModuleRegistry } from 'react-native';
import { getAuth, GoogleAuthProvider, initializeAuth, onAuthStateChanged, signInWithCredential, signOut, type Auth, type Persistence, type User } from 'firebase/auth';
import { firebaseApp } from './firebase';
import { googleWebClientId } from './firebaseConfig';

export type CloudUser = Pick<User, 'uid' | 'displayName' | 'email' | 'photoURL'>;

// An APK from before Google sign-in has no native module for it, and the library throws on import
// without it, so it's loaded only when the module is there
const hasNativeModule = TurboModuleRegistry.get('RNGoogleSignin') != null;

/** Whether this build can sign in to Google: the APK has the native module and the client ID is set */
export const canSignIn = hasNativeModule && googleWebClientId !== '';

type GoogleSigninModule = typeof import('@react-native-google-signin/google-signin');
let signinModule: GoogleSigninModule | null = null;
function googleSignin(): GoogleSigninModule {
  if (!signinModule) {
    signinModule = require('@react-native-google-signin/google-signin') as GoogleSigninModule;
    // The web client ID is what makes Google hand back an ID token for Firebase
    signinModule.GoogleSignin.configure({ webClientId: googleWebClientId });
  }
  return signinModule;
}

/** The Google sign-in module, for Drive access (LYR-219); null in a build that has none */
export function googleSigninIfAny(): GoogleSigninModule | null {
  return canSignIn ? googleSignin() : null;
}

let authInstance: Auth | null = null;
function auth(): Auth {
  if (authInstance) return authInstance;
  // Keeps the sign-in across app restarts; firebase/auth's React Native build has this, its types don't
  const { getReactNativePersistence } = require('firebase/auth') as { getReactNativePersistence: (storage: typeof AsyncStorage) => Persistence };
  try {
    authInstance = initializeAuth(firebaseApp(), { persistence: getReactNativePersistence(AsyncStorage) });
  } catch {
    // Already initialized, e.g. after a fast refresh
    authInstance = getAuth(firebaseApp());
  }
  return authInstance;
}

export async function signInWithGoogle(): Promise<CloudUser> {
  if (!canSignIn) throw new Error('Google sign-in comes with the next app update');
  const { GoogleSignin, isSuccessResponse } = googleSignin();
  await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
  const response = await GoogleSignin.signIn();
  if (!isSuccessResponse(response)) throw new Error('popup-closed');
  const idToken = response.data.idToken;
  if (!idToken) throw new Error("Google didn't return a sign-in token");
  return (await signInWithCredential(auth(), GoogleAuthProvider.credential(idToken))).user;
}

export async function signOutCloud(): Promise<void> {
  if (!canSignIn) return;
  await signOut(auth());
  try {
    await googleSignin().GoogleSignin.signOut();
  } catch {
    // Signed out of Firebase is what matters
  }
}

export function onCloudUser(callback: (user: CloudUser | null) => void): () => void {
  if (!canSignIn) {
    callback(null);
    return () => {};
  }
  return onAuthStateChanged(auth(), callback);
}
