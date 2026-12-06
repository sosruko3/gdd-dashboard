import { state } from "../state.js";
import { roleToKey } from "../utils/json-validator.js";
import {
  getQuestionVoteSummary,
  getMechanicStats,
} from "../utils/conflict-utils.js";
import {
  saveRound1Vote,
  removeRound1Vote,
  addQuestionComment,
  deleteQuestionComment,
} from "../firebase-service.js";
import { showToast } from "./toast.js";

let mountedMechId = null;
let mountedQuestionsSignature = null;
let activeQuestionTag = "ALL";
let lastPatchedRoleKey = null;

const expandedComments = new Set();
const dirtyCustomInputs = new Set();

function getQuestionsSignature(questions) {
  return JSON.stringify(
    questions.map((q) => ({
      id: q?.id || "",
      tag: q?.tag || "",
      text: q?.text || "",
      description: q?.description || "",
      options: (Array.isArray(q?.options) ? q.options : []).map((opt) => ({
        id: opt?.id || "",
        text: opt?.text || "",
        isCustom: Boolean(opt?.isCustom),
      })),
    }))
  );
}

function getOptionLetter(index) {
  if (index < 26) {
    return String.fromCharCode(65 + index);
  }
  return String(index + 1);
}

function getStatusBadgeConfig(status) {
  switch (status) {
    case "finalized":
      return { label: "Finalized", variant: "success" };
    case "aligned":
      return { label: "Aligned", variant: "success" };
    case "conflict":
      return { label: "Conflict", variant: "danger" };
    case "waiting":
      return { label: "1 Vote", variant: "warning" };
    default:
      return { label: "No Votes", variant: "neutral" };
  }
}

function formatCommentTime(timestamp) {
  const ts = Number(timestamp);
  if (!ts || Number.isNaN(ts)) {
    return "";
  }
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return "just now";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  try {
    return new Date(ts).toLocaleDateString(undefined, {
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
  backLink.textContent = "← Back to Home";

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

function getCurrentVoteEntry(mechId, qId, roleKey) {
  if (!roleKey) return null;
  return state.mechanics?.[mechId]?.votes?.[qId]?.[roleKey] || null;
}

async function handleToggleOption(mechId, question, option, cardEl) {
  if (!state.selectedRole) {
    showToast("Select your Role in the top bar to vote.", "info");
    return;
  }

  const roleKey = roleToKey(state.selectedRole);
  if (!roleKey) {
    showToast("Selected role is invalid.", "error");
    return;
  }

  const currentVote = getCurrentVoteEntry(mechId, question.id, roleKey);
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
    const customInput = cardEl.querySelector(`[data-custom-input="${question.id}"]`);
    if (customInput && customInput.value.trim()) {
      customText = customInput.value.trim();
      dirtyCustomInputs.delete(question.id);
    }
  }

  try {
    if (Object.keys(nextOptions).length === 0) {
      await removeRound1Vote(mechId, question.id, roleKey);
    } else {
      await saveRound1Vote(mechId, question.id, roleKey, {
        role: state.selectedRole,
        options: nextOptions,
        customText,
      });
    }
  } catch (error) {
    console.error("Failed to save vote:", error);
    showToast(error?.message || "Could not save vote.", "error");
  }
}

async function handleSaveCustomAnswer(mechId, question, customOptId, inputEl, dirtyHintEl) {
  if (!state.selectedRole) {
    showToast("Select your Role in the top bar to vote.", "info");
    return;
  }

  const roleKey = roleToKey(state.selectedRole);
  if (!roleKey) {
    showToast("Selected role is invalid.", "error");
    return;
  }

  const trimmed = inputEl.value.trim();
  const currentVote = getCurrentVoteEntry(mechId, question.id, roleKey);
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
      showToast("Custom answer cleared.", "info");
    } else {
      await saveRound1Vote(mechId, question.id, roleKey, {
        role: state.selectedRole,
        options: nextOptions,
        customText: trimmed,
      });
      showToast("Custom answer saved!", "success");
    }
  } catch (error) {
    console.error("Failed to save custom answer:", error);
    showToast(error?.message || "Could not save custom answer.", "error");
  }
}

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
  numBadge.textContent = `Q${index + 1}`;
  headerLeft.appendChild(numBadge);

  if (question.tag) {
    const tagBadge = document.createElement("span");
    tagBadge.className = "question-tag-badge";
    tagBadge.textContent = question.tag;
    headerLeft.appendChild(tagBadge);
  }

  const statusBadge = document.createElement("span");
  statusBadge.className = "badge badge-neutral";
  statusBadge.setAttribute("data-q-status", question.id);
  statusBadge.textContent = "No Votes";

  header.append(headerLeft, statusBadge);

  // Question Text & Description
  const qText = document.createElement("h2");
  qText.className = "question-text";
  qText.textContent = question.text || "";

  card.append(header, qText);

  if (question.description) {
    const qDesc = document.createElement("p");
    qDesc.className = "question-desc";
    qDesc.textContent = question.description;
    card.appendChild(qDesc);
  }

  // Options List
  const optionsList = document.createElement("div");
  optionsList.className = "options-list";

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
      handleToggleOption(mechId, question, opt, card);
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
      customInput.placeholder = "Write your custom option...";
      customInput.setAttribute("data-custom-input", question.id);
      customInput.setAttribute("data-custom-opt-id", opt.id);
      customInput.setAttribute(
        "aria-label",
        `Custom answer for Question ${index + 1}`
      );

      const saveBtn = document.createElement("button");
      saveBtn.type = "button";
      saveBtn.className = "btn btn-primary btn-sm";
      saveBtn.textContent = "Save";
      saveBtn.setAttribute("data-custom-save", question.id);

      const dirtyHint = document.createElement("span");
      dirtyHint.className = "custom-dirty-hint";
      dirtyHint.textContent = "Unsaved";
      dirtyHint.setAttribute("data-custom-dirty", question.id);
      dirtyHint.hidden = true;

      customInput.addEventListener("input", () => {
        dirtyCustomInputs.add(question.id);
        dirtyHint.hidden = false;
      });

      customInput.addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          handleSaveCustomAnswer(mechId, question, opt.id, customInput, dirtyHint);
        }
      });

      saveBtn.addEventListener("click", () => {
        handleSaveCustomAnswer(mechId, question, opt.id, customInput, dirtyHint);
      });

      inputRow.append(customInput, saveBtn, dirtyHint);

      const answersList = document.createElement("div");
      answersList.className = "custom-answers-list";
      answersList.setAttribute("data-custom-answers", question.id);

      customPanel.append(inputRow, answersList);
      optItem.appendChild(customPanel);
    }

    optionsList.appendChild(optItem);
  });

  card.appendChild(optionsList);

  // Collapsible Comments Drawer
  const commentsSection = document.createElement("div");
  commentsSection.className = "comments-section";

  const toggleBtn = document.createElement("button");
  toggleBtn.type = "button";
  toggleBtn.className = "comments-toggle-btn";
  toggleBtn.setAttribute("data-comments-toggle", question.id);
  toggleBtn.setAttribute("aria-expanded", "false");
  toggleBtn.textContent = "💬 Comments (0) ▸";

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
    toggleBtn.textContent = `💬 Comments (${currentCount}) ${isExpanded ? "▾" : "▸"}`;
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
  commentInput.placeholder = "Add a comment...";
  commentInput.setAttribute("data-comment-input", question.id);
  commentInput.setAttribute("aria-label", `Comment on Question ${index + 1}`);

  const commentSubmit = document.createElement("button");
  commentSubmit.type = "submit";
  commentSubmit.className = "btn btn-primary btn-sm";
  commentSubmit.textContent = "Post";
  commentSubmit.setAttribute("data-comment-submit", question.id);

  commentForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!state.selectedRole) {
      showToast("Select your Role in the top bar to comment.", "info");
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
      showToast(error?.message || "Could not post comment.", "error");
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
  heroBody.append(heroTop, heroMeta);
  heroCard.append(accent, heroBody);

  // Banners
  const bannerHost = document.createElement("div");
  bannerHost.id = "mech-banner";
  bannerHost.className = "mech-banner-stack";

  // Question-Tag Filter Bar
  const qFiltersHost = document.createElement("div");
  qFiltersHost.id = "mech-q-filters";
  qFiltersHost.className = "question-filter-bar";

  // Questions List
  const questionsList = document.createElement("div");
  questionsList.className = "questions-list";
  questionsList.setAttribute("data-questions-list", "true");

  questions.forEach((q, idx) => {
    questionsList.appendChild(buildQuestionCard(meta.id, q, idx));
  });

  stack.append(heroCard, bannerHost, qFiltersHost, questionsList);
  container.replaceChildren(stack);
}

function applyQuestionTagFilter(shell) {
  const cards = shell.querySelectorAll(".question-card");
  for (const card of cards) {
    if (activeQuestionTag === "ALL") {
      card.hidden = false;
    } else {
      const cardTag = (card.getAttribute("data-q-tag") || "").toLowerCase();
      card.hidden = cardTag !== activeQuestionTag.toLowerCase();
    }
  }
}

function jumpToQuestion(shell, qId) {
  const targetCard = shell.querySelector(`#question-card-${qId}`);
  if (!targetCard) return;

  if (targetCard.hidden) {
    activeQuestionTag = "ALL";
    applyQuestionTagFilter(shell);
    const filterHost = shell.querySelector("#mech-q-filters");
    if (filterHost) {
      for (const pill of filterHost.querySelectorAll(".pill")) {
        const isAll = pill.getAttribute("data-q-filter") === "ALL";
        pill.classList.toggle("pill-active", isAll);
      }
    }
  }

  if (typeof targetCard.scrollIntoView === "function") {
    targetCard.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  targetCard.classList.remove("flash-highlight");
  // Restart highlight animation cleanly
  void targetCard.offsetWidth;
  targetCard.classList.add("flash-highlight");
  window.setTimeout(() => {
    targetCard.classList.remove("flash-highlight");
  }, 1500);
}

function patchMechanicView(container, mech) {
  const shell = container.querySelector(`[data-mechanic-shell="${mech.metadata.id}"]`);
  if (!shell) return;

  const meta = mech.metadata;
  const questions = Array.isArray(meta.questions) ? meta.questions : [];
  const tags = Array.isArray(meta.tags) ? meta.tags : [];
  const stats = getMechanicStats(mech);
  const currentRoleKey = state.selectedRole ? roleToKey(state.selectedRole) : "";

  // If user changed their selected role, clear dirty markers so custom inputs reflect the new role
  if (lastPatchedRoleKey !== currentRoleKey) {
    dirtyCustomInputs.clear();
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

    statsHost.append(
      makeStatBadge(`${stats.totalQuestions} Questions`, "neutral"),
      makeStatBadge(
        `${stats.alignedCount} Aligned`,
        stats.alignedCount > 0 ? "success" : "neutral"
      ),
      makeStatBadge(
        `${stats.conflictCount} Conflict${stats.conflictCount === 1 ? "" : "s"}`,
        stats.conflictCount > 0 ? "danger" : "neutral"
      ),
      makeStatBadge(`Min Voters: ${meta.minVoters || 2}`, "neutral")
    );
  }

  // 2. Patch Banners
  const bannerHost = shell.querySelector("#mech-banner");
  if (bannerHost) {
    bannerHost.replaceChildren();

    if (!state.selectedRole) {
      const roleBanner = document.createElement("div");
      roleBanner.className = "banner banner-warning";
      roleBanner.style.marginBottom = "0";
      roleBanner.textContent =
        "Select your Role in the top bar to vote or comment.";
      bannerHost.appendChild(roleBanner);
    }

    if (stats.conflictCount > 0) {
      const conflictBanner = document.createElement("div");
      conflictBanner.className = "banner banner-danger";
      conflictBanner.style.marginBottom = "0";

      const inner = document.createElement("div");
      inner.className = "conflict-banner-inner";

      const msg = document.createElement("strong");
      msg.textContent = `⚠ Conflicts detected on ${stats.conflictCount} question${
        stats.conflictCount === 1 ? "" : "s"
      }:`;

      const pillsWrap = document.createElement("div");
      pillsWrap.className = "conflict-jump-pills";

      for (const cq of stats.conflictedQuestions) {
        const jumpBtn = document.createElement("button");
        jumpBtn.type = "button";
        jumpBtn.className = "conflict-jump-btn";
        jumpBtn.textContent = cq.label;
        jumpBtn.setAttribute("data-jump-q", cq.id);
        jumpBtn.addEventListener("click", () => {
          jumpToQuestion(shell, cq.id);
        });
        pillsWrap.appendChild(jumpBtn);
      }

      inner.append(msg, pillsWrap);
      conflictBanner.appendChild(inner);
      bannerHost.appendChild(conflictBanner);
    } else if (
      stats.totalQuestions > 0 &&
      stats.votedCount === stats.totalQuestions &&
      stats.alignedCount === stats.totalQuestions
    ) {
      const alignedBanner = document.createElement("div");
      alignedBanner.className = "banner banner-success";
      alignedBanner.style.marginBottom = "0";
      alignedBanner.textContent = "All questions are currently aligned!";
      bannerHost.appendChild(alignedBanner);
    }

    bannerHost.hidden = bannerHost.childElementCount === 0;
  }

  // 3. Patch Question-Tag Filter Bar
  const qFiltersHost = shell.querySelector("#mech-q-filters");
  if (qFiltersHost) {
    const uniqueTagMap = new Map();
    for (const q of questions) {
      const t = (q?.tag || "").trim();
      if (t) {
        const key = t.toLowerCase();
        if (!uniqueTagMap.has(key)) {
          uniqueTagMap.set(key, t);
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
        qTags.some((t) => t.toLowerCase() === activeQuestionTag.toLowerCase());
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
          for (const other of qFiltersHost.querySelectorAll(".pill")) {
            const ov = other.getAttribute("data-q-filter") || "";
            const active =
              ov === "ALL"
                ? activeQuestionTag === "ALL"
                : ov.toLowerCase() === activeQuestionTag.toLowerCase();
            other.classList.toggle("pill-active", active);
          }
          applyQuestionTagFilter(shell);
        });
        qFiltersHost.appendChild(pill);
      };

      addFilterPill("All", "ALL");
      for (const tag of qTags) {
        addFilterPill(tag, tag);
      }
    }
    applyQuestionTagFilter(shell);
  }

  // 4. Patch Individual Question Cards (targeted updates only — never touch input focus!)
  const votesByQ = mech.votes && typeof mech.votes === "object" ? mech.votes : {};
  const decisionsByQ =
    mech.decisions && typeof mech.decisions === "object" ? mech.decisions : {};
  const commentsByQ =
    mech.comments && typeof mech.comments === "object" ? mech.comments : {};

  for (const q of questions) {
    const card = shell.querySelector(`#question-card-${q.id}`);
    if (!card) continue;

    const qVotes = votesByQ[q.id] || {};
    const qDecision = decisionsByQ[q.id] || null;
    const summary = getQuestionVoteSummary(q, qVotes, qDecision);
    const myVote = currentRoleKey ? qVotes[currentRoleKey] || null : null;
    const mySelectedOptions =
      myVote?.options && typeof myVote.options === "object" ? myVote.options : {};

    // Status badge & card highlight classes
    const statusBadge = card.querySelector(`[data-q-status="${q.id}"]`);
    if (statusBadge) {
      const cfg = getStatusBadgeConfig(summary.status);
      statusBadge.className = `badge badge-${cfg.variant}`;
      statusBadge.textContent = cfg.label;
    }
    card.classList.toggle("is-conflict", summary.status === "conflict");
    card.classList.toggle("is-aligned", summary.status === "aligned");

    // Options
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
        const voters = summary.votersByOption[opt.id] || [];
        for (const voter of voters) {
          const pill = document.createElement("span");
          const isSelf = currentRoleKey && voter.roleKey === currentRoleKey;
          pill.className = isSelf ? "voter-pill voter-pill-self" : "voter-pill";
          pill.textContent = voter.role;
          votersWrap.appendChild(pill);
        }
      }
    }

    // Custom Option D input & submitted custom answers (typing-safe!)
    const customInput = card.querySelector(`[data-custom-input="${q.id}"]`);
    const customSaveBtn = card.querySelector(`[data-custom-save="${q.id}"]`);
    const customDirtyHint = card.querySelector(`[data-custom-dirty="${q.id}"]`);
    if (customInput) {
      customInput.disabled = !state.selectedRole;
      customInput.placeholder = state.selectedRole
        ? "Write your custom option..."
        : "Select your role in the top bar to write a custom option...";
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

    const customAnswersHost = card.querySelector(`[data-custom-answers="${q.id}"]`);
    if (customAnswersHost) {
      customAnswersHost.replaceChildren();
      for (const ans of summary.customAnswers) {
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

    // Collapsible Comments Drawer
    const rawComments =
      commentsByQ[q.id] && typeof commentsByQ[q.id] === "object"
        ? commentsByQ[q.id]
        : {};
    const commentsArr = Object.entries(rawComments)
      .filter(([, c]) => c && typeof c === "object" && typeof c.text === "string")
      .map(([commentId, c]) => ({
        id: commentId,
        role: c.role || c.roleKey || "Unknown",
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
      toggleBtn.textContent = `💬 Comments (${commentsArr.length}) ${
        isExpanded ? "▾" : "▸"
      }`;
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
        emptyP.textContent = "No comments yet. Start the discussion below.";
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
            delBtn.setAttribute("aria-label", "Delete comment");
            delBtn.textContent = "✕";
            delBtn.addEventListener("click", async () => {
              delBtn.disabled = true;
              try {
                await deleteQuestionComment(meta.id, q.id, comment.id);
              } catch (error) {
                delBtn.disabled = false;
                showToast(
                  error?.message || "Could not delete comment.",
                  "error"
                );
              }
            });
            itemHead.appendChild(delBtn);
          }

          const bodyP = document.createElement("p");
          bodyP.className = "comment-text";
          bodyP.textContent = comment.text;

          item.append(itemHead, bodyP);
          commentsList.appendChild(item);
        }
      }
    }

    // Comment input state (never wipe text or steal focus!)
    const commentInput = card.querySelector(`[data-comment-input="${q.id}"]`);
    const commentSubmit = card.querySelector(`[data-comment-submit="${q.id}"]`);
    if (commentInput) {
      commentInput.disabled = !state.selectedRole;
      commentInput.placeholder = state.selectedRole
        ? `Comment as ${state.selectedRole}...`
        : "Select your role in the top bar to comment...";
    }
    if (commentSubmit) {
      commentSubmit.disabled = !state.selectedRole;
    }
  }
}

/**
 * Resets module-level UI tracking when leaving the Mechanic Detail route.
 */
export function unmountMechanicView() {
  mountedMechId = null;
  mountedQuestionsSignature = null;
  activeQuestionTag = "ALL";
  lastPatchedRoleKey = null;
  expandedComments.clear();
  dirtyCustomInputs.clear();
}

/**
 * Renders or patches the Mechanic Detail view inside `container`.
 */
export function renderMechanicView(container, mechId) {
  if (state.firebaseReady && !state.mechanicsLoaded) {
    unmountMechanicView();
    renderStatusCard(
      container,
      "Loading mechanic...",
      "Fetching mechanic details from Firebase Realtime Database."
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
      "Mechanic Not Found",
      "No mechanic matching this ID exists in the database.",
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
      "This mechanic is a Draft (awaiting questions). Upload a questions JSON from the Home Dashboard to start voting."
    );
    return;
  }

  const signature = getQuestionsSignature(questions);
  const existingShell = container.querySelector(
    `[data-mechanic-shell="${mechId}"]`
  );

  if (
    mountedMechId !== mechId ||
    mountedQuestionsSignature !== signature ||
    !existingShell
  ) {
    if (mountedMechId !== mechId) {
      unmountMechanicView();
    }
    mountedMechId = mechId;
    mountedQuestionsSignature = signature;
    buildMechanicSkeleton(container, mech);
  }

  patchMechanicView(container, mech);
}
