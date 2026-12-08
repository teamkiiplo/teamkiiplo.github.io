# Team Kiiplo: Security, Moderation, HR & $0-Forever Operations Index

**Organization:** Team Kiiplo (Volunteer Services & HR Division)  
**Founder & CEO:** Prof. Eaplo (London, UK)  
**Operating Cost:** $0.00 / month forever (100% open-source & static-first)  
**Golden Rule (Article 1):** *A Kiiplo is a Kiiplo. We never define what it is; we celebrate what it can do.*

This master index maps every security control, moderation guard, automated workflow, and HR/community document in the Team Kiiplo repository in plain English.

---

## 1. Open-Source Security Stack ($0 Forever)

Every layer of the Team Kiiplo stack runs on free, open-source tooling with zero third-party trackers and zero server-side databases.

| Security Layer | Key Files & Automation | What It Protects Against | Cadence / Trigger |
| :--- | :--- | :--- | :--- |
| **GitHub CodeQL SAST** | [`.github/workflows/codeql.yml`](../.github/workflows/codeql.yml) | Static code analysis across JavaScript/TypeScript and Python for injection, XSS, and unsafe data flows. | Every push, every PR, and weekly schedule |
| **YARA 8-Rule Scanner** | [`security/kiiplo_security.yar`](../security/kiiplo_security.yar), [`scripts/security_audit.py`](../scripts/security_audit.py) | Scans the repo and site assets for accidental secrets/tokens, DOM XSS sinks, unauthorized external scripts, cryptominers/webshells, external exfiltration, `localStorage`/`sessionStorage`/cookie PII persistence, clickjacking/object injections, and `@ts-ignore` compiler bypasses. | Every push/PR via CI + on-demand local run |
| **SHA-384 Subresource Integrity (SRI)** | [`scripts/generate_integrity_manifest.py`](../scripts/generate_integrity_manifest.py), [`site/integrity-manifest.json`](../site/integrity-manifest.json) | Generates cryptographic SHA-384 digests for every published static asset so tampering or drift is immediately detected. | Build/validation pipeline + pre-deploy |
| **Strict CSP & Zero-PII-at-Rest** | [`site/index.html`](../site/index.html), [`docs/PRIVACY_AND_COOKIES.md`](./PRIVACY_AND_COOKIES.md), [`site/.well-known/security.txt`](../site/.well-known/security.txt) | Blocks inline/external script injection via strict Content Security Policy, stores zero cookies or PII in browser storage, and publishes RFC 9116 security disclosure metadata. | Enforced continuously on every page load |
| **DNS & DDoS Defense** | [`docs/NATO_GRADE_THREAT_MODEL_AND_DNS.md`](./NATO_GRADE_THREAT_MODEL_AND_DNS.md), [`docs/SECURITY_AND_DNS_HARDENING.md`](./SECURITY_AND_DNS_HARDENING.md), [`scripts/dns_security_check.py`](../scripts/dns_security_check.py) | Hardens DNSSEC, CAA, SPF/DKIM/DMARC, TLS/HSTS, and edge DDoS resilience, with automated DNS verification scripts. | Pre-launch + periodic DNS audits |
| **Dependabot Security Updates** | [`.github/dependabot.yml`](../.github/dependabot.yml) | Automatically opens pull requests for vulnerable or outdated `npm` packages and GitHub Actions workflows. | Weekly (automated, $0) |

---

## 2. 27-Language Moderation & Zero-In-GitHub Takedown

Team Kiiplo keeps community spaces welcoming and safe without storing abusive content or personal data in Git history.

* **27-Language Lexicon (`LDNOOBW`, CC-BY-4.0):** Built from the open-source List of Dirty, Naughty, Obscene, and Otherwise Bad Words covering **27 languages** and **2,691 terms**.
* **Lexicon Builder:** [`scripts/build_moderation_lexicon.py`](../scripts/build_moderation_lexicon.py) compiles and normalizes the deterministic lexicon into [`data/moderation_lexicon.json`](../data/moderation_lexicon.json) and [`site/data/moderation_lexicon.json`](../site/data/moderation_lexicon.json).
* **Client-Side TypeScript Guard:** [`src/moderation.ts`](../src/moderation.ts) performs fast, zero-tracking, pre-submission text screening in the browser before anything ever leaves the user's device.
* **Edge Moderation & Zero-In-GitHub Takedown:**
  * [`security/cloudflare-worker-community-wall.js`](../security/cloudflare-worker-community-wall.js): Edge worker for rate-limited, moderated community wall entries outside Git history.
  * [`security/cloudflare-worker-intake-relay.js`](../security/cloudflare-worker-intake-relay.js): Edge intake relay that validates, filters, and routes submissions without exposing private credentials or committing raw PII to GitHub.
* **Policy & Takedown Runbook:** [`docs/MODERATION_AND_TAKEDOWN.md`](./MODERATION_AND_TAKEDOWN.md) documents exact moderation standards, appeal paths, and immediate takedown procedures so harmful content never enters or lingers in GitHub.

---

## 3. Live Auto-Sync & Free Hosting ($0 Forever)

The entire website is statically hosted on GitHub Pages with automated content syncing and strict pre-deploy validation.

| Component | File | Plain-English Role |
| :--- | :--- | :--- |
| **YouTube Feed Sync Script** | [`scripts/sync_youtube_feed.py`](../scripts/sync_youtube_feed.py) | Pulls official `@kiiplobyeaplo` video metadata and updates [`data/kiiplo_catalog.json`](../data/kiiplo_catalog.json) with zero API keys or paid services. |
| **Scheduled Feed Sync Workflow** | [`.github/workflows/sync-kiiplo-feed.yml`](../.github/workflows/sync-kiiplo-feed.yml) | Runs the YouTube catalog sync automatically via GitHub Actions and opens/commits clean updates. |
| **Static Site Deploy Workflow** | [`.github/workflows/deploy-pages.yml`](../.github/workflows/deploy-pages.yml) | Publishes the verified `site/` directory directly to GitHub Pages (`$0` hosting, global CDN, automatic HTTPS). |
| **Repository Validation Workflow** | [`.github/workflows/validate.yml`](../.github/workflows/validate.yml) | Runs TypeScript type-checking, [`scripts/validate_repo.py`](../scripts/validate_repo.py), and [`scripts/security_audit.py`](../scripts/security_audit.py) on every push and PR. |
| **Deployment Guide** | [`docs/GITHUB_PAGES_DEPLOYMENT.md`](./GITHUB_PAGES_DEPLOYMENT.md) | Step-by-step instructions for deploying, verifying, and maintaining the GitHub Pages site at $0 cost. |

---

## 4. HR Division & Community Documentation

All volunteer governance, onboarding, community challenges, and disclosure policies live in plain Markdown for maximum accessibility and transparency.

### Volunteer Services & HR Division ([`hr/README.md`](../hr/README.md))
* **Core Governance (`TK-HR-000` to `TK-HR-006`):**
  * `TK-HR-000`: [HR Division Charter & Directory](../hr/README.md)
  * `TK-HR-001`: [Volunteer Handbook](../hr/VOLUNTEER_HANDBOOK.md)
  * `TK-HR-002`: [Code of Conduct](../hr/CODE_OF_CONDUCT.md)
  * `TK-HR-003`: [Onboarding Packet](../hr/ONBOARDING_PACKET.md)
  * `TK-HR-004`: [Role Descriptions](../hr/ROLE_DESCRIPTIONS.md)
  * `TK-HR-005`: [Policies & Benefits](../hr/POLICIES_AND_BENEFITS.md)
  * `TK-HR-006`: [HR & Kiiplo FAQ](../hr/FAQ.md)
* **Official Intake & Reporting Forms (`TK-FORM-001` to `TK-FORM-003`):**
  * `TK-FORM-001`: [Volunteer Application](../hr/templates/VOLUNTEER_APPLICATION.md)
  * `TK-FORM-002`: [Kiiplo Discovery Report](../hr/templates/KIIPLO_DISCOVERY_REPORT.md)
  * `TK-FORM-003`: [HR Incident & Kudos Form](../hr/templates/HR_INCIDENT_AND_KUDOS_FORM.md)

### Community & Repository Policies
* **Community Hub ([`community/`](../community/)):**
  * [Unity & Creativity Manifesto](../community/UNITY_AND_CREATIVITY_MANIFESTO.md)
  * [Kiiplo Challenges & Events](../community/KIIPLO_CHALLENGES_AND_EVENTS.md)
  * [Social Launch Packs](../community/SOCIAL_LAUNCH_PACKS.md)
* **Repository Standards:**
  * [`CONTRIBUTING.md`](../CONTRIBUTING.md): How to propose Kiiplo discoveries, docs, or code safely.
  * [`SECURITY.md`](../SECURITY.md): Responsible vulnerability disclosure policy and reporting rules.
  * [`docs/CONTACT_AND_SOCIAL_PATHWAY.md`](./CONTACT_AND_SOCIAL_PATHWAY.md): Verified official channels only (unverified contacts remain `TBD`).
