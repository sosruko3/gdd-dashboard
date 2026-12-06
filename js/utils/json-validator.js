const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

/**
 * Escapes HTML special characters for safe interpolation when needed.
 */
export function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const TURKISH_CHAR_MAP = {
  ç: "c",
  Ç: "c",
  ğ: "g",
  Ğ: "g",
  ı: "i",
  İ: "i",
  ö: "o",
  Ö: "o",
  ş: "s",
  Ş: "s",
  ü: "u",
  Ü: "u",
};

/**
 * Converts arbitrary text into a Firebase Realtime Database–safe key slug:
 * transliterates Turkish characters, lowercases, and keeps alphanumeric + hyphens only
 * (no . # $ [ ] /).
 */
export function slugifyId(text) {
  return String(text ?? "")
    .replace(/[çÇğĞıİöÖşŞüÜ]/g, (ch) => TURKISH_CHAR_MAP[ch] || ch)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Converts a display team role (e.g. "UI/UX Designer", "Producer / QA")
 * into a Firebase-safe key slug.
 */
export function roleToKey(role) {
  return slugifyId(role);
}

export const SAMPLE_MECHANIC_JSON = {
  id: "jump-mechanic",
  title: "Jump & Air Control",
  description: "Core vertical movement, coyote time, and air control parameters.",
  themeColor: "#3b82f6",
  icon: "🚀",
  tags: ["Movement", "Core"],
  minVoters: 2,
  questions: [
    {
      id: "q1",
      tag: "ARCHITECTURE",
      text: "How should variable jump height work?",
      description:
        "Controls how releasing the jump button early shortens the jump arc.",
      mediaUrl: "",
      options: [
        { id: "optA", text: "Fixed height" },
        { id: "optB", text: "Jump cut (instant upward velocity cut)" },
        { id: "optC", text: "Extra gravity while jump button is released" },
        { id: "optD", text: "Other (write custom):", isCustom: true },
      ],
    },
    {
      id: "q2",
      tag: "GAME FEEL",
      text: "How responsive should mid-air horizontal control feel?",
      description:
        "Determines how sharply the player can reverse direction after leaving the ground.",
      mediaUrl: "",
      options: [
        { id: "optA", text: "Full snappy control (100% ground acceleration)" },
        { id: "optB", text: "Balanced momentum (60% air acceleration)" },
        { id: "optC", text: "Committed arcs (low air steering)" },
        { id: "optD", text: "Other (write custom):", isCustom: true },
      ],
    },
  ],
};

function isPlainObject(val) {
  return val !== null && typeof val === "object" && !Array.isArray(val);
}

function normalizeTags(rawTags) {
  if (!Array.isArray(rawTags)) {
    return [];
  }
  const seen = new Set();
  const result = [];
  for (const tag of rawTags) {
    if (typeof tag !== "string") continue;
    const trimmed = tag.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(trimmed);
    }
  }
  return result;
}

function normalizeThemeColor(rawColor, fallback = "#3b82f6") {
  if (typeof rawColor === "string" && HEX_COLOR_REGEX.test(rawColor.trim())) {
    return rawColor.trim().toLowerCase();
  }
  if (typeof fallback === "string" && HEX_COLOR_REGEX.test(fallback.trim())) {
    return fallback.trim().toLowerCase();
  }
  return "#3b82f6";
}

function sanitizeOptionId(text) {
  return String(text ?? "")
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function defaultOptionId(index) {
  if (index < 26) {
    return `opt${String.fromCharCode(65 + index)}`;
  }
  return `opt${index + 1}`;
}

/**
 * Validates and normalizes an uploaded mechanic JSON object.
 * Returns { ok: true, metadata } or { ok: false, errors: string[] }.
 */
export function validateAndNormalizeMechanicJson(
  rawObj,
  existingDraftMeta = null
) {
  const errors = [];

  if (!isPlainObject(rawObj)) {
    return {
      ok: false,
      errors: ["JSON root must be a valid object ({ ... })."],
    };
  }

  let id = "";
  let title = "";
  let description = "";
  let themeColor = "#3b82f6";
  let icon = "🧩";
  let tags = [];
  let minVoters = 2;
  let archived = false;
  let createdAt = Date.now();

  if (existingDraftMeta) {
    id = existingDraftMeta.id;
    createdAt = Number(existingDraftMeta.createdAt) || Date.now();
    archived = Boolean(existingDraftMeta.archived);

    const rawTitle =
      typeof rawObj.title === "string" ? rawObj.title.trim() : "";
    title = rawTitle || String(existingDraftMeta.title || "").trim();
    if (!title) {
      errors.push("Mechanic must have a non-empty 'title'.");
    }

    description =
      typeof rawObj.description === "string"
        ? rawObj.description.trim()
        : String(existingDraftMeta.description || "").trim();

    themeColor =
      rawObj.themeColor !== undefined
        ? normalizeThemeColor(rawObj.themeColor, existingDraftMeta.themeColor)
        : normalizeThemeColor(existingDraftMeta.themeColor, "#3b82f6");

    const rawIcon = typeof rawObj.icon === "string" ? rawObj.icon.trim() : "";
    icon = rawIcon || String(existingDraftMeta.icon || "").trim() || "🧩";

    tags = Array.isArray(rawObj.tags)
      ? normalizeTags(rawObj.tags)
      : normalizeTags(existingDraftMeta.tags);

    if (
      rawObj.minVoters !== undefined &&
      rawObj.minVoters !== null &&
      rawObj.minVoters !== ""
    ) {
      const parsedMin = Number(rawObj.minVoters);
      if (!Number.isInteger(parsedMin) || parsedMin < 1) {
        errors.push("'minVoters' must be an integer greater than or equal to 1.");
      } else {
        minVoters = parsedMin;
      }
    } else {
      const existingMin = Number(existingDraftMeta.minVoters);
      minVoters = Number.isInteger(existingMin) && existingMin >= 1 ? existingMin : 2;
    }
  } else {
    if (typeof rawObj.title !== "string" || rawObj.title.trim() === "") {
      errors.push("Missing required non-empty string field 'title'.");
    } else {
      title = rawObj.title.trim();
    }

    id = slugifyId(
      typeof rawObj.id === "string" && rawObj.id.trim() ? rawObj.id : title
    );
    if (!id) {
      errors.push(
        "Could not derive a valid mechanic 'id'. Provide alphanumeric characters in 'id' or 'title'."
      );
    }

    description =
      typeof rawObj.description === "string" ? rawObj.description.trim() : "";
    themeColor = normalizeThemeColor(rawObj.themeColor, "#3b82f6");
    icon =
      typeof rawObj.icon === "string" && rawObj.icon.trim()
        ? rawObj.icon.trim()
        : "🧩";
    tags = normalizeTags(rawObj.tags);

    if (
      rawObj.minVoters !== undefined &&
      rawObj.minVoters !== null &&
      rawObj.minVoters !== ""
    ) {
      const parsedMin = Number(rawObj.minVoters);
      if (!Number.isInteger(parsedMin) || parsedMin < 1) {
        errors.push("'minVoters' must be an integer greater than or equal to 1.");
      } else {
        minVoters = parsedMin;
      }
    }
  }

  // Validate questions
  const normalizedQuestions = [];
  if (!Array.isArray(rawObj.questions) || rawObj.questions.length === 0) {
    errors.push("'questions' must be a non-empty array.");
  } else {
    const seenQuestionIds = new Set();

    rawObj.questions.forEach((rawQ, i) => {
      const qLabel = `Question #${i + 1}`;
      if (!isPlainObject(rawQ)) {
        errors.push(`${qLabel} must be an object.`);
        return;
      }

      const rawQId =
        typeof rawQ.id === "string" && rawQ.id.trim()
          ? rawQ.id
          : `q${i + 1}`;
      const qId = slugifyId(rawQId);
      if (!qId) {
        errors.push(`${qLabel} has an invalid 'id'.`);
      } else if (seenQuestionIds.has(qId)) {
        errors.push(`Duplicate question id '${qId}' at ${qLabel}.`);
      } else {
        seenQuestionIds.add(qId);
      }

      const qText = typeof rawQ.text === "string" ? rawQ.text.trim() : "";
      if (!qText) {
        errors.push(`${qLabel} is missing a non-empty 'text' field.`);
      }

      const qTag = typeof rawQ.tag === "string" ? rawQ.tag.trim() : "";
      const qDesc =
        typeof rawQ.description === "string" ? rawQ.description.trim() : "";
      const qMediaUrl =
        typeof rawQ.mediaUrl === "string" ? rawQ.mediaUrl.trim() : "";

      const normalizedOptions = [];
      if (!Array.isArray(rawQ.options) || rawQ.options.length < 2) {
        errors.push(`${qLabel} must include an 'options' array with at least 2 options.`);
      } else {
        const seenOptionIds = new Set();

        rawQ.options.forEach((rawOpt, j) => {
          const optLabel = `${qLabel}, Option #${j + 1}`;
          if (!isPlainObject(rawOpt)) {
            errors.push(`${optLabel} must be an object.`);
            return;
          }

          const rawOptId =
            typeof rawOpt.id === "string" && rawOpt.id.trim()
              ? rawOpt.id
              : defaultOptionId(j);
          const optId = sanitizeOptionId(rawOptId);
          if (!optId) {
            errors.push(`${optLabel} has an invalid 'id'.`);
          } else if (seenOptionIds.has(optId)) {
            errors.push(`Duplicate option id '${optId}' in ${qLabel}.`);
          } else {
            seenOptionIds.add(optId);
          }

          const optText =
            typeof rawOpt.text === "string" ? rawOpt.text.trim() : "";
          if (!optText) {
            errors.push(`${optLabel} is missing a non-empty 'text' field.`);
          }

          const optionObj = {
            id: optId,
            text: optText,
          };
          if (rawOpt.isCustom === true) {
            optionObj.isCustom = true;
          }
          normalizedOptions.push(optionObj);
        });
      }

      normalizedQuestions.push({
        id: qId,
        tag: qTag,
        text: qText,
        description: qDesc,
        mediaUrl: qMediaUrl,
        options: normalizedOptions,
      });
    });
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    metadata: {
      id,
      title,
      description,
      themeColor,
      icon,
      tags,
      minVoters,
      archived,
      createdAt,
      questions: normalizedQuestions,
    },
  };
}
