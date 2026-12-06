const STORAGE_KEY_ROLE = "gdd_selected_role";
const STORAGE_KEY_THEME = "gdd_theme";

export const DEFAULT_ROLES = [
  "Game Designer 1",
  "Game Designer 2",
  "Game Designer 3",
  "Level Designer 1",
  "Level Designer 2",
  "Programmer 1",
  "Programmer 2",
  "Artist 1",
  "Artist 2",
  "Writer",
  "Audio Designer",
  "UI/UX Designer",
  "Producer / QA",
  "General 1",
  "General 2",
];

function readStorage(key, fallback = "") {
  try {
    const value = window.localStorage.getItem(key);
    return value === null ? fallback : value;
  } catch {
    return fallback;
  }
}

function writeStorage(key, value) {
  try {
    if (value === "" || value === null || value === undefined) {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, String(value));
    }
  } catch {
    // Ignore storage quota or private-mode restrictions.
  }
}

const initialTheme = readStorage(STORAGE_KEY_THEME, "dark") === "light" ? "light" : "dark";

export const state = {
  firebaseReady: false,
  firebaseError: null,
  connected: false,
  adminUser: null,
  roles: [...DEFAULT_ROLES],
  rolesSeededInDb: false,
  selectedRole: readStorage(STORAGE_KEY_ROLE, ""),
  theme: initialTheme,
  route: { view: "home" },
  mechanics: {},
  mechanicsLoaded: false,
  activeTag: "ALL",
  searchQuery: "",
  showArchived: false,
};

const listeners = new Set();

function notifyListeners() {
  for (const listener of listeners) {
    listener(state);
  }
}

export function subscribeState(fn) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function setState(patch) {
  Object.assign(state, patch);
  notifyListeners();
}

export function setSelectedRole(role) {
  const normalized = typeof role === "string" ? role.trim() : "";
  writeStorage(STORAGE_KEY_ROLE, normalized);
  setState({ selectedRole: normalized });
}

export function applyTheme(theme) {
  const normalized = theme === "light" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", normalized);
  writeStorage(STORAGE_KEY_THEME, normalized);

  if (state.theme !== normalized) {
    setState({ theme: normalized });
  }
}

export function toggleTheme() {
  applyTheme(state.theme === "dark" ? "light" : "dark");
}
