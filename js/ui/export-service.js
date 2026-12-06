import { state } from "../state.js";
import { t, formatDecisionAttribution } from "../i18n.js";
import { escapeHtml, slugifyId } from "../utils/json-validator.js";
import {
  getMechanicStats,
  getQuestionPhaseState,
  getOptionLetter,
} from "../utils/conflict-utils.js";
import { showToast } from "./toast.js";

let activeExportModalClose = null;

function getUndecidedStageLabelEn(phase) {
  if (phase.stage === "round2") {
    return phase.round2.status === "conflict"
      ? "Round 2 — Conflict"
      : "Round 2 — Final Vote";
  }

  switch (phase.round1.status) {
    case "conflict":
      return "Round 1 — Conflict";
    case "aligned":
      return "Round 1 — Aligned";
    case "waiting":
      return "Round 1 — 1 Vote";
    default:
      return "No Votes";
  }
}

function getUndecidedStageLabelLocalized(phase) {
  if (phase.stage === "round2") {
    return phase.round2.status === "conflict"
      ? t("pdfStageRound2Conflict")
      : t("pdfStageRound2Final");
  }

  switch (phase.round1.status) {
    case "conflict":
      return t("pdfStageRound1Conflict");
    case "aligned":
      return t("pdfStageRound1Aligned");
    case "waiting":
      return t("pdfStageRound1OneVote");
    default:
      return t("pdfStageNoVotes");
  }
}

function getSortedCommentsForQuestion(mech, qId) {
  const rawComments =
    mech?.comments?.[qId] && typeof mech.comments[qId] === "object"
      ? mech.comments[qId]
      : {};
  return Object.entries(rawComments)
    .filter(([, c]) => c && typeof c === "object" && typeof c.text === "string")
    .map(([, c]) => ({
      role: c.role || c.roleKey || "Team",
      text: c.text.trim(),
      createdAt: Number(c.createdAt) || 0,
    }))
    .filter((c) => c.text.length > 0)
    .sort((a, b) => a.createdAt - b.createdAt);
}

/**
 * Generates clean, structured Markdown TDD input for LLMs.
 * Intentionally stays in English regardless of active UI language.
 */
export function buildTddPromptMarkdown(mech, options = {}) {
  const {
    includeNotes = true,
    includeOptions = false,
    includeComments = false,
  } = options;

  const meta = mech?.metadata || {};
  const title = meta.title || meta.id || "Untitled Mechanic";
  const tags = Array.isArray(meta.tags) ? meta.tags : [];
  const description =
    typeof meta.description === "string" ? meta.description.trim() : "";
  const questions = Array.isArray(meta.questions) ? meta.questions : [];
  const stats = getMechanicStats(mech);
  const undecidedCount = Math.max(0, stats.totalQuestions - stats.finalizedCount);

  const lines = [];
  lines.push(`# Technical Design Document (TDD) Input: ${title}`);
  lines.push("");

  if (tags.length > 0) {
    lines.push(`**Tags:** ${tags.join(", ")}`);
  }

  const statusSuffix =
    undecidedCount > 0 ? ` (${undecidedCount} UNDECIDED)` : "";
  lines.push(
    `**Status:** ${stats.finalizedCount}/${stats.totalQuestions} Finalized${statusSuffix}`
  );

  if (description) {
    lines.push(`**Overview:** ${description}`);
  }

  lines.push("");
  lines.push("---");
  lines.push("");
  lines.push("## Design Decisions");

  questions.forEach((q, idx) => {
    if (!q || !q.id) return;
    const phase = getQuestionPhaseState(q, mech);
    const tagPart = q.tag ? ` [${q.tag}]` : "";

    lines.push("");
    lines.push(`### Q${idx + 1}${tagPart}: ${q.text || ""}`);

    if (q.description && q.description.trim()) {
      lines.push(`*${q.description.trim()}*`);
    }

    if (phase.stage === "finalized" && phase.decision) {
      const label = phase.decision.optionLabel || "Final";
      const choiceText = phase.decision.text || phase.decision.optionId || "";
      lines.push(`- **Decision:** ${label} — ${choiceText}`);

      if (includeNotes && phase.decision.note && phase.decision.note.trim()) {
        lines.push(`- **Note:** ${phase.decision.note.trim()}`);
      }
    } else {
      const stageLabel = getUndecidedStageLabelEn(phase);
      lines.push(`- **Decision:** [UNDECIDED] *(${stageLabel})*`);
    }

    const qOptions = Array.isArray(q.options) ? q.options : [];
    if (includeOptions && qOptions.length > 0) {
      lines.push("- **All Options:**");
      qOptions.forEach((opt, optIdx) => {
        lines.push(`  - ${getOptionLetter(optIdx)}: ${opt?.text || ""}`);
      });
    }

    if (includeComments) {
      const comments = getSortedCommentsForQuestion(mech, q.id);
      if (comments.length > 0) {
        lines.push("- **Comments:**");
        for (const comment of comments) {
          lines.push(`  - ${comment.role}: ${comment.text}`);
        }
      }
    }
  });

  lines.push("");
  lines.push("---");
  lines.push("");
  lines.push("## Instructions for TDD Generation");
  lines.push(
    "Based on the finalized design decisions above, produce a concise Technical Design Document (TDD) covering:"
  );
  lines.push(
    "1. Recommended architecture, state machine / data structures, and tunable parameters."
  );
  lines.push("2. Core gameplay loop / update logic and edge cases.");
  lines.push(
    "3. Explicitly flag placeholders/assumptions for any `[UNDECIDED]` items."
  );

  return lines.join("\n");
}

async function copyTextToClipboard(text) {
  if (
    navigator.clipboard &&
    typeof navigator.clipboard.writeText === "function"
  ) {
    await navigator.clipboard.writeText(text);
    return;
  }

  const temp = document.createElement("textarea");
  temp.value = text;
  temp.setAttribute("readonly", "");
  temp.style.position = "fixed";
  temp.style.opacity = "0";
  document.body.appendChild(temp);
  temp.select();
  document.execCommand("copy");
  temp.remove();
}

function downloadMarkdownFile(filename, content) {
  const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}

/**
 * Opens the wide editable TDD Prompt Preview & Copy modal inside #modal-root.
 * Modal UI chrome follows TR / EN, while textarea Markdown stays in English.
 */
export function openTddPromptModal(mech) {
  const modalRoot = document.getElementById("modal-root");
  if (!modalRoot || !mech?.metadata) {
    return;
  }

  if (activeExportModalClose) {
    activeExportModalClose();
  }

  const previouslyFocused =
    document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;

  const meta = mech.metadata;
  const stats = getMechanicStats(mech);
  const undecidedCount = Math.max(0, stats.totalQuestions - stats.finalizedCount);

  const currentOptions = {
    includeNotes: true,
    includeOptions: false,
    includeComments: false,
  };

  const backdrop = document.createElement("div");
  backdrop.className = "modal-backdrop";

  const dialog = document.createElement("div");
  dialog.className = "modal-card modal-wide";
  dialog.setAttribute("role", "dialog");
  dialog.setAttribute("aria-modal", "true");
  dialog.setAttribute("aria-labelledby", "tdd-export-modal-title");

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
    if (activeExportModalClose === close) {
      activeExportModalClose = null;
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
  activeExportModalClose = close;

  // Header
  const header = document.createElement("div");
  header.className = "modal-header";

  const titleEl = document.createElement("h2");
  titleEl.id = "tdd-export-modal-title";
  titleEl.className = "card-title";
  titleEl.textContent = t("tddModalTitle", { title: meta.title || meta.id });

  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "btn btn-ghost modal-close";
  closeBtn.setAttribute("aria-label", t("closeModalAria"));
  closeBtn.textContent = "×";
  closeBtn.addEventListener("click", close);

  header.append(titleEl, closeBtn);

  // Quick Toggle Bar
  const toggleBar = document.createElement("div");
  toggleBar.className = "tdd-toggle-bar";

  const checksWrap = document.createElement("div");
  checksWrap.className = "tdd-toggle-checks";

  const textarea = document.createElement("textarea");
  textarea.id = "tdd-prompt-textarea";
  textarea.className = "textarea-input tdd-textarea";
  textarea.setAttribute("aria-label", t("tddTextareaAria"));

  const regeneratePrompt = () => {
    textarea.value = buildTddPromptMarkdown(mech, currentOptions);
  };

  const makeToggle = (id, labelText, optionKey, initialChecked) => {
    const label = document.createElement("label");
    label.className = "tdd-checkbox-label";
    label.htmlFor = id;

    const cb = document.createElement("input");
    cb.id = id;
    cb.type = "checkbox";
    cb.checked = initialChecked;
    cb.addEventListener("change", () => {
      currentOptions[optionKey] = cb.checked;
      regeneratePrompt();
    });

    const span = document.createElement("span");
    span.textContent = labelText;

    label.append(cb, span);
    return label;
  };

  checksWrap.append(
    makeToggle("tdd-opt-notes", t("tddOptNotes"), "includeNotes", true),
    makeToggle(
      "tdd-opt-all-options",
      t("tddOptAllOptions"),
      "includeOptions",
      false
    ),
    makeToggle(
      "tdd-opt-comments",
      t("tddOptComments"),
      "includeComments",
      false
    )
  );

  toggleBar.appendChild(checksWrap);

  if (undecidedCount > 0) {
    const warnBadge = document.createElement("span");
    warnBadge.className = "badge badge-warning";
    warnBadge.textContent = t("tddUndecidedWarn", { count: undecidedCount });
    toggleBar.appendChild(warnBadge);
  }

  regeneratePrompt();

  // Footer Actions
  const actions = document.createElement("div");
  actions.className = "modal-actions-spread";

  const resetBtn = document.createElement("button");
  resetBtn.type = "button";
  resetBtn.className = "btn btn-ghost";
  resetBtn.textContent = t("resetBtn");
  resetBtn.addEventListener("click", () => {
    regeneratePrompt();
    showToast(t("promptResetToast"), "info");
  });

  const rightGroup = document.createElement("div");
  rightGroup.className = "modal-actions-group";

  const cancelBtn = document.createElement("button");
  cancelBtn.type = "button";
  cancelBtn.className = "btn btn-ghost";
  cancelBtn.textContent = t("cancelBtn");
  cancelBtn.addEventListener("click", close);

  const downloadBtn = document.createElement("button");
  downloadBtn.type = "button";
  downloadBtn.className = "btn btn-ghost";
  downloadBtn.textContent = t("downloadMdBtn");
  downloadBtn.addEventListener("click", () => {
    const slug = slugifyId(meta.title || meta.id) || "mechanic";
    const filename = `${slug}-tdd-prompt.md`;
    downloadMarkdownFile(filename, textarea.value);
    showToast(t("downloadedFileToast", { filename }), "success");
  });

  const copyBtn = document.createElement("button");
  copyBtn.type = "button";
  copyBtn.className = "btn btn-primary";
  copyBtn.textContent = t("copyPromptBtn");
  copyBtn.addEventListener("click", async () => {
    try {
      await copyTextToClipboard(textarea.value);
      showToast(t("tddCopiedToast"), "success");
    } catch {
      showToast(t("copyClipboardErrorToast"), "error");
    }
  });

  rightGroup.append(cancelBtn, downloadBtn, copyBtn);
  actions.append(resetBtn, rightGroup);

  backdrop.addEventListener("click", (event) => {
    if (event.target === backdrop) {
      close();
    }
  });
  document.addEventListener("keydown", onKeyDown);

  dialog.append(header, toggleBar, textarea, actions);
  backdrop.appendChild(dialog);
  modalRoot.replaceChildren(backdrop);

  copyBtn.focus();
}

/**
 * Empties #print-root when leaving a mechanic view.
 */
export function clearPrintDocument() {
  const printRoot = document.getElementById("print-root");
  if (printRoot) {
    printRoot.replaceChildren();
  }
}

/**
 * Populates #print-root with a clean black-on-white A4 Official GDD spec
 * completely localized in the currently active language (TR or EN).
 */
export function populatePrintDocument(mech) {
  const printRoot = document.getElementById("print-root");
  if (!printRoot || !mech?.metadata) {
    return;
  }

  const meta = mech.metadata;
  const title = meta.title || meta.id || t("pdfUntitledMechanic");
  const tags = Array.isArray(meta.tags) ? meta.tags : [];
  const description =
    typeof meta.description === "string" ? meta.description.trim() : "";
  const questions = Array.isArray(meta.questions) ? meta.questions : [];
  const stats = getMechanicStats(mech);
  const undecidedCount = Math.max(0, stats.totalQuestions - stats.finalizedCount);
  const locale = state.lang === "en" ? "en-US" : "tr-TR";

  const docWrap = document.createElement("div");
  docWrap.className = "print-doc";
  docWrap.setAttribute("data-print-mech", escapeHtml(meta.id || ""));

  // 1. Print Header
  const header = document.createElement("header");
  header.className = "print-header";

  const kicker = document.createElement("p");
  kicker.className = "print-kicker";
  kicker.textContent = t("pdfKicker");

  const titleEl = document.createElement("h1");
  titleEl.className = "print-title";
  titleEl.textContent = title;

  header.append(kicker, titleEl);

  if (description) {
    const descEl = document.createElement("p");
    descEl.className = "print-desc";
    descEl.textContent = description;
    header.appendChild(descEl);
  }

  const metaRow = document.createElement("div");
  metaRow.className = "print-meta";

  const addMetaItem = (labelText, valueText) => {
    const span = document.createElement("span");
    const strong = document.createElement("strong");
    strong.textContent = `${labelText}: `;
    const val = document.createElement("span");
    val.textContent = valueText;
    span.append(strong, val);
    metaRow.appendChild(span);
  };

  if (tags.length > 0) {
    addMetaItem(t("pdfTagsLabel"), tags.join(", "));
  }
  addMetaItem(t("pdfExportDateLabel"), new Date().toLocaleDateString(locale));
  addMetaItem(
    t("pdfStatusLabel"),
    t("pdfStatusValue", {
      done: stats.finalizedCount,
      total: stats.totalQuestions,
    })
  );

  header.appendChild(metaRow);

  if (undecidedCount > 0) {
    const notice = document.createElement("div");
    notice.className = "print-undecided-notice";
    notice.textContent = t("pdfUndecidedNotice", { count: undecidedCount });
    header.appendChild(notice);
  }

  docWrap.appendChild(header);

  // 2. Questions List (Official Decisions & Localized UNDECIDED markers only)
  const questionsList = document.createElement("div");
  questionsList.className = "print-questions";
  const qPrefix = t("qPrefix");

  questions.forEach((q, idx) => {
    if (!q || !q.id) return;
    const phase = getQuestionPhaseState(q, mech);

    const qBlock = document.createElement("section");
    qBlock.className = "print-question";

    const qHead = document.createElement("div");
    qHead.className = "print-q-head";

    const qNum = document.createElement("span");
    qNum.className = "print-q-num";
    qNum.textContent = `${qPrefix}${idx + 1}`;
    qHead.appendChild(qNum);

    if (q.tag && q.tag.trim()) {
      const qTag = document.createElement("span");
      qTag.className = "print-q-tag";
      qTag.textContent = q.tag.trim();
      qHead.appendChild(qTag);
    }

    const qTitle = document.createElement("h2");
    qTitle.className = "print-q-text";
    qTitle.textContent = q.text || "";

    qBlock.append(qHead, qTitle);

    if (q.description && q.description.trim()) {
      const qDesc = document.createElement("p");
      qDesc.className = "print-q-desc";
      qDesc.textContent = q.description.trim();
      qBlock.appendChild(qDesc);
    }

    if (phase.stage === "finalized" && phase.decision) {
      const box = document.createElement("div");
      box.className = "print-decision-box";

      const decLine = document.createElement("p");
      decLine.className = "print-decision-line";

      const decStrong = document.createElement("strong");
      decStrong.textContent = `${t("pdfDecisionLabel")}: `;

      const decVal = document.createElement("span");
      const rawLabel = phase.decision.optionLabel || "";
      const displayLabel =
        rawLabel === "Custom" ? t("customOptionLabel") : rawLabel;
      const choiceText = phase.decision.text || phase.decision.optionId || "";
      decVal.textContent = displayLabel
        ? `${displayLabel} — ${choiceText}`
        : choiceText;

      decLine.append(decStrong, decVal);
      box.appendChild(decLine);

      if (phase.decision.note && phase.decision.note.trim()) {
        const noteP = document.createElement("p");
        noteP.className = "print-note";
        const noteStrong = document.createElement("strong");
        noteStrong.textContent = `${t("pdfNoteLabel")}: `;
        const noteVal = document.createElement("span");
        noteVal.textContent = phase.decision.note.trim();
        noteP.append(noteStrong, noteVal);
        box.appendChild(noteP);
      }

      const attrText = formatDecisionAttribution(phase.decision);
      if (attrText) {
        const attrP = document.createElement("p");
        attrP.className = "print-attribution";
        attrP.textContent = attrText;
        box.appendChild(attrP);
      }

      qBlock.appendChild(box);
    } else {
      const undecidedBox = document.createElement("div");
      undecidedBox.className = "print-undecided-box";

      const strong = document.createElement("strong");
      strong.textContent = t("pdfUndecidedTag");

      const stageSpan = document.createElement("span");
      stageSpan.textContent = ` — ${getUndecidedStageLabelLocalized(phase)}`;

      undecidedBox.append(strong, stageSpan);
      qBlock.appendChild(undecidedBox);
    }

    questionsList.appendChild(qBlock);
  });

  docWrap.appendChild(questionsList);
  printRoot.replaceChildren(docWrap);
}

/**
 * Populates the A4 print sheet, sets a clean PDF filename via document.title,
 * triggers window.print(), and restores the original title cleanly.
 */
export function exportMechanicToPdf(mech) {
  if (!mech?.metadata) {
    return;
  }

  populatePrintDocument(mech);

  const originalTitle = document.title;
  const mechTitle =
    mech.metadata.title || mech.metadata.id || t("pdfUntitledMechanic");
  document.title = `${mechTitle} - GDD`;

  let restored = false;
  const restoreTitle = () => {
    if (restored) return;
    restored = true;
    document.title = originalTitle;
    window.removeEventListener("afterprint", restoreTitle);
  };

  window.addEventListener("afterprint", restoreTitle);
  window.setTimeout(restoreTitle, 3000);

  window.print();
}
