<!--
PROGRAM / FILE: docs/NATO_GRADE_THREAT_MODEL_AND_DNS.md
PROGRAMMER:     DNS & Threat-Model Defense Architect — Team Kiiplo Volunteer Services & HR Division
LAST MODIFIED:  2026-12-08
PURPOSE:        NATO-grade adversarial threat model (STRIDE matrix), zero-account-exposure
                anti-spam relay architecture, hardened DNS/registrar blueprint (DNSSEC, CAA,
                Null MX, SPF, DMARC, MTA-STS, TLS-RPT, GitHub TXT verification, Cloudflare
                Free Edge Shield), and GitHub supply-chain hardening playbook for Team Kiiplo.
-->

# Team Kiiplo — NATO-Grade Threat Model & DNS Defense Playbook

**Division:** Team Kiiplo — Volunteer Services & Human Resources  
**Honoring:** CEO **Prof. Eaplo** (`eaplo.engineering`) and the global Kiiplo community  
**Golden Rule:** **A Kiiplo is a Kiiplo.** This playbook defends the community infrastructure that showcases what a Kiiplo *can do*, without ever altering the mission or exposing volunteer data.  
**Cost Posture:** 100% Open-Source & Free / Low-Cost (GitHub Pages + Cloudflare Free Tier + Standard Library Verification)

---

## 1. Adversarial Threat Model (STRIDE Matrix)

This threat model assumes motivated bad actors will actively attempt to spam, spoof, hijack DNS, tamper with static assets, or abuse contact pathways. Every mitigation below is practical, free or low-cost, and verifiable in CI.

| Threat Scenario | STRIDE Category | Attack Vector | Primary Defense in Depth | Verification Gate |
| :--- | :--- | :--- | :--- | :--- |
| **Volumetric DDoS (L3/L4/L7)** | Denial of Service | Botnet floods targeting origin or static site routes to exhaust bandwidth or take the portal offline. | **Cloudflare Free Tier** unmetered L3/L4/L7 DDoS absorption + GitHub Pages Fastly CDN + **Bot Fight Mode** + **Under Attack Mode** toggle + HTTP method allowlist (`GET`, `HEAD`, `OPTIONS`). | `scripts/dns_security_check.py <domain>` |
| **Contact-Form Spam Bombing** | Denial of Service / Tampering | Automated scripts flood the intake form to bury Ethan's inbox or trigger mail-provider rate bans. | **Zero-Account-Exposure Relay**: Cloudflare Turnstile server-side `siteverify` + strict `Origin` check + Cloudflare WAF Rate Limiting (`5 req / 10 min / IP`) + 4 KB payload cap + honeypot trap + instant Worker kill-switch. | Cloudflare WAF logs & Worker tests |
| **Account & Email Enumeration** | Information Disclosure | Scrapers harvest email addresses, phone numbers, or admin handles from HTML, JS, JSON, DNS, or Git history. | **Zero PII in Repo & DNS**: zero emails, zero phone numbers, and zero personal handles in `site/`, `data/`, `docs/`, or DNS TXT records; `TBD` hygiene enforced in CI; opaque Worker secret holds destination address off-repo. | `scripts/validate_repo.py` |
| **DNS Cache Poisoning** | Spoofing / Tampering | Attacker injects forged DNS responses into recursive resolvers to redirect visitors to a malicious phishing clone. | **DNSSEC** signed zone on Cloudflare + **DS record** published at the domain registrar, establishing an end-to-end cryptographic chain of trust from the root zone. | `scripts/dns_security_check.py <domain>` |
| **Registrar Hijacking** | Elevation of Privilege / Spoofing | Attacker compromises registrar credentials via phishing or SIM-swap to transfer the domain or repoint nameservers. | **Registrar Transfer Lock** (`clientTransferProhibited`, `clientUpdateProhibited`, `clientDeleteProhibited`) + **FIDO2 / YubiKey Hardware 2FA** (zero SMS 2FA) on Registrar, Cloudflare, and GitHub. | Quarterly registrar lock & 2FA audit |
| **Dangling-DNS Subdomain Takeover** | Spoofing / Tampering | Unclaimed GitHub Pages custom domain or stale CNAME lets an attacker bind their own GitHub repository to the Team Kiiplo domain. | **GitHub Pages Custom Domain TXT Verification** (`_github-pages-challenge-<org>`) + immediate removal of unused CNAME/A records before retiring any host. | GitHub Pages Verified Domains panel |
| **GitHub Actions Supply-Chain Tampering** | Tampering / Elevation of Privilege | Compromised action, malicious PR, or leaked token injects backdoored JavaScript into `site/` during deployment. | Branch protection on `main`, **signed commits (`git commit -S`)**, minimal workflow `permissions: contents: read`, SHA-pinned Actions, **Dependabot**, **Secret Scanning + Push Protection**, and CI **YARA** gate. | `.github/workflows/validate.yml` + `scripts/security_audit.py` |
| **CDN / MITM Asset Tampering** | Tampering | Compromised edge cache, proxy, or MITM modifies `styles.css` or `app.js` in transit to inject malicious scripts. | **SHA-384 Subresource Integrity (SRI)** hashes on local/external assets + **Full (Strict) TLS 1.3** + **HSTS Preload** + strict **Content-Security-Policy (CSP)** with zero inline JS. | `scripts/security_audit.py` + `scripts/dns_security_check.py` |

---

## 2. Zero-Account-Exposure Anti-Spam Architecture

Even under a sustained, coordinated spam attack, an adversary **cannot** directly email, call, or flood Ethan's personal or business inbox because the destination address never exists anywhere an attacker can read or reach.

```text
[Visitor Browser]
      |
      |  1. Solves invisible/managed Cloudflare Turnstile challenge
      |  2. HTTPS TLS 1.3 POST (JSON < 4 KB) -> https://<relay-endpoint-TBD>
      v
[Cloudflare Edge WAF + Rate Limiter]
      |  - Blocks > 5 POSTs / 10 min / IP
      |  - Drops non-POST methods and malformed Content-Type
      v
[Cloudflare Worker Relay (Stateless, Zero Storage)]
      |  - Enforces exact Origin header === https://<official-domain-TBD>
      |  - Verifies Turnstile token via Cloudflare siteverify API
      |  - Rejects hidden honeypot field if populated
      |  - Validates strict field allowlist & max character lengths
      |  - Reads destination inbox ONLY from encrypted Worker Secret
      |    (`wrangler secret put HR_DESTINATION_INBOX`) — never in Git!
      v
[Private HR Inbox (Opaque, Unlisted, Rotatable in 10 Seconds)]
```

### Why Attackers Cannot Break Through

1. **Zero Public Contact Surface:** No email address, phone number, or mail server IP exists in `site/index.html`, `site/app.js`, `data/kiiplo_catalog.json`, `site/.well-known/security.txt`, or DNS records. Scrapers find only `TBD` or the public relay route.
2. **Cryptographic Bot Gate (Turnstile):** Every submission must present a fresh, single-use Cloudflare Turnstile token verified server-side by the Worker before any forwarding occurs.
3. **Strict Origin Lock:** The Worker rejects any `POST` whose `Origin` header does not exactly match the canonical Team Kiiplo HTTPS origin, blocking cross-site replay and direct curl scripts from arbitrary origins.
4. **Edge Rate Limiting:** Cloudflare Free Tier's WAF Rate Limiting rule caps submissions per IP (`5 requests / 10 minutes`), dropping floods at the edge before Worker CPU is even billed.
5. **Opaque Secret Relay & Instant Kill-Switch:** The private inbox lives exclusively inside an encrypted Cloudflare Worker Secret. If an endpoint is ever targeted by a persistent spam campaign, Ethan can pause the route or rotate the destination secret in seconds without touching Git or exposing any personal account.
6. **Zero Data at Rest:** The Worker writes nothing to KV, D1, R2, or persistent logs — honoring Team Kiiplo's Zero-PII-at-Rest guarantee.

---

## 3. Hardened DNS & Registrar Blueprint

> **Hygiene Note:** All examples below use RFC 2606 documentation domains (`example.org`) and explicit `TBD` placeholders. Zero real or unverified email addresses or phone numbers appear anywhere in this blueprint.

### 3.1 Registrar Lock & Hardware 2FA (Zero SMS 2FA)

Apply these controls on **all three** critical control planes: **Domain Registrar**, **Cloudflare**, and **GitHub**:

- **Hardware Security Keys Only (FIDO2 / WebAuthn / YubiKey):** Register at least **two** physical FIDO2 keys (one primary, one stored offline in a secure location).
- **Zero SMS 2FA:** Explicitly disable SMS and voice-call 2FA on every account to eliminate SIM-swap and SS7 hijacking risk.
- **Registrar Domain Locks:** Enable `clientTransferProhibited`, `clientUpdateProhibited`, and `clientDeleteProhibited` (Registrar Lock / Domain Transfer Lock).
- **WHOIS / RDAP Privacy:** Enable registrar privacy redaction so personal name, street address, phone, and email are never published in public WHOIS/RDAP lookups.
- **Offline Recovery Codes:** Print backup recovery codes on paper and store them offline; never commit them to Git or cloud notes.

### 3.2 DNSSEC (Cryptographic DNS Integrity)

1. In Cloudflare: navigate to **DNS -> Settings -> DNSSEC** and click **Enable DNSSEC**.
2. Copy the generated **DS Record** values (`Key Tag`, `Algorithm 13 / ECDSAP256SHA256`, `Digest Type 2 / SHA-256`, `Digest`).
3. Paste the exact DS Record into your Domain Registrar's DNSSEC panel.
4. Verify end-to-end validation with `python3 scripts/dns_security_check.py <domain>` (confirms `DNSKEY` and `DS` presence).

### 3.3 CAA (Certificate Authority Authorization)

Restrict which Certificate Authorities are allowed to issue TLS certificates for the Team Kiiplo domain, and **explicitly block unauthorized wildcard certificates**:

```dns
; Allow Let's Encrypt (GitHub Pages / Cloudflare) and Google Trust Services (Cloudflare Universal SSL)
example.org.    IN  CAA   0 issue "letsencrypt.org"
example.org.    IN  CAA   0 issue "pki.goog"

; Explicitly forbid wildcard certificate issuance across all CAs
example.org.    IN  CAA   0 issuewild ";"
```

> **Note:** If you later enable a Cloudflare Advanced Certificate that requires wildcard issuance, replace `0 issuewild ";"` only with the specific issuing CA (for example, `0 issuewild "pki.goog"`). Keep `0 issuewild ";"` as the hardened default whenever wildcards are not required.

### 3.4 Anti-Spoofing Email DNS (Web-Only Domain Lockdown)

For a static web-only domain that does not send or receive direct SMTP mail, lock down all five email-authentication layers so attackers cannot spoof Team Kiiplo or CEO Prof. Eaplo:

```dns
; 1. Null MX (RFC 7505) — explicitly declares this domain accepts ZERO inbound email
example.org.              IN  MX    0 .

; 2. SPF Hard-Fail — explicitly authorizes ZERO servers to send mail as this domain
example.org.              IN  TXT   "v=spf1 -all"

; 3. DMARC Strict Reject — reject 100% of spoofed mail on apex AND all subdomains
_dmarc.example.org.       IN  TXT   "v=DMARC1; p=reject; sp=reject; adkim=s; aspf=s; pct=100"

; 4. MTA-STS (RFC 8461) — advertise strict TLS enforcement policy for any mail transport
_mta-sts.example.org.     IN  TXT   "v=STSv1; id=202612080001"

; 5. TLS-RPT (RFC 8460) — publish TLS reporting endpoint once configured (replace TBD with HTTPS collector URL)
_smtp._tls.example.org.   IN  TXT   "v=TLSRPTv1; rua=https://TBD"
```

When MTA-STS is active, host the policy file at `https://mta-sts.<domain>/.well-known/mta-sts.txt`:

```text
version: STSv1
mode: enforce
max_age: 604800
```

> **If official Team Kiiplo email is activated later:** Replace Null MX (`0 .`) with the verified mail provider's MX records, update SPF to include only that provider's verified `include:` mechanism ending in `-all`, publish the provider's 2048-bit DKIM keys, keep DMARC at `p=reject; sp=reject; adkim=s; aspf=s; pct=100`, and add the verified `mx:` lines to the MTA-STS policy file.

### 3.5 GitHub Pages Custom Domain TXT Verification

Before pointing apex `A`/`AAAA` or `www` `CNAME` records at GitHub Pages, verify domain ownership in **GitHub Account/Organization Settings -> Pages -> Verified domains**:

```dns
; Blocks dangling-DNS subdomain takeover even if a repository is renamed or disabled
_github-pages-challenge-TBD.example.org.  IN  TXT  "<github-verification-token-TBD>"
```

Keep this TXT record published permanently. It cryptographically binds the domain to Ethan's GitHub account so no third party can claim the domain on GitHub Pages.

### 3.6 Cloudflare Free Edge Shield Configuration

| Cloudflare Control | Required Setting | Defensive Effect |
| :--- | :--- | :--- |
| **SSL/TLS Mode** | `Full (Strict)` | Validates GitHub Pages' real TLS certificate end-to-end; blocks origin MITM. |
| **Minimum TLS / TLS 1.3** | `TLS 1.2` min + **TLS 1.3 ON** | Disables legacy TLS 1.0/1.1 ciphers; enforces modern AEAD encryption. |
| **Always Use HTTPS** | `ON` | Redirects all plaintext HTTP requests to HTTPS at the edge. |
| **HSTS Preload** | `max-age=31536000; includeSubDomains; preload` | Instructs browsers to refuse plaintext connections permanently (enable only after HTTPS is verified across apex + `www`). |
| **Bot Fight Mode** | `ON` | Challenges automated credential stuffers, scrapers, and L7 spam bots at $0 cost. |
| **Under Attack Mode** | `OFF` (Incident Toggle) | One-click interstitial challenge during active volumetric L7 floods. |
| **WAF Rate Limiting** | `POST /api/contact` -> `5 req / 10 min / IP` -> `Block` | Neutralizes form-spam floods at the edge before reaching the Worker. |
| **Static Route Method Filter** | Block methods outside `GET, HEAD, OPTIONS` on static routes | Shrinks attack surface on read-only GitHub Pages endpoints. |
| **Zero Origin IP Exposure** | Static GitHub Pages origin only; no home/VPS `A` records | Eliminates direct-to-origin DDoS bypasses and prevents leaking personal infrastructure IPs. |

---

## 4. GitHub Supply-Chain Hardening

Protect the repository and CI/CD pipeline so attackers cannot tamper with static assets, inject scripts, or exfiltrate secrets:

1. **Branch Protection / Rulesets on `main`:**
   - Require Pull Request before merging (no direct pushes to `main` once team collaborators join).
   - Require all status checks to pass before merge: `validate_repo.py`, `security_audit.py`, and `dns_security_check.py --self-test`.
   - Block force-pushes (`git push --force`) and branch deletion on `main`.
2. **Signed Commits (`git commit -S`):**
   - Configure SSH or GPG commit signing locally (`git config --global commit.gpgsign true`) and enable **Require signed commits** in GitHub branch rulesets so every commit carries cryptographic authorship proof.
3. **Minimal Workflow `permissions`:**
   - Declare `permissions: contents: read` at the top of every GitHub Actions workflow.
   - Grant elevated scopes (such as `pages: write`, `id-token: write`) **only** on the single deploy job that requires them.
   - Pin third-party GitHub Actions to full 40-character commit SHAs rather than mutable tags.
4. **Dependabot, Secret Scanning & Push Protection:**
   - Enable **Dependabot alerts** and **Dependabot security updates** for GitHub Actions.
   - Enable **GitHub Secret Scanning** and **Push Protection** to block accidental API keys or tokens before they ever reach the remote repository.
5. **Automated CI YARA & SHA-384 SRI Gates:**
   - `scripts/security_audit.py` enforces strict CSP, scans the repository with `security/kiiplo_security.yar`, and verifies **SHA-384 Subresource Integrity (SRI)** hashes so any tampered script or stylesheet fails CI immediately.

---

## 5. Automated DNS & TLS Verification

Run the stdlib-only audit script against any future Team Kiiplo domain (requires zero third-party packages):

```bash
# Offline deterministic self-test (safe for CI, zero network calls)
python3 scripts/dns_security_check.py --self-test

# Live DNSSEC, CAA, SPF, DMARC, MX, and HTTPS security-header audit
python3 scripts/dns_security_check.py example.org
```

For complementary browser CSP, YARA ruleset, and client-side Zero-PII controls, see [docs/SECURITY_AND_DNS_HARDENING.md](SECURITY_AND_DNS_HARDENING.md) and [SECURITY.md](../SECURITY.md).
