import {
  state,
  setSelectedRole,
  toggleTheme,
  toggleLanguage,
} from "../state.js";
import { t } from "../i18n.js";
import {
  loginAdmin,
  logoutAdmin,
  claimRoleSlot,
  releaseRoleSlot,
} from "../firebase-service.js";
import { roleToKey } from "../utils/json-validator.js";
import { getRolesUsedInMechanics } from "../utils/conflict-utils.js";
import { showToast } from "./toast.js";

let activeKeydownHandler = null;
let lastTriggerEl = null;
let isLoginModalOpen = false;
let isRoleModalOpen = false;

function formatAuthError(error) {
  const code = error?.code || "";
  switch (code) {
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return t("authInvalidCreds");
    case "auth/invalid-email":
      return t("authInvalidEmail");
    case "auth/too-many-requests":
      return t("authTooMany");
    case "auth/network-request-failed":
      return t("authNetworkError");
    default:
      return error?.message || t("authGenericError");
  }
}

function closeHeaderModal() {
  if (isLoginModalOpen || isRoleModalOpen) {
    const modalRoot = document.getElementById("modal-root");
    if (modalRoot) {
      modalRoot.replaceChildren();
    }
  }
  isLoginModalOpen = false;
  isRoleModalOpen = false;

  if (activeKeydownHandler) {
    document.removeEventListener("keydown", activeKeydownHandler);
    activeKeydownHandler = null;
  }

  if (lastTriggerEl && document.contains(lastTriggerEl)) {
    lastTriggerEl.focus();
  }
  lastTriggerEl = null;
}

function isRoleInUseByOther(role, usedInMechanicsSet) {
  const key = roleToKey(role);
  if (!key) return false;

  const claim = state.claimedRoles?.[key];
  if (claim && typeof claim === "object" && claim.clientId) {
    return claim.clientId !== state.clientId;
  }

  return usedInMechanicsSet.has(key) && state.selectedRole !== role;
}

function extractRoleBasePrefix(roleName) {
  return String(roleName ?? "")
    .trim()
    .replace(/\s+\d+$/, "")
    .trim()
    .toLowerCase();
}

function findSuggestedFreeRole(requestedRole, usedInMechanicsSet) {
  const base = extractRoleBasePrefix(requestedRole);
  if (!base) return null;

  const roles = Array.isArray(state.roles) ? state.roles : [];
  for (const candidate of roles) {
    if (candidate === requestedRole) continue;
    if (extractRoleBasePrefix(candidate) !== base) continue;
    if (!isRoleInUseByOther(candidate, usedInMechanicsSet)) {
      return candidate;
    }
  }
  return null;
}

function commitRoleSelection(newRole) {
  const prevRole = state.selectedRole;
  const shouldReleasePrev =
    Boolean(prevRole) &&
    prevRole !== newRole &&
    state.firebaseReady &&
    state.claimedRoles?.[roleToKey(prevRole)]?.clientId === state.clientId;
  const prevKey = shouldReleasePrev ? roleToKey(prevRole) : "";

  if (newRole) {
    setSelectedRole(newRole);
    const newKey = roleToKey(newRole);
    if (prevKey) {
      releaseRoleSlot(prevKey).catch((err) => {
        console.error("Failed to release previous role claim:", err);
      });
    }
    if (state.firebaseReady && newKey) {
      claimRoleSlot(newKey, {
        role: newRole,
        clientId: state.clientId,
      }).catch((err) => {
        console.error("Failed to claim role slot:", err);
      });
    }
    showToast(t("roleSetToast", { role: newRole }), "success");
  } else {
    setSelectedRole("");
    if (prevKey) {
      releaseRoleSlot(prevKey).catch((err) => {
        console.error("Failed to release previous role claim:", err);
      });
    }
    showToast(t("roleClearedToast"), "info");
  }
}

function openRoleCollisionModal(requestedRole, suggestedRole, triggerEl = null) {
  const modalRoot = document.getElementById("modal-root");
  if (!modalRoot) {
    return;
  }

  closeHeaderModal();
  isRoleModalOpen = true;
  lastTriggerEl = triggerEl;

  const backdrop = document.createElement("div");
  backdrop.className = "modal-backdrop";

  const dialog = document.createElement("div");
  dialog.className = "modal-card";
  dialog.setAttribute("role", "dialog");
  dialog.setAttribute("aria-modal", "true");
  dialog.setAttribute("aria-labelledby", "role-collision-modal-title");

  const modalHeader = document.createElement("div");
  modalHeader.className = "modal-header";

  const title = document.createElement("h2");
  title.id = "role-collision-modal-title";
  title.className = "card-title";
  title.textContent = t("roleCollisionTitle");

  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "btn btn-ghost modal-close";
  closeBtn.setAttribute("aria-label", t("closeModalAria"));
  closeBtn.textContent = "×";
  closeBtn.addEventListener("click", closeHeaderModal);

  modalHeader.append(title, closeBtn);

  const msg = document.createElement("p");
  msg.className = "confirm-message role-collision-msg";
  msg.textContent = suggestedRole
    ? t("roleCollisionMsgWithSuggestion", {
        role: requestedRole,
        suggested: suggestedRole,
      })
    : t("roleCollisionMsgNoSuggestion", { role: requestedRole });

  const actions = document.createElement("div");
  actions.className = "modal-actions role-collision-actions";

  const cancelBtn = document.createElement("button");
  cancelBtn.type = "button";
  cancelBtn.className = "btn btn-ghost";
  cancelBtn.textContent = t("cancelBtn");
  cancelBtn.addEventListener("click", closeHeaderModal);

  const takeOverBtn = document.createElement("button");
  takeOverBtn.type = "button";
  takeOverBtn.className = suggestedRole ? "btn btn-ghost" : "btn btn-primary";
  takeOverBtn.textContent = t("takeOverRoleBtn");
  takeOverBtn.setAttribute("data-role-takeover", "true");
  takeOverBtn.addEventListener("click", () => {
    closeHeaderModal();
    commitRoleSelection(requestedRole);
  });

  actions.append(cancelBtn, takeOverBtn);

  let focusTarget = takeOverBtn;
  if (suggestedRole) {
    const suggestedBtn = document.createElement("button");
    suggestedBtn.type = "button";
    suggestedBtn.className = "btn btn-primary";
    suggestedBtn.textContent = t("useSuggestedRoleBtn", {
      suggested: suggestedRole,
    });
    suggestedBtn.setAttribute("data-role-suggested", suggestedRole);
    suggestedBtn.addEventListener("click", () => {
      closeHeaderModal();
      commitRoleSelection(suggestedRole);
    });
    actions.appendChild(suggestedBtn);
    focusTarget = suggestedBtn;
  }

  backdrop.addEventListener("click", (event) => {
    if (event.target === backdrop) {
      closeHeaderModal();
    }
  });

  activeKeydownHandler = (event) => {
    if (event.key === "Escape") {
      closeHeaderModal();
    }
  };
  document.addEventListener("keydown", activeKeydownHandler);

  dialog.append(modalHeader, msg, actions);
  backdrop.appendChild(dialog);
  modalRoot.replaceChildren(backdrop);

  focusTarget.focus();
}

function openAdminModal(triggerEl = null) {
  const modalRoot = document.getElementById("modal-root");
  if (!modalRoot) {
    return;
  }

  closeHeaderModal();
  isLoginModalOpen = true;
  lastTriggerEl = triggerEl;

  const backdrop = document.createElement("div");
  backdrop.className = "modal-backdrop";

  const dialog = document.createElement("div");
  dialog.className = "modal-card";
  dialog.setAttribute("role", "dialog");
  dialog.setAttribute("aria-modal", "true");
  dialog.setAttribute("aria-labelledby", "admin-modal-title");

  // Header
  const modalHeader = document.createElement("div");
  modalHeader.className = "modal-header";

  const title = document.createElement("h2");
  title.id = "admin-modal-title";
  title.className = "card-title";
  title.textContent = t("adminSignInTitle");

  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "btn btn-ghost modal-close";
  closeBtn.setAttribute("aria-label", t("closeModalAria"));
  closeBtn.textContent = "×";
  closeBtn.addEventListener("click", closeHeaderModal);

  modalHeader.append(title, closeBtn);

  // Form
  const form = document.createElement("form");
  form.noValidate = true;

  const emailGroup = document.createElement("div");
  emailGroup.className = "form-group";

  const emailLabel = document.createElement("label");
  emailLabel.htmlFor = "admin-email-input";
  emailLabel.textContent = t("emailLabel");

  const emailInput = document.createElement("input");
  emailInput.id = "admin-email-input";
  emailInput.type = "email";
  emailInput.className = "text-input";
  emailInput.placeholder = t("emailPlaceholder");
  emailInput.autocomplete = "username";
  emailInput.required = true;

  emailGroup.append(emailLabel, emailInput);

  const passwordGroup = document.createElement("div");
  passwordGroup.className = "form-group";

  const passwordLabel = document.createElement("label");
  passwordLabel.htmlFor = "admin-password-input";
  passwordLabel.textContent = t("passwordLabel");

  const passwordInput = document.createElement("input");
  passwordInput.id = "admin-password-input";
  passwordInput.type = "password";
  passwordInput.className = "text-input";
  passwordInput.placeholder = t("passwordPlaceholder");
  passwordInput.autocomplete = "current-password";
  passwordInput.required = true;

  passwordGroup.append(passwordLabel, passwordInput);

  const errorBox = document.createElement("p");
  errorBox.className = "form-error";
  errorBox.setAttribute("role", "alert");

  const actions = document.createElement("div");
  actions.className = "modal-actions";

  const cancelBtn = document.createElement("button");
  cancelBtn.type = "button";
  cancelBtn.className = "btn btn-ghost";
  cancelBtn.textContent = t("cancelBtn");
  cancelBtn.addEventListener("click", closeHeaderModal);

  const submitBtn = document.createElement("button");
  submitBtn.type = "submit";
  submitBtn.className = "btn btn-primary";
  submitBtn.textContent = t("signInBtn");

  actions.append(cancelBtn, submitBtn);
  form.append(emailGroup, passwordGroup, errorBox, actions);

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    errorBox.textContent = "";

    const email = emailInput.value.trim();
    const password = passwordInput.value;

    if (!email || !password) {
      errorBox.textContent = t("authEnterBoth");
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = t("signingInBtn");

    try {
      await loginAdmin(email, password);
      closeHeaderModal();
      showToast(t("signedInAdminToast"), "success");
    } catch (error) {
      errorBox.textContent = formatAuthError(error);
      submitBtn.disabled = false;
      submitBtn.textContent = t("signInBtn");
    }
  });

  backdrop.addEventListener("click", (event) => {
    if (event.target === backdrop) {
      closeHeaderModal();
    }
  });

  activeKeydownHandler = (event) => {
    if (event.key === "Escape") {
      closeHeaderModal();
    }
  };
  document.addEventListener("keydown", activeKeydownHandler);

  dialog.append(modalHeader, form);
  backdrop.appendChild(dialog);
  modalRoot.replaceChildren(backdrop);

  emailInput.focus();
}

/**
 * Renders the top navigation header into #app-header.
 */
export function renderHeader() {
  const headerEl = document.getElementById("app-header");
  if (!headerEl) {
    return;
  }

  // Close login modal automatically if an admin session is now active.
  if (state.adminUser && isLoginModalOpen) {
    closeHeaderModal();
  }

  const usedInMechanicsSet = getRolesUsedInMechanics(state.mechanics);

  const container = document.createElement("div");
  container.className = "container header-inner";

  // Left: Brand
  const brandLink = document.createElement("a");
  brandLink.className = "brand";
  brandLink.href = "#/";
  brandLink.textContent = t("appTitle");

  // Right: Controls
  const controls = document.createElement("div");
  controls.className = "header-controls";

  // 1. Role Dropdown with Smart "(Kullanımda / In Use)" Detection
  const roleSelect = document.createElement("select");
  roleSelect.id = "role-select";
  roleSelect.className = "select-input";
  roleSelect.setAttribute("aria-label", t("roleSelectAria"));

  const placeholderOption = document.createElement("option");
  placeholderOption.value = "";
  placeholderOption.textContent = t("rolePlaceholder");
  roleSelect.appendChild(placeholderOption);

  const roles = Array.isArray(state.roles) ? state.roles : [];
  const inUseSuffix = t("roleInUseSuffix");
  for (const role of roles) {
    const option = document.createElement("option");
    option.value = role;
    const inUse = isRoleInUseByOther(role, usedInMechanicsSet);
    option.textContent = inUse ? `${role} ${inUseSuffix}` : role;
    roleSelect.appendChild(option);
  }

  roleSelect.value = state.selectedRole || "";
  if (!roleSelect.value) {
    roleSelect.classList.add("needs-selection");
  }

  roleSelect.addEventListener("change", (event) => {
    const nextRole = event.target.value;
    if (!nextRole) {
      commitRoleSelection("");
      return;
    }

    const latestUsedSet = getRolesUsedInMechanics(state.mechanics);
    if (isRoleInUseByOther(nextRole, latestUsedSet)) {
      // Revert visual selection while user decides in confirmation modal
      roleSelect.value = state.selectedRole || "";
      const suggested = findSuggestedFreeRole(nextRole, latestUsedSet);
      openRoleCollisionModal(nextRole, suggested, roleSelect);
      return;
    }

    commitRoleSelection(nextRole);
  });

  // 2. Language Toggle Button (TR / EN)
  const langBtn = document.createElement("button");
  langBtn.id = "lang-toggle-btn";
  langBtn.type = "button";
  langBtn.className = "btn btn-ghost";
  langBtn.textContent = t("langToggleLabel");
  langBtn.title = t("langToggleTitle");
  langBtn.setAttribute("aria-label", t("langToggleTitle"));
  langBtn.addEventListener("click", () => {
    toggleLanguage();
  });

  // 3. Theme Toggle Button
  const themeBtn = document.createElement("button");
  themeBtn.type = "button";
  themeBtn.className = "btn btn-ghost";
  const isDark = state.theme === "dark";
  themeBtn.textContent = isDark ? t("themeLightBtn") : t("themeDarkBtn");
  themeBtn.setAttribute(
    "aria-label",
    isDark ? t("themeSwitchToLight") : t("themeSwitchToDark")
  );
  themeBtn.addEventListener("click", () => {
    toggleTheme();
  });

  controls.append(roleSelect, langBtn, themeBtn);

  // 4. Admin Control
  if (state.adminUser) {
    const adminBadge = document.createElement("span");
    adminBadge.className = "badge badge-success";
    if (state.adminUser.email) {
      adminBadge.title = state.adminUser.email;
    }

    const statusDot = document.createElement("span");
    statusDot.className = "status-dot";

    const badgeText = document.createElement("span");
    badgeText.textContent = t("adminBadge");

    adminBadge.append(statusDot, badgeText);

    const logoutBtn = document.createElement("button");
    logoutBtn.type = "button";
    logoutBtn.className = "btn btn-ghost";
    logoutBtn.textContent = t("logoutBtn");
    logoutBtn.addEventListener("click", async () => {
      logoutBtn.disabled = true;
      try {
        await logoutAdmin();
        showToast(t("signedOutAdminToast"), "info");
      } catch (error) {
        logoutBtn.disabled = false;
        showToast(error?.message || t("signOutFailedToast"), "error");
      }
    });

    controls.append(adminBadge, logoutBtn);
  } else {
    const adminBtn = document.createElement("button");
    adminBtn.type = "button";
    adminBtn.className = "btn btn-ghost";
    adminBtn.textContent = t("adminBtn");
    adminBtn.disabled = !state.firebaseReady;
    if (!state.firebaseReady) {
      adminBtn.title = t("adminDisabledTitle");
    }
    adminBtn.addEventListener("click", () => {
      openAdminModal(adminBtn);
    });

    controls.appendChild(adminBtn);
  }

  container.append(brandLink, controls);
  headerEl.replaceChildren(container);
}
