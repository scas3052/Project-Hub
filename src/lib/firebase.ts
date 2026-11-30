import { initializeApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore/lite';

const env = import.meta.env;

const options = {
  apiKey: env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  projectId: env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  appId: env.VITE_FIREBASE_APP_ID as string | undefined,
};

/** False until the Firebase web config is supplied (see README). */
export const firebaseConfigured = Boolean(options.apiKey && options.projectId && options.appId);

export const db = firebaseConfigured ? getFirestore(initializeApp(options)) : null;
