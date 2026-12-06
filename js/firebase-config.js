/**
 * Firebase Web App configuration.
 * Replace the PASTE_YOUR_* placeholder values with your Firebase project's
 * credentials from Firebase Console -> Project Settings -> Your apps.
 */
export const firebaseConfig = {
  apiKey: "AIzaSyD8MkAgAevMoNjtuqbxWYpjDiiHk9kRN9c",
  authDomain: "gdd-dashboard-44fca.firebaseapp.com",
  databaseURL: "https://gdd-dashboard-44fca-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "gdd-dashboard-44fca",
  storageBucket: "gdd-dashboard-44fca.firebasestorage.app",
  messagingSenderId: "863949058377",
  appId: "1:863949058377:web:d9142e28509bab77f1ea98",
};

/**
 * Returns true only when required Firebase config values are populated
 * and no longer contain PASTE_ placeholders.
 */
export function isFirebaseConfigured() {
  const { apiKey, databaseURL } = firebaseConfig;
  return (
    typeof apiKey === "string" &&
    apiKey.trim().length > 0 &&
    !apiKey.startsWith("PASTE_") &&
    typeof databaseURL === "string" &&
    databaseURL.trim().length > 0 &&
    !databaseURL.startsWith("PASTE_")
  );
}
