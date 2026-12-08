<!--
PROGRAM / FILE: SECURITY.md
PROGRAMMER:     Principal Security & DNS Architect — Team Kiiplo Volunteer Services & HR Division
LAST MODIFIED:  2026-12-08
PURPOSE:        Standard GitHub Security Policy, Responsible Disclosure guidelines,
                Zero-PII-at-Rest Architecture Guarantee, and scope definition for
                Team Kiiplo Volunteer Services & Human Resources.
-->

# Security Policy — Team Kiiplo

**Division:** Team Kiiplo — Volunteer Services & Human Resources  
**Slogan:** *"One tool, indefinite use!"*  
**Honoring:** CEO Prof. Eaplo (`eaplo.engineering`) and the global Kiiplo community.

Team Kiiplo takes the security, privacy, and integrity of our community portal seriously. Even as a 100% free, volunteer-run static site built to celebrate what a Kiiplo can do (while strictly upholding the Golden Rule: **a Kiiplo is a Kiiplo**), we engineer our web presence to production security standards.

---

## 1. Zero-PII-at-Rest Architecture Guarantee

Team Kiiplo operates on a strict **Zero-PII-at-Rest** model:

1. **No Personal Data in Git or Static Assets:** Visitor emails, phone numbers, home addresses, and private intake submissions are **never** committed to this repository, embedded in `site/`, or stored in `data/`.
2. **No Browser Tracking or PII Storage:** The static site uses **zero** third-party analytics, **zero** tracking cookies, and **never** writes visitor contact details into `localStorage` or `sessionStorage`. (Only the non-identifying UI theme preference `dark`/`light` is stored locally.)
3. **Ephemeral TLS 1.3 Contact Relay (`TBD`):** When the optional visitor contact form is activated, submissions travel directly from the visitor's browser over TLS 1.3 to an external, bot-protected form relay endpoint (currently **`TBD`**) and are forwarded privately without ever touching GitHub Pages or static storage.

---

## 2. Supported Versions

Team Kiiplo deploys continuously from the `main` branch to GitHub Pages. Security fixes are applied directly to `main`.

| Version / Branch | Supported | Notes |
| --- | --- | --- |
| `main` (Live GitHub Pages) | Yes | Actively monitored via CI (`validate.yml`) and YARA scanning |
| Feature / PR Branches | Partial | Validated automatically on Pull Request before merge |
| Older Commits / Forks | No | Please update to the latest `main` commit |

---

## 3. Security Contact & Responsible Disclosure

- **Security Contact Email:** `TBD`
- **Security Hotline / Phone:** `TBD`
- **GitHub Security Advisories:** Preferred channel once the official repository is live (use the repository **Security -> Advisories -> Report a vulnerability** button for private disclosure).

### How to Report a Vulnerability

If you discover a security issue — such as a Cross-Site Scripting (XSS) sink, Content-Security-Policy (CSP) bypass, accidental secret exposure, DNS misconfiguration, or CI workflow flaw — please report it responsibly:

1. **Do not** open a public GitHub Issue for an unpatched security vulnerability.
2. Submit a private report via **GitHub Security Advisories** (or the official Security Contact once `TBD` is replaced).
3. Include:
   - Affected file path, URL, or DNS record.
   - Minimal steps to reproduce the issue.
   - Expected vs. observed behavior and potential impact.
   - Any suggested remediation (optional, always appreciated).

### Disclosure Commitments

- **Acknowledgment:** Volunteer Security Maintainers aim to acknowledge valid reports within **72 hours**.
- **Remediation:** Confirmed vulnerabilities in static assets, CSP headers, or CI pipelines are prioritized for immediate patching on `main`.
- **Credit:** With your permission, we gladly credit responsible researchers in the release notes and Volunteer Services honors ledger.

---

## 4. Scope

### In Scope

- Static website source in `site/` (`index.html`, `styles.css`, `app.js`, synced assets).
- Catalog data and schemas in `data/`.
- Automation and verification scripts in `scripts/` (including `scripts/security_audit.py`).
- YARA detection rules in `security/kiiplo_security.yar`.
- GitHub Actions workflows in `.github/workflows/`.
- Official Team Kiiplo custom domain DNS records (`DNSSEC`, `CAA`, `SPF`, `DKIM`, `DMARC`) once configured (`TBD`).

### Out of Scope

- Volumetric Denial-of-Service (DoS/DDoS) or automated load testing against GitHub Pages or Cloudflare edge infrastructure.
- Social engineering, phishing, or physical attacks against Team Kiiplo volunteers or CEO Prof. Eaplo.
- Third-party social media platforms (Instagram, LinkedIn, Discord, Reddit, YouTube, TikTok).
- Findings from automated scanners without a demonstrated security impact on a static, zero-backend site.

---

## 5. Automated Security Verification

Every commit and pull request is automatically verified by our open-source security pipeline:

- **Repository Integrity & Contact Hygiene:** `python3 scripts/validate_repo.py`
- **Security & CSP Audit + YARA Scan:** `python3 scripts/security_audit.py`
- **YARA Ruleset:** `security/kiiplo_security.yar`
- **Full Hardening Playbook:** See [docs/SECURITY_AND_DNS_HARDENING.md](docs/SECURITY_AND_DNS_HARDENING.md) for our Cloudflare DDoS, DNSSEC/CAA/DMARC, CSP, and Zero-PII relay architecture.
