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
  subscribeMechanics,
  saveRoles,
} from "./firebase-service.js";
import { initRouter } from "./router.js";
import { renderHeader } from "./ui/header.js";
import { renderHomeView } from "./ui/home-view.js";
import { showToast } from "./ui/toast.js";

let rolesSnapshotReceived = false;
let isSeedingRoles = false;
let lastHeaderSignature = null;

function getHeaderSignature() {
  return JSON.stringify({
    firebaseReady: state.firebaseReady,
    adminUid: state.adminUser?.uid || null,
    adminEmail: state.adminUser?.email || null,
    roles: state.roles,
    selectedRole: state.selectedRole,
    theme: state.theme,
  });
}

function renderMechanicPreviewView(container, mechanicId) {
  const card = document.createElement("section");
  card.className = "card";

  const topActions = document.createElement("div");
  topActions.style.marginBottom = "18px";

  const backLink = document.createElement("a");
  backLink.href = "#/";
  backLink.className = "btn btn-ghost";
  backLink.textContent = "← Back to Home";
  topActions.appendChild(backLink);
  card.appendChild(topActions);

  if (state.firebaseReady && !state.mechanicsLoaded) {
    const title = document.createElement("h1");
    title.className = "card-title";
    title.textContent = "Loading mechanic...";

    const subtitle = document.createElement("p");
    subtitle.className = "card-subtitle";
    subtitle.textContent = "Fetching mechanic details from Firebase Realtime Database.";

    card.append(title, subtitle);
    container.appendChild(card);
    return;
  }

  const record = state.mechanics?.[mechanicId];
  if (!record || !record.metadata) {
    const title = document.createElement("h1");
    title.className = "card-title";
    title.textContent = "Mechanic Not Found";

    const subtitle = document.createElement("p");
    subtitle.className = "card-subtitle";
    subtitle.textContent =
      "No mechanic matching this ID exists in the database.";

    const idCode = document.createElement("code");
    idCode.className = "mono route-pill";
    idCode.textContent = mechanicId;

    card.append(title, subtitle, idCode);
    container.appendChild(card);
    return;
  }

  const meta = record.metadata;
  const questions = Array.isArray(meta.questions) ? meta.questions : [];
  const tags = Array.isArray(meta.tags) ? meta.tags : [];

  const header = document.createElement("div");
  header.className = "mechanic-preview-header";

  const iconEl = document.createElement("div");
  iconEl.className = "mechanic-preview-icon";
  iconEl.style.borderColor = meta.themeColor || "#3b82f6";
  iconEl.textContent = meta.icon || "🧩";

  const infoWrap = document.createElement("div");

  const title = document.createElement("h1");
  title.className = "card-title";
  title.textContent = meta.title || mechanicId;

  const idLabel = document.createElement("span");
  idLabel.className = "muted mono";
  idLabel.textContent = meta.id || mechanicId;

  infoWrap.append(title, idLabel);
  header.append(iconEl, infoWrap);
  card.appendChild(header);

  if (meta.description) {
    const desc = document.createElement("p");
    desc.className = "card-subtitle";
    desc.textContent = meta.description;
    card.appendChild(desc);
  }

  if (tags.length > 0) {
    const tagsWrap = document.createElement("div");
    tagsWrap.className = "mechanic-tags";
    tagsWrap.style.marginBottom = "18px";
    for (const tag of tags) {
      const chip = document.createElement("span");
      chip.className = "tag-chip";
      chip.textContent = tag;
      tagsWrap.appendChild(chip);
    }
    card.appendChild(tagsWrap);
  }

  const statusNote = document.createElement("div");
  statusNote.className = "banner";
  statusNote.style.marginBottom = "0";
  statusNote.textContent = `${questions.length} question(s) loaded — Voting UI will be built in Phase 3.`;

  card.appendChild(statusNote);
  container.appendChild(card);
}

function renderActiveView() {
  const mainEl = document.getElementById("app-main");
  if (!mainEl) {
    return;
  }

  if (state.route?.view === "mechanic") {
    const container = document.createElement("div");
    container.className = "container";
    container.setAttribute("data-view", "mechanic");
    renderMechanicPreviewView(container, state.route.id ?? "");
    mainEl.replaceChildren(container);
    return;
  }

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

    subscribeMechanics((mechanics) => {
      setState({ mechanics, mechanicsLoaded: true });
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
