<!--
PROGRAM / FILE: gallery/README.md
PROGRAMMER:     Team Kiiplo — Gallery & Data Curator (Volunteer Services & HR Division)
LAST MODIFIED:  2026-12-07
PURPOSE:        Operational guide for the Kiiplo Image & Capability Archive, photo drop-in
                workflow, naming conventions, accessibility standards, and site sync steps.
-->

# Team Kiiplo — Image & Capability Archive (`gallery/`)

**CEO & Creator:** Prof. Eaplo (`eaplo.engineering`, East London, UK — `@kiiplobyeaplo` on YouTube & `@kiiplo.eaplo` on Instagram)  
**Slogan:** *"One tool, indefinite use!"*  
**Editorial Standard:** A Kiiplo is a Kiiplo. Every image in this archive honors **Prof. Eaplo (CEO)** and the Kiiplo community by celebrating what a Kiiplo **can do**—never defining what it *is*—and inviting everyone to share their own discoveries.

---

## 1. What Lives Here

- `gallery/assets/` is the canonical source folder for all Kiiplo real field photographs and showcase artwork.
- The archive currently houses **12 curated entries**:
  - **6 Real Field Footage Photographs** from CEO Prof. Eaplo's verified `@kiiplobyeaplo` YouTube Shorts:
    1. `kiiplo-real-01-soft-cheese.jpg` — Culinary: Soft Cheese Protocol
    2. `kiiplo-real-02-french-fries.jpg` — Culinary: French Fries Culinary Ops
    3. `kiiplo-real-03-pizza-prep.jpg` — Culinary: Pizza Preparation Protocol
    4. `kiiplo-real-04-handmade-uk.jpg` — Everyday: Handmade in the UK Showcase
    5. `kiiplo-real-05-indefinite-use.jpg` — Creative: Indefinite Use Demonstration
    6. `kiiplo-real-06-field-demo.jpg` — Community: Community Field Demo
  - **6 Original High-Contrast Editorial SVG Posters** (`800×500`, zero third-party copyright dependencies):
    7. `kiiplo-01-pizza-protocol.svg` — Culinary: Pizza Box & Slice Readiness Protocol
    8. `kiiplo-02-fry-oil-telemetry.svg` — Culinary: Precision Fry-Oil Thermal Readiness
    9. `kiiplo-03-desk-morale-anchor.svg` — Office & HR: Ergonomic Desk Morale Anchor
    10. `kiiplo-04-bookmark-of-destiny.svg` — Everyday: Unyielding Chapter Preservation
    11. `kiiplo-05-meeting-focus-totem.svg` — Office & HR: Standup Alignment & Focus Totem
    12. `kiiplo-06-your-discovery-here.svg` — Community: Open Discovery Slot

---

## 2. How to Drop In Real Kiiplo Photos (JPG / PNG / WebP)

When you have real photographs of your Kiiplo in action, you can either **add new entries** or **replace any starter SVG** in four quick steps:

1. **Prepare the photo**
   - Supported formats: `.webp` (recommended for fast page loads), `.jpg` / `.jpeg`, `.png`, or `.svg`.
   - Recommended aspect ratio: **16:10** (e.g., `1600×1000` or `800×500`) so gallery cards align cleanly without awkward cropping.
   - Strip unnecessary GPS/EXIF metadata before committing community photos.
   - Keep individual image files under **500 KB** whenever possible.

2. **Save into `gallery/assets/` using the naming convention**
   - Pattern: `kiiplo-NN-short-kebab-slug.<ext>`
   - Examples:
     - `gallery/assets/kiiplo-07-studio-cable-whisperer.webp`
     - `gallery/assets/kiiplo-08-garden-seed-spacer.jpg`
   - Rules: lowercase letters, numbers, and hyphens only. No spaces, no special characters.

3. **Register the entry in `data/kiiplo_catalog.json`**
   - Open `data/kiiplo_catalog.json` and add a new object to the `gallery` array (or update `image_path` on an existing entry):
     ```json
     {
       "id": "kiiplo-07",
       "title": "Your Capability Title",
       "category": "Creative",
       "image_path": "./assets/kiiplo-07-studio-cable-whisperer.webp",
       "image_alt": "Clear description of what the Kiiplo is doing in the photo.",
       "what_it_does": "Describe the capability with deadpan warmth—never define what a Kiiplo is.",
       "verified_by": "HR Field Observation #007",
       "difficulty": "Effortless",
       "community_prompt": "Invite readers to try this or share their own variation!"
     }
     ```
   - Valid categories: `"Culinary"`, `"Office & HR"`, `"Creative"`, `"Everyday"`, `"Community"`.
   - Valid difficulty levels: `"Effortless"`, `"Intermediate"`, `"Visionary"`.

4. **Sync assets to the GitHub Pages site & validate**
   ```bash
   python3 scripts/sync_site_assets.py
   python3 scripts/validate_repo.py
   ```
   `sync_site_assets.py` deterministically copies `data/kiiplo_catalog.json` and `gallery/assets/*` into `site/` and verifies SHA-256 parity so the live GitHub Pages site always matches the repository source of truth.

---

## 3. Alt-Text & Accessibility Rules

Team Kiiplo designs for low eye strain, high contrast, and full screen-reader clarity:

- **Every image MUST have a meaningful `image_alt` string** in `data/kiiplo_catalog.json`.
- **Describe the action, not an invented definition:** Write *"A Kiiplo resting across an open notebook page on a sunlit desk"*—never attempt to classify or define what a Kiiplo *is*.
- **Skip redundant prefixes:** Do not start alt text with *"Image of..."* or *"Photo of..."*; screen readers already announce the element as an image.
- **Keep it concise and vivid:** Aim for 1–2 plain sentences (roughly 80–180 characters) that convey the scene and purpose.
- **High-contrast artwork:** Any custom SVG added to `gallery/assets/` must include a `<title>`, `<desc>`, `role="img"`, and strong text-to-background contrast (WCAG AA/AAA).

---

## 4. Submissions & Contact Routing

- Community members can submit new capability ideas using `hr/templates/KIIPLO_DISCOVERY_REPORT.md` or the GitHub Issue form once published.
- Official email and social intake channels are currently **`TBD`** (see `data/kiiplo_catalog.json` and `docs/CONTACT_AND_SOCIAL_PATHWAY.md`).
