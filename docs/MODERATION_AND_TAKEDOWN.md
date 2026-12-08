# Team Kiiplo Multilingual Moderation & Takedown Guide

**Last Updated:** 2026-12-07  
**Scope:** Community Wall text moderation, 27-language profanity/safety lexicon, and secret-free moderator takedown operations  
**Moderation Contact:** `TBD`

Team Kiiplo enforces conservative, family-safe text moderation across all major spoken languages while keeping moderator credentials completely out of GitHub.

---

## 1. Open-Source Lexicon Attribution (LDNOOBW, CC-BY-4.0)

Our multilingual profanity lexicon is built deterministically from the open-source **LDNOOBW** (*List of Dirty, Naughty, Obscene, and Otherwise Bad Words*) project:

- **Source:** LDNOOBW (`https://github.com/LDNOOBW/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words`)
- **License:** Creative Commons Attribution 4.0 International (**CC-BY-4.0**)
- **Generator Script:** `scripts/build_moderation_lexicon.py` (Python 3 standard library only)
- **Canonical Artifact:** `data/moderation_lexicon.json`
- **Published Static Mirror:** `site/data/moderation_lexicon.json` (SHA-256 parity verified)

### 27-Language Coverage Breakdown

The build script normalizes, deduplicates, filters out 1-character false-positive tokens, and separates all **27 languages** into two matching strategies alongside a **conservative safety** list (**2,691 total curated terms**):

1. **Word-Boundary Languages (20 languages):** Space- and punctuation-delimited scripts matched on whole-word boundaries to prevent false positives on innocent words.
   - `cs` (Czech), `da` (Danish), `de` (German), `en` (English), `eo` (Esperanto), `es` (Spanish), `fi` (Finnish), `fil` (Filipino), `fr` (French), `hu` (Hungarian), `it` (Italian), `kab` (Kabyle), `nl` (Dutch), `no` (Norwegian), `pl` (Polish), `pt` (Portuguese), `ru` (Russian), `sv` (Swedish), `tlh` (Klingon), `tr` (Turkish)
2. **Substring Languages (7 languages):** Scripts where spaces do not reliably separate words, matched via normalized substring scanning.
   - `ar` (Arabic), `fa` (Persian), `hi` (Hindi), `ja` (Japanese), `ko` (Korean), `th` (Thai), `zh` (Chinese)
3. **Conservative Safety Triggers (68 terms):** Curated scam, spam, phishing, crypto giveaway, and off-platform solicitation phrases (for example: `crypto giveaway`, `free bitcoin`, `whatsapp me`, `telegram me`, `onlyfans`, `casino`, `viagra`, `wallet drainer`).

### Rebuilding the Lexicon Locally

Run the builder script from the repository root whenever refreshing upstream wordlists or adding conservative safety triggers:

```bash
python3 scripts/build_moderation_lexicon.py
```

The script fails closed if any of the 27 language files cannot be downloaded, if any hygiene check detects an accidental email or phone pattern, or if the SHA-256 digest of `data/moderation_lexicon.json` does not match `site/data/moderation_lexicon.json`.

---

## 2. Conservative Text Normalization Pipeline

Every community submission passes through a multi-stage normalization pipeline before lexicon evaluation. The same rules run in the browser (for immediate user feedback) and on the Cloudflare Worker (as the authoritative enforcement gate):

1. **Zero-Width & Control Character Stripping:** Removes invisible Unicode characters (zero-width space, zero-width joiner, soft hyphens, bidi overrides) used to split banned words.
2. **Unicode NFKD Decomposition & Diacritic Folding:** Applies Unicode `NFKD` normalization and strips combining diacritical marks so accented or stylized lookalike letters fold to their base characters.
3. **Leetspeak & Symbol Folding:** Maps common obfuscation characters (`0` to `o`, `1` and `!` to `i`, `3` to `e`, `4` to `a`, `5` and `$` to `s`, `7` to `t`, `8` to `b`) and collapses excessive repeated letters (for example, `heeeello` to `heello`) during secondary evasion scans.
4. **URL, Link & Doxxing Blocking:** Rejects messages containing external URLs (`http://`, `https://`, `www.`, common domain extensions), email addresses, phone numbers, or personal street addresses to prevent spam, phishing, and doxxing.
5. **Dual-Mode Lexicon Evaluation:**
   - Evaluates `word_boundary_languages` with boundary-aware matching.
   - Evaluates `substring_languages` and `conservative_safety` with normalized substring matching.
   - Rejects the submission cleanly with a generic, polite moderation notice (never echoing back the matched profanity).

---

## 3. Deploying `security/cloudflare-worker-community-wall.js` (Zero Secrets in GitHub)

### Security Invariant

The takedown password (`MODERATOR_PASSWORD`) **must NEVER exist in GitHub**, commit history, pull requests, `wrangler.toml`, or any file inside `site/`. It lives exclusively inside Cloudflare's encrypted Worker Secrets store.

### Step-by-Step Deployment

#### Step 1: Install and Authenticate Wrangler

```bash
npm install -g wrangler
wrangler login
```

Verify your active Cloudflare account:

```bash
wrangler whoami
```

#### Step 2: Create the Community Wall KV Namespace

Create a dedicated Cloudflare KV namespace to persist approved community wall messages and takedown state:

```bash
wrangler kv namespace create COMMUNITY_WALL_KV
```

Note the returned `id` value from the terminal output.

#### Step 3: Create a Local, Git-Ignored `wrangler.toml`

Keep your deployment `wrangler.toml` outside version control (or ensure any local copy with account/KV IDs is never committed). Example configuration:

```toml
name = "team-kiiplo-community-wall"
main = "security/cloudflare-worker-community-wall.js"
compatibility_date = "2026-12-01"

[vars]
ALLOWED_ORIGIN = "https://teamkiiplo.github.io"

[[kv_namespaces]]
binding = "COMMUNITY_WALL_KV"
id = "<YOUR_KV_NAMESPACE_ID>"
```

#### Step 4: Set `MODERATOR_PASSWORD` as an Encrypted Cloudflare Secret

Generate a strong, unique passphrase locally (at least 24 random characters) and store it directly in Cloudflare's encrypted secret vault:

```bash
wrangler secret put MODERATOR_PASSWORD
```

When prompted, paste the passphrase and press Enter. Wrangler encrypts and uploads the secret directly to Cloudflare without writing it to disk or Git.

Verify the secret name is registered (Cloudflare never prints secret values):

```bash
wrangler secret list
```

#### Step 5: Deploy the Worker

```bash
wrangler deploy
```

Confirm the Worker responds over HTTPS from `https://teamkiiplo.github.io` and that unauthorized takedown attempts return HTTP `401` or `403`.

---

## 4. Moderator Takedown & Password Rotation Procedure

1. **Immediate Takedown:** Authorized moderators submit the target post ID and the `MODERATOR_PASSWORD` over HTTPS to the Worker's takedown endpoint (using a request header or POST body, never a URL query string).
2. **Constant-Time Verification:** The Worker verifies the submitted password against `env.MODERATOR_PASSWORD` using constant-time comparison before deleting the entry from `COMMUNITY_WALL_KV`.
3. **Zero-PII Audit Trail:** Takedown actions record only the post ID, timestamp, and reason code. No visitor IP addresses, emails, or moderator passwords are logged.
4. **Password Rotation:** Rotate `MODERATOR_PASSWORD` immediately if a moderator steps down or if exposure is suspected:

```bash
wrangler secret put MODERATOR_PASSWORD
```

The new secret takes effect immediately across all Cloudflare edge locations with zero repository edits required.
