import { state, setState } from "../state.js";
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
} from "../utils/conflict-utils.js";
import { showToast } from "./toast.js";
import {
  openConfirmModal,
  openMechanicFormModal,
  openUploadJsonModal,
  openManageRolesModal,
} from "./admin-modals.js";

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

    return {
      meta,
      record: normalizedRecord,
      stats,
      unvotedCount,
      lastActivity,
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

function createMechanicCard(item) {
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
  card.tabIndex = 0;
  card.setAttribute("role", "button");
  card.setAttribute(
    "aria-label",
    isDraft
      ? t("draftCardAria", { title: meta.title })
      : t("openCardAria", { title: meta.title })
  );

  const activateCard = () => {
    if (isDraft) {
      if (isAdmin) {
        openUploadJsonModal(meta);
      } else {
        showToast(t("draftGuestToast"), "info");
      }
      return;
    }
    navigate(`#/mechanic/${encodeURIComponent(meta.id)}`);
  };

  card.addEventListener("click", activateCard);
  card.addEventListener("keydown", (event) => {
    if (event.target !== card) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      activateCard();
    }
  });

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
          openConfirmModal({
            title: t("deleteDraftTitle"),
            message: t("deleteDraftMessage", {
              title: meta.title,
              id: meta.id,
            }),
            confirmLabel: t("deleteBtn"),
            danger: true,
            onConfirm: async () => {
              await deleteMechanic(meta.id);
              showToast(t("deletedMechanicToast", { title: meta.title }), "info");
            },
          });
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
        })
      );
      footer.appendChild(
        createFooterButton(t("cardClearQsBtn"), "btn-ghost", () => {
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
        })
      );
      footer.appendChild(
        createFooterButton(
          meta.archived ? t("cardUnarchiveBtn") : t("cardArchiveBtn"),
          "btn-ghost",
          async () => {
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
        )
      );
      footer.appendChild(
        createFooterButton(t("cardDeleteBtn"), "btn-danger-ghost", () => {
          openConfirmModal({
            title: t("deleteMechanicTitle"),
            message: t("deleteMechanicMessage", {
              title: meta.title,
              id: meta.id,
            }),
            confirmLabel: t("deleteBtn"),
            danger: true,
            onConfirm: async () => {
              await deleteMechanic(meta.id);
              showToast(t("deletedMechanicToast", { title: meta.title }), "info");
            },
          });
        })
      );
    }

    card.appendChild(footer);
  }

  return card;
}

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

  const filterPills = document.createElement("div");
  filterPills.id = "home-filter-pills";
  filterPills.className = "filter-pills";

  const filterControls = document.createElement("div");
  filterControls.className = "filter-controls";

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

  const archivedToggleWrap = document.createElement("div");
  archivedToggleWrap.id = "home-archived-toggle-wrap";

  filterControls.append(searchInput, archivedToggleWrap);
  filterBar.append(filterPills, filterControls);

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
  const archivedToggleWrap = shell.querySelector("#home-archived-toggle-wrap");
  const gridHost = shell.querySelector("#home-grid");

  // Keep search input value synced only when externally reset (never clobbering active typing)
  if (searchInput && searchInput.value !== state.searchQuery) {
    searchInput.value = state.searchQuery || "";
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
    a.localeCompare(b, undefined, { sensitivity: "base" })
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
  const filtered = visibilityFiltered.filter((item) => {
    if (effectiveTag !== "ALL") {
      const hasTag = item.meta.tags.some(
        (tag) => tag.toLowerCase() === effectiveTag.toLowerCase()
      );
      if (!hasTag) return false;
    }

    if (query) {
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

  const getGroupRank = (item) => {
    if (item.meta.archived) return 2;
    return item.isDraft ? 1 : 0;
  };
  filtered.sort((a, b) => {
    const rankDiff = getGroupRank(a) - getGroupRank(b);
    if (rankDiff !== 0) return rankDiff;
    return (b.meta.createdAt || 0) - (a.meta.createdAt || 0);
  });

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

    const hasActiveFilters =
      effectiveTag !== "ALL" ||
      query.length > 0 ||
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

  const grid = document.createElement("div");
  grid.className = "mechanic-grid";
  for (const item of filtered) {
    grid.appendChild(createMechanicCard(item));
  }
  gridHost.appendChild(grid);
}
