import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, type Auth } from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';
import { getMessaging, isSupported, type Messaging } from 'firebase/messaging';

export interface FirebaseBundle {
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
  googleProvider: GoogleAuthProvider;
}

let cachedBundle: FirebaseBundle | null | undefined;

export function isFirebaseConfigured(): boolean {
  return Boolean(
    import.meta.env.VITE_FIREBASE_API_KEY &&
      import.meta.env.VITE_FIREBASE_PROJECT_ID &&
      import.meta.env.VITE_FIREBASE_APP_ID
  );
}

export function getFirebaseBundle(): FirebaseBundle | null {
  if (cachedBundle !== undefined) return cachedBundle;
  if (!isFirebaseConfigured()) {
    cachedBundle = null;
    return null;
  }

  try {
    const config = {
      apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
      authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
      projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
      storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
      messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
      appId: import.meta.env.VITE_FIREBASE_APP_ID,
    };

    const app = getApps().length > 0 ? getApps()[0] : initializeApp(config);
    const auth = getAuth(app);
    const db = getFirestore(app);
    const googleProvider = new GoogleAuthProvider();

    cachedBundle = { app, auth, db, googleProvider };
    return cachedBundle;
  } catch {
    cachedBundle = null;
    return null;
  }
}

export async function getFirebaseMessagingSafe(): Promise<Messaging | null> {
  const bundle = getFirebaseBundle();
  if (!bundle) return null;
  try {
    const supported = await isSupported();
    if (!supported) return null;
    return getMessaging(bundle.app);
  } catch {
    return null;
  }
}
