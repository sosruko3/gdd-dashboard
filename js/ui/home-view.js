import { state, setState } from "../state.js";
import { navigate } from "../router.js";
import {
  updateMechanicInfo,
  clearMechanicQuestions,
  resetMechanicVotes,
  deleteMechanic,
} from "../firebase-service.js";
import { SAMPLE_MECHANIC_JSON } from "../utils/json-validator.js";
import { getMechanicStats } from "../utils/conflict-utils.js";
import { showToast } from "./toast.js";
import {
  openConfirmModal,
  openMechanicFormModal,
  openUploadJsonModal,
  openManageRolesModal,
} from "./admin-modals.js";

function getMechanicList() {
  const map = state.mechanics && typeof state.mechanics === "object" ? state.mechanics : {};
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
      questions,
    };

    const stats = getMechanicStats({ ...record, metadata: meta });

    return {
      meta,
      record,
      stats,
      isDraft: questions.length === 0,
      totalQuestions: stats.totalQuestions,
      lockedCount: stats.finalizedCount,
    };
  });
}

async function copySampleJson() {
  const payload = JSON.stringify(SAMPLE_MECHANIC_JSON, null, 2);
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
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
    showToast("Sample mechanic JSON copied to clipboard!", "success");
  } catch {
    showToast("Could not copy to clipboard.", "error");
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
    title.textContent = "Firebase configuration required";
    body.textContent =
      state.firebaseError ||
      "Update js/firebase-config.js with your Firebase project credentials to load mechanics.";
  } else {
    title.textContent = "Connecting to Firebase Realtime Database...";
    body.textContent =
      "Live data will appear automatically as soon as the connection is established.";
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
  label.textContent = "Admin Tools";

  const actions = document.createElement("div");
  actions.className = "admin-toolbar-actions";

  const createBtn = document.createElement("button");
  createBtn.type = "button";
  createBtn.className = "btn btn-primary";
  createBtn.textContent = "+ Create Draft";
  createBtn.addEventListener("click", () => openMechanicFormModal(null));

  const uploadBtn = document.createElement("button");
  uploadBtn.type = "button";
  uploadBtn.className = "btn btn-ghost";
  uploadBtn.textContent = "⬆ Upload JSON";
  uploadBtn.addEventListener("click", () => openUploadJsonModal(null));

  const rolesBtn = document.createElement("button");
  rolesBtn.type = "button";
  rolesBtn.className = "btn btn-ghost";
  rolesBtn.textContent = "⚙ Manage Roles";
  rolesBtn.addEventListener("click", () => openManageRolesModal());

  const copyBtn = document.createElement("button");
  copyBtn.type = "button";
  copyBtn.className = "btn btn-ghost";
  copyBtn.textContent = "📋 Copy Sample JSON";
  copyBtn.addEventListener("click", () => {
    copySampleJson();
  });

  actions.append(createBtn, uploadBtn, rolesBtn, copyBtn);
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
  const { meta, stats, isDraft, totalQuestions, lockedCount } = item;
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
    isDraft ? `${meta.title} (Draft)` : `Open ${meta.title}`
  );

  const activateCard = () => {
    if (isDraft) {
      if (isAdmin) {
        openUploadJsonModal(meta);
      } else {
        showToast(
          "This mechanic is still a Draft (awaiting questions).",
          "info"
        );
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
    meta.description ||
    (isDraft
      ? "No description yet. Upload a questions JSON file to activate."
      : "No description provided.");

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
    statusBadge.textContent = "Draft — Awaiting Questions";
    metaRow.appendChild(statusBadge);
  } else if (totalQuestions > 0 && stats.finalizedCount === totalQuestions) {
    const allFinalizedBadge = document.createElement("span");
    allFinalizedBadge.className = "badge badge-success";
    allFinalizedBadge.textContent = `✅ All Finalized (${totalQuestions}/${totalQuestions})`;
    metaRow.appendChild(allFinalizedBadge);
  } else {
    const finalizedBadge = document.createElement("span");
    finalizedBadge.className = "badge badge-neutral";
    finalizedBadge.textContent = `${stats.finalizedCount}/${totalQuestions} Finalized`;
    metaRow.appendChild(finalizedBadge);

    if (stats.round2Count > 0) {
      const round2Badge = document.createElement("span");
      round2Badge.className = "badge badge-round2";
      round2Badge.textContent = `⚡ ${stats.round2Count} Round 2`;
      metaRow.appendChild(round2Badge);
    }

    if (stats.conflictCount > 0) {
      const conflictBadge = document.createElement("span");
      conflictBadge.className = "badge badge-danger";
      conflictBadge.textContent = `⚠ ${stats.conflictCount} Conflict${
        stats.conflictCount > 1 ? "s" : ""
      }`;
      metaRow.appendChild(conflictBadge);
    }
  }

  if (meta.archived) {
    const archivedBadge = document.createElement("span");
    archivedBadge.className = "badge badge-neutral";
    archivedBadge.textContent = "Archived";
    metaRow.appendChild(archivedBadge);
  }

  body.appendChild(metaRow);
  card.append(accent, body);

  // Admin Footer (only when logged in as Admin)
  if (isAdmin) {
    const footer = document.createElement("div");
    footer.className = "mechanic-card-footer";

    if (isDraft) {
      footer.appendChild(
        createFooterButton("Upload JSON", "btn-primary", () => {
          openUploadJsonModal(meta);
        })
      );
      footer.appendChild(
        createFooterButton("Edit", "btn-ghost", () => {
          openMechanicFormModal(meta);
        })
      );
      footer.appendChild(
        createFooterButton("Delete", "btn-danger-ghost", () => {
          openConfirmModal({
            title: "Delete Draft Mechanic",
            message: `Permanently delete "${meta.title}" (${meta.id})? This action cannot be undone.`,
            confirmLabel: "Delete",
            danger: true,
            onConfirm: async () => {
              await deleteMechanic(meta.id);
              showToast(`Deleted "${meta.title}"`, "info");
            },
          });
        })
      );
    } else {
      footer.appendChild(
        createFooterButton("Edit", "btn-ghost", () => {
          openMechanicFormModal(meta);
        })
      );
      footer.appendChild(
        createFooterButton("Reset Votes", "btn-ghost", () => {
          openConfirmModal({
            title: "Reset All Votes & Decisions",
            message: `Clear all votes, comments, and finalized decisions for "${meta.title}"? The ${totalQuestions} question(s) will be kept intact.`,
            confirmLabel: "Reset Votes",
            danger: true,
            onConfirm: async () => {
              await resetMechanicVotes(meta.id);
              showToast(`Reset votes for "${meta.title}"`, "success");
            },
          });
        })
      );
      footer.appendChild(
        createFooterButton("Clear Qs", "btn-ghost", () => {
          openConfirmModal({
            title: "Clear Questions & Return to Draft",
            message: `Remove all questions, votes, comments, and decisions from "${meta.title}" and return it to Draft state?`,
            confirmLabel: "Clear Questions",
            danger: true,
            onConfirm: async () => {
              await clearMechanicQuestions(meta.id);
              showToast(`"${meta.title}" returned to Draft`, "info");
            },
          });
        })
      );
      footer.appendChild(
        createFooterButton(
          meta.archived ? "Unarchive" : "Archive",
          "btn-ghost",
          async () => {
            const nextArchived = !meta.archived;
            try {
              await updateMechanicInfo(meta.id, { archived: nextArchived });
              showToast(
                nextArchived
                  ? `Archived "${meta.title}"`
                  : `Restored "${meta.title}"`,
                "info"
              );
            } catch (error) {
              showToast(
                error?.message || "Could not update archive status.",
                "error"
              );
            }
          }
        )
      );
      footer.appendChild(
        createFooterButton("Delete", "btn-danger-ghost", () => {
          openConfirmModal({
            title: "Delete Mechanic",
            message: `Permanently delete "${meta.title}" (${meta.id}) along with all its questions, votes, and decisions? This cannot be undone.`,
            confirmLabel: "Delete",
            danger: true,
            onConfirm: async () => {
              await deleteMechanic(meta.id);
              showToast(`Deleted "${meta.title}"`, "info");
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
  searchInput.placeholder = "Search mechanics...";
  searchInput.setAttribute("aria-label", "Search mechanics");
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
 * Preserves #home-search-input DOM node and focus across live updates.
 */
export function renderHomeView(container) {
  let shell = container.querySelector('[data-home-shell="true"]');
  if (!shell) {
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

  // Mechanics visible under current archive toggle (used for tags & grid)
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

  // Fallback to "ALL" if activeTag no longer exists
  const activeTagValid =
    state.activeTag === "ALL" ||
    sortedTags.some((t) => t.toLowerCase() === state.activeTag.toLowerCase());
  const effectiveTag = activeTagValid ? state.activeTag : "ALL";
  if (!activeTagValid && state.activeTag !== "ALL") {
    state.activeTag = "ALL";
  }

  // Render Tag Pills
  filterPillsHost.replaceChildren();
  const allPill = document.createElement("button");
  allPill.type = "button";
  allPill.className =
    effectiveTag === "ALL" ? "pill pill-active" : "pill";
  allPill.textContent = "All";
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

  // Render Show Archived toggle if archivedCount > 0
  archivedToggleWrap.replaceChildren();
  if (archivedCount > 0) {
    const archiveToggleBtn = document.createElement("button");
    archiveToggleBtn.type = "button";
    archiveToggleBtn.className = state.showArchived
      ? "pill pill-active"
      : "pill";
    archiveToggleBtn.textContent = `Show Archived (${archivedCount})`;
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
    title.textContent = "Loading mechanics...";
    const desc = document.createElement("p");
    desc.className = "empty-state-desc";
    desc.textContent = "Syncing dashboard data from Firebase Realtime Database.";
    loadingCard.append(title, desc);
    gridHost.appendChild(loadingCard);
    return;
  }

  const query = (state.searchQuery || "").trim().toLowerCase();
  const filtered = visibilityFiltered.filter((item) => {
    if (effectiveTag !== "ALL") {
      const hasTag = item.meta.tags.some(
        (t) => t.toLowerCase() === effectiveTag.toLowerCase()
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

  // Sort: Active (non-archived) -> Drafts (non-archived) -> Archived; within each by createdAt desc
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
      (!state.showArchived && archivedCount > 0 && allItems.length === archivedCount);

    if (allItems.length === 0) {
      title.textContent = "No mechanics yet";
      desc.textContent = state.adminUser
        ? "Create a Draft mechanic or upload a questions JSON file using the Admin toolbar above."
        : "Sign in as Admin to create drafts or upload mechanic question sets.";
    } else {
      title.textContent = "No matching mechanics";
      desc.textContent =
        "Try adjusting your search query, tag filter, or archived visibility.";
    }

    empty.append(icon, title, desc);

    if (hasActiveFilters) {
      const clearBtn = document.createElement("button");
      clearBtn.type = "button";
      clearBtn.className = "btn btn-ghost";
      clearBtn.textContent = "Clear Filters";
      clearBtn.addEventListener("click", () => {
        setState({
          activeTag: "ALL",
          searchQuery: "",
          showArchived:
            !state.showArchived && archivedCount > 0 && allItems.length === archivedCount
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
