import { getApp, getApps, initializeApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';
import { firebaseConfig } from './firebaseConfig';

export const firebaseApp = () => (getApps().length > 0 ? getApp() : initializeApp(firebaseConfig));

export const firestore = () => getFirestore(firebaseApp());
