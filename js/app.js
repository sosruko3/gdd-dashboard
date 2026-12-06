import {
  DEFAULT_ROLES,
  state,
  subscribeState,
  setState,
  applyTheme,
} from "./state.js";
import {
  initFirebase,
  subscribeAuth,
  subscribeConnection,
  subscribeRoles,
  saveRoles,
} from "./firebase-service.js";
import { initRouter } from "./router.js";
import { renderHeader } from "./ui/header.js";
import { showToast } from "./ui/toast.js";

let rolesSnapshotReceived = false;
let isSeedingRoles = false;

function createBadge(text, variant = "neutral", withDot = false) {
  const badge = document.createElement("span");
  badge.className = `badge badge-${variant}`;

  if (withDot) {
    const dot = document.createElement("span");
    dot.className = "status-dot";
    badge.appendChild(dot);
  }

  const label = document.createElement("span");
  label.textContent = text;
  badge.appendChild(label);

  return badge;
}

function createStatusRow(labelText, valueElements) {
  const row = document.createElement("div");
  row.className = "status-row";

  const label = document.createElement("span");
  label.className = "status-label";
  label.textContent = labelText;

  const value = document.createElement("div");
  value.className = "status-value";
  for (const el of valueElements) {
    value.appendChild(el);
  }

  row.append(label, value);
  return row;
}

function renderHomeView(container) {
  const card = document.createElement("section");
  card.className = "card";

  const title = document.createElement("h1");
  title.className = "card-title";
  title.textContent = "Phase 1 Foundation — System Check";

  const subtitle = document.createElement("p");
  subtitle.className = "card-subtitle";
  subtitle.textContent =
    "Verify Firebase connectivity, team role persistence, theme switching, and hash routing.";

  card.append(title, subtitle);

  if (!state.firebaseReady) {
    const banner = document.createElement("div");
    banner.className = "banner banner-warning";

    const bannerTitle = document.createElement("span");
    bannerTitle.className = "banner-title";
    bannerTitle.textContent = "Firebase configuration required";

    const bannerBody = document.createElement("span");
    bannerBody.textContent =
      state.firebaseError ||
      "Replace the PASTE_YOUR_* placeholders in js/firebase-config.js with your Firebase project settings.";

    banner.append(bannerTitle, bannerBody);
    card.appendChild(banner);
  }

  const statusList = document.createElement("div");
  statusList.className = "status-list";

  // 1. Firebase Realtime DB connection status
  let dbBadge;
  if (!state.firebaseReady) {
    dbBadge = createBadge("Not Configured", "warning", true);
  } else if (state.connected) {
    dbBadge = createBadge("Connected", "success", true);
  } else {
    dbBadge = createBadge("Connecting...", "neutral", true);
  }
  statusList.appendChild(
    createStatusRow("Firebase Realtime Database", [dbBadge])
  );

  // 2. Selected Team Role
  const roleBadge = state.selectedRole
    ? createBadge(state.selectedRole, "success")
    : createBadge("No Role Selected", "warning");
  statusList.appendChild(createStatusRow("Selected Team Role", [roleBadge]));

  // 3. Admin Authentication Status
  const authElements = [];
  if (state.adminUser) {
    authElements.push(createBadge("Signed In", "success", true));
    if (state.adminUser.email) {
      const emailSpan = document.createElement("span");
      emailSpan.className = "muted mono";
      emailSpan.textContent = state.adminUser.email;
      authElements.push(emailSpan);
    }
  } else {
    authElements.push(createBadge("Guest (Designer Mode)", "neutral"));
  }
  statusList.appendChild(createStatusRow("Admin Authentication", authElements));

  // 4. Roles Registry Info
  const rolesSourceText = state.rolesSeededInDb
    ? `${state.roles.length} roles synced from Firebase`
    : `${state.roles.length} default roles (local)`;
  statusList.appendChild(
    createStatusRow("Team Roles", [
      createBadge(
        rolesSourceText,
        state.rolesSeededInDb ? "success" : "neutral"
      ),
    ])
  );

  card.appendChild(statusList);

  const actions = document.createElement("div");
  actions.className = "card-actions";

  const sampleLink = document.createElement("a");
  sampleLink.href = "#/mechanic/sample-jump";
  sampleLink.className = "btn btn-primary";
  sampleLink.textContent = "Open Sample Route →";

  actions.appendChild(sampleLink);
  card.appendChild(actions);

  container.appendChild(card);
}

function renderMechanicPlaceholderView(container, mechanicId) {
  const card = document.createElement("section");
  card.className = "card";

  const topActions = document.createElement("div");
  topActions.style.marginBottom = "16px";

  const backLink = document.createElement("a");
  backLink.href = "#/";
  backLink.className = "btn btn-ghost";
  backLink.textContent = "← Back to Home";
  topActions.appendChild(backLink);

  const title = document.createElement("h1");
  title.className = "card-title";
  title.textContent = "Mechanic Route Placeholder";

  const subtitle = document.createElement("p");
  subtitle.className = "card-subtitle";
  subtitle.textContent =
    "Hash routing is active. The mechanic detail view and voting UI will be built in upcoming phases.";

  const idLabel = document.createElement("p");
  idLabel.className = "muted";
  idLabel.textContent = "Active Route Mechanic ID:";

  const idCode = document.createElement("code");
  idCode.className = "mono route-pill";
  idCode.textContent = mechanicId;

  card.append(topActions, title, subtitle, idLabel, idCode);
  container.appendChild(card);
}

function renderActiveView() {
  const mainEl = document.getElementById("app-main");
  if (!mainEl) {
    return;
  }

  const container = document.createElement("div");
  container.className = "container";

  if (state.route?.view === "mechanic") {
    renderMechanicPlaceholderView(container, state.route.id ?? "");
  } else {
    renderHomeView(container);
  }

  mainEl.replaceChildren(container);
}

function renderApp() {
  renderHeader();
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
    showToast("Default roles saved to Firebase!", "success");
  } catch (error) {
    console.error("Failed to seed default roles:", error);
    showToast("Could not save default roles to Firebase.", "error");
  } finally {
    isSeedingRoles = false;
  }
}

function bootstrap() {
  // 1. Apply persisted theme immediately
  applyTheme(state.theme);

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
