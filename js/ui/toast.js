const ALLOWED_TYPES = new Set(["info", "success", "error"]);

/**
 * Displays a temporary toast notification inside #toast-root using textContent.
 */
export function showToast(message, type = "info", durationMs = 2800) {
  const root = document.getElementById("toast-root");
  if (!root) {
    return;
  }

  const safeType = ALLOWED_TYPES.has(type) ? type : "info";
  const toastEl = document.createElement("div");
  toastEl.className = `toast toast-${safeType}`;
  toastEl.setAttribute("role", "status");
  toastEl.textContent = String(message ?? "");

  root.appendChild(toastEl);

  const visibleDuration = Math.max(400, Number(durationMs) || 2800);
  window.setTimeout(() => {
    toastEl.classList.add("toast-leaving");
    window.setTimeout(() => {
      toastEl.remove();
    }, 220);
  }, visibleDuration);
}
