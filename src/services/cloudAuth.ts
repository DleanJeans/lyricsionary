import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { Platform, TurboModuleRegistry } from 'react-native';
import { getAuth, GoogleAuthProvider, initializeAuth, onAuthStateChanged, signInWithCredential, signOut, type Auth, type Persistence, type User } from 'firebase/auth';
import { firebaseApp } from './firebase';
import { googleWebClientId } from './firebaseConfig';

export type CloudUser = Pick<User, 'uid' | 'displayName' | 'email' | 'photoURL'>;

// An APK from before Google sign-in has no native module for it, and the library throws on import
// without it, so it's loaded only when the module is there
const hasNativeModule = TurboModuleRegistry.get('RNGoogleSignin') != null;

// An iPhone build also needs the iOS client in GoogleService-Info.plist; app.config.js says whether it had one
const hasPlatformClient = Platform.OS !== 'ios' || Constants.expoConfig?.extra?.iosGoogleSignIn === true;

/** Whether this build can sign in to Google: it has the native module and the client IDs are set */
export const canSignIn = hasNativeModule && hasPlatformClient && googleWebClientId !== '';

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
  // The Google module has one account for the whole app. Another profile's still in it would be taken again without
  // asking (LYR-602), so it's let go of, and Google asks which account
  GoogleSignin.configure({ webClientId: googleWebClientId });
  if (GoogleSignin.getCurrentUser()) await GoogleSignin.signOut().catch(() => null);
  const response = await GoogleSignin.signIn();
  if (!isSuccessResponse(response)) throw new Error('popup-closed');
  const idToken = response.data.idToken;
  if (!idToken) throw new Error("Google didn't return a sign-in token");
  return (await signInWithCredential(auth(), GoogleAuthProvider.credential(idToken))).user;
}

export async function signOutCloud(): Promise<void> {
  if (!canSignIn) return;
  const email = auth().currentUser?.email;
  await signOut(auth());
  try {
    const { GoogleSignin } = googleSignin();
    // Not when it holds another profile's account (LYR-602), whose Drive access would go with it
    const held = GoogleSignin.getCurrentUser()?.user.email;
    if (!held || !email || held.toLowerCase() === email.toLowerCase()) await GoogleSignin.signOut();
  } catch {
    // Signed out of Firebase is what matters
  }
}

/** Forgets the sign-in of a profile that's being removed: on the phone it goes with the profile's storage. Web: cloudAuth.web.ts */
export async function signOutProfile(_profile: string): Promise<void> {}

export function onCloudUser(callback: (user: CloudUser | null) => void): () => void {
  if (!canSignIn) {
    callback(null);
    return () => {};
  }
  return onAuthStateChanged(auth(), callback);
}
