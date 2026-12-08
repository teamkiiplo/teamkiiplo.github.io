<!--
PROGRAM / FILE: docs/ARCHITECTURE_AND_PSEUDOCODE.md
PROGRAMMER:     Magi 2 (antigravity, archbox) — Team Kiiplo Volunteer Services & HR Division
LAST MODIFIED:  2026-12-07
PURPOSE:        Start-to-finish architectural blueprint, repository layout, HR governance
                specification, Golden Rule of Kiiplo, and complete pseudocode for the
                Team Kiiplo Volunteer Services repository and free GitHub Pages website.
-->

# Team Kiiplo — Start-to-Finish Project Blueprint & Pseudocode Specification

**Slogan:** *"One tool, indefinite use!"*  
**Division:** Team Kiiplo — Volunteer Services & Human Resources Department  
**Repository Target:** `/home/ethan/team-kiiplo` (GitHub Pages ready — 100% free hosting on public GitHub repositories via GitHub Actions)

---

## 1. The Golden Rule of Kiiplo (Non-Negotiable Editorial & HR Invariant)

1. **Never define what a Kiiplo *is* other than that it is a Kiiplo.**
   - If asked *"What is a Kiiplo?"*, the only approved HR answer is: **"A Kiiplo is a Kiiplo."**
2. **Always document what a Kiiplo *can do* — and invite everyone to tell us what *they* can do with it.**
   - Every capability entry is treated with deadpan, corporate-grade seriousness while remaining warm, quirky, creative, and welcoming.
   - Community unity and creativity come first: there is no "wrong" use of a Kiiplo (within basic safety and kindness).
3. **Zero Hallucinated Contacts (Strict `TBD` Placeholder Discipline):**
   - Any email address, phone number, mailing address, or social media link that is not officially verified MUST be marked **`TBD`** (never invented or guessed).
   - Verified references from public research (2026-12-07):
     - Creator / Origin: **eaplo.engineering** (handmade in East London, UK)
     - Slogan: **"One tool, indefinite use!"**
     - Known hashtags: `#kiiplo`, `#kiiplotool`, `#kiiplohacker`
     - Instagram handle requested by Ethan: `@kiiplo.eaplo` (linked clearly as the Instagram reference; all unverified or not-yet-created official Volunteer Services accounts across LinkedIn, Discord, Reddit, GitHub, email, and phone remain explicitly marked **`TBD`** until Ethan/Team Kiiplo confirms them).

---

## 2. Complete Repository Architecture

```text
team-kiiplo/
├── README.md                              # Front door: Mission, Golden Rule, quick links, free GitHub Pages guide
├── LICENSE                                # MIT License (open, community-friendly)
├── .gitignore                             # Clean ignore rules (OS/editor/temp files)
├── docs/
│   ├── ARCHITECTURE_AND_PSEUDOCODE.md     # This start-to-finish blueprint & pseudocode spec
│   ├── GITHUB_PAGES_DEPLOYMENT.md         # Free GitHub Pages hosting + custom domain + TBD swap checklist
│   └── CONTACT_AND_SOCIAL_PATHWAY.md      # Complete TBD contact directory & platform launch kits
├── hr/                                    # Team Kiiplo Volunteer Services & HR Division
│   ├── README.md                          # HR Department index & charter
│   ├── VOLUNTEER_HANDBOOK.md              # Official Team Kiiplo Volunteer Services Handbook
│   ├── CODE_OF_CONDUCT.md                 # Unity, creativity, kindness, and the Golden Rule of Kiiplo
│   ├── ONBOARDING_PACKET.md               # Day-1 New Kiiplo Volunteer Orientation & Oath
│   ├── ROLE_DESCRIPTIONS.md               # Official Volunteer HR & Operations job descriptions
│   ├── POLICIES_AND_BENEFITS.md           # PTO (Paid Time Observing Kiiplos), Recognition, Safety, Escalation
│   ├── FAQ.md                             # Deadpan-serious HR FAQ ("What is a Kiiplo?" -> "A Kiiplo.")
│   └── templates/
│       ├── VOLUNTEER_APPLICATION.md       # Fillable Volunteer Services intake form (TBD routing)
│       ├── KIIPLO_DISCOVERY_REPORT.md     # Official form to log a newly discovered Kiiplo capability
│       └── HR_INCIDENT_AND_KUDOS_FORM.md  # Praise a volunteer or report an HR/conduct concern
├── gallery/                               # Kiiplo visual archive & image repository
│   ├── README.md                          # How to add real Kiiplo photos + image specs
│   └── assets/                            # Clean, crisp, original SVG Kiiplo showcase cards (zero copyright issues)
│       ├── kiiplo-01-pizza-protocol.svg
│       ├── kiiplo-02-fry-oil-telemetry.svg
│       ├── kiiplo-03-desk-morale-anchor.svg
│       ├── kiiplo-04-bookmark-of-destiny.svg
│       ├── kiiplo-05-meeting-focus-totem.svg
│       └── kiiplo-06-your-discovery-here.svg
├── data/
│   └── kiiplo_catalog.json                # Single source of truth for Kiiplo gallery items, capabilities, HR docs & social links
├── site/                                  # Free GitHub Pages static website (zero build step, zero telemetry)
│   ├── index.html                         # Accessible, high-contrast, responsive single-front-door web app
│   ├── styles.css                         # High-contrast, eye-strain-friendly design tokens, dark/light theme, native <dialog> CSS
│   ├── app.js                             # Interactive gallery filter, native <dialog> lightbox, discovery composer, HR viewer, TBD badges
│   ├── data/kiiplo_catalog.json           # Synced copy for GitHub Pages static serving
│   └── assets/                            # Synced SVG gallery assets for GitHub Pages static serving
├── .github/
│   ├── workflows/
│   │   ├── deploy-pages.yml               # Official free GitHub Pages deployment workflow (actions/deploy-pages)
│   │   └── validate.yml                   # Automated CI validation (JSON schema, links, Golden Rule check, comment density)
│   └── ISSUE_TEMPLATE/
│       ├── kiiplo-discovery.yml           # "Tell Us What You Can Do With Your Kiiplo" structured issue form
│       ├── volunteer-onboarding.yml       # "Join Team Kiiplo Volunteer Services" structured issue form
│       └── hr-inquiry.yml                 # "HR & Community Services Inquiry" structured issue form
└── scripts/
    ├── sync_site_assets.py                # Deterministic sync from data/ + gallery/assets/ into site/
    └── validate_repo.py                   # Automated verification: JSON validity, file existence, Golden Rule lint, Rule 16 comment density
```

---

## 3. End-to-End Pseudocode Specification

### 3.1 Data Model (`data/kiiplo_catalog.json`)

```text
STRUCT Catalog:
  meta:
    project_name: "Team Kiiplo — Volunteer Services & HR"
    slogan: "One tool, indefinite use!"
    golden_rule: "A Kiiplo is a Kiiplo. We document what it can do and invite you to discover more."
    creator_origin: "eaplo.engineering (East London, UK)"
    last_updated: "2026-12-07"
  contacts:
    hr_email: "TBD"
    volunteer_intake_email: "TBD"
    press_and_partnerships_email: "TBD"
    phone_hotline: "TBD"
    mailing_address: "TBD"
    github_repo_url: "TBD (ready for GitHub Pages)"
  socials: LIST OF SocialChannel:
    { id, platform, handle, url, status ("reference" | "tbd"), description, cta_label }
    // Includes: Instagram (@kiiplo.eaplo), GitHub, LinkedIn, Discord, Reddit, YouTube, TikTok
  gallery: LIST OF KiiploEntry:
    {
      id: string,
      title: string,
      category: "Culinary" | "Office & HR" | "Creative" | "Everyday" | "Community",
      image_path: string,
      image_alt: string,
      what_it_does: string,          // NEVER defines what a Kiiplo is; only what it does
      verified_by: string,           // e.g., "HR Field Observation #001"
      difficulty: "Effortless" | "Intermediate" | "Visionary",
      community_prompt: string       // Encourages reader to share their own use
    }
  hr_documents: LIST OF HrDocRef:
    { id, title, path, category, summary, badge }
```

### 3.2 Static Website Runtime (`site/app.js`)

```text
FUNCTION initApp():
  1. Load saved theme preference from localStorage ("dark" default for low eye strain, or "light");
     respect prefers-color-scheme on first visit; bind theme toggle button.
  2. Fetch "./data/kiiplo_catalog.json".
     IF fetch fails (e.g., opened via file://):
       FALLBACK to embedded window.KIIPLO_FALLBACK_DATA or display clear actionable banner.
  3. Render Contact Pathway section with explicit "TBD" status pills and copy-ready placeholders.
  4. Render Social Channels Hub (Instagram, GitHub, LinkedIn, Discord, Reddit, YouTube, TikTok)
     with live links where verified and clear "TBD — Coming Soon" cards where pending.
  5. Render Gallery Filter Bar ("All" + unique categories + live search input).
  6. Render Gallery Grid:
     FOR EACH entry IN filteredGallery:
       Create accessible <article> card with image, category pill, title, "What It Can Do",
       and "Inspect Details" button -> opens native <dialog id="kiiplo-modal">.
  7. Render HR Division Directory cards linking to every HR doc in hr/ with plain-English summaries.
  8. Bind "Tell Us What You Can Do With Your Kiiplo" Interactive Discovery Composer:
     ON submit(event):
       preventDefault()
       Validate non-empty capability description and title (client-side, accessible live region).
       Ensure submission honors Golden Rule (gentle playful reminder if user tries to define what it IS).
       Generate:
         (a) Formatted Markdown Discovery Report ready to copy in 1 click
         (b) Pre-filled GitHub Issue URL (or TBD notice if repo URL is still TBD)
         (c) Immediate local preview card added to the session's "Community Discoveries" preview tray
  9. Bind native <dialog> modal:
     Open via modal.showModal()
     On close event: reset modal.returnValue = "" (modern-web-guidance standard)
     No redundant role="dialog" or aria-modal attributes; rely on native browser top-layer + Esc.
```

### 3.3 Deterministic Sync & Validation (`scripts/sync_site_assets.py` & `scripts/validate_repo.py`)

```text
FUNCTION syncSiteAssets():
  1. Copy data/kiiplo_catalog.json -> site/data/kiiplo_catalog.json.
  2. Copy gallery/assets/*.svg -> site/assets/*.svg.
  3. Verify SHA-256 parity between source and site/ copies.

FUNCTION validateRepo():
  1. Check all required directories and files exist (README, LICENSE, hr/*, gallery/*, site/*, .github/*).
  2. Parse data/kiiplo_catalog.json and verify schema + non-empty gallery, socials, contacts, hr_documents.
  3. Verify every gallery image_path exists in both gallery/assets/ and site/assets/.
  4. Verify every hr_documents path exists on disk.
  5. Contact Hygiene Check (Rule 14):
     Scan all markdown/JSON/HTML/JS files to confirm zero hallucinated emails/phones
     (every contact slot uses explicit TBD placeholders).
  6. Comment Density Check (Rule 16):
     Check Python, CSS, and JS files for mandatory top file header and >= 25% comment density.
  7. Exit 0 on all PASS, exit 1 with exact diagnostics on any FAIL.
```

---

## 4. Acceptance Criteria

- [ ] Complete HR documentation suite (`hr/`) written with hilarious, deadpan professionalism and zero violation of the Golden Rule.
- [ ] Kiiplo gallery (`gallery/`, `data/kiiplo_catalog.json`) with 6 crisp original SVG showcase cards, capability descriptions, and easy drop-in instructions for real photos.
- [ ] Contact pathway & social links hub (LinkedIn, Discord, Reddit, Instagram, GitHub, YouTube, TikTok) with strict `TBD` placeholders for all unverified emails, phones, and accounts.
- [ ] Free GitHub Pages static website (`site/`) + `.github/workflows/deploy-pages.yml` + `.github/ISSUE_TEMPLATE/*.yml`.
- [ ] High-contrast, accessible, eye-strain-friendly UI (dark mode default + light mode toggle, native `<dialog>`, keyboard navigable, responsive).
- [ ] `scripts/sync_site_assets.py` and `scripts/validate_repo.py` pass 100% with 0 errors and >= 25% comment density on all code files.
- [ ] Live local preview tested on `127.0.0.1` via HTTP GET + stopped cleanly after verification.
