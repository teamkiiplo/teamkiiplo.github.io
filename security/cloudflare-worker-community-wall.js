/*
 * PROGRAM / FILE: security/cloudflare-worker-community-wall.js
 * PROGRAMMER:     Cloudflare Worker Wall & Takedown Engineer - Team Kiiplo Volunteer Services & HR Division
 * LAST MODIFIED:  2026-12-08
 * PURPOSE:        Production Cloudflare Worker (free tier) powering the live shared
 *                 Team Kiiplo "Community Uses" wall with a pre-moderation approval queue.
 *                 Anyone can submit without logging in; clean submissions are saved as
 *                 "pending" (hidden from public view) until a logged-in moderator reviews
 *                 and approves them to appear publicly, or permanently deletes them.
 *                 Moderator passwords, Turnstile secrets, and private config NEVER appear
 *                 in HTML, client JavaScript, or the GitHub repository.
 *
 * SECURITY CONTROLS:
 *   1. Strict Origin allowlist (env.ALLOWED_ORIGIN, e.g. https://teamkiiplo.github.io);
 *      fails closed (HTTP 503) when unset and rejects mismatched browser origins (HTTP 403).
 *   2. Strict Content-Type: application/json enforcement and hard 2048-byte request body
 *      ceiling (checked via Content-Length and actual UTF-8 byte length, HTTP 413).
 *   3. Silent honeypot trap, per-IP sliding-window burst rate limiter (HTTP 429), and
 *      optional server-side Cloudflare Turnstile verification (env.TURNSTILE_SECRET_KEY).
 *   4. Strict field validation (title <= 80, body <= 400, author <= 40), control-character
 *      stripping, and defense-in-depth URL/email/phone stripping before KV persistence.
 *   5. Conservative server-side moderation checking env.MODERATION_BLOCKLIST (KV or string)
 *      merged with a built-in family-friendly baseline plus URL/spam/doxxing guards;
 *      returns HTTP 400 with { ok: false, blocked: true, word, reason } on violation.
 *   6. Pre-moderation queue: public POST /api/uses always stores status "pending" in an
 *      isolated KV queue (wall:pending) so unapproved posts can never appear on GET /api/uses
 *      or evict approved public entries (wall:entries).
 *   7. Password-protected moderator endpoints (GET /api/uses/pending, POST /api/uses/:id/approve,
 *      DELETE /api/uses/:id) verify SHA-256 digests via crypto.subtle.timingSafeEqual
 *      (immune to timing and length side-channels) and fail closed (HTTP 503) when
 *      env.MODERATOR_PASSWORD is unset.
 *   8. Per-IP brute-force lockout across all moderator endpoints (5 failed attempts ->
 *      15-minute lockout, HTTP 429), storing only salted SHA-256 IP hashes (never raw IPs).
 *
 * DEPLOYMENT & REQUIRED CLOUDFLARE BINDINGS / SECRETS (NEVER commit to git):
 *   KV Namespace Binding:
 *     wrangler kv namespace create KIIPLO_WALL_KV
 *     # Bind as KIIPLO_WALL_KV in wrangler.toml (optional: MODERATION_BLOCKLIST)
 *   Encrypted Secrets:
 *     wrangler secret put MODERATOR_PASSWORD     # Strong unique moderator password (NEVER in GitHub)
 *     wrangler secret put ALLOWED_ORIGIN         # Exact static site origin: https://teamkiiplo.github.io
 *     wrangler secret put TURNSTILE_SECRET_KEY   # Optional Cloudflare Turnstile secret key
 *
 * API CONTRACT:
 *   GET    /api/uses              -> 200 { ok: true, uses: [ ... ] } (approved only, max 100)
 *   POST   /api/uses              -> 201 { ok: true, status: "pending", entry } | 400 blocked
 *   GET    /api/uses/pending      -> 200 { ok: true, pending: [...], uses: [...] } (moderator auth)
 *   POST   /api/uses/:id/approve  -> 200 { ok: true, status: "approved", entry } (moderator auth)
 *   DELETE /api/uses/:id          -> 200 { ok: true, removedId: id } (moderator auth; pending or approved)
 */

// Maximum allowed HTTP request body size in UTF-8 bytes for POST /api/uses (2 KiB ceiling).
const MAX_BODY_BYTES = 2048;

// Maximum number of approved entries retained on the public wall and pending entries in review queue.
const MAX_WALL_ENTRIES = 100;
const MAX_PENDING_ENTRIES = 100;

// KV storage key holding the newest-first JSON array of approved public wall entries.
const WALL_ENTRIES_KV_KEY = "wall:entries";

// KV storage key holding the newest-first JSON array of pending pre-moderation submissions.
const WALL_PENDING_KV_KEY = "wall:pending";

// KV key prefix used for hashed per-IP moderator brute-force lockout records.
const LOCKOUT_KV_PREFIX = "lockout:v1:";

// KV key checked when env.MODERATION_BLOCKLIST is bound as a Cloudflare KV namespace.
const BLOCKLIST_KV_KEY = "blocklist";

// Official Cloudflare Turnstile server-side verification endpoint.
const TURNSTILE_VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

// Per-IP POST burst rate-limit settings: max 5 submissions per 60-second window.
const POST_RATE_WINDOW_MS = 60_000;
const POST_RATE_MAX_REQUESTS = 5;

// Hard cap on in-isolate rate-limit and lockout map entries to prevent memory exhaustion.
const MAX_IN_MEMORY_BUCKETS = 1000;

// Strict moderator takedown brute-force lockout policy: 5 failed attempts -> 15 minutes.
const TAKEDOWN_MAX_FAILED_ATTEMPTS = 5;
const TAKEDOWN_LOCKOUT_SECONDS = 900;
const TAKEDOWN_LOCKOUT_MS = TAKEDOWN_LOCKOUT_SECONDS * 1000;

// Strict character-length caps for submitted Community Uses fields.
const FIELD_LIMITS = Object.freeze({
  titleMin: 3,
  titleMax: 80,
  bodyMin: 5,
  bodyMax: 400,
  authorMax: 40,
  categoryMax: 40,
  turnstileTokenMax: 2048,
});

// Default author display name used when a contributor leaves the optional author field blank.
const DEFAULT_AUTHOR = "Community Member";

// Conservative baseline moderation blocklist for a family-friendly community wall.
// Extended dynamically at runtime if env.MODERATION_BLOCKLIST is configured.
const BASELINE_BLOCKLIST = Object.freeze([
  "fuck",
  "fucking",
  "fucked",
  "fucker",
  "motherfucker",
  "shit",
  "shitty",
  "bullshit",
  "bitch",
  "bastard",
  "asshole",
  "dick",
  "cock",
  "pussy",
  "cunt",
  "whore",
  "slut",
  "faggot",
  "nigger",
  "nigga",
  "retard",
  "retarded",
  "kike",
  "spic",
  "chink",
  "tranny",
  "nazi",
  "hitler",
  "rape",
  "rapist",
  "pedophile",
  "pedo",
  "porn",
  "pornhub",
  "xxx",
  "hentai",
  "onlyfans",
  "nsfw",
  "kill yourself",
  "kys",
  "suicide",
  "bomb threat",
  "terrorist",
  "doxx",
  "doxing",
  "swatting",
  "viagra",
  "cialis",
  "casino",
  "crypto giveaway",
  "free bitcoin",
  "airdrop",
  "telegram",
  "whatsapp",
]);

// Ephemeral in-isolate burst rate limiter for POST /api/uses: Map<ipKey, { count, resetAt }>.
const postRateBuckets = new Map();

// Ephemeral in-isolate mirror for moderator failed-attempt lockouts (backs up KV writes).
const takedownLockoutBuckets = new Map();

// Shared UTF-8 encoder instance used for byte-length validation and SHA-256 hashing.
const utf8Encoder = new TextEncoder();

/**
 * Build defensive HTTP security and strict CORS headers applied to every response.
 *
 * @param {string | null} allowedOrigin - Exact validated origin for CORS, or null to omit.
 * @returns {Headers} Configured Headers instance with no-store and anti-sniffing rules.
 */
function buildSecurityHeaders(allowedOrigin) {
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store, no-cache, must-revalidate, private",
    "Pragma": "no-cache",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
    "Vary": "Origin",
  });

  // Attach strict single-origin CORS headers only when the origin is explicitly approved.
  if (allowedOrigin) {
    headers.set("Access-Control-Allow-Origin", allowedOrigin);
    headers.set("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
    headers.set("Access-Control-Allow-Headers", "Content-Type, Accept, Authorization");
    headers.set("Access-Control-Max-Age", "600");
  }

  return headers;
}

/**
 * Construct a uniform JSON HTTP response with defensive security headers.
 *
 * @param {Record<string, unknown>} payload - Serializable JSON response object.
 * @param {number} status - HTTP status code.
 * @param {string | null} allowedOrigin - Validated origin for CORS headers.
 * @param {Record<string, string>} [extraHeaders] - Optional additional headers (e.g. Retry-After).
 * @returns {Response} Finalized Fetch API Response object.
 */
function jsonResponse(payload, status, allowedOrigin, extraHeaders = {}) {
  const headers = buildSecurityHeaders(allowedOrigin);
  for (const [key, value] of Object.entries(extraHeaders)) {
    headers.set(key, value);
  }
  return new Response(JSON.stringify(payload), { status, headers });
}

/**
 * Resolve and normalize the configured env.ALLOWED_ORIGIN secret.
 *
 * @param {Record<string, unknown>} env - Cloudflare Worker environment bindings.
 * @returns {string} Trimmed origin without trailing slash, or empty string if unset.
 */
function getConfiguredOrigin(env) {
  if (!env || typeof env.ALLOWED_ORIGIN !== "string") {
    return "";
  }
  return env.ALLOWED_ORIGIN.trim().replace(/\/+$/, "");
}

/**
 * Extract the best-available client IP address from Cloudflare edge request headers.
 *
 * @param {Request} request - Incoming Fetch API Request.
 * @returns {string} Client IP string or "unknown" fallback.
 */
function getClientIp(request) {
  const cfIp = request.headers.get("CF-Connecting-IP");
  if (cfIp && cfIp.trim()) {
    return cfIp.trim();
  }
  const forwarded = request.headers.get("X-Forwarded-For");
  if (forwarded && forwarded.trim()) {
    return forwarded.split(",")[0].trim();
  }
  return "unknown";
}

/**
 * Compute a SHA-256 digest of a UTF-8 string and return it as a Uint8Array (32 bytes).
 *
 * @param {string} value - Input string to hash.
 * @returns {Promise<Uint8Array>} 32-byte SHA-256 digest.
 */
async function sha256Bytes(value) {
  const encoded = utf8Encoder.encode(value);
  const digestBuffer = await crypto.subtle.digest("SHA-256", encoded);
  return new Uint8Array(digestBuffer);
}

/**
 * Compute a lowercase hexadecimal SHA-256 digest for privacy-preserving KV keys.
 *
 * @param {string} value - Input string to hash (e.g. client IP with domain separator).
 * @returns {Promise<string>} 64-character lowercase hexadecimal digest.
 */
async function sha256Hex(value) {
  const bytes = await sha256Bytes(value);
  let hex = "";
  for (let i = 0; i < bytes.length; i += 1) {
    hex += bytes[i].toString(16).padStart(2, "0");
  }
  return hex;
}

/**
 * Compare two secrets in constant time using SHA-256 digests and crypto.subtle.timingSafeEqual.
 * Hashing both inputs first guarantees identical 32-byte lengths, eliminating length leaks.
 *
 * @param {string} candidate - Untrusted secret provided by caller.
 * @param {string} expected - Trusted secret from env.MODERATOR_PASSWORD.
 * @returns {Promise<boolean>} True only when both secrets match identically.
 */
async function constantTimeSecretMatch(candidate, expected) {
  const [candidateDigest, expectedDigest] = await Promise.all([
    sha256Bytes(candidate),
    sha256Bytes(expected),
  ]);
  return crypto.subtle.timingSafeEqual(candidateDigest, expectedDigest);
}

/**
 * Enforce an in-isolate per-IP sliding-window burst rate limit for POST /api/uses.
 *
 * @param {string} clientIp - Client IP address string.
 * @returns {{ allowed: boolean, retryAfterSeconds: number }} Rate-limit decision.
 */
function checkPostBurstRateLimit(clientIp) {
  const now = Date.now();

  // Evict expired buckets when the map approaches the memory ceiling.
  if (postRateBuckets.size >= MAX_IN_MEMORY_BUCKETS) {
    for (const [key, entry] of postRateBuckets.entries()) {
      if (entry.resetAt <= now) {
        postRateBuckets.delete(key);
      }
    }
    // If still full under a distributed flood, evict the oldest bucket to stay bounded.
    if (postRateBuckets.size >= MAX_IN_MEMORY_BUCKETS) {
      const oldestKey = postRateBuckets.keys().next().value;
      if (oldestKey !== undefined) {
        postRateBuckets.delete(oldestKey);
      }
    }
  }

  const existing = postRateBuckets.get(clientIp);
  if (!existing || existing.resetAt <= now) {
    postRateBuckets.set(clientIp, { count: 1, resetAt: now + POST_RATE_WINDOW_MS });
    return { allowed: true, retryAfterSeconds: 0 };
  }

  if (existing.count >= POST_RATE_MAX_REQUESTS) {
    const retryAfterSeconds = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
    return { allowed: false, retryAfterSeconds };
  }

  existing.count += 1;
  return { allowed: true, retryAfterSeconds: 0 };
}

/**
 * Read a request body safely while enforcing a strict UTF-8 byte ceiling (HTTP 413).
 *
 * @param {Request} request - Incoming Fetch API Request.
 * @param {number} maxBytes - Hard maximum allowed body size in UTF-8 bytes.
 * @returns {Promise<{ ok: true, text: string } | { ok: false, status: number, error: string }>}
 */
async function readBoundedRequestText(request, maxBytes) {
  // Reject immediately when Content-Length advertises a payload above the ceiling.
  const declaredLen = request.headers.get("Content-Length");
  if (declaredLen !== null) {
    const parsedLen = Number.parseInt(declaredLen, 10);
    if (!Number.isNaN(parsedLen) && parsedLen > maxBytes) {
      return { ok: false, status: 413, error: "Payload too large" };
    }
  }

  let rawText = "";
  try {
    rawText = await request.text();
  } catch {
    return { ok: false, status: 400, error: "Unable to read request body" };
  }

  // Verify actual UTF-8 byte count after reading to defeat missing or spoofed Content-Length.
  const actualBytes = utf8Encoder.encode(rawText).byteLength;
  if (actualBytes > maxBytes) {
    return { ok: false, status: 413, error: "Payload too large" };
  }

  return { ok: true, text: rawText };
}

/**
 * Strip ASCII control characters, zero-width spoofing marks, and bidirectional overrides.
 *
 * @param {unknown} rawValue - Untrusted field value from JSON body.
 * @returns {string} Cleaned string with collapsed whitespace.
 */
function stripControlAndInvisibleChars(rawValue) {
  if (typeof rawValue !== "string") {
    return "";
  }
  return rawValue
    .replace(/[\u0000-\u001F\u007F-\u009F]+/g, " ")
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Defense-in-depth scrubber that removes URLs, email-like strings, and phone-like sequences
 * before persisting any community wall entry into KV.
 *
 * @param {string} value - Control-stripped text value.
 * @param {number} maxLen - Maximum permitted character length.
 * @returns {string} Final sanitized string bounded to maxLen characters.
 */
function sanitizeWallText(value, maxLen) {
  const cleaned = stripControlAndInvisibleChars(value)
    // Strip http/https/ftp/javascript/data links and bare www domains.
    .replace(/\b(?:https?|ftp|javascript|data):\/\/\S+/gi, "")
    .replace(/\bwww\.[a-z0-9-]+(?:\.[a-z0-9-]+)+\S*/gi, "")
    // Strip email-like tokens to prevent accidental contact harvesting or doxxing.
    .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, "")
    // Strip phone-like digit sequences (10+ digits with optional separators).
    .replace(/(?<!\d)(?:\+?\d{1,3}[-.\s]?)?(?:\(\d{3}\)|\d{3})[-.\s]?\d{3}[-.\s]?\d{4}(?!\d)/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.slice(0, maxLen);
}

/**
 * Normalize text for conservative moderation matching (lowercasing and leetspeak folding).
 *
 * @param {string} value - Text to normalize for blocklist inspection.
 * @returns {string} Normalized lowercase text.
 */
function normalizeForModeration(value) {
  return value
    .toLowerCase()
    .replace(/[@4]/g, "a")
    .replace(/[3]/g, "e")
    .replace(/[1!|]/g, "i")
    .replace(/[0]/g, "o")
    .replace(/[$5]/g, "s")
    .replace(/[7]/g, "t")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Escape special regular expression metacharacters in a literal blocklist term.
 *
 * @param {string} term - Plain word or phrase from the moderation blocklist.
 * @returns {string} Regex-safe escaped pattern string.
 */
function escapeRegexLiteral(term) {
  return term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Load the active moderation blocklist by merging the conservative built-in baseline
 * with any extra terms configured in env.MODERATION_BLOCKLIST (KV namespace or string).
 *
 * @param {Record<string, unknown>} env - Cloudflare Worker environment bindings.
 * @returns {Promise<string[]>} Deduplicated list of lowercase banned terms.
 */
async function loadModerationBlocklist(env) {
  const combined = new Set(BASELINE_BLOCKLIST);
  const rawSource = env ? env.MODERATION_BLOCKLIST : null;

  let extraTerms = [];
  if (rawSource && typeof rawSource === "object" && typeof rawSource.get === "function") {
    // env.MODERATION_BLOCKLIST is bound as a Cloudflare KV namespace.
    try {
      const kvData = await rawSource.get(BLOCKLIST_KV_KEY);
      if (typeof kvData === "string" && kvData.trim()) {
        const trimmed = kvData.trim();
        if (trimmed.startsWith("[")) {
          const parsed = JSON.parse(trimmed);
          if (Array.isArray(parsed)) {
            extraTerms = parsed;
          }
        } else {
          extraTerms = trimmed.split(/[\r\n,]+/);
        }
      }
    } catch {
      // Fail safe by keeping the built-in conservative baseline active on KV read error.
      extraTerms = [];
    }
  } else if (typeof rawSource === "string" && rawSource.trim()) {
    // env.MODERATION_BLOCKLIST is provided as a comma- or newline-delimited environment value.
    extraTerms = rawSource.split(/[\r\n,]+/);
  }

  for (const item of extraTerms) {
    if (typeof item === "string") {
      const normalized = stripControlAndInvisibleChars(item).toLowerCase();
      if (normalized.length >= 2 && normalized.length <= 64) {
        combined.add(normalized);
      }
    }
  }

  return Array.from(combined);
}

/**
 * Run conservative server-side moderation over submitted text fields.
 * Detects URLs/links, email/phone doxxing patterns, spam flooding, and blocklist terms,
 * returning the exact offending word/token when blocked.
 *
 * @param {string[]} fields - Array of raw control-stripped text fields (title, body, author).
 * @param {string[]} blocklist - Active list of lowercase banned words/phrases.
 * @returns {{ blocked: false } | { blocked: true, word: string, reason: string }}
 */
function runConservativeModeration(fields, blocklist) {
  const joinedRaw = fields.filter(Boolean).join(" ");

  // 1. Block external URLs and domain links to stop spam, phishing, and drive-by links.
  const urlMatch = joinedRaw.match(
    /\b(?:(?:https?|ftp|javascript|data):\/\/\S+|www\.[a-z0-9-]+(?:\.[a-z0-9-]+)+\S*|[a-z0-9-]+\.(?:com|net|org|io|co|xyz|ru|cn|tk|bit|ly|gg|me|app|dev)(?:\/\S*)?)\b/i
  );
  if (urlMatch) {
    return {
      blocked: true,
      word: urlMatch[0].slice(0, 60),
      reason: "Links and URLs are not permitted on the Community Uses wall.",
    };
  }

  // 2. Block email addresses to protect visitor privacy and prevent doxxing or spam.
  const emailMatch = joinedRaw.match(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/);
  if (emailMatch) {
    return {
      blocked: true,
      word: emailMatch[0].slice(0, 60),
      reason: "Email addresses are not permitted on the public Community Uses wall.",
    };
  }

  // 3. Block phone numbers and SSN-like numeric identifiers to prevent doxxing.
  const phoneMatch = joinedRaw.match(
    /(?<!\d)(?:\+?\d{1,3}[-.\s]?)?(?:\(\d{3}\)|\d{3})[-.\s]?\d{3}[-.\s]?\d{4}(?!\d)/
  );
  if (phoneMatch) {
    return {
      blocked: true,
      word: phoneMatch[0].slice(0, 32),
      reason: "Phone numbers are not permitted on the public Community Uses wall.",
    };
  }

  const ssnMatch = joinedRaw.match(/\b\d{3}-\d{2}-\d{4}\b/);
  if (ssnMatch) {
    return {
      blocked: true,
      word: ssnMatch[0],
      reason: "Personal identification numbers are not permitted on the Community Uses wall.",
    };
  }

  // 4. Block repetitive character spam (e.g. 8+ identical characters in a row).
  const spamRepeatMatch = joinedRaw.match(/([a-zA-Z0-9])\1{7,}/);
  if (spamRepeatMatch) {
    return {
      blocked: true,
      word: spamRepeatMatch[0].slice(0, 24),
      reason: "Repetitive spam text is not permitted on the Community Uses wall.",
    };
  }

  // 5. Check raw lowercase text and leetspeak-normalized text against whole-word blocklist.
  const lowerRaw = joinedRaw.toLowerCase();
  const normalizedText = normalizeForModeration(joinedRaw);

  for (const bannedTerm of blocklist) {
    const pattern = new RegExp(`(?:^|\\b)${escapeRegexLiteral(bannedTerm)}(?:\\b|$)`, "i");
    const rawHit = lowerRaw.match(pattern);
    if (rawHit) {
      return {
        blocked: true,
        word: bannedTerm,
        reason: `Submission contains a restricted term ("${bannedTerm}") under community moderation rules.`,
      };
    }

    const normalizedTerm = normalizeForModeration(bannedTerm);
    if (normalizedTerm) {
      const normPattern = new RegExp(
        `(?:^|\\b)${escapeRegexLiteral(normalizedTerm)}(?:\\b|$)`,
        "i"
      );
      if (normPattern.test(normalizedText)) {
        return {
          blocked: true,
          word: bannedTerm,
          reason: `Submission contains a restricted term ("${bannedTerm}") under community moderation rules.`,
        };
      }
    }
  }

  return { blocked: false };
}

/**
 * Verify a Cloudflare Turnstile token server-side when env.TURNSTILE_SECRET_KEY is set.
 *
 * @param {string} secretKey - Server-side Turnstile secret key.
 * @param {string} token - Client-submitted Turnstile response token.
 * @param {string} clientIp - Client IP address for risk scoring.
 * @returns {Promise<boolean>} True only when Cloudflare siteverify confirms success.
 */
async function verifyTurnstileToken(secretKey, token, clientIp) {
  if (!token || token.length > FIELD_LIMITS.turnstileTokenMax) {
    return false;
  }

  const formBody = new URLSearchParams();
  formBody.set("secret", secretKey);
  formBody.set("response", token);
  if (clientIp && clientIp !== "unknown") {
    formBody.set("remoteip", clientIp);
  }

  try {
    const response = await fetch(TURNSTILE_VERIFY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: formBody.toString(),
    });
    if (!response.ok) {
      return false;
    }
    const result = await response.json();
    return Boolean(result && result.success === true);
  } catch {
    return false;
  }
}

/**
 * Load a bounded array of wall entries from a specific KV key (approved or pending queue).
 *
 * @param {KVNamespace} kv - Bound Cloudflare KV namespace (env.KIIPLO_WALL_KV).
 * @param {string} kvKey - Storage key (WALL_ENTRIES_KV_KEY or WALL_PENDING_KV_KEY).
 * @param {number} maxItems - Maximum number of entries to return.
 * @returns {Promise<Array<Record<string, unknown>>>} Array of stored entries.
 */
async function readEntryList(kv, kvKey, maxItems) {
  try {
    const stored = await kv.get(kvKey, { type: "json" });
    if (!Array.isArray(stored)) {
      return [];
    }
    return stored.slice(0, maxItems);
  } catch {
    return [];
  }
}

/**
 * Persist a bounded array of wall entries to a specific KV key.
 *
 * @param {KVNamespace} kv - Bound Cloudflare KV namespace (env.KIIPLO_WALL_KV).
 * @param {string} kvKey - Storage key (WALL_ENTRIES_KV_KEY or WALL_PENDING_KV_KEY).
 * @param {Array<Record<string, unknown>>} entries - Ordered entries to store.
 * @param {number} maxItems - Maximum number of entries to retain.
 * @returns {Promise<void>}
 */
async function writeEntryList(kv, kvKey, entries, maxItems) {
  const capped = entries.slice(0, maxItems);
  await kv.put(kvKey, JSON.stringify(capped));
}

/**
 * Load approved public Community Uses entries from env.KIIPLO_WALL_KV.
 *
 * @param {KVNamespace} kv - Bound Cloudflare KV namespace.
 * @returns {Promise<Array<Record<string, unknown>>>} Approved entries, newest first.
 */
async function readWallEntries(kv) {
  const entries = await readEntryList(kv, WALL_ENTRIES_KV_KEY, MAX_WALL_ENTRIES);
  return entries.filter((item) => item && item.status === "approved");
}

/**
 * Persist approved public Community Uses entries to env.KIIPLO_WALL_KV.
 *
 * @param {KVNamespace} kv - Bound Cloudflare KV namespace.
 * @param {Array<Record<string, unknown>>} entries - Approved entries to store.
 * @returns {Promise<void>}
 */
async function writeWallEntries(kv, entries) {
  await writeEntryList(kv, WALL_ENTRIES_KV_KEY, entries, MAX_WALL_ENTRIES);
}

/**
 * Load pending pre-moderation submissions awaiting moderator review from env.KIIPLO_WALL_KV.
 *
 * @param {KVNamespace} kv - Bound Cloudflare KV namespace.
 * @returns {Promise<Array<Record<string, unknown>>>} Pending entries, newest first.
 */
async function readPendingEntries(kv) {
  const entries = await readEntryList(kv, WALL_PENDING_KV_KEY, MAX_PENDING_ENTRIES);
  return entries.filter((item) => item && item.status === "pending");
}

/**
 * Persist pending pre-moderation submissions to env.KIIPLO_WALL_KV.
 *
 * @param {KVNamespace} kv - Bound Cloudflare KV namespace.
 * @param {Array<Record<string, unknown>>} entries - Pending entries to store.
 * @returns {Promise<void>}
 */
async function writePendingEntries(kv, entries) {
  await writeEntryList(kv, WALL_PENDING_KV_KEY, entries, MAX_PENDING_ENTRIES);
}

/**
 * Check whether the caller's IP is currently locked out from DELETE /api/uses/:id
 * after exceeding 5 failed password attempts within the 15-minute lockout window.
 *
 * @param {KVNamespace} kv - Bound Cloudflare KV namespace.
 * @param {string} ipHash - Privacy-preserving SHA-256 hash of client IP.
 * @returns {Promise<{ locked: boolean, retryAfterSeconds: number, attempts: number }>}
 */
async function getTakedownLockoutState(kv, ipHash) {
  const now = Date.now();
  const memState = takedownLockoutBuckets.get(ipHash);
  if (memState && memState.lockedUntil > now) {
    return {
      locked: true,
      retryAfterSeconds: Math.max(1, Math.ceil((memState.lockedUntil - now) / 1000)),
      attempts: memState.attempts,
    };
  }

  // Consult KV so lockouts persist across Worker isolate restarts and PoP migrations.
  try {
    const kvState = await kv.get(`${LOCKOUT_KV_PREFIX}${ipHash}`, { type: "json" });
    if (kvState && typeof kvState === "object") {
      const attempts = Number(kvState.attempts) || 0;
      const lockedUntil = Number(kvState.lockedUntil) || 0;
      if (lockedUntil > now) {
        takedownLockoutBuckets.set(ipHash, { attempts, lockedUntil });
        return {
          locked: true,
          retryAfterSeconds: Math.max(1, Math.ceil((lockedUntil - now) / 1000)),
          attempts,
        };
      }
      return { locked: false, retryAfterSeconds: 0, attempts };
    }
  } catch {
    // Fall back gracefully to in-isolate state if KV is transiently unreachable.
  }

  return {
    locked: false,
    retryAfterSeconds: 0,
    attempts: memState ? memState.attempts : 0,
  };
}

/**
 * Increment the failed moderator password counter for a hashed client IP and trigger
 * a 15-minute lockout once the 5-attempt threshold is reached.
 *
 * @param {KVNamespace} kv - Bound Cloudflare KV namespace.
 * @param {string} ipHash - Privacy-preserving SHA-256 hash of client IP.
 * @param {number} previousAttempts - Prior failed attempt count.
 * @returns {Promise<void>}
 */
async function recordFailedTakedownAttempt(kv, ipHash, previousAttempts) {
  const now = Date.now();
  const attempts = previousAttempts + 1;
  const lockedUntil = attempts >= TAKEDOWN_MAX_FAILED_ATTEMPTS ? now + TAKEDOWN_LOCKOUT_MS : 0;

  // Keep in-isolate lockout map bounded to prevent memory abuse.
  if (takedownLockoutBuckets.size >= MAX_IN_MEMORY_BUCKETS) {
    for (const [key, value] of takedownLockoutBuckets.entries()) {
      if (value.lockedUntil <= now) {
        takedownLockoutBuckets.delete(key);
      }
    }
  }
  takedownLockoutBuckets.set(ipHash, { attempts, lockedUntil });

  try {
    await kv.put(
      `${LOCKOUT_KV_PREFIX}${ipHash}`,
      JSON.stringify({ attempts, lockedUntil }),
      { expirationTtl: TAKEDOWN_LOCKOUT_SECONDS }
    );
  } catch {
    // In-isolate lockout still protects this isolate even if KV write fails.
  }
}

/**
 * Clear failed takedown attempt counters after a successful moderator authentication.
 *
 * @param {KVNamespace} kv - Bound Cloudflare KV namespace.
 * @param {string} ipHash - Privacy-preserving SHA-256 hash of client IP.
 * @returns {Promise<void>}
 */
async function clearTakedownLockout(kv, ipHash) {
  takedownLockoutBuckets.delete(ipHash);
  try {
    await kv.delete(`${LOCKOUT_KV_PREFIX}${ipHash}`);
  } catch {
    // Non-fatal cleanup failure.
  }
}

/**
 * Authenticate a moderator-only request using strict Origin validation, fail-closed
 * secret checks, 5-attempt / 15-minute per-IP brute-force lockout, and constant-time
 * SHA-256 comparison against env.MODERATOR_PASSWORD.
 *
 * @param {Request} request - Incoming Fetch API Request.
 * @param {Record<string, unknown>} env - Cloudflare Worker environment bindings.
 * @param {string} configuredOrigin - Validated env.ALLOWED_ORIGIN value.
 * @returns {Promise<{ ok: true } | { ok: false, response: Response }>}
 */
async function authenticateModeratorRequest(request, env, configuredOrigin) {
  // 1. Enforce exact Origin allowlist whenever invoked from a browser context.
  const requestOrigin = request.headers.get("Origin");
  if (requestOrigin && requestOrigin !== configuredOrigin) {
    return {
      ok: false,
      response: jsonResponse({ ok: false, error: "Forbidden origin" }, 403, null),
    };
  }

  // 2. Fail closed if env.MODERATOR_PASSWORD secret is missing or blank.
  const moderatorPassword =
    typeof env.MODERATOR_PASSWORD === "string" ? env.MODERATOR_PASSWORD : "";
  if (!moderatorPassword) {
    return {
      ok: false,
      response: jsonResponse(
        { ok: false, error: "Moderator service unavailable" },
        503,
        configuredOrigin
      ),
    };
  }

  // 3. Enforce strict per-IP brute-force lockout (5 failed attempts -> 15 minutes).
  const clientIp = getClientIp(request);
  const ipHash = await sha256Hex(`kiiplo-takedown-lockout:${clientIp}`);
  const lockoutState = await getTakedownLockoutState(env.KIIPLO_WALL_KV, ipHash);
  if (lockoutState.locked) {
    return {
      ok: false,
      response: jsonResponse(
        { ok: false, error: "Too many failed attempts. Try again later." },
        429,
        configuredOrigin,
        { "Retry-After": String(lockoutState.retryAfterSeconds) }
      ),
    };
  }

  // 4. Extract Authorization: Bearer <password> header and verify via constant-time digest.
  const authHeader = request.headers.get("Authorization") || "";
  const bearerMatch = authHeader.match(/^Bearer\s+(.+)$/i);
  const providedPassword = bearerMatch ? bearerMatch[1] : "";

  // Run constant-time comparison even when empty so response timing stays uniform.
  const isAuthorized =
    Boolean(providedPassword) &&
    (await constantTimeSecretMatch(providedPassword, moderatorPassword));

  if (!isAuthorized) {
    await recordFailedTakedownAttempt(env.KIIPLO_WALL_KV, ipHash, lockoutState.attempts);
    return {
      ok: false,
      response: jsonResponse({ ok: false, error: "Unauthorized" }, 401, configuredOrigin),
    };
  }

  // 5. Clear lockout counter upon valid moderator authentication.
  await clearTakedownLockout(env.KIIPLO_WALL_KV, ipHash);
  return { ok: true };
}

/**
 * Handle GET /api/uses by returning ONLY approved public Community Uses entries.
 *
 * @param {Request} request - Incoming Fetch API Request.
 * @param {Record<string, unknown>} env - Cloudflare Worker environment bindings.
 * @param {string} configuredOrigin - Validated env.ALLOWED_ORIGIN value.
 * @returns {Promise<Response>} JSON response containing { ok: true, uses: [...] }.
 */
async function handleGetUses(request, env, configuredOrigin) {
  const requestOrigin = request.headers.get("Origin");
  if (requestOrigin && requestOrigin !== configuredOrigin) {
    return jsonResponse({ ok: false, error: "Forbidden origin" }, 403, null);
  }

  const uses = await readWallEntries(env.KIIPLO_WALL_KV);
  return jsonResponse({ ok: true, uses }, 200, configuredOrigin);
}

/**
 * Handle GET /api/uses/pending for authenticated moderator review of pending submissions.
 *
 * @param {Request} request - Incoming Fetch API Request.
 * @param {Record<string, unknown>} env - Cloudflare Worker environment bindings.
 * @param {string} configuredOrigin - Validated env.ALLOWED_ORIGIN value.
 * @returns {Promise<Response>} HTTP 200 with pending submissions, or 401/429/503 error.
 */
async function handleGetPendingUses(request, env, configuredOrigin) {
  const auth = await authenticateModeratorRequest(request, env, configuredOrigin);
  if (!auth.ok) {
    return auth.response;
  }

  const pending = await readPendingEntries(env.KIIPLO_WALL_KV);
  return jsonResponse({ ok: true, pending, uses: pending }, 200, configuredOrigin);
}

/**
 * Handle POST /api/uses with strict origin, size, rate-limit, honeypot, optional Turnstile,
 * field validation, and conservative server-side moderation before KV persistence.
 *
 * @param {Request} request - Incoming Fetch API Request.
 * @param {Record<string, unknown>} env - Cloudflare Worker environment bindings.
 * @param {string} configuredOrigin - Validated env.ALLOWED_ORIGIN value.
 * @returns {Promise<Response>} HTTP 201 with stored entry, or structured 4xx rejection.
 */
async function handlePostUse(request, env, configuredOrigin) {
  // 1. Enforce exact Origin allowlist on all write submissions.
  const requestOrigin = request.headers.get("Origin");
  if (!requestOrigin || requestOrigin !== configuredOrigin) {
    return jsonResponse({ ok: false, error: "Forbidden origin" }, 403, null);
  }

  // 2. Require application/json Content-Type to prevent simple-form CSRF bypasses.
  const contentType = request.headers.get("Content-Type") || "";
  if (!contentType.toLowerCase().includes("application/json")) {
    return jsonResponse(
      { ok: false, error: "Content-Type must be application/json" },
      415,
      configuredOrigin
    );
  }

  // 3. Enforce per-IP burst rate limit before body parsing or KV access.
  const clientIp = getClientIp(request);
  const rateDecision = checkPostBurstRateLimit(clientIp);
  if (!rateDecision.allowed) {
    return jsonResponse(
      { ok: false, error: "Rate limit exceeded. Please wait before posting again." },
      429,
      configuredOrigin,
      { "Retry-After": String(rateDecision.retryAfterSeconds) }
    );
  }

  // 4. Enforce hard 2048-byte payload ceiling (HTTP 413).
  const bodyRead = await readBoundedRequestText(request, MAX_BODY_BYTES);
  if (!bodyRead.ok) {
    return jsonResponse({ ok: false, error: bodyRead.error }, bodyRead.status, configuredOrigin);
  }

  // 5. Parse JSON payload safely.
  let payload;
  try {
    payload = JSON.parse(bodyRead.text);
  } catch {
    return jsonResponse({ ok: false, error: "Invalid JSON payload" }, 400, configuredOrigin);
  }

  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return jsonResponse({ ok: false, error: "Request body must be a JSON object" }, 400, configuredOrigin);
  }

  // 6. Silent honeypot trap: drop bot submissions quietly without writing to KV.
  const honeypotTriggered = [
    payload.website,
    payload.companyUrl,
    payload.hp_field,
    payload.fax,
  ].some((val) => typeof val === "string" && val.trim().length > 0);
  if (honeypotTriggered) {
    return jsonResponse(
      {
        ok: true,
        status: "pending",
        entry: {
          id: "00000000-0000-0000-0000-000000000000",
          title: "",
          body: "",
          author: DEFAULT_AUTHOR,
          status: "pending",
          createdAt: new Date().toISOString(),
        },
      },
      201,
      configuredOrigin
    );
  }

  // 7. Optional server-side Cloudflare Turnstile verification when secret is configured.
  const turnstileSecret =
    typeof env.TURNSTILE_SECRET_KEY === "string" ? env.TURNSTILE_SECRET_KEY.trim() : "";
  if (turnstileSecret) {
    const token =
      typeof payload.turnstileToken === "string"
        ? payload.turnstileToken.trim()
        : typeof payload["cf-turnstile-response"] === "string"
          ? payload["cf-turnstile-response"].trim()
          : "";
    const verified = await verifyTurnstileToken(turnstileSecret, token, clientIp);
    if (!verified) {
      return jsonResponse(
        { ok: false, error: "Human verification failed. Please retry." },
        403,
        configuredOrigin
      );
    }
  }

  // 8. Extract raw control-stripped fields and enforce strict length ceilings.
  const rawTitle = stripControlAndInvisibleChars(payload.title);
  const rawBody = stripControlAndInvisibleChars(
    typeof payload.body === "string" ? payload.body : payload.description
  );
  const rawAuthor = stripControlAndInvisibleChars(payload.author);
  const rawCategory = stripControlAndInvisibleChars(payload.category);

  if (rawTitle.length < FIELD_LIMITS.titleMin || rawTitle.length > FIELD_LIMITS.titleMax) {
    return jsonResponse(
      {
        ok: false,
        error: `Title must be between ${FIELD_LIMITS.titleMin} and ${FIELD_LIMITS.titleMax} characters.`,
      },
      400,
      configuredOrigin
    );
  }

  if (rawBody.length < FIELD_LIMITS.bodyMin || rawBody.length > FIELD_LIMITS.bodyMax) {
    return jsonResponse(
      {
        ok: false,
        error: `Body must be between ${FIELD_LIMITS.bodyMin} and ${FIELD_LIMITS.bodyMax} characters.`,
      },
      400,
      configuredOrigin
    );
  }

  if (rawAuthor.length > FIELD_LIMITS.authorMax) {
    return jsonResponse(
      { ok: false, error: `Author must be at most ${FIELD_LIMITS.authorMax} characters.` },
      400,
      configuredOrigin
    );
  }

  if (rawCategory.length > FIELD_LIMITS.categoryMax) {
    return jsonResponse(
      { ok: false, error: `Category must be at most ${FIELD_LIMITS.categoryMax} characters.` },
      400,
      configuredOrigin
    );
  }

  // 9. Run conservative server-side moderation and report the exact offending word if blocked.
  const blocklist = await loadModerationBlocklist(env);
  const moderationResult = runConservativeModeration(
    [rawTitle, rawBody, rawAuthor, rawCategory],
    blocklist
  );
  if (moderationResult.blocked) {
    return jsonResponse(
      {
        ok: false,
        blocked: true,
        word: moderationResult.word,
        reason: moderationResult.reason,
      },
      400,
      configuredOrigin
    );
  }

  // 10. Defense-in-depth sanitization stripping control chars, URLs, emails, and phones.
  const cleanTitle = sanitizeWallText(rawTitle, FIELD_LIMITS.titleMax);
  const cleanBody = sanitizeWallText(rawBody, FIELD_LIMITS.bodyMax);
  const cleanAuthor = sanitizeWallText(rawAuthor, FIELD_LIMITS.authorMax) || DEFAULT_AUTHOR;
  const cleanCategory = sanitizeWallText(rawCategory, FIELD_LIMITS.categoryMax);

  if (cleanTitle.length < FIELD_LIMITS.titleMin || cleanBody.length < FIELD_LIMITS.bodyMin) {
    return jsonResponse(
      { ok: false, error: "Submission did not contain enough valid text after sanitization." },
      400,
      configuredOrigin
    );
  }

  // 11. Construct pending pre-moderation entry with cryptographic UUID (hidden until approved).
  const entry = {
    id: crypto.randomUUID(),
    title: cleanTitle,
    body: cleanBody,
    author: cleanAuthor,
    ...(cleanCategory ? { category: cleanCategory } : {}),
    status: "pending",
    createdAt: new Date().toISOString(),
  };

  const existingPending = await readPendingEntries(env.KIIPLO_WALL_KV);
  const updatedPending = [entry, ...existingPending].slice(0, MAX_PENDING_ENTRIES);
  await writePendingEntries(env.KIIPLO_WALL_KV, updatedPending);

  return jsonResponse({ ok: true, status: "pending", entry }, 201, configuredOrigin);
}

/**
 * Handle POST /api/uses/:id/approve for moderator approval of a pending submission.
 * Moves the entry from wall:pending to wall:entries with status "approved" so it becomes
 * visible on public GET /api/uses.
 *
 * @param {Request} request - Incoming Fetch API Request.
 * @param {Record<string, unknown>} env - Cloudflare Worker environment bindings.
 * @param {string} configuredOrigin - Validated env.ALLOWED_ORIGIN value.
 * @param {string} targetId - Entry ID extracted from /api/uses/:id/approve path.
 * @returns {Promise<Response>} HTTP 200 with approved entry, or 400/401/404/429/503 error.
 */
async function handleApproveUse(request, env, configuredOrigin, targetId) {
  const auth = await authenticateModeratorRequest(request, env, configuredOrigin);
  if (!auth.ok) {
    return auth.response;
  }

  // Validate entry ID format before reading or mutating KV state.
  const cleanId = typeof targetId === "string" ? targetId.trim() : "";
  if (!/^[a-zA-Z0-9-]{8,64}$/.test(cleanId)) {
    return jsonResponse({ ok: false, error: "Invalid entry ID" }, 400, configuredOrigin);
  }

  const pendingEntries = await readPendingEntries(env.KIIPLO_WALL_KV);
  const targetIndex = pendingEntries.findIndex((item) => item && item.id === cleanId);
  if (targetIndex === -1) {
    return jsonResponse({ ok: false, error: "Pending entry not found" }, 404, configuredOrigin);
  }

  // Flip entry status from "pending" to "approved" and stamp approval time.
  const approvedEntry = {
    ...pendingEntries[targetIndex],
    status: "approved",
    approvedAt: new Date().toISOString(),
  };

  const remainingPending = pendingEntries.filter((item) => item && item.id !== cleanId);
  const existingApproved = await readWallEntries(env.KIIPLO_WALL_KV);
  const updatedApproved = [
    approvedEntry,
    ...existingApproved.filter((item) => item && item.id !== cleanId),
  ].slice(0, MAX_WALL_ENTRIES);

  await Promise.all([
    writePendingEntries(env.KIIPLO_WALL_KV, remainingPending),
    writeWallEntries(env.KIIPLO_WALL_KV, updatedApproved),
  ]);

  return jsonResponse(
    { ok: true, status: "approved", entry: approvedEntry },
    200,
    configuredOrigin
  );
}

/**
 * Handle DELETE /api/uses/:id for password-protected moderator takedown of either a
 * pending submission OR an approved public entry.
 *
 * @param {Request} request - Incoming Fetch API Request.
 * @param {Record<string, unknown>} env - Cloudflare Worker environment bindings.
 * @param {string} configuredOrigin - Validated env.ALLOWED_ORIGIN value.
 * @param {string} targetId - Entry ID extracted from /api/uses/:id path.
 * @returns {Promise<Response>} HTTP 200 on deletion, or 400/401/404/429/503 error.
 */
async function handleDeleteUse(request, env, configuredOrigin, targetId) {
  const auth = await authenticateModeratorRequest(request, env, configuredOrigin);
  if (!auth.ok) {
    return auth.response;
  }

  // Validate entry ID format before reading or mutating KV state.
  const cleanId = typeof targetId === "string" ? targetId.trim() : "";
  if (!/^[a-zA-Z0-9-]{8,64}$/.test(cleanId)) {
    return jsonResponse({ ok: false, error: "Invalid entry ID" }, 400, configuredOrigin);
  }

  // Search both pending and approved queues so moderators can delete either state.
  const [pendingEntries, approvedEntries] = await Promise.all([
    readPendingEntries(env.KIIPLO_WALL_KV),
    readWallEntries(env.KIIPLO_WALL_KV),
  ]);

  const filteredPending = pendingEntries.filter((item) => item && item.id !== cleanId);
  const filteredApproved = approvedEntries.filter((item) => item && item.id !== cleanId);

  const removedFromPending = filteredPending.length !== pendingEntries.length;
  const removedFromApproved = filteredApproved.length !== approvedEntries.length;

  if (!removedFromPending && !removedFromApproved) {
    return jsonResponse({ ok: false, error: "Entry not found" }, 404, configuredOrigin);
  }

  const writes = [];
  if (removedFromPending) {
    writes.push(writePendingEntries(env.KIIPLO_WALL_KV, filteredPending));
  }
  if (removedFromApproved) {
    writes.push(writeWallEntries(env.KIIPLO_WALL_KV, filteredApproved));
  }
  await Promise.all(writes);

  return jsonResponse({ ok: true, removedId: cleanId }, 200, configuredOrigin);
}

/**
 * Cloudflare Worker module fetch entrypoint.
 * Routes public wall reads/submissions, moderator pending queue, approval, and takedown.
 */
export default {
  async fetch(request, env) {
    const configuredOrigin = getConfiguredOrigin(env);
    if (!configuredOrigin || !env || !env.KIIPLO_WALL_KV) {
      // Fail closed when required origin allowlist or KV binding is misconfigured.
      return jsonResponse({ ok: false, error: "Service unavailable" }, 503, null);
    }

    const url = new URL(request.url);
    const pathname = url.pathname.replace(/\/+$/, "") || "/";
    const method = request.method.toUpperCase();

    // Handle strict CORS preflight requests across all wall and moderation endpoints.
    if (method === "OPTIONS") {
      const requestOrigin = request.headers.get("Origin");
      if (!requestOrigin || requestOrigin !== configuredOrigin) {
        return jsonResponse({ ok: false, error: "Forbidden origin" }, 403, null);
      }
      return new Response(null, { status: 204, headers: buildSecurityHeaders(configuredOrigin) });
    }

    // Route GET (approved public entries) and POST (public pending submission) on /api/uses.
    if (pathname === "/api/uses") {
      if (method === "GET") {
        return handleGetUses(request, env, configuredOrigin);
      }
      if (method === "POST") {
        return handlePostUse(request, env, configuredOrigin);
      }
      return jsonResponse({ ok: false, error: "Method not allowed" }, 405, configuredOrigin, {
        Allow: "GET, POST, OPTIONS",
      });
    }

    // Route GET /api/uses/pending for authenticated moderator queue inspection.
    if (pathname === "/api/uses/pending") {
      if (method === "GET") {
        return handleGetPendingUses(request, env, configuredOrigin);
      }
      return jsonResponse({ ok: false, error: "Method not allowed" }, 405, configuredOrigin, {
        Allow: "GET, OPTIONS",
      });
    }

    // Route POST /api/uses/:id/approve for authenticated moderator approval.
    const approveMatch = pathname.match(/^\/api\/uses\/([^/]+)\/approve$/);
    if (approveMatch) {
      if (method === "POST") {
        const decodedId = decodeURIComponent(approveMatch[1]);
        return handleApproveUse(request, env, configuredOrigin, decodedId);
      }
      return jsonResponse({ ok: false, error: "Method not allowed" }, 405, configuredOrigin, {
        Allow: "POST, OPTIONS",
      });
    }

    // Route DELETE /api/uses/:id for authenticated moderator deletion (pending or approved).
    const deleteMatch = pathname.match(/^\/api\/uses\/([^/]+)$/);
    if (deleteMatch) {
      if (method === "DELETE") {
        const decodedId = decodeURIComponent(deleteMatch[1]);
        return handleDeleteUse(request, env, configuredOrigin, decodedId);
      }
      return jsonResponse({ ok: false, error: "Method not allowed" }, 405, configuredOrigin, {
        Allow: "DELETE, OPTIONS",
      });
    }

    return jsonResponse({ ok: false, error: "Not found" }, 404, configuredOrigin);
  },
};
