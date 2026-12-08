# Team Kiiplo: Volunteer Services & Human Resources Division

> **"One tool, indefinite use!"**

Welcome to the official community repository and free GitHub Pages hub for **Team Kiiplo: Volunteer Services & Human Resources Division**.

We exist to unite Kiiplo enthusiasts, celebrate creativity, document everything a Kiiplo *can do*, and run a warmly deadpan, corporate-grade Volunteer Services & HR department dedicated to the indefinite possibilities of Kiiplo.

- **Founder & CEO:** **Prof. Eaplo** (`eaplo.engineering`, handmade in East London, UK)
- **Built For & By:** **Prof. Eaplo** and the global **Kiiplo Community**
- **Live Website (Free GitHub Pages):** [https://teamkiiplo.github.io/](https://teamkiiplo.github.io/)
- **GitHub Repository:** [https://github.com/teamkiiplo/teamkiiplo.github.io](https://github.com/teamkiiplo/teamkiiplo.github.io)
- **Official Volunteer Services Contacts (Email / Phone / Mailing):** `TBD` *(See [Contact & Social Channels Pathway](docs/CONTACT_AND_SOCIAL_PATHWAY.md))*

### Verified Official Channels

| Platform | Handle / Repo | Link |
| :--- | :--- | :--- |
| **Website (GitHub Pages)** | `teamkiiplo.github.io` | [https://teamkiiplo.github.io/](https://teamkiiplo.github.io/) |
| **GitHub** | `teamkiiplo/teamkiiplo.github.io` | [https://github.com/teamkiiplo/teamkiiplo.github.io](https://github.com/teamkiiplo/teamkiiplo.github.io) |
| **Instagram** | `@kiiplo.eaplo` | [https://www.instagram.com/kiiplo.eaplo/](https://www.instagram.com/kiiplo.eaplo/) |
| **Threads** | `@kiiplo.eaplo` | [https://www.threads.com/@kiiplo.eaplo](https://www.threads.com/@kiiplo.eaplo) |
| **YouTube** | `@kiiplobyeaplo` | [https://www.youtube.com/@kiiplobyeaplo](https://www.youtube.com/@kiiplobyeaplo) |
| **TikTok** | `@kiiplo.eaplo` | [https://www.tiktok.com/@kiiplo.eaplo](https://www.tiktok.com/@kiiplo.eaplo) |

*(LinkedIn, Discord, Reddit, email, phone, and mailing address remain strictly `TBD`.)*

---

## The Golden Rule of Kiiplo

Before reading a single policy or submitting a discovery, every volunteer and visitor agrees to **The Golden Rule of Kiiplo**:

1. **A Kiiplo is a Kiiplo.** We never define what a Kiiplo *is* other than that it is a Kiiplo.
2. **We document what a Kiiplo *can do*.** Every verified or visionary use case is logged with deadpan HR seriousness and genuine community joy.
3. **Unity and creativity come first.** There is no "wrong" way to use a Kiiplo (within basic safety and kindness).

---

## Tell Us What YOU Can Do With Your Kiiplo!

Honoring the vision of **Prof. Eaplo** (Founder & CEO) and powered by the **Kiiplo community**, the heart of Team Kiiplo is collective discovery. Whether your Kiiplo prepares a pizza, checks French fries, serves soft cheese, anchors your desk morale, or accomplishes something humanity has never witnessed before, **we want to hear about it.**

- **Watch Official Demonstrations:** Subscribe to [Kiiplo by Eaplo on YouTube (`@kiiplobyeaplo`)](https://www.youtube.com/@kiiplobyeaplo), featuring *"One tool, indefinite use!" Handmade in the UK*, *How to prepare a pizza with #Kiiplo*, *How to cook French fries*, and *How to eat soft cheese with a #Kiiplo*.
- **Browse the Archive:** Visit the [Kiiplo Gallery](gallery/README.md) to inspect documented capabilities and add your own photos.
- **Submit a Discovery:** Open a [Kiiplo Discovery Report](.github/ISSUE_TEMPLATE/kiiplo-discovery.yml) via GitHub Issues (or use the interactive Discovery Composer on the website).
- **Tag the Community:** `#kiiplo` · `#kiiplotool` · `#kiiplohacker`

---

## Volunteer Services & HR Overview

Team Kiiplo's Volunteer Services & Human Resources Division provides complete, tongue-in-cheek yet genuinely welcoming community governance:

- **Onboarding & Orientation:** Day-1 Volunteer Oath, welcome packet, and role descriptions.
- **Culture & Conduct:** A clear Code of Conduct rooted in unity, creativity, kindness, and the Golden Rule.
- **Policies & Recognition:** Official guidelines including PTO (*Paid Time Observing Kiiplos*), volunteer kudos, safety, and escalation pathways.
- **Open Participation:** Anyone who respects the Golden Rule and treats fellow volunteers kindly is welcome to join.

---

## Quick Links

| Area | Resource | What You'll Find |
| :--- | :--- | :--- |
| **HR & Governance** | [HR Division Charter](hr/README.md) | Full index of Volunteer Handbook, Code of Conduct, Onboarding, Roles, Policies, and FAQ |
| **Kiiplo Gallery** | [Visual Archive & Guide](gallery/README.md) | Documented Kiiplo capabilities, showcase graphics, and photo submission specs |
| **Social Channels** | [Contact & Social Pathway](docs/CONTACT_AND_SOCIAL_PATHWAY.md) | Complete `TBD` contact directory and launch kits for Instagram, GitHub, LinkedIn, Discord, Reddit, YouTube, and TikTok |
| **Free Web Hosting** | [GitHub Pages Deployment](docs/GITHUB_PAGES_DEPLOYMENT.md) | Step-by-step plain-English guide to publish `site/` for free via GitHub Actions and replace `TBD` placeholders |
| **Architecture** | [Blueprint & Pseudocode](docs/ARCHITECTURE_AND_PSEUDOCODE.md) | Complete repository architecture, data schema, and validation spec |

### GitHub Issue Pathways

- **[Tell Us What You Can Do With Your Kiiplo](.github/ISSUE_TEMPLATE/kiiplo-discovery.yml):** Log a new Kiiplo capability for the gallery.
- **[Join Team Kiiplo Volunteer Services & HR](.github/ISSUE_TEMPLATE/volunteer-onboarding.yml):** Apply for a volunteer role.
- **[Volunteer Services & HR Inquiry](.github/ISSUE_TEMPLATE/hr-inquiry.yml):** Ask HR a question, send volunteer kudos, or request support.

---

## Local Preview & Verification

The static website in `site/` requires **zero build steps**, **zero external frameworks**, and **zero tracking**.

### 1. Preview the Website Locally

```bash
cd site
python3 -m http.server 8000 --bind 127.0.0.1
```

Then open `http://127.0.0.1:8000` in your browser. Press `Ctrl+C` in the terminal when finished.

### 2. Sync Assets & Validate the Repository

Whenever you update `data/kiiplo_catalog.json` or add images to `gallery/assets/`, sync and verify everything before pushing:

```bash
python3 scripts/sync_site_assets.py
python3 scripts/validate_repo.py
```

---

## License

Released under the [MIT License](LICENSE). © 2026 Team Kiiplo Volunteer Services.
