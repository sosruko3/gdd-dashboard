import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import {
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import {
  getDatabase,
  ref,
  onValue,
  set,
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-database.js";
import { firebaseConfig, isFirebaseConfigured } from "./firebase-config.js";

let app = null;
let auth = null;
let db = null;

/**
 * Initializes the Firebase App, Auth, and Realtime Database instances.
 * Returns { ok: true } on success, or { ok: false, reason } if unconfigured/failed.
 */
export function initFirebase() {
  if (!isFirebaseConfigured()) {
    return {
      ok: false,
      reason:
        "Firebase is not configured yet. Update js/firebase-config.js with your project credentials.",
    };
  }

  try {
    if (!app) {
      app = initializeApp(firebaseConfig);
      auth = getAuth(app);
      db = getDatabase(app);
    }
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      reason: error?.message || "Failed to initialize Firebase.",
    };
  }
}

/**
 * Subscribes to Firebase Authentication state changes.
 */
export function subscribeAuth(callback) {
  if (!auth) {
    return () => {};
  }
  return onAuthStateChanged(auth, callback);
}

/**
 * Signs an admin in with email and password.
 */
export function loginAdmin(email, password) {
  if (!auth) {
    return Promise.reject(new Error("Firebase Auth is not initialized."));
  }
  return signInWithEmailAndPassword(auth, email, password);
}

/**
 * Signs the current admin out.
 */
export function logoutAdmin() {
  if (!auth) {
    return Promise.resolve();
  }
  return signOut(auth);
}

/**
 * Subscribes to Firebase Realtime Database `.info/connected` status.
 */
export function subscribeConnection(callback) {
  if (!db) {
    return () => {};
  }
  const connectedRef = ref(db, ".info/connected");
  return onValue(connectedRef, (snapshot) => {
    callback(Boolean(snapshot.val()));
  });
}

/**
 * Subscribes to `settings/roles` in Realtime Database.
 * Invokes callback(rolesArrayOrNull, existsInDbBoolean).
 */
export function subscribeRoles(callback) {
  if (!db) {
    return () => {};
  }
  const rolesRef = ref(db, "settings/roles");
  return onValue(
    rolesRef,
    (snapshot) => {
      const exists = snapshot.exists();
      const rawValue = snapshot.val();
      const roles = Array.isArray(rawValue)
        ? rawValue.filter((item) => typeof item === "string" && item.trim() !== "")
        : null;
      callback(roles, exists);
    },
    (error) => {
      console.error("Error subscribing to settings/roles:", error);
    }
  );
}

/**
 * Saves the team roles array to `settings/roles`.
 */
export function saveRoles(roles) {
  if (!db) {
    return Promise.reject(new Error("Firebase Database is not initialized."));
  }
  return set(ref(db, "settings/roles"), roles);
}
