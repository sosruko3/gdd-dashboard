import {
  DEFAULT_ROLES,
  state,
  subscribeState,
  setState,
  applyTheme,
  applyLanguage,
} from "./state.js";
import { t } from "./i18n.js";
import {
  initFirebase,
  subscribeAuth,
  subscribeConnection,
  subscribeRoles,
  subscribeMechanics,
  subscribeClaimedRoles,
  claimRoleSlot,
  saveRoles,
} from "./firebase-service.js";
import { roleToKey } from "./utils/json-validator.js";
import { getRolesUsedInMechanics } from "./utils/conflict-utils.js";
import { initRouter } from "./router.js";
import { renderHeader } from "./ui/header.js";
import { renderHomeView } from "./ui/home-view.js";
import {
  renderMechanicView,
  unmountMechanicView,
} from "./ui/mechanic-view.js";
import { showToast } from "./ui/toast.js";

let rolesSnapshotReceived = false;
let claimedRolesLoaded = false;
let hasAttemptedBootClaim = false;
let isSeedingRoles = false;
let lastHeaderSignature = null;

function getHeaderSignature() {
  const usedRoleKeys = [...getRolesUsedInMechanics(state.mechanics)].sort();
  return JSON.stringify({
    firebaseReady: state.firebaseReady,
    adminUid: state.adminUser?.uid || null,
    adminEmail: state.adminUser?.email || null,
    roles: state.roles,
    selectedRole: state.selectedRole,
    theme: state.theme,
    lang: state.lang,
    claimedRoles: state.claimedRoles,
    usedRoleKeys,
  });
}

function renderActiveView() {
  const mainEl = document.getElementById("app-main");
  if (!mainEl) {
    return;
  }

  if (state.route?.view === "mechanic") {
    let mechContainer = mainEl.querySelector('.container[data-view="mechanic"]');
    if (!mechContainer) {
      mechContainer = document.createElement("div");
      mechContainer.className = "container";
      mechContainer.setAttribute("data-view", "mechanic");
      mainEl.replaceChildren(mechContainer);
    }
    renderMechanicView(mechContainer, state.route.id ?? "");
    return;
  }

  // Leaving mechanic route: unmount mechanic view tracking cleanly
  unmountMechanicView();

  // Keep the Home container in place so typing in #home-search-input never loses focus
  let homeContainer = mainEl.querySelector('.container[data-view="home"]');
  if (!homeContainer) {
    homeContainer = document.createElement("div");
    homeContainer.className = "container";
    homeContainer.setAttribute("data-view", "home");
    mainEl.replaceChildren(homeContainer);
  }
  renderHomeView(homeContainer);
}

function renderApp() {
  const nextHeaderSig = getHeaderSignature();
  if (nextHeaderSig !== lastHeaderSignature) {
    lastHeaderSignature = nextHeaderSig;
    renderHeader();
  }
  renderActiveView();
}

async function maybeSeedDefaultRoles() {
  if (
    !state.firebaseReady ||
    !state.adminUser ||
    !rolesSnapshotReceived ||
    state.rolesSeededInDb ||
    isSeedingRoles
  ) {
    return;
  }

  isSeedingRoles = true;
  try {
    await saveRoles(DEFAULT_ROLES);
    setState({ roles: [...DEFAULT_ROLES], rolesSeededInDb: true });
    showToast(t("defaultRolesSavedToast"), "success");
  } catch (error) {
    console.error("Failed to seed default roles:", error);
    showToast(t("defaultRolesSaveErrorToast"), "error");
  } finally {
    isSeedingRoles = false;
  }
}

function maybeAutoClaimSavedRole() {
  if (hasAttemptedBootClaim || !state.firebaseReady || !claimedRolesLoaded) {
    return;
  }

  hasAttemptedBootClaim = true;
  if (!state.selectedRole) {
    return;
  }

  const roleKey = roleToKey(state.selectedRole);
  if (!roleKey) return;

  // Claim quietly ONLY if currently unclaimed (never silently overwrite another browser's claim)
  if (!state.claimedRoles || !state.claimedRoles[roleKey]) {
    claimRoleSlot(roleKey, {
      role: state.selectedRole,
      clientId: state.clientId,
    }).catch((err) => {
      console.error("Failed to auto-claim saved role:", err);
    });
  }
}

function bootstrap() {
  // 1. Apply persisted theme & language immediately
  applyTheme(state.theme);
  applyLanguage(state.lang);

  // 2. Subscribe to state updates
  subscribeState(renderApp);

  // 3. Initialize Firebase
  const initResult = initFirebase();
  setState({
    firebaseReady: initResult.ok,
    firebaseError: initResult.ok ? null : initResult.reason,
  });

  // 4. Subscribe to Firebase streams if configured
  if (initResult.ok) {
    subscribeConnection((connected) => {
      setState({ connected });
    });

    subscribeRoles((roles, existsInDb) => {
      rolesSnapshotReceived = true;
      const nextRoles =
        Array.isArray(roles) && roles.length > 0 ? roles : [...DEFAULT_ROLES];
      setState({
        roles: nextRoles,
        rolesSeededInDb: existsInDb,
      });
      maybeSeedDefaultRoles();
    });

    subscribeMechanics((mechanics) => {
      setState({ mechanics, mechanicsLoaded: true });
    });

    subscribeClaimedRoles((claimedRoles) => {
      claimedRolesLoaded = true;
      setState({ claimedRoles });
      maybeAutoClaimSavedRole();
    });

    subscribeAuth((user) => {
      setState({ adminUser: user });
      maybeSeedDefaultRoles();
    });
  }

  // 5. Initialize hash router (also triggers initial render)
  initRouter((route) => {
    setState({ route });
  });
}

bootstrap();
