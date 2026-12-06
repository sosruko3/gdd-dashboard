import { DEFAULT_ROLES, state } from "../state.js";
import { t } from "../i18n.js";
import {
  saveMechanicMetadata,
  updateMechanicInfo,
  saveRoles,
  clearAllRoleClaims,
  saveEditedQuestions,
} from "../firebase-service.js";
import {
  slugifyId,
  validateAndNormalizeMechanicJson,
} from "../utils/json-validator.js";
import { getOptionLetter } from "../utils/conflict-utils.js";
import { showToast } from "./toast.js";

const EMOJI_PRESETS = ["🚀", "⚔️", "🛡️", "🎯", "🧩", "🗺️", "🎨", "🔊"];
const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

let activeCloseFn = null;

function mountModal({ title, large = false, extraClass = "" }) {
  const modalRoot = document.getElementById("modal-root");
  if (!modalRoot) {
    return null;
  }

  if (activeCloseFn) {
    activeCloseFn();
  }

  const previouslyFocused =
    document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;

  const backdrop = document.createElement("div");
  backdrop.className = "modal-backdrop";

  const dialog = document.createElement("div");
  dialog.className = [
    "modal-card",
    large ? "modal-card-lg" : "",
    extraClass,
  ]
    .filter(Boolean)
    .join(" ");
  dialog.setAttribute("role", "dialog");
  dialog.setAttribute("aria-modal", "true");
  dialog.setAttribute("aria-labelledby", "admin-action-modal-title");

  const header = document.createElement("div");
  header.className = "modal-header";

  const heading = document.createElement("h2");
  heading.id = "admin-action-modal-title";
  heading.className = "card-title";
  heading.textContent = title;

  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "btn btn-ghost modal-close";
  closeBtn.setAttribute("aria-label", t("closeModalAria"));
  closeBtn.textContent = "×";

  header.append(heading, closeBtn);

  const body = document.createElement("div");

  let closed = false;
  const onKeyDown = (event) => {
    if (event.key === "Escape") {
      close();
    }
  };

  function close() {
    if (closed) return;
    closed = true;
    document.removeEventListener("keydown", onKeyDown);
    if (activeCloseFn === close) {
      activeCloseFn = null;
    }
    if (backdrop.parentNode === modalRoot) {
      backdrop.remove();
    } else {
      modalRoot.replaceChildren();
    }
    if (previouslyFocused && document.contains(previouslyFocused)) {
      previouslyFocused.focus();
    }
  }

  activeCloseFn = close;

  closeBtn.addEventListener("click", close);
  backdrop.addEventListener("click", (event) => {
    if (event.target === backdrop) {
      close();
    }
  });
  document.addEventListener("keydown", onKeyDown);

  dialog.append(header, body);
  backdrop.appendChild(dialog);
  modalRoot.replaceChildren(backdrop);

  return { body, close };
}

function parseTagsInput(raw) {
  const seen = new Set();
  const result = [];
  for (const part of String(raw ?? "").split(",")) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(trimmed);
    }
  }
  return result;
}

/**
 * Confirmation dialog for destructive or important actions.
 */
export function openConfirmModal({
  title,
  message,
  confirmLabel,
  danger = false,
  onConfirm,
}) {
  const modal = mountModal({ title: title || t("confirmActionDefaultTitle") });
  if (!modal) return;

  const msgEl = document.createElement("p");
  msgEl.className = "confirm-message";
  msgEl.textContent = message || "";

  const errorBox = document.createElement("p");
  errorBox.className = "form-error";
  errorBox.setAttribute("role", "alert");

  const actions = document.createElement("div");
  actions.className = "modal-actions";

  const cancelBtn = document.createElement("button");
  cancelBtn.type = "button";
  cancelBtn.className = "btn btn-ghost";
  cancelBtn.textContent = t("cancelBtn");
  cancelBtn.addEventListener("click", modal.close);

  const confirmBtn = document.createElement("button");
  confirmBtn.type = "button";
  confirmBtn.className = danger ? "btn btn-danger" : "btn btn-primary";
  confirmBtn.textContent = confirmLabel || t("confirmBtn");

  confirmBtn.addEventListener("click", async () => {
    errorBox.textContent = "";
    confirmBtn.disabled = true;
    cancelBtn.disabled = true;
    const originalLabel = confirmBtn.textContent;
    confirmBtn.textContent = t("workingLabel");

    try {
      if (typeof onConfirm === "function") {
        await onConfirm();
      }
      modal.close();
    } catch (error) {
      errorBox.textContent = error?.message || t("actionFailedError");
      confirmBtn.disabled = false;
      cancelBtn.disabled = false;
      confirmBtn.textContent = originalLabel;
    }
  });

  actions.append(cancelBtn, confirmBtn);
  modal.body.append(msgEl, errorBox, actions);
  confirmBtn.focus();
}

/**
 * Create Draft (existingMeta = null) or Edit Mechanic Info (existingMeta provided).
 */
export function openMechanicFormModal(existingMeta = null) {
  const isEdit = Boolean(existingMeta);
  const modal = mountModal({
    title: isEdit ? t("editMechanicModalTitle") : t("createDraftModalTitle"),
    large: true,
  });
  if (!modal) return;

  const form = document.createElement("form");
  form.noValidate = true;

  // Title
  const titleGroup = document.createElement("div");
  titleGroup.className = "form-group";
  const titleLabel = document.createElement("label");
  titleLabel.htmlFor = "mech-title-input";
  titleLabel.textContent = t("fieldTitleLabel");
  const titleInput = document.createElement("input");
  titleInput.id = "mech-title-input";
  titleInput.type = "text";
  titleInput.className = "text-input";
  titleInput.placeholder = t("fieldTitlePlaceholder");
  titleInput.value = existingMeta?.title || "";
  titleInput.required = true;
  titleGroup.append(titleLabel, titleInput);

  // ID Slug
  const idGroup = document.createElement("div");
  idGroup.className = "form-group";
  const idLabel = document.createElement("label");
  idLabel.htmlFor = "mech-id-input";
  idLabel.textContent = t("fieldIdLabel");
  const idInput = document.createElement("input");
  idInput.id = "mech-id-input";
  idInput.type = "text";
  idInput.className = "text-input mono";
  idInput.placeholder = t("fieldIdPlaceholder");
  idInput.value = existingMeta?.id || "";
  if (isEdit) {
    idInput.readOnly = true;
  }
  const idHint = document.createElement("span");
  idHint.className = "form-hint";
  idHint.textContent = isEdit ? t("fieldIdEditHint") : t("fieldIdCreateHint");
  idGroup.append(idLabel, idInput, idHint);

  let idManuallyEdited = isEdit;
  if (!isEdit) {
    titleInput.addEventListener("input", () => {
      if (!idManuallyEdited) {
        idInput.value = slugifyId(titleInput.value);
      }
    });
    idInput.addEventListener("input", () => {
      idManuallyEdited = idInput.value.trim().length > 0;
    });
  }

  // Description
  const descGroup = document.createElement("div");
  descGroup.className = "form-group";
  const descLabel = document.createElement("label");
  descLabel.htmlFor = "mech-desc-input";
  descLabel.textContent = t("fieldDescLabel");
  const descInput = document.createElement("textarea");
  descInput.id = "mech-desc-input";
  descInput.className = "textarea-input";
  descInput.rows = 3;
  descInput.placeholder = t("fieldDescPlaceholder");
  descInput.value = existingMeta?.description || "";
  descGroup.append(descLabel, descInput);

  // Icon + Theme Color row
  const rowTwo = document.createElement("div");
  rowTwo.className = "form-row-2";

  // Icon
  const iconGroup = document.createElement("div");
  iconGroup.className = "form-group";
  const iconLabel = document.createElement("label");
  iconLabel.htmlFor = "mech-icon-input";
  iconLabel.textContent = t("fieldIconLabel");
  const iconInput = document.createElement("input");
  iconInput.id = "mech-icon-input";
  iconInput.type = "text";
  iconInput.className = "text-input";
  iconInput.value = existingMeta?.icon || "🧩";

  const presetWrap = document.createElement("div");
  presetWrap.className = "emoji-presets";
  for (const emoji of EMOJI_PRESETS) {
    const presetBtn = document.createElement("button");
    presetBtn.type = "button";
    presetBtn.className = "emoji-preset-btn";
    presetBtn.textContent = emoji;
    presetBtn.setAttribute("aria-label", t("useIconAria", { emoji }));
    presetBtn.addEventListener("click", () => {
      iconInput.value = emoji;
    });
    presetWrap.appendChild(presetBtn);
  }
  iconGroup.append(iconLabel, iconInput, presetWrap);

  // Theme Color
  const colorGroup = document.createElement("div");
  colorGroup.className = "form-group";
  const colorLabel = document.createElement("label");
  colorLabel.htmlFor = "mech-color-hex";
  colorLabel.textContent = t("fieldColorLabel");

  const initialColor = HEX_COLOR_REGEX.test(existingMeta?.themeColor || "")
    ? existingMeta.themeColor.toLowerCase()
    : "#3b82f6";

  const colorRow = document.createElement("div");
  colorRow.className = "color-input-row";

  const colorPicker = document.createElement("input");
  colorPicker.type = "color";
  colorPicker.className = "color-picker";
  colorPicker.value = initialColor;
  colorPicker.setAttribute("aria-label", t("pickColorAria"));

  const colorHexInput = document.createElement("input");
  colorHexInput.id = "mech-color-hex";
  colorHexInput.type = "text";
  colorHexInput.className = "text-input mono";
  colorHexInput.value = initialColor;
  colorHexInput.placeholder = "#3b82f6";

  colorPicker.addEventListener("input", () => {
    colorHexInput.value = colorPicker.value.toLowerCase();
  });
  colorHexInput.addEventListener("input", () => {
    const val = colorHexInput.value.trim();
    if (HEX_COLOR_REGEX.test(val)) {
      colorPicker.value = val.toLowerCase();
    }
  });

  colorRow.append(colorPicker, colorHexInput);
  colorGroup.append(colorLabel, colorRow);
  rowTwo.append(iconGroup, colorGroup);

  // Tags + Min Voters row
  const rowThree = document.createElement("div");
  rowThree.className = "form-row-2";

  const tagsGroup = document.createElement("div");
  tagsGroup.className = "form-group";
  const tagsLabel = document.createElement("label");
  tagsLabel.htmlFor = "mech-tags-input";
  tagsLabel.textContent = t("fieldTagsLabel");
  const tagsInput = document.createElement("input");
  tagsInput.id = "mech-tags-input";
  tagsInput.type = "text";
  tagsInput.className = "text-input";
  tagsInput.placeholder = t("fieldTagsPlaceholder");
  tagsInput.value = Array.isArray(existingMeta?.tags)
    ? existingMeta.tags.join(", ")
    : "";
  tagsGroup.append(tagsLabel, tagsInput);

  const minVotersGroup = document.createElement("div");
  minVotersGroup.className = "form-group";
  const minVotersLabel = document.createElement("label");
  minVotersLabel.htmlFor = "mech-min-voters-input";
  minVotersLabel.textContent = t("fieldMinVotersLabel");
  const minVotersInput = document.createElement("input");
  minVotersInput.id = "mech-min-voters-input";
  minVotersInput.type = "number";
  minVotersInput.min = "1";
  minVotersInput.step = "1";
  minVotersInput.className = "text-input";
  minVotersInput.value = String(existingMeta?.minVoters || 2);
  minVotersGroup.append(minVotersLabel, minVotersInput);

  rowThree.append(tagsGroup, minVotersGroup);

  const errorBox = document.createElement("p");
  errorBox.className = "form-error";
  errorBox.setAttribute("role", "alert");

  const actions = document.createElement("div");
  actions.className = "modal-actions";

  const cancelBtn = document.createElement("button");
  cancelBtn.type = "button";
  cancelBtn.className = "btn btn-ghost";
  cancelBtn.textContent = t("cancelBtn");
  cancelBtn.addEventListener("click", modal.close);

  const submitBtn = document.createElement("button");
  submitBtn.type = "submit";
  submitBtn.className = "btn btn-primary";
  submitBtn.textContent = isEdit
    ? t("saveChangesBtn")
    : t("createDraftSubmitBtn");

  actions.append(cancelBtn, submitBtn);
  form.append(
    titleGroup,
    idGroup,
    descGroup,
    rowTwo,
    rowThree,
    errorBox,
    actions
  );

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    errorBox.textContent = "";

    const title = titleInput.value.trim();
    if (!title) {
      errorBox.textContent = t("errTitleRequired");
      titleInput.focus();
      return;
    }

    const id = isEdit ? existingMeta.id : slugifyId(idInput.value || title);
    if (!id) {
      errorBox.textContent = t("errIdRequired");
      idInput.focus();
      return;
    }

    if (!isEdit && state.mechanics && state.mechanics[id]) {
      errorBox.textContent = t("errIdCollision", { id });
      idInput.focus();
      return;
    }

    const rawColor = colorHexInput.value.trim();
    const themeColor = HEX_COLOR_REGEX.test(rawColor)
      ? rawColor.toLowerCase()
      : "#3b82f6";

    const minVoters = Number(minVotersInput.value);
    if (!Number.isInteger(minVoters) || minVoters < 1) {
      errorBox.textContent = t("errMinVotersInvalid");
      minVotersInput.focus();
      return;
    }

    const icon = iconInput.value.trim() || "🧩";
    const description = descInput.value.trim();
    const tags = parseTagsInput(tagsInput.value);

    submitBtn.disabled = true;
    submitBtn.textContent = isEdit ? t("savingBtn") : t("creatingBtn");

    try {
      if (isEdit) {
        await updateMechanicInfo(id, {
          title,
          description,
          icon,
          themeColor,
          tags,
          minVoters,
        });
        showToast(t("updatedMechanicToast", { title }), "success");
      } else {
        await saveMechanicMetadata(id, {
          id,
          title,
          description,
          themeColor,
          icon,
          tags,
          minVoters,
          archived: false,
          createdAt: Date.now(),
          questions: [],
        });
        showToast(t("createdDraftToast", { title }), "success");
      }
      modal.close();
    } catch (error) {
      errorBox.textContent = error?.message || t("errSaveMechanicFailed");
      submitBtn.disabled = false;
      submitBtn.textContent = isEdit
        ? t("saveChangesBtn")
        : t("createDraftSubmitBtn");
    }
  });

  modal.body.appendChild(form);
  titleInput.focus();
}

/**
 * Upload Mechanic JSON modal (drag-and-drop, file picker, or paste textarea).
 */
export function openUploadJsonModal(targetDraftMeta = null) {
  const modal = mountModal({
    title: targetDraftMeta
      ? t("uploadQuestionsModalTitle")
      : t("uploadNewMechanicModalTitle"),
    large: true,
  });
  if (!modal) return;

  let validatedMetadata = null;

  if (targetDraftMeta) {
    const targetInfo = document.createElement("p");
    targetInfo.className = "card-subtitle";
    targetInfo.textContent = t("uploadIntoDraftSubtitle", {
      title: targetDraftMeta.title,
      id: targetDraftMeta.id,
    });
    modal.body.appendChild(targetInfo);
  }

  // Dropzone + hidden file input
  const dropzone = document.createElement("div");
  dropzone.className = "dropzone";
  dropzone.tabIndex = 0;
  dropzone.setAttribute("role", "button");
  dropzone.setAttribute("aria-label", t("dropzoneAria"));

  const dzTitle = document.createElement("span");
  dzTitle.className = "dropzone-title";
  dzTitle.textContent = t("dropzoneTitle");

  const dzHint = document.createElement("span");
  dzHint.className = "dropzone-hint";
  dzHint.textContent = t("dropzoneHint");

  const fileInput = document.createElement("input");
  fileInput.type = "file";
  fileInput.accept = ".json,application/json";
  fileInput.className = "sr-only-input";

  dropzone.append(dzTitle, dzHint, fileInput);

  // Paste JSON textarea
  const pasteGroup = document.createElement("div");
  pasteGroup.className = "form-group";
  pasteGroup.style.marginTop = "14px";

  const pasteLabel = document.createElement("label");
  pasteLabel.htmlFor = "upload-json-textarea";
  pasteLabel.textContent = t("jsonPayloadLabel");

  const pasteInput = document.createElement("textarea");
  pasteInput.id = "upload-json-textarea";
  pasteInput.className = "textarea-input mono";
  pasteInput.rows = 8;
  pasteInput.placeholder = '{ "title": "...", "questions": [ ... ] }';

  pasteGroup.append(pasteLabel, pasteInput);

  // Validation error & preview containers
  const errorBox = document.createElement("div");
  errorBox.className = "form-error";
  errorBox.setAttribute("role", "alert");

  const previewBox = document.createElement("div");
  previewBox.className = "json-preview";
  previewBox.hidden = true;

  // Actions
  const actions = document.createElement("div");
  actions.className = "modal-actions";

  const cancelBtn = document.createElement("button");
  cancelBtn.type = "button";
  cancelBtn.className = "btn btn-ghost";
  cancelBtn.textContent = t("cancelBtn");
  cancelBtn.addEventListener("click", modal.close);

  const saveBtn = document.createElement("button");
  saveBtn.type = "button";
  saveBtn.className = "btn btn-primary";
  saveBtn.textContent = t("saveMechanicBtn");
  saveBtn.disabled = true;

  actions.append(cancelBtn, saveBtn);

  function renderErrors(errors) {
    errorBox.replaceChildren();
    if (!errors || errors.length === 0) {
      return;
    }
    if (errors.length === 1) {
      errorBox.textContent = errors[0];
      return;
    }
    const lead = document.createElement("strong");
    lead.textContent = t("jsonFixFollowing");
    const list = document.createElement("ul");
    list.className = "json-error-list";
    for (const msg of errors) {
      const li = document.createElement("li");
      li.textContent = msg;
      list.appendChild(li);
    }
    errorBox.append(lead, list);
  }

  function renderPreview(meta) {
    previewBox.replaceChildren();
    if (!meta) {
      previewBox.hidden = true;
      return;
    }

    const head = document.createElement("div");
    head.className = "json-preview-head";

    const iconEl = document.createElement("span");
    iconEl.className = "json-preview-icon";
    iconEl.textContent = meta.icon;

    const titleEl = document.createElement("span");
    titleEl.className = "json-preview-title";
    titleEl.textContent = meta.title;

    head.append(iconEl, titleEl);

    const metaRow = document.createElement("div");
    metaRow.className = "json-preview-meta";

    const idChip = document.createElement("span");
    idChip.className = "mono";
    idChip.textContent = t("jsonPreviewId", { id: meta.id });

    const qCountBadge = document.createElement("span");
    qCountBadge.className = "badge badge-success";
    qCountBadge.textContent = t("jsonPreviewQuestions", {
      count: meta.questions.length,
    });

    metaRow.append(idChip, qCountBadge);

    for (const tag of meta.tags) {
      const chip = document.createElement("span");
      chip.className = "tag-chip";
      chip.textContent = tag;
      metaRow.appendChild(chip);
    }

    previewBox.append(head, metaRow);
    previewBox.hidden = false;
  }

  function validateRawText(rawText) {
    validatedMetadata = null;
    saveBtn.disabled = true;
    renderPreview(null);
    renderErrors([]);

    const trimmed = String(rawText ?? "").trim();
    if (!trimmed) {
      return;
    }

    let parsed;
    try {
      parsed = JSON.parse(trimmed);
    } catch (err) {
      renderErrors([t("jsonSyntaxError", { message: err.message })]);
      return;
    }

    const result = validateAndNormalizeMechanicJson(parsed, targetDraftMeta);
    if (!result.ok) {
      renderErrors(result.errors);
      return;
    }

    const { metadata } = result;

    if (!targetDraftMeta) {
      const existing = state.mechanics?.[metadata.id];
      const existingQuestions = existing?.metadata?.questions;
      if (Array.isArray(existingQuestions) && existingQuestions.length > 0) {
        renderErrors([t("jsonOverwriteBlocked", { id: metadata.id })]);
        return;
      }
    }

    validatedMetadata = metadata;
    renderPreview(metadata);
    saveBtn.disabled = false;
  }

  async function handleFile(file) {
    if (!file) return;
    try {
      const text = await file.text();
      pasteInput.value = text;
      dzTitle.textContent = t("dropzoneLoadedFile", { name: file.name });
      validateRawText(text);
    } catch {
      renderErrors([t("jsonFileReadError")]);
    }
  }

  dropzone.addEventListener("click", () => {
    fileInput.click();
  });
  dropzone.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      fileInput.click();
    }
  });
  fileInput.addEventListener("change", () => {
    const file = fileInput.files?.[0];
    if (file) {
      handleFile(file);
    }
  });

  dropzone.addEventListener("dragover", (event) => {
    event.preventDefault();
    dropzone.classList.add("dropzone-active");
  });
  dropzone.addEventListener("dragleave", () => {
    dropzone.classList.remove("dropzone-active");
  });
  dropzone.addEventListener("drop", (event) => {
    event.preventDefault();
    dropzone.classList.remove("dropzone-active");
    const file = event.dataTransfer?.files?.[0];
    if (file) {
      handleFile(file);
    }
  });

  pasteInput.addEventListener("input", () => {
    validateRawText(pasteInput.value);
  });

  saveBtn.addEventListener("click", async () => {
    if (!validatedMetadata) return;
    renderErrors([]);
    saveBtn.disabled = true;
    cancelBtn.disabled = true;
    saveBtn.textContent = t("savingBtn");

    try {
      await saveMechanicMetadata(validatedMetadata.id, validatedMetadata);
      showToast(
        t("savedMechanicToast", {
          title: validatedMetadata.title,
          count: validatedMetadata.questions.length,
        }),
        "success"
      );
      modal.close();
    } catch (error) {
      renderErrors([error?.message || t("saveMechanicFirebaseError")]);
      saveBtn.disabled = false;
      cancelBtn.disabled = false;
      saveBtn.textContent = t("saveMechanicBtn");
    }
  });

  modal.body.append(dropzone, pasteGroup, errorBox, previewBox, actions);
  pasteInput.focus();
}

/**
 * Manage Roles modal: rename, remove, add, reset defaults, clear role claims, and save.
 */
export function openManageRolesModal() {
  const modal = mountModal({ title: t("manageRolesModalTitle"), large: true });
  if (!modal) return;

  let draftRoles = [
    ...(Array.isArray(state.roles) ? state.roles : DEFAULT_ROLES),
  ];

  const subtitle = document.createElement("p");
  subtitle.className = "card-subtitle";
  subtitle.textContent = t("manageRolesSubtitle");

  const listEl = document.createElement("div");
  listEl.className = "role-editor-list";

  const addRow = document.createElement("div");
  addRow.className = "role-add-row";

  const addInput = document.createElement("input");
  addInput.type = "text";
  addInput.className = "text-input";
  addInput.placeholder = t("newRolePlaceholder");
  addInput.setAttribute("aria-label", t("newRoleAria"));

  const addBtn = document.createElement("button");
  addBtn.type = "button";
  addBtn.className = "btn btn-ghost";
  addBtn.textContent = t("addRoleBtn");

  addRow.append(addInput, addBtn);

  const errorBox = document.createElement("p");
  errorBox.className = "form-error";
  errorBox.setAttribute("role", "alert");

  function renderList() {
    listEl.replaceChildren();
    draftRoles.forEach((roleName, index) => {
      const row = document.createElement("div");
      row.className = "role-editor-row";

      const input = document.createElement("input");
      input.type = "text";
      input.className = "text-input";
      input.value = roleName;
      input.setAttribute("aria-label", t("roleIndexAria", { index: index + 1 }));
      input.addEventListener("input", () => {
        draftRoles[index] = input.value;
      });

      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "btn btn-danger-ghost";
      removeBtn.textContent = "✕";
      removeBtn.setAttribute(
        "aria-label",
        t("removeRoleAria", { role: roleName || index + 1 })
      );
      removeBtn.addEventListener("click", () => {
        draftRoles.splice(index, 1);
        renderList();
      });

      row.append(input, removeBtn);
      listEl.appendChild(row);
    });
  }

  function handleAddRole() {
    errorBox.textContent = "";
    const trimmed = addInput.value.trim();
    if (!trimmed) {
      errorBox.textContent = t("errEnterRoleName");
      addInput.focus();
      return;
    }
    const exists = draftRoles.some(
      (r) => r.trim().toLowerCase() === trimmed.toLowerCase()
    );
    if (exists) {
      errorBox.textContent = t("errRoleExists", { role: trimmed });
      addInput.focus();
      return;
    }
    draftRoles.push(trimmed);
    addInput.value = "";
    renderList();
    addInput.focus();
  }

  addBtn.addEventListener("click", handleAddRole);
  addInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      handleAddRole();
    }
  });

  const actions = document.createElement("div");
  actions.className = "modal-actions-spread";

  const leftGroup = document.createElement("div");
  leftGroup.className = "modal-actions-group";

  const resetBtn = document.createElement("button");
  resetBtn.type = "button";
  resetBtn.className = "btn btn-ghost";
  resetBtn.textContent = t("resetDefaultsBtn");
  resetBtn.addEventListener("click", () => {
    errorBox.textContent = "";
    draftRoles = [...DEFAULT_ROLES];
    renderList();
  });

  const clearClaimsBtn = document.createElement("button");
  clearClaimsBtn.type = "button";
  clearClaimsBtn.className = "btn btn-danger-ghost";
  clearClaimsBtn.textContent = t("clearRoleClaimsBtn");
  clearClaimsBtn.setAttribute("data-clear-role-claims", "true");
  clearClaimsBtn.addEventListener("click", () => {
    openConfirmModal({
      title: t("clearRoleClaimsTitle"),
      message: t("clearRoleClaimsMessage"),
      confirmLabel: t("clearRoleClaimsConfirm"),
      danger: true,
      onConfirm: async () => {
        await clearAllRoleClaims();
        showToast(t("clearRoleClaimsToast"), "info");
      },
    });
  });

  leftGroup.append(resetBtn, clearClaimsBtn);

  const rightGroup = document.createElement("div");
  rightGroup.className = "modal-actions-group";

  const cancelBtn = document.createElement("button");
  cancelBtn.type = "button";
  cancelBtn.className = "btn btn-ghost";
  cancelBtn.textContent = t("cancelBtn");
  cancelBtn.addEventListener("click", modal.close);

  const saveBtn = document.createElement("button");
  saveBtn.type = "button";
  saveBtn.className = "btn btn-primary";
  saveBtn.textContent = t("saveRolesBtn");

  saveBtn.addEventListener("click", async () => {
    errorBox.textContent = "";

    const cleaned = [];
    const seen = new Set();

    for (let i = 0; i < draftRoles.length; i += 1) {
      const val = String(draftRoles[i] ?? "").trim();
      if (!val) {
        errorBox.textContent = t("errEmptyRoleAt", { index: i + 1 });
        return;
      }
      const key = val.toLowerCase();
      if (seen.has(key)) {
        errorBox.textContent = t("errDuplicateRole", { role: val });
        return;
      }
      seen.add(key);
      cleaned.push(val);
    }

    if (cleaned.length === 0) {
      errorBox.textContent = t("errAtLeastOneRole");
      return;
    }

    saveBtn.disabled = true;
    cancelBtn.disabled = true;
    resetBtn.disabled = true;
    clearClaimsBtn.disabled = true;
    saveBtn.textContent = t("savingBtn");

    try {
      await saveRoles(cleaned);
      showToast(t("rolesUpdatedToast"), "success");
      modal.close();
    } catch (error) {
      errorBox.textContent = error?.message || t("errSaveRolesFailed");
      saveBtn.disabled = false;
      cancelBtn.disabled = false;
      resetBtn.disabled = false;
      clearClaimsBtn.disabled = false;
      saveBtn.textContent = t("saveRolesBtn");
    }
  });

  rightGroup.append(cancelBtn, saveBtn);
  actions.append(leftGroup, rightGroup);

  renderList();
  modal.body.append(subtitle, listEl, addRow, errorBox, actions);
  addInput.focus();
}

function questionHasExistingData(qId, mech) {
  if (!qId || !mech) return false;
  const hasVotes =
    mech.votes?.[qId] && Object.keys(mech.votes[qId]).length > 0;
  const hasFinalVotes =
    mech.finalVotes?.[qId] && Object.keys(mech.finalVotes[qId]).length > 0;
  const hasDecision = Boolean(mech.decisions?.[qId]);
  const hasComments =
    mech.comments?.[qId] && Object.keys(mech.comments[qId]).length > 0;
  return Boolean(hasVotes || hasFinalVotes || hasDecision || hasComments);
}

function optionHasExistingVotes(qId, optId, mech) {
  if (!qId || !optId || !mech) return false;
  if (mech.votes?.[qId]) {
    for (const vote of Object.values(mech.votes[qId])) {
      if (vote?.options?.[optId]) return true;
    }
  }
  if (mech.finalVotes?.[qId]) {
    for (const vote of Object.values(mech.finalVotes[qId])) {
      if (vote?.optionId === optId) return true;
    }
  }
  if (mech.decisions?.[qId]?.optionId === optId) {
    return true;
  }
  return false;
}

/**
 * In-Place Question Editor modal (Admin Only):
 * Edit wording/tags/descriptions/options, add new questions/options, or delete
 * individual questions without wiping votes on untouched questions.
 */
export function openEditQuestionsModal(mech) {
  if (!mech?.metadata) return;
  const meta = mech.metadata;

  const modal = mountModal({
    title: t("editQuestionsModalTitle", { title: meta.title || meta.id }),
    extraClass: "modal-editor",
  });
  if (!modal) return;

  const originalQuestions = Array.isArray(meta.questions) ? meta.questions : [];
  const originalQIds = new Set(originalQuestions.map((q) => q.id));

  // Deep-copy working list
  const workingQuestions = originalQuestions.map((q) => ({
    id: q.id,
    tag: typeof q.tag === "string" ? q.tag : "",
    text: typeof q.text === "string" ? q.text : "",
    description: typeof q.description === "string" ? q.description : "",
    mediaUrl: typeof q.mediaUrl === "string" ? q.mediaUrl : "",
    options: (Array.isArray(q.options) ? q.options : []).map((opt) => ({
      id: opt.id,
      text: typeof opt.text === "string" ? opt.text : "",
      isCustom: opt.isCustom === true,
    })),
  }));

  const deletedIds = new Set();
  const expandedQIds = new Set(
    workingQuestions.length > 0 ? [workingQuestions[0].id] : []
  );
  const usedOptIdsByQ = new Map();
  for (const q of workingQuestions) {
    usedOptIdsByQ.set(q.id, new Set(q.options.map((o) => o.id)));
  }

  let pendingDeleteQId = null;
  let pendingDeleteOptKey = null;

  function generateNextQuestionId() {
    let maxNum = 0;
    const allIds = [...workingQuestions.map((q) => q.id), ...deletedIds];
    for (const id of allIds) {
      const m = String(id).match(/^q(\d+)$/i);
      if (m) {
        const num = Number(m[1]);
        if (num > maxNum) maxNum = num;
      }
    }
    let candidate = `q${maxNum + 1}`;
    const taken = new Set(allIds);
    while (taken.has(candidate)) {
      maxNum += 1;
      candidate = `q${maxNum + 1}`;
    }
    return candidate;
  }

  function generateNextOptionId(qId) {
    if (!usedOptIdsByQ.has(qId)) {
      usedOptIdsByQ.set(qId, new Set());
    }
    const used = usedOptIdsByQ.get(qId);
    for (let i = 0; i < 26; i += 1) {
      const cand = `opt${String.fromCharCode(65 + i)}`;
      if (!used.has(cand)) {
        used.add(cand);
        return cand;
      }
    }
    let idx = 27;
    while (used.has(`opt${idx}`)) {
      idx += 1;
    }
    const cand = `opt${idx}`;
    used.add(cand);
    return cand;
  }

  const subtitle = document.createElement("p");
  subtitle.className = "card-subtitle";
  subtitle.textContent = t("editQuestionsSubtitle");

  const listEl = document.createElement("div");
  listEl.className = "q-editor-list";

  const addBar = document.createElement("div");
  addBar.className = "q-editor-add-bar";

  const addQuestionBtn = document.createElement("button");
  addQuestionBtn.type = "button";
  addQuestionBtn.className = "btn btn-ghost";
  addQuestionBtn.textContent = t("addQuestionBtn");
  addQuestionBtn.setAttribute("data-editor-add-q", "true");
  addBar.appendChild(addQuestionBtn);

  const errorBox = document.createElement("p");
  errorBox.className = "form-error";
  errorBox.setAttribute("role", "alert");

  const actions = document.createElement("div");
  actions.className = "modal-actions";

  const cancelBtn = document.createElement("button");
  cancelBtn.type = "button";
  cancelBtn.className = "btn btn-ghost";
  cancelBtn.textContent = t("cancelBtn");
  cancelBtn.addEventListener("click", modal.close);

  const saveBtn = document.createElement("button");
  saveBtn.type = "button";
  saveBtn.className = "btn btn-primary";
  saveBtn.textContent = t("saveChangesBtn");
  saveBtn.setAttribute("data-editor-save", "true");

  actions.append(cancelBtn, saveBtn);

  function renderEditorList(focusQuestionId = null, focusOptId = null) {
    listEl.replaceChildren();
    const qPrefix = t("qPrefix");

    workingQuestions.forEach((q, qIdx) => {
      const qNum = qIdx + 1;
      const isExpanded = expandedQIds.has(q.id);
      const hasData = questionHasExistingData(q.id, mech);

      const item = document.createElement("div");
      item.className = "q-editor-item";
      item.setAttribute("data-editor-q", q.id);

      // Accordion Header
      const head = document.createElement("div");
      head.className = "q-editor-head";

      const toggleBtn = document.createElement("button");
      toggleBtn.type = "button";
      toggleBtn.className = "q-editor-toggle";
      toggleBtn.setAttribute("aria-expanded", String(isExpanded));

      const numBadge = document.createElement("span");
      numBadge.className = "question-number-badge";
      numBadge.textContent = `${qPrefix}${qNum}`;

      const previewSpan = document.createElement("span");
      previewSpan.className = "q-editor-preview";
      previewSpan.textContent = q.text || t("questionTextFieldPlaceholder");

      const chevron = document.createElement("span");
      chevron.className = "muted";
      chevron.textContent = isExpanded ? "▾" : "▸";

      toggleBtn.append(numBadge, previewSpan, chevron);
      toggleBtn.addEventListener("click", () => {
        if (expandedQIds.has(q.id)) {
          expandedQIds.delete(q.id);
        } else {
          expandedQIds.add(q.id);
        }
        renderEditorList();
      });

      const headActions = document.createElement("div");
      headActions.className = "q-editor-head-actions";

      if (hasData) {
        const dataBadge = document.createElement("span");
        dataBadge.className = "badge badge-neutral";
        dataBadge.textContent = t("questionHasDataBadge");
        headActions.appendChild(dataBadge);
      }

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "btn btn-sm btn-danger-ghost";
      delBtn.textContent = t("deleteQuestionBtn");
      delBtn.setAttribute("aria-label", t("deleteQuestionAria", { num: qNum }));
      delBtn.setAttribute("data-editor-del-q", q.id);
      delBtn.addEventListener("click", () => {
        if (workingQuestions.length <= 1) {
          showToast(t("minOneQuestionToast"), "info");
          return;
        }
        if (hasData) {
          pendingDeleteQId = q.id;
          renderEditorList();
          return;
        }
        workingQuestions.splice(qIdx, 1);
        if (originalQIds.has(q.id)) {
          deletedIds.add(q.id);
        }
        expandedQIds.delete(q.id);
        pendingDeleteQId = null;
        renderEditorList();
      });

      headActions.appendChild(delBtn);
      head.append(toggleBtn, headActions);
      item.appendChild(head);

      // Inline delete warning bar when deleting a question with votes/comments
      if (pendingDeleteQId === q.id) {
        const warnBar = document.createElement("div");
        warnBar.className = "q-editor-warn-bar";

        const warnMsg = document.createElement("span");
        warnMsg.textContent = t("deleteQuestionHasDataConfirm");

        const warnActions = document.createElement("div");
        warnActions.className = "q-editor-warn-actions";

        const cancelDelBtn = document.createElement("button");
        cancelDelBtn.type = "button";
        cancelDelBtn.className = "btn btn-sm btn-ghost";
        cancelDelBtn.textContent = t("cancelBtn");
        cancelDelBtn.addEventListener("click", () => {
          pendingDeleteQId = null;
          renderEditorList();
        });

        const confirmDelBtn = document.createElement("button");
        confirmDelBtn.type = "button";
        confirmDelBtn.className = "btn btn-sm btn-danger";
        confirmDelBtn.textContent = t("confirmDeleteInlineBtn");
        confirmDelBtn.setAttribute("data-editor-confirm-del-q", q.id);
        confirmDelBtn.addEventListener("click", () => {
          workingQuestions.splice(qIdx, 1);
          if (originalQIds.has(q.id)) {
            deletedIds.add(q.id);
          }
          expandedQIds.delete(q.id);
          pendingDeleteQId = null;
          renderEditorList();
        });

        warnActions.append(cancelDelBtn, confirmDelBtn);
        warnBar.append(warnMsg, warnActions);
        item.appendChild(warnBar);
      }

      // Expanded Question Body
      const body = document.createElement("div");
      body.className = "q-editor-body";
      body.hidden = !isExpanded;

      // Question Text
      const textGroup = document.createElement("div");
      textGroup.className = "form-group";
      textGroup.style.marginBottom = "0";
      const textLabel = document.createElement("label");
      textLabel.textContent = t("questionTextFieldLabel");
      const textInput = document.createElement("input");
      textInput.type = "text";
      textInput.className = "text-input";
      textInput.placeholder = t("questionTextFieldPlaceholder");
      textInput.value = q.text;
      textInput.setAttribute("data-editor-q-text", q.id);
      textInput.addEventListener("input", () => {
        q.text = textInput.value;
        previewSpan.textContent =
          q.text.trim() || t("questionTextFieldPlaceholder");
      });
      textGroup.append(textLabel, textInput);

      // Tag + Description row
      const metaRow = document.createElement("div");
      metaRow.className = "form-row-2";

      const tagGroup = document.createElement("div");
      tagGroup.className = "form-group";
      tagGroup.style.marginBottom = "0";
      const tagLabel = document.createElement("label");
      tagLabel.textContent = t("questionTagFieldLabel");
      const tagInput = document.createElement("input");
      tagInput.type = "text";
      tagInput.className = "text-input";
      tagInput.placeholder = t("questionTagFieldPlaceholder");
      tagInput.value = q.tag;
      tagInput.setAttribute("data-editor-q-tag", q.id);
      tagInput.addEventListener("input", () => {
        q.tag = tagInput.value;
      });
      tagGroup.append(tagLabel, tagInput);

      const descGroup = document.createElement("div");
      descGroup.className = "form-group";
      descGroup.style.marginBottom = "0";
      const descLabel = document.createElement("label");
      descLabel.textContent = t("questionDescFieldLabel");
      const descInput = document.createElement("input");
      descInput.type = "text";
      descInput.className = "text-input";
      descInput.placeholder = t("questionDescFieldPlaceholder");
      descInput.value = q.description;
      descInput.setAttribute("data-editor-q-desc", q.id);
      descInput.addEventListener("input", () => {
        q.description = descInput.value;
      });
      descGroup.append(descLabel, descInput);

      metaRow.append(tagGroup, descGroup);

      // Options List
      const optsWrap = document.createElement("div");
      optsWrap.className = "q-editor-options";

      const optsHeading = document.createElement("label");
      optsHeading.className = "form-hint";
      optsHeading.style.fontWeight = "600";
      optsHeading.textContent = t("questionOptionsLabel");
      optsWrap.appendChild(optsHeading);

      q.options.forEach((opt, optIdx) => {
        const optKey = `${q.id}::${opt.id}`;
        const letter = getOptionLetter(optIdx);

        const optRow = document.createElement("div");
        optRow.className = "q-editor-opt-row";

        const letterChip = document.createElement("span");
        letterChip.className = "option-letter";
        letterChip.textContent = letter;

        const optInput = document.createElement("input");
        optInput.type = "text";
        optInput.className = "text-input";
        optInput.placeholder = t("optionTextPlaceholder");
        optInput.value = opt.text;
        optInput.setAttribute("data-editor-opt-text", `${q.id}::${opt.id}`);
        optInput.addEventListener("input", () => {
          opt.text = optInput.value;
        });

        const customLabel = document.createElement("label");
        customLabel.className = "q-editor-custom-label";
        const customCb = document.createElement("input");
        customCb.type = "checkbox";
        customCb.checked = opt.isCustom === true;
        customCb.addEventListener("change", () => {
          opt.isCustom = customCb.checked;
        });
        const customTextSpan = document.createElement("span");
        customTextSpan.textContent = t("optionCustomCheckboxLabel");
        customLabel.append(customCb, customTextSpan);

        const removeOptBtn = document.createElement("button");
        removeOptBtn.type = "button";
        removeOptBtn.className = "btn btn-sm btn-danger-ghost";
        removeOptBtn.textContent = "✕";
        removeOptBtn.disabled = q.options.length <= 2;
        removeOptBtn.setAttribute(
          "aria-label",
          t("removeOptionAria", { letter })
        );
        removeOptBtn.addEventListener("click", () => {
          if (q.options.length <= 2) return;
          if (optionHasExistingVotes(q.id, opt.id, mech)) {
            pendingDeleteOptKey = optKey;
            renderEditorList();
            return;
          }
          q.options.splice(optIdx, 1);
          pendingDeleteOptKey = null;
          renderEditorList();
        });

        optRow.append(letterChip, optInput, customLabel, removeOptBtn);
        optsWrap.appendChild(optRow);

        if (pendingDeleteOptKey === optKey) {
          const optWarn = document.createElement("div");
          optWarn.className = "q-editor-warn-bar";
          const msgSpan = document.createElement("span");
          msgSpan.textContent = t("removeOptionHasVotesWarn");
          const warnBtns = document.createElement("div");
          warnBtns.className = "q-editor-warn-actions";

          const cancelOptDel = document.createElement("button");
          cancelOptDel.type = "button";
          cancelOptDel.className = "btn btn-sm btn-ghost";
          cancelOptDel.textContent = t("cancelBtn");
          cancelOptDel.addEventListener("click", () => {
            pendingDeleteOptKey = null;
            renderEditorList();
          });

          const confirmOptDel = document.createElement("button");
          confirmOptDel.type = "button";
          confirmOptDel.className = "btn btn-sm btn-danger";
          confirmOptDel.textContent = t("confirmDeleteInlineBtn");
          confirmOptDel.addEventListener("click", () => {
            q.options.splice(optIdx, 1);
            pendingDeleteOptKey = null;
            renderEditorList();
          });

          warnBtns.append(cancelOptDel, confirmOptDel);
          optWarn.append(msgSpan, warnBtns);
          optsWrap.appendChild(optWarn);
        }

        if (focusQuestionId === q.id && focusOptId === opt.id) {
          window.setTimeout(() => optInput.focus(), 0);
        }
      });

      const addOptBtn = document.createElement("button");
      addOptBtn.type = "button";
      addOptBtn.className = "btn btn-sm btn-ghost";
      addOptBtn.style.alignSelf = "flex-start";
      addOptBtn.textContent = t("addOptionBtn");
      addOptBtn.setAttribute("data-editor-add-opt", q.id);
      addOptBtn.addEventListener("click", () => {
        const newOptId = generateNextOptionId(q.id);
        q.options.push({ id: newOptId, text: "", isCustom: false });
        renderEditorList(q.id, newOptId);
      });
      optsWrap.appendChild(addOptBtn);

      body.append(textGroup, metaRow, optsWrap);
      item.appendChild(body);
      listEl.appendChild(item);

      if (focusQuestionId === q.id && !focusOptId) {
        window.setTimeout(() => {
          if (typeof item.scrollIntoView === "function") {
            item.scrollIntoView({ behavior: "smooth", block: "nearest" });
          }
          textInput.focus();
        }, 0);
      }
    });
  }

  addQuestionBtn.addEventListener("click", () => {
    const newId = generateNextQuestionId();
    const newQ = {
      id: newId,
      tag: "",
      text: "",
      description: "",
      mediaUrl: "",
      options: [
        { id: "optA", text: t("newQuestionDefaultOptA"), isCustom: false },
        { id: "optB", text: t("newQuestionDefaultOptB"), isCustom: false },
        { id: "optC", text: t("newQuestionDefaultOptC"), isCustom: false },
        { id: "optD", text: t("newQuestionDefaultOptD"), isCustom: true },
      ],
    };
    usedOptIdsByQ.set(newId, new Set(["optA", "optB", "optC", "optD"]));
    workingQuestions.push(newQ);
    expandedQIds.add(newId);
    renderEditorList(newId, null);
  });

  saveBtn.addEventListener("click", async () => {
    errorBox.textContent = "";

    const cleanedQuestions = [];
    const syncedDecisions = {};

    for (let i = 0; i < workingQuestions.length; i += 1) {
      const q = workingQuestions[i];
      const qNum = i + 1;
      const trimmedText = q.text.trim();
      if (!trimmedText) {
        expandedQIds.add(q.id);
        renderEditorList();
        errorBox.textContent = t("errEditQuestionEmptyText", { num: qNum });
        return;
      }
      if (!Array.isArray(q.options) || q.options.length < 2) {
        expandedQIds.add(q.id);
        renderEditorList();
        errorBox.textContent = t("errEditQuestionMinOpts", { num: qNum });
        return;
      }

      const cleanedOpts = [];
      for (let j = 0; j < q.options.length; j += 1) {
        const opt = q.options[j];
        const optText = opt.text.trim();
        if (!optText) {
          expandedQIds.add(q.id);
          renderEditorList();
          errorBox.textContent = t("errEditOptionEmptyText", {
            qNum,
            letter: getOptionLetter(j),
          });
          return;
        }
        const cleanedOpt = { id: opt.id, text: optText };
        if (opt.isCustom === true) {
          cleanedOpt.isCustom = true;
        }
        cleanedOpts.push(cleanedOpt);
      }

      const cleanedQ = {
        id: q.id,
        tag: q.tag.trim(),
        text: trimmedText,
        description: q.description.trim(),
        mediaUrl: q.mediaUrl || "",
        options: cleanedOpts,
      };
      cleanedQuestions.push(cleanedQ);

      // Sync finalized standard decision text if option wording changed
      const existingDecision = mech.decisions?.[q.id];
      if (existingDecision && existingDecision.optionId) {
        const matchingOpt = cleanedOpts.find(
          (o) => o.id === existingDecision.optionId
        );
        if (
          matchingOpt &&
          !matchingOpt.isCustom &&
          matchingOpt.text !== existingDecision.text
        ) {
          syncedDecisions[q.id] = matchingOpt.text;
        }
      }
    }

    saveBtn.disabled = true;
    cancelBtn.disabled = true;
    addQuestionBtn.disabled = true;
    saveBtn.textContent = t("savingBtn");

    try {
      await saveEditedQuestions(
        meta.id,
        cleanedQuestions,
        [...deletedIds],
        syncedDecisions
      );
      showToast(t("questionsUpdatedToast"), "success");
      modal.close();
    } catch (error) {
      errorBox.textContent = error?.message || t("questionsSaveError");
      saveBtn.disabled = false;
      cancelBtn.disabled = false;
      addQuestionBtn.disabled = false;
      saveBtn.textContent = t("saveChangesBtn");
    }
  });

  renderEditorList();
  modal.body.append(subtitle, listEl, addBar, errorBox, actions);
}
