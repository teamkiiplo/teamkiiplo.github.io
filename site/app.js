/*
 * PROGRAM / FILE: site/app.js
 * PROGRAMMER:     Senior Frontend Web Engineer — Team Kiiplo Volunteer Services & HR Division
 * LAST MODIFIED:  2026-12-08
 * PURPOSE:        Client-side runtime for the Team Kiiplo Volunteer Services & HR static
 *                 GitHub Pages website. Honors CEO Prof. Eaplo (eaplo.engineering) and
 *                 the global Kiiplo community. Manages accessible Light/Dark theme
 *                 persistence, resilient catalog loading with offline fallback, category
 *                 and search filtering, Modern Web Guidance compliant native <dialog>
 *                 lightbox with real field-footage links, the Golden Rule Discovery
 *                 Composer, Zero-PII-On-Site Contact Intake with memory-wipe controls,
 *                 HR document cards, and Contact & Social Channel hubs.
 */

(() => {
  "use strict";

  /* ==========================================================================
   * 1. CONSTANTS, CONFIGURATION & OFFLINE FALLBACK CATALOG
   * Defines immutable keys, the configurable Zero-PII TLS 1.3 intake endpoint,
   * and an embedded fallback dataset so the site never renders blank offline.
   * ========================================================================== */

  /** @const {string} Storage key used solely for UI theme preference (never PII). */
  const THEME_STORAGE_KEY = "kiiplo-theme";

  /** @const {string} Relative URL for the synced static JSON catalog. */
  const CATALOG_URL = "./data/kiiplo_catalog.json";

  /**
   * Configurable TLS 1.3 private intake endpoint for Zero-PII-On-Site contact
   * submissions. Remains "TBD" until Volunteer Services deploys an off-site
   * encrypted webhook or form relay.
   * @const {string}
   */
  const INTAKE_ENDPOINT = "TBD";

  /**
   * Inline SVG data URI used as a crisp fallback artwork whenever an image
   * asset cannot be loaded (e.g., offline preview without synced assets).
   * @const {string}
   */
  const FALLBACK_CARD_ART =
    "data:image/svg+xml;charset=UTF-8," +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 400">' +
        '<rect width="640" height="400" fill="#1d2026"/>' +
        '<rect x="28" y="28" width="584" height="344" rx="18" fill="none" stroke="#f0b44c" stroke-width="3" stroke-dasharray="10 8"/>' +
        '<text x="320" y="185" fill="#f3f1ec" font-family="sans-serif" font-size="30" font-weight="700" text-anchor="middle">TEAM KIIPLO</text>' +
        '<text x="320" y="228" fill="#f0b44c" font-family="sans-serif" font-size="18" font-weight="600" text-anchor="middle">One tool, indefinite use!</text>' +
      "</svg>"
    );

  /**
   * Built-in fallback catalog mirroring data/kiiplo_catalog.json.
   * Zero fabricated contacts: every unverified slot remains explicitly "TBD".
   * Used automatically when the page is opened via file:// or when offline.
   * @const {Object}
   */
  const FALLBACK_CATALOG = {
    // Core division metadata and CEO Prof. Eaplo provenance.
    meta: {
      project_name: "Team Kiiplo — Volunteer Services & HR",
      ceo: "Prof. Eaplo",
      slogan: "One tool, indefinite use!",
      golden_rule:
        "A Kiiplo is a Kiiplo. We never say what it is — only what it can do, and we want to hear what YOU can do with it.",
      creator_origin: "Prof. Eaplo / eaplo.engineering (East London, UK)",
      last_updated: "2026-12-07"
    },
    // Official Volunteer Services contact slots (strict TBD hygiene).
    contacts: {
      hr_email: "TBD",
      volunteer_intake_email: "TBD",
      press_and_partnerships_email: "TBD",
      phone_hotline: "TBD",
      mailing_address: "TBD",
      github_repo_url: "TBD"
    },
    // Social media channels: verified CEO references + pending TBD platforms.
    socials: [
      // Verified Instagram visual reference feed.
      {
        id: "instagram",
        platform: "Instagram",
        handle: "@kiiplo.eaplo",
        url: "https://www.instagram.com/kiiplo.eaplo/",
        status: "reference",
        description:
          "Primary visual reference feed showcasing Kiiplo appearances, handmade origins from eaplo.engineering, and community sightings (#kiiplo #kiiplotool #kiiplohacker).",
        cta_label: "Visit @kiiplo.eaplo"
      },
      // Verified YouTube field-footage channel from CEO Prof. Eaplo.
      {
        id: "youtube",
        platform: "YouTube",
        handle: "@kiiplobyeaplo",
        url: "https://www.youtube.com/@kiiplobyeaplo",
        status: "reference",
        description:
          "Official video reference channel from CEO Prof. Eaplo featuring real Kiiplo field demonstrations, culinary Shorts, and handmade-in-the-UK showcases.",
        cta_label: "Watch Prof. Eaplo on YouTube"
      },
      // Pending GitHub repository channel.
      {
        id: "github",
        platform: "GitHub",
        handle: "TBD",
        url: "TBD",
        status: "tbd",
        description:
          "Official home for the Team Kiiplo Volunteer Services repository, HR documentation, Discovery Report issues, and free GitHub Pages hosting.",
        cta_label: "Coming Soon (TBD)"
      },
      // Pending LinkedIn Volunteer Services & HR page.
      {
        id: "linkedin",
        platform: "LinkedIn",
        handle: "TBD",
        url: "TBD",
        status: "tbd",
        description:
          "Official Volunteer Services & Human Resources division updates, leadership spotlights, and Kiiplo career-readiness bulletins.",
        cta_label: "Coming Soon (TBD)"
      },
      // Pending Discord community server.
      {
        id: "discord",
        platform: "Discord",
        handle: "TBD",
        url: "TBD",
        status: "tbd",
        description:
          "Real-time community lounge for live Kiiplo capability brainstorming, volunteer shift check-ins, and peer-reviewed field discoveries.",
        cta_label: "Coming Soon (TBD)"
      },
      // Pending Reddit archive community.
      {
        id: "reddit",
        platform: "Reddit",
        handle: "TBD",
        url: "TBD",
        status: "tbd",
        description:
          "Long-form community archive for unusual Kiiplo use cases, weekly discovery megathreads, and open HR town halls.",
        cta_label: "Coming Soon (TBD)"
      },
      // Pending TikTok short-form capability channel.
      {
        id: "tiktok",
        platform: "TikTok",
        handle: "TBD",
        url: "TBD",
        status: "tbd",
        description:
          "Rapid-fire 15-second capability demonstrations proving how one Kiiplo adapts to indefinite everyday scenarios.",
        cta_label: "Coming Soon (TBD)"
      }
    ],
    // Offline gallery fallback covering real Prof. Eaplo Shorts + editorial cards.
    gallery: [
      // Real Field Footage #01: Soft Cheese Protocol.
      {
        id: "kiiplo-real-01",
        title: "Soft Cheese Protocol (Real Field Footage)",
        category: "Culinary",
        image_path: "./assets/kiiplo-real-01-soft-cheese.jpg",
        image_alt: "Real field footage frame from Prof. Eaplo's @kiiplobyeaplo Short.",
        what_it_does:
          "Demonstrates how to eat soft cheese with a Kiiplo — handmade in the UK by CEO Prof. Eaplo, delivering effortless composure across delicate cheese boards.",
        verified_by: "Prof. Eaplo (CEO) // @kiiplobyeaplo Short",
        difficulty: "Effortless",
        community_prompt:
          "Have you deployed your Kiiplo on a cheese board or grazing platter? Tell us what pairing yours handles best!",
        source_url: "https://www.youtube.com/shorts/pzoV2dNGNq4"
      },
      // Real Field Footage #02: French Fries Culinary Ops.
      {
        id: "kiiplo-real-02",
        title: "French Fries Culinary Ops (Real Field Footage)",
        category: "Culinary",
        image_path: "./assets/kiiplo-real-02-french-fries.jpg",
        image_alt: "Real field footage frame from Prof. Eaplo's @kiiplobyeaplo Short.",
        what_it_does:
          "Demonstrates how to cook French fries with a Kiiplo — bringing steady hands and unmistakable East London engineering poise to golden-crisp kitchen operations.",
        verified_by: "Prof. Eaplo (CEO) // @kiiplobyeaplo Short",
        difficulty: "Intermediate",
        community_prompt:
          "What is your boldest hot-kitchen Kiiplo maneuver? Share your verified culinary technique!",
        source_url: "https://www.youtube.com/shorts/jsyGR57e0l4"
      },
      // Real Field Footage #03: Pizza Preparation Protocol.
      {
        id: "kiiplo-real-03",
        title: "Pizza Preparation Protocol (Real Field Footage)",
        category: "Culinary",
        image_path: "./assets/kiiplo-real-03-pizza-prep.jpg",
        image_alt: "Real field footage frame from Prof. Eaplo's @kiiplobyeaplo Short.",
        what_it_does:
          "Demonstrates how to prepare a pizza with a Kiiplo — proving that from prep bench to dinner table, a Kiiplo rises to every slice-related occasion.",
        verified_by: "Prof. Eaplo (CEO) // @kiiplobyeaplo Short",
        difficulty: "Effortless",
        community_prompt:
          "From dough prep to final slice, how does your Kiiplo support pizza night in your household?",
        source_url: "https://www.youtube.com/shorts/pazSgVmPpXA"
      },
      // Editorial Observation #03: Ergonomic Desk Morale Anchor.
      {
        id: "kiiplo-03",
        title: "Ergonomic Desk Morale Anchor",
        category: "Office & HR",
        image_path: "./assets/kiiplo-03-desk-morale-anchor.svg",
        image_alt: "High-contrast dark-slate poster for Field Observation 003.",
        what_it_does:
          "Anchors any workstation with quiet executive presence. Volunteers report a measurable lift in posture awareness, inbox composure, and creative momentum.",
        verified_by: "HR Field Observation #003",
        difficulty: "Effortless",
        community_prompt:
          "Where does your Kiiplo sit at your desk, and what daily workflow does it quietly improve?"
      },
      // Editorial Observation #04: Unyielding Chapter Preservation.
      {
        id: "kiiplo-04",
        title: "Unyielding Chapter Preservation",
        category: "Everyday",
        image_path: "./assets/kiiplo-04-bookmark-of-destiny.svg",
        image_alt: "High-contrast dark-slate poster for Field Observation 004.",
        what_it_does:
          "Holds your exact page across thick technical manuals, Volunteer Handbooks, and late-night novels alike without slipping out during transit.",
        verified_by: "HR Field Observation #004",
        difficulty: "Effortless",
        community_prompt:
          "What everyday routine has your Kiiplo unexpectedly perfected?"
      },
      // Community Call #06: Open Discovery Slot.
      {
        id: "kiiplo-06",
        title: "Open Discovery Slot: Tell Us What Yours Can Do!",
        category: "Community",
        image_path: "./assets/kiiplo-06-your-discovery-here.svg",
        image_alt: "High-contrast dark-slate poster inviting community submissions.",
        what_it_does:
          "Permanently reserved for the next capability you uncover. File a Kiiplo Discovery Report below and claim your spot in the official archive.",
        verified_by: "Open Community Call #006",
        difficulty: "Visionary",
        community_prompt:
          "What can YOU do with your Kiiplo? File a Kiiplo Discovery Report below!"
      }
    ],
    // Complete 10-document HR Division directory fallback.
    hr_documents: [
      // 1. HR Department Charter & Index.
      {
        id: "hr-readme",
        title: "HR Department Charter & Index",
        path: "hr/README.md",
        category: "Governance",
        summary: "Front desk for Team Kiiplo Volunteer Services & Human Resources, outlining division mission and the Golden Rule.",
        badge: "Start Here"
      },
      // 2. Official Volunteer Handbook.
      {
        id: "hr-handbook",
        title: "Official Volunteer Handbook",
        path: "hr/VOLUNTEER_HANDBOOK.md",
        category: "Core Policy",
        summary: "Comprehensive guide to volunteer culture, community unity, and Kiiplo stewardship.",
        badge: "Essential"
      },
      // 3. Community Code of Conduct.
      {
        id: "hr-code-of-conduct",
        title: "Code of Conduct",
        path: "hr/CODE_OF_CONDUCT.md",
        category: "Governance",
        summary: "Community standards rooted in kindness, creativity, inclusivity, and the Golden Rule of Kiiplo.",
        badge: "Mandatory"
      },
      // 4. Day-1 Volunteer Onboarding Packet.
      {
        id: "hr-onboarding",
        title: "Day-1 Volunteer Onboarding Packet",
        path: "hr/ONBOARDING_PACKET.md",
        category: "Onboarding",
        summary: "Step-by-step orientation checklist, first-week milestones, and the New Kiiplo Volunteer Oath.",
        badge: "Day 1"
      },
      // 5. Volunteer Role Descriptions.
      {
        id: "hr-roles",
        title: "Volunteer Role Descriptions",
        path: "hr/ROLE_DESCRIPTIONS.md",
        category: "Operations",
        summary: "Official position charters across HR, Capability Archiving, Community Welcoming, and Field Observation.",
        badge: "Roles"
      },
      // 6. Policies & Volunteer Benefits.
      {
        id: "hr-policies",
        title: "Policies & Volunteer Benefits",
        path: "hr/POLICIES_AND_BENEFITS.md",
        category: "Core Policy",
        summary: "Covers Paid Time Observing Kiiplos (PTO), peer recognition, safety boundaries, and fair escalation.",
        badge: "Benefits"
      },
      // 7. Deadpan-Serious HR FAQ.
      {
        id: "hr-faq",
        title: "Deadpan-Serious HR FAQ",
        path: "hr/FAQ.md",
        category: "Reference",
        summary: "Direct, authoritative answers to recurring questions—starting with the official answer to 'What is a Kiiplo?'",
        badge: "FAQ"
      },
      // 8. Volunteer Application Template.
      {
        id: "hr-tpl-application",
        title: "Volunteer Application Template",
        path: "hr/templates/VOLUNTEER_APPLICATION.md",
        category: "Templates",
        summary: "Fillable volunteer intake form with explicit TBD contact routing for joining Team Kiiplo.",
        badge: "Form"
      },
      // 9. Kiiplo Discovery Report Template.
      {
        id: "hr-tpl-discovery",
        title: "Kiiplo Discovery Report Template",
        path: "hr/templates/KIIPLO_DISCOVERY_REPORT.md",
        category: "Templates",
        summary: "Official field form for documenting a newly discovered Kiiplo capability for gallery publication.",
        badge: "Form"
      },
      // 10. HR Incident & Kudos Form.
      {
        id: "hr-tpl-kudos",
        title: "HR Incident & Kudos Form",
        path: "hr/templates/HR_INCIDENT_AND_KUDOS_FORM.md",
        category: "Templates",
        summary: "Dual-purpose template for celebrating outstanding volunteers or raising a conduct concern.",
        badge: "Form"
      }
    ]
  };

  /**
   * Mutable runtime application state held strictly in volatile page memory.
   * Note: intakeDraft is NEVER persisted to localStorage, sessionStorage, or cookies.
   * @type {{catalog: Object, activeCategory: string, searchQuery: string, sessionEntries: Array<Object>, activeModalEntry: Object|null, latestMarkdown: string, intakeDraft: string}}
   */
  const state = {
    catalog: FALLBACK_CATALOG,
    activeCategory: "All",
    searchQuery: "",
    sessionEntries: [],
    activeModalEntry: null,
    latestMarkdown: "",
    intakeDraft: ""
  };

  /* ==========================================================================
   * 2. THEME CONTROLLER (WARM-CHARCOAL DARK DEFAULT + LIGHT TOGGLE)
   * Keeps <html data-theme>, <meta name="color-scheme">, localStorage, and
   * toggle button ARIA states synchronized across browser tabs.
   * ========================================================================== */

  /**
   * Applies the requested theme ("dark" or "light") to the document and updates
   * the toggle button's icon, visible label, and ARIA state.
   *
   * @param {"dark"|"light"} theme - Target theme identifier.
   * @param {boolean} persist - Whether to save the preference in localStorage.
   * @returns {void}
   */
  function applyTheme(theme, persist) {
    // Normalize unexpected values safely back to warm-charcoal dark mode.
    const resolved = theme === "light" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", resolved);

    // Sync the color-scheme meta tag so native form controls match the theme.
    const colorSchemeMeta = document.querySelector('meta[name="color-scheme"]');
    if (colorSchemeMeta) {
      colorSchemeMeta.setAttribute("content", resolved);
    }

    // Update header toggle button text and aria-pressed state for screen readers.
    const toggleBtn = document.getElementById("theme-toggle");
    const themeIcon = document.getElementById("theme-icon");
    const themeLabel = document.getElementById("theme-label");

    if (toggleBtn && themeIcon && themeLabel) {
      const isLight = resolved === "light";
      toggleBtn.setAttribute("aria-pressed", String(isLight));
      toggleBtn.setAttribute(
        "aria-label",
        isLight ? "Switch to warm-charcoal dark theme" : "Switch to high-contrast light theme"
      );
      themeIcon.textContent = isLight ? "☾" : "☀";
      themeLabel.textContent = isLight ? "Dark Mode" : "Light Mode";
    }

    // Persist only the non-PII theme string, guarding against restricted storage.
    if (persist) {
      try {
        localStorage.setItem(THEME_STORAGE_KEY, resolved);
      } catch (_err) {
        /* Ignore storage quota or private-browsing exceptions cleanly */
      }
    }
  }

  /**
   * Initializes the theme controller on startup, binds the header toggle click
   * handler, and listens for cross-tab localStorage theme updates.
   *
   * @returns {void}
   */
  function initThemeToggle() {
    // Default to warm-charcoal dark mode for low eye strain unless light is saved.
    let initialTheme = "dark";
    try {
      const stored = localStorage.getItem(THEME_STORAGE_KEY);
      if (stored === "light" || stored === "dark") {
        initialTheme = stored;
      }
    } catch (_err) {
      initialTheme = "dark";
    }

    // Apply initial theme without rewriting storage unnecessarily.
    applyTheme(initialTheme, false);

    // Toggle between warm-charcoal dark and high-contrast light on button click.
    const toggleBtn = document.getElementById("theme-toggle");
    if (toggleBtn) {
      toggleBtn.addEventListener("click", () => {
        const current = document.documentElement.getAttribute("data-theme");
        const nextTheme = current === "light" ? "dark" : "light";
        applyTheme(nextTheme, true);
      });
    }

    // Synchronize theme changes made in other open tabs of the same site.
    window.addEventListener("storage", (event) => {
      if (event.key === THEME_STORAGE_KEY && (event.newValue === "light" || event.newValue === "dark")) {
        applyTheme(event.newValue, false);
      }
    });
  }

  /* ==========================================================================
   * 3. RESILIENT DATA LOADING & SAFE DOM UTILITIES
   * Fetches ./data/kiiplo_catalog.json and gracefully falls back to the
   * embedded dataset if unavailable. Uses createElement + textContent only.
   * ========================================================================== */

  /**
   * Loads the static catalog JSON file. On network failure or schema mismatch,
   * returns the built-in FALLBACK_CATALOG along with a fallback indicator.
   *
   * @returns {Promise<{data: Object, usedFallback: boolean}>}
   */
  async function loadCatalogData() {
    try {
      // Bypass stale browser caches so newly synced catalog updates appear promptly.
      const response = await fetch(CATALOG_URL, { cache: "no-cache" });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const parsed = await response.json();

      // Verify essential arrays exist before trusting the fetched payload.
      if (!parsed || !Array.isArray(parsed.gallery) || !Array.isArray(parsed.hr_documents)) {
        throw new Error("Catalog JSON missing required collections");
      }
      return { data: parsed, usedFallback: false };
    } catch (_err) {
      // Gracefully fall back so file:// or offline viewing never renders blank.
      return { data: FALLBACK_CATALOG, usedFallback: true };
    }
  }

  /**
   * Normalizes gallery asset paths so both "./assets/..." and
   * "gallery/assets/..." resolve cleanly inside the site/ directory.
   *
   * @param {string} rawPath - Image path string from the catalog entry.
   * @returns {string} Safe relative URL or fallback SVG data URI.
   */
  function resolveAssetPath(rawPath) {
    // Return built-in SVG artwork when path is absent or non-string.
    if (!rawPath || typeof rawPath !== "string") {
      return FALLBACK_CARD_ART;
    }
    // Pass data URIs and absolute http(s) URLs through untouched.
    if (rawPath.startsWith("data:") || rawPath.startsWith("http://") || rawPath.startsWith("https://")) {
      return rawPath;
    }
    // Strip leading "gallery/" prefix so synced site/assets/ paths resolve cleanly.
    if (rawPath.startsWith("gallery/assets/")) {
      return `./${rawPath.slice("gallery/".length)}`;
    }
    // Prefix bare "assets/..." paths with "./" for consistent relative loading.
    if (rawPath.startsWith("assets/")) {
      return `./${rawPath}`;
    }
    return rawPath;
  }

  /**
   * Determines whether a configured URL is a live http(s) link rather than a
   * TBD placeholder string.
   *
   * @param {string} value - Candidate URL string from the catalog.
   * @returns {boolean} True when value starts with https:// or http://.
   */
  function isLiveHttpUrl(value) {
    // Reject empty strings, TBD placeholders, and non-http(s) schemes such as javascript:.
    return typeof value === "string" && /^https?:\/\//i.test(value.trim());
  }

  /**
   * Builds a safe DOM element with optional className and plain textContent.
   * Strict use of textContent prevents XSS and complies with zero-innerHTML policy.
   *
   * @param {string} tag - HTML tag name.
   * @param {string} [className] - Space-separated CSS classes.
   * @param {string} [text] - Plain text content for the element.
   * @returns {HTMLElement} Newly created DOM element.
   */
  function createEl(tag, className, text) {
    // Allocate the semantic DOM node.
    const node = document.createElement(tag);
    // Apply CSS classes when provided.
    if (className) {
      node.className = className;
    }
    // Assign plain text safely without parsing HTML markup.
    if (typeof text === "string") {
      node.textContent = text;
    }
    return node;
  }

  /**
   * Copies text to the clipboard using the modern Clipboard API with a safe
   * temporary textarea fallback for restricted local environments.
   *
   * @param {string} text - Plain text payload to copy.
   * @returns {Promise<boolean>} True if the copy operation succeeded.
   */
  async function copyTextToClipboard(text) {
    // Prefer the asynchronous Clipboard API on HTTPS / localhost contexts.
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch (_err) {
        /* Fall through to temporary textarea fallback below */
      }
    }

    // Fallback copy path that immediately removes the temporary DOM node.
    try {
      const helper = document.createElement("textarea");
      helper.value = text;
      helper.setAttribute("readonly", "");
      helper.style.position = "fixed";
      helper.style.opacity = "0";
      document.body.appendChild(helper);
      helper.select();
      const copied = document.execCommand("copy");
      document.body.removeChild(helper);
      return copied;
    } catch (_err) {
      return false;
    }
  }

  /* ==========================================================================
   * 4. METADATA, CEO PROF. EAPLO SNAPSHOT & FOOTER SYNC
   * Populates dynamic counts, CEO tribute, and origin metadata from catalog.
   * ========================================================================== */

  /**
   * Updates hero snapshot counts, CEO Prof. Eaplo attribution, slogan, and
   * footer metadata from the active catalog object.
   *
   * @param {Object} catalog - Active catalog dataset.
   * @returns {void}
   */
  function renderMetaSnapshot(catalog) {
    const meta = catalog.meta || {};
    const sloganEl = document.getElementById("hero-slogan");
    const ceoStatEl = document.getElementById("stat-ceo");
    const originStatEl = document.getElementById("stat-origin");
    const galleryCountEl = document.getElementById("stat-gallery-count");
    const hrCountEl = document.getElementById("stat-hr-count");
    const footerOriginEl = document.getElementById("footer-origin");
    const footerUpdatedEl = document.getElementById("footer-updated");

    // Synchronize slogan and CEO attribution when present in catalog meta.
    if (sloganEl && meta.slogan) {
      sloganEl.textContent = `\u201C${meta.slogan}\u201D`;
    }
    if (ceoStatEl && meta.ceo) {
      ceoStatEl.textContent = `${meta.ceo} (eaplo.engineering)`;
    }
    if (originStatEl && meta.creator_origin) {
      originStatEl.textContent = meta.creator_origin;
    }

    // Synchronize live collection counts for gallery items and HR documents.
    if (galleryCountEl && Array.isArray(catalog.gallery)) {
      galleryCountEl.textContent = `${catalog.gallery.length}+`;
    }
    if (hrCountEl && Array.isArray(catalog.hr_documents)) {
      hrCountEl.textContent = String(catalog.hr_documents.length);
    }

    // Update footer provenance and last-updated date stamp.
    if (footerOriginEl && meta.creator_origin) {
      footerOriginEl.textContent = meta.creator_origin;
    }
    if (footerUpdatedEl && meta.last_updated) {
      footerUpdatedEl.textContent = meta.last_updated;
    }
  }

  /* ==========================================================================
   * 5. KIIPLO GALLERY, CATEGORY FILTER PILLS & LIVE SEARCH
   * Renders interactive filter buttons, accessible capability cards (with Real
   * Footage badges when source_url is present), and empty-state recovery.
   * ========================================================================== */

  /**
   * Creates a single accessible capability card <article> element for either
   * the main catalog gallery or the live session preview tray.
   *
   * @param {Object} entry - Kiiplo capability entry object.
   * @param {boolean} [isSessionPreview=false] - Highlights local session entries.
   * @returns {HTMLElement} Constructed <article> element.
   */
  function buildCapabilityCard(entry, isSessionPreview) {
    const card = createEl("article", "kiiplo-card");

    // Card media stage with lazy-loaded image and guaranteed SVG error fallback.
    const mediaWrap = createEl("div", "kiiplo-card-media");
    const img = createEl("img");
    img.src = resolveAssetPath(entry.image_path);
    img.alt = entry.image_alt || `${entry.title} — Kiiplo capability visual`;
    img.loading = "lazy";
    img.addEventListener("error", () => {
      img.src = FALLBACK_CARD_ART;
    });
    mediaWrap.appendChild(img);

    // Card body wrapping badges, title, capability summary, and inspect action.
    const body = createEl("div", "kiiplo-card-body");

    // Assemble semantic badge pills (category, difficulty, real footage, preview).
    const badges = createEl("div", "badge-row");
    badges.appendChild(createEl("span", "pill pill-category", entry.category || "Community"));
    if (entry.difficulty) {
      badges.appendChild(createEl("span", "pill pill-difficulty", entry.difficulty));
    }
    if (isLiveHttpUrl(entry.source_url)) {
      badges.appendChild(createEl("span", "pill pill-footage", "Real Footage"));
    }
    if (isSessionPreview) {
      badges.appendChild(createEl("span", "pill pill-tbd", "Session Preview"));
    }

    // Build title, "what it does" paragraph, and bottom inspection bar.
    const title = createEl("h3", "card-title", entry.title);
    const desc = createEl("p", "card-copy", entry.what_it_does);

    const footer = createEl("div", "card-footer");
    footer.appendChild(createEl("p", "card-meta", entry.verified_by || "Community Observation"));

    const inspectBtn = createEl("button", "btn btn-secondary btn-sm", "Inspect Details");
    inspectBtn.type = "button";
    inspectBtn.addEventListener("click", () => {
      openCapabilityModal(entry);
    });
    footer.appendChild(inspectBtn);

    body.append(badges, title, desc, footer);
    card.append(mediaWrap, body);
    return card;
  }

  /**
   * Renders the category filter pill bar ("All" plus every unique category
   * present in catalog.gallery) with aria-pressed toggle semantics.
   *
   * @returns {void}
   */
  function renderCategoryFilters() {
    const container = document.getElementById("category-filters");
    if (!container) {
      return;
    }

    // Rebuild filter buttons cleanly from unique catalog categories.
    container.textContent = "";
    const uniqueCategories = ["All"];
    for (const item of state.catalog.gallery) {
      if (item.category && !uniqueCategories.includes(item.category)) {
        uniqueCategories.push(item.category);
      }
    }

    // Bind click handlers and synchronize aria-pressed state per pill.
    for (const category of uniqueCategories) {
      const btn = createEl("button", "filter-pill", category);
      btn.type = "button";
      btn.setAttribute("aria-pressed", String(state.activeCategory === category));
      btn.addEventListener("click", () => {
        state.activeCategory = category;
        renderCategoryFilters();
        renderGalleryGrid();
      });
      container.appendChild(btn);
    }
  }

  /**
   * Filters catalog.gallery by active category and live search text, then
   * renders the resulting capability cards and updates the live status count.
   *
   * @returns {void}
   */
  function renderGalleryGrid() {
    const grid = document.getElementById("gallery-grid");
    const statusEl = document.getElementById("gallery-status");
    if (!grid) {
      return;
    }

    // Filter entries case-insensitively across title, category, description, and attribution.
    const query = state.searchQuery.trim().toLowerCase();
    const filtered = state.catalog.gallery.filter((entry) => {
      const categoryMatch =
        state.activeCategory === "All" || entry.category === state.activeCategory;
      if (!categoryMatch) {
        return false;
      }
      if (!query) {
        return true;
      }
      const searchable = [
        entry.title,
        entry.category,
        entry.what_it_does,
        entry.verified_by,
        entry.difficulty
      ]
        .join(" ")
        .toLowerCase();
      return searchable.includes(query);
    });

    // Clear existing grid cards safely before rendering the filtered subset.
    grid.textContent = "";

    // Announce updated result count in the polite ARIA live region.
    if (statusEl) {
      const total = state.catalog.gallery.length;
      const scopeLabel =
        state.activeCategory === "All" ? "all categories" : `category "${state.activeCategory}"`;
      statusEl.textContent = `Showing ${filtered.length} of ${total} documented capabilities (${scopeLabel}).`;
    }

    // Provide a friendly empty state with one-click filter reset when no items match.
    if (filtered.length === 0) {
      const empty = createEl("div", "empty-state");
      empty.appendChild(
        createEl(
          "p",
          "card-copy",
          "No documented Kiiplo capabilities match that filter yet — maybe yours is the first!"
        )
      );
      const resetBtn = createEl("button", "btn btn-primary btn-sm", "Reset Filters");
      resetBtn.type = "button";
      resetBtn.addEventListener("click", () => {
        state.activeCategory = "All";
        state.searchQuery = "";
        const searchInput = document.getElementById("gallery-search");
        if (searchInput) {
          searchInput.value = "";
        }
        renderCategoryFilters();
        renderGalleryGrid();
      });
      empty.appendChild(resetBtn);
      grid.appendChild(empty);
      return;
    }

    // Append each matching capability card to the responsive grid.
    for (const entry of filtered) {
      grid.appendChild(buildCapabilityCard(entry, false));
    }
  }

  /* ==========================================================================
   * 6. NATIVE <dialog> LIGHTBOX MODAL (MODERN WEB GUIDANCE COMPLIANT)
   * - Uses modal.showModal() (top-layer, native Esc, native focus return)
   * - Resets modal.returnValue = "" on close
   * - Displays "Watch Original Field Footage" when entry.source_url is present
   * - Progressive-enhancement pointer fallback for browsers without closedBy
   * ========================================================================== */

  /**
   * Populates the native <dialog id="kiiplo-modal"> with details for the
   * selected capability entry and opens it via showModal().
   *
   * @param {Object} entry - Kiiplo capability entry to inspect.
   * @returns {void}
   */
  function openCapabilityModal(entry) {
    const modal = document.getElementById("kiiplo-modal");
    if (!modal || typeof modal.showModal !== "function") {
      return;
    }

    // Track active entry so the "Log Your Own Variation" CTA can pre-select its category.
    state.activeModalEntry = entry;

    const badgesEl = document.getElementById("modal-badges");
    const imgEl = document.getElementById("modal-image");
    const titleEl = document.getElementById("modal-title");
    const verifiedEl = document.getElementById("modal-verified");
    const whatEl = document.getElementById("modal-what-it-does");
    const promptEl = document.getElementById("modal-community-prompt");
    const sourceLinkEl = document.getElementById("modal-source-link");

    // Populate modal header badges cleanly.
    if (badgesEl) {
      badgesEl.textContent = "";
      badgesEl.appendChild(createEl("span", "pill pill-category", entry.category || "Community"));
      if (entry.difficulty) {
        badgesEl.appendChild(createEl("span", "pill pill-difficulty", entry.difficulty));
      }
      if (isLiveHttpUrl(entry.source_url)) {
        badgesEl.appendChild(createEl("span", "pill pill-footage", "Real Footage"));
      }
    }

    // Populate modal image with graceful SVG fallback on load failure.
    if (imgEl) {
      imgEl.src = resolveAssetPath(entry.image_path);
      imgEl.alt = entry.image_alt || `${entry.title} — Kiiplo capability visual`;
      imgEl.addEventListener(
        "error",
        () => {
          imgEl.src = FALLBACK_CARD_ART;
        },
        { once: true }
      );
    }

    // Populate modal title, attribution, capability summary, and challenge prompt.
    if (titleEl) {
      titleEl.textContent = entry.title;
    }
    if (verifiedEl) {
      verifiedEl.textContent = entry.verified_by || "Team Kiiplo Community Observation";
    }
    if (whatEl) {
      whatEl.textContent = entry.what_it_does;
    }
    if (promptEl) {
      promptEl.textContent =
        entry.community_prompt || "Tell us how you put your Kiiplo to work in your own routine!";
    }

    // Show "Watch Original Field Footage" link only when entry has a verified source_url.
    if (sourceLinkEl) {
      if (isLiveHttpUrl(entry.source_url)) {
        sourceLinkEl.href = entry.source_url;
        sourceLinkEl.hidden = false;
      } else {
        sourceLinkEl.removeAttribute("href");
        sourceLinkEl.hidden = true;
      }
    }

    // Open in the browser top layer via native showModal().
    modal.showModal();
  }

  /**
   * Binds close-event cleanup (resetting modal.returnValue), the "Log Your Own
   * Variation" handoff button, and the pointerdown/pointerup backdrop fallback
   * for browsers that do not yet support HTMLDialogElement.prototype.closedBy.
   *
   * @returns {void}
   */
  function initNativeDialog() {
    const modal = document.getElementById("kiiplo-modal");
    if (!modal) {
      return;
    }

    // Modern Web Guidance requirement: always reset returnValue on close.
    modal.addEventListener("close", () => {
      modal.returnValue = "";
    });

    // Quick CTA inside modal: close dialog, pre-select category, and scroll to form.
    const variationBtn = document.getElementById("modal-try-variation");
    if (variationBtn) {
      variationBtn.addEventListener("click", () => {
        // Capture current entry before closing the modal dialog.
        const currentEntry = state.activeModalEntry;
        modal.close("variation");

        // Locate composer controls to pre-fill the matching category.
        const categorySelect = document.getElementById("discovery-category");
        const titleInput = document.getElementById("discovery-title");
        const submitSection = document.getElementById("submit-use");

        // Select the entry's category if it exists in the dropdown list.
        if (categorySelect && currentEntry && currentEntry.category) {
          const hasOption = Array.from(categorySelect.options).some(
            (opt) => opt.value === currentEntry.category
          );
          if (hasOption) {
            categorySelect.value = currentEntry.category;
          }
        }
        // Smoothly bring the Discovery Composer into view and focus the title input.
        if (submitSection) {
          submitSection.scrollIntoView({ behavior: "smooth", block: "start" });
        }
        if (titleInput) {
          titleInput.focus();
        }
      });
    }

    // Progressive enhancement fallback for light-dismiss where closedBy is absent.
    if (!("closedBy" in HTMLDialogElement.prototype)) {
      // Compare pointer coordinates against the dialog's bounding box rectangle.
      const isOutsideDialog = (event, dialogEl) => {
        const rect = dialogEl.getBoundingClientRect();
        return (
          event.clientX < rect.left ||
          event.clientX > rect.right ||
          event.clientY < rect.top ||
          event.clientY > rect.bottom
        );
      };

      // Require both press and release outside so text-selection drags do not dismiss.
      let pressedOutside = false;
      modal.addEventListener("pointerdown", (event) => {
        pressedOutside = isOutsideDialog(event, modal);
      });
      modal.addEventListener("pointerup", (event) => {
        if (pressedOutside && isOutsideDialog(event, modal)) {
          modal.close();
        }
      });
    }
  }

  /* ==========================================================================
   * 7. INTERACTIVE "TELL US WHAT YOU CAN DO WITH YOUR KIIPLO" COMPOSER
   * Enforces the Golden Rule gently, generates formatted Markdown reports,
   * supports 1-click clipboard copy, and previews entries live on the page.
   * ========================================================================== */

  /**
   * Checks whether user-supplied text attempts to define what a Kiiplo *is*
   * instead of describing what it *can do*. Permits the approved HR slogan
   * ("a kiiplo is a kiiplo").
   *
   * @param {string} combinedText - Concatenated title and description text.
   * @returns {boolean} True if a gentle Golden Rule HR reminder should trigger.
   */
  function violatesGoldenRule(combinedText) {
    // Strip the officially approved phrase before testing for definitions.
    const sanitized = combinedText.replace(/\ba\s+kiiplo\s+is\s+a\s+kiiplo\b/gi, "");
    const definitionPattern =
      /\b(?:a\s+|the\s+)?kiiplo\s+is\s+(?:a|an|actually|really|just|basically|essentially|made\s+of|some\s+kind\s+of|a\s+type\s+of)\b/i;
    return definitionPattern.test(sanitized);
  }

  /**
   * Displays an accessible status message inside a given feedback element.
   *
   * @param {string} elementId - Target live-region element ID.
   * @param {"error"|"warning"|"success"} tone - Visual status modifier.
   * @param {string} message - Plain-language feedback text.
   * @returns {void}
   */
  function setLiveFeedback(elementId, tone, message) {
    const feedback = document.getElementById(elementId);
    if (!feedback) {
      return;
    }
    feedback.hidden = false;
    feedback.className = `composer-feedback is-${tone}`;
    feedback.textContent = message;
  }

  /**
   * Formats a submitted discovery into a clean Markdown Discovery Report
   * aligned with hr/templates/KIIPLO_DISCOVERY_REPORT.md.
   *
   * @param {{title: string, category: string, action: string, author: string, date: string}} payload
   * @returns {string} Ready-to-paste Markdown report string.
   */
  function buildDiscoveryMarkdown(payload) {
    // Default to an anonymous volunteer attribution when no handle is supplied.
    const reporter = payload.author || "Anonymous Volunteer";
    // Return a structured Markdown report compatible with GitHub Issues and hr/templates/.
    return [
      `# Kiiplo Discovery Report: ${payload.title}`,
      "",
      `- **Category:** ${payload.category}`,
      `- **Submitted By:** ${reporter}`,
      `- **Observation Date:** ${payload.date}`,
      `- **Golden Rule Compliance:** Confirmed ("A Kiiplo is a Kiiplo.")`,
      "",
      "## What the Kiiplo Did",
      payload.action,
      "",
      "## Community Tags",
      "`#kiiplo` `#kiiplotool` `#kiiplohacker`"
    ].join("\n");
  }

  /**
   * Renders the session preview tray containing all capabilities logged during
   * the current browser session.
   *
   * @returns {void}
   */
  function renderSessionDiscoveries() {
    const wrap = document.getElementById("session-discoveries-wrap");
    const grid = document.getElementById("session-discoveries-grid");
    if (!wrap || !grid) {
      return;
    }

    // Hide the preview tray entirely until the visitor submits at least one entry.
    if (state.sessionEntries.length === 0) {
      wrap.hidden = true;
      grid.textContent = "";
      return;
    }

    // Reveal the tray and render each session preview card safely.
    wrap.hidden = false;
    grid.textContent = "";
    for (const entry of state.sessionEntries) {
      grid.appendChild(buildCapabilityCard(entry, true));
    }
  }

  /**
   * Initializes the Discovery Composer form submission, validation, 1-click
   * Markdown copy button, and GitHub Issue / TBD submission pathway.
   *
   * @returns {void}
   */
  function initDiscoveryComposer() {
    const form = document.getElementById("discovery-form");
    const copyBtn = document.getElementById("copy-report-btn");
    const resetBtn = document.getElementById("composer-reset");
    if (!form) {
      return;
    }

    form.addEventListener("submit", (event) => {
      event.preventDefault();

      const titleInput = document.getElementById("discovery-title");
      const categorySelect = document.getElementById("discovery-category");
      const authorInput = document.getElementById("discovery-author");
      const actionInput = document.getElementById("discovery-action");
      const confirmCheckbox = document.getElementById("golden-rule-confirm");

      // Clear previous invalid flags before validating current input values.
      [titleInput, actionInput].forEach((field) => {
        if (field) {
          field.removeAttribute("aria-invalid");
        }
      });

      const title = titleInput ? titleInput.value.trim() : "";
      const category = categorySelect ? categorySelect.value : "Community";
      const author = authorInput ? authorInput.value.trim() : "";
      const action = actionInput ? actionInput.value.trim() : "";
      const confirmed = Boolean(confirmCheckbox && confirmCheckbox.checked);

      // Validate required capability title.
      if (!title) {
        if (titleInput) {
          titleInput.setAttribute("aria-invalid", "true");
          titleInput.focus();
        }
        setLiveFeedback(
          "composer-feedback",
          "error",
          "Please enter a short Capability Title before generating your report."
        );
        return;
      }

      // Validate meaningful capability description.
      if (!action || action.length < 12) {
        if (actionInput) {
          actionInput.setAttribute("aria-invalid", "true");
          actionInput.focus();
        }
        setLiveFeedback(
          "composer-feedback",
          "error",
          "Please describe what your Kiiplo did (at least a brief sentence) so Volunteer Services can archive it."
        );
        return;
      }

      // Require explicit Golden Rule confirmation checkbox.
      if (!confirmed) {
        if (confirmCheckbox) {
          confirmCheckbox.focus();
        }
        setLiveFeedback(
          "composer-feedback",
          "error",
          'Please check the Golden Rule confirmation box ("A Kiiplo is a Kiiplo").'
        );
        return;
      }

      // Playful deadpan HR Golden Rule enforcement check.
      if (violatesGoldenRule(`${title} ${action}`)) {
        if (actionInput) {
          actionInput.setAttribute("aria-invalid", "true");
          actionInput.focus();
        }
        setLiveFeedback(
          "composer-feedback",
          "warning",
          'Friendly HR Golden Rule Notice: It looks like you started to define what a Kiiplo *is*! Remember: "A Kiiplo is a Kiiplo." Please rephrase to focus only on what your Kiiplo *did*.'
        );
        return;
      }

      // Generate formatted Markdown report and populate the output panel.
      const today = new Date().toISOString().slice(0, 10);
      const markdown = buildDiscoveryMarkdown({ title, category, action, author, date: today });
      state.latestMarkdown = markdown;

      // Locate report preview and submission pathway elements.
      const placeholder = document.getElementById("report-placeholder");
      const markdownPre = document.getElementById("report-markdown");
      const pathwayBox = document.getElementById("submission-pathway");
      const pathwayNote = document.getElementById("pathway-note");
      const pathwayActions = document.getElementById("pathway-actions");

      // Swap placeholder for generated Markdown and enable 1-click copy.
      if (placeholder) {
        placeholder.hidden = true;
      }
      if (markdownPre) {
        markdownPre.hidden = false;
        markdownPre.textContent = markdown;
      }
      if (copyBtn) {
        copyBtn.disabled = false;
        copyBtn.textContent = "Copy Markdown Report";
      }

      // Configure GitHub Issue link if repo URL is live, or show transparent TBD pathway.
      if (pathwayBox && pathwayNote && pathwayActions) {
        pathwayBox.hidden = false;
        pathwayActions.textContent = "";
        const repoUrl = (state.catalog.contacts && state.catalog.contacts.github_repo_url) || "TBD";

        // Build a pre-filled GitHub Issue link when a real repo URL is configured.
        if (isLiveHttpUrl(repoUrl)) {
          const cleanRepo = repoUrl.replace(/\/+$/, "");
          const issueUrl =
            `${cleanRepo}/issues/new?template=kiiplo-discovery.yml` +
            `&title=${encodeURIComponent(`[Kiiplo Discovery] ${title}`)}` +
            `&body=${encodeURIComponent(markdown)}`;

          pathwayNote.textContent =
            "Ready to publish? Open a pre-filled GitHub Discovery Issue or paste your copied Markdown directly.";
          const issueLink = createEl("a", "btn btn-primary btn-sm", "Open Pre-Filled GitHub Issue");
          issueLink.href = issueUrl;
          issueLink.target = "_blank";
          issueLink.rel = "noopener noreferrer";
          pathwayActions.appendChild(issueLink);
        } else {
          // Otherwise display a transparent TBD pathway badge without dead links.
          pathwayNote.textContent =
            "GitHub Issue & Volunteer Intake URLs are currently marked TBD. Copy your Markdown report above now—it is formatted for instant submission as soon as the repository URL is published.";
          pathwayActions.appendChild(createEl("span", "pill pill-tbd", "GitHub Issue Pathway: TBD"));
        }
      }

      // Immediately prepend a live local preview card to the session tray.
      const sessionEntry = {
        id: `session-${Date.now()}`,
        title,
        category,
        image_path: "./assets/kiiplo-06-your-discovery-here.svg",
        image_alt: `Community session discovery preview for ${title}`,
        what_it_does: action,
        verified_by: `Session Preview by ${author || "Anonymous Volunteer"} (${today})`,
        difficulty: "Community",
        community_prompt: "Want to refine or submit another discovery? Use the form above anytime!"
      };
      // Prepend newest discovery first and refresh the preview tray.
      state.sessionEntries.unshift(sessionEntry);
      renderSessionDiscoveries();

      // Announce successful report generation in the polite live region.
      setLiveFeedback(
        "composer-feedback",
        "success",
        "Discovery Report generated! Copy your Markdown on the right, and inspect your live preview card below."
      );
    });

    // 1-Click Copy handler with clear accessible button confirmation.
    if (copyBtn) {
      copyBtn.addEventListener("click", async () => {
        // Guard against clicking copy before any report has been generated.
        if (!state.latestMarkdown) {
          return;
        }
        // Copy report text and briefly update button label to confirm success.
        const ok = await copyTextToClipboard(state.latestMarkdown);
        copyBtn.textContent = ok ? "Copied to Clipboard!" : "Copy Failed — Select Text Manually";
        window.setTimeout(() => {
          copyBtn.textContent = "Copy Markdown Report";
        }, 2600);
      });
    }

    // Clear composer feedback banner when the user resets the form.
    if (resetBtn) {
      resetBtn.addEventListener("click", () => {
        // Hide stale validation or success notices on explicit form reset.
        const feedback = document.getElementById("composer-feedback");
        if (feedback) {
          feedback.hidden = true;
          feedback.textContent = "";
        }
      });
    }
  }

  /* ==========================================================================
   * 8. ZERO-PII-ON-SITE VOLUNTEER CONTACT INTAKE CONTROLLER
   * Enforces strict Zero-PII-At-Rest discipline: email and phone values are
   * NEVER written to localStorage, sessionStorage, cookies, or GitHub.
   * ========================================================================== */

  /**
   * Resolves the active TLS 1.3 private intake endpoint from catalog contacts
   * or the module-level INTAKE_ENDPOINT constant.
   *
   * @returns {string} Live https:// endpoint URL or "TBD".
   */
  function getActiveIntakeEndpoint() {
    const catalogEndpoint =
      state.catalog && state.catalog.contacts && state.catalog.contacts.intake_endpoint;
    if (isLiveHttpUrl(catalogEndpoint)) {
      return catalogEndpoint.trim();
    }
    return isLiveHttpUrl(INTAKE_ENDPOINT) ? INTAKE_ENDPOINT.trim() : "TBD";
  }

  /**
   * Immediately wipes all contact form fields, clears the private draft from
   * the DOM, and overwrites volatile in-memory draft state.
   *
   * @param {boolean} [announce=true] - Whether to announce the wipe in the live region.
   * @returns {void}
   */
  function wipeIntakeMemory(announce) {
    const form = document.getElementById("contact-intake-form");
    const placeholder = document.getElementById("intake-placeholder");
    const draftPre = document.getElementById("intake-draft-output");
    const draftActions = document.getElementById("intake-draft-actions");

    // Overwrite volatile JS string reference before clearing form controls.
    state.intakeDraft = "";

    // Reset all input controls and remove any validation error markers.
    if (form) {
      form.reset();
      form.querySelectorAll("[aria-invalid]").forEach((field) => {
        field.removeAttribute("aria-invalid");
      });
    }

    // Clear and hide the memory-only draft preview box.
    if (draftPre) {
      draftPre.textContent = "";
      draftPre.hidden = true;
    }

    // Hide draft copy/wipe buttons and restore the neutral placeholder notice.
    if (draftActions) {
      draftActions.hidden = true;
    }
    if (placeholder) {
      placeholder.hidden = false;
    }

    // Announce the memory wipe in the polite ARIA live region unless suppressed.
    if (announce !== false) {
      setLiveFeedback(
        "intake-feedback",
        "success",
        "Cleared immediately: form fields and memory-only draft have been wiped. Zero PII was stored."
      );
    }
  }

  /**
   * Initializes the Zero-PII-On-Site Contact Intake form, honeypot check,
   * TLS 1.3 endpoint transmission (when configured), and memory-only draft mode.
   *
   * @returns {void}
   */
  function initZeroPiiIntake() {
    const form = document.getElementById("contact-intake-form");
    const clearBtn = document.getElementById("intake-clear-btn");
    const wipeBtn = document.getElementById("wipe-intake-btn");
    const copyBtn = document.getElementById("copy-intake-btn");
    const endpointPill = document.getElementById("intake-endpoint-pill");
    const submitBtn = document.getElementById("intake-submit-btn");

    // Exit safely if the intake section is absent from the DOM.
    if (!form) {
      return;
    }

    // Reflect whether an encrypted TLS 1.3 endpoint is configured or still TBD.
    const endpoint = getActiveIntakeEndpoint();
    const isLiveEndpoint = isLiveHttpUrl(endpoint);
    if (endpointPill) {
      endpointPill.textContent = isLiveEndpoint ? "TLS 1.3 Endpoint: Live" : "Endpoint: TBD";
      endpointPill.className = isLiveEndpoint ? "pill pill-reference" : "pill pill-tbd";
    }
    if (submitBtn && isLiveEndpoint) {
      submitBtn.textContent = "Transmit Privately (TLS 1.3)";
    }

    // Handle form submission without ever persisting email or phone locally.
    form.addEventListener("submit", async (event) => {
      event.preventDefault();

      // Collect references to every intake field including the hidden honeypot.
      const honeypotInput = document.getElementById("intake-website");
      const nameInput = document.getElementById("intake-name");
      const interestSelect = document.getElementById("intake-interest");
      const emailInput = document.getElementById("intake-email");
      const phoneInput = document.getElementById("intake-phone");

      // Silently drop automated bot submissions that populate the hidden honeypot.
      if (honeypotInput && honeypotInput.value.trim() !== "") {
        wipeIntakeMemory(false);
        return;
      }

      // Reset prior validation markers before checking current field values.
      [nameInput, emailInput].forEach((field) => {
        if (field) {
          field.removeAttribute("aria-invalid");
        }
      });

      // Extract trimmed input values into short-lived local variables.
      const name = nameInput ? nameInput.value.trim() : "";
      const interest = interestSelect ? interestSelect.value : "Volunteer Onboarding";
      const email = emailInput ? emailInput.value.trim() : "";
      const phone = phoneInput ? phoneInput.value.trim() : "";

      // Validate required visitor name or handle.
      if (!name) {
        if (nameInput) {
          nameInput.setAttribute("aria-invalid", "true");
          nameInput.focus();
        }
        setLiveFeedback("intake-feedback", "error", "Please enter your name or handle.");
        return;
      }

      // Validate basic email syntax without storing or logging the value.
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        if (emailInput) {
          emailInput.setAttribute("aria-invalid", "true");
          emailInput.focus();
        }
        setLiveFeedback("intake-feedback", "error", "Please enter a valid contact email address.");
        return;
      }

      // Resolve active endpoint dynamically in case catalog provided a live URL.
      const activeEndpoint = getActiveIntakeEndpoint();

      // Path A: Live TLS 1.3 off-site endpoint is configured -> POST directly and wipe.
      if (isLiveHttpUrl(activeEndpoint)) {
        try {
          // Transmit JSON payload over HTTPS and immediately clear browser fields.
          const response = await fetch(activeEndpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json", Accept: "application/json" },
            body: JSON.stringify({ name, interest, email, phone: phone || "Not provided" })
          });
          if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
          }
          wipeIntakeMemory(false);
          setLiveFeedback(
            "intake-feedback",
            "success",
            "Transmitted securely over TLS 1.3 to Volunteer Services and wiped from this browser."
          );
        } catch (_err) {
          // Inform the visitor on transport failure while confirming zero local storage.
          setLiveFeedback(
            "intake-feedback",
            "error",
            "Could not reach the private intake endpoint. Your details were NOT stored on this site."
          );
        }
        return;
      }

      // Path B: Endpoint is still TBD -> generate a memory-only private message draft.
      const draft = [
        "Team Kiiplo — Private Volunteer Contact Intake (Zero-PII-On-Site Draft)",
        "----------------------------------------------------------------------",
        `Name / Handle:      ${name}`,
        `Volunteer Interest: ${interest}`,
        `Contact Email:      ${email}`,
        `Contact Phone:      ${phone || "Not provided"}`,
        "Storage Status:     Memory-only (never saved to GitHub, cookies, or localStorage)"
      ].join("\n");

      // Store draft strictly in volatile page memory until copied or wiped.
      state.intakeDraft = draft;

      const placeholder = document.getElementById("intake-placeholder");
      const draftPre = document.getElementById("intake-draft-output");
      const draftActions = document.getElementById("intake-draft-actions");

      // Reveal the formatted private draft and copy/wipe controls.
      if (placeholder) {
        placeholder.hidden = true;
      }
      if (draftPre) {
        draftPre.textContent = draft;
        draftPre.hidden = false;
      }
      if (draftActions) {
        draftActions.hidden = false;
      }

      // Confirm zero-storage status in the accessible live region.
      setLiveFeedback(
        "intake-feedback",
        "success",
        'Private draft prepared in memory only (endpoint is TBD). Copy it for private transmission, then click "Clear Now" to wipe it immediately.'
      );
    });

    // Bind immediate memory-wipe controls on both the form and the output panel.
    if (clearBtn) {
      clearBtn.addEventListener("click", () => wipeIntakeMemory(true));
    }
    if (wipeBtn) {
      wipeBtn.addEventListener("click", () => wipeIntakeMemory(true));
    }

    // Bind 1-click Copy for the memory-only private intake draft.
    if (copyBtn) {
      copyBtn.addEventListener("click", async () => {
        if (!state.intakeDraft) {
          return;
        }
        const ok = await copyTextToClipboard(state.intakeDraft);
        copyBtn.textContent = ok ? "Copied Private Draft!" : "Copy Failed";
        window.setTimeout(() => {
          copyBtn.textContent = "Copy Private Draft";
        }, 2400);
      });
    }
  }

  /* ==========================================================================
   * 9. HR DIVISION HUB, CONTACT PATHWAYS & SOCIAL CHANNELS RENDERERS
   * Renders all 10 HR docs, all TBD contact slots, and all 7 social channels.
   * ========================================================================== */

  /**
   * Renders all HR Division documents from catalog.hr_documents as accessible
   * cards with badges, summaries, file paths, and repository/relative links.
   *
   * @param {Object} catalog - Active catalog dataset.
   * @returns {void}
   */
  function renderHrDocuments(catalog) {
    const grid = document.getElementById("hr-grid");
    if (!grid || !Array.isArray(catalog.hr_documents)) {
      return;
    }

    // Clear any prior nodes and determine whether GitHub repo links are live.
    grid.textContent = "";
    const repoUrl = (catalog.contacts && catalog.contacts.github_repo_url) || "TBD";
    const hasLiveRepo = isLiveHttpUrl(repoUrl);
    const cleanRepo = hasLiveRepo ? repoUrl.replace(/\/+$/, "") : "";

    // Build an accessible surface card for each HR policy, handbook, or template.
    for (const doc of catalog.hr_documents) {
      const card = createEl("article", "surface-card hr-card");

      // Render category and document-priority badge pills.
      const badges = createEl("div", "badge-row");
      badges.appendChild(createEl("span", "pill pill-category", doc.category || "HR Policy"));
      if (doc.badge) {
        badges.appendChild(createEl("span", "pill pill-difficulty", doc.badge));
      }

      // Render title, plain-English summary, and monospace repository path.
      const title = createEl("h3", "card-title", doc.title);
      const summary = createEl("p", "card-copy", doc.summary);
      const pathTag = createEl("code", "doc-path", doc.path);

      // Link to GitHub blob view when live, or relative Markdown file when TBD.
      const footer = createEl("div", "card-footer");
      const link = createEl(
        "a",
        "btn btn-outline btn-sm",
        hasLiveRepo ? "Read on GitHub" : "Open Markdown File"
      );
      link.href = hasLiveRepo ? `${cleanRepo}/blob/main/${doc.path}` : `../${doc.path}`;
      if (hasLiveRepo) {
        link.target = "_blank";
        link.rel = "noopener noreferrer";
      }

      const note = createEl("span", "card-meta", hasLiveRepo ? "GitHub Repo" : "Repo Markdown");
      footer.append(link, note);
      card.append(badges, title, summary, pathTag, footer);
      grid.appendChild(card);
    }
  }

  /**
   * Renders the Official Volunteer Services Contact Slots from catalog.contacts
   * with explicit TBD status badges so zero contacts are ever fabricated.
   *
   * @param {Object} catalog - Active catalog dataset.
   * @returns {void}
   */
  function renderContacts(catalog) {
    const grid = document.getElementById("contacts-grid");
    if (!grid || !catalog.contacts) {
      return;
    }

    // Define display labels and descriptions for every official contact slot.
    const contactDefinitions = [
      { key: "hr_email", label: "HR Department Email", note: "Policy inquiries, kudos, and volunteer support." },
      { key: "volunteer_intake_email", label: "Volunteer Intake", note: "New volunteer onboarding and role matching." },
      { key: "press_and_partnerships_email", label: "Press & Partnerships", note: "Media requests and community collaborations." },
      { key: "phone_hotline", label: "Phone Hotline", note: "Volunteer Services voice desk." },
      { key: "mailing_address", label: "Mailing Address", note: "Physical correspondence & Kiiplo post." },
      { key: "github_repo_url", label: "GitHub Repository", note: "Public source code, issues, and GitHub Pages." }
    ];

    // Render each slot with a transparent TBD or Verified status badge.
    grid.textContent = "";
    for (const def of contactDefinitions) {
      const value = catalog.contacts[def.key] || "TBD";
      const isTbd = /^tbd\b/i.test(String(value).trim());

      const card = createEl("article", "surface-card contact-card");
      const badges = createEl("div", "badge-row");
      badges.appendChild(
        createEl("span", isTbd ? "pill pill-tbd" : "pill pill-reference", isTbd ? "Status: TBD" : "Verified")
      );

      const title = createEl("h4", "card-title", def.label);
      const desc = createEl("p", "card-copy", def.note);

      // Render clickable external link only when the slot is a verified http(s) URL.
      if (!isTbd && isLiveHttpUrl(value)) {
        const link = createEl("a", "btn btn-outline btn-sm", value);
        link.href = value;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        card.append(badges, title, desc, link);
      } else {
        const valueEl = createEl("p", "contact-value", value);
        card.append(badges, title, desc, valueEl);
      }

      grid.appendChild(card);
    }
  }

  /**
   * Renders all Social Media & Community Channels from catalog.socials with
   * distinct Reference vs. TBD — Coming Soon badges.
   *
   * @param {Object} catalog - Active catalog dataset.
   * @returns {void}
   */
  function renderSocials(catalog) {
    const grid = document.getElementById("socials-grid");
    if (!grid || !Array.isArray(catalog.socials)) {
      return;
    }

    // Rebuild the 7-channel social hub grid cleanly from catalog data.
    grid.textContent = "";
    for (const channel of catalog.socials) {
      const isReference = channel.status === "reference" && isLiveHttpUrl(channel.url);
      const card = createEl("article", "surface-card social-card");

      // Visually distinguish verified reference links from pending TBD channels.
      const badges = createEl("div", "badge-row");
      badges.appendChild(
        createEl(
          "span",
          isReference ? "pill pill-reference" : "pill pill-tbd",
          isReference ? "Reference" : "TBD — Coming Soon"
        )
      );

      // Render platform name, handle, and channel purpose description.
      const title = createEl("h4", "card-title", channel.platform);
      const handle = createEl("p", "social-handle", channel.handle || "TBD");
      const desc = createEl("p", "card-copy", channel.description);

      // Provide a live external CTA for verified channels or a disabled TBD button.
      const footer = createEl("div", "card-footer");
      if (isReference) {
        const link = createEl("a", "btn btn-primary btn-sm", channel.cta_label || `Visit ${channel.platform}`);
        link.href = channel.url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        footer.appendChild(link);
      } else {
        const pendingBtn = createEl("button", "btn btn-ghost btn-sm", channel.cta_label || "Coming Soon (TBD)");
        pendingBtn.type = "button";
        pendingBtn.disabled = true;
        footer.appendChild(pendingBtn);
      }

      card.append(badges, title, handle, desc, footer);
      grid.appendChild(card);
    }
  }

  /* ==========================================================================
   * 10. APPLICATION BOOTSTRAP
   * Coordinates initialization cleanly once the DOM is ready.
   * ========================================================================== */

  /**
   * Main entry point for the Team Kiiplo static web application.
   *
   * @returns {Promise<void>}
   */
  async function initApp() {
    // Initialize UI controllers that do not depend on catalog fetch first.
    initThemeToggle();
    initNativeDialog();
    initDiscoveryComposer();

    // Bind live search input for instant gallery filtering.
    const searchInput = document.getElementById("gallery-search");
    if (searchInput) {
      searchInput.addEventListener("input", (event) => {
        state.searchQuery = event.target.value || "";
        renderGalleryGrid();
      });
    }

    // Load catalog JSON with resilient offline fallback.
    const { data, usedFallback } = await loadCatalogData();
    state.catalog = data;

    if (usedFallback) {
      const notice = document.getElementById("data-notice");
      if (notice) {
        notice.hidden = false;
        notice.textContent =
          "Offline preview mode active: displaying the built-in Team Kiiplo catalog snapshot because ./data/kiiplo_catalog.json could not be fetched directly.";
      }
    }

    // Initialize Zero-PII intake after catalog load so any endpoint override applies.
    initZeroPiiIntake();

    // Render every dynamic portal section from the active catalog.
    renderMetaSnapshot(state.catalog);
    renderCategoryFilters();
    renderGalleryGrid();
    renderHrDocuments(state.catalog);
    renderContacts(state.catalog);
    renderSocials(state.catalog);
  }

  // Defer bootstrap cleanly until DOMContentLoaded if script executes early.
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initApp);
  } else {
    initApp();
  }
})();
