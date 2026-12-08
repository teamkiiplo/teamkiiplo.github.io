# Contributing to Team Kiiplo

> **"One tool, indefinite use!"**

Welcome to **Team Kiiplo: Volunteer Services & Human Resources Division** (`teamkiiplo/teamkiiplo.github.io`). Whether you are sharing a brand-new Kiiplo discovery, donating real Kiiplo photography, refining our HR handbook, or polishing TypeScript and security tooling, we are genuinely glad you are here.

This project exists to honor Founder & CEO **Prof. Eaplo** (handmade in East London, UK, `eaplo.engineering`) and to celebrate the global Kiiplo community. Every contributor, from first-time GitHub visitors to seasoned maintainers, helps keep this hub welcoming, creative, and alive.

---

## Core Principles

Before opening an issue or pull request, please keep these five Team Kiiplo principles in mind:

1. **The Golden Rule of Kiiplo:** **A Kiiplo is a Kiiplo.** We never define what a Kiiplo *is* other than that it is a Kiiplo. Instead, we joyfully document what a Kiiplo *can do*, from preparing pizza and checking French fries to anchoring desk morale and beyond.
2. **Kindness & Community First:** Follow our [Code of Conduct](hr/CODE_OF_CONDUCT.md). Keep the tone warmly deadpan, inclusive, and welcoming to everyone.
3. **Strict `TBD` Contact Hygiene:** Never commit unverified email addresses, phone numbers, or personal mailing addresses anywhere in the repository. Unconfigured official contact fields stay strictly `TBD` (see [Contact & Social Channels Pathway](docs/CONTACT_AND_SOCIAL_PATHWAY.md)).
4. **Clean, Plain Punctuation (Zero Em-Dashes):** Our automated checks enforce zero em-dashes or en-dashes in public copy. Use commas, colons, parentheses, or standard hyphens (`-`) instead.
5. **100% `$0` Perpetual Open-Source Sustainability:** Team Kiiplo is engineered to stay free forever on **GitHub Pages** and the **Cloudflare free tier**, with zero paid SaaS dependencies, zero third-party trackers, and zero backend servers to maintain. Please do not introduce paid services, external tracking scripts, or bloated runtime dependencies.

---

## Ways to Contribute

You do not need to write code to make a big impact here. Pick whichever path fits you best:

### 1. Share a New Kiiplo Use
Have you discovered something new your Kiiplo can do?
- **No-code path (fastest):** Open a [Kiiplo Discovery Report](.github/ISSUE_TEMPLATE/kiiplo-discovery.yml) on GitHub Issues.
- **Pull request path:** Add your verified entry to `data/kiiplo_catalog.json`, then run `python3 scripts/sync_site_assets.py` so `site/data/kiiplo_catalog.json` stays in sync.

### 2. Add Real Kiiplo Photos
Authentic community photos bring the archive to life!
- Review the photo guidelines and specs in the [Kiiplo Gallery Guide](gallery/README.md).
- Only submit photos you took yourself or have clear permission to share under the repository's [MIT License](LICENSE).
- Place new image files in `gallery/assets/`, reference them in `data/kiiplo_catalog.json`, and run `python3 scripts/sync_site_assets.py` to copy them into `site/assets/`.
- Strip personal EXIF metadata (such as GPS coordinates) before uploading.

### 3. Propose HR & Community Improvements
Our Volunteer Services & HR Division thrives on thoughtful, deadpan-serious yet genuinely helpful documentation.
- Browse the [HR Division Charter](hr/README.md), [Volunteer Handbook](hr/VOLUNTEER_HANDBOOK.md), and [Policies & Benefits](hr/POLICIES_AND_BENEFITS.md).
- To suggest a new policy, role, FAQ entry, or community improvement, open a [Volunteer Services & HR Inquiry](.github/ISSUE_TEMPLATE/hr-inquiry.yml) or submit a pull request editing the relevant Markdown file in `hr/` or `community/`.
- Want an official volunteer title? Submit a [Volunteer Onboarding Application](.github/ISSUE_TEMPLATE/volunteer-onboarding.yml).

### 4. Improve the Website, TypeScript, or Security Tooling
- TypeScript source modules live in `src/` and compile to `site/app.js`.
- Static HTML and CSS live in `site/index.html` and `site/styles.css`.
- Security policies, YARA rules, and zero-PII relay templates live in `SECURITY.md` and `security/`.
- Never use `innerHTML`, `outerHTML`, `eval()`, inline scripts, inline `on*=` handlers, `@ts-ignore`, `@ts-nocheck`, or client-side PII storage. Build dynamic DOM safely with `document.createElement()` and `textContent`.

---

## Local Setup & Verification Checklist

Clone the repository and install the lightweight dev dependency (TypeScript only):

```bash
git clone https://github.com/teamkiiplo/teamkiiplo.github.io.git
cd teamkiiplo.github.io
npm install
```

### Preview the Site Locally

```bash
cd site
python3 -m http.server 8000 --bind 127.0.0.1
```

Open `http://127.0.0.1:8000` in your browser, and press `Ctrl+C` when finished.

### Sync Assets (When Updating Catalog or Gallery Photos)

```bash
python3 scripts/sync_site_assets.py
```

### Required Local Checks Before Opening a Pull Request

Run all four verification gates from the repository root and confirm every check passes with zero errors:

```bash
npm run typecheck
npm run build
python3 scripts/validate_repo.py
python3 scripts/security_audit.py
```

What each check verifies:
- `npm run typecheck`: Strict TypeScript type checking (`tsc --noEmit`).
- `npm run build`: Compiles `src/*.ts` cleanly into `site/app.js`.
- `python3 scripts/validate_repo.py`: Verifies required files, catalog schema, gallery/site asset parity, strict `TBD` contact hygiene, code documentation density, and zero em-dashes.
- `python3 scripts/security_audit.py`: Audits strict Content-Security-Policy (CSP), SHA-384 Subresource Integrity (SRI), zero DOM XSS sinks, zero secrets, and runs our YARA ruleset.

---

## Pull Request Process

1. Create a focused branch from `main` (for example, `feat/pizza-discovery` or `docs/hr-faq-update`).
2. Keep pull requests clear, scoped, and easy to review.
3. Run all four checks above (`npm run typecheck`, `npm run build`, `python3 scripts/validate_repo.py`, `python3 scripts/security_audit.py`).
4. Open your pull request against `main` with a short summary of what changed and why.
5. GitHub Actions (`validate.yml`) will automatically run the full verification suite on your PR.

---

## Security Issues

If you discover a security vulnerability, **do not** open a public GitHub Issue. Please follow our responsible disclosure instructions in [SECURITY.md](SECURITY.md).

---

## Thank You

Thank you for helping keep **Team Kiiplo** welcoming, creative, secure, and `$0` free in perpetuity for **Prof. Eaplo** and Kiiplo enthusiasts everywhere. Remember: **a Kiiplo is a Kiiplo**, and the possibilities are indefinite!
