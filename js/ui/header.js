import { state, setSelectedRole, toggleTheme } from "../state.js";
import { loginAdmin, logoutAdmin } from "../firebase-service.js";
import { showToast } from "./toast.js";

let activeKeydownHandler = null;
let lastTriggerEl = null;
let isLoginModalOpen = false;

function formatAuthError(error) {
  const code = error?.code || "";
  switch (code) {
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "Invalid email or password.";
    case "auth/invalid-email":
      return "Please enter a valid email address.";
    case "auth/too-many-requests":
      return "Too many failed attempts. Please try again later.";
    case "auth/network-request-failed":
      return "Network error. Check your internet connection and try again.";
    default:
      return error?.message || "Unable to sign in. Please try again.";
  }
}

function closeAdminModal() {
  if (isLoginModalOpen) {
    const modalRoot = document.getElementById("modal-root");
    if (modalRoot) {
      modalRoot.replaceChildren();
    }
  }
  isLoginModalOpen = false;

  if (activeKeydownHandler) {
    document.removeEventListener("keydown", activeKeydownHandler);
    activeKeydownHandler = null;
  }

  if (lastTriggerEl && document.contains(lastTriggerEl)) {
    lastTriggerEl.focus();
  }
  lastTriggerEl = null;
}

function openAdminModal(triggerEl = null) {
  const modalRoot = document.getElementById("modal-root");
  if (!modalRoot) {
    return;
  }

  closeAdminModal();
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
  title.textContent = "Admin Sign In";

  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "btn btn-ghost modal-close";
  closeBtn.setAttribute("aria-label", "Close modal");
  closeBtn.textContent = "×";
  closeBtn.addEventListener("click", closeAdminModal);

  modalHeader.append(title, closeBtn);

  // Form
  const form = document.createElement("form");
  form.noValidate = true;

  const emailGroup = document.createElement("div");
  emailGroup.className = "form-group";

  const emailLabel = document.createElement("label");
  emailLabel.htmlFor = "admin-email-input";
  emailLabel.textContent = "Email";

  const emailInput = document.createElement("input");
  emailInput.id = "admin-email-input";
  emailInput.type = "email";
  emailInput.className = "text-input";
  emailInput.placeholder = "admin@studio.com";
  emailInput.autocomplete = "username";
  emailInput.required = true;

  emailGroup.append(emailLabel, emailInput);

  const passwordGroup = document.createElement("div");
  passwordGroup.className = "form-group";

  const passwordLabel = document.createElement("label");
  passwordLabel.htmlFor = "admin-password-input";
  passwordLabel.textContent = "Password";

  const passwordInput = document.createElement("input");
  passwordInput.id = "admin-password-input";
  passwordInput.type = "password";
  passwordInput.className = "text-input";
  passwordInput.placeholder = "Enter password";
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
  cancelBtn.textContent = "Cancel";
  cancelBtn.addEventListener("click", closeAdminModal);

  const submitBtn = document.createElement("button");
  submitBtn.type = "submit";
  submitBtn.className = "btn btn-primary";
  submitBtn.textContent = "Sign In";

  actions.append(cancelBtn, submitBtn);
  form.append(emailGroup, passwordGroup, errorBox, actions);

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    errorBox.textContent = "";

    const email = emailInput.value.trim();
    const password = passwordInput.value;

    if (!email || !password) {
      errorBox.textContent = "Please enter both email and password.";
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = "Signing in...";

    try {
      await loginAdmin(email, password);
      closeAdminModal();
      showToast("Signed in as Admin", "success");
    } catch (error) {
      errorBox.textContent = formatAuthError(error);
      submitBtn.disabled = false;
      submitBtn.textContent = "Sign In";
    }
  });

  backdrop.addEventListener("click", (event) => {
    if (event.target === backdrop) {
      closeAdminModal();
    }
  });

  activeKeydownHandler = (event) => {
    if (event.key === "Escape") {
      closeAdminModal();
    }
  };
  document.addEventListener("keydown", activeKeydownHandler);

  dialog.append(modalHeader, form);
  backdrop.appendChild(dialog);
  modalRoot.appendChild(backdrop);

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
    closeAdminModal();
  }

  const container = document.createElement("div");
  container.className = "container header-inner";

  // Left: Brand
  const brandLink = document.createElement("a");
  brandLink.className = "brand";
  brandLink.href = "#/";
  brandLink.textContent = "GDD / TDD Dashboard";

  // Right: Controls
  const controls = document.createElement("div");
  controls.className = "header-controls";

  // 1. Role Dropdown
  const roleSelect = document.createElement("select");
  roleSelect.id = "role-select";
  roleSelect.className = "select-input";
  roleSelect.setAttribute("aria-label", "Select your role");

  const placeholderOption = document.createElement("option");
  placeholderOption.value = "";
  placeholderOption.textContent = "-- Select your role --";
  roleSelect.appendChild(placeholderOption);

  const roles = Array.isArray(state.roles) ? state.roles : [];
  for (const role of roles) {
    const option = document.createElement("option");
    option.value = role;
    option.textContent = role;
    roleSelect.appendChild(option);
  }

  roleSelect.value = state.selectedRole || "";
  if (!roleSelect.value) {
    roleSelect.classList.add("needs-selection");
  }

  roleSelect.addEventListener("change", (event) => {
    const nextRole = event.target.value;
    setSelectedRole(nextRole);
    if (nextRole) {
      showToast(`Role set to ${nextRole}`, "success");
    } else {
      showToast("Role cleared", "info");
    }
  });

  // 2. Theme Toggle Button
  const themeBtn = document.createElement("button");
  themeBtn.type = "button";
  themeBtn.className = "btn btn-ghost";
  const isDark = state.theme === "dark";
  themeBtn.textContent = isDark ? "☀ Light" : "🌙 Dark";
  themeBtn.setAttribute(
    "aria-label",
    isDark ? "Switch to Light Mode" : "Switch to Dark Mode"
  );
  themeBtn.addEventListener("click", () => {
    toggleTheme();
  });

  controls.append(roleSelect, themeBtn);

  // 3. Admin Control
  if (state.adminUser) {
    const adminBadge = document.createElement("span");
    adminBadge.className = "badge badge-success";
    if (state.adminUser.email) {
      adminBadge.title = state.adminUser.email;
    }

    const statusDot = document.createElement("span");
    statusDot.className = "status-dot";

    const badgeText = document.createElement("span");
    badgeText.textContent = "Admin";

    adminBadge.append(statusDot, badgeText);

    const logoutBtn = document.createElement("button");
    logoutBtn.type = "button";
    logoutBtn.className = "btn btn-ghost";
    logoutBtn.textContent = "Logout";
    logoutBtn.addEventListener("click", async () => {
      logoutBtn.disabled = true;
      try {
        await logoutAdmin();
        showToast("Signed out of Admin mode", "info");
      } catch (error) {
        logoutBtn.disabled = false;
        showToast(error?.message || "Failed to sign out", "error");
      }
    });

    controls.append(adminBadge, logoutBtn);
  } else {
    const adminBtn = document.createElement("button");
    adminBtn.type = "button";
    adminBtn.className = "btn btn-ghost";
    adminBtn.textContent = "🔒 Admin";
    adminBtn.disabled = !state.firebaseReady;
    if (!state.firebaseReady) {
      adminBtn.title = "Configure Firebase in js/firebase-config.js to enable Admin login";
    }
    adminBtn.addEventListener("click", () => {
      openAdminModal(adminBtn);
    });

    controls.appendChild(adminBtn);
  }

  container.append(brandLink, controls);
  headerEl.replaceChildren(container);
}
