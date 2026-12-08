<!--
PROGRAM / FILE: docs/SECURITY_AND_DNS_HARDENING.md
PROGRAMMER:     Principal Security & DNS Architect — Team Kiiplo Volunteer Services & HR Division
LAST MODIFIED:  2026-12-08
PURPOSE:        Pragmatic, senior-engineer security, Zero-PII contact intake, free DDoS/WAF,
                DNS hardening (DNSSEC/CAA/SPF/DKIM/DMARC), browser CSP, and open-source
                YARA/CI security playbook for the Team Kiiplo static GitHub Pages site.
-->

# Team Kiiplo — Security & DNS Hardening Playbook

**Target Architecture:** Free Static GitHub Pages (`site/`) + Cloudflare Free Tier Edge  
**Security Posture:** Zero-PII-at-Rest, Strict CSP, Zero Inline JS, DNSSEC + DMARC `p=reject`, YARA CI Gate  
**Golden Rule Check:** This playbook secures the infrastructure that showcases what a Kiiplo *can do* — a Kiiplo remains a Kiiplo.

---

## 1. Zero-PII-at-Rest Contact Intake Architecture

### The Core Guarantee

Visitors must be able to share their email address or phone number when volunteering or contacting HR **without that PII ever touching GitHub, the static site bundle, cookies, or `localStorage`**.

```text
[Visitor Browser]
      │
      │  HTTPS (TLS 1.3 POST) + Cloudflare Turnstile Token
      │  (Zero PII written to localStorage, cookies, or Git)
      ▼
[Pluggable Edge Form Relay — Endpoint: TBD]
  • Option A: Cloudflare Worker + Turnstile + Email Routing
  • Option B: Formspree / Web3Forms Free Tier
      │
      │  Encrypted Forward (TLS)
      ▼
[Private Team Kiiplo HR Inbox — Address: TBD]
```

### Pluggable Relay Options (Currently `TBD`)

Until Ethan configures the live endpoint, the static site displays explicit **`TBD`** placeholders and never transmits visitor data anywhere. When ready to go live, choose one of these zero-server, free-tier options:

#### Option A (Recommended): Cloudflare Workers + Turnstile + Encrypted Email Forward
1. **Bot Protection:** Create a free **Cloudflare Turnstile** widget (Managed or Invisible mode) bound to the Team Kiiplo domain (`TBD`).
2. **Edge Worker:** Deploy a minimal Cloudflare Worker (100,000 free requests/day) that:
   - Accepts `POST` requests only from the exact Team Kiiplo `Origin` header (strict CORS).
   - Verifies the Turnstile token server-side against Cloudflare's `siteverify` API.
   - Validates payload size (< 4 KB) and field lengths (rejecting unexpected fields).
   - Forwards the message directly to the private HR inbox (`TBD`) via Cloudflare Email Routing or a transactional mail API — storing **zero** records in KV, D1, or logs.
3. **Rate Limiting:** Attach a Cloudflare WAF Rate Limiting rule to the Worker route (see Section 2).

#### Option B (Zero-Code Alternative): Formspree or Web3Forms
1. Provision a free Formspree or Web3Forms endpoint routed to the private HR inbox (`TBD`).
2. Enable built-in honeypot + domain restriction + Turnstile/spam filtering in the provider dashboard.
3. Configure the static site's contact form `action` attribute and update CSP `connect-src` / `form-action` to allow **only** that exact endpoint URL.

### Client-Side Privacy Invariants
- Never save visitor email, phone, or message text in `localStorage`, `sessionStorage`, `IndexedDB`, or cookies.
- Never load third-party analytics, ad pixels, or external CDN scripts.
- Clear sensitive form inputs on reset and after confirmed submission.

---

## 2. Free DDoS Protection & Edge WAF (Cloudflare Free Tier + GitHub Pages)

GitHub Pages already serves static files from Fastly's CDN, and placing **Cloudflare Free Tier** in front of a custom domain (`TBD`) adds full L3/L4/L7 DDoS mitigation, strict TLS 1.3 enforcement, Bot Fight Mode, and edge response headers at **$0/month**.

### Step-by-Step Deployment

1. **Onboard Custom Domain (`TBD`) to Cloudflare Free Tier:**
   - Add your domain in Cloudflare and update nameservers at your registrar.
   - Create the GitHub Pages DNS records (Section 3).
   - **Important:** Temporarily leave records set to `DNS Only` (grey cloud) while GitHub Pages issues its initial Let's Encrypt certificate and **Enforce HTTPS** turns green. Once green, switch records to `Proxied` (orange cloud).

2. **TLS & Transport Security (`SSL/TLS` -> `Overview` & `Edge Certificates`):**
   - **Encryption Mode:** `Full (Strict)` (validates GitHub Pages' real TLS certificate end-to-end; never use `Flexible`).
   - **Always Use HTTPS:** `ON`
   - **Minimum TLS Version:** `TLS 1.2` (with **TLS 1.3** `ON`).
   - **Automatic HTTPS Rewrites:** `ON`
   - **HSTS (`Strict-Transport-Security`):** Enable after confirming HTTPS works across the apex and `www`:
     - `Max-Age`: `12 months (31536000)`
     - `Include subdomains`: `ON`
     - `Preload`: `ON` (optional once permanent)
     - `No-Sniff Header`: `ON`

3. **DDoS & Bot Protection (`Security`):**
   - **L3/L4/L7 DDoS Protection:** Active automatically and unmetered on Cloudflare Free Tier.
   - **Bot Fight Mode:** `ON` (`Security -> Bots`) to challenge automated scrapers and form-abuse scripts.
   - **Emergency Toggle:** Keep **Under Attack Mode** in mind only during active L7 floods.

4. **WAF & Contact Endpoint Rate Limiting (`Security -> WAF`):**
   - **Rate Limiting Rule (Free Tier includes 1 rule):**
     - **Match:** `URI Path` equals `/api/contact` (or your Worker relay path) AND `Request Method` equals `POST`.
     - **Threshold:** `5 requests` per `10 minutes` per IP.
     - **Action:** `Block` for `10 minutes`.
   - **Custom WAF Rule (Static Site Hygiene):**
     - Block non-GET/HEAD/OPTIONS methods on static GitHub Pages routes (`site/` only needs `GET`, `HEAD`, `OPTIONS`).

---

## 3. DNS Hardening Blueprint

> **Syntax Note:** `example.com` below is an RFC 2606 documentation placeholder. Replace `example.com` and `TBD` values with your verified domain and accounts when deploying.

### 3.1 GitHub Pages Apex & `www` Records

```dns
; GitHub Pages IPv4 A records (apex domain)
@       IN  A      185.199.108.153
@       IN  A      185.199.109.153
@       IN  A      185.199.110.153
@       IN  A      185.199.111.153

; GitHub Pages IPv6 AAAA records (apex domain)
@       IN  AAAA   2606:50c0:8000::153
@       IN  AAAA   2606:50c0:8001::153
@       IN  AAAA   2606:50c0:8002::153
@       IN  AAAA   2606:50c0:8003::153

; www subdomain pointing to GitHub Pages org/user host
www     IN  CNAME  TBD.github.io.
```

### 3.2 DNSSEC (Cryptographic DNS Integrity)

1. In Cloudflare: **DNS -> Settings -> Enable DNSSEC**.
2. Copy the generated **DS Record** values:
   - `Key Tag`
   - `Algorithm`: `13` (`ECDSAP256SHA256`)
   - `Digest Type`: `2` (`SHA-256`)
   - `Digest`: `<hex string>`
3. Paste the DS record into your domain registrar's DNSSEC panel and verify propagation with `dig +dnssec example.com`.

### 3.3 CAA Records (Certificate Authority Authorization)

Restrict which Certificate Authorities are allowed to mint TLS certificates for the Team Kiiplo domain:

```dns
; Allow Let's Encrypt (GitHub Pages) and Google Trust Services (Cloudflare Universal SSL)
@       IN  CAA    0 issue "letsencrypt.org"
@       IN  CAA    0 issue "pki.goog"
@       IN  CAA    0 issuewild "pki.goog"
; Incident reporting URI — replace TBD with your verified security reporting URI
@       IN  CAA    0 iodef "TBD"
```

### 3.4 Anti-Spoofing Email DNS (`SPF`, `DKIM`, `DMARC` with `p=reject`)

Even before Team Kiiplo sends official email, publishing strict anti-spoofing records prevents attackers from impersonating the domain.

#### Phase 1 — Static-Only Domain (Before Email Provider Is Configured)

```dns
; SPF: Explicitly authorize NO mail servers to send on behalf of this domain
@               IN  TXT  "v=spf1 -all"

; DKIM: Wildcard empty public key revokes all unauthorized DKIM selectors
*._domainkey    IN  TXT  "v=DKIM1; p="

; DMARC: Reject all unauthenticated mail for apex and all subdomains
; Note: Add rua=mailto:<verified-dmarc-inbox> once official inbox is finalized (currently TBD)
_dmarc          IN  TXT  "v=DMARC1; p=reject; sp=reject; adkim=s; aspf=s; pct=100"
```

#### Phase 2 — After Official Email Provider Is Provisioned (`TBD`)

1. Update **SPF** to include only your verified provider's mechanism while keeping hard-fail (`-all`), e.g.:
   `"v=spf1 include:_spf.TBD-provider.example.com -all"`
2. Publish the provider's **2048-bit DKIM** `TXT` or `CNAME` selector records (`selector1._domainkey`, `selector2._domainkey`).
3. Keep **DMARC** locked at `p=reject; sp=reject; adkim=s; aspf=s; pct=100` and attach your verified aggregate report (`rua`) destination.

---

## 4. Browser Security Headers & Content Security Policy (CSP)

### 4.1 Static `<meta>` Baseline (Enforced Directly in `site/index.html`)

Because GitHub Pages does not allow custom HTTP response headers natively, `site/index.html` enforces a strict baseline via `<meta>` tags:

```html
<meta
  http-equiv="Content-Security-Policy"
  content="default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; upgrade-insecure-requests"
>
<meta name="referrer" content="no-referrer">
```

### 4.2 Full Edge HTTP Response Headers (Cloudflare Transform Rules)

Configure a Cloudflare **Rules -> Transform Rules -> Modify Response Header** rule on the Team Kiiplo zone to add headers that `<meta>` tags cannot enforce (such as `frame-ancestors` and `Permissions-Policy`):

| Header | Recommended Value | Purpose |
| --- | --- | --- |
| `Content-Security-Policy` | `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests` | Blocks XSS, clickjacking, and unauthorized external scripts |
| `Referrer-Policy` | `no-referrer` | Prevents URL leakage on outbound social links |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()` | Disables unused browser hardware APIs |
| `X-Content-Type-Options` | `nosniff` | Prevents MIME-type confusion attacks |
| `X-Frame-Options` | `DENY` | Legacy clickjacking defense alongside `frame-ancestors 'none'` |

### 4.3 Frontend Secure Coding Invariants

Every change to `site/` is audited against these strict rules:
- **Zero inline `<script>` blocks** — all JavaScript lives in external same-origin `.js` files loaded with `defer`.
- **Zero inline `on*=` event handlers** — bind listeners cleanly via `addEventListener` in `site/app.js`.
- **Zero third-party CDN scripts or stylesheets** — eliminates supply-chain compromise and third-party tracking.
- **Zero DOM XSS sinks** — never use `innerHTML`, `outerHTML`, `document.write`, `eval(`, or `new Function(`. Build all dynamic DOM nodes with `document.createElement()` and `textContent`.

---

## 5. Open-Source Security Pipeline

Team Kiiplo enforces security automatically using 100% open-source tooling with zero paid dependencies:

### 5.1 YARA Static Threat & Sink Ruleset (`security/kiiplo_security.yar`)

Our custom YARA ruleset scans `site/` for:
1. `Kiiplo_Accidental_Secret_Or_Token` — GitHub PATs, AWS Access Key IDs, and PEM private keys.
2. `Kiiplo_Dangerous_JS_Sink_Or_Obfuscation` — `eval(`, `new Function(`, `document.write(`, `innerHTML`, `outerHTML`, `insertAdjacentHTML(`.
3. `Kiiplo_External_Script_Injection` — unauthorized external `<script src="http://...">` or `<script src="https://...">` tags.
4. `Kiiplo_Cryptominer_Or_WebShell_Indicators` — browser cryptominer and webshell signatures.

**Run locally (Arch Linux):**
```bash
# Install YARA if not already installed
sudo pacman -S yara

# Scan the static website directory
yara -r security/kiiplo_security.yar site/
```

### 5.2 Deterministic Security Audit Script (`scripts/security_audit.py`)

Runs automatically in GitHub Actions (`.github/workflows/validate.yml`) immediately after `scripts/validate_repo.py`:

```bash
python3 scripts/security_audit.py
```

- Verifies `SECURITY.md`, `docs/SECURITY_AND_DNS_HARDENING.md`, and `security/kiiplo_security.yar` exist and are non-empty.
- Audits `site/index.html` for strict CSP `<meta>`, `referrer` `<meta>`, zero inline scripts, zero inline `on*=` handlers, and zero external `<script>`/`<link rel="stylesheet">` tags.
- Audits `site/app.js` for zero dangerous DOM/JS sinks (`innerHTML`, `outerHTML`, `document.write`, `eval(`, `new Function(`).
- Scans the entire repository for accidental secrets or private keys.
- Auto-invokes native `yara` when installed on `PATH`, or seamlessly runs a built-in Python stdlib mirror of the YARA rules when `yara` is absent (such as minimal CI containers).

### 5.3 GitHub Native Security Controls (Free on Public Repositories)

Enable all four settings under **Repository Settings -> Code security and analysis** and **Branches**:
1. **Dependabot alerts & security updates:** Monitors GitHub Actions workflow dependencies.
2. **Secret scanning + Push protection:** Blocks accidental credential pushes before they enter Git history.
3. **Branch protection on `main`:** Require pull requests and require the `Validate Team Kiiplo Repository` status check (`validate_repo.py` + `security_audit.py`) to pass before merge.
4. **Minimal Workflow Permissions:** Keep `permissions: contents: read` in CI workflows (least privilege).
