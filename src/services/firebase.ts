import { getApp, getApps, initializeApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';
import { firebaseConfig } from './firebaseConfig';
import { openProfileNow } from './profiles/openProfile';
import { MAIN_PROFILE } from './profiles/types';

/**
 * Each profile signs in on its own (LYR-602): an added one has a Firebase app of its own name, whose sign-in Firebase
 * keeps apart. The first profile's is the default app, as it always was
 */
export function firebaseAppOf(profile: string) {
  if (profile === MAIN_PROFILE) return getApps().some((app) => app.name === '[DEFAULT]') ? getApp() : initializeApp(firebaseConfig);
  const name = `profile-${profile}`;
  return getApps().find((app) => app.name === name) ?? initializeApp(firebaseConfig, name);
}

export const firebaseApp = () => firebaseAppOf(openProfileNow());

export const firestore = () => getFirestore(firebaseApp());
