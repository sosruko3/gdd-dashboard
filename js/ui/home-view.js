import {
  state,
  setState,
  setViewMode,
  setHideSettled,
  setGroupByTag,
  setSortBy,
} from "../state.js";
import { t, formatRelativeTime } from "../i18n.js";
import { navigate } from "../router.js";
import {
  updateMechanicInfo,
  clearMechanicQuestions,
  resetMechanicVotes,
  deleteMechanic,
  fetchFullDatabaseSnapshot,
} from "../firebase-service.js";
import { SAMPLE_MECHANIC_JSON, roleToKey } from "../utils/json-validator.js";
import {
  getMechanicStats,
  getUnvotedCountForRole,
  getMechanicLastActivity,
  isMechanicSettled,
} from "../utils/conflict-utils.js";
import { showToast } from "./toast.js";
import {
  openConfirmModal,
  openMechanicFormModal,
  openUploadJsonModal,
  openManageRolesModal,
} from "./admin-modals.js";

const UNTAGGED_GROUP_KEY = "__UNTAGGED__";

function getMechanicList() {
  const map =
    state.mechanics && typeof state.mechanics === "object"
      ? state.mechanics
      : {};
  return Object.entries(map).map(([mechId, record]) => {
    const rawMeta = record?.metadata || {};
    const questions = Array.isArray(rawMeta.questions) ? rawMeta.questions : [];
    const tags = Array.isArray(rawMeta.tags) ? rawMeta.tags : [];
    const meta = {
      id: rawMeta.id || mechId,
      title: rawMeta.title || mechId,
      description: rawMeta.description || "",
      themeColor: rawMeta.themeColor || "#3b82f6",
      icon: rawMeta.icon || "🧩",
      tags,
      minVoters: Number(rawMeta.minVoters) || 2,
      archived: Boolean(rawMeta.archived),
      createdAt: Number(rawMeta.createdAt) || 0,
      questionsUpdatedAt: Number(rawMeta.questionsUpdatedAt) || 0,
      questions,
    };

    const normalizedRecord = { ...record, metadata: meta };
    const stats = getMechanicStats(normalizedRecord);
    const currentRoleKey = state.selectedRole ? roleToKey(state.selectedRole) : "";
    const unvotedCount =
      currentRoleKey && questions.length > 0
        ? getUnvotedCountForRole(normalizedRecord, currentRoleKey)
        : 0;
    const lastActivity = getMechanicLastActivity(normalizedRecord);
    const isSettled = isMechanicSettled(normalizedRecord, 7);

    return {
      meta,
      record: normalizedRecord,
      stats,
      unvotedCount,
      lastActivity,
      isSettled,
      isDraft: questions.length === 0,
      totalQuestions: stats.totalQuestions,
      lockedCount: stats.finalizedCount,
    };
  });
}

async function copySampleJson() {
  const payload = JSON.stringify(SAMPLE_MECHANIC_JSON, null, 2);
  try {
    if (
      navigator.clipboard &&
      typeof navigator.clipboard.writeText === "function"
    ) {
      await navigator.clipboard.writeText(payload);
    } else {
      const temp = document.createElement("textarea");
      temp.value = payload;
      temp.setAttribute("readonly", "");
      temp.style.position = "fixed";
      temp.style.opacity = "0";
      document.body.appendChild(temp);
      temp.select();
      document.execCommand("copy");
      temp.remove();
    }
    showToast(t("sampleJsonCopiedToast"), "success");
  } catch {
    showToast(t("copyClipboardErrorToast"), "error");
  }
}

function renderBanner(bannerHost) {
  bannerHost.replaceChildren();
  if (state.firebaseReady && state.connected) {
    bannerHost.hidden = true;
    return;
  }

  bannerHost.hidden = false;
  const banner = document.createElement("div");
  banner.className = "banner banner-warning";
  banner.style.marginBottom = "0";

  const title = document.createElement("span");
  title.className = "banner-title";

  const body = document.createElement("span");

  if (!state.firebaseReady) {
    title.textContent = t("firebaseConfigRequiredTitle");
    body.textContent = t("firebaseConfigRequiredBody");
  } else {
    title.textContent = t("firebaseConnectingTitle");
    body.textContent = t("firebaseConnectingBody");
  }

  banner.append(title, body);
  bannerHost.appendChild(banner);
}

function renderAdminBar(adminBarHost) {
  adminBarHost.replaceChildren();
  if (!state.adminUser) {
    adminBarHost.hidden = true;
    return;
  }

  adminBarHost.hidden = false;
  const bar = document.createElement("div");
  bar.className = "admin-toolbar";

  const label = document.createElement("span");
  label.className = "admin-toolbar-label";
  label.textContent = t("adminToolsLabel");

  const actions = document.createElement("div");
  actions.className = "admin-toolbar-actions";

  const createBtn = document.createElement("button");
  createBtn.type = "button";
  createBtn.className = "btn btn-primary";
  createBtn.textContent = t("createDraftBtn");
  createBtn.addEventListener("click", () => openMechanicFormModal(null));

  const uploadBtn = document.createElement("button");
  uploadBtn.type = "button";
  uploadBtn.className = "btn btn-ghost";
  uploadBtn.textContent = t("uploadJsonBtn");
  uploadBtn.addEventListener("click", () => openUploadJsonModal(null));

  const rolesBtn = document.createElement("button");
  rolesBtn.type = "button";
  rolesBtn.className = "btn btn-ghost";
  rolesBtn.textContent = t("manageRolesBtn");
  rolesBtn.addEventListener("click", () => openManageRolesModal());

  const copyBtn = document.createElement("button");
  copyBtn.type = "button";
  copyBtn.className = "btn btn-ghost";
  copyBtn.textContent = t("copySampleJsonBtn");
  copyBtn.addEventListener("click", () => {
    copySampleJson();
  });

  const backupBtn = document.createElement("button");
  backupBtn.type = "button";
  backupBtn.className = "btn btn-ghost";
  backupBtn.textContent = t("backupJsonBtn");
  backupBtn.setAttribute("data-backup-json", "true");
  backupBtn.addEventListener("click", async () => {
    backupBtn.disabled = true;
    try {
      const snapshot = await fetchFullDatabaseSnapshot();
      const jsonText = JSON.stringify(snapshot, null, 2);
      const today = new Date().toISOString().slice(0, 10);
      const filename = `gdd-backup-${today}.json`;
      const blob = new Blob([jsonText], {
        type: "application/json;charset=utf-8",
      });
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
      showToast(t("backupDownloadedToast"), "success");
    } catch (error) {
      console.error("Failed to download backup:", error);
      showToast(error?.message || t("backupFailedToast"), "error");
    } finally {
      backupBtn.disabled = false;
    }
  });

  actions.append(createBtn, uploadBtn, rolesBtn, copyBtn, backupBtn);
  bar.append(label, actions);
  adminBarHost.appendChild(bar);
}

function createFooterButton(label, className, onClick) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = `btn btn-sm ${className}`;
  btn.textContent = label;
  btn.addEventListener("click", (event) => {
    event.stopPropagation();
    onClick();
  });
  return btn;
}

function activateMechanicItem(item) {
  const isAdmin = Boolean(state.adminUser);
  if (item.isDraft) {
    if (isAdmin) {
      openUploadJsonModal(item.meta);
    } else {
      showToast(t("draftGuestToast"), "info");
    }
    return;
  }
  navigate(`#/mechanic/${encodeURIComponent(item.meta.id)}`);
}

function bindCardActivation(el, item) {
  el.tabIndex = 0;
  el.setAttribute("role", "button");
  el.setAttribute(
    "aria-label",
    item.isDraft
      ? t("draftCardAria", { title: item.meta.title })
      : t("openCardAria", { title: item.meta.title })
  );
  el.addEventListener("click", () => activateMechanicItem(item));
  el.addEventListener("keydown", (event) => {
    if (event.target !== el) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      activateMechanicItem(item);
    }
  });
}

function confirmDeleteMechanic(meta, isDraft) {
  openConfirmModal({
    title: isDraft ? t("deleteDraftTitle") : t("deleteMechanicTitle"),
    message: isDraft
      ? t("deleteDraftMessage", { title: meta.title, id: meta.id })
      : t("deleteMechanicMessage", { title: meta.title, id: meta.id }),
    confirmLabel: t("deleteBtn"),
    danger: true,
    onConfirm: async () => {
      await deleteMechanic(meta.id);
      showToast(t("deletedMechanicToast", { title: meta.title }), "info");
    },
  });
}

function confirmResetVotes(meta, totalQuestions) {
  openConfirmModal({
    title: t("resetVotesTitle"),
    message: t("resetVotesMessage", {
      title: meta.title,
      count: totalQuestions,
    }),
    confirmLabel: t("resetVotesConfirm"),
    danger: true,
    onConfirm: async () => {
      await resetMechanicVotes(meta.id);
      showToast(t("resetVotesToast", { title: meta.title }), "success");
    },
  });
}

function confirmClearQuestions(meta) {
  openConfirmModal({
    title: t("clearQsTitle"),
    message: t("clearQsMessage", { title: meta.title }),
    confirmLabel: t("clearQsConfirm"),
    danger: true,
    onConfirm: async () => {
      await clearMechanicQuestions(meta.id);
      showToast(t("clearedQsToast", { title: meta.title }), "info");
    },
  });
}

async function toggleArchiveMechanic(meta) {
  const nextArchived = !meta.archived;
  try {
    await updateMechanicInfo(meta.id, { archived: nextArchived });
    showToast(
      nextArchived
        ? t("archivedMechanicToast", { title: meta.title })
        : t("restoredMechanicToast", { title: meta.title }),
      "info"
    );
  } catch (error) {
    showToast(error?.message || t("archiveErrorToast"), "error");
  }
}

/* ===================================
 * VIEW 1: CARDS (EXISTING RICH GRID)
 * =================================== */

function createMechanicCard(item, { showSettledBadge = false } = {}) {
  const { meta, stats, unvotedCount, lastActivity, isDraft, totalQuestions } =
    item;
  const isAdmin = Boolean(state.adminUser);

  const card = document.createElement("article");
  card.className = "mechanic-card";
  if (isDraft) {
    card.classList.add("mechanic-card-draft");
  }
  if (meta.archived) {
    card.classList.add("mechanic-card-archived");
  }
  if (!isDraft && stats.conflictCount > 0) {
    card.classList.add("has-conflict");
  }
  bindCardActivation(card, item);

  // Top accent bar
  const accent = document.createElement("div");
  accent.className = "mechanic-card-accent";
  if (!isDraft) {
    accent.style.backgroundColor = meta.themeColor;
  }

  // Body
  const body = document.createElement("div");
  body.className = "mechanic-card-body";

  const head = document.createElement("div");
  head.className = "mechanic-card-head";

  const iconEl = document.createElement("span");
  iconEl.className = "mechanic-icon";
  iconEl.textContent = meta.icon;

  const titleWrap = document.createElement("div");
  titleWrap.className = "mechanic-title-wrap";

  const titleEl = document.createElement("h2");
  titleEl.className = "mechanic-title";
  titleEl.textContent = meta.title;

  const idEl = document.createElement("span");
  idEl.className = "mechanic-id mono";
  idEl.textContent = meta.id;

  titleWrap.append(titleEl, idEl);
  head.append(iconEl, titleWrap);

  const descEl = document.createElement("p");
  descEl.className = "mechanic-desc";
  descEl.textContent =
    meta.description || (isDraft ? t("draftNoDesc") : t("activeNoDesc"));

  body.append(head, descEl);

  if (meta.tags.length > 0) {
    const tagsWrap = document.createElement("div");
    tagsWrap.className = "mechanic-tags";
    for (const tag of meta.tags) {
      const chip = document.createElement("span");
      chip.className = "tag-chip";
      chip.textContent = tag;
      tagsWrap.appendChild(chip);
    }
    body.appendChild(tagsWrap);
  }

  // Status / progress row
  const metaRow = document.createElement("div");
  metaRow.className = "mechanic-meta-row";

  if (isDraft) {
    const statusBadge = document.createElement("span");
    statusBadge.className = "badge badge-warning";
    statusBadge.textContent = t("draftBadge");
    metaRow.appendChild(statusBadge);
  } else if (totalQuestions > 0 && stats.finalizedCount === totalQuestions) {
    const allFinalizedBadge = document.createElement("span");
    allFinalizedBadge.className = "badge badge-success";
    allFinalizedBadge.textContent = t("allFinalizedBadge", {
      done: totalQuestions,
      total: totalQuestions,
    });
    metaRow.appendChild(allFinalizedBadge);
  } else {
    const finalizedBadge = document.createElement("span");
    finalizedBadge.className = "badge badge-neutral";
    finalizedBadge.textContent = t("finalizedProgressBadge", {
      done: stats.finalizedCount,
      total: totalQuestions,
    });
    metaRow.appendChild(finalizedBadge);

    if (stats.round2Count > 0) {
      const round2Badge = document.createElement("span");
      round2Badge.className = "badge badge-round2";
      round2Badge.textContent = t("round2CountBadge", {
        count: stats.round2Count,
      });
      metaRow.appendChild(round2Badge);
    }

    if (stats.conflictCount > 0) {
      const conflictBadge = document.createElement("span");
      conflictBadge.className = "badge badge-danger";
      conflictBadge.textContent = t("conflictCountBadge", {
        count: stats.conflictCount,
      });
      metaRow.appendChild(conflictBadge);
    }

    if (unvotedCount > 0) {
      const unvotedBadge = document.createElement("span");
      unvotedBadge.className = "badge badge-unvoted";
      unvotedBadge.textContent = t("unvotedHomePill", { count: unvotedCount });
      metaRow.appendChild(unvotedBadge);
    }
  }

  if (showSettledBadge) {
    const settledBadge = document.createElement("span");
    settledBadge.className = "badge badge-settled";
    settledBadge.textContent = t("settledBadge");
    metaRow.appendChild(settledBadge);
  }

  if (meta.archived) {
    const archivedBadge = document.createElement("span");
    archivedBadge.className = "badge badge-neutral";
    archivedBadge.textContent = t("archivedBadge");
    metaRow.appendChild(archivedBadge);
  }

  body.appendChild(metaRow);

  if (lastActivity > 0) {
    const activityTime = formatRelativeTime(lastActivity);
    if (activityTime) {
      const activityLine = document.createElement("p");
      activityLine.className = "mechanic-last-activity";
      activityLine.textContent = t("lastActivityLabel", { time: activityTime });
      body.appendChild(activityLine);
    }
  }

  card.append(accent, body);

  // Admin Footer (only when logged in as Admin)
  if (isAdmin) {
    const footer = document.createElement("div");
    footer.className = "mechanic-card-footer";

    if (isDraft) {
      footer.appendChild(
        createFooterButton(t("cardUploadJsonBtn"), "btn-primary", () => {
          openUploadJsonModal(meta);
        })
      );
      footer.appendChild(
        createFooterButton(t("cardEditBtn"), "btn-ghost", () => {
          openMechanicFormModal(meta);
        })
      );
      footer.appendChild(
        createFooterButton(t("cardDeleteBtn"), "btn-danger-ghost", () => {
          confirmDeleteMechanic(meta, true);
        })
      );
    } else {
      footer.appendChild(
        createFooterButton(t("cardEditBtn"), "btn-ghost", () => {
          openMechanicFormModal(meta);
        })
      );
      footer.appendChild(
        createFooterButton(t("cardResetVotesBtn"), "btn-ghost", () => {
          confirmResetVotes(meta, totalQuestions);
        })
      );
      footer.appendChild(
        createFooterButton(t("cardClearQsBtn"), "btn-ghost", () => {
          confirmClearQuestions(meta);
        })
      );
      footer.appendChild(
        createFooterButton(
          meta.archived ? t("cardUnarchiveBtn") : t("cardArchiveBtn"),
          "btn-ghost",
          () => {
            toggleArchiveMechanic(meta);
          }
        )
      );
      footer.appendChild(
        createFooterButton(t("cardDeleteBtn"), "btn-danger-ghost", () => {
          confirmDeleteMechanic(meta, false);
        })
      );
    }

    card.appendChild(footer);
  }

  return card;
}

/* ===================================
 * VIEW 2: LIST (FILE-EXPLORER DETAILS)
 * =================================== */

function createMechanicListRow(item, { showSettledBadge = false } = {}) {
  const { meta, stats, unvotedCount, lastActivity, isDraft, totalQuestions } =
    item;
  const isAdmin = Boolean(state.adminUser);

  const row = document.createElement("article");
  row.className = "mechanic-list-row";
  if (isDraft) {
    row.classList.add("mechanic-list-row-draft");
  } else {
    row.style.borderLeftColor = meta.themeColor;
  }
  if (meta.archived) {
    row.classList.add("mechanic-list-row-archived");
  }
  if (!isDraft && stats.conflictCount > 0) {
    row.classList.add("has-conflict");
  }
  bindCardActivation(row, item);

  // Small Icon
  const iconEl = document.createElement("span");
  iconEl.className = "list-icon";
  iconEl.textContent = meta.icon;

  // Title + Tags
  const mainWrap = document.createElement("div");
  mainWrap.className = "list-main";

  const titleEl = document.createElement("span");
  titleEl.className = "list-title";
  titleEl.textContent = meta.title;
  titleEl.title = meta.title;
  mainWrap.appendChild(titleEl);

  if (meta.tags.length > 0) {
    const tagsWrap = document.createElement("div");
    tagsWrap.className = "list-tags";
    for (const tag of meta.tags) {
      const chip = document.createElement("span");
      chip.className = "tag-chip";
      chip.textContent = tag;
      tagsWrap.appendChild(chip);
    }
    mainWrap.appendChild(tagsWrap);
  }

  // Status Column
  const statusWrap = document.createElement("div");
  statusWrap.className = "list-status";

  if (isDraft) {
    const draftPill = document.createElement("span");
    draftPill.className = "badge badge-warning badge-compact";
    draftPill.textContent = t("listDraftPill");
    statusWrap.appendChild(draftPill);
  } else if (totalQuestions > 0 && stats.finalizedCount === totalQuestions) {
    const donePill = document.createElement("span");
    donePill.className = "badge badge-success badge-compact";
    donePill.textContent = `✅ ${totalQuestions}/${totalQuestions}`;
    statusWrap.appendChild(donePill);
  } else {
    const progressPill = document.createElement("span");
    progressPill.className = "badge badge-neutral badge-compact";
    progressPill.textContent = `${stats.finalizedCount}/${totalQuestions}`;
    statusWrap.appendChild(progressPill);

    if (stats.round2Count > 0) {
      const r2Pill = document.createElement("span");
      r2Pill.className = "badge badge-round2 badge-compact";
      r2Pill.textContent = `⚡ ${stats.round2Count}`;
      r2Pill.title = t("round2CountBadge", { count: stats.round2Count });
      statusWrap.appendChild(r2Pill);
    }

    if (stats.conflictCount > 0) {
      const conflictPill = document.createElement("span");
      conflictPill.className = "badge badge-danger badge-compact";
      conflictPill.textContent = `⚠ ${stats.conflictCount}`;
      conflictPill.title = t("conflictCountBadge", { count: stats.conflictCount });
      statusWrap.appendChild(conflictPill);
    }

    if (unvotedCount > 0) {
      const unvotedPill = document.createElement("span");
      unvotedPill.className = "badge badge-unvoted badge-compact";
      unvotedPill.textContent = `📝 ${unvotedCount}`;
      unvotedPill.title = t("unvotedHomePill", { count: unvotedCount });
      statusWrap.appendChild(unvotedPill);
    }
  }

  if (showSettledBadge) {
    const settledPill = document.createElement("span");
    settledPill.className = "badge badge-settled badge-compact";
    settledPill.textContent = t("settledBadge");
    statusWrap.appendChild(settledPill);
  }

  if (meta.archived) {
    const archivedPill = document.createElement("span");
    archivedPill.className = "badge badge-neutral badge-compact";
    archivedPill.textContent = t("archivedBadge");
    statusWrap.appendChild(archivedPill);
  }

  row.append(iconEl, mainWrap, statusWrap);

  // Last Activity
  const activityTime = lastActivity > 0 ? formatRelativeTime(lastActivity) : "";
  if (activityTime) {
    const activityEl = document.createElement("span");
    activityEl.className = "list-activity";
    activityEl.textContent = activityTime;
    activityEl.title = t("lastActivityLabel", { time: activityTime });
    row.appendChild(activityEl);
  }

  // Compact Admin Actions
  if (isAdmin) {
    const actionsWrap = document.createElement("div");
    actionsWrap.className = "list-actions";

    if (isDraft) {
      actionsWrap.appendChild(
        createFooterButton(t("cardUploadJsonBtn"), "btn-primary", () => {
          openUploadJsonModal(meta);
        })
      );
      actionsWrap.appendChild(
        createFooterButton(t("cardEditBtn"), "btn-ghost", () => {
          openMechanicFormModal(meta);
        })
      );
      actionsWrap.appendChild(
        createFooterButton(t("cardDeleteBtn"), "btn-danger-ghost", () => {
          confirmDeleteMechanic(meta, true);
        })
      );
    } else {
      actionsWrap.appendChild(
        createFooterButton(t("cardEditBtn"), "btn-ghost", () => {
          openMechanicFormModal(meta);
        })
      );
      actionsWrap.appendChild(
        createFooterButton(
          meta.archived ? t("cardUnarchiveBtn") : t("cardArchiveBtn"),
          "btn-ghost",
          () => {
            toggleArchiveMechanic(meta);
          }
        )
      );
      actionsWrap.appendChild(
        createFooterButton(t("cardDeleteBtn"), "btn-danger-ghost", () => {
          confirmDeleteMechanic(meta, false);
        })
      );
    }

    row.appendChild(actionsWrap);
  }

  return row;
}

/* ===================================
 * VIEW 3: COMPACT (ULTRA-DENSE TILES)
 * =================================== */

function buildCompactTooltip(item, showSettledBadge) {
  const { meta, stats, unvotedCount, lastActivity, isDraft, totalQuestions } =
    item;
  const lines = [meta.title];

  if (isDraft) {
    lines.push(t("compactDraftTooltip"));
  } else if (totalQuestions > 0 && stats.finalizedCount === totalQuestions) {
    lines.push(
      t("allFinalizedBadge", { done: totalQuestions, total: totalQuestions })
    );
  } else {
    const statusParts = [
      t("finalizedProgressBadge", {
        done: stats.finalizedCount,
        total: totalQuestions,
      }),
    ];
    if (stats.round2Count > 0) {
      statusParts.push(t("round2CountBadge", { count: stats.round2Count }));
    }
    if (stats.conflictCount > 0) {
      statusParts.push(t("conflictCountBadge", { count: stats.conflictCount }));
    }
    if (unvotedCount > 0) {
      statusParts.push(t("unvotedHomePill", { count: unvotedCount }));
    }
    lines.push(statusParts.join(" · "));
  }

  if (showSettledBadge) {
    lines.push(t("settledBadge"));
  }
  if (meta.archived) {
    lines.push(t("archivedBadge"));
  }
  if (lastActivity > 0) {
    const rel = formatRelativeTime(lastActivity);
    if (rel) {
      lines.push(t("lastActivityLabel", { time: rel }));
    }
  }

  return lines.join("\n");
}

function createMechanicCompactTile(item, { showSettledBadge = false } = {}) {
  const { meta, stats, isDraft, totalQuestions } = item;

  const tile = document.createElement("article");
  tile.className = "mechanic-compact-tile";
  if (isDraft) {
    tile.classList.add("mechanic-compact-tile-draft");
  } else {
    tile.style.borderLeftColor = meta.themeColor;
  }
  if (meta.archived) {
    tile.classList.add("mechanic-compact-tile-archived");
  }
  if (!isDraft && stats.conflictCount > 0) {
    tile.classList.add("has-conflict");
  }
  tile.title = buildCompactTooltip(item, showSettledBadge);
  bindCardActivation(tile, item);

  const iconEl = document.createElement("span");
  iconEl.className = "compact-icon";
  iconEl.textContent = meta.icon;

  const titleEl = document.createElement("span");
  titleEl.className = "compact-title";
  titleEl.textContent = meta.title;

  const statusEl = document.createElement("span");
  statusEl.className = "compact-status";

  if (showSettledBadge) {
    const settledChip = document.createElement("span");
    settledChip.className = "compact-settled-chip";
    settledChip.textContent = t("settledBadge");
    statusEl.appendChild(settledChip);
  }

  if (isDraft) {
    const dot = document.createElement("span");
    dot.className = "compact-draft-dot";
    dot.textContent = "◦";
    statusEl.appendChild(dot);
  } else if (totalQuestions > 0 && stats.finalizedCount === totalQuestions) {
    const tick = document.createElement("span");
    tick.className = "compact-done-tick";
    tick.textContent = "✅";
    statusEl.appendChild(tick);
  } else if (stats.conflictCount > 0) {
    const conflict = document.createElement("span");
    conflict.className = "compact-conflict-pill";
    conflict.textContent = `⚠ ${stats.conflictCount}`;
    statusEl.appendChild(conflict);
  } else {
    const progress = document.createElement("span");
    progress.className = "compact-progress-pill";
    progress.textContent = `${stats.finalizedCount}/${totalQuestions}`;
    statusEl.appendChild(progress);
  }

  tile.append(iconEl, titleEl, statusEl);
  return tile;
}

/* ===================================
 * SORTING & COLLECTION RENDERING
 * =================================== */

function sortMechanics(items) {
  const locale = state.lang === "en" ? "en" : "tr";
  const sortKey = state.sortBy || "newest";

  items.sort((a, b) => {
    // Always keep non-archived before archived
    const archDiff = (a.meta.archived ? 1 : 0) - (b.meta.archived ? 1 : 0);
    if (archDiff !== 0) return archDiff;

    if (sortKey === "activity") {
      const actDiff = (b.lastActivity || 0) - (a.lastActivity || 0);
      if (actDiff !== 0) return actDiff;
      return (b.meta.createdAt || 0) - (a.meta.createdAt || 0);
    }

    if (sortKey === "alpha") {
      return a.meta.title.localeCompare(b.meta.title, locale, {
        sensitivity: "base",
      });
    }

    if (sortKey === "conflicts") {
      const conflictDiff =
        (b.stats.conflictCount || 0) - (a.stats.conflictCount || 0);
      if (conflictDiff !== 0) return conflictDiff;

      const r2Diff = (b.stats.round2Count || 0) - (a.stats.round2Count || 0);
      if (r2Diff !== 0) return r2Diff;

      const unvotedDiff = (b.unvotedCount || 0) - (a.unvotedCount || 0);
      if (unvotedDiff !== 0) return unvotedDiff;

      const actDiff = (b.lastActivity || 0) - (a.lastActivity || 0);
      if (actDiff !== 0) return actDiff;

      const draftDiff = (a.isDraft ? 1 : 0) - (b.isDraft ? 1 : 0);
      if (draftDiff !== 0) return draftDiff;

      return (b.meta.createdAt || 0) - (a.meta.createdAt || 0);
    }

    // Default "newest": Active before Draft, then createdAt desc
    const draftDiff = (a.isDraft ? 1 : 0) - (b.isDraft ? 1 : 0);
    if (draftDiff !== 0) return draftDiff;
    return (b.meta.createdAt || 0) - (a.meta.createdAt || 0);
  });
}

function renderItemCollection(items, isSearchActive) {
  const mode = state.viewMode || "cards";
  const container = document.createElement("div");

  if (mode === "list") {
    container.className = "mechanic-list";
    for (const item of items) {
      const showSettledBadge = Boolean(
        state.hideSettled && isSearchActive && item.isSettled
      );
      container.appendChild(createMechanicListRow(item, { showSettledBadge }));
    }
    return container;
  }

  if (mode === "compact") {
    container.className = "mechanic-compact-grid";
    for (const item of items) {
      const showSettledBadge = Boolean(
        state.hideSettled && isSearchActive && item.isSettled
      );
      container.appendChild(
        createMechanicCompactTile(item, { showSettledBadge })
      );
    }
    return container;
  }

  container.className = "mechanic-grid";
  for (const item of items) {
    const showSettledBadge = Boolean(
      state.hideSettled && isSearchActive && item.isSettled
    );
    container.appendChild(createMechanicCard(item, { showSettledBadge }));
  }
  return container;
}

function renderGroupedByTag(items, isSearchActive) {
  const locale = state.lang === "en" ? "en" : "tr";
  const groupMap = new Map();

  for (const item of items) {
    const primaryTag = item.meta.tags.length > 0 ? item.meta.tags[0] : "";
    const key = primaryTag ? primaryTag.toLowerCase() : UNTAGGED_GROUP_KEY;
    if (!groupMap.has(key)) {
      groupMap.set(key, {
        key,
        label: primaryTag || t("untaggedGroup"),
        items: [],
      });
    }
    groupMap.get(key).items.push(item);
  }

  const groups = [...groupMap.values()].sort((a, b) => {
    if (a.key === UNTAGGED_GROUP_KEY) return 1;
    if (b.key === UNTAGGED_GROUP_KEY) return -1;
    return a.label.localeCompare(b.label, locale, { sensitivity: "base" });
  });

  const groupsStack = document.createElement("div");
  groupsStack.className = "tag-groups-stack";

  for (const group of groups) {
    const section = document.createElement("section");
    section.className = "tag-group-section";

    const header = document.createElement("h3");
    header.className = "tag-group-header";

    const titleSpan = document.createElement("span");
    titleSpan.textContent = group.label;

    const countSpan = document.createElement("span");
    countSpan.className = "group-count";
    countSpan.textContent = `(${group.items.length})`;

    header.append(titleSpan, countSpan);
    section.append(header, renderItemCollection(group.items, isSearchActive));
    groupsStack.appendChild(section);
  }

  return groupsStack;
}

/* ===================================
 * PERSISTENT HOME SHELL & TOOLBAR
 * =================================== */

function createHomeShell() {
  const stack = document.createElement("div");
  stack.className = "dashboard-stack";
  stack.setAttribute("data-home-shell", "true");
  stack.setAttribute("data-home-lang", state.lang);

  const bannerHost = document.createElement("div");
  bannerHost.id = "home-banner";

  const adminBarHost = document.createElement("div");
  adminBarHost.id = "home-admin-bar";

  const filterBar = document.createElement("div");
  filterBar.id = "home-filters";
  filterBar.className = "filter-bar";

  // Row 1: Search + View Mode Switcher (Line 1) + Sort Selector
  const rowPrimary = document.createElement("div");
  rowPrimary.className = "toolbar-row-primary";

  const linePrimary = document.createElement("div");
  linePrimary.className = "toolbar-line-1";

  const searchInput = document.createElement("input");
  searchInput.id = "home-search-input";
  searchInput.type = "search";
  searchInput.className = "text-input search-input";
  searchInput.placeholder = t("searchPlaceholder");
  searchInput.setAttribute("aria-label", t("searchAria"));
  searchInput.value = state.searchQuery || "";
  searchInput.addEventListener("input", (event) => {
    setState({ searchQuery: event.target.value });
  });

  // Segmented View Switcher
  const viewSwitcher = document.createElement("div");
  viewSwitcher.id = "home-view-switcher";
  viewSwitcher.className = "view-switcher";
  viewSwitcher.setAttribute("role", "group");
  viewSwitcher.setAttribute("aria-label", t("viewModeGroupAria"));

  const viewModeDefs = [
    { mode: "cards", icon: "⊞", label: t("viewModeCards") },
    { mode: "list", icon: "☰", label: t("viewModeList") },
    { mode: "compact", icon: "▪", label: t("viewModeCompact") },
  ];

  for (const def of viewModeDefs) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "view-switcher-btn";
    btn.setAttribute("data-view-mode", def.mode);
    btn.setAttribute("aria-pressed", String(state.viewMode === def.mode));
    btn.setAttribute("aria-label", def.label);
    btn.title = def.label;

    const iconSpan = document.createElement("span");
    iconSpan.className = "view-switcher-icon";
    iconSpan.setAttribute("aria-hidden", "true");
    iconSpan.textContent = def.icon;

    const labelSpan = document.createElement("span");
    labelSpan.className = "view-switcher-label";
    labelSpan.textContent = def.label;

    btn.append(iconSpan, labelSpan);
    btn.addEventListener("click", () => {
      setViewMode(def.mode);
    });
    viewSwitcher.appendChild(btn);
  }

  linePrimary.append(searchInput, viewSwitcher);

  // Sort Selector
  const sortControl = document.createElement("div");
  sortControl.className = "sort-control";

  const sortLabel = document.createElement("label");
  sortLabel.className = "sort-label";
  sortLabel.setAttribute("for", "home-sort-select");
  sortLabel.textContent = t("sortLabel");

  const sortSelect = document.createElement("select");
  sortSelect.id = "home-sort-select";
  sortSelect.className = "select-input sort-select";
  sortSelect.setAttribute("aria-label", t("sortAria"));

  const sortOptions = [
    { value: "newest", label: t("sortNewest") },
    { value: "activity", label: t("sortActivity") },
    { value: "alpha", label: t("sortAlpha") },
    { value: "conflicts", label: t("sortConflicts") },
  ];
  for (const opt of sortOptions) {
    const optEl = document.createElement("option");
    optEl.value = opt.value;
    optEl.textContent = opt.label;
    sortSelect.appendChild(optEl);
  }
  sortSelect.value = state.sortBy || "newest";
  sortSelect.addEventListener("change", (event) => {
    setSortBy(event.target.value);
  });

  sortControl.append(sortLabel, sortSelect);
  rowPrimary.append(linePrimary, sortControl);

  // Row 2: Tag Filter Pills + Compact Checkboxes + Show Archived
  const rowSecondary = document.createElement("div");
  rowSecondary.className = "toolbar-row-secondary";

  const filterPills = document.createElement("div");
  filterPills.id = "home-filter-pills";
  filterPills.className = "filter-pills";

  const togglesWrap = document.createElement("div");
  togglesWrap.className = "toolbar-toggles";

  // Group by Tag checkbox
  const groupTagLabel = document.createElement("label");
  groupTagLabel.id = "home-group-tag-label";
  groupTagLabel.className = "toolbar-checkbox";

  const groupTagInput = document.createElement("input");
  groupTagInput.id = "home-group-tag-checkbox";
  groupTagInput.type = "checkbox";
  groupTagInput.checked = Boolean(state.groupByTag);
  groupTagInput.addEventListener("change", (event) => {
    setGroupByTag(event.target.checked);
  });

  const groupTagText = document.createElement("span");
  groupTagText.textContent = t("groupByTagLabel");
  groupTagLabel.append(groupTagInput, groupTagText);

  // Hide Settled (≥7d) checkbox
  const hideSettledLabel = document.createElement("label");
  hideSettledLabel.id = "home-hide-settled-label";
  hideSettledLabel.className = "toolbar-checkbox";

  const hideSettledInput = document.createElement("input");
  hideSettledInput.id = "home-hide-settled-checkbox";
  hideSettledInput.type = "checkbox";
  hideSettledInput.checked = Boolean(state.hideSettled);
  hideSettledInput.addEventListener("change", (event) => {
    setHideSettled(event.target.checked);
  });

  const hideSettledText = document.createElement("span");
  hideSettledText.id = "home-hide-settled-text";
  hideSettledText.textContent = t("hideSettledLabel");
  hideSettledLabel.append(hideSettledInput, hideSettledText);

  const archivedToggleWrap = document.createElement("div");
  archivedToggleWrap.id = "home-archived-toggle-wrap";

  togglesWrap.append(groupTagLabel, hideSettledLabel, archivedToggleWrap);
  rowSecondary.append(filterPills, togglesWrap);

  filterBar.append(rowPrimary, rowSecondary);

  const gridHost = document.createElement("div");
  gridHost.id = "home-grid";

  stack.append(bannerHost, adminBarHost, filterBar, gridHost);
  return stack;
}

/**
 * Renders (or updates in-place) the Home Dashboard inside `container`.
 * Preserves #home-search-input DOM node and focus across live Firebase updates,
 * and cleanly remounts when state.lang switches between TR and EN.
 */
export function renderHomeView(container) {
  let shell = container.querySelector('[data-home-shell="true"]');
  if (!shell || shell.getAttribute("data-home-lang") !== state.lang) {
    shell = createHomeShell();
    container.replaceChildren(shell);
  }

  const bannerHost = shell.querySelector("#home-banner");
  const adminBarHost = shell.querySelector("#home-admin-bar");
  const filterPillsHost = shell.querySelector("#home-filter-pills");
  const searchInput = shell.querySelector("#home-search-input");
  const viewSwitcher = shell.querySelector("#home-view-switcher");
  const sortSelect = shell.querySelector("#home-sort-select");
  const groupTagLabel = shell.querySelector("#home-group-tag-label");
  const groupTagCheckbox = shell.querySelector("#home-group-tag-checkbox");
  const hideSettledCheckbox = shell.querySelector("#home-hide-settled-checkbox");
  const hideSettledText = shell.querySelector("#home-hide-settled-text");
  const archivedToggleWrap = shell.querySelector("#home-archived-toggle-wrap");
  const gridHost = shell.querySelector("#home-grid");

  // Keep search input value synced only when externally reset (never clobbering active typing)
  if (searchInput && searchInput.value !== state.searchQuery) {
    searchInput.value = state.searchQuery || "";
  }

  // Sync View Switcher active states
  if (viewSwitcher) {
    for (const btn of viewSwitcher.querySelectorAll("[data-view-mode]")) {
      const isActive = btn.getAttribute("data-view-mode") === state.viewMode;
      btn.classList.toggle("is-active", isActive);
      btn.setAttribute("aria-pressed", String(isActive));
    }
  }

  // Sync Sort Selector
  if (sortSelect && sortSelect.value !== state.sortBy) {
    sortSelect.value = state.sortBy || "newest";
  }

  renderBanner(bannerHost);
  renderAdminBar(adminBarHost);

  const allItems = getMechanicList();
  const archivedCount = allItems.filter((item) => item.meta.archived).length;

  const visibilityFiltered = allItems.filter((item) =>
    state.showArchived ? true : !item.meta.archived
  );

  // Collect unique tags sorted alphabetically
  const tagMap = new Map();
  for (const item of visibilityFiltered) {
    for (const tag of item.meta.tags) {
      const key = tag.toLowerCase();
      if (!tagMap.has(key)) {
        tagMap.set(key, tag);
      }
    }
  }
  const sortedTags = [...tagMap.values()].sort((a, b) =>
    a.localeCompare(b, state.lang === "en" ? "en" : "tr", {
      sensitivity: "base",
    })
  );

  const activeTagValid =
    state.activeTag === "ALL" ||
    sortedTags.some((tag) => tag.toLowerCase() === state.activeTag.toLowerCase());
  const effectiveTag = activeTagValid ? state.activeTag : "ALL";
  if (!activeTagValid && state.activeTag !== "ALL") {
    state.activeTag = "ALL";
  }

  // Render Tag Pills
  filterPillsHost.replaceChildren();
  const allPill = document.createElement("button");
  allPill.type = "button";
  allPill.className = effectiveTag === "ALL" ? "pill pill-active" : "pill";
  allPill.textContent = t("filterAll");
  allPill.addEventListener("click", () => {
    setState({ activeTag: "ALL" });
  });
  filterPillsHost.appendChild(allPill);

  for (const tag of sortedTags) {
    const pill = document.createElement("button");
    pill.type = "button";
    const isActive =
      effectiveTag !== "ALL" &&
      effectiveTag.toLowerCase() === tag.toLowerCase();
    pill.className = isActive ? "pill pill-active" : "pill";
    pill.textContent = tag;
    pill.addEventListener("click", () => {
      setState({ activeTag: tag });
    });
    filterPillsHost.appendChild(pill);
  }

  // Filter by Tag first so settled counts reflect current tag scope
  const tagFiltered = visibilityFiltered.filter((item) => {
    if (effectiveTag === "ALL") return true;
    return item.meta.tags.some(
      (tag) => tag.toLowerCase() === effectiveTag.toLowerCase()
    );
  });

  const settledCountInScope = tagFiltered.filter((item) => item.isSettled).length;

  // Sync Group by Tag toggle (disabled/subtle when specific tag is selected)
  const canGroupByTag = effectiveTag === "ALL";
  if (groupTagCheckbox) {
    groupTagCheckbox.checked = Boolean(state.groupByTag);
    groupTagCheckbox.disabled = !canGroupByTag;
  }
  if (groupTagLabel) {
    groupTagLabel.classList.toggle("is-disabled", !canGroupByTag);
    groupTagLabel.title = canGroupByTag ? "" : t("groupByTagDisabledTitle");
  }

  // Sync Hide Settled (≥7d) toggle + live count
  if (hideSettledCheckbox) {
    hideSettledCheckbox.checked = Boolean(state.hideSettled);
  }
  if (hideSettledText) {
    hideSettledText.textContent =
      settledCountInScope > 0
        ? t("hideSettledWithCount", { count: settledCountInScope })
        : t("hideSettledLabel");
  }

  // Render Show/Hide Archived toggle if archivedCount > 0
  archivedToggleWrap.replaceChildren();
  if (archivedCount > 0) {
    const archiveToggleBtn = document.createElement("button");
    archiveToggleBtn.type = "button";
    archiveToggleBtn.className = state.showArchived
      ? "pill pill-active"
      : "pill";
    archiveToggleBtn.textContent = state.showArchived
      ? t("hideArchivedBtn", { count: archivedCount })
      : t("showArchivedBtn", { count: archivedCount });
    archiveToggleBtn.addEventListener("click", () => {
      setState({ showArchived: !state.showArchived });
    });
    archivedToggleWrap.appendChild(archiveToggleBtn);
  }

  // Render Grid / Loading / Empty State
  gridHost.replaceChildren();

  if (state.firebaseReady && !state.mechanicsLoaded) {
    const loadingCard = document.createElement("div");
    loadingCard.className = "empty-state";
    const title = document.createElement("h2");
    title.className = "empty-state-title";
    title.textContent = t("loadingMechanicsTitle");
    const desc = document.createElement("p");
    desc.className = "empty-state-desc";
    desc.textContent = t("loadingMechanicsDesc");
    loadingCard.append(title, desc);
    gridHost.appendChild(loadingCard);
    return;
  }

  const query = (state.searchQuery || "").trim().toLowerCase();
  const isSearchActive = query.length > 0;

  // Smart Search Override: when searching, include settled mechanics even if hideSettled is ON
  const filtered = tagFiltered.filter((item) => {
    if (state.hideSettled && !isSearchActive && item.isSettled) {
      return false;
    }

    if (isSearchActive) {
      const haystack = [
        item.meta.title,
        item.meta.description,
        item.meta.id,
        ...item.meta.tags,
      ]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(query)) return false;
    }

    return true;
  });

  sortMechanics(filtered);

  if (filtered.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty-state";

    const icon = document.createElement("div");
    icon.className = "empty-state-icon";
    icon.textContent = allItems.length === 0 ? "🧩" : "🔍";

    const title = document.createElement("h2");
    title.className = "empty-state-title";

    const desc = document.createElement("p");
    desc.className = "empty-state-desc";

    const hiddenBySettled =
      state.hideSettled && !isSearchActive && settledCountInScope > 0;
    const hasActiveFilters =
      effectiveTag !== "ALL" ||
      isSearchActive ||
      hiddenBySettled ||
      (!state.showArchived &&
        archivedCount > 0 &&
        allItems.length === archivedCount);

    if (allItems.length === 0) {
      title.textContent = t("noMechanicsTitle");
      desc.textContent = state.adminUser
        ? t("noMechanicsAdminDesc")
        : t("noMechanicsGuestDesc");
    } else {
      title.textContent = t("noMatchingMechanicsTitle");
      desc.textContent = t("noMatchingMechanicsDesc");
    }

    empty.append(icon, title, desc);

    if (hasActiveFilters) {
      const clearBtn = document.createElement("button");
      clearBtn.type = "button";
      clearBtn.className = "btn btn-ghost";
      clearBtn.textContent = t("clearFiltersBtn");
      clearBtn.addEventListener("click", () => {
        if (hiddenBySettled) {
          setHideSettled(false);
        }
        setState({
          activeTag: "ALL",
          searchQuery: "",
          showArchived:
            !state.showArchived &&
            archivedCount > 0 &&
            allItems.length === archivedCount
              ? true
              : state.showArchived,
        });
      });
      empty.appendChild(clearBtn);
    }

    gridHost.appendChild(empty);
    return;
  }

  if (state.groupByTag && effectiveTag === "ALL") {
    gridHost.appendChild(renderGroupedByTag(filtered, isSearchActive));
  } else {
    gridHost.appendChild(renderItemCollection(filtered, isSearchActive));
  }
}
