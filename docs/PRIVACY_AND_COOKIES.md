# Team Kiiplo Privacy & Cookies Policy

**Last Updated:** 2026-12-08  
**Site:** Team Kiiplo Volunteer Studio (`teamkiiplo.github.io`)  
**Privacy Contact:** `TBD`

We believe privacy notices should be short, honest, and written in plain English. Here is exactly what happens when you visit Team Kiiplo.

---

## 1. Our Cookies: Zero

Team Kiiplo sets:

- **0 cookies** (no session cookies, no tracking cookies, no consent-banner traps)
- **0 analytics** (no Google Analytics, no pageview pixels, no heatmaps)
- **0 ad trackers** (no ad networks, no retargeting, no fingerprinting)
- **0 third-party scripts** (strict Content Security Policy allows only first-party scripts from this site)

---

## 2. Optional Browser Storage (`localStorage`)

To make the site comfortable to use across visits, Team Kiiplo optionally stores **only 2 non-personal UI preferences** in your browser's `localStorage`:

| Storage Key | Purpose | Contains Personal Data? |
| --- | --- | --- |
| `kiiplo-theme` | Remembers Dark Mode vs. Warm Paper daylight mode | No |
| `kiiplo-tab` | Remembers the last studio tab you had open | No |

- No other keys are ever written by our code (enforced by a strict key allowlist in `src/security.ts`).
- You can wipe both keys in **1 click** at any time by opening **Cookies & Privacy** in the site footer and clicking **Reset Local Preferences**.
- If you block `localStorage` or browse in private mode, the site still works normally with default settings.

---

## 3. What GitHub Pages Collects by Default (Honest Disclosure)

Because this free static site is hosted on **GitHub Pages** (`teamkiiplo.github.io`), GitHub automatically logs standard technical request data when your browser loads a page. This typically includes:

- Your IP address
- Your browser user-agent
- The date and time of the request
- The requested page or asset path

GitHub collects these server-level logs for security, reliability, and DDoS protection under the [GitHub General Privacy Statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement). Team Kiiplo does not receive these raw logs and cannot turn off GitHub's host-level logging on free `github.io` hosting, so we disclose this plainly up front.

---

## 4. External Links

Clicking outbound links to official community channels leaves Team Kiiplo:

- **Instagram:** `@kiiplo.eaplo`
- **TikTok:** `@kiiplo.eaplo`
- **YouTube:** `@kiiplobyeaplo`
- **Threads:** `@kiiplo.eaplo`
- **GitHub:** `github.com/teamkiiplo/teamkiiplo.github.io`

Once you leave our site, those platforms operate under their own privacy policies and may set their own cookies. All outbound links use `rel="noopener noreferrer"` and a strict `strict-origin-when-cross-origin` referrer policy to minimize data shared on click.

---

## 5. Zero-PII-at-Rest Contact Form

The **Volunteer Contact Intake** form on the **Join & Links** tab is built on a **Zero-PII-at-Rest** rule:

- Name, email, phone, and note fields live strictly in volatile browser RAM while the page is open.
- Email and phone fields are **never** written to GitHub, cookies, `localStorage`, or `sessionStorage`.
- While the intake relay endpoint status is `TBD`, validating the form performs zero network transmission.
- Clicking **Clear Now (Wipe RAM)** immediately clears every field from DOM memory.

---

## 6. Contact & Policy Updates

- **Privacy Contact:** `TBD`
- **Public Policy Source:** `docs/PRIVACY_AND_COOKIES.md` in the Team Kiiplo repository.
- Any future changes (for example, when an official privacy contact or encrypted intake relay goes live) will be published directly in this file with an updated date.
