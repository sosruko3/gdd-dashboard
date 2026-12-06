import { state } from "../state.js";
import { t, formatDecisionAttribution } from "../i18n.js";
import { roleToKey, linkifyEscapedText } from "../utils/json-validator.js";
import {
  getOptionLetter,
  getRound1Consensus,
  getQuestionRound2Summary,
  getQuestionPhaseState,
  getMechanicStats,
  hasRoleVotedOnQuestion,
  getUnvotedCountForRole,
} from "../utils/conflict-utils.js";
import {
  saveRound1Vote,
  removeRound1Vote,
  saveFinalVote,
  removeFinalVote,
  setQuestionRoundState,
  saveDecision,
  unlockQuestion,
  endRound1Batch,
  addQuestionComment,
  deleteQuestionComment,
} from "../firebase-service.js";
import { openConfirmModal, openEditQuestionsModal } from "./admin-modals.js";
import {
  openTddPromptModal,
  exportMechanicToPdf,
  populatePrintDocument,
  clearPrintDocument,
} from "./export-service.js";
import { showToast } from "./toast.js";

let mountedMechId = null;
let mountedQuestionsSignature = null;
let mountedLang = null;
let activeQuestionTag = "ALL";
let activeStatusFilter = "ALL";
let lastPatchedRoleKey = null;
let beforePrintHandler = null;

const mountedStageByQ = new Map();
const expandedComments = new Set();
const expandedHistory = new Set();
const expandedManualLock = new Set();
const dirtyCustomInputs = new Set();
const dirtyFinalInputs = new Set();
const dirtyLockInputs = new Set();

function buildDiscordUpdateText(mech) {
  const meta = mech?.metadata || {};
  const stats = getMechanicStats(mech);
  const icon = meta.icon || "🧩";
  const title = meta.title || meta.id || t("pdfUntitledMechanic");
  const qPrefix = t("qPrefix");

  const parts = [];
  const allFinalized =
    stats.totalQuestions > 0 && stats.finalizedCount === stats.totalQuestions;

  if (allFinalized) {
    parts.push(
      t("discordStatusAllFinalized", {
        done: stats.finalizedCount,
        total: stats.totalQuestions,
      })
    );
  } else {
    parts.push(
      t("discordStatusProgress", {
        done: stats.finalizedCount,
        total: stats.totalQuestions,
      })
    );
  }

  if (stats.conflictCount > 0) {
    const qLabels = stats.conflictedQuestions
      .map((cq) => `${qPrefix}${cq.index + 1}`)
      .join(", ");
    parts.push(
      t("discordConflictsPart", {
        count: stats.conflictCount,
        questions: qLabels,
      })
    );
  }

  if (stats.round2Count > 0) {
    parts.push(t("discordRound2Part", { count: stats.round2Count }));
  }

  const directUrl = window.location.href;
  return `${icon} **${title}** — ${parts.join(" | ")}\n👉 ${directUrl}`;
}

async function handleCopyDiscordUpdate(mech) {
  const text = buildDiscordUpdateText(mech);
  try {
    if (
      navigator.clipboard &&
      typeof navigator.clipboard.writeText === "function"
    ) {
      await navigator.clipboard.writeText(text);
    } else {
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
    showToast(t("discordCopiedToast"), "success");
  } catch {
    showToast(t("copyClipboardErrorToast"), "error");
  }
}

function getCurrentActorLabel() {
  if (state.selectedRole) {
    return state.selectedRole;
  }
  if (state.adminUser) {
    return t("adminBadge");
  }
  return "";
}

function getQuestionsSignature(questions, questionsUpdatedAt = 0) {
  return JSON.stringify({
    updatedAt: Number(questionsUpdatedAt) || 0,
    questions: questions.map((q) => ({
      id: q?.id || "",
      tag: q?.tag || "",
      text: q?.text || "",
      description: q?.description || "",
      options: (Array.isArray(q?.options) ? q.options : []).map((opt) => ({
        id: opt?.id || "",
        text: opt?.text || "",
        isCustom: Boolean(opt?.isCustom),
      })),
    })),
  });
}

function getRound1StatusBadgeConfig(status) {
  switch (status) {
    case "finalized":
      return { label: t("statusFinalized"), variant: "success" };
    case "aligned":
      return { label: t("statusAligned"), variant: "success" };
    case "conflict":
      return { label: t("statusConflict"), variant: "danger" };
    case "waiting":
      return { label: t("statusOneVote"), variant: "warning" };
    default:
      return { label: t("statusNoVotes"), variant: "neutral" };
  }
}

function formatCommentTime(timestamp) {
  const ts = Number(timestamp);
  if (!ts || Number.isNaN(ts)) {
    return "";
  }
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return t("timeJustNow");
  if (diffSec < 3600) return t("timeMinutesAgo", { n: Math.floor(diffSec / 60) });
  if (diffSec < 86400) return t("timeHoursAgo", { n: Math.floor(diffSec / 3600) });
  try {
    const locale = state.lang === "en" ? "en-US" : "tr-TR";
    return new Date(ts).toLocaleDateString(locale, {
      month: "short",
      day: "numeric",
    });
  } catch {
    return "";
  }
}

function createBackRow() {
  const row = document.createElement("div");
  row.className = "mechanic-back-row";

  const backLink = document.createElement("a");
  backLink.href = "#/";
  backLink.className = "btn btn-ghost";
  backLink.textContent = t("backToHome");

  row.appendChild(backLink);
  return row;
}

function renderStatusCard(container, titleText, subtitleText, extraEl = null) {
  const stack = document.createElement("div");
  stack.className = "mechanic-detail-stack";

  const card = document.createElement("section");
  card.className = "card";

  const topWrap = document.createElement("div");
  topWrap.style.marginBottom = "18px";
  topWrap.appendChild(createBackRow());

  const title = document.createElement("h1");
  title.className = "card-title";
  title.textContent = titleText;

  const subtitle = document.createElement("p");
  subtitle.className = "card-subtitle";
  subtitle.textContent = subtitleText;

  card.append(topWrap, title, subtitle);
  if (extraEl) {
    card.appendChild(extraEl);
  }
  stack.appendChild(card);
  container.replaceChildren(stack);
}

function getCurrentRound1Vote(mechId, qId, roleKey) {
  if (!roleKey) return null;
  return state.mechanics?.[mechId]?.votes?.[qId]?.[roleKey] || null;
}

function getCurrentRound2Vote(mechId, qId, roleKey) {
  if (!roleKey) return null;
  return state.mechanics?.[mechId]?.finalVotes?.[qId]?.[roleKey] || null;
}

function getMinVoters(mechId) {
  const raw = Number(state.mechanics?.[mechId]?.metadata?.minVoters);
  return Number.isInteger(raw) && raw >= 1 ? raw : 2;
}

/**
 * Triggers immediate Round 1 auto-finalization ONLY right after an active vote write.
 */
async function checkAndAutoFinalizeRound1(
  mechId,
  question,
  qIndex,
  roleKey,
  savedVote
) {
  const existingVotes = state.mechanics?.[mechId]?.votes?.[question.id] || {};
  const nextVotes = { ...existingVotes, [roleKey]: savedVote };
  const minVoters = getMinVoters(mechId);
  const consensus = getRound1Consensus(question, nextVotes);

  if (consensus.voterCount >= minVoters && consensus.hasSingleConsensus) {
    await saveDecision(mechId, question.id, {
      optionId: consensus.optionId,
      optionLabel: consensus.optionLabel,
      text: consensus.text,
      note: "",
      mode: "auto",
      autoReason: "round1",
      alignedCount: consensus.voterCount,
      lockedBy: `Auto-finalized (${consensus.voterCount}/${consensus.voterCount} aligned)`,
    });
    showToast(
      t("autoFinalizedRound1Toast", {
        num: qIndex + 1,
        count: consensus.voterCount,
      }),
      "success"
    );
  }
}

/**
 * Triggers immediate Round 2 auto-finalization ONLY right after an active final vote write.
 */
async function checkAndAutoFinalizeRound2(
  mechId,
  question,
  qIndex,
  roleKey,
  savedVote
) {
  const existingFinalVotes =
    state.mechanics?.[mechId]?.finalVotes?.[question.id] || {};
  const nextFinalVotes = { ...existingFinalVotes, [roleKey]: savedVote };
  const minVoters = getMinVoters(mechId);
  const r2 = getQuestionRound2Summary(question, nextFinalVotes);

  if (r2.voterCount >= minVoters && r2.hasSingleConsensus) {
    await saveDecision(mechId, question.id, {
      optionId: r2.agreedOptionId,
      optionLabel: r2.agreedOptionLabel,
      text: r2.agreedText,
      note: "",
      mode: "auto",
      autoReason: "round2",
      alignedCount: r2.voterCount,
      lockedBy: `Auto-finalized in Round 2 (${r2.voterCount}/${r2.voterCount} aligned)`,
    });
    showToast(
      t("autoFinalizedRound2Toast", {
        num: qIndex + 1,
        count: r2.voterCount,
      }),
      "success"
    );
  }
}

/* ===========================
 * STAGE 1 (ROUND 1) HANDLERS
 * =========================== */

async function handleToggleRound1Option(mechId, question, qIndex, option, cardEl) {
  if (!state.selectedRole) {
    showToast(t("selectRoleToVoteToast"), "info");
    return;
  }

  const roleKey = roleToKey(state.selectedRole);
  if (!roleKey) {
    showToast(t("invalidRoleToast"), "error");
    return;
  }

  const currentVote = getCurrentRound1Vote(mechId, question.id, roleKey);
  const nextOptions = {};
  if (currentVote?.options && typeof currentVote.options === "object") {
    for (const [k, v] of Object.entries(currentVote.options)) {
      if (v) nextOptions[k] = true;
    }
  }

  const wasSelected = Boolean(nextOptions[option.id]);
  if (wasSelected) {
    delete nextOptions[option.id];
  } else {
    nextOptions[option.id] = true;
  }

  let customText =
    typeof currentVote?.customText === "string" ? currentVote.customText : "";
  if (option.isCustom && !wasSelected) {
    const customInput = cardEl.querySelector(
      `[data-custom-input="${question.id}"]`
    );
    if (customInput && customInput.value.trim()) {
      customText = customInput.value.trim();
      dirtyCustomInputs.delete(question.id);
    }
  }

  try {
    if (Object.keys(nextOptions).length === 0) {
      await removeRound1Vote(mechId, question.id, roleKey);
    } else {
      const votePayload = {
        role: state.selectedRole,
        options: nextOptions,
        customText,
      };
      await saveRound1Vote(mechId, question.id, roleKey, votePayload);
      await checkAndAutoFinalizeRound1(
        mechId,
        question,
        qIndex,
        roleKey,
        votePayload
      );
    }
  } catch (error) {
    console.error("Failed to save Round 1 vote:", error);
    showToast(error?.message || t("saveVoteErrorToast"), "error");
  }
}

async function handleSaveRound1Custom(
  mechId,
  question,
  qIndex,
  customOptId,
  inputEl,
  dirtyHintEl
) {
  if (!state.selectedRole) {
    showToast(t("selectRoleToVoteToast"), "info");
    return;
  }

  const roleKey = roleToKey(state.selectedRole);
  if (!roleKey) {
    showToast(t("invalidRoleToast"), "error");
    return;
  }

  const trimmed = inputEl.value.trim();
  const currentVote = getCurrentRound1Vote(mechId, question.id, roleKey);
  const nextOptions = {};
  if (currentVote?.options && typeof currentVote.options === "object") {
    for (const [k, v] of Object.entries(currentVote.options)) {
      if (v) nextOptions[k] = true;
    }
  }

  if (trimmed.length > 0) {
    nextOptions[customOptId] = true;
  }

  dirtyCustomInputs.delete(question.id);
  if (dirtyHintEl) {
    dirtyHintEl.hidden = true;
  }

  try {
    if (Object.keys(nextOptions).length === 0) {
      await removeRound1Vote(mechId, question.id, roleKey);
      showToast(t("customClearedToast"), "info");
    } else {
      const votePayload = {
        role: state.selectedRole,
        options: nextOptions,
        customText: trimmed,
      };
      await saveRound1Vote(mechId, question.id, roleKey, votePayload);
      showToast(t("customSavedToast"), "success");
      await checkAndAutoFinalizeRound1(
        mechId,
        question,
        qIndex,
        roleKey,
        votePayload
      );
    }
  } catch (error) {
    console.error("Failed to save custom answer:", error);
    showToast(error?.message || t("customSaveErrorToast"), "error");
  }
}

/* ===========================
 * STAGE 2 (ROUND 2) HANDLERS
 * =========================== */

async function handleSelectRound2Option(
  mechId,
  question,
  qIndex,
  option,
  cardEl
) {
  if (!state.selectedRole) {
    showToast(t("selectRoleToVoteToast"), "info");
    return;
  }

  const roleKey = roleToKey(state.selectedRole);
  if (!roleKey) {
    showToast(t("invalidRoleToast"), "error");
    return;
  }

  const currentFinalVote = getCurrentRound2Vote(mechId, question.id, roleKey);
  const alreadySelected = currentFinalVote?.optionId === option.id;

  try {
    if (alreadySelected) {
      await removeFinalVote(mechId, question.id, roleKey);
      return;
    }

    let customText = "";
    if (option.isCustom) {
      const customInput = cardEl.querySelector(
        `[data-final-custom-input="${question.id}"]`
      );
      if (customInput && customInput.value.trim()) {
        customText = customInput.value.trim();
        dirtyFinalInputs.delete(question.id);
      } else if (typeof currentFinalVote?.customText === "string") {
        customText = currentFinalVote.customText;
      }
    }

    const votePayload = {
      role: state.selectedRole,
      optionId: option.id,
      customText,
    };
    await saveFinalVote(mechId, question.id, roleKey, votePayload);
    await checkAndAutoFinalizeRound2(
      mechId,
      question,
      qIndex,
      roleKey,
      votePayload
    );
  } catch (error) {
    console.error("Failed to save Round 2 vote:", error);
    showToast(error?.message || t("saveFinalVoteErrorToast"), "error");
  }
}

async function handleSaveRound2Custom(
  mechId,
  question,
  qIndex,
  customOptId,
  inputEl,
  dirtyHintEl
) {
  if (!state.selectedRole) {
    showToast(t("selectRoleToVoteToast"), "info");
    return;
  }

  const roleKey = roleToKey(state.selectedRole);
  if (!roleKey) {
    showToast(t("invalidRoleToast"), "error");
    return;
  }

  const trimmed = inputEl.value.trim();
  if (!trimmed) {
    showToast(t("enterCustomFinalToast"), "info");
    inputEl.focus();
    return;
  }

  dirtyFinalInputs.delete(question.id);
  if (dirtyHintEl) {
    dirtyHintEl.hidden = true;
  }

  try {
    const votePayload = {
      role: state.selectedRole,
      optionId: customOptId,
      customText: trimmed,
    };
    await saveFinalVote(mechId, question.id, roleKey, votePayload);
    showToast(t("finalVoteSavedToast"), "success");
    await checkAndAutoFinalizeRound2(
      mechId,
      question,
      qIndex,
      roleKey,
      votePayload
    );
  } catch (error) {
    console.error("Failed to save Round 2 custom answer:", error);
    showToast(error?.message || t("saveFinalVoteErrorToast"), "error");
  }
}

/* ===================================
 * END ROUND 1 & UNLOCK MODAL HANDLERS
 * =================================== */

function handleEndRound1Click(mechId) {
  const actor = getCurrentActorLabel();
  if (!actor) {
    showToast(t("selectRoleFirstToast"), "info");
    return;
  }

  const mech = state.mechanics?.[mechId];
  const questions = Array.isArray(mech?.metadata?.questions)
    ? mech.metadata.questions
    : [];

  const toFinalize = [];
  const toRound2 = [];
  let unansweredCount = 0;

  for (const q of questions) {
    if (!q || !q.id) continue;
    const phase = getQuestionPhaseState(q, mech);
    if (phase.stage !== "round1") continue;

    const consensus = getRound1Consensus(q, mech?.votes?.[q.id]);
    if (consensus.voterCount === 0) {
      unansweredCount += 1;
    } else if (consensus.hasSingleConsensus) {
      toFinalize.push({
        qId: q.id,
        decision: {
          optionId: consensus.optionId,
          optionLabel: consensus.optionLabel,
          text: consensus.text,
          note: "",
          mode: "auto",
          autoReason: "endRound1",
          actor,
          alignedCount: consensus.voterCount,
          lockedBy: `End Round 1 by ${actor} (${consensus.voterCount} aligned)`,
        },
      });
    } else {
      toRound2.push(q.id);
    }
  }

  if (toFinalize.length === 0 && toRound2.length === 0) {
    showToast(t("endRound1NoVotesToast"), "info");
    return;
  }

  const parts = [];
  if (toFinalize.length > 0) {
    parts.push(t("endRound1PreviewFinalize", { count: toFinalize.length }));
  }
  if (toRound2.length > 0) {
    parts.push(t("endRound1PreviewRound2", { count: toRound2.length }));
  }
  if (unansweredCount > 0) {
    parts.push(t("endRound1PreviewStay", { count: unansweredCount }));
  }

  openConfirmModal({
    title: t("endRound1Title"),
    message: t("endRound1ProceedSuffix", { summary: parts.join(", ") }),
    confirmLabel: t("endRound1ConfirmBtn"),
    danger: false,
    onConfirm: async () => {
      await endRound1Batch(mechId, { toFinalize, toRound2 });
      const summaryBits = [];
      if (toFinalize.length > 0) {
        summaryBits.push(
          t("endRound1ToastFinalized", { count: toFinalize.length })
        );
      }
      if (toRound2.length > 0) {
        summaryBits.push(
          t("endRound1ToastRound2", { count: toRound2.length })
        );
      }
      showToast(
        t("endRound1DoneToast", { summary: summaryBits.join(", ") }),
        "success"
      );
    },
  });
}

function handleUnlockQuestionClick(mechId, question, qIndex) {
  const actor = getCurrentActorLabel();
  if (!actor) {
    showToast(t("selectRoleFirstToast"), "info");
    return;
  }

  const num = qIndex + 1;
  openConfirmModal({
    title: t("unlockTitle", { num }),
    message: t("unlockMessage", { num }),
    confirmLabel: t("unlockConfirmBtn"),
    danger: false,
    onConfirm: async () => {
      await unlockQuestion(mechId, question.id);
      expandedHistory.delete(question.id);
      expandedManualLock.delete(question.id);
      dirtyFinalInputs.delete(question.id);
      dirtyLockInputs.delete(question.id);
      showToast(t("unlockedToast", { num }), "info");
    },
  });
}

/* ===================================
 * STAGE BODY BUILDERS (PER STAGE)
 * =================================== */

function buildRound1StageBody(mechId, question, qIndex, cardEl) {
  const wrap = document.createElement("div");
  wrap.className = "options-list";

  const options = Array.isArray(question.options) ? question.options : [];
  options.forEach((opt, optIdx) => {
    const optItem = document.createElement("div");
    optItem.className = "option-item";
    optItem.setAttribute("data-opt-item", opt.id);

    const optBtn = document.createElement("button");
    optBtn.type = "button";
    optBtn.className = "option-btn";
    optBtn.setAttribute("data-opt-btn", opt.id);

    const optMain = document.createElement("div");
    optMain.className = "option-main";

    const letter = document.createElement("span");
    letter.className = "option-letter";
    letter.textContent = getOptionLetter(optIdx);

    const label = document.createElement("span");
    label.className = "option-text";
    label.textContent = opt.text || "";

    optMain.append(letter, label);

    const votersWrap = document.createElement("div");
    votersWrap.className = "option-voters";
    votersWrap.setAttribute("data-opt-voters", opt.id);

    optBtn.append(optMain, votersWrap);
    optBtn.addEventListener("click", () => {
      handleToggleRound1Option(mechId, question, qIndex, opt, cardEl);
    });

    optItem.appendChild(optBtn);

    if (opt.isCustom === true) {
      const customPanel = document.createElement("div");
      customPanel.className = "custom-option-panel";

      const inputRow = document.createElement("div");
      inputRow.className = "custom-input-row";

      const customInput = document.createElement("input");
      customInput.type = "text";
      customInput.className = "text-input";
      customInput.placeholder = t("customPlaceholder");
      customInput.setAttribute("data-custom-input", question.id);
      customInput.setAttribute("data-custom-opt-id", opt.id);
      customInput.setAttribute("aria-label", t("customAria", { num: qIndex + 1 }));

      const saveBtn = document.createElement("button");
      saveBtn.type = "button";
      saveBtn.className = "btn btn-primary btn-sm";
      saveBtn.textContent = t("saveBtn");
      saveBtn.setAttribute("data-custom-save", question.id);

      const dirtyHint = document.createElement("span");
      dirtyHint.className = "custom-dirty-hint";
      dirtyHint.textContent = t("unsavedHint");
      dirtyHint.setAttribute("data-custom-dirty", question.id);
      dirtyHint.hidden = true;

      customInput.addEventListener("input", () => {
        dirtyCustomInputs.add(question.id);
        dirtyHint.hidden = false;
      });

      customInput.addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          handleSaveRound1Custom(
            mechId,
            question,
            qIndex,
            opt.id,
            customInput,
            dirtyHint
          );
        }
      });

      saveBtn.addEventListener("click", () => {
        handleSaveRound1Custom(
          mechId,
          question,
          qIndex,
          opt.id,
          customInput,
          dirtyHint
        );
      });

      inputRow.append(customInput, saveBtn, dirtyHint);

      const answersList = document.createElement("div");
      answersList.className = "custom-answers-list";
      answersList.setAttribute("data-custom-answers", question.id);

      customPanel.append(inputRow, answersList);
      optItem.appendChild(customPanel);
    }

    wrap.appendChild(optItem);
  });

  return wrap;
}

function buildRound2StageBody(mechId, question, qIndex, cardEl) {
  const fragment = document.createElement("div");

  // Round 1 Reference Strip
  const r1Strip = document.createElement("div");
  r1Strip.className = "round1-summary-strip";
  r1Strip.setAttribute("data-r1-summary", question.id);

  const hint = document.createElement("p");
  hint.className = "round2-hint";
  hint.textContent = t("round2Hint");

  // Single-Choice Options List
  const optionsList = document.createElement("div");
  optionsList.className = "options-list";

  const options = Array.isArray(question.options) ? question.options : [];
  options.forEach((opt, optIdx) => {
    const optItem = document.createElement("div");
    optItem.className = "option-item";
    optItem.setAttribute("data-r2-opt-item", opt.id);

    const optBtn = document.createElement("button");
    optBtn.type = "button";
    optBtn.className = "option-btn";
    optBtn.setAttribute("data-r2-opt-btn", opt.id);

    const optMain = document.createElement("div");
    optMain.className = "option-main";

    const letter = document.createElement("span");
    letter.className = "option-letter option-letter-radio";
    letter.textContent = getOptionLetter(optIdx);

    const label = document.createElement("span");
    label.className = "option-text";
    label.textContent = opt.text || "";

    optMain.append(letter, label);

    const votersWrap = document.createElement("div");
    votersWrap.className = "option-voters";
    votersWrap.setAttribute("data-r2-opt-voters", opt.id);

    optBtn.append(optMain, votersWrap);
    optBtn.addEventListener("click", () => {
      handleSelectRound2Option(mechId, question, qIndex, opt, cardEl);
    });

    optItem.appendChild(optBtn);

    if (opt.isCustom === true) {
      const customPanel = document.createElement("div");
      customPanel.className = "custom-option-panel";

      const inputRow = document.createElement("div");
      inputRow.className = "custom-input-row";

      const customInput = document.createElement("input");
      customInput.type = "text";
      customInput.className = "text-input";
      customInput.placeholder = t("finalCustomPlaceholder");
      customInput.setAttribute("data-final-custom-input", question.id);
      customInput.setAttribute("data-final-custom-opt-id", opt.id);
      customInput.setAttribute(
        "aria-label",
        t("finalCustomAria", { num: qIndex + 1 })
      );

      const saveBtn = document.createElement("button");
      saveBtn.type = "button";
      saveBtn.className = "btn btn-primary btn-sm";
      saveBtn.textContent = t("saveFinalVoteBtn");
      saveBtn.setAttribute("data-final-custom-save", question.id);

      const dirtyHint = document.createElement("span");
      dirtyHint.className = "custom-dirty-hint";
      dirtyHint.textContent = t("unsavedHint");
      dirtyHint.setAttribute("data-final-custom-dirty", question.id);
      dirtyHint.hidden = true;

      customInput.addEventListener("input", () => {
        dirtyFinalInputs.add(question.id);
        dirtyHint.hidden = false;
      });

      customInput.addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          handleSaveRound2Custom(
            mechId,
            question,
            qIndex,
            opt.id,
            customInput,
            dirtyHint
          );
        }
      });

      saveBtn.addEventListener("click", () => {
        handleSaveRound2Custom(
          mechId,
          question,
          qIndex,
          opt.id,
          customInput,
          dirtyHint
        );
      });

      inputRow.append(customInput, saveBtn, dirtyHint);

      const answersList = document.createElement("div");
      answersList.className = "custom-answers-list";
      answersList.setAttribute("data-final-custom-answers", question.id);

      customPanel.append(inputRow, answersList);
      optItem.appendChild(customPanel);
    }

    optionsList.appendChild(optItem);
  });

  // Manual Tie-Break / Confirm & Lock Panel
  const lockPanel = document.createElement("div");
  lockPanel.className = "manual-lock-panel";
  lockPanel.setAttribute("data-manual-lock", question.id);

  const lockToggle = document.createElement("button");
  lockToggle.type = "button";
  lockToggle.className = "manual-lock-toggle";
  lockToggle.setAttribute("data-manual-lock-toggle", question.id);
  lockToggle.setAttribute("aria-expanded", "false");
  lockToggle.textContent = `${t("manualLockToggle")} ▸`;

  const lockBody = document.createElement("div");
  lockBody.className = "manual-lock-body";
  lockBody.setAttribute("data-manual-lock-body", question.id);
  lockBody.hidden = true;

  lockToggle.addEventListener("click", () => {
    if (expandedManualLock.has(question.id)) {
      expandedManualLock.delete(question.id);
    } else {
      expandedManualLock.add(question.id);
    }
    const isOpen = expandedManualLock.has(question.id);
    lockBody.hidden = !isOpen;
    lockToggle.setAttribute("aria-expanded", String(isOpen));
    lockToggle.textContent = `${t("manualLockToggle")} ${isOpen ? "▾" : "▸"}`;
  });

  const lockForm = document.createElement("form");
  lockForm.className = "manual-lock-form";
  lockForm.noValidate = true;

  const selectRow = document.createElement("div");
  selectRow.className = "manual-lock-row";

  const lockSelect = document.createElement("select");
  lockSelect.className = "select-input";
  lockSelect.setAttribute("data-lock-select", question.id);
  lockSelect.setAttribute("aria-label", t("lockSelectAria", { num: qIndex + 1 }));
  selectRow.appendChild(lockSelect);

  const customLockInput = document.createElement("input");
  customLockInput.type = "text";
  customLockInput.className = "text-input";
  customLockInput.placeholder = t("lockCustomInputPlaceholder");
  customLockInput.setAttribute("data-lock-custom-input", question.id);
  customLockInput.hidden = true;

  lockSelect.addEventListener("change", () => {
    dirtyLockInputs.add(question.id);
    customLockInput.hidden = lockSelect.value !== "__custom__";
    if (!customLockInput.hidden) {
      customLockInput.focus();
    }
  });

  customLockInput.addEventListener("input", () => {
    dirtyLockInputs.add(question.id);
  });

  const noteRow = document.createElement("div");
  noteRow.className = "manual-lock-row";

  const noteInput = document.createElement("input");
  noteInput.type = "text";
  noteInput.className = "text-input";
  noteInput.placeholder = t("lockNotePlaceholder");
  noteInput.setAttribute("data-lock-note-input", question.id);
  noteInput.addEventListener("input", () => {
    dirtyLockInputs.add(question.id);
  });

  const lockBtn = document.createElement("button");
  lockBtn.type = "submit";
  lockBtn.className = "btn btn-primary btn-sm";
  lockBtn.textContent = t("lockDecisionBtn");
  lockBtn.setAttribute("data-lock-submit", question.id);

  noteRow.append(noteInput, lockBtn);
  lockForm.append(selectRow, customLockInput, noteRow);

  lockForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const actor = getCurrentActorLabel();
    if (!actor) {
      showToast(t("selectRoleFirstToast"), "info");
      return;
    }

    const selectedVal = lockSelect.value;
    if (!selectedVal) {
      showToast(t("chooseFinalAnswerToast"), "info");
      return;
    }

    let optionId = "";
    let optionLabel = "";
    let text = "";

    if (selectedVal === "__custom__") {
      const customFinal = customLockInput.value.trim();
      if (!customFinal) {
        showToast(t("enterCustomFinalTextToast"), "info");
        customLockInput.focus();
        return;
      }
      const customOpt = options.find((o) => o?.isCustom === true);
      optionId = customOpt?.id || "custom";
      optionLabel = "Custom";
      text = customFinal;
    } else if (selectedVal.startsWith("custom::")) {
      const customOpt = options.find((o) => o?.isCustom === true);
      optionId = customOpt?.id || "custom";
      optionLabel = "Custom";
      text = selectedVal.slice("custom::".length);
    } else if (selectedVal.startsWith("opt::")) {
      const targetOptId = selectedVal.slice("opt::".length);
      const idx = options.findIndex((o) => o && o.id === targetOptId);
      const optObj = idx >= 0 ? options[idx] : null;
      optionId = targetOptId;
      optionLabel = idx >= 0 ? getOptionLetter(idx) : targetOptId;
      text = optObj?.text || targetOptId;
    }

    const note = noteInput.value.trim();
    lockBtn.disabled = true;
    try {
      await saveDecision(mechId, question.id, {
        optionId,
        optionLabel,
        text,
        note,
        mode: "manual",
        actor,
        lockedBy: actor,
      });
      dirtyLockInputs.delete(question.id);
      expandedManualLock.delete(question.id);
      showToast(
        t("decisionLockedToast", { num: qIndex + 1, actor }),
        "success"
      );
    } catch (error) {
      console.error("Failed to lock decision:", error);
      showToast(error?.message || t("lockDecisionErrorToast"), "error");
      lockBtn.disabled = false;
    }
  });

  lockBody.appendChild(lockForm);
  lockPanel.append(lockToggle, lockBody);

  fragment.append(r1Strip, hint, optionsList, lockPanel);
  return fragment;
}

function buildFinalizedStageBody(question) {
  const wrap = document.createElement("div");

  // Official Decision Box
  const decisionBox = document.createElement("div");
  decisionBox.className = "decision-box";
  decisionBox.setAttribute("data-decision-box", question.id);

  // Frozen Vote History Drawer (collapsed by default)
  const historySection = document.createElement("div");
  historySection.className = "vote-history-section";

  const historyToggle = document.createElement("button");
  historyToggle.type = "button";
  historyToggle.className = "vote-history-toggle";
  historyToggle.setAttribute("data-history-toggle", question.id);
  historyToggle.setAttribute("aria-expanded", "false");
  historyToggle.textContent = t("showVoteHistoryBtn");

  const historyBody = document.createElement("div");
  historyBody.className = "vote-history-body";
  historyBody.setAttribute("data-history-body", question.id);
  historyBody.hidden = true;

  historyToggle.addEventListener("click", () => {
    if (expandedHistory.has(question.id)) {
      expandedHistory.delete(question.id);
    } else {
      expandedHistory.add(question.id);
    }
    const isOpen = expandedHistory.has(question.id);
    historyBody.hidden = !isOpen;
    historyToggle.setAttribute("aria-expanded", String(isOpen));
    historyToggle.textContent = isOpen
      ? t("hideVoteHistoryBtn")
      : t("showVoteHistoryBtn");
  });

  historySection.append(historyToggle, historyBody);
  wrap.append(decisionBox, historySection);
  return wrap;
}

/* ===================================
 * QUESTION CARD SHELL (PERSISTENT)
 * =================================== */

function buildQuestionCard(mechId, question, index) {
  const card = document.createElement("article");
  card.id = `question-card-${question.id}`;
  card.className = "card question-card";
  card.setAttribute("data-q-id", question.id);
  card.setAttribute("data-q-tag", question.tag || "");

  // Card Header
  const header = document.createElement("div");
  header.className = "question-header";

  const headerLeft = document.createElement("div");
  headerLeft.className = "question-header-left";

  const numBadge = document.createElement("span");
  numBadge.className = "question-number-badge";
  numBadge.textContent = `${t("qPrefix")}${index + 1}`;
  headerLeft.appendChild(numBadge);

  if (question.tag) {
    const tagBadge = document.createElement("span");
    tagBadge.className = "question-tag-badge";
    tagBadge.textContent = question.tag;
    headerLeft.appendChild(tagBadge);
  }

  const headerRight = document.createElement("div");
  headerRight.className = "question-header-right";

  const statusBadge = document.createElement("span");
  statusBadge.className = "badge badge-neutral";
  statusBadge.setAttribute("data-q-status", question.id);
  statusBadge.textContent = t("statusNoVotes");

  const secondaryStatusBadge = document.createElement("span");
  secondaryStatusBadge.className = "badge badge-danger";
  secondaryStatusBadge.setAttribute("data-q-substatus", question.id);
  secondaryStatusBadge.hidden = true;

  const headerActionSlot = document.createElement("div");
  headerActionSlot.setAttribute("data-q-header-action", question.id);

  headerRight.append(statusBadge, secondaryStatusBadge, headerActionSlot);
  header.append(headerLeft, headerRight);

  // Question Text & Description
  const qText = document.createElement("h2");
  qText.className = "question-text";
  qText.textContent = question.text || "";

  card.append(header, qText);

  if (question.description) {
    const qDesc = document.createElement("p");
    qDesc.className = "question-desc";
    qDesc.innerHTML = linkifyEscapedText(question.description);
    card.appendChild(qDesc);
  }

  // Stage-specific body slot (rebuilt ONLY when question's stage changes)
  const stageBody = document.createElement("div");
  stageBody.setAttribute("data-q-stage-body", question.id);
  card.appendChild(stageBody);

  // Persistent Collapsible Comments Drawer
  const commentsSection = document.createElement("div");
  commentsSection.className = "comments-section";

  const toggleBtn = document.createElement("button");
  toggleBtn.type = "button";
  toggleBtn.className = "comments-toggle-btn";
  toggleBtn.setAttribute("data-comments-toggle", question.id);
  toggleBtn.setAttribute("aria-expanded", "false");
  toggleBtn.textContent = `${t("commentsToggleLabel", { count: 0 })} ▸`;

  const commentsBody = document.createElement("div");
  commentsBody.className = "comments-body";
  commentsBody.setAttribute("data-comments-body", question.id);
  commentsBody.hidden = true;

  toggleBtn.addEventListener("click", () => {
    if (expandedComments.has(question.id)) {
      expandedComments.delete(question.id);
    } else {
      expandedComments.add(question.id);
    }
    const isExpanded = expandedComments.has(question.id);
    commentsBody.hidden = !isExpanded;
    toggleBtn.setAttribute("aria-expanded", String(isExpanded));
    const currentCount = toggleBtn.getAttribute("data-comment-count") || "0";
    toggleBtn.textContent = `${t("commentsToggleLabel", {
      count: currentCount,
    })} ${isExpanded ? "▾" : "▸"}`;
  });

  const commentsList = document.createElement("div");
  commentsList.className = "comments-list";
  commentsList.setAttribute("data-comments-list", question.id);

  const commentForm = document.createElement("form");
  commentForm.className = "comment-form";
  commentForm.setAttribute("data-comment-form", question.id);

  const commentInput = document.createElement("input");
  commentInput.type = "text";
  commentInput.className = "text-input";
  commentInput.placeholder = t("commentPlaceholder");
  commentInput.setAttribute("data-comment-input", question.id);
  commentInput.setAttribute("aria-label", t("commentAria", { num: index + 1 }));

  const commentSubmit = document.createElement("button");
  commentSubmit.type = "submit";
  commentSubmit.className = "btn btn-primary btn-sm";
  commentSubmit.textContent = t("postCommentBtn");
  commentSubmit.setAttribute("data-comment-submit", question.id);

  commentForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!state.selectedRole) {
      showToast(t("selectRoleToCommentToast"), "info");
      return;
    }
    const text = commentInput.value.trim();
    if (!text) return;

    const roleKey = roleToKey(state.selectedRole);
    commentSubmit.disabled = true;
    try {
      await addQuestionComment(mechId, question.id, {
        role: state.selectedRole,
        roleKey,
        text,
      });
      commentInput.value = "";
    } catch (error) {
      console.error("Failed to add comment:", error);
      showToast(error?.message || t("postCommentErrorToast"), "error");
    } finally {
      commentSubmit.disabled = !state.selectedRole;
    }
  });

  commentForm.append(commentInput, commentSubmit);
  commentsBody.append(commentsList, commentForm);
  commentsSection.append(toggleBtn, commentsBody);
  card.appendChild(commentsSection);

  return card;
}

function buildMechanicSkeleton(container, mech) {
  const meta = mech.metadata;
  const questions = Array.isArray(meta.questions) ? meta.questions : [];

  const stack = document.createElement("div");
  stack.className = "mechanic-detail-stack";
  stack.setAttribute("data-mechanic-shell", meta.id);
  stack.setAttribute("data-mechanic-lang", state.lang);

  stack.appendChild(createBackRow());

  // Hero Card
  const heroCard = document.createElement("section");
  heroCard.className = "card mechanic-hero-card";

  const accent = document.createElement("div");
  accent.className = "mechanic-hero-accent";
  accent.setAttribute("data-hero-accent", "true");

  const heroBody = document.createElement("div");
  heroBody.className = "mechanic-hero-body";

  const heroTop = document.createElement("div");
  heroTop.className = "mechanic-hero-top";

  const iconEl = document.createElement("div");
  iconEl.className = "mechanic-hero-icon";
  iconEl.setAttribute("data-hero-icon", "true");

  const heroInfo = document.createElement("div");
  heroInfo.className = "mechanic-hero-info";

  const titleEl = document.createElement("h1");
  titleEl.className = "card-title";
  titleEl.setAttribute("data-hero-title", "true");

  const descEl = document.createElement("p");
  descEl.className = "mechanic-hero-desc";
  descEl.setAttribute("data-hero-desc", "true");

  heroInfo.append(titleEl, descEl);
  heroTop.append(iconEl, heroInfo);

  const heroMeta = document.createElement("div");
  heroMeta.className = "mechanic-hero-meta";

  const tagsWrap = document.createElement("div");
  tagsWrap.className = "mechanic-tags";
  tagsWrap.setAttribute("data-hero-tags", "true");

  const statsRow = document.createElement("div");
  statsRow.id = "mech-stats";
  statsRow.className = "mechanic-stats-row";

  heroMeta.append(tagsWrap, statsRow);

  // Action bar (Export buttons + End Round 1 button)
  const actionBar = document.createElement("div");
  actionBar.id = "mech-action-bar";
  actionBar.className = "mech-action-bar";

  heroBody.append(heroTop, heroMeta, actionBar);
  heroCard.append(accent, heroBody);

  // Banners
  const bannerHost = document.createElement("div");
  bannerHost.id = "mech-banner";
  bannerHost.className = "mech-banner-stack";

  // Filters Stack (Status Filter Bar + Question-Tag Filter Bar)
  const filtersStack = document.createElement("div");
  filtersStack.className = "mech-filters-stack";

  const statusFiltersHost = document.createElement("div");
  statusFiltersHost.id = "mech-status-filters";
  statusFiltersHost.className = "status-filter-bar";

  const qFiltersHost = document.createElement("div");
  qFiltersHost.id = "mech-q-filters";
  qFiltersHost.className = "question-filter-bar";

  filtersStack.append(statusFiltersHost, qFiltersHost);

  // Filter Empty State Card
  const filterEmptyCard = document.createElement("div");
  filterEmptyCard.id = "mech-filter-empty";
  filterEmptyCard.className = "filter-empty-card";
  filterEmptyCard.hidden = true;

  const emptyMsg = document.createElement("p");
  emptyMsg.style.margin = "0";
  emptyMsg.textContent = t("noFilteredQuestionsMsg");

  const clearFiltersBtn = document.createElement("button");
  clearFiltersBtn.type = "button";
  clearFiltersBtn.className = "btn btn-ghost";
  clearFiltersBtn.textContent = t("clearFiltersBtn");
  clearFiltersBtn.setAttribute("data-clear-mech-filters", "true");
  clearFiltersBtn.addEventListener("click", () => {
    activeStatusFilter = "ALL";
    activeQuestionTag = "ALL";
    const latestMech = state.mechanics?.[meta.id] || mech;
    syncFilterPillStates(stack);
    applyQuestionFilters(stack, latestMech);
  });

  filterEmptyCard.append(emptyMsg, clearFiltersBtn);

  // Questions List
  const questionsList = document.createElement("div");
  questionsList.className = "questions-list";
  questionsList.setAttribute("data-questions-list", "true");

  questions.forEach((q, idx) => {
    questionsList.appendChild(buildQuestionCard(meta.id, q, idx));
  });

  stack.append(heroCard, bannerHost, filtersStack, filterEmptyCard, questionsList);
  container.replaceChildren(stack);
}

function syncFilterPillStates(shell) {
  const statusHost = shell.querySelector("#mech-status-filters");
  if (statusHost) {
    for (const pill of statusHost.querySelectorAll(".pill")) {
      const val = pill.getAttribute("data-status-filter") || "";
      pill.classList.toggle("pill-active", val === activeStatusFilter);
    }
  }
  const tagHost = shell.querySelector("#mech-q-filters");
  if (tagHost) {
    for (const pill of tagHost.querySelectorAll(".pill")) {
      const ov = pill.getAttribute("data-q-filter") || "";
      const active =
        ov === "ALL"
          ? activeQuestionTag === "ALL"
          : ov.toLowerCase() === activeQuestionTag.toLowerCase();
      pill.classList.toggle("pill-active", active);
    }
  }
}

function doesQuestionMatchStatusFilter(q, mech, roleKey) {
  if (activeStatusFilter === "ALL") return true;
  const phase = getQuestionPhaseState(q, mech);
  if (activeStatusFilter === "FINALIZED") {
    return phase.stage === "finalized";
  }
  if (activeStatusFilter === "ROUND2") {
    return phase.stage === "round2";
  }
  if (activeStatusFilter === "CONFLICT") {
    return (
      (phase.stage === "round1" && phase.round1.status === "conflict") ||
      (phase.stage === "round2" && phase.round2.status === "conflict")
    );
  }
  if (activeStatusFilter === "UNVOTED") {
    return Boolean(roleKey) && !hasRoleVotedOnQuestion(q, mech, roleKey);
  }
  return true;
}

function applyQuestionFilters(shell, mech) {
  const questions = Array.isArray(mech?.metadata?.questions)
    ? mech.metadata.questions
    : [];
  const qById = new Map(questions.map((q) => [q.id, q]));
  const currentRoleKey = state.selectedRole ? roleToKey(state.selectedRole) : "";
  const cards = shell.querySelectorAll(".question-card");

  let visibleCount = 0;
  for (const card of cards) {
    const qId = card.getAttribute("data-q-id") || "";
    const q = qById.get(qId);

    let matchesTag = true;
    if (activeQuestionTag !== "ALL") {
      const cardTag = (card.getAttribute("data-q-tag") || "").toLowerCase();
      matchesTag = cardTag === activeQuestionTag.toLowerCase();
    }

    const matchesStatus = q
      ? doesQuestionMatchStatusFilter(q, mech, currentRoleKey)
      : true;

    const visible = matchesTag && matchesStatus;
    card.hidden = !visible;
    if (visible) {
      visibleCount += 1;
    }
  }

  const emptyCard = shell.querySelector("#mech-filter-empty");
  if (emptyCard) {
    emptyCard.hidden = visibleCount > 0 || questions.length === 0;
  }
}

function jumpToQuestion(shell, qId, mech) {
  const targetCard = shell.querySelector(`#question-card-${qId}`);
  if (!targetCard) return;

  if (targetCard.hidden) {
    activeQuestionTag = "ALL";
    activeStatusFilter = "ALL";
    syncFilterPillStates(shell);
    applyQuestionFilters(shell, mech);
  }

  if (typeof targetCard.scrollIntoView === "function") {
    targetCard.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  targetCard.classList.remove("flash-highlight");
  void targetCard.offsetWidth;
  targetCard.classList.add("flash-highlight");
  window.setTimeout(() => {
    targetCard.classList.remove("flash-highlight");
  }, 1500);
}

/* ===================================
 * STAGE PATCHING HELPERS
 * =================================== */

function patchRound1Body(card, q, phase, myVote, currentRoleKey) {
  const mySelectedOptions =
    myVote?.options && typeof myVote.options === "object" ? myVote.options : {};
  const options = Array.isArray(q.options) ? q.options : [];

  for (const opt of options) {
    const optItem = card.querySelector(`[data-opt-item="${opt.id}"]`);
    if (!optItem) continue;

    const isSelected = Boolean(mySelectedOptions[opt.id]);
    optItem.classList.toggle("is-selected", isSelected);
    optItem.classList.toggle("is-disabled", !state.selectedRole);

    const votersWrap = optItem.querySelector(`[data-opt-voters="${opt.id}"]`);
    if (votersWrap) {
      votersWrap.replaceChildren();
      const voters = phase.round1.votersByOption[opt.id] || [];
      for (const voter of voters) {
        const pill = document.createElement("span");
        const isSelf = currentRoleKey && voter.roleKey === currentRoleKey;
        pill.className = isSelf ? "voter-pill voter-pill-self" : "voter-pill";
        pill.textContent = voter.role;
        votersWrap.appendChild(pill);
      }
    }
  }

  const customInput = card.querySelector(`[data-custom-input="${q.id}"]`);
  const customSaveBtn = card.querySelector(`[data-custom-save="${q.id}"]`);
  const customDirtyHint = card.querySelector(`[data-custom-dirty="${q.id}"]`);
  if (customInput) {
    customInput.disabled = !state.selectedRole;
    customInput.placeholder = state.selectedRole
      ? t("customPlaceholder")
      : t("customPlaceholderNoRole");
    if (customSaveBtn) {
      customSaveBtn.disabled = !state.selectedRole;
    }

    const savedCustomText =
      typeof myVote?.customText === "string" ? myVote.customText : "";
    const isFocused = document.activeElement === customInput;
    if (!dirtyCustomInputs.has(q.id) && !isFocused) {
      if (customInput.value !== savedCustomText) {
        customInput.value = savedCustomText;
      }
    }
    if (customDirtyHint) {
      customDirtyHint.hidden = !dirtyCustomInputs.has(q.id);
    }
  }

  const customAnswersHost = card.querySelector(
    `[data-custom-answers="${q.id}"]`
  );
  if (customAnswersHost) {
    customAnswersHost.replaceChildren();
    for (const ans of phase.round1.customAnswers) {
      const chip = document.createElement("div");
      chip.className = "custom-answer-chip";

      const roleStrong = document.createElement("strong");
      roleStrong.className = "custom-answer-role";
      roleStrong.textContent = ans.role;

      const sepAndQuote = document.createElement("span");
      sepAndQuote.textContent = `: "${ans.text}"`;

      chip.append(roleStrong, sepAndQuote);
      customAnswersHost.appendChild(chip);
    }
  }
}

function patchRound2Body(card, q, phase, myFinalVote, currentRoleKey) {
  const options = Array.isArray(q.options) ? q.options : [];

  // 1. Round 1 Reference Strip
  const r1Strip = card.querySelector(`[data-r1-summary="${q.id}"]`);
  if (r1Strip) {
    r1Strip.replaceChildren();
    const label = document.createElement("span");
    label.className = "round1-summary-label";
    label.textContent = t("round1SummaryLabel");
    r1Strip.appendChild(label);

    const tallies = [];
    options.forEach((opt, idx) => {
      const count = (phase.round1.votersByOption[opt.id] || []).length;
      if (count > 0) {
        tallies.push(`${getOptionLetter(idx)} (${count})`);
      }
    });

    const summaryText = document.createElement("span");
    summaryText.textContent =
      tallies.length > 0 ? tallies.join(", ") : t("noneRecorded");
    r1Strip.appendChild(summaryText);
  }

  // 2. Single-choice Round 2 options
  for (const opt of options) {
    const optItem = card.querySelector(`[data-r2-opt-item="${opt.id}"]`);
    if (!optItem) continue;

    const isSelected = Boolean(myFinalVote && myFinalVote.optionId === opt.id);
    optItem.classList.toggle("is-selected", isSelected);
    optItem.classList.toggle("is-disabled", !state.selectedRole);

    const votersWrap = optItem.querySelector(
      `[data-r2-opt-voters="${opt.id}"]`
    );
    if (votersWrap) {
      votersWrap.replaceChildren();
      const voters = phase.round2.votersByOption[opt.id] || [];
      for (const voter of voters) {
        const pill = document.createElement("span");
        const isSelf = currentRoleKey && voter.roleKey === currentRoleKey;
        pill.className = isSelf ? "voter-pill voter-pill-self" : "voter-pill";
        pill.textContent = voter.role;
        votersWrap.appendChild(pill);
      }
    }
  }

  // 3. Round 2 Custom Option D input (typing-safe!)
  const finalCustomInput = card.querySelector(
    `[data-final-custom-input="${q.id}"]`
  );
  const finalCustomSaveBtn = card.querySelector(
    `[data-final-custom-save="${q.id}"]`
  );
  const finalCustomDirty = card.querySelector(
    `[data-final-custom-dirty="${q.id}"]`
  );
  if (finalCustomInput) {
    finalCustomInput.disabled = !state.selectedRole;
    finalCustomInput.placeholder = state.selectedRole
      ? t("finalCustomPlaceholder")
      : t("customPlaceholderNoRole");
    if (finalCustomSaveBtn) {
      finalCustomSaveBtn.disabled = !state.selectedRole;
    }

    const savedCustom =
      typeof myFinalVote?.customText === "string" ? myFinalVote.customText : "";
    const isFocused = document.activeElement === finalCustomInput;
    if (!dirtyFinalInputs.has(q.id) && !isFocused) {
      if (finalCustomInput.value !== savedCustom) {
        finalCustomInput.value = savedCustom;
      }
    }
    if (finalCustomDirty) {
      finalCustomDirty.hidden = !dirtyFinalInputs.has(q.id);
    }
  }

  const finalAnswersHost = card.querySelector(
    `[data-final-custom-answers="${q.id}"]`
  );
  if (finalAnswersHost) {
    finalAnswersHost.replaceChildren();
    for (const ans of phase.round2.customAnswers) {
      const chip = document.createElement("div");
      chip.className = "custom-answer-chip";

      const roleStrong = document.createElement("strong");
      roleStrong.className = "custom-answer-role";
      roleStrong.textContent = ans.role;

      const sepAndQuote = document.createElement("span");
      sepAndQuote.textContent = `: "${ans.text}"`;

      chip.append(roleStrong, sepAndQuote);
      finalAnswersHost.appendChild(chip);
    }
  }

  // 4. Manual Lock Panel
  const lockToggle = card.querySelector(`[data-manual-lock-toggle="${q.id}"]`);
  const lockBody = card.querySelector(`[data-manual-lock-body="${q.id}"]`);
  const isLockOpen = expandedManualLock.has(q.id);
  if (lockToggle) {
    lockToggle.setAttribute("aria-expanded", String(isLockOpen));
    lockToggle.textContent = `${t("manualLockToggle")} ${
      isLockOpen ? "▾" : "▸"
    }`;
  }
  if (lockBody) {
    lockBody.hidden = !isLockOpen;
  }

  const lockSelect = card.querySelector(`[data-lock-select="${q.id}"]`);
  if (lockSelect) {
    const customTextsSeen = new Set();
    const uniqueCustoms = [];
    for (const ans of [
      ...phase.round1.customAnswers,
      ...phase.round2.customAnswers,
    ]) {
      const trimmed = (ans.text || "").trim();
      if (!trimmed) continue;
      const lower = trimmed.toLowerCase();
      if (!customTextsSeen.has(lower)) {
        customTextsSeen.add(lower);
        uniqueCustoms.push(trimmed);
      }
    }

    const optionDefs = [];
    options.forEach((opt, idx) => {
      if (opt?.isCustom === true) return;
      optionDefs.push({
        value: `opt::${opt.id}`,
        label: `${getOptionLetter(idx)}: ${opt.text}`,
      });
    });
    for (const ct of uniqueCustoms) {
      optionDefs.push({
        value: `custom::${ct}`,
        label: t("lockCustomOptLabel", { text: ct }),
      });
    }
    optionDefs.push({
      value: "__custom__",
      label: t("lockCustomFinalOpt"),
    });

    const sig = JSON.stringify(optionDefs);
    if (lockSelect.getAttribute("data-options-sig") !== sig) {
      const prevVal = lockSelect.value;
      lockSelect.setAttribute("data-options-sig", sig);
      lockSelect.replaceChildren();
      for (const def of optionDefs) {
        const optEl = document.createElement("option");
        optEl.value = def.value;
        optEl.textContent = def.label;
        lockSelect.appendChild(optEl);
      }
      if (prevVal && optionDefs.some((d) => d.value === prevVal)) {
        lockSelect.value = prevVal;
      } else if (optionDefs.length > 0) {
        lockSelect.value = optionDefs[0].value;
      }
    }

    const customLockInput = card.querySelector(
      `[data-lock-custom-input="${q.id}"]`
    );
    if (customLockInput) {
      customLockInput.hidden = lockSelect.value !== "__custom__";
    }
  }
}

function renderVoteHistoryGroup(titleText, options, summary) {
  const group = document.createElement("div");

  const heading = document.createElement("h3");
  heading.className = "vote-history-group-title";
  heading.textContent = titleText;
  group.appendChild(heading);

  if (summary.voterCount === 0) {
    const empty = document.createElement("p");
    empty.className = "vote-history-empty";
    empty.textContent = t("noVotesRecorded");
    group.appendChild(empty);
    return group;
  }

  options.forEach((opt, idx) => {
    const voters = summary.votersByOption[opt.id] || [];
    if (voters.length === 0) return;

    const row = document.createElement("div");
    row.className = "vote-history-row";

    const label = document.createElement("span");
    label.textContent = `${getOptionLetter(idx)}: ${opt.text}`;

    const pills = document.createElement("div");
    pills.className = "option-voters";
    for (const v of voters) {
      const pill = document.createElement("span");
      pill.className = "voter-pill";
      pill.textContent =
        opt.isCustom && v.customText ? `${v.role} ("${v.customText}")` : v.role;
      pills.appendChild(pill);
    }

    row.append(label, pills);
    group.appendChild(row);
  });

  return group;
}

function patchFinalizedBody(card, q, phase) {
  const decision = phase.decision;
  const decisionBox = card.querySelector(`[data-decision-box="${q.id}"]`);
  if (decisionBox && decision) {
    decisionBox.replaceChildren();

    const choiceRow = document.createElement("div");
    choiceRow.className = "decision-box-choice";

    const labelChip = document.createElement("span");
    labelChip.className = "decision-box-label";
    const rawLabel = decision.optionLabel || "";
    labelChip.textContent =
      rawLabel === "Custom" ? t("customOptionLabel") : rawLabel || "✓";

    const choiceText = document.createElement("span");
    choiceText.className = "decision-box-text";
    choiceText.textContent = decision.text || decision.optionId || "";

    choiceRow.append(labelChip, choiceText);
    decisionBox.appendChild(choiceRow);

    if (decision.note && decision.note.trim()) {
      const noteEl = document.createElement("p");
      noteEl.className = "decision-box-note";
      noteEl.textContent = t("notePrefix", { note: decision.note.trim() });
      decisionBox.appendChild(noteEl);
    }

    const attrText = formatDecisionAttribution(decision);
    if (attrText) {
      const metaEl = document.createElement("div");
      metaEl.className = "decision-box-meta";
      metaEl.textContent = attrText;
      decisionBox.appendChild(metaEl);
    }
  }

  const historyToggle = card.querySelector(`[data-history-toggle="${q.id}"]`);
  const historyBody = card.querySelector(`[data-history-body="${q.id}"]`);
  const isOpen = expandedHistory.has(q.id);
  if (historyToggle) {
    historyToggle.setAttribute("aria-expanded", String(isOpen));
    historyToggle.textContent = isOpen
      ? t("hideVoteHistoryBtn")
      : t("showVoteHistoryBtn");
  }
  if (historyBody) {
    historyBody.hidden = !isOpen;
    historyBody.replaceChildren();
    const options = Array.isArray(q.options) ? q.options : [];
    historyBody.appendChild(
      renderVoteHistoryGroup(t("round1VotesHeading"), options, phase.round1)
    );
    if (phase.round2.voterCount > 0) {
      historyBody.appendChild(
        renderVoteHistoryGroup(t("round2VotesHeading"), options, phase.round2)
      );
    }
  }
}

function patchMechanicView(container, mech) {
  const shell = container.querySelector(
    `[data-mechanic-shell="${mech.metadata.id}"]`
  );
  if (!shell) return;

  const meta = mech.metadata;
  const questions = Array.isArray(meta.questions) ? meta.questions : [];
  const tags = Array.isArray(meta.tags) ? meta.tags : [];
  const stats = getMechanicStats(mech);
  const currentRoleKey = state.selectedRole ? roleToKey(state.selectedRole) : "";

  if (lastPatchedRoleKey !== currentRoleKey) {
    dirtyCustomInputs.clear();
    dirtyFinalInputs.clear();
    lastPatchedRoleKey = currentRoleKey;
  }

  // 1. Patch Hero Header
  const accentEl = shell.querySelector('[data-hero-accent="true"]');
  if (accentEl) accentEl.style.backgroundColor = meta.themeColor || "#3b82f6";

  const iconEl = shell.querySelector('[data-hero-icon="true"]');
  if (iconEl) iconEl.textContent = meta.icon || "🧩";

  const titleEl = shell.querySelector('[data-hero-title="true"]');
  if (titleEl) titleEl.textContent = meta.title || meta.id;

  const descEl = shell.querySelector('[data-hero-desc="true"]');
  if (descEl) {
    descEl.textContent = meta.description || "";
    descEl.hidden = !meta.description;
  }

  const tagsWrap = shell.querySelector('[data-hero-tags="true"]');
  if (tagsWrap) {
    tagsWrap.replaceChildren();
    for (const tag of tags) {
      const chip = document.createElement("span");
      chip.className = "tag-chip";
      chip.textContent = tag;
      tagsWrap.appendChild(chip);
    }
  }

  // Live Stats Pills
  const statsHost = shell.querySelector("#mech-stats");
  if (statsHost) {
    statsHost.replaceChildren();

    const makeStatBadge = (text, variant = "neutral") => {
      const b = document.createElement("span");
      b.className = `badge badge-${variant}`;
      b.textContent = text;
      return b;
    };

    const allFinalized =
      stats.totalQuestions > 0 && stats.finalizedCount === stats.totalQuestions;
    statsHost.appendChild(
      makeStatBadge(
        t("finalizedProgressBadge", {
          done: stats.finalizedCount,
          total: stats.totalQuestions,
        }),
        allFinalized ? "success" : "neutral"
      )
    );
    if (stats.round2Count > 0) {
      statsHost.appendChild(
        makeStatBadge(
          t("round2CountBadge", { count: stats.round2Count }),
          "round2"
        )
      );
    }
    if (stats.conflictCount > 0) {
      statsHost.appendChild(
        makeStatBadge(
          t("conflictCountBadge", { count: stats.conflictCount }),
          "danger"
        )
      );
    }
    statsHost.appendChild(
      makeStatBadge(t("statMinVoters", { count: meta.minVoters || 2 }), "neutral")
    );
  }

  // Mechanic Action Bar (Export buttons for all users + End Round 1 when applicable)
  const actionBar = shell.querySelector("#mech-action-bar");
  if (actionBar) {
    actionBar.replaceChildren();
    actionBar.hidden = false;

    const hintText = document.createElement("span");
    hintText.className = "muted";
    if (stats.round1Count > 0) {
      hintText.textContent = t("actionBarRound1Hint", {
        count: stats.round1Count,
      });
    } else if (
      stats.totalQuestions > 0 &&
      stats.finalizedCount === stats.totalQuestions
    ) {
      hintText.textContent = t("actionBarAllFinalizedHint");
    } else {
      hintText.textContent = t("actionBarRound2Hint", {
        count: stats.round2Count,
      });
    }

    const actionGroup = document.createElement("div");
    actionGroup.className = "mech-action-group";

    const tddBtn = document.createElement("button");
    tddBtn.type = "button";
    tddBtn.className = "btn btn-ghost";
    tddBtn.textContent = t("exportTddBtn");
    tddBtn.setAttribute("data-export-tdd", "true");
    tddBtn.addEventListener("click", () => {
      const latestMech = state.mechanics?.[meta.id] || mech;
      openTddPromptModal(latestMech);
    });

    const pdfBtn = document.createElement("button");
    pdfBtn.type = "button";
    pdfBtn.className = "btn btn-ghost";
    pdfBtn.textContent = t("exportPdfBtn");
    pdfBtn.setAttribute("data-export-pdf", "true");
    pdfBtn.addEventListener("click", () => {
      const latestMech = state.mechanics?.[meta.id] || mech;
      exportMechanicToPdf(latestMech);
    });

    const discordBtn = document.createElement("button");
    discordBtn.type = "button";
    discordBtn.className = "btn btn-ghost btn-discord";
    discordBtn.textContent = t("copyDiscordBtn");
    discordBtn.setAttribute("data-copy-discord", "true");
    discordBtn.addEventListener("click", () => {
      const latestMech = state.mechanics?.[meta.id] || mech;
      handleCopyDiscordUpdate(latestMech);
    });

    actionGroup.append(tddBtn, pdfBtn, discordBtn);

    if (state.adminUser) {
      const editQsBtn = document.createElement("button");
      editQsBtn.type = "button";
      editQsBtn.className = "btn btn-ghost";
      editQsBtn.textContent = t("editQuestionsBtn");
      editQsBtn.setAttribute("data-edit-questions", "true");
      editQsBtn.addEventListener("click", () => {
        const latestMech = state.mechanics?.[meta.id] || mech;
        openEditQuestionsModal(latestMech);
      });
      actionGroup.appendChild(editQsBtn);
    }

    if (stats.round1Count > 0) {
      const endR1Btn = document.createElement("button");
      endR1Btn.type = "button";
      endR1Btn.className = "btn btn-primary";
      endR1Btn.textContent = t("endRound1Btn");
      endR1Btn.setAttribute("data-end-round-1", "true");
      endR1Btn.addEventListener("click", () => {
        handleEndRound1Click(meta.id);
      });
      actionGroup.appendChild(endR1Btn);
    }

    actionBar.append(hintText, actionGroup);
  }

  // 2. Patch Banners
  const bannerHost = shell.querySelector("#mech-banner");
  if (bannerHost) {
    bannerHost.replaceChildren();

    if (!state.selectedRole) {
      const roleBanner = document.createElement("div");
      roleBanner.className = "banner banner-warning";
      roleBanner.style.marginBottom = "0";
      roleBanner.textContent = t("bannerSelectRole");
      bannerHost.appendChild(roleBanner);
    }

    if (
      stats.totalQuestions > 0 &&
      stats.finalizedCount === stats.totalQuestions
    ) {
      const doneBanner = document.createElement("div");
      doneBanner.className = "banner banner-success";
      doneBanner.style.marginBottom = "0";
      doneBanner.textContent = t("bannerAllFinalized", {
        count: stats.totalQuestions,
      });
      bannerHost.appendChild(doneBanner);
    } else if (stats.conflictCount > 0) {
      const conflictBanner = document.createElement("div");
      conflictBanner.className = "banner banner-danger";
      conflictBanner.style.marginBottom = "0";

      const inner = document.createElement("div");
      inner.className = "conflict-banner-inner";

      const msg = document.createElement("strong");
      msg.textContent = t("bannerConflictsDetected", {
        count: stats.conflictCount,
      });

      const pillsWrap = document.createElement("div");
      pillsWrap.className = "conflict-jump-pills";
      const qPrefix = t("qPrefix");

      for (const cq of stats.conflictedQuestions) {
        const jumpBtn = document.createElement("button");
        jumpBtn.type = "button";
        jumpBtn.className = "conflict-jump-btn";
        jumpBtn.textContent = `${qPrefix}${cq.index + 1}`;
        jumpBtn.setAttribute("data-jump-q", cq.id);
        jumpBtn.addEventListener("click", () => {
          const latestMech = state.mechanics?.[meta.id] || mech;
          jumpToQuestion(shell, cq.id, latestMech);
        });
        pillsWrap.appendChild(jumpBtn);
      }

      inner.append(msg, pillsWrap);
      conflictBanner.appendChild(inner);
      bannerHost.appendChild(conflictBanner);
    } else if (
      stats.totalQuestions > 0 &&
      stats.votedCount === stats.totalQuestions &&
      stats.alignedCount + stats.finalizedCount === stats.totalQuestions
    ) {
      const alignedBanner = document.createElement("div");
      alignedBanner.className = "banner banner-success";
      alignedBanner.style.marginBottom = "0";
      alignedBanner.textContent = t("bannerAllAligned");
      bannerHost.appendChild(alignedBanner);
    }

    bannerHost.hidden = bannerHost.childElementCount === 0;
  }

  // 3. Patch Status Filter Bar & Question-Tag Filter Bar
  const statusFiltersHost = shell.querySelector("#mech-status-filters");
  if (statusFiltersHost) {
    if (!currentRoleKey && activeStatusFilter === "UNVOTED") {
      activeStatusFilter = "ALL";
    }

    const unvotedCount = currentRoleKey
      ? getUnvotedCountForRole(mech, currentRoleKey)
      : 0;

    statusFiltersHost.replaceChildren();
    const statusDefs = [
      { value: "ALL", label: t("statusFilterAll", { count: stats.totalQuestions }) },
    ];
    if (currentRoleKey) {
      statusDefs.push({
        value: "UNVOTED",
        label: t("statusFilterUnvoted", { count: unvotedCount }),
      });
    }
    statusDefs.push(
      { value: "CONFLICT", label: t("statusFilterConflicts", { count: stats.conflictCount }) },
      { value: "ROUND2", label: t("statusFilterRound2", { count: stats.round2Count }) },
      { value: "FINALIZED", label: t("statusFilterFinalized", { count: stats.finalizedCount }) }
    );

    for (const def of statusDefs) {
      const pill = document.createElement("button");
      pill.type = "button";
      pill.className =
        activeStatusFilter === def.value ? "pill pill-active" : "pill";
      pill.textContent = def.label;
      pill.setAttribute("data-status-filter", def.value);
      pill.addEventListener("click", () => {
        activeStatusFilter = def.value;
        const latestMech = state.mechanics?.[meta.id] || mech;
        syncFilterPillStates(shell);
        applyQuestionFilters(shell, latestMech);
      });
      statusFiltersHost.appendChild(pill);
    }
  }

  const qFiltersHost = shell.querySelector("#mech-q-filters");
  if (qFiltersHost) {
    const uniqueTagMap = new Map();
    for (const q of questions) {
      const tag = (q?.tag || "").trim();
      if (tag) {
        const key = tag.toLowerCase();
        if (!uniqueTagMap.has(key)) {
          uniqueTagMap.set(key, tag);
        }
      }
    }
    const qTags = [...uniqueTagMap.values()];

    if (qTags.length === 0) {
      qFiltersHost.replaceChildren();
      qFiltersHost.hidden = true;
      activeQuestionTag = "ALL";
    } else {
      const stillValid =
        activeQuestionTag === "ALL" ||
        qTags.some((tag) => tag.toLowerCase() === activeQuestionTag.toLowerCase());
      if (!stillValid) {
        activeQuestionTag = "ALL";
      }

      qFiltersHost.hidden = false;
      qFiltersHost.replaceChildren();

      const addFilterPill = (label, value) => {
        const pill = document.createElement("button");
        pill.type = "button";
        const isActive =
          value === "ALL"
            ? activeQuestionTag === "ALL"
            : activeQuestionTag.toLowerCase() === value.toLowerCase();
        pill.className = isActive ? "pill pill-active" : "pill";
        pill.textContent = label;
        pill.setAttribute("data-q-filter", value);
        pill.addEventListener("click", () => {
          activeQuestionTag = value;
          const latestMech = state.mechanics?.[meta.id] || mech;
          syncFilterPillStates(shell);
          applyQuestionFilters(shell, latestMech);
        });
        qFiltersHost.appendChild(pill);
      };

      addFilterPill(t("filterAll"), "ALL");
      for (const tag of qTags) {
        addFilterPill(tag, tag);
      }
    }
  }

  applyQuestionFilters(shell, mech);

  // 4. Patch Individual Question Cards
  const votesByQ = mech.votes && typeof mech.votes === "object" ? mech.votes : {};
  const finalVotesByQ =
    mech.finalVotes && typeof mech.finalVotes === "object"
      ? mech.finalVotes
      : {};
  const commentsByQ =
    mech.comments && typeof mech.comments === "object" ? mech.comments : {};

  questions.forEach((q, qIndex) => {
    const card = shell.querySelector(`#question-card-${q.id}`);
    if (!card) return;

    const phase = getQuestionPhaseState(q, mech);
    const stageBody = card.querySelector(`[data-q-stage-body="${q.id}"]`);

    if (stageBody && mountedStageByQ.get(q.id) !== phase.stage) {
      mountedStageByQ.set(q.id, phase.stage);
      if (phase.stage === "finalized") {
        stageBody.replaceChildren(buildFinalizedStageBody(q));
      } else if (phase.stage === "round2") {
        stageBody.replaceChildren(
          buildRound2StageBody(meta.id, q, qIndex, card)
        );
      } else {
        stageBody.replaceChildren(
          buildRound1StageBody(meta.id, q, qIndex, card)
        );
      }
    }

    card.classList.toggle("stage-round2", phase.stage === "round2");
    card.classList.toggle("stage-finalized", phase.stage === "finalized");
    card.classList.toggle(
      "is-conflict",
      (phase.stage === "round1" && phase.round1.status === "conflict") ||
        (phase.stage === "round2" && phase.round2.status === "conflict")
    );
    card.classList.toggle(
      "is-aligned",
      (phase.stage === "round1" && phase.round1.status === "aligned") ||
        (phase.stage === "round2" && phase.round2.status === "aligned")
    );

    const statusBadge = card.querySelector(`[data-q-status="${q.id}"]`);
    const subStatusBadge = card.querySelector(`[data-q-substatus="${q.id}"]`);
    const actionSlot = card.querySelector(`[data-q-header-action="${q.id}"]`);

    if (actionSlot) {
      actionSlot.replaceChildren();
    }
    if (subStatusBadge) {
      subStatusBadge.hidden = true;
    }

    if (phase.stage === "finalized") {
      if (statusBadge) {
        statusBadge.className = "badge badge-success";
        statusBadge.textContent = t("statusFinalized");
      }
      if (actionSlot) {
        const unlockBtn = document.createElement("button");
        unlockBtn.type = "button";
        unlockBtn.className = "btn btn-ghost btn-sm";
        unlockBtn.textContent = t("unlockBtn");
        unlockBtn.setAttribute("data-unlock-q", q.id);
        unlockBtn.addEventListener("click", () => {
          handleUnlockQuestionClick(meta.id, q, qIndex);
        });
        actionSlot.appendChild(unlockBtn);
      }
      patchFinalizedBody(card, q, phase);
    } else if (phase.stage === "round2") {
      if (statusBadge) {
        statusBadge.className = "badge badge-round2";
        statusBadge.textContent = t("statusRound2");
      }
      if (subStatusBadge && phase.round2.status === "conflict") {
        subStatusBadge.hidden = false;
        subStatusBadge.className = "badge badge-danger";
        subStatusBadge.textContent = t("statusConflict");
      }
      const myFinalVote = currentRoleKey
        ? finalVotesByQ[q.id]?.[currentRoleKey] || null
        : null;
      patchRound2Body(card, q, phase, myFinalVote, currentRoleKey);
    } else {
      if (statusBadge) {
        const cfg = getRound1StatusBadgeConfig(phase.round1.status);
        statusBadge.className = `badge badge-${cfg.variant}`;
        statusBadge.textContent = cfg.label;
      }
      if (actionSlot && phase.round1.status === "conflict") {
        const moveBtn = document.createElement("button");
        moveBtn.type = "button";
        moveBtn.className = "btn btn-ghost btn-sm";
        moveBtn.textContent = t("moveToRound2Btn");
        moveBtn.setAttribute("data-move-round2", q.id);
        moveBtn.addEventListener("click", async () => {
          const actor = getCurrentActorLabel();
          if (!actor) {
            showToast(t("selectRoleFirstToast"), "info");
            return;
          }
          moveBtn.disabled = true;
          try {
            await setQuestionRoundState(meta.id, q.id, "round2");
            showToast(t("movedToRound2Toast", { num: qIndex + 1 }), "info");
          } catch (error) {
            moveBtn.disabled = false;
            showToast(error?.message || t("moveToRound2Error"), "error");
          }
        });
        actionSlot.appendChild(moveBtn);
      }
      const myVote = currentRoleKey
        ? votesByQ[q.id]?.[currentRoleKey] || null
        : null;
      patchRound1Body(card, q, phase, myVote, currentRoleKey);
    }

    // Persistent Collapsible Comments Drawer
    const rawComments =
      commentsByQ[q.id] && typeof commentsByQ[q.id] === "object"
        ? commentsByQ[q.id]
        : {};
    const commentsArr = Object.entries(rawComments)
      .filter(([, c]) => c && typeof c === "object" && typeof c.text === "string")
      .map(([commentId, c]) => ({
        id: commentId,
        role: c.role || c.roleKey || "Team",
        roleKey: c.roleKey || roleToKey(c.role || ""),
        text: c.text,
        createdAt: Number(c.createdAt) || 0,
      }))
      .sort((a, b) => a.createdAt - b.createdAt);

    const toggleBtn = card.querySelector(`[data-comments-toggle="${q.id}"]`);
    const commentsBody = card.querySelector(`[data-comments-body="${q.id}"]`);
    const isExpanded = expandedComments.has(q.id);

    if (toggleBtn) {
      toggleBtn.setAttribute("data-comment-count", String(commentsArr.length));
      toggleBtn.setAttribute("aria-expanded", String(isExpanded));
      toggleBtn.textContent = `${t("commentsToggleLabel", {
        count: commentsArr.length,
      })} ${isExpanded ? "▾" : "▸"}`;
    }
    if (commentsBody) {
      commentsBody.hidden = !isExpanded;
    }

    const commentsList = card.querySelector(`[data-comments-list="${q.id}"]`);
    if (commentsList) {
      commentsList.replaceChildren();
      if (commentsArr.length === 0) {
        const emptyP = document.createElement("p");
        emptyP.className = "comments-empty";
        emptyP.textContent = t("commentsEmpty");
        commentsList.appendChild(emptyP);
      } else {
        for (const comment of commentsArr) {
          const item = document.createElement("div");
          item.className = "comment-item";

          const itemHead = document.createElement("div");
          itemHead.className = "comment-item-head";

          const itemMeta = document.createElement("div");
          itemMeta.className = "comment-item-meta";

          const roleBadge = document.createElement("span");
          const isOwn = currentRoleKey && comment.roleKey === currentRoleKey;
          roleBadge.className = isOwn
            ? "voter-pill voter-pill-self"
            : "voter-pill";
          roleBadge.textContent = comment.role;
          itemMeta.appendChild(roleBadge);

          const timeStr = formatCommentTime(comment.createdAt);
          if (timeStr) {
            const timeEl = document.createElement("span");
            timeEl.className = "comment-time";
            timeEl.textContent = timeStr;
            itemMeta.appendChild(timeEl);
          }

          itemHead.appendChild(itemMeta);

          const canDelete = Boolean(state.adminUser) || Boolean(isOwn);
          if (canDelete) {
            const delBtn = document.createElement("button");
            delBtn.type = "button";
            delBtn.className = "comment-delete-btn";
            delBtn.setAttribute("aria-label", t("deleteCommentAria"));
            delBtn.textContent = "✕";
            delBtn.addEventListener("click", async () => {
              delBtn.disabled = true;
              try {
                await deleteQuestionComment(meta.id, q.id, comment.id);
              } catch (error) {
                delBtn.disabled = false;
                showToast(
                  error?.message || t("deleteCommentErrorToast"),
                  "error"
                );
              }
            });
            itemHead.appendChild(delBtn);
          }

          const bodyP = document.createElement("p");
          bodyP.className = "comment-text";
          bodyP.innerHTML = linkifyEscapedText(comment.text);

          item.append(itemHead, bodyP);
          commentsList.appendChild(item);
        }
      }
    }

    const commentInput = card.querySelector(`[data-comment-input="${q.id}"]`);
    const commentSubmit = card.querySelector(`[data-comment-submit="${q.id}"]`);
    if (commentInput) {
      commentInput.disabled = !state.selectedRole;
      commentInput.placeholder = state.selectedRole
        ? t("commentPlaceholderAsRole", { role: state.selectedRole })
        : t("commentPlaceholderNoRole");
    }
    if (commentSubmit) {
      commentSubmit.disabled = !state.selectedRole;
    }
  });
}

/**
 * Resets module-level UI tracking when leaving the Mechanic Detail route.
 */
export function unmountMechanicView() {
  if (beforePrintHandler) {
    window.removeEventListener("beforeprint", beforePrintHandler);
    beforePrintHandler = null;
  }
  clearPrintDocument();
  mountedMechId = null;
  mountedQuestionsSignature = null;
  mountedLang = null;
  activeQuestionTag = "ALL";
  activeStatusFilter = "ALL";
  lastPatchedRoleKey = null;
  mountedStageByQ.clear();
  expandedComments.clear();
  expandedHistory.clear();
  expandedManualLock.clear();
  dirtyCustomInputs.clear();
  dirtyFinalInputs.clear();
  dirtyLockInputs.clear();
}

/**
 * Renders or patches the Mechanic Detail view inside `container`.
 * Preserves inputs & drawers during live Firebase updates, and cleanly remounts
 * when state.lang switches between TR and EN so zero stale strings remain.
 */
export function renderMechanicView(container, mechId) {
  if (state.firebaseReady && !state.mechanicsLoaded) {
    unmountMechanicView();
    renderStatusCard(
      container,
      t("loadingMechanicTitle"),
      t("loadingMechanicDesc")
    );
    return;
  }

  const mech = state.mechanics?.[mechId];
  if (!mech || !mech.metadata) {
    unmountMechanicView();
    const idCode = document.createElement("code");
    idCode.className = "mono route-pill";
    idCode.textContent = mechId;
    renderStatusCard(
      container,
      t("mechanicNotFoundTitle"),
      t("mechanicNotFoundDesc"),
      idCode
    );
    return;
  }

  const questions = Array.isArray(mech.metadata.questions)
    ? mech.metadata.questions
    : [];
  if (questions.length === 0) {
    unmountMechanicView();
    renderStatusCard(
      container,
      `${mech.metadata.icon || "🧩"} ${mech.metadata.title || mechId}`,
      t("mechanicDraftDesc")
    );
    return;
  }

  const signature = getQuestionsSignature(
    questions,
    mech.metadata.questionsUpdatedAt
  );
  const existingShell = container.querySelector(
    `[data-mechanic-shell="${mechId}"]`
  );

  if (
    mountedMechId !== mechId ||
    mountedQuestionsSignature !== signature ||
    mountedLang !== state.lang ||
    !existingShell
  ) {
    if (mountedMechId !== mechId) {
      unmountMechanicView();
    }
    mountedMechId = mechId;
    mountedQuestionsSignature = signature;
    mountedLang = state.lang;
    mountedStageByQ.clear();
    buildMechanicSkeleton(container, mech);

    if (!beforePrintHandler) {
      beforePrintHandler = () => {
        const latest = mountedMechId ? state.mechanics?.[mountedMechId] : null;
        if (latest) {
          populatePrintDocument(latest);
        }
      };
      window.addEventListener("beforeprint", beforePrintHandler);
    }
  }

  patchMechanicView(container, mech);
  populatePrintDocument(mech);
}
