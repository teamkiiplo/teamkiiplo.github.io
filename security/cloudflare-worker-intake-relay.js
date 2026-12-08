/*
 * PROGRAM / FILE: security/cloudflare-worker-intake-relay.js
 * PROGRAMMER:     Adversarial Security & Anti-Spam Engineer - Team Kiiplo Volunteer Services & HR Division
 * LAST MODIFIED:  2026-12-08
 * PURPOSE:        Zero-storage, NATO-grade Cloudflare Worker (free tier) that relays
 *                 Team Kiiplo Volunteer Services contact intake submissions from the
 *                 static GitHub Pages front door to a private, opaque webhook secret.
 *                 Destination emails, phone numbers, and webhook URLs NEVER appear in
 *                 HTML, client JavaScript, DNS records, or the GitHub repository.
 *
 * SECURITY CONTROLS:
 *   1. Strict Origin allowlist (env.ALLOWED_ORIGIN); fails closed when unset or mismatched.
 *   2. POST-only intake (with strict OPTIONS CORS preflight), Content-Type: application/json.
 *   3. Hard 4096-byte payload ceiling enforced via Content-Length and actual UTF-8 byte count (HTTP 413).
 *   4. Server-side Cloudflare Turnstile verification (env.TURNSTILE_SECRET_KEY) against siteverify API.
 *   5. Silent fake-200 honeypot trap and minimum form-fill elapsed time (>= 2500 ms) anti-bot gate.
 *   6. Strict field length bounds, character sanitization (strips CR/LF/NUL/control chars to prevent
 *      header or log injection), and zero-PII logging (never logs visitor payloads or contact details).
 *   7. In-isolate sliding-window burst rate limiter per client IP (with bounded map eviction).
 *   8. Uniform, non-enumerable JSON responses ({ "ok": true }) preventing account probing.
 *
 * DEPLOYMENT & REQUIRED CLOUDFLARE SECRETS (never commit to git):
 *   wrangler secret put TURNSTILE_SECRET_KEY   # Cloudflare Turnstile server secret key
 *   wrangler secret put PRIVATE_WEBHOOK_URL    # Private HTTPS relay destination (Slack/Discord/Mailgun/etc.)
 *   wrangler secret put ALLOWED_ORIGIN         # Exact static site origin, e.g. https://team-kiiplo.org
 *
 * COMPLEMENTARY CLOUDFLARE EDGE RATE LIMITING RULE (RECOMMENDED):
 *   Because Worker isolates are ephemeral across global PoPs, pair this Worker with a
 *   Cloudflare WAF Rate Limiting rule on the zone:
 *     - Expression: (http.request.method eq "POST" and http.request.uri.path eq "/intake")
 *     - Threshold:  5 requests per 10 seconds (or 15 requests per 10 minutes) per IP
 *     - Action:     Block (with 600s mitigation timeout) or Managed Challenge
 */

// Maximum allowed HTTP request body size in UTF-8 bytes (4 KiB ceiling).
const MAX_BODY_BYTES = 4096;

// Minimum elapsed human form-fill duration in milliseconds (blocks instant bot posts).
const MIN_ELAPSED_MS = 2500;

// In-isolate rate-limit configuration: max 5 POST requests per 60-second window per IP.
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 5;

// Hard cap on tracked IP buckets inside a single Worker isolate to prevent memory DoS.
const MAX_RATE_BUCKETS = 1000;

// Official Cloudflare Turnstile server-side verification endpoint.
const TURNSTILE_VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

// Strict per-field length caps matching the static site Message Us & Fan Mail form.
const FIELD_LIMITS = Object.freeze({
  name: 80,
  interest: 80,
  email: 120,
  phone: 40,
  message: 800,
  turnstileToken: 2048,
});

// Allowlisted topics accepted by the Team Kiiplo Message Us & Fan Mail intake.
const ALLOWED_INTERESTS = new Set([
  "Fan Mail",
  "General Message",
  "Volunteer Onboarding",
  "HR Inquiry",
]);

// Ephemeral in-isolate rate-limit ledger: Map<clientKey, { count: number, resetAt: number }>.
// Never persists to KV, R2, D1, or disk; resets automatically when the isolate recycles.
const rateBuckets = new Map();

/**
 * Build baseline defensive HTTP security headers applied to every Worker response.
 *
 * @param {string | null} allowedOrigin - Exact validated origin for CORS, or null to omit.
 * @returns {Headers} Configured Headers instance with strict no-store and anti-sniffing rules.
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

  // Attach strict single-origin CORS headers only when the request origin matched exactly.
  if (allowedOrigin) {
    headers.set("Access-Control-Allow-Origin", allowedOrigin);
    headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
    headers.set("Access-Control-Allow-Headers", "Content-Type, Accept");
    headers.set("Access-Control-Max-Age", "600");
  }

  return headers;
}

/**
 * Construct a uniform JSON HTTP response with defensive security headers.
 *
 * @param {Record<string, unknown>} payload - Serializable JSON body.
 * @param {number} status - HTTP status code.
 * @param {string | null} allowedOrigin - Validated origin for CORS headers.
 * @param {Record<string, string>} [extraHeaders] - Optional additional response headers.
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
 * Strip CR, LF, NUL, and all ASCII control characters to prevent header and log injection.
 *
 * @param {unknown} rawValue - Untrusted input value from JSON body.
 * @param {number} maxLen - Maximum permitted character length after trimming.
 * @returns {string} Sanitized single-line string bounded to maxLen characters.
 */
function sanitizeSingleLine(rawValue, maxLen) {
  if (typeof rawValue !== "string") {
    return "";
  }
  // Replace control characters (0x00-0x1F and 0x7F) with single spaces, then normalize.
  const cleaned = rawValue
    .replace(/[\u0000-\u001F\u007F]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.slice(0, maxLen);
}

/**
 * Validate structural email syntax safely without catastrophic regex backtracking.
 *
 * @param {string} value - Sanitized candidate email string.
 * @returns {boolean} True when value is syntactically plausible and within RFC bounds.
 */
function isPlausibleEmail(value) {
  if (!value || value.length > FIELD_LIMITS.email || /\s/.test(value)) {
    return false;
  }
  const atIndex = value.indexOf("@");
  // Require exactly one separator with non-empty local part and dotted domain part.
  if (atIndex <= 0 || atIndex !== value.lastIndexOf("@")) {
    return false;
  }
  const localPart = value.slice(0, atIndex);
  const domainPart = value.slice(atIndex + 1);
  if (localPart.length > 64 || domainPart.length < 4 || !domainPart.includes(".")) {
    return false;
  }
  // Reject leading/trailing dots or consecutive dots in domain labels.
  if (domainPart.startsWith(".") || domainPart.endsWith(".") || domainPart.includes("..")) {
    return false;
  }
  return true;
}

/**
 * Sanitize and validate an optional callback phone string.
 *
 * @param {unknown} rawPhone - Untrusted optional phone field.
 * @returns {string} Clean phone string or "Not provided" when empty.
 */
function sanitizePhone(rawPhone) {
  const cleaned = sanitizeSingleLine(rawPhone, FIELD_LIMITS.phone);
  if (!cleaned) {
    return "Not provided";
  }
  // Allow only standard dial characters (+, digits, spaces, hyphens, parentheses).
  const filtered = cleaned.replace(/[^0-9+\-() ]+/g, "").trim();
  return filtered || "Not provided";
}

/**
 * Evaluate and update the in-isolate per-IP burst rate limiter.
 *
 * @param {string} clientIp - Client IP address from CF-Connecting-IP header.
 * @param {number} nowMs - Current epoch timestamp in milliseconds.
 * @returns {{ allowed: boolean, retryAfterSec: number }} Rate-limit verdict.
 */
function checkIsolateRateLimit(clientIp, nowMs) {
  // Evict expired entries whenever the bucket map approaches its memory cap.
  if (rateBuckets.size >= MAX_RATE_BUCKETS) {
    for (const [key, entry] of rateBuckets.entries()) {
      if (entry.resetAt <= nowMs) {
        rateBuckets.delete(key);
      }
    }
    // If still full under a distributed flood, clear oldest entries to bound RAM.
    if (rateBuckets.size >= MAX_RATE_BUCKETS) {
      rateBuckets.clear();
    }
  }

  const bucketKey = clientIp || "unknown-client";
  const existing = rateBuckets.get(bucketKey);

  // Start a fresh window if no bucket exists or the previous window expired.
  if (!existing || existing.resetAt <= nowMs) {
    rateBuckets.set(bucketKey, { count: 1, resetAt: nowMs + RATE_LIMIT_WINDOW_MS });
    return { allowed: true, retryAfterSec: 0 };
  }

  // Reject when the client exceeds the burst threshold inside the active window.
  if (existing.count >= RATE_LIMIT_MAX_REQUESTS) {
    const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - nowMs) / 1000));
    return { allowed: false, retryAfterSec };
  }

  // Increment request count within the active window and permit processing.
  existing.count += 1;
  return { allowed: true, retryAfterSec: 0 };
}

/**
 * Read request body up to MAX_BODY_BYTES, aborting immediately if the limit is exceeded.
 *
 * @param {Request} request - Incoming Fetch API Request.
 * @returns {Promise<{ tooLarge: boolean, text: string }>} Body read result.
 */
async function readBoundedBody(request) {
  // Fast-reject declared oversized payloads before reading the stream.
  const declaredLen = request.headers.get("Content-Length");
  if (declaredLen !== null) {
    const parsedLen = Number(declaredLen);
    if (!Number.isFinite(parsedLen) || parsedLen < 0 || parsedLen > MAX_BODY_BYTES) {
      return { tooLarge: true, text: "" };
    }
  }

  // Stream chunks and enforce byte ceiling even on chunked transfer encoding.
  if (!request.body) {
    return { tooLarge: false, text: "" };
  }

  const reader = request.body.getReader();
  const chunks = [];
  let totalBytes = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    totalBytes += value.byteLength;
    if (totalBytes > MAX_BODY_BYTES) {
      await reader.cancel();
      return { tooLarge: true, text: "" };
    }
    chunks.push(value);
  }

  // Concatenate bounded Uint8Array chunks and decode cleanly as UTF-8.
  const merged = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { tooLarge: false, text: new TextDecoder("utf-8").decode(merged) };
}

/**
 * Verify a Cloudflare Turnstile response token server-side against Cloudflare's API.
 *
 * @param {string} secretKey - Secret from env.TURNSTILE_SECRET_KEY.
 * @param {string} token - Client-supplied Turnstile response token.
 * @param {string} clientIp - Client IP address from CF-Connecting-IP.
 * @returns {Promise<boolean>} True only when Turnstile confirms a valid human challenge.
 */
async function verifyTurnstileToken(secretKey, token, clientIp) {
  if (!secretKey || !token || token.length > FIELD_LIMITS.turnstileToken) {
    return false;
  }

  // Submit form-encoded verification payload to Cloudflare Turnstile siteverify.
  const formData = new URLSearchParams();
  formData.set("secret", secretKey);
  formData.set("response", token);
  if (clientIp) {
    formData.set("remoteip", clientIp);
  }

  try {
    const verifyRes = await fetch(TURNSTILE_VERIFY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: formData.toString(),
    });
    if (!verifyRes.ok) {
      return false;
    }
    const verdict = await verifyRes.json();
    return Boolean(verdict && verdict.success === true);
  } catch (_err) {
    // Fail closed on network or JSON errors; never bypass anti-bot verification.
    return false;
  }
}

/**
 * Validate that the configured private webhook URL uses HTTPS before forwarding.
 *
 * @param {unknown} rawUrl - Secret URL from env.PRIVATE_WEBHOOK_URL.
 * @returns {string | null} Validated HTTPS URL string, or null if misconfigured.
 */
function validateWebhookUrl(rawUrl) {
  if (typeof rawUrl !== "string" || !rawUrl.trim()) {
    return null;
  }
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === "https:" ? parsed.toString() : null;
  } catch (_err) {
    return null;
  }
}

export default {
  /**
   * Primary Cloudflare Worker fetch handler for Team Kiiplo private volunteer intake.
   *
   * @param {Request} request - Incoming HTTP request from the static site.
   * @param {Record<string, string>} env - Worker secrets (ALLOWED_ORIGIN, TURNSTILE_SECRET_KEY, PRIVATE_WEBHOOK_URL).
   * @returns {Promise<Response>} Uniform, non-enumerable JSON response.
   */
  async fetch(request, env) {
    // 1. Fail closed immediately if ALLOWED_ORIGIN secret is not configured.
    const allowedOrigin =
      typeof env?.ALLOWED_ORIGIN === "string" ? env.ALLOWED_ORIGIN.trim() : "";
    if (!allowedOrigin || !allowedOrigin.startsWith("https://")) {
      return jsonResponse({ ok: false, error: "Service unavailable" }, 503, null);
    }

    // 2. Enforce strict Origin allowlist match (reject missing or foreign origins).
    const requestOrigin = (request.headers.get("Origin") || "").trim();
    if (!requestOrigin || requestOrigin !== allowedOrigin) {
      return jsonResponse({ ok: false, error: "Forbidden" }, 403, null);
    }

    // 3. Handle CORS preflight cleanly for the exact allowlisted origin only.
    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: buildSecurityHeaders(allowedOrigin),
      });
    }

    // 4. Enforce POST-only intake semantics.
    if (request.method !== "POST") {
      return jsonResponse(
        { ok: false, error: "Method not allowed" },
        405,
        allowedOrigin,
        { Allow: "POST, OPTIONS" }
      );
    }

    // 5. Enforce strict application/json Content-Type to block form-based CSRF.
    const contentType = (request.headers.get("Content-Type") || "").toLowerCase();
    if (!contentType.startsWith("application/json")) {
      return jsonResponse({ ok: false, error: "Unsupported media type" }, 415, allowedOrigin);
    }

    // 6. Apply in-isolate burst rate limiting keyed by Cloudflare's verified client IP.
    const clientIp = (request.headers.get("CF-Connecting-IP") || "").trim();
    const rateVerdict = checkIsolateRateLimit(clientIp, Date.now());
    if (!rateVerdict.allowed) {
      return jsonResponse(
        { ok: false, error: "Too many requests" },
        429,
        allowedOrigin,
        { "Retry-After": String(rateVerdict.retryAfterSec) }
      );
    }

    // 7. Enforce hard 4096-byte payload ceiling (HTTP 413 Payload Too Large).
    const bodyResult = await readBoundedBody(request);
    if (bodyResult.tooLarge) {
      return jsonResponse({ ok: false, error: "Payload too large" }, 413, allowedOrigin);
    }

    // 8. Parse JSON payload safely and require a plain JSON object.
    let payload;
    try {
      payload = JSON.parse(bodyResult.text);
    } catch (_err) {
      return jsonResponse({ ok: false, error: "Invalid request" }, 400, allowedOrigin);
    }
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      return jsonResponse({ ok: false, error: "Invalid request" }, 400, allowedOrigin);
    }

    // 9. Silent fake-200 honeypot trap: bots that fill hidden fields learn nothing.
    const honeypot = sanitizeSingleLine(payload.website ?? payload.hp ?? "", 256);
    if (honeypot.length > 0) {
      return jsonResponse({ ok: true }, 200, allowedOrigin);
    }

    // 10. Minimum form-fill elapsed time check (>= 2500 ms); silently drop bot speed-runs.
    const elapsedMs = Number(payload.elapsedMs);
    if (!Number.isFinite(elapsedMs) || elapsedMs < MIN_ELAPSED_MS) {
      return jsonResponse({ ok: true }, 200, allowedOrigin);
    }

    // 11. Verify Cloudflare Turnstile token server-side before trusting any user field.
    const turnstileSecret =
      typeof env?.TURNSTILE_SECRET_KEY === "string" ? env.TURNSTILE_SECRET_KEY.trim() : "";
    const webhookUrl = validateWebhookUrl(env?.PRIVATE_WEBHOOK_URL);
    if (!turnstileSecret || !webhookUrl) {
      return jsonResponse({ ok: false, error: "Service unavailable" }, 503, allowedOrigin);
    }

    const turnstileToken = sanitizeSingleLine(
      payload.turnstileToken ?? payload["cf-turnstile-response"] ?? "",
      FIELD_LIMITS.turnstileToken
    );
    const turnstileOk = await verifyTurnstileToken(turnstileSecret, turnstileToken, clientIp);
    if (!turnstileOk) {
      return jsonResponse({ ok: false, error: "Verification failed" }, 403, allowedOrigin);
    }

    // 12. Strictly validate and sanitize all intake fields (strip CR/LF/control chars).
    //     Email, phone, and name are optional so visitors can send anonymous fan mail.
    const rawName = sanitizeSingleLine(payload.name, FIELD_LIMITS.name);
    const name = rawName || "Anonymous Fan";
    const rawInterest = sanitizeSingleLine(payload.interest, FIELD_LIMITS.interest);
    const interest = ALLOWED_INTERESTS.has(rawInterest) ? rawInterest : "General Message";
    const rawEmail = sanitizeSingleLine(payload.email, FIELD_LIMITS.email);
    const rawPhone = sanitizeSingleLine(payload.phone, FIELD_LIMITS.phone);
    const phone = sanitizePhone(rawPhone);
    const message = sanitizeSingleLine(payload.message, FIELD_LIMITS.message);

    // Require a non-empty message/fan mail note; validate email/phone only if provided.
    if (!message) {
      return jsonResponse({ ok: false, error: "Invalid request" }, 400, allowedOrigin);
    }
    if (rawEmail && !isPlausibleEmail(rawEmail)) {
      return jsonResponse({ ok: false, error: "Invalid request" }, 400, allowedOrigin);
    }
    if (rawPhone && phone.replace(/\D/g, "").length < 7) {
      return jsonResponse({ ok: false, error: "Invalid request" }, 400, allowedOrigin);
    }

    // 13. Forward sanitized intake directly to the opaque private HTTPS webhook secret.
    //     Zero data is stored in Cloudflare KV, R2, D1, logs, or GitHub.
    const relayPayload = {
      source: "team-kiiplo-volunteer-intake",
      receivedAtUtc: new Date().toISOString(),
      name,
      interest,
      email: rawEmail || "Not provided",
      phone,
      message,
    };

    try {
      const upstream = await fetch(webhookUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "User-Agent": "TeamKiiplo-IntakeRelay/1.0",
        },
        body: JSON.stringify(relayPayload),
      });

      if (!upstream.ok) {
        return jsonResponse({ ok: false, error: "Relay unavailable" }, 502, allowedOrigin);
      }
    } catch (_err) {
      return jsonResponse({ ok: false, error: "Relay unavailable" }, 502, allowedOrigin);
    }

    // 14. Return uniform, non-enumerable success JSON with zero internal metadata.
    return jsonResponse({ ok: true }, 200, allowedOrigin);
  },
};
