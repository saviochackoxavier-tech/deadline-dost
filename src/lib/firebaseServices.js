import { browserLocalPersistence, getAuth, GoogleAuthProvider, setPersistence } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getApp, getApps, initializeApp } from 'firebase/app';

/**
 * The only module that imports the Firebase SDK.
 *
 * `firebase.js` loads this dynamically and only when credentials exist, so a
 * guest (or a build without VITE_FIREBASE_* variables) never downloads the SDK.
 */
export function createServices(config) {
  const app = getApps().length > 0 ? getApp() : initializeApp(config);
  const auth = getAuth(app);

  // Keep the Google session across reloads. Explicit rather than implicit so a
  // future SDK default change cannot downgrade it to session-only.
  setPersistence(auth, browserLocalPersistence).catch(() => {
    // Persistence is a preference: a blocked storage backend must not stop the
    // app from booting.
  });

  const googleProvider = new GoogleAuthProvider();
  googleProvider.setCustomParameters({ prompt: 'select_account' });

  return { app, auth, db: getFirestore(app), googleProvider };
}
