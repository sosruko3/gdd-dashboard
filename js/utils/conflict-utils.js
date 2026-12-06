/**
 * Pure conflict-detection, 3-stage lifecycle, and mechanic vote summary helpers.
 * Zero DOM dependencies — shared by Mechanic View and Home Dashboard.
 */

export function getOptionLetter(index) {
  if (index >= 0 && index < 26) {
    return String.fromCharCode(65 + index);
  }
  return String(index + 1);
}

function findOptionInfo(question, optionId) {
  const options = Array.isArray(question?.options) ? question.options : [];
  const index = options.findIndex((opt) => opt && opt.id === optionId);
  if (index === -1) {
    return {
      option: null,
      index: -1,
      letter: optionId || "",
      isCustom: false,
    };
  }
  const option = options[index];
  return {
    option,
    index,
    letter: getOptionLetter(index),
    isCustom: option?.isCustom === true,
  };
}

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

function collectRound1ActiveVoters(questionVotesObj) {
  const votesMap =
    questionVotesObj && typeof questionVotesObj === "object"
      ? questionVotesObj
      : {};
  const activeVoters = [];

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

    activeVoters.push({
      roleKey,
      role,
      selectedIds,
      customText,
      updatedAt,
    });
  }

  return activeVoters;
}

/**
 * Checks whether 1+ Round 1 active voters all selected strictly the exact same single option
 * (and if that option has isCustom === true, all provided identical non-empty trimmed custom text).
 */
export function getRound1Consensus(question, votesObj) {
  const activeVoters = collectRound1ActiveVoters(votesObj);
  const voterCount = activeVoters.length;

  if (voterCount === 0) {
    return {
      hasSingleConsensus: false,
      voterCount: 0,
      optionId: null,
      optionLabel: "",
      text: "",
    };
  }

  const allSingle = activeVoters.every((v) => v.selectedIds.length === 1);
  if (!allSingle) {
    return {
      hasSingleConsensus: false,
      voterCount,
      optionId: null,
      optionLabel: "",
      text: "",
    };
  }

  const firstOptId = activeVoters[0].selectedIds[0];
  const allSameOption = activeVoters.every(
    (v) => v.selectedIds[0] === firstOptId
  );
  if (!allSameOption) {
    return {
      hasSingleConsensus: false,
      voterCount,
      optionId: null,
      optionLabel: "",
      text: "",
    };
  }

  const optInfo = findOptionInfo(question, firstOptId);

  if (optInfo.isCustom) {
    const firstCustom = activeVoters[0].customText;
    const firstLower = firstCustom.toLowerCase();
    const allSameCustom =
      firstLower.length > 0 &&
      activeVoters.every(
        (v) =>
          v.customText.length > 0 && v.customText.toLowerCase() === firstLower
      );
    if (!allSameCustom) {
      return {
        hasSingleConsensus: false,
        voterCount,
        optionId: null,
        optionLabel: "",
        text: "",
      };
    }

    return {
      hasSingleConsensus: true,
      voterCount,
      optionId: firstOptId,
      optionLabel: "Custom",
      text: firstCustom,
    };
  }

  return {
    hasSingleConsensus: true,
    voterCount,
    optionId: firstOptId,
    optionLabel: optInfo.letter,
    text: optInfo.option?.text || firstOptId,
  };
}

/**
 * Evaluates a single question's Round 1 votes and optional finalized decision.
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

  const activeVoters = collectRound1ActiveVoters(questionVotesObj);
  const customAnswers = [];

  for (const voter of activeVoters) {
    let pickedCustom = false;
    for (const optId of voter.selectedIds) {
      if (!votersByOption[optId]) {
        votersByOption[optId] = [];
      }
      votersByOption[optId].push({
        roleKey: voter.roleKey,
        role: voter.role,
        customText: voter.customText,
        updatedAt: voter.updatedAt,
      });
      if (customOptionIds.has(optId)) {
        pickedCustom = true;
      }
    }

    if (pickedCustom && voter.customText.length > 0) {
      customAnswers.push({
        roleKey: voter.roleKey,
        role: voter.role,
        text: voter.customText,
        updatedAt: voter.updatedAt,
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
    const consensus = getRound1Consensus(question, questionVotesObj);
    status = consensus.hasSingleConsensus ? "aligned" : "conflict";
  }

  return {
    status,
    voterCount: activeVoters.length,
    votersByOption,
    customAnswers,
  };
}

/**
 * Evaluates a single question's strictly single-choice Round 2 finalVotes.
 */
export function getQuestionRound2Summary(question, finalVotesObj) {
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

  const votesMap =
    finalVotesObj && typeof finalVotesObj === "object" ? finalVotesObj : {};
  const activeVoters = [];
  const customAnswers = [];

  for (const [roleKey, rawVote] of Object.entries(votesMap)) {
    if (!rawVote || typeof rawVote !== "object") continue;
    const optionId =
      typeof rawVote.optionId === "string" ? rawVote.optionId.trim() : "";
    if (!optionId) continue;

    const role =
      typeof rawVote.role === "string" && rawVote.role.trim()
        ? rawVote.role.trim()
        : roleKey;
    const customText =
      typeof rawVote.customText === "string" ? rawVote.customText.trim() : "";
    const updatedAt = Number(rawVote.updatedAt) || 0;

    activeVoters.push({
      roleKey,
      role,
      optionId,
      customText,
      updatedAt,
    });

    if (!votersByOption[optionId]) {
      votersByOption[optionId] = [];
    }
    votersByOption[optionId].push({
      roleKey,
      role,
      customText,
      updatedAt,
    });

    if (customOptionIds.has(optionId) && customText.length > 0) {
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

  const voterCount = activeVoters.length;
  let hasSingleConsensus = false;
  let agreedOptionId = null;
  let agreedOptionLabel = "";
  let agreedText = "";

  if (voterCount > 0) {
    const firstOptId = activeVoters[0].optionId;
    const allSameOption = activeVoters.every((v) => v.optionId === firstOptId);

    if (allSameOption) {
      const optInfo = findOptionInfo(question, firstOptId);
      if (optInfo.isCustom) {
        const firstCustom = activeVoters[0].customText;
        const firstLower = firstCustom.toLowerCase();
        const allSameCustom =
          firstLower.length > 0 &&
          activeVoters.every(
            (v) =>
              v.customText.length > 0 &&
              v.customText.toLowerCase() === firstLower
          );
        if (allSameCustom) {
          hasSingleConsensus = true;
          agreedOptionId = firstOptId;
          agreedOptionLabel = "Custom";
          agreedText = firstCustom;
        }
      } else {
        hasSingleConsensus = true;
        agreedOptionId = firstOptId;
        agreedOptionLabel = optInfo.letter;
        agreedText = optInfo.option?.text || firstOptId;
      }
    }
  }

  let status = "no-votes";
  if (voterCount === 0) {
    status = "no-votes";
  } else if (voterCount === 1) {
    status = "waiting";
  } else {
    status = hasSingleConsensus ? "aligned" : "conflict";
  }

  return {
    status,
    voterCount,
    votersByOption,
    customAnswers,
    hasSingleConsensus,
    agreedOptionId,
    agreedOptionLabel,
    agreedText,
  };
}

/**
 * Resolves the full 3-stage lifecycle state for a single question.
 */
export function getQuestionPhaseState(question, mech) {
  const qId = question?.id || "";
  const rawDecision = mech?.decisions?.[qId];
  const decision =
    rawDecision && typeof rawDecision === "object" ? rawDecision : null;
  const roundFlag = mech?.roundState?.[qId] || null;

  let stage = "round1";
  if (decision) {
    stage = "finalized";
  } else if (roundFlag === "round2") {
    stage = "round2";
  }

  const round1 = getQuestionVoteSummary(
    question,
    mech?.votes?.[qId],
    decision
  );
  const round2 = getQuestionRound2Summary(question, mech?.finalVotes?.[qId]);

  return {
    stage,
    round1,
    round2,
    decision,
  };
}

/**
 * Aggregates question lifecycle stages, conflicts, and voting stats for a mechanic.
 */
export function getMechanicStats(mech) {
  const questions = Array.isArray(mech?.metadata?.questions)
    ? mech.metadata.questions
    : [];

  let finalizedCount = 0;
  let round2Count = 0;
  let round1Count = 0;
  let alignedCount = 0;
  let conflictCount = 0;
  let votedCount = 0;
  const conflictedQuestions = [];
  const round2Questions = [];

  questions.forEach((q, index) => {
    if (!q || !q.id) return;
    const phase = getQuestionPhaseState(q, mech);

    if (
      phase.stage === "finalized" ||
      phase.round1.voterCount > 0 ||
      phase.round2.voterCount > 0
    ) {
      votedCount += 1;
    }

    if (phase.stage === "finalized") {
      finalizedCount += 1;
      return;
    }

    if (phase.stage === "round2") {
      round2Count += 1;
      round2Questions.push({ index, id: q.id, label: `Q${index + 1}` });
      if (phase.round2.status === "aligned") {
        alignedCount += 1;
      } else if (phase.round2.status === "conflict") {
        conflictCount += 1;
        conflictedQuestions.push({
          index,
          id: q.id,
          label: `Q${index + 1}`,
          stage: "round2",
        });
      }
      return;
    }

    // Round 1
    round1Count += 1;
    if (phase.round1.status === "aligned") {
      alignedCount += 1;
    } else if (phase.round1.status === "conflict") {
      conflictCount += 1;
      conflictedQuestions.push({
        index,
        id: q.id,
        label: `Q${index + 1}`,
        stage: "round1",
      });
    }
  });

  return {
    totalQuestions: questions.length,
    finalizedCount,
    round2Count,
    round1Count,
    alignedCount,
    conflictCount,
    votedCount,
    conflictedQuestions,
    round2Questions,
  };
}

/**
 * Scans all mechanics' votes, finalVotes, and comments and returns a Set
 * of roleKey strings that have already participated in at least 1 vote or comment.
 */
export function getRolesUsedInMechanics(mechanicsObj) {
  const usedKeys = new Set();
  if (!mechanicsObj || typeof mechanicsObj !== "object") {
    return usedKeys;
  }

  for (const mech of Object.values(mechanicsObj)) {
    if (!mech || typeof mech !== "object") continue;

    // Round 1 votes
    if (mech.votes && typeof mech.votes === "object") {
      for (const qVotes of Object.values(mech.votes)) {
        if (!qVotes || typeof qVotes !== "object") continue;
        for (const [roleKey, entry] of Object.entries(qVotes)) {
          if (getSelectedOptionIds(entry).length > 0) {
            usedKeys.add(roleKey);
          }
        }
      }
    }

    // Round 2 finalVotes
    if (mech.finalVotes && typeof mech.finalVotes === "object") {
      for (const qFinalVotes of Object.values(mech.finalVotes)) {
        if (!qFinalVotes || typeof qFinalVotes !== "object") continue;
        for (const [roleKey, entry] of Object.entries(qFinalVotes)) {
          if (entry && typeof entry.optionId === "string" && entry.optionId.trim()) {
            usedKeys.add(roleKey);
          }
        }
      }
    }

    // Comments
    if (mech.comments && typeof mech.comments === "object") {
      for (const qComments of Object.values(mech.comments)) {
        if (!qComments || typeof qComments !== "object") continue;
        for (const comment of Object.values(qComments)) {
          if (comment && typeof comment.roleKey === "string" && comment.roleKey.trim()) {
            usedKeys.add(comment.roleKey.trim());
          }
        }
      }
    }
  }

  return usedKeys;
}

/**
 * Returns true if the given roleKey has already voted on `question` in its active stage,
 * or if the question is already finalized (nothing left to vote on).
 */
export function hasRoleVotedOnQuestion(question, mech, roleKey) {
  if (!roleKey || !question?.id) {
    return false;
  }
  const phase = getQuestionPhaseState(question, mech);
  if (phase.stage === "finalized") {
    return true;
  }
  if (phase.stage === "round2") {
    const entry = mech?.finalVotes?.[question.id]?.[roleKey];
    return Boolean(entry && typeof entry.optionId === "string" && entry.optionId.trim());
  }
  const r1Entry = mech?.votes?.[question.id]?.[roleKey];
  return getSelectedOptionIds(r1Entry).length > 0;
}

/**
 * Counts active (non-finalized) questions in a mechanic that `roleKey` has not voted on yet.
 */
export function getUnvotedCountForRole(mech, roleKey) {
  if (!roleKey) {
    return 0;
  }
  const questions = Array.isArray(mech?.metadata?.questions)
    ? mech.metadata.questions
    : [];
  let unvoted = 0;
  for (const q of questions) {
    if (!q || !q.id) continue;
    if (!hasRoleVotedOnQuestion(q, mech, roleKey)) {
      unvoted += 1;
    }
  }
  return unvoted;
}

/**
 * Derives the most recent activity timestamp (ms) for a mechanic from existing
 * metadata, votes, finalVotes, decisions, and comments (zero extra Firebase writes).
 */
export function getMechanicLastActivity(mech) {
  if (!mech || typeof mech !== "object") {
    return 0;
  }

  let latest = 0;
  const consider = (ts) => {
    const n = Number(ts);
    if (Number.isFinite(n) && n > latest) {
      latest = n;
    }
  };

  consider(mech.metadata?.createdAt);
  consider(mech.metadata?.questionsUpdatedAt);

  if (mech.votes && typeof mech.votes === "object") {
    for (const qVotes of Object.values(mech.votes)) {
      if (!qVotes || typeof qVotes !== "object") continue;
      for (const vote of Object.values(qVotes)) {
        consider(vote?.updatedAt);
      }
    }
  }

  if (mech.finalVotes && typeof mech.finalVotes === "object") {
    for (const qFinalVotes of Object.values(mech.finalVotes)) {
      if (!qFinalVotes || typeof qFinalVotes !== "object") continue;
      for (const vote of Object.values(qFinalVotes)) {
        consider(vote?.updatedAt);
      }
    }
  }

  if (mech.decisions && typeof mech.decisions === "object") {
    for (const decision of Object.values(mech.decisions)) {
      consider(decision?.lockedAt);
    }
  }

  if (mech.comments && typeof mech.comments === "object") {
    for (const qComments of Object.values(mech.comments)) {
      if (!qComments || typeof qComments !== "object") continue;
      for (const comment of Object.values(qComments)) {
        consider(comment?.createdAt);
      }
    }
  }

  return latest;
}

/**
 * Returns true if a mechanic is 100% finalized (with at least 1 question)
 * AND has had no activity for at least `days` days (default 7).
 */
export function isMechanicSettled(mech, days = 7) {
  if (!mech || typeof mech !== "object") {
    return false;
  }
  const stats = getMechanicStats(mech);
  if (stats.totalQuestions <= 0 || stats.finalizedCount !== stats.totalQuestions) {
    return false;
  }
  const lastAct = getMechanicLastActivity(mech);
  const thresholdMs = days * 24 * 60 * 60 * 1000;
  return lastAct > 0 && Date.now() - lastAct >= thresholdMs;
}
