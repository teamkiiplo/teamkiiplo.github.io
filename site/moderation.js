"use strict";
/**
 * ============================================================================
 * PROGRAM / FILE: src/moderation.ts
 * PROGRAMMER:     Team Kiiplo Moderation & Community Wall Engineer (TWU LLC)
 * LAST MODIFIED:  2026-12-08
 * PURPOSE:        Conservative 27-language text moderation engine for Team
 *                 Kiiplo Community Uses submissions. Loads the external
 *                 lexicon from ./data/moderation_lexicon.json with a built-in
 *                 offline fallback, normalizes diacritics, leetspeak, and
 *                 repeated characters, blocks spam URLs/emails/phones, and
 *                 returns the exact matched word and language when blocked.
 *
 * ENGINEERING INVARIANTS:
 *   - Strict TypeScript with zero suppression directives and zero innerHTML.
 *   - Classic ambient script pattern (matches src/security.ts) so the
 *     compiled site/moderation.js runs cleanly with defer and zero bundler.
 *   - Unicode-aware word boundaries protect innocent words such as "classic",
 *     "pass", and "grass" from substring false positives.
 *   - Purely numeric tokens (e.g., "455", "500") are skipped during leetspeak
 *     folding so normal counts never trigger false positives.
 *   - Anti-spam and anti-doxxing checks execute on raw text before folding.
 * ============================================================================
 */
/// <reference path="./types.ts" />
// ----------------------------------------------------------------------------
// 1. Offline Conservative Fallback Lexicon & Language Display Labels
//    Guarantees baseline community safety even offline or over file://.
// ----------------------------------------------------------------------------
/**
 * Relative path to the 27-language conservative moderation lexicon JSON file.
 */
const MODERATION_LEXICON_PATH = "./data/moderation_lexicon.json";
/**
 * Friendly display names for ISO 639-1 language codes if the lexicon uses
 * two-letter keys instead of full English language labels.
 */
const LANGUAGE_DISPLAY_NAMES = {
    en: "English",
    es: "Spanish",
    fr: "French",
    de: "German",
    it: "Italian",
    pt: "Portuguese",
    nl: "Dutch",
    pl: "Polish",
    ru: "Russian",
    uk: "Ukrainian",
    tr: "Turkish",
    sv: "Swedish",
    no: "Norwegian",
    da: "Danish",
    fi: "Finnish",
    cs: "Czech",
    ro: "Romanian",
    hu: "Hungarian",
    el: "Greek",
    id: "Indonesian",
    vi: "Vietnamese",
    zh: "Chinese",
    ja: "Japanese",
    ko: "Korean",
    ar: "Arabic",
    hi: "Hindi",
    th: "Thai",
};
/**
 * Compact built-in conservative fallback lexicon used until the full
 * 27-language JSON loads, or if the network/file fetch is unavailable.
 */
const FALLBACK_MODERATION_LEXICON = {
    meta: {
        version: "fallback-1.0",
        language_count: 10,
        description: "Built-in offline conservative safety fallback lexicon.",
    },
    word_boundary_languages: {
        English: [
            "fuck",
            "fucking",
            "fucker",
            "shit",
            "shitty",
            "bitch",
            "asshole",
            "bastard",
            "dick",
            "cock",
            "pussy",
            "cunt",
            "whore",
            "slut",
            "porn",
            "nigger",
            "faggot",
            "retard",
            "crap",
            "damn",
        ],
        Spanish: ["puta", "mierda", "cabron", "pendejo", "joder", "coño", "verga"],
        French: ["merde", "putain", "salope", "connard", "encule", "bordel"],
        German: ["scheisse", "arschloch", "hurensohn", "fotze", "wichser"],
        Italian: ["cazzo", "merda", "stronzo", "puttana", "vaffanculo"],
        Portuguese: ["porra", "caralho", "puta", "merda", "buceta", "filho da puta"],
        Russian: ["блядь", "сука", "хуй", "пизда", "ебать"],
    },
    substring_languages: {
        Chinese: ["操你妈", "傻逼", "他妈的", "色情"],
        Japanese: ["くそ", "ばかやろう", "ちんこ", "まんこ"],
        Korean: ["씨발", "개새끼", "병신", "존나"],
        Arabic: ["كس امك", "شرموطة", "قحبة"],
        Hindi: ["मादरचोद", "बहनचोद", "चूतिया"],
        Thai: ["ควย", "เย็ด", "เหี้ย"],
    },
    conservative_safety: [
        "kill yourself",
        "kys",
        "go die",
        "buy followers",
        "free crypto",
        "crypto giveaway",
        "send nudes",
        "onlyfans",
        "child porn",
        "hate crime",
        "white power",
        "nazi",
    ],
};
/**
 * Active moderation lexicon held in volatile RAM. Replaced once the full
 * 27-language JSON file finishes loading cleanly from ./data/.
 */
let activeModerationLexicon = FALLBACK_MODERATION_LEXICON;
/**
 * Cached flag indicating whether the external lexicon JSON has loaded.
 */
let lexiconLoadedFromRemote = false;
// ----------------------------------------------------------------------------
// 2. Text Normalization & Evasion-Resistance Helpers
//    Defeats diacritic tricks, leetspeak swaps, and elongated repeat letters.
// ----------------------------------------------------------------------------
/**
 * Escape all RegExp metacharacters in a literal lexicon term so dynamic
 * boundary expressions never throw syntax errors or cause ReDoS.
 *
 * @param literal Raw normalized term from the lexicon.
 * @returns Escaped string safe for inclusion inside new RegExp().
 */
function escapeModerationRegExp(literal) {
    return literal.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
/**
 * Resolve a lexicon language key into a clean human-readable display label.
 *
 * @param rawKey Language key from word_boundary_languages or substring_languages.
 * @returns Friendly capitalized language label (e.g., "English", "Arabic").
 */
function formatLanguageLabel(rawKey) {
    const trimmed = rawKey.trim();
    const mapped = LANGUAGE_DISPLAY_NAMES[trimmed.toLowerCase()];
    if (mapped) {
        return mapped;
    }
    return trimmed.length > 0 ? trimmed : "General";
}
/**
 * Normalize Unicode text using NFKD decomposition, strip combining diacritic
 * marks (U+0300 through U+036F), and fold to lowercase for uniform comparison.
 *
 * @param input Raw user or lexicon string.
 * @returns Lowercased, diacritic-stripped text.
 */
function normalizeModerationBase(input) {
    return input
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();
}
/**
 * Fold common leetspeak character substitutions inside word-like tokens while
 * leaving purely numeric tokens (such as "455" or "500") untouched to prevent
 * false positives on ordinary numbers.
 *
 * Mappings: 0->o, 1->i, 3->e, 4->a, 5->s, 7->t, @->a, $->s.
 *
 * @param text Diacritic-stripped lowercase string.
 * @returns Leetspeak-folded text ready for boundary matching.
 */
function foldLeetspeakSafe(text) {
    // Split into alphanumeric/@/$ runs vs. separators so pure numbers stay intact.
    return text.replace(/[\p{L}\p{N}@$]+/gu, (token) => {
        // Skip purely numeric sequences (e.g., "500", "2026", "455") completely.
        if (/^\d+$/.test(token)) {
            return token;
        }
        return token
            .replace(/0/g, "o")
            .replace(/1/g, "i")
            .replace(/3/g, "e")
            .replace(/4/g, "a")
            .replace(/5/g, "s")
            .replace(/7/g, "t")
            .replace(/@/g, "a")
            .replace(/\$/g, "s");
    });
}
/**
 * Collapse runs of three or more identical consecutive characters down to one
 * character (e.g., "fuuuuck" -> "fuck", "biiitch" -> "bitch").
 *
 * @param text Normalized text variant.
 * @returns Single-collapsed repeat string.
 */
function collapseRepeatsSingle(text) {
    return text.replace(/(.)\1{2,}/gu, "$1");
}
/**
 * Collapse runs of three or more identical consecutive characters down to two
 * characters (e.g., "assss" -> "ass", "pisseddd" -> "pissedd").
 *
 * @param text Normalized text variant.
 * @returns Double-collapsed repeat string.
 */
function collapseRepeatsDouble(text) {
    return text.replace(/(.)\1{2,}/gu, "$1$1");
}
/**
 * Determine whether a lexicon term uses Latin/alphanumeric word characters
 * suitable for Unicode word-boundary enforcement.
 *
 * @param term Normalized lexicon term.
 * @returns True when the term starts and ends with a letter or digit.
 */
function supportsWordBoundary(term) {
    return /^[\p{L}\p{N}]/u.test(term) && /[\p{L}\p{N}]$/u.test(term);
}
/**
 * Match a normalized term using strict Unicode-aware word boundaries so
 * innocent words like "classic" or "pass" never match shorter banned tokens.
 *
 * @param candidateText Normalized text variant to scan.
 * @param normTerm Normalized lexicon term to search for.
 * @returns The exact matched slice if found, or null when clean.
 */
function matchWithWordBoundary(candidateText, normTerm) {
    if (!normTerm) {
        return null;
    }
    const escaped = escapeModerationRegExp(normTerm);
    const pattern = supportsWordBoundary(normTerm)
        ? new RegExp(`(?<![\\p{L}\\p{N}_])${escaped}(?![\\p{L}\\p{N}_])`, "iu")
        : new RegExp(escaped, "iu");
    const match = pattern.exec(candidateText);
    return match ? match[0] : null;
}
// ----------------------------------------------------------------------------
// 3. Anti-Spam & Anti-Doxxing Detectors (URLs, Emails, Phone Numbers)
//    Runs on raw text BEFORE leetspeak folding so @ and digits stay accurate.
// ----------------------------------------------------------------------------
/**
 * Scan raw submission text for disallowed URLs, email addresses, or phone
 * numbers to prevent spam links and accidental personal data doxxing.
 *
 * @param rawText Combined raw text across title, body, and author.
 * @returns A blocking ModerationResult if spam/PII is detected, or null.
 */
function detectSpamOrContactPii(rawText) {
    // Block raw URLs (http://, https://, www.) to keep the wall spam-free.
    const urlMatch = /(?:https?:\/\/|www\.)[^\s<>"']+/iu.exec(rawText);
    if (urlMatch) {
        return {
            allowed: false,
            matchedWord: urlMatch[0],
            language: "Anti-Spam (URL)",
            reason: "Links and URLs are not allowed on the Community Uses wall. Please remove the web address.",
        };
    }
    // Block email addresses to prevent accidental doxxing on a public wall.
    const emailMatch = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/iu.exec(rawText);
    if (emailMatch) {
        return {
            allowed: false,
            matchedWord: emailMatch[0],
            language: "Anti-Doxxing (Email)",
            reason: "Email addresses are blocked on the public wall to protect privacy. Use the Join tab for volunteer contact.",
        };
    }
    // Block formatted or 10+ digit phone numbers while allowing short counts like "500".
    const phonePattern = /(?<!\d)(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{3}\)|\d{3})[\s.-]\d{3}[\s.-]\d{4}(?!\d)|(?<!\d)\+\d{1,3}[\s.-]?\d{2,4}[\s.-]?\d{3,4}[\s.-]?\d{3,4}(?!\d)|(?<!\d)\d{10,12}(?!\d)/u;
    const phoneMatch = phonePattern.exec(rawText);
    if (phoneMatch) {
        return {
            allowed: false,
            matchedWord: phoneMatch[0],
            language: "Anti-Doxxing (Phone)",
            reason: "Phone numbers are blocked on the public wall to protect personal privacy.",
        };
    }
    return null;
}
// ----------------------------------------------------------------------------
// 4. External Lexicon Loader & Validation Guard
// ----------------------------------------------------------------------------
/**
 * Validate that a parsed JSON object conforms to the expected ModerationLexicon
 * structure before activating it as the live moderation dictionary.
 *
 * @param candidate Untrusted parsed JSON value.
 * @returns True when all three required lexicon collections are valid.
 */
function isValidModerationLexicon(candidate) {
    if (!candidate || typeof candidate !== "object") {
        return false;
    }
    const obj = candidate;
    const hasWordBoundary = typeof obj["word_boundary_languages"] === "object" &&
        obj["word_boundary_languages"] !== null &&
        !Array.isArray(obj["word_boundary_languages"]);
    const hasSubstring = typeof obj["substring_languages"] === "object" &&
        obj["substring_languages"] !== null &&
        !Array.isArray(obj["substring_languages"]);
    const hasSafety = Array.isArray(obj["conservative_safety"]);
    return hasWordBoundary && hasSubstring && hasSafety;
}
/**
 * Fetch the full 27-language conservative moderation lexicon from
 * ./data/moderation_lexicon.json. Falls back gracefully to the built-in
 * conservative lexicon when offline or served without the JSON asset.
 */
async function loadModerationLexicon() {
    if (lexiconLoadedFromRemote) {
        return;
    }
    try {
        const response = await fetch(MODERATION_LEXICON_PATH, {
            cache: "no-cache",
        });
        if (!response.ok) {
            return;
        }
        const parsed = await response.json();
        if (isValidModerationLexicon(parsed)) {
            activeModerationLexicon = parsed;
            lexiconLoadedFromRemote = true;
        }
    }
    catch {
        // Offline or file:// preview cleanly retains FALLBACK_MODERATION_LEXICON.
    }
}
// ----------------------------------------------------------------------------
// 5. Public Moderation Evaluation Entry Point
//    Checks spam/PII, conservative safety phrases, word-boundary languages,
//    and non-spaced substring languages in deterministic priority order.
// ----------------------------------------------------------------------------
/**
 * Evaluate a Community Use submission against anti-spam rules and the active
 * 27-language conservative moderation lexicon.
 *
 * @param fields Title, body, and author strings from the Share a Use form.
 * @returns ModerationResult detailing allow/block status and exact matched word.
 */
function moderateSubmission(fields) {
    const combinedRaw = `${fields.title} ${fields.body} ${fields.author}`.trim();
    // Fast path: empty input has no offending tokens.
    if (combinedRaw.length === 0) {
        return { allowed: true, matchedWord: "", language: "", reason: "" };
    }
    // Step 1: Block raw URLs, email addresses, and phone numbers before folding.
    const spamOrPiiBlock = detectSpamOrContactPii(combinedRaw);
    if (spamOrPiiBlock) {
        return spamOrPiiBlock;
    }
    // Step 2: Build normalized, leetspeak-folded, and repeat-collapsed variants.
    const baseNormalized = normalizeModerationBase(combinedRaw);
    const leetFolded = foldLeetspeakSafe(baseNormalized);
    const collapsedOne = collapseRepeatsSingle(leetFolded);
    const collapsedTwo = collapseRepeatsDouble(leetFolded);
    const scanVariants = [
        baseNormalized,
        leetFolded,
        collapsedOne,
        collapsedTwo,
    ];
    // Step 3: Check cross-language conservative safety phrases first.
    for (const rawPhrase of activeModerationLexicon.conservative_safety) {
        const normPhrase = normalizeModerationBase(rawPhrase).trim();
        if (!normPhrase) {
            continue;
        }
        for (const variant of scanVariants) {
            const hit = matchWithWordBoundary(variant, normPhrase);
            if (hit) {
                return {
                    allowed: false,
                    matchedWord: hit,
                    language: "Conservative Safety",
                    reason: "Please keep Team Kiiplo friendly, respectful, and family-safe for all volunteers.",
                };
            }
        }
    }
    // Step 4: Check word-boundary languages (Latin, Cyrillic, Greek, etc.).
    const boundaryEntries = Object.entries(activeModerationLexicon.word_boundary_languages);
    for (const [langKey, terms] of boundaryEntries) {
        if (!Array.isArray(terms)) {
            continue;
        }
        const langLabel = formatLanguageLabel(langKey);
        for (const rawTerm of terms) {
            if (typeof rawTerm !== "string") {
                continue;
            }
            const normTerm = normalizeModerationBase(rawTerm).trim();
            if (!normTerm) {
                continue;
            }
            for (const variant of scanVariants) {
                const hit = matchWithWordBoundary(variant, normTerm);
                if (hit) {
                    return {
                        allowed: false,
                        matchedWord: hit,
                        language: langLabel,
                        reason: `This term is not permitted under Team Kiiplo's family-friendly guidelines (${langLabel}). Please rephrase and try again.`,
                    };
                }
            }
        }
    }
    // Step 5: Check substring languages (CJK, Arabic, Hindi, Thai, etc.).
    const substringEntries = Object.entries(activeModerationLexicon.substring_languages);
    const compactBase = baseNormalized.replace(/\s+/g, "");
    const compactCollapsed = collapseRepeatsSingle(compactBase);
    for (const [langKey, terms] of substringEntries) {
        if (!Array.isArray(terms)) {
            continue;
        }
        const langLabel = formatLanguageLabel(langKey);
        for (const rawTerm of terms) {
            if (typeof rawTerm !== "string") {
                continue;
            }
            const normTerm = normalizeModerationBase(rawTerm).trim();
            if (!normTerm) {
                continue;
            }
            const compactTerm = normTerm.replace(/\s+/g, "");
            if (baseNormalized.includes(normTerm) ||
                collapsedOne.includes(normTerm) ||
                (compactTerm.length >= 2 &&
                    (compactBase.includes(compactTerm) || compactCollapsed.includes(compactTerm)))) {
                return {
                    allowed: false,
                    matchedWord: rawTerm.trim(),
                    language: langLabel,
                    reason: `This term is not permitted under Team Kiiplo's family-friendly guidelines (${langLabel}). Please rephrase and try again.`,
                };
            }
        }
    }
    // Clean submission: permit posting and Markdown report generation.
    return {
        allowed: true,
        matchedWord: "",
        language: "",
        reason: "",
    };
}
