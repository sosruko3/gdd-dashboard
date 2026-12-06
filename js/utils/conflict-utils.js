/**
 * Pure conflict-detection and mechanic vote summary helpers.
 * Zero DOM dependencies — shared by Mechanic View and Home Dashboard.
 */

function getSelectedOptionIds(voteEntry) {
  if (!voteEntry || typeof voteEntry !== "object") {
    return [];
  }
  const opts = voteEntry.options;
  if (!opts || typeof opts !== "object") {
    return [];
  }
  return Object.entries(opts)
    .filter(([, selected]) => Boolean(selected))
    .map(([optId]) => optId);
}

/**
 * Evaluates a single question's Round 1 votes and optional finalized decision.
 *
 * Status model:
 * - "finalized": decisionObj exists
 * - "no-votes": 0 active voters
 * - "waiting": 1 active voter
 * - "aligned": 2+ voters, every voter picked strictly 1 identical option
 *   (and if that option has isCustom === true, every voter's trimmed customText
 *    is non-empty and case-insensitively identical)
 * - "conflict": 2+ voters in any other state
 */
export function getQuestionVoteSummary(
  question,
  questionVotesObj,
  decisionObj = null
) {
  const options = Array.isArray(question?.options) ? question.options : [];
  const customOptionIds = new Set(
    options.filter((opt) => opt?.isCustom === true).map((opt) => opt.id)
  );

  const votersByOption = {};
  for (const opt of options) {
    if (opt && opt.id) {
      votersByOption[opt.id] = [];
    }
  }

  const activeVoters = [];
  const customAnswers = [];

  const votesMap =
    questionVotesObj && typeof questionVotesObj === "object"
      ? questionVotesObj
      : {};

  for (const [roleKey, rawVote] of Object.entries(votesMap)) {
    const selectedIds = getSelectedOptionIds(rawVote);
    if (selectedIds.length === 0) {
      continue;
    }

    const role =
      typeof rawVote.role === "string" && rawVote.role.trim()
        ? rawVote.role.trim()
        : roleKey;
    const customText =
      typeof rawVote.customText === "string" ? rawVote.customText.trim() : "";
    const updatedAt = Number(rawVote.updatedAt) || 0;

    const voterInfo = {
      roleKey,
      role,
      selectedIds,
      customText,
      updatedAt,
    };
    activeVoters.push(voterInfo);

    let pickedCustom = false;
    for (const optId of selectedIds) {
      if (!votersByOption[optId]) {
        votersByOption[optId] = [];
      }
      votersByOption[optId].push({
        roleKey,
        role,
        customText,
        updatedAt,
      });
      if (customOptionIds.has(optId)) {
        pickedCustom = true;
      }
    }

    if (pickedCustom && customText.length > 0) {
      customAnswers.push({
        roleKey,
        role,
        text: customText,
        updatedAt,
      });
    }
  }

  for (const optId of Object.keys(votersByOption)) {
    votersByOption[optId].sort((a, b) =>
      a.role.localeCompare(b.role, undefined, { sensitivity: "base" })
    );
  }
  customAnswers.sort((a, b) => (a.updatedAt || 0) - (b.updatedAt || 0));

  let status = "no-votes";
  const hasDecision =
    decisionObj !== null &&
    decisionObj !== undefined &&
    typeof decisionObj === "object";

  if (hasDecision) {
    status = "finalized";
  } else if (activeVoters.length === 0) {
    status = "no-votes";
  } else if (activeVoters.length === 1) {
    status = "waiting";
  } else {
    const allSingle = activeVoters.every((v) => v.selectedIds.length === 1);
    if (!allSingle) {
      status = "conflict";
    } else {
      const firstOptId = activeVoters[0].selectedIds[0];
      const allSameOption = activeVoters.every(
        (v) => v.selectedIds[0] === firstOptId
      );

      if (!allSameOption) {
        status = "conflict";
      } else if (customOptionIds.has(firstOptId)) {
        const firstCustom = activeVoters[0].customText.toLowerCase();
        const allSameCustom =
          firstCustom.length > 0 &&
          activeVoters.every(
            (v) =>
              v.customText.length > 0 &&
              v.customText.toLowerCase() === firstCustom
          );
        status = allSameCustom ? "aligned" : "conflict";
      } else {
        status = "aligned";
      }
    }
  }

  return {
    status,
    voterCount: activeVoters.length,
    votersByOption,
    customAnswers,
  };
}

/**
 * Aggregates question statuses and conflicts for an entire mechanic record.
 */
export function getMechanicStats(mech) {
  const questions = Array.isArray(mech?.metadata?.questions)
    ? mech.metadata.questions
    : [];
  const votesByQ =
    mech?.votes && typeof mech.votes === "object" ? mech.votes : {};
  const decisionsByQ =
    mech?.decisions && typeof mech.decisions === "object" ? mech.decisions : {};

  let finalizedCount = 0;
  let alignedCount = 0;
  let conflictCount = 0;
  let votedCount = 0;
  const conflictedQuestions = [];

  questions.forEach((q, index) => {
    if (!q || !q.id) return;
    const summary = getQuestionVoteSummary(
      q,
      votesByQ[q.id],
      decisionsByQ[q.id] || null
    );

    if (summary.voterCount > 0) {
      votedCount += 1;
    }

    if (summary.status === "finalized") {
      finalizedCount += 1;
    } else if (summary.status === "aligned") {
      alignedCount += 1;
    } else if (summary.status === "conflict") {
      conflictCount += 1;
      conflictedQuestions.push({
        index,
        id: q.id,
        label: `Q${index + 1}`,
      });
    }
  });

  return {
    totalQuestions: questions.length,
    finalizedCount,
    alignedCount,
    conflictCount,
    votedCount,
    conflictedQuestions,
  };
}
