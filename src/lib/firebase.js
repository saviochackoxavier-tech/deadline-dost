/**
 * Firebase configuration and the lazy entry point to the SDK.
 *
 * Nothing here imports `firebase/*` at module scope: the SDK lives in
 * `firebaseServices.js` and is fetched with a dynamic import the first time it
 * is actually needed. Guests therefore load exactly the bytes they always did,
 * and the app still works with no credentials at all.
 */
export const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY ?? '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ?? '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID ?? '',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET ?? '',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID ?? '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID ?? '',
};

/** True only when enough of the config is present to actually talk to Firebase. */
export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.authDomain && firebaseConfig.projectId,
);

let services = null;
let pending = null;

/** Already-loaded handles, or null before the first load finishes. */
export function currentServices() {
  return services;
}

/** Load (once) and return { app, auth, db, googleProvider }, or null when unconfigured. */
export async function loadFirebase() {
  if (!isFirebaseConfigured) return null;
  if (services) return services;

  if (!pending) {
    pending = import('./firebaseServices.js')
      .then((module) => {
        services = module.createServices(firebaseConfig);
        return services;
      })
      .catch((error) => {
        // Let a later attempt retry instead of caching the failure forever.
        pending = null;
        throw error;
      });
  }

  return pending;
}

/** Open the Google popup. Throws the raw Firebase error for the caller to describe. */
export async function signInWithGoogleAccount() {
  const loaded = await loadFirebase();
  if (!loaded) return { supported: false };
  const { signInWithPopup } = await import('firebase/auth');
  await signInWithPopup(loaded.auth, loaded.googleProvider);
  return { supported: true };
}

export async function signOutGoogleAccount() {
  const loaded = await loadFirebase();
  if (!loaded) return;
  const { signOut } = await import('firebase/auth');
  await signOut(loaded.auth);
}

/**
 * Observe the Google session. Resolves to an unsubscribe function; resolves to
 * a no-op when the build has no credentials.
 */
export async function watchAuth(onUser, onError) {
  const loaded = await loadFirebase();
  if (!loaded) return () => {};
  const { onAuthStateChanged } = await import('firebase/auth');
  return onAuthStateChanged(loaded.auth, onUser, onError);
}

/**
 * Turn a Firebase error into copy a student can act on.
 * Used for both sign-in failures and sync failures.
 */
export function describeFirebaseError(error) {
  const code = String(error?.code ?? '').toLowerCase();

  if (code.includes('popup-blocked')) {
    return 'Your browser blocked the sign-in popup. Allow popups for this site, then try again.';
  }
  if (code.includes('popup-closed-by-user') || code.includes('cancelled-popup-request')) {
    return 'Sign-in was cancelled before it finished.';
  }
  if (code.includes('network-request-failed') || code.includes('unavailable')) {
    return 'No network connection right now. Your missions are still saved on this device.';
  }
  if (code.includes('unauthorized-domain')) {
    return 'Google sign-in is not allowed from this domain yet. Add it under Firebase → Authentication → Authorized domains.';
  }
  if (code.includes('operation-not-allowed')) {
    return 'Google sign-in is disabled in Firebase. Enable the Google provider under Authentication → Sign-in method.';
  }
  if (code.includes('permission-denied')) {
    return 'This account cannot read its cloud missions. Check the Firestore security rules for users/{uid}/missions.';
  }
  if (code.includes('failed-precondition') || code.includes('not-found')) {
    return 'Cloud Firestore is not set up for this project yet. Create the database in the Firebase console.';
  }
  if (code.includes('invalid-api-key') || code.includes('api-key-not-valid')) {
    return 'The Firebase API key in this build is not valid. Check the VITE_FIREBASE_* environment variables.';
  }
  if (code.includes('too-many-requests')) {
    return 'Too many attempts. Wait a moment, then try again.';
  }
  return 'Could not reach cloud sync. Your missions are still saved on this device.';
}
