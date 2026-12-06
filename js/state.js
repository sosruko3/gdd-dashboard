const STORAGE_KEY_ROLE = "gdd_selected_role";
const STORAGE_KEY_THEME = "gdd_theme";
const STORAGE_KEY_LANG = "gdd_lang";
const STORAGE_KEY_CLIENT_ID = "gdd_client_id";
const STORAGE_KEY_VIEW_MODE = "gdd_view_mode";
const STORAGE_KEY_HIDE_SETTLED = "gdd_hide_settled";
const STORAGE_KEY_GROUP_BY_TAG = "gdd_group_by_tag";
const STORAGE_KEY_SORT_BY = "gdd_sort_by";

const VALID_VIEW_MODES = new Set(["cards", "list", "compact"]);
const VALID_SORT_KEYS = new Set(["newest", "activity", "alpha", "conflicts"]);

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

function getOrCreateClientId() {
  const existing = readStorage(STORAGE_KEY_CLIENT_ID, "");
  if (existing) {
    return existing;
  }
  const generated =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `c_${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
  writeStorage(STORAGE_KEY_CLIENT_ID, generated);
  return generated;
}

const initialTheme =
  readStorage(STORAGE_KEY_THEME, "dark") === "light" ? "light" : "dark";
const initialLang =
  readStorage(STORAGE_KEY_LANG, "tr") === "en" ? "en" : "tr";
const rawViewMode = readStorage(STORAGE_KEY_VIEW_MODE, "cards");
const initialViewMode = VALID_VIEW_MODES.has(rawViewMode)
  ? rawViewMode
  : "cards";
const initialHideSettled =
  readStorage(STORAGE_KEY_HIDE_SETTLED, "false") === "true";
const initialGroupByTag =
  readStorage(STORAGE_KEY_GROUP_BY_TAG, "false") === "true";
const rawSortBy = readStorage(STORAGE_KEY_SORT_BY, "newest");
const initialSortBy = VALID_SORT_KEYS.has(rawSortBy) ? rawSortBy : "newest";

export const state = {
  firebaseReady: false,
  firebaseError: null,
  connected: false,
  adminUser: null,
  roles: [...DEFAULT_ROLES],
  rolesSeededInDb: false,
  selectedRole: readStorage(STORAGE_KEY_ROLE, ""),
  theme: initialTheme,
  lang: initialLang,
  clientId: getOrCreateClientId(),
  claimedRoles: {},
  route: { view: "home" },
  mechanics: {},
  mechanicsLoaded: false,
  activeTag: "ALL",
  searchQuery: "",
  showArchived: false,
  viewMode: initialViewMode,
  hideSettled: initialHideSettled,
  groupByTag: initialGroupByTag,
  sortBy: initialSortBy,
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

export function applyLanguage(lang) {
  const normalized = lang === "en" ? "en" : "tr";
  const changed = state.lang !== normalized;
  state.lang = normalized;
  document.documentElement.lang = normalized;
  writeStorage(STORAGE_KEY_LANG, normalized);
  document.title =
    normalized === "en"
      ? "GDD / TDD Decision Dashboard"
      : "GDD / TDD Karar Paneli";

  if (changed) {
    notifyListeners();
  }
}

export function toggleLanguage() {
  applyLanguage(state.lang === "tr" ? "en" : "tr");
}

export function setViewMode(mode) {
  const normalized = VALID_VIEW_MODES.has(mode) ? mode : "cards";
  writeStorage(STORAGE_KEY_VIEW_MODE, normalized);
  if (state.viewMode !== normalized) {
    setState({ viewMode: normalized });
  }
}

export function setHideSettled(bool) {
  const normalized = Boolean(bool);
  writeStorage(STORAGE_KEY_HIDE_SETTLED, normalized ? "true" : "false");
  if (state.hideSettled !== normalized) {
    setState({ hideSettled: normalized });
  }
}

export function setGroupByTag(bool) {
  const normalized = Boolean(bool);
  writeStorage(STORAGE_KEY_GROUP_BY_TAG, normalized ? "true" : "false");
  if (state.groupByTag !== normalized) {
    setState({ groupByTag: normalized });
  }
}

export function setSortBy(sortKey) {
  const normalized = VALID_SORT_KEYS.has(sortKey) ? sortKey : "newest";
  writeStorage(STORAGE_KEY_SORT_BY, normalized);
  if (state.sortBy !== normalized) {
    setState({ sortBy: normalized });
  }
}
