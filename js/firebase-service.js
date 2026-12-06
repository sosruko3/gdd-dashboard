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
  get,
  set,
  update,
  remove,
  push,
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

function normalizeArray(value) {
  if (Array.isArray(value)) {
    return value;
  }
  if (value && typeof value === "object") {
    return Object.values(value);
  }
  return [];
}

function normalizeMechanicRecord(mechId, rawRecord) {
  const record = rawRecord && typeof rawRecord === "object" ? rawRecord : {};
  const rawMeta =
    record.metadata && typeof record.metadata === "object"
      ? record.metadata
      : {};

  const tags = normalizeArray(rawMeta.tags)
    .filter((tag) => typeof tag === "string" && tag.trim() !== "")
    .map((tag) => tag.trim());

  const questions = normalizeArray(rawMeta.questions)
    .filter((q) => q && typeof q === "object")
    .map((q) => ({
      ...q,
      tag: typeof q.tag === "string" ? q.tag : "",
      description: typeof q.description === "string" ? q.description : "",
      mediaUrl: typeof q.mediaUrl === "string" ? q.mediaUrl : "",
      options: normalizeArray(q.options).filter(
        (opt) => opt && typeof opt === "object"
      ),
    }));

  const minVotersNum = Number(rawMeta.minVoters);

  return {
    ...record,
    metadata: {
      ...rawMeta,
      id: typeof rawMeta.id === "string" && rawMeta.id ? rawMeta.id : mechId,
      title: typeof rawMeta.title === "string" ? rawMeta.title : mechId,
      description:
        typeof rawMeta.description === "string" ? rawMeta.description : "",
      themeColor:
        typeof rawMeta.themeColor === "string" && rawMeta.themeColor
          ? rawMeta.themeColor
          : "#3b82f6",
      icon:
        typeof rawMeta.icon === "string" && rawMeta.icon ? rawMeta.icon : "🧩",
      tags,
      minVoters:
        Number.isInteger(minVotersNum) && minVotersNum >= 1 ? minVotersNum : 2,
      archived: Boolean(rawMeta.archived),
      createdAt: Number(rawMeta.createdAt) || 0,
      questions,
    },
  };
}

/**
 * Subscribes to `mechanics` in Realtime Database.
 * Normalizes missing arrays dropped by Firebase (tags, questions, options).
 */
export function subscribeMechanics(callback) {
  if (!db) {
    return () => {};
  }
  const mechanicsRef = ref(db, "mechanics");
  return onValue(
    mechanicsRef,
    (snapshot) => {
      const rawMap = snapshot.val() || {};
      const normalized = {};
      for (const [mechId, rawRecord] of Object.entries(rawMap)) {
        normalized[mechId] = normalizeMechanicRecord(mechId, rawRecord);
      }
      callback(normalized);
    },
    (error) => {
      console.error("Error subscribing to mechanics:", error);
    }
  );
}

/**
 * Writes full mechanic metadata to `mechanics/<mechId>/metadata`.
 */
export function saveMechanicMetadata(mechId, metadata) {
  if (!db) {
    return Promise.reject(new Error("Firebase Database is not initialized."));
  }
  return set(ref(db, `mechanics/${mechId}/metadata`), metadata);
}

/**
 * Partially updates mechanic metadata fields without touching questions or votes.
 */
export function updateMechanicInfo(mechId, partialMeta) {
  if (!db) {
    return Promise.reject(new Error("Firebase Database is not initialized."));
  }
  return update(ref(db, `mechanics/${mechId}/metadata`), partialMeta);
}

/**
 * Atomically clears questions and all voting/decision state, returning the mechanic to Draft.
 */
export function clearMechanicQuestions(mechId) {
  if (!db) {
    return Promise.reject(new Error("Firebase Database is not initialized."));
  }
  return update(ref(db, `mechanics/${mechId}`), {
    "metadata/questions": null,
    votes: null,
    finalVotes: null,
    decisions: null,
    comments: null,
    roundState: null,
  });
}

/**
 * Atomically resets all voting/decision state while keeping questions intact.
 */
export function resetMechanicVotes(mechId) {
  if (!db) {
    return Promise.reject(new Error("Firebase Database is not initialized."));
  }
  return update(ref(db, `mechanics/${mechId}`), {
    votes: null,
    finalVotes: null,
    decisions: null,
    comments: null,
    roundState: null,
  });
}

/**
 * Permanently deletes a mechanic node from Firebase Realtime Database.
 */
export function deleteMechanic(mechId) {
  if (!db) {
    return Promise.reject(new Error("Firebase Database is not initialized."));
  }
  return remove(ref(db, `mechanics/${mechId}`));
}

/**
 * Saves a Round 1 multi-select vote for a role on a question.
 */
export function saveRound1Vote(mechId, qId, roleKey, voteObj) {
  if (!db) {
    return Promise.reject(new Error("Firebase Database is not initialized."));
  }
  return set(ref(db, `mechanics/${mechId}/votes/${qId}/${roleKey}`), {
    role: voteObj.role,
    options: voteObj.options || {},
    customText: typeof voteObj.customText === "string" ? voteObj.customText : "",
    updatedAt: Date.now(),
  });
}

/**
 * Removes a role's Round 1 vote entry cleanly when all options are deselected.
 */
export function removeRound1Vote(mechId, qId, roleKey) {
  if (!db) {
    return Promise.reject(new Error("Firebase Database is not initialized."));
  }
  return remove(ref(db, `mechanics/${mechId}/votes/${qId}/${roleKey}`));
}

/**
 * Appends a new comment under a question's comments list.
 */
export function addQuestionComment(mechId, qId, { role, roleKey, text }) {
  if (!db) {
    return Promise.reject(new Error("Firebase Database is not initialized."));
  }
  return push(ref(db, `mechanics/${mechId}/comments/${qId}`), {
    role,
    roleKey,
    text,
    createdAt: Date.now(),
  });
}

/**
 * Deletes a comment by its Firebase push ID.
 */
export function deleteQuestionComment(mechId, qId, commentId) {
  if (!db) {
    return Promise.reject(new Error("Firebase Database is not initialized."));
  }
  return remove(ref(db, `mechanics/${mechId}/comments/${qId}/${commentId}`));
}

/**
 * Saves a single-choice Round 2 final vote directly under finalVotes/<qId>/<roleKey>.
 */
export function saveFinalVote(
  mechId,
  qId,
  roleKey,
  { role, optionId, customText = "" }
) {
  if (!db) {
    return Promise.reject(new Error("Firebase Database is not initialized."));
  }
  return set(ref(db, `mechanics/${mechId}/finalVotes/${qId}/${roleKey}`), {
    role,
    optionId,
    customText: typeof customText === "string" ? customText : "",
    updatedAt: Date.now(),
  });
}

/**
 * Removes a role's Round 2 final vote directly under finalVotes/<qId>/<roleKey>.
 */
export function removeFinalVote(mechId, qId, roleKey) {
  if (!db) {
    return Promise.reject(new Error("Firebase Database is not initialized."));
  }
  return remove(ref(db, `mechanics/${mechId}/finalVotes/${qId}/${roleKey}`));
}

/**
 * Sets or clears a question's roundState directly under roundState/<qId>.
 */
export function setQuestionRoundState(mechId, qId, roundValue) {
  if (!db) {
    return Promise.reject(new Error("Firebase Database is not initialized."));
  }
  const targetRef = ref(db, `mechanics/${mechId}/roundState/${qId}`);
  if (roundValue) {
    return set(targetRef, roundValue);
  }
  return remove(targetRef);
}

/**
 * Locks/finalizes a question by writing directly to decisions/<qId>.
 */
export function saveDecision(mechId, qId, decisionObj) {
  if (!db) {
    return Promise.reject(new Error("Firebase Database is not initialized."));
  }
  return set(ref(db, `mechanics/${mechId}/decisions/${qId}`), {
    ...decisionObj,
    lockedAt: Date.now(),
  });
}

/**
 * Unlocks a finalized question cleanly via direct child-ref deletes (non-admin safe),
 * returning it to Round 1 with existing Round 1 votes intact.
 */
export function unlockQuestion(mechId, qId) {
  if (!db) {
    return Promise.reject(new Error("Firebase Database is not initialized."));
  }
  return Promise.all([
    remove(ref(db, `mechanics/${mechId}/decisions/${qId}`)),
    remove(ref(db, `mechanics/${mechId}/roundState/${qId}`)),
    remove(ref(db, `mechanics/${mechId}/finalVotes/${qId}`)),
  ]);
}

/**
 * Batch-executes End Round 1 transitions using direct child-ref writes (non-admin safe).
 */
export function endRound1Batch(mechId, { toFinalize = [], toRound2 = [] }) {
  if (!db) {
    return Promise.reject(new Error("Firebase Database is not initialized."));
  }
  const ops = [];
  for (const item of toFinalize) {
    if (item && item.qId && item.decision) {
      ops.push(saveDecision(mechId, item.qId, item.decision));
    }
  }
  for (const qId of toRound2) {
    if (qId) {
      ops.push(setQuestionRoundState(mechId, qId, "round2"));
    }
  }
  return Promise.all(ops);
}

/**
 * Subscribes to `claimedRoles` in Firebase Realtime Database.
 */
export function subscribeClaimedRoles(callback) {
  if (!db) {
    return () => {};
  }
  const claimsRef = ref(db, "claimedRoles");
  return onValue(
    claimsRef,
    (snapshot) => {
      callback(snapshot.val() || {});
    },
    (error) => {
      console.error("Error subscribing to claimedRoles:", error);
    }
  );
}

/**
 * Claims a role slot under `claimedRoles/<roleKey>` for this browser's clientId.
 */
export function claimRoleSlot(roleKey, { role, clientId }) {
  if (!db || !roleKey) {
    return Promise.resolve();
  }
  return set(ref(db, `claimedRoles/${roleKey}`), {
    role,
    clientId,
    updatedAt: Date.now(),
  });
}

/**
 * Releases a claimed role slot under `claimedRoles/<roleKey>`.
 */
export function releaseRoleSlot(roleKey) {
  if (!db || !roleKey) {
    return Promise.resolve();
  }
  return remove(ref(db, `claimedRoles/${roleKey}`));
}

/**
 * Clears all active role slot claims (Admin action inside Manage Roles).
 */
export function clearAllRoleClaims() {
  if (!db) {
    return Promise.reject(new Error("Firebase Database is not initialized."));
  }
  return remove(ref(db, "claimedRoles"));
}

/**
 * Fetches a full read-only snapshot of the Firebase Realtime Database for backup.
 */
export async function fetchFullDatabaseSnapshot() {
  if (!db) {
    throw new Error("Firebase Database is not initialized.");
  }
  const snap = await get(ref(db, "/"));
  return snap.val() || {};
}

/**
 * Admin-only atomic update for in-place question editing:
 * - Saves updated metadata/questions and stamps metadata/questionsUpdatedAt
 * - Removes orphaned votes/finalVotes/decisions/comments/roundState for deleted question IDs
 * - Keeps finalized standard decision texts synced when an option's wording was edited
 */
export function saveEditedQuestions(
  mechId,
  updatedQuestions,
  deletedQuestionIds = [],
  syncedDecisions = {}
) {
  if (!db) {
    return Promise.reject(new Error("Firebase Database is not initialized."));
  }

  const updates = {
    "metadata/questions": updatedQuestions,
    "metadata/questionsUpdatedAt": Date.now(),
  };

  for (const qId of deletedQuestionIds) {
    if (!qId) continue;
    updates[`votes/${qId}`] = null;
    updates[`finalVotes/${qId}`] = null;
    updates[`decisions/${qId}`] = null;
    updates[`comments/${qId}`] = null;
    updates[`roundState/${qId}`] = null;
  }

  if (syncedDecisions && typeof syncedDecisions === "object") {
    for (const [qId, newDecisionText] of Object.entries(syncedDecisions)) {
      if (!qId || typeof newDecisionText !== "string") continue;
      updates[`decisions/${qId}/text`] = newDecisionText;
    }
  }

  return update(ref(db, `mechanics/${mechId}`), updates);
}
