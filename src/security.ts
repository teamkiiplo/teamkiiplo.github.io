/**
 * ============================================================================
 * PROGRAM / FILE: src/security.ts
 * PROGRAMMER:     Team Kiiplo Frontend & Tactile UI Architecture (TWU LLC)
 * LAST MODIFIED:  2026-12-08
 * PURPOSE:        Strict client-side security, URL allowlist sanitization,
 *                 zero-DOM-XSS helpers, Golden Rule input guardrails, and
 *                 safe non-PII localStorage preference accessors.
 * ============================================================================
 */

// ----------------------------------------------------------------------------
// 1. Security Constants & Strict Allowlists
// ----------------------------------------------------------------------------

/**
 * Strict allowlist of non-PII localStorage keys permitted by Team Kiiplo.
 * Email addresses, phone numbers, names, and form drafts are NEVER persisted.
 */
const ALLOWED_STORAGE_KEYS: ReadonlySet<string> = new Set([
  "kiiplo-theme",
  "kiiplo-tab",
]);

/**
 * Verified HTTPS origins permitted for outbound links rendered from catalog data.
 * Any unrecognized scheme (javascript:, data:, vbscript:) is rejected immediately.
 */
const TRUSTED_EXTERNAL_HOSTS: ReadonlySet<string> = new Set([
  "github.com",
  "www.instagram.com",
  "instagram.com",
  "www.threads.com",
  "threads.com",
  "www.youtube.com",
  "youtube.com",
  "www.tiktok.com",
  "tiktok.com",
]);

/**
 * Base GitHub blob URL used to open official Team Kiiplo HR documents safely.
 */
const GITHUB_BLOB_BASE =
  "https://github.com/teamkiiplo/teamkiiplo.github.io/blob/main/";

/**
 * Intake relay endpoint. Remains "TBD" until the Cloudflare Worker is deployed.
 * When "TBD", the form operates in safe local-preview mode with zero network egress.
 */
const INTAKE_ENDPOINT: string = "TBD";

// ----------------------------------------------------------------------------
// 2. URL & Asset Path Validation Helpers
// ----------------------------------------------------------------------------

/**
 * Validate an external URL against HTTPS-only protocol and trusted hosts.
 * Returns a normalized href string when valid, or null if blocked or "TBD".
 */
function sanitizeExternalUrl(rawUrl: string | undefined): string | null {
  // Reject missing, empty, or placeholder TBD entries immediately.
  if (!rawUrl || rawUrl.trim() === "" || rawUrl.trim().toUpperCase() === "TBD") {
    return null;
  }

  try {
    const parsed = new URL(rawUrl.trim());
    // Enforce strict HTTPS protocol to block javascript:, data:, or http: downgrades.
    if (parsed.protocol !== "https:") {
      return null;
    }
    // Confirm the destination hostname is on our verified community allowlist.
    if (!TRUSTED_EXTERNAL_HOSTS.has(parsed.hostname.toLowerCase())) {
      return null;
    }
    return parsed.toString();
  } catch {
    // Malformed URLs fail closed and are never rendered as clickable links.
    return null;
  }
}

/**
 * Validate a relative local image path so gallery images only load from ./assets/.
 * Blocks path traversal sequences ("..") and external schemes.
 */
function sanitizeLocalAssetPath(rawPath: string): string {
  const trimmed = rawPath.trim();
  const safePattern = /^\.\/assets\/[a-zA-Z0-9._-]+\.(jpg|jpeg|png|webp|svg)$/;
  if (!safePattern.test(trimmed) || trimmed.includes("..")) {
    // Fallback to the community placeholder SVG if a catalog entry is malformed.
    return "./assets/kiiplo-06-your-discovery-here.svg";
  }
  return trimmed;
}

/**
 * Build a verified GitHub blob link for an HR Markdown file inside hr/.
 * Rejects any path outside hr/ or containing directory traversal tokens.
 */
function buildSafeHrDocUrl(relativePath: string): string | null {
  const trimmed = relativePath.trim();
  const safeHrPattern = /^hr\/[a-zA-Z0-9_/-]+\.md$/;
  if (!safeHrPattern.test(trimmed) || trimmed.includes("..")) {
    return null;
  }
  return GITHUB_BLOB_BASE + trimmed;
}

// ----------------------------------------------------------------------------
// 3. Safe Non-PII Storage Wrappers
// ----------------------------------------------------------------------------

/**
 * Read a strictly allowlisted UI preference key from localStorage.
 * Returns null if the key is not allowlisted or storage is unavailable.
 */
function readSafePreference(key: string): string | null {
  // Enforce the strict non-PII key allowlist before touching browser storage.
  if (!ALLOWED_STORAGE_KEYS.has(key)) {
    return null;
  }
  try {
    return window.localStorage.getItem(key);
  } catch {
    // Private browsing or disabled storage fails gracefully without errors.
    return null;
  }
}

/**
 * Persist a strictly allowlisted UI preference key to localStorage.
 * Silently refuses any non-allowlisted key to guarantee zero PII at rest.
 */
function writeSafePreference(key: string, value: string): void {
  // Block any attempt to store user data outside kiiplo-theme and kiiplo-tab.
  if (!ALLOWED_STORAGE_KEYS.has(key)) {
    return;
  }
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore quota or privacy-mode storage errors safely.
  }
}

// ----------------------------------------------------------------------------
// 4. Text Sanitization & Golden Rule Content Checkers
// ----------------------------------------------------------------------------

/**
 * Normalize single-line user input by trimming whitespace and bounding length.
 * Safe for textContent rendering and Markdown card generation.
 */
function cleanInputText(raw: string, maxLength: number): string {
  return raw.replace(/[\r\n\t]+/g, " ").replace(/\s{2,}/g, " ").trim().slice(0, maxLength);
}

/**
 * Normalize multi-line user input while preventing runaway payloads.
 */
function cleanMultilineText(raw: string, maxLength: number): string {
  return raw.replace(/\r\n/g, "\n").trim().slice(0, maxLength);
}

/**
 * Check whether a discovery draft playfully violates the Golden Rule by trying
 * to define what a Kiiplo *is* instead of describing what a Kiiplo *can do*.
 */
function checkGoldenRuleWarning(title: string, actionText: string): string | null {
  const combined = `${title} ${actionText}`.toLowerCase();
  // Detect common phrases that attempt to classify or define a Kiiplo's identity.
  const definitionPattern =
    /\b(it is actually|kiiplo is a (?:knife|spoon|fork|spatula|tool|opener|scraper|clip|gadget|device|plastic|metal)|it's just a)\b/i;

  if (definitionPattern.test(combined)) {
    return "HR Gentle Reminder: A Kiiplo is a Kiiplo! Describe what it CAN DO rather than defining what it is.";
  }
  return null;
}

/**
 * Basic structural check for contact email formatting before ephemeral submission.
 */
function isPlausibleEmail(email: string): boolean {
  // Simple, ReDoS-safe pattern checking standard email address structure.
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

// ----------------------------------------------------------------------------
// 5. Pure DOM Element Builder (Zero innerHTML / Zero DOM XSS)
// ----------------------------------------------------------------------------

/**
 * Create a DOM element with optional class name and textContent safely.
 * Never touches innerHTML, outerHTML, or inline event attributes.
 */
function createEl<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (className) {
    el.className = className;
  }
  if (text !== undefined) {
    el.textContent = text;
  }
  return el;
}
