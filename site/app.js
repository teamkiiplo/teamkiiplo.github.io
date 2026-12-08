"use strict";
/**
 * ============================================================================
 * PROGRAM / FILE: src/app.ts
 * PROGRAMMER:     Team Kiiplo Frontend Architecture (TWU LLC)
 * LAST MODIFIED:  2026-12-08
 * PURPOSE:        Main controller for the Team Kiiplo v3 calm, warm community
 *                 portal. Manages sunlit-paper / gentle-night theme switching,
 *                 tabbed navigation with conditional Back history, the subtle
 *                 Surprise Me prompt, the 6-photo real Kiiplo gallery + native
 *                 <dialog> lightbox, the cozy Share a Use report builder, the
 *                 HR handbook index, the Zero-PII-at-Rest contact intake form,
 *                 official links directory, and Cookies & Privacy dialog.
 *
 * ENGINEERING INVARIANTS:
 *   - DOM XSS Prevention: Every dynamic string uses textContent or pure DOM
 *     builders (createEl / replaceChildren). innerHTML is never touched.
 *   - Zero-PII-at-Rest: Only allowlisted UI preferences (kiiplo-theme and
 *     kiiplo-tab) touch localStorage. Contact payloads remain strictly in RAM.
 *   - Accessibility: Enforces WAI-ARIA roving tabindex on tabs, polite live
 *     regions, and focus restoration on native <dialog> close.
 * ============================================================================
 */
/// <reference path="./types.ts" />
/// <reference path="./security.ts" />
/// <reference path="./moderation.ts" />
// Encapsulate all runtime state inside an IIFE so no symbols leak onto window.
(function initTeamKiiploPortal() {
    "use strict";
    // --------------------------------------------------------------------------
    // 1. Verified Static Data for the Calm "Surprise Me" Prompt
    //    Honors the Golden Rule: never define what a Kiiplo is, only what it does.
    // --------------------------------------------------------------------------
    /**
     * Short, friendly Kiiplo capability ideas shown beside the Surprise Me button.
     * Each entry stays concise so the hero remains calm and readable in one line.
     */
    const RANDOM_USES = [
        {
            // Real field footage entry #1 from Prof. Eaplo's YouTube Shorts.
            label: "Soft Cheese Protocol",
            tag: "@kiiplobyeaplo",
            note: "Glides through delicate cheese boards with calm East London precision.",
        },
        {
            // Real field footage entry #2 from Prof. Eaplo's YouTube Shorts.
            label: "Friday Fry Duty",
            tag: "@kiiplobyeaplo",
            note: "Steady hands and golden-crisp kitchen poise beside the fryer.",
        },
        {
            // Real field footage entry #3 from Prof. Eaplo's YouTube Shorts.
            label: "Pizza Night Readiness",
            tag: "@kiiplobyeaplo",
            note: "From dough bench to final slice without ever breaking character.",
        },
        {
            // Verified hashtag mission from Prof. Eaplo's handmade-in-UK showcase.
            label: "Supermarket #trolleyhack",
            tag: "#trolleyhack",
            note: "Unlocks everyday shopping trolley missions straight from your pocket.",
        },
        {
            // Verified kitchen rescue hashtag from official community field demos.
            label: "Kitchen #detergentscraper",
            tag: "#detergentscraper",
            note: "Rescues stubborn dish duty with calm, methodical composure.",
        },
        {
            // Verified creative studio hashtag from Prof. Eaplo's indefinite-use demo.
            label: "Studio #guitarpickholder",
            tag: "#guitarpickholder",
            note: "Keeps your favorite guitar picks staged and ready for the next riff.",
        },
        {
            // Verified desktop organization hashtag from official Shorts archive.
            label: "Desk #todolistholder",
            tag: "#todolistholder",
            note: "Holds your daily checklist upright so priorities never wander off.",
        },
        {
            // Official HR Field Observation #003 for volunteer workstation morale.
            label: "Desk Morale Anchor",
            tag: "HR Verified",
            note: "Quiet executive presence beside your keyboard that calms inbox panic.",
        },
    ];
    // --------------------------------------------------------------------------
    // 2. Application Runtime State (Held Strictly in Volatile RAM)
    //    Only kiiplo-theme and kiiplo-tab ever touch browser localStorage.
    // --------------------------------------------------------------------------
    /** Active visual theme ("paper" warm sunlit cream by default). */
    let activeTheme = "paper";
    /** Current index inside RANDOM_USES for the Surprise Me hero line. */
    let randomUseIndex = 0;
    /** Parsed catalog payload loaded from ./data/kiiplo_catalog.json. */
    let catalogData = null;
    /** Triggering photo card element so focus returns cleanly on modal close. */
    let lastFocusedTrigger = null;
    /**
     * Community Uses wall API base URL. Remains "TBD" until the Cloudflare
     * Worker is deployed with D1/KV storage and server-side moderator secrets.
     */
    const WALL_API_ENDPOINT = "TBD";
    /** Live or session-only Community Uses entries held in volatile RAM. */
    let communityUses = [];
    /** Entry ID currently targeted by the Moderator Console in delete mode. */
    let pendingTakedownId = null;
    /** Active Moderator Console mode: "queue" (approve/delete) or "remove". */
    let moderatorModalMode = "queue";
    /** Pending submissions fetched for moderator review, held strictly in RAM. */
    let pendingSubmissions = [];
    /** Ephemeral moderator credential held only while modal is open; wiped on close. */
    let ephemeralModAuth = null;
    /** Trigger button for the Moderator Console dialog so focus restores on close. */
    let lastTakedownTrigger = null;
    /** Currently active tab ID tracked in volatile RAM for Back navigation. */
    let activeTabId = null;
    /** Bounded in-app tab history stack powering the conditional Back button. */
    const tabHistoryStack = [];
    /** Maximum number of prior tab visits retained in volatile RAM. */
    const MAX_TAB_HISTORY = 20;
    /** Human-readable tab names used for accessible Back button labels. */
    const TAB_LABELS = {
        gallery: "Photos",
        share: "Share a Use",
        hr: "HR Desk",
        join: "Join & Links",
    };
    // --------------------------------------------------------------------------
    // 3. Theme Switching (Warm Sunlit Paper Default vs. Gentle Night Mode)
    //    Persists only the non-PII enum token under "kiiplo-theme".
    // --------------------------------------------------------------------------
    /**
     * Apply the chosen theme to <html>, update the Night/Day toggle button label,
     * and persist the non-PII preference in localStorage under "kiiplo-theme".
     *
     * @param theme Target visual theme ("paper" sunlit cream or "dark" night).
     */
    function applyTheme(theme) {
        activeTheme = theme;
        // Update root data-theme attribute so CSS custom properties swap cleanly.
        document.documentElement.setAttribute("data-theme", theme);
        // Persist strictly the non-PII theme enum token; never store user data.
        writeSafePreference("kiiplo-theme", theme);
        // Sync the header toggle button text and aria-pressed state safely.
        const toggleBtn = document.getElementById("theme-toggle");
        if (toggleBtn) {
            const isNight = theme === "dark";
            toggleBtn.setAttribute("aria-pressed", String(isNight));
            toggleBtn.textContent = isNight ? "Day" : "Night";
        }
    }
    /**
     * Initialize visual theme from localStorage, defaulting to Warm Sunlit Paper.
     */
    function initTheme() {
        const saved = readSafePreference("kiiplo-theme");
        const initial = saved === "dark" ? "dark" : "paper";
        applyTheme(initial);
        // Toggle gently between Warm Sunlit Paper and Night mode on click.
        const toggleBtn = document.getElementById("theme-toggle");
        if (toggleBtn) {
            toggleBtn.addEventListener("click", () => {
                applyTheme(activeTheme === "paper" ? "dark" : "paper");
            });
        }
    }
    // --------------------------------------------------------------------------
    // 4. Clean 4-Tab Navigation & Conditional Back History
    //    Keeps the header uncluttered by revealing Back only after navigation.
    // --------------------------------------------------------------------------
    /**
     * Type guard verifying whether an arbitrary string is a valid StudioTabId.
     * Blocks untrusted URL hashes or stale storage values from breaking tabs.
     *
     * @param value Raw candidate tab identifier from hash, attribute, or storage.
     * @returns True when value matches one of the four allowlisted tab IDs.
     */
    function isStudioTab(value) {
        return (value === "gallery" ||
            value === "share" ||
            value === "hr" ||
            value === "join");
    }
    /**
     * Sync the conditional header Back button with the in-app history stack.
     * Remains strictly hidden on first load until the visitor changes tabs.
     */
    function updateBackButtonState() {
        const backBtn = document.getElementById("nav-back-btn");
        if (!backBtn) {
            return;
        }
        // Inspect the top history entry without mutating the stack.
        const previousTab = tabHistoryStack[tabHistoryStack.length - 1];
        if (!previousTab) {
            backBtn.hidden = true;
            backBtn.setAttribute("aria-label", "Go back to previous tab");
            return;
        }
        // Reveal the Back button with an explicit destination hint for screen readers.
        backBtn.hidden = false;
        const label = TAB_LABELS[previousTab];
        backBtn.setAttribute("aria-label", `Go back to ${label}`);
        backBtn.title = `Back to ${label}`;
    }
    /**
     * Activate a tab panel, update WAI-ARIA tablist attributes, maintain the
     * bounded Back stack, and persist the non-PII tab choice under "kiiplo-tab".
     *
     * @param tabId Validated tab identifier to reveal.
     * @param moveFocus When true, moves keyboard focus to the active tab button.
     * @param recordHistory When true, pushes the departing tab onto the Back stack.
     */
    function activateTab(tabId, moveFocus, recordHistory = true) {
        // Push the previous tab onto the bounded history stack for Back navigation.
        if (recordHistory && activeTabId !== null && activeTabId !== tabId) {
            tabHistoryStack.push(activeTabId);
            if (tabHistoryStack.length > MAX_TAB_HISTORY) {
                tabHistoryStack.shift();
            }
        }
        activeTabId = tabId;
        updateBackButtonState();
        // Persist only the allowlisted tab ID so return visits resume cleanly.
        writeSafePreference("kiiplo-tab", tabId);
        // Update aria-selected, roving tabindex, and active pill highlight.
        const tabButtons = document.querySelectorAll("[data-tab-target]");
        tabButtons.forEach((btn) => {
            const target = btn.getAttribute("data-tab-target");
            const isSelected = target === tabId;
            btn.setAttribute("aria-selected", String(isSelected));
            btn.setAttribute("tabindex", isSelected ? "0" : "-1");
            btn.classList.toggle("is-active", isSelected);
            if (isSelected && moveFocus) {
                btn.focus();
            }
        });
        // Show only the selected panel and hide all sibling panels cleanly.
        const panels = document.querySelectorAll("[data-tab-panel]");
        panels.forEach((panel) => {
            const panelId = panel.getAttribute("data-tab-panel");
            const isVisible = panelId === tabId;
            panel.hidden = !isVisible;
            panel.classList.toggle("is-visible", isVisible);
        });
    }
    /**
     * Wire click, keyboard roving-tabindex, Back button, and brand jump links.
     */
    function initTabs() {
        const tabButtons = Array.from(document.querySelectorAll("[data-tab-target]"));
        // Priority: URL hash (#gallery/#share/#hr/#join), saved preference, Photos.
        const hashTab = window.location.hash.replace("#", "").toLowerCase();
        const savedTab = readSafePreference("kiiplo-tab");
        const initialTab = isStudioTab(hashTab)
            ? hashTab
            : isStudioTab(savedTab)
                ? savedTab
                : "gallery";
        // Boot directly into the resolved initial tab with an empty Back stack.
        activateTab(initialTab, false, false);
        // Wire the conditional header Back button to pop the prior tab in place.
        const backBtn = document.getElementById("nav-back-btn");
        if (backBtn) {
            backBtn.addEventListener("click", () => {
                const previousTab = tabHistoryStack.pop();
                if (previousTab) {
                    activateTab(previousTab, false, false);
                }
                else {
                    updateBackButtonState();
                }
            });
        }
        // Wire each tab button for both pointer clicks and WAI-ARIA keyboard nav.
        tabButtons.forEach((btn, idx) => {
            // Activate clicked tab when its data-tab-target matches our allowlist.
            btn.addEventListener("click", () => {
                const target = btn.getAttribute("data-tab-target");
                if (isStudioTab(target)) {
                    activateTab(target, false);
                }
            });
            // Standard WAI-ARIA tablist keyboard support (ArrowLeft/Right, Home, End).
            btn.addEventListener("keydown", (event) => {
                if (tabButtons.length === 0) {
                    return;
                }
                // Compute target index wrapping cleanly across the 4 studio tabs.
                let nextIndex = idx;
                if (event.key === "ArrowRight") {
                    nextIndex = (idx + 1) % tabButtons.length;
                }
                else if (event.key === "ArrowLeft") {
                    nextIndex = (idx - 1 + tabButtons.length) % tabButtons.length;
                }
                else if (event.key === "Home") {
                    nextIndex = 0;
                }
                else if (event.key === "End") {
                    nextIndex = tabButtons.length - 1;
                }
                else {
                    return;
                }
                // Prevent page scrolling and move keyboard focus to the newly active tab.
                event.preventDefault();
                const nextBtn = tabButtons[nextIndex];
                const nextTarget = nextBtn ? nextBtn.getAttribute("data-tab-target") : null;
                if (isStudioTab(nextTarget)) {
                    activateTab(nextTarget, true);
                }
            });
        });
        // Clicking the Team Kiiplo brand name returns calmly to the Photos tab.
        const jumpButtons = document.querySelectorAll("[data-jump-tab]");
        jumpButtons.forEach((el) => {
            el.addEventListener("click", () => {
                // Validate jump target against StudioTabId and scroll smoothly to top.
                const target = el.getAttribute("data-jump-tab");
                if (isStudioTab(target)) {
                    activateTab(target, false);
                    window.scrollTo({ top: 0, behavior: "smooth" });
                }
            });
        });
    }
    // --------------------------------------------------------------------------
    // 5. Calm Hero "Surprise Me" Single-Line Idea Prompt
    //    Displays one quiet Kiiplo use right beside the button with zero noise.
    // --------------------------------------------------------------------------
    /**
     * Render the active RandomUseEntry into the single-line hero readout.
     * Writes strictly via textContent so no HTML injection is ever possible.
     */
    function renderSurpriseLine() {
        const entry = RANDOM_USES[randomUseIndex];
        const readoutEl = document.getElementById("ticker-readout");
        if (!entry || !readoutEl) {
            return;
        }
        // Format as a single calm sentence without badges or animations.
        readoutEl.textContent = `${entry.label}: ${entry.note}`;
    }
    /**
     * Wire the Surprise Me button to pick a fresh Kiiplo idea on every click.
     */
    function initSurprisePrompt() {
        renderSurpriseLine();
        const surpriseBtn = document.getElementById("random-use-btn");
        if (!surpriseBtn) {
            return;
        }
        surpriseBtn.addEventListener("click", () => {
            // Advance by a random non-zero step so every click shows a new idea.
            let nextIdx = (randomUseIndex + 1) % RANDOM_USES.length;
            if (RANDOM_USES.length > 2) {
                const randomStep = 1 + Math.floor(Math.random() * (RANDOM_USES.length - 1));
                nextIdx = (randomUseIndex + randomStep) % RANDOM_USES.length;
            }
            randomUseIndex = nextIdx;
            renderSurpriseLine();
        });
    }
    // --------------------------------------------------------------------------
    // 6. Tab 1: Photos (6 Real Kiiplo Photos + Clean Native <dialog> Lightbox)
    //    Displays only Prof. Eaplo's 6 real photographs with zero HUD clutter.
    // --------------------------------------------------------------------------
    /**
     * Identify verified real-world Kiiplo photographs from Prof. Eaplo.
     *
     * @param item Catalog gallery record to evaluate.
     * @returns True when the entry represents real @kiiplobyeaplo field footage.
     */
    function isRealPhoto(item) {
        return item.id.startsWith("kiiplo-real-") || Boolean(item.source_url);
    }
    /**
     * Strip redundant parenthetical suffixes from catalog photo titles so each
     * card reads naturally like a warm human photo caption.
     *
     * @param rawTitle Raw title string from kiiplo_catalog.json.
     * @returns Clean, concise display title.
     */
    function formatPhotoTitle(rawTitle) {
        return rawTitle.replace(" (Real Field Footage)", "").trim();
    }
    /**
     * Render the clean 3-column grid of the 6 real Kiiplo photos using pure DOM
     * creation (zero innerHTML). Each card shows only a 4:3 photo, title, and note.
     */
    function renderPhotoGrid() {
        const grid = document.getElementById("gallery-grid");
        if (!grid || !catalogData) {
            return;
        }
        // Isolate the 6 real Kiiplo photos from Prof. Eaplo for a calm, real grid.
        const realPhotos = catalogData.gallery.filter(isRealPhoto);
        grid.replaceChildren();
        realPhotos.forEach((item) => {
            const cleanTitle = formatPhotoTitle(item.title);
            // Native <button> card preserves full keyboard and screen-reader semantics.
            const cardBtn = createEl("button", "photo-card");
            cardBtn.type = "button";
            cardBtn.setAttribute("aria-label", `View photo: ${cleanTitle}`);
            // Clean 4:3 rounded photograph container with sanitized local asset path.
            const frame = createEl("div", "photo-frame");
            const img = createEl("img", "photo-img");
            img.src = sanitizeLocalAssetPath(item.image_path);
            img.alt = item.image_alt;
            img.loading = "lazy";
            img.decoding = "async";
            frame.appendChild(img);
            // Minimal card body: short title + 1-line calm note, zero badges or tags.
            const body = createEl("div", "photo-body");
            const titleEl = createEl("h2", "photo-title", cleanTitle);
            const noteEl = createEl("p", "photo-note", item.what_it_does);
            body.appendChild(titleEl);
            body.appendChild(noteEl);
            cardBtn.appendChild(frame);
            cardBtn.appendChild(body);
            // Clicking any photo opens the clean native <dialog> lightbox.
            cardBtn.addEventListener("click", () => {
                openPhotoModal(item, cardBtn);
            });
            grid.appendChild(cardBtn);
        });
    }
    /**
     * Populate and open the native <dialog id="kiiplo-modal"> photo lightbox.
     * Sanitizes both local asset path and external YouTube Short URL safely.
     *
     * @param item Selected real Kiiplo photo entry.
     * @param trigger Photo card button that opened the dialog.
     */
    function openPhotoModal(item, trigger) {
        const modal = document.getElementById("kiiplo-modal");
        if (!modal) {
            return;
        }
        // Capture trigger element so keyboard focus returns smoothly when closed.
        lastFocusedTrigger = trigger;
        const imgEl = document.getElementById("modal-img");
        const titleEl = document.getElementById("modal-title");
        const descEl = document.getElementById("modal-desc");
        const shortLink = document.getElementById("modal-short-link");
        // Populate the lightbox image, caption, and description via safe DOM APIs.
        if (imgEl) {
            // Sanitize local asset path to guarantee only ./assets/* files load.
            imgEl.src = sanitizeLocalAssetPath(item.image_path);
            imgEl.alt = item.image_alt;
        }
        if (titleEl) {
            // Strip redundant parenthetical suffixes from the modal heading.
            titleEl.textContent = formatPhotoTitle(item.title);
        }
        if (descEl) {
            // Render field observation text strictly via textContent.
            descEl.textContent = item.what_it_does;
        }
        // Show the "Watch Short on YouTube" button only for allowlisted HTTPS links.
        if (shortLink) {
            const safeShortUrl = sanitizeExternalUrl(item.source_url);
            if (safeShortUrl) {
                // Reveal verified YouTube Short button with sanitized HTTPS href.
                shortLink.href = safeShortUrl;
                shortLink.hidden = false;
            }
            else {
                // Strip href and hide button completely when no source URL exists.
                shortLink.removeAttribute("href");
                shortLink.hidden = true;
            }
        }
        // Clear stale returnValue before opening the native top-layer dialog.
        modal.returnValue = "";
        if (!modal.open) {
            modal.showModal();
        }
    }
    /**
     * Wire close button, returnValue cleanup, backdrop click, and focus return
     * for the native <dialog id="kiiplo-modal"> photo lightbox.
     */
    function initPhotoModal() {
        const modal = document.getElementById("kiiplo-modal");
        const closeBtn = document.getElementById("modal-close-btn");
        if (!modal) {
            return;
        }
        if (closeBtn) {
            closeBtn.addEventListener("click", () => {
                modal.close();
            });
        }
        // Always clear returnValue on close and restore focus to the photo card.
        modal.addEventListener("close", () => {
            modal.returnValue = "";
            if (lastFocusedTrigger) {
                lastFocusedTrigger.focus();
                lastFocusedTrigger = null;
            }
        });
        // Backdrop click fallback for browsers without native closedby="any".
        modal.addEventListener("click", (event) => {
            if (event.target === modal) {
                modal.close();
            }
        });
    }
    // --------------------------------------------------------------------------
    // 7. Tab 2: Share a Use (Cozy Centered Form + Copyable Output on Submit)
    //    Validates inputs, honors the Golden Rule, and builds clean Markdown.
    // --------------------------------------------------------------------------
    /**
     * Build the clean copyable Markdown report from sanitized form inputs.
     *
     * @param title Sanitized discovery title.
     * @param actionText Sanitized description of what the Kiiplo accomplished.
     * @param handle Sanitized volunteer name or anonymous fallback.
     * @returns Clean Markdown report ready for clipboard copy or GitHub Issues.
     */
    function formatShareReport(title, actionText, handle) {
        return [
            `## Kiiplo Discovery: ${title}`,
            `- **Shared By:** ${handle}`,
            `- **Golden Rule:** Confirmed (describes what a Kiiplo can do)`,
            "",
            "### What My Kiiplo Did",
            actionText,
            "",
            "> *One tool, indefinite use. Team Kiiplo Community*",
        ].join("\n");
    }
    // --------------------------------------------------------------------------
    // 7a. Moderation Alert Banner, Community Uses Wall & Moderator Takedown
    //     Coordinates client + Worker moderation feedback, session/live wall
    //     rendering, and zero-secret server-verified moderator takedowns.
    // --------------------------------------------------------------------------
    /**
     * Display the accessible moderation alert banner naming the exact blocked
     * word, language/category, and polite guidance so the user can fix it.
     * Moves keyboard focus to the alert container for screen-reader immediacy.
     *
     * @param result Blocking ModerationResult from client or Worker check.
     */
    function showModerationAlert(result) {
        const alertEl = document.getElementById("moderation-alert");
        if (!alertEl) {
            return;
        }
        // Build structured alert content via pure DOM nodes (zero innerHTML).
        const lead = createEl("strong", "moderation-alert-lead", `Blocked word: "${result.matchedWord}" (${result.language})`);
        const detail = createEl("span", "moderation-alert-detail", result.reason);
        // Replace any previous alert text atomically and move focus to the banner.
        alertEl.replaceChildren(lead, detail);
        alertEl.hidden = false;
        alertEl.focus();
    }
    /**
     * Hide and clear the moderation alert banner when input is clean or reset.
     * Prevents stale warning banners from lingering after the user edits text.
     */
    function clearModerationAlert() {
        const alertEl = document.getElementById("moderation-alert");
        if (!alertEl) {
            return;
        }
        // Wipe child nodes and collapse container cleanly via [hidden].
        alertEl.replaceChildren();
        alertEl.hidden = true;
    }
    /**
     * Format an ISO timestamp into a calm, readable short date for wall entries.
     * Falls back to "Just now" if the server or session date cannot be parsed.
     *
     * @param isoDate ISO 8601 timestamp string.
     * @returns Short human-friendly date label (or "Just now" if invalid).
     */
    function formatEntryDate(isoDate) {
        const parsed = new Date(isoDate);
        if (Number.isNaN(parsed.getTime())) {
            return "Just now";
        }
        // Render locale-aware short month, numeric day, and four-digit year.
        return parsed.toLocaleDateString(undefined, {
            month: "short",
            day: "numeric",
            year: "numeric",
        });
    }
    /**
     * Render the calm Community Uses wall directly below the Share a Use form.
     * Uses pure DOM builders (zero innerHTML) and pairs each entry with a subtle
     * Remove (Mod) trigger opening the server-verified takedown dialog.
     */
    function renderCommunityUses() {
        const listEl = document.getElementById("community-uses-list");
        const modeEl = document.getElementById("community-uses-mode");
        if (!listEl) {
            return;
        }
        // Clarify whether entries persist globally via Worker or live in session RAM.
        if (modeEl) {
            modeEl.textContent =
                WALL_API_ENDPOINT === "TBD"
                    ? "Live in this session; connect Cloudflare Worker for global persistence."
                    : "Live community wall powered by Team Kiiplo Cloudflare Worker.";
        }
        // Clear existing list items atomically before rebuilding from current state.
        listEl.replaceChildren();
        // Show a quiet, welcoming empty state before the first submission arrives.
        if (communityUses.length === 0) {
            listEl.appendChild(createEl("li", "community-use-empty", "No community uses posted yet. Share the first Kiiplo discovery above."));
            return;
        }
        // Build each Community Use card with title, body, attribution, and Mod trigger.
        communityUses.forEach((entry) => {
            const item = createEl("li", "community-use-item");
            // Header row pairs the discovery title with a subtle Remove (Mod) button.
            const head = createEl("div", "community-use-head");
            const titleEl = createEl("h4", "community-use-title", entry.title);
            const modBtn = createEl("button", "mod-remove-btn", "Remove (Mod)");
            modBtn.type = "button";
            modBtn.setAttribute("aria-label", `Moderator remove: ${entry.title}`);
            // Open the native <dialog> takedown prompt without mutating state yet.
            modBtn.addEventListener("click", () => {
                openTakedownModal(entry, modBtn);
            });
            head.appendChild(titleEl);
            head.appendChild(modBtn);
            // Discovery body and calm metadata line (author + date/session badge).
            const bodyEl = createEl("p", "community-use-body", entry.body);
            const dateText = entry.localOnly
                ? "This session"
                : formatEntryDate(entry.created_at);
            const metaEl = createEl("p", "community-use-meta", `Shared by ${entry.author} · ${dateText}`);
            // Assemble and append the finished entry node to the live list.
            item.appendChild(head);
            item.appendChild(bodyEl);
            item.appendChild(metaEl);
            listEl.appendChild(item);
        });
    }
    /**
     * Normalize an array of raw JSON records returned by /api/uses or
     * /api/uses/pending into safe, bounded CommunityUseEntry objects.
     * Accepts both bare arrays and object envelopes ({ uses } or { pending })
     * so minor Cloudflare Worker payload variations never break the UI.
     *
     * @param rawData Untrusted JSON payload from the Cloudflare Worker.
     * @param envelopeKey Optional object key holding the array (e.g., "uses" or "pending").
     * @returns Sanitized array of CommunityUseEntry records.
     */
    function normalizeUseEntries(rawData, envelopeKey) {
        // Support top-level arrays as well as { pending: [...] } or { uses: [...] }.
        const rawItems = Array.isArray(rawData)
            ? rawData
            : rawData &&
                typeof rawData === "object" &&
                Array.isArray(rawData[envelopeKey])
                ? rawData[envelopeKey]
                : rawData &&
                    typeof rawData === "object" &&
                    Array.isArray(rawData["uses"])
                    ? rawData["uses"]
                    : [];
        // Validate and sanitize every text field before any DOM rendering occurs.
        // Enforce strict length caps matching the form inputs to prevent layout abuse.
        return rawItems
            .filter((row) => Boolean(row && typeof row === "object"))
            .map((row) => ({
            // Coerce numeric or string IDs safely into non-empty string identifiers.
            id: typeof row["id"] === "string" ? row["id"] : String(row["id"] ?? ""),
            // Sanitize single-line title and cap at 80 characters.
            title: cleanInputText(typeof row["title"] === "string" ? row["title"] : "", 80),
            // Sanitize multi-line discovery description and cap at 420 characters.
            body: cleanMultilineText(typeof row["body"] === "string" ? row["body"] : "", 420),
            // Fall back to "Community Volunteer" when no handle was supplied.
            author: cleanInputText(typeof row["author"] === "string" ? row["author"] : "", 50) ||
                "Community Volunteer",
            // Accept snake_case or camelCase ISO timestamps from the Worker.
            created_at: typeof row["created_at"] === "string"
                ? row["created_at"]
                : typeof row["createdAt"] === "string"
                    ? row["createdAt"]
                    : new Date().toISOString(),
            // Mark server-backed records as persisted rather than session-only.
            localOnly: false,
        }))
            // Discard incomplete records that lack an ID or title.
            .filter((entry) => entry.id.length > 0 && entry.title.length > 0);
    }
    /**
     * Fetch live Community Uses from the Cloudflare Worker when configured, or
     * render the session-mode wall immediately while WALL_API_ENDPOINT is "TBD".
     * Sanitizes every field returned by the API before rendering to the DOM.
     */
    async function loadCommunityUses() {
        // Session preview mode performs zero outbound network requests while TBD.
        if (WALL_API_ENDPOINT === "TBD") {
            renderCommunityUses();
            return;
        }
        try {
            // Trim trailing slashes so the /api/uses route is always well-formed.
            const base = WALL_API_ENDPOINT.replace(/\/+$/, "");
            const response = await fetch(`${base}/api/uses`, {
                cache: "no-cache",
            });
            if (!response.ok) {
                throw new Error(`HTTP ${response.status}`);
            }
            const rawData = await response.json();
            communityUses = normalizeUseEntries(rawData, "uses");
        }
        catch {
            // Retain existing in-memory entries if the Worker is temporarily unreachable.
        }
        // Hydrate the visible Community Uses list after fetch or fallback.
        renderCommunityUses();
    }
    /**
     * Render the moderator pending-submissions review queue inside the dialog.
     * Each pending entry provides "Approve to Public" and "Delete" actions backed
     * strictly by server-side Cloudflare Worker authorization.
     */
    function renderPendingQueue() {
        const wrap = document.getElementById("takedown-pending-wrap");
        const listEl = document.getElementById("takedown-pending-list");
        const statusEl = document.getElementById("takedown-status");
        if (!wrap || !listEl) {
            return;
        }
        // Clear previous pending rows atomically before rebuilding pure DOM nodes.
        listEl.replaceChildren();
        wrap.hidden = false;
        // Display a calm confirmation when every pending item has been reviewed.
        if (pendingSubmissions.length === 0) {
            listEl.appendChild(createEl("li", "community-use-empty", "Pending queue is empty. All submissions reviewed."));
            return;
        }
        // Render each pending submission with Approve to Public and Delete controls.
        pendingSubmissions.forEach((entry) => {
            // Build pure DOM nodes for title, body, and contributor metadata.
            const item = createEl("li", "community-use-item");
            const titleEl = createEl("h4", "community-use-title", entry.title);
            const bodyEl = createEl("p", "community-use-body", entry.body);
            const metaEl = createEl("p", "community-use-meta", `Submitted by ${entry.author} · ${formatEntryDate(entry.created_at)}`);
            // Pair Approve to Public (accent) and Delete (subtle) actions cleanly.
            const actions = createEl("div", "pending-actions");
            const approveBtn = createEl("button", "accent-btn mod-approve-btn", "Approve to Public");
            approveBtn.type = "button";
            // Clicking Approve promotes the pending submission onto the public wall.
            approveBtn.addEventListener("click", async () => {
                // Guard against missing ephemeral auth or unconfigured TBD endpoint.
                if (!ephemeralModAuth || WALL_API_ENDPOINT === "TBD") {
                    return;
                }
                try {
                    // Dispatch server-authenticated POST /api/uses/:id/approve to Worker.
                    const base = WALL_API_ENDPOINT.replace(/\/+$/, "");
                    const res = await fetch(`${base}/api/uses/${encodeURIComponent(entry.id)}/approve`, {
                        method: "POST",
                        headers: { Authorization: `Bearer ${ephemeralModAuth}` },
                    });
                    // Immediately revoke in-memory credential if the Worker returns 401.
                    if (res.status === 401) {
                        ephemeralModAuth = null;
                        if (statusEl) {
                            statusEl.className = "form-note note-warn";
                            statusEl.textContent = "Invalid password";
                        }
                        return;
                    }
                    // Surface non-2xx HTTP status codes clearly to the moderator.
                    if (!res.ok) {
                        if (statusEl) {
                            statusEl.className = "form-note note-warn";
                            statusEl.textContent = `Could not approve entry (HTTP ${res.status}).`;
                        }
                        return;
                    }
                    // Remove from pending queue and refresh the public Community Uses wall.
                    pendingSubmissions = pendingSubmissions.filter((itemRow) => itemRow.id !== entry.id);
                    renderPendingQueue();
                    void loadCommunityUses();
                    // Announce approval politely inside the modal alert region.
                    if (statusEl) {
                        statusEl.className = "form-note note-ok";
                        statusEl.textContent = `Approved "${entry.title}" to the public Community Uses wall.`;
                    }
                }
                catch {
                    // Keep the pending row visible on transient network failures.
                    if (statusEl) {
                        statusEl.className = "form-note note-warn";
                        statusEl.textContent = "Network error approving entry.";
                    }
                }
            });
            // Secondary button permanently deletes an unwanted pending submission.
            const deleteBtn = createEl("button", "mod-remove-btn", "Delete");
            deleteBtn.type = "button";
            deleteBtn.addEventListener("click", async () => {
                // Guard against missing ephemeral auth or unconfigured TBD endpoint.
                if (!ephemeralModAuth || WALL_API_ENDPOINT === "TBD") {
                    return;
                }
                try {
                    // Dispatch server-authenticated DELETE /api/uses/:id to Worker.
                    const base = WALL_API_ENDPOINT.replace(/\/+$/, "");
                    const res = await fetch(`${base}/api/uses/${encodeURIComponent(entry.id)}`, {
                        method: "DELETE",
                        headers: { Authorization: `Bearer ${ephemeralModAuth}` },
                    });
                    // Immediately revoke in-memory credential if the Worker returns 401.
                    if (res.status === 401) {
                        ephemeralModAuth = null;
                        if (statusEl) {
                            statusEl.className = "form-note note-warn";
                            statusEl.textContent = "Invalid password";
                        }
                        return;
                    }
                    // Surface non-2xx HTTP status codes clearly to the moderator.
                    if (!res.ok) {
                        if (statusEl) {
                            statusEl.className = "form-note note-warn";
                            statusEl.textContent = `Could not delete entry (HTTP ${res.status}).`;
                        }
                        return;
                    }
                    // Remove from pending queue and refresh public list.
                    pendingSubmissions = pendingSubmissions.filter((itemRow) => itemRow.id !== entry.id);
                    renderPendingQueue();
                    void loadCommunityUses();
                    // Announce deletion politely inside the modal alert region.
                    if (statusEl) {
                        statusEl.className = "form-note note-ok";
                        statusEl.textContent = `Deleted "${entry.title}".`;
                    }
                }
                catch {
                    // Keep the pending row visible on transient network failures.
                    if (statusEl) {
                        statusEl.className = "form-note note-warn";
                        statusEl.textContent = "Network error deleting entry.";
                    }
                }
            });
            // Assemble action buttons and append the completed pending item node.
            actions.appendChild(approveBtn);
            actions.appendChild(deleteBtn);
            item.appendChild(titleEl);
            item.appendChild(bodyEl);
            item.appendChild(metaEl);
            item.appendChild(actions);
            listEl.appendChild(item);
        });
    }
    /**
     * Open the Moderator Console in Queue mode to review pending submissions,
     * approve clean entries to the public wall, or delete unwanted posts.
     * Ensures any prior password input or stale pending items are cleared before
     * displaying the native top-layer <dialog> to the moderator.
     *
     * @param trigger The Moderator Queue button to restore focus to on close.
     */
    function openModeratorQueueModal(trigger) {
        // Resolve every modal sub-element defensively in case the DOM changes.
        const modal = document.getElementById("takedown-modal");
        const titleEl = document.getElementById("takedown-modal-title");
        const targetLabel = document.getElementById("takedown-target-label");
        const submitBtn = document.getElementById("takedown-submit-btn");
        const passwordInput = document.getElementById("takedown-password");
        const statusEl = document.getElementById("takedown-status");
        const pendingWrap = document.getElementById("takedown-pending-wrap");
        if (!modal) {
            return;
        }
        // Configure modal for server-verified pending queue review.
        // Reset all transient moderator state in volatile RAM before opening.
        moderatorModalMode = "queue";
        pendingTakedownId = null;
        pendingSubmissions = [];
        ephemeralModAuth = null;
        lastTakedownTrigger = trigger;
        // Update modal title, instructions, and primary submit button label.
        if (titleEl) {
            titleEl.textContent = "Moderator Queue";
        }
        if (targetLabel) {
            targetLabel.textContent =
                "Sign in with the server-side Moderator Password to approve pending submissions or delete posts.";
        }
        if (submitBtn) {
            submitBtn.textContent = "Load Pending Queue";
        }
        // Always wipe password input and hide prior queue before displaying.
        if (passwordInput) {
            passwordInput.value = "";
        }
        // Collapse the pending list container until the Worker returns results.
        if (pendingWrap) {
            pendingWrap.hidden = true;
        }
        // Clear any stale status notice from earlier moderator actions.
        if (statusEl) {
            statusEl.className = "form-note";
            statusEl.textContent = "";
        }
        // Reset native dialog returnValue and open cleanly in the top layer.
        modal.returnValue = "";
        if (!modal.open) {
            modal.showModal();
        }
    }
    /**
     * Open the native <dialog id="takedown-modal"> in Remove mode for a specific
     * public Community Use entry, clearing any prior password before display.
     * Preserves keyboard focus restoration on the originating Remove (Mod) button.
     *
     * @param entry Target CommunityUseEntry selected for moderator removal.
     * @param trigger Button element to restore focus to when the modal closes.
     */
    function openTakedownModal(entry, trigger) {
        // Resolve modal elements defensively before mutating text or visibility.
        const modal = document.getElementById("takedown-modal");
        const titleEl = document.getElementById("takedown-modal-title");
        const targetLabel = document.getElementById("takedown-target-label");
        const submitBtn = document.getElementById("takedown-submit-btn");
        const passwordInput = document.getElementById("takedown-password");
        const statusEl = document.getElementById("takedown-status");
        const pendingWrap = document.getElementById("takedown-pending-wrap");
        if (!modal) {
            return;
        }
        // Track target entry ID and trigger button strictly in volatile RAM.
        // Clear any prior pending-queue state so Remove mode stays single-purpose.
        moderatorModalMode = "remove";
        pendingTakedownId = entry.id;
        pendingSubmissions = [];
        ephemeralModAuth = null;
        lastTakedownTrigger = trigger;
        // Set heading and target summary so the moderator verifies the exact post.
        if (titleEl) {
            titleEl.textContent = "Moderator Takedown";
        }
        // Identify the exact entry being reviewed by the moderator.
        if (targetLabel) {
            targetLabel.textContent = `Remove entry: "${entry.title}" by ${entry.author}`;
        }
        // Label primary action clearly as Delete Post in single-entry mode.
        if (submitBtn) {
            submitBtn.textContent = "Delete Post";
        }
        // Always wipe password input and hide pending queue in single-delete mode.
        if (passwordInput) {
            passwordInput.value = "";
        }
        if (pendingWrap) {
            pendingWrap.hidden = true;
        }
        // Reset prior feedback text before the moderator enters credentials.
        if (statusEl) {
            statusEl.className = "form-note";
            statusEl.textContent = "";
        }
        // Open in the browser top layer cleanly with empty returnValue.
        modal.returnValue = "";
        if (!modal.open) {
            modal.showModal();
        }
    }
    /**
     * Wire the Moderator Queue button and <dialog id="takedown-modal"> for
     * server-side pending approval and post deletion. Never stores or hardcodes
     * any password in frontend JS and wipes all credentials on submit and close.
     */
    function initTakedownModal() {
        const modal = document.getElementById("takedown-modal");
        const form = document.getElementById("takedown-form");
        const passwordInput = document.getElementById("takedown-password");
        const queueBtn = document.getElementById("mod-queue-btn");
        const closeBtn = document.getElementById("takedown-close-btn");
        const cancelBtn = document.getElementById("takedown-cancel-btn");
        const statusEl = document.getElementById("takedown-status");
        const pendingWrap = document.getElementById("takedown-pending-wrap");
        const pendingList = document.getElementById("takedown-pending-list");
        // Wire the Community Uses "Moderator Queue" button to open Queue mode.
        if (queueBtn) {
            queueBtn.addEventListener("click", () => {
                openModeratorQueueModal(queueBtn);
            });
        }
        if (!modal || !form) {
            return;
        }
        // Helper ensuring the password input is wiped from DOM memory immediately.
        const wipePasswordField = () => {
            if (passwordInput) {
                passwordInput.value = "";
            }
        };
        // Unified close helper guaranteeing credential and input wipe before close.
        const closeModalCleanly = () => {
            wipePasswordField();
            ephemeralModAuth = null;
            pendingSubmissions = [];
            if (pendingWrap) {
                pendingWrap.hidden = true;
            }
            if (pendingList) {
                pendingList.replaceChildren();
            }
            modal.close();
        };
        // Wire header Close button and form Cancel button to clean dismissal.
        if (closeBtn) {
            closeBtn.addEventListener("click", closeModalCleanly);
        }
        if (cancelBtn) {
            cancelBtn.addEventListener("click", closeModalCleanly);
        }
        // Handle moderator verification for either Queue loading or Post deletion.
        form.addEventListener("submit", async (event) => {
            event.preventDefault();
            const enteredPassword = passwordInput ? passwordInput.value : "";
            // Wipe the password input value immediately after reading it into local scope.
            wipePasswordField();
            // While WALL_API_ENDPOINT is TBD, never verify passwords in client-side JS.
            if (WALL_API_ENDPOINT === "TBD") {
                if (statusEl) {
                    statusEl.className = "form-note note-warn";
                    statusEl.textContent =
                        "Preview mode: once the free Cloudflare Worker is connected, new submissions queue here for moderator approval (Approve to Public or Delete) using the server-side Worker secret. Local session submissions below work immediately.";
                }
                return;
            }
            // Require a non-empty password before dispatching a Worker request.
            if (!enteredPassword.trim()) {
                if (statusEl) {
                    statusEl.className = "form-note note-warn";
                    statusEl.textContent = "Please enter the Moderator Password.";
                }
                return;
            }
            const base = WALL_API_ENDPOINT.replace(/\/+$/, "");
            // Queue mode: fetch pending submissions via GET /api/uses/pending.
            // Requires valid Bearer token verified by the Cloudflare Worker secret.
            if (moderatorModalMode === "queue") {
                // Announce pending fetch state politely while contacting the Worker.
                if (statusEl) {
                    statusEl.className = "form-note";
                    statusEl.textContent = "Loading pending submissions from Cloudflare Worker...";
                }
                try {
                    // Request unapproved community submissions with server-side auth.
                    const response = await fetch(`${base}/api/uses/pending`, {
                        cache: "no-cache",
                        headers: {
                            Authorization: `Bearer ${enteredPassword}`,
                        },
                    });
                    // Reject invalid passwords clearly and clear ephemeral auth state.
                    if (response.status === 401) {
                        ephemeralModAuth = null;
                        if (statusEl) {
                            statusEl.className = "form-note note-warn";
                            statusEl.textContent = "Invalid password";
                        }
                        return;
                    }
                    // Report unexpected server errors without leaking internal details.
                    if (!response.ok) {
                        if (statusEl) {
                            statusEl.className = "form-note note-warn";
                            statusEl.textContent = `Could not load pending queue (HTTP ${response.status}).`;
                        }
                        return;
                    }
                    // Store verified credential only in volatile RAM until dialog closes.
                    // Normalize every pending submission before rendering action buttons.
                    const rawData = await response.json();
                    ephemeralModAuth = enteredPassword;
                    pendingSubmissions = normalizeUseEntries(rawData, "pending");
                    renderPendingQueue();
                    // Announce total count of pending items ready for review.
                    if (statusEl) {
                        statusEl.className = "form-note note-ok";
                        statusEl.textContent = `Loaded ${pendingSubmissions.length} pending submission(s).`;
                    }
                }
                catch {
                    // Preserve open modal on network errors so the moderator can retry.
                    if (statusEl) {
                        statusEl.className = "form-note note-warn";
                        statusEl.textContent = "Network error contacting the Cloudflare Worker.";
                    }
                }
                return;
            }
            // Remove mode: delete the targeted public post via DELETE /api/uses/:id.
            if (!pendingTakedownId) {
                closeModalCleanly();
                return;
            }
            // Announce in-flight verification politely while waiting on the Worker.
            if (statusEl) {
                statusEl.className = "form-note";
                statusEl.textContent = "Verifying with Cloudflare Worker...";
            }
            try {
                // Send Bearer token over HTTPS directly to the Worker secret verifier.
                const response = await fetch(`${base}/api/uses/${encodeURIComponent(pendingTakedownId)}`, {
                    method: "DELETE",
                    headers: {
                        Authorization: `Bearer ${enteredPassword}`,
                    },
                });
                // HTTP 401 indicates the Worker rejected the supplied moderator password.
                if (response.status === 401) {
                    if (statusEl) {
                        statusEl.className = "form-note note-warn";
                        statusEl.textContent = "Invalid password";
                    }
                    return;
                }
                // Surface unexpected HTTP error codes clearly without losing context.
                if (!response.ok) {
                    if (statusEl) {
                        statusEl.className = "form-note note-warn";
                        statusEl.textContent = `Could not remove entry (HTTP ${response.status}).`;
                    }
                    return;
                }
                // Removal succeeded: prune local state, refresh live wall, and close modal.
                const removedId = pendingTakedownId;
                communityUses = communityUses.filter((entry) => entry.id !== removedId);
                renderCommunityUses();
                void loadCommunityUses();
                closeModalCleanly();
            }
            catch {
                // Network failure keeps the dialog open so the moderator can retry.
                if (statusEl) {
                    statusEl.className = "form-note note-warn";
                    statusEl.textContent = "Network error contacting the Cloudflare Worker.";
                }
            }
        });
        // Always wipe password input, ephemeral auth, and restore focus on close.
        // Guarantees zero moderator credentials persist after dialog dismissal.
        modal.addEventListener("close", () => {
            // Clear DOM password field, in-memory token, and cached pending rows.
            wipePasswordField();
            ephemeralModAuth = null;
            pendingSubmissions = [];
            // Collapse and empty the pending review list cleanly.
            if (pendingWrap) {
                pendingWrap.hidden = true;
            }
            if (pendingList) {
                pendingList.replaceChildren();
            }
            // Reset returnValue and restore keyboard focus to the opening control.
            modal.returnValue = "";
            pendingTakedownId = null;
            if (lastTakedownTrigger && document.contains(lastTakedownTrigger)) {
                lastTakedownTrigger.focus();
            }
            lastTakedownTrigger = null;
        });
        // Backdrop click fallback for browsers without native closedby="any".
        modal.addEventListener("click", (event) => {
            if (event.target === modal) {
                closeModalCleanly();
            }
        });
    }
    /**
     * Wire the cozy Share a Use form, 27-language conservative moderation check,
     * Golden Rule reminder, live/session Community Uses publishing, copyable
     * Markdown output reveal, 1-click Copy button, and Reset button.
     */
    function initShareForm() {
        const form = document.getElementById("share-use-form");
        const titleInput = document.getElementById("share-title");
        const actionInput = document.getElementById("share-action");
        const handleInput = document.getElementById("share-handle");
        const ruleCheckbox = document.getElementById("share-golden-rule");
        const warningEl = document.getElementById("golden-rule-warning");
        const statusEl = document.getElementById("share-status");
        const outputWrap = document.getElementById("share-output-wrap");
        const previewEl = document.getElementById("share-markdown-preview");
        const copyBtn = document.getElementById("share-copy-btn");
        const resetBtn = document.getElementById("share-reset-btn");
        if (!form) {
            return;
        }
        // Live gentle reminder if the user accidentally defines what a Kiiplo is.
        const updateRuleReminder = () => {
            if (!warningEl) {
                return;
            }
            const titleVal = cleanInputText(titleInput ? titleInput.value : "", 80);
            const actionVal = cleanMultilineText(actionInput ? actionInput.value : "", 420);
            const reminder = checkGoldenRuleWarning(titleVal, actionVal);
            if (reminder) {
                warningEl.textContent = reminder;
                warningEl.hidden = false;
            }
            else {
                warningEl.textContent = "";
                warningEl.hidden = true;
            }
        };
        form.addEventListener("input", () => {
            updateRuleReminder();
            clearModerationAlert();
        });
        // Run conservative moderation FIRST, then publish to Community Uses & report.
        // No login is required to submit a discovery; banned terms are caught instantly.
        form.addEventListener("submit", async (event) => {
            event.preventDefault();
            updateRuleReminder();
            // Sanitize all three text fields before moderation and validation checks.
            const title = cleanInputText(titleInput ? titleInput.value : "", 80);
            const actionText = cleanMultilineText(actionInput ? actionInput.value : "", 420);
            const rawAuthor = cleanInputText(handleInput ? handleInput.value : "", 50);
            const handle = rawAuthor || "Community Volunteer";
            const ruleChecked = Boolean(ruleCheckbox && ruleCheckbox.checked);
            // Step 1: Run 27-language conservative moderation FIRST on all text fields.
            // If any banned word or spam token is found, block immediately and name it.
            const modResult = moderateSubmission({
                title,
                body: actionText,
                author: rawAuthor,
            });
            if (!modResult.allowed) {
                // Announce the exact offending word in the accessible alert banner.
                showModerationAlert(modResult);
                if (outputWrap) {
                    outputWrap.hidden = true;
                }
                if (statusEl) {
                    statusEl.className = "form-note note-warn";
                    statusEl.textContent = "Submission blocked by community moderation. Please revise the flagged word above.";
                }
                return;
            }
            // Input passed client moderation; clear any previous alert banner cleanly.
            clearModerationAlert();
            // Validate title presence calmly before generating the report.
            if (title.length < 2) {
                if (statusEl) {
                    statusEl.className = "form-note note-warn";
                    statusEl.textContent = "Please add a short title for your Kiiplo use.";
                }
                return;
            }
            // Validate description presence calmly.
            if (actionText.length < 5) {
                if (statusEl) {
                    statusEl.className = "form-note note-warn";
                    statusEl.textContent = "Please tell us what your Kiiplo did.";
                }
                return;
            }
            // Require the friendly Golden Rule checkbox confirmation.
            if (!ruleChecked) {
                if (statusEl) {
                    statusEl.className = "form-note note-warn";
                    statusEl.textContent = "Please check the Golden Rule box before sharing your use.";
                }
                return;
            }
            // Publish to the Cloudflare Worker when deployed, or to session RAM if TBD.
            if (WALL_API_ENDPOINT !== "TBD") {
                // Inform the contributor while submitting to the Worker moderation queue.
                if (statusEl) {
                    statusEl.className = "form-note";
                    statusEl.textContent = "Submitting to the Team Kiiplo community wall...";
                }
                try {
                    // Dispatch JSON payload directly to the Cloudflare Worker /api/uses route.
                    const base = WALL_API_ENDPOINT.replace(/\/+$/, "");
                    const response = await fetch(`${base}/api/uses`, {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ title, body: actionText, author: handle }),
                    });
                    // Parse JSON defensively in case the Worker returns an empty body.
                    const payload = (await response.json().catch(() => null));
                    // Honor server-side moderation blocks and name the exact blocked word.
                    if (payload && payload["blocked"] === true) {
                        const blockedWord = typeof payload["word"] === "string" ? payload["word"] : "flagged term";
                        const blockedLang = typeof payload["language"] === "string"
                            ? payload["language"]
                            : "Server Moderation";
                        const blockedReason = typeof payload["reason"] === "string"
                            ? payload["reason"]
                            : "Blocked by server-side community moderation. Please rephrase and try again.";
                        // Display exact server-flagged word in the accessible alert banner.
                        showModerationAlert({
                            allowed: false,
                            matchedWord: blockedWord,
                            language: blockedLang,
                            reason: blockedReason,
                        });
                        if (outputWrap) {
                            outputWrap.hidden = true;
                        }
                        if (statusEl) {
                            statusEl.className = "form-note note-warn";
                            statusEl.textContent = "Submission blocked by server moderation.";
                        }
                        return;
                    }
                    // Surface unexpected server errors while still preparing the Markdown card.
                    if (!response.ok) {
                        if (statusEl) {
                            statusEl.className = "form-note note-warn";
                            statusEl.textContent = `Could not post right now (HTTP ${response.status}). Your copyable report is still ready below.`;
                        }
                    }
                    else {
                        // Refresh the live public feed and report whether queued or published.
                        await loadCommunityUses();
                        const isPending = Boolean(payload && payload["status"] === "pending");
                        if (statusEl) {
                            statusEl.className = "form-note note-ok";
                            statusEl.textContent = isPending
                                ? "Submitted to the Moderator Queue for approval and prepared as a copyable report below."
                                : "Shared to the live Community Uses wall and prepared as a report below.";
                        }
                    }
                }
                catch {
                    // Graceful offline fallback keeps the copyable Markdown report working.
                    if (statusEl) {
                        statusEl.className = "form-note note-warn";
                        statusEl.textContent = "Offline right now. Your copyable report is still ready below.";
                    }
                }
            }
            else {
                // Session-only wall preview while WALL_API_ENDPOINT remains "TBD".
                // Held strictly in volatile RAM with zero localStorage or cookie writes.
                const sessionEntry = {
                    id: `local-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
                    title,
                    body: actionText,
                    author: handle,
                    created_at: new Date().toISOString(),
                    localOnly: true,
                };
                communityUses.unshift(sessionEntry);
                renderCommunityUses();
                if (statusEl) {
                    statusEl.className = "form-note note-ok";
                    statusEl.textContent =
                        "Added to the Community Uses wall below (session preview) and prepared as a copyable report.";
                }
            }
            // Always populate and reveal the clean copyable Markdown report card.
            const reportText = formatShareReport(title, actionText, handle);
            if (previewEl) {
                previewEl.textContent = reportText;
            }
            if (outputWrap) {
                outputWrap.hidden = false;
            }
        });
        // Copy button writes the prepared report directly to the clipboard.
        if (copyBtn && previewEl) {
            copyBtn.addEventListener("click", () => {
                // Read strictly from textContent so no HTML markup is ever copied.
                const textToCopy = previewEl.textContent || "";
                if (!textToCopy) {
                    return;
                }
                // Prefer the modern async Clipboard API when available in secure contexts.
                if (navigator.clipboard && navigator.clipboard.writeText) {
                    navigator.clipboard
                        .writeText(textToCopy)
                        .then(() => {
                        // Provide brief inline button confirmation and polite status text.
                        copyBtn.textContent = "Copied";
                        if (statusEl) {
                            statusEl.className = "form-note note-ok";
                            statusEl.textContent = "Copied to clipboard. Ready to paste into GitHub Issues.";
                        }
                        // Restore the default button label after two seconds.
                        window.setTimeout(() => {
                            copyBtn.textContent = "Copy Report";
                        }, 2000);
                    })
                        .catch(() => {
                        // Fall back calmly to manual selection if clipboard access is denied.
                        if (statusEl) {
                            statusEl.className = "form-note";
                            statusEl.textContent = "Select the text below and press Ctrl+C to copy.";
                        }
                    });
                }
                else if (statusEl) {
                    // Graceful fallback for browsers without navigator.clipboard support.
                    statusEl.className = "form-note";
                    statusEl.textContent = "Select the text below and press Ctrl+C to copy.";
                }
            });
        }
        // Reset clears inputs, moderation alert, output block, and status notes.
        if (resetBtn) {
            resetBtn.addEventListener("click", () => {
                // Restore native form defaults and clear any active moderation warning.
                form.reset();
                clearModerationAlert();
                // Hide the live Golden Rule reminder banner cleanly.
                if (warningEl) {
                    warningEl.textContent = "";
                    warningEl.hidden = true;
                }
                // Wipe the Markdown preview text and collapse its container.
                if (previewEl) {
                    previewEl.textContent = "";
                }
                if (outputWrap) {
                    outputWrap.hidden = true;
                }
                // Clear any previous form status note.
                if (statusEl) {
                    statusEl.className = "form-note";
                    statusEl.textContent = "";
                }
            });
        }
    }
    // --------------------------------------------------------------------------
    // 8. Tab 3: HR Desk (Clean Single-Column 10-Document Handbook Index)
    //    Renders title + 1-line summary + Read link without noisy boxed cards.
    // --------------------------------------------------------------------------
    /**
     * Populate the single-column HR handbook index from kiiplo_catalog.json.
     * Validates every path through buildSafeHrDocUrl before rendering a link.
     */
    function renderHrDocIndex() {
        const listEl = document.getElementById("hr-doc-list");
        if (!listEl || !catalogData) {
            return;
        }
        listEl.replaceChildren();
        catalogData.hr_documents.forEach((doc) => {
            // Allowlist-check every repository path before building an anchor.
            const safeUrl = buildSafeHrDocUrl(doc.path);
            if (!safeUrl) {
                return;
            }
            const row = createEl("li", "hr-index-row");
            // Left column: document title paired with its concise 1-line summary.
            const info = createEl("div", "hr-index-info");
            const title = createEl("span", "hr-index-title", doc.title);
            const summary = createEl("span", "hr-index-summary", doc.summary);
            info.appendChild(title);
            info.appendChild(summary);
            // Right column: quiet Read link opening safely in a new tab.
            const readLink = createEl("a", "hr-read-link", "Read ↗");
            readLink.href = safeUrl;
            readLink.target = "_blank";
            readLink.rel = "noopener noreferrer";
            readLink.setAttribute("aria-label", `Read ${doc.title}`);
            row.appendChild(info);
            row.appendChild(readLink);
            listEl.appendChild(row);
        });
    }
    // --------------------------------------------------------------------------
    // 9. Tab 4: Join & Links (Zero-PII Contact Intake + Verified Official Links)
    //    Never persists PII to storage, GitHub, or cookies; respects TBD endpoint.
    // --------------------------------------------------------------------------
    /**
     * Normalize social entries from catalog data and ensure verified TikTok
     * @kiiplo.eaplo is always active alongside Instagram, YouTube, Threads, GitHub.
     *
     * @param socials Raw social entries loaded from kiiplo_catalog.json.
     * @returns Normalized copy of the social channel list.
     */
    function buildOfficialChannels(socials) {
        return socials.map((item) => {
            if (item.id === "tiktok" && item.status === "tbd") {
                return {
                    ...item,
                    handle: "@kiiplo.eaplo",
                    url: "https://www.tiktok.com/@kiiplo.eaplo",
                    status: "reference",
                    cta_label: "TikTok @kiiplo.eaplo",
                };
            }
            return item;
        });
    }
    /**
     * Render the clean vertical list of verified official links and a quiet
     * single-line note summarizing upcoming TBD channels and HR contact slots.
     */
    function renderOfficialLinks() {
        const liveList = document.getElementById("channels-live");
        const tbdNote = document.getElementById("channels-tbd-note");
        if (!liveList || !catalogData) {
            return;
        }
        liveList.replaceChildren();
        // Order verified links cleanly: Instagram, TikTok, YouTube, Threads, GitHub.
        const preferredOrder = ["instagram", "tiktok", "youtube", "threads", "github"];
        const channels = buildOfficialChannels(catalogData.socials);
        // Filter to verified reference links passing strict HTTPS allowlist checks.
        const liveChannels = channels
            .filter((ch) => ch.status === "reference" && sanitizeExternalUrl(ch.url) !== null)
            .sort((a, b) => {
            // Look up each platform's canonical display rank; unrecognized ones go last.
            const idxA = preferredOrder.indexOf(a.id);
            const idxB = preferredOrder.indexOf(b.id);
            const rankA = idxA === -1 ? 99 : idxA;
            const rankB = idxB === -1 ? 99 : idxB;
            return rankA - rankB;
        });
        // Build each verified external channel row via pure DOM creation.
        liveChannels.forEach((ch) => {
            // Re-verify external URL immediately before binding href.
            const safeUrl = sanitizeExternalUrl(ch.url);
            if (!safeUrl) {
                return;
            }
            // Open external community profiles safely in a new tab with noopener.
            const item = createEl("li");
            const link = createEl("a", "channel-link");
            link.href = safeUrl;
            link.target = "_blank";
            link.rel = "noopener noreferrer";
            // Pair platform display name on the left with verified handle on the right.
            const platform = createEl("span", "channel-platform", ch.platform);
            const handle = createEl("span", "channel-handle", `${ch.handle} ↗`);
            link.appendChild(platform);
            link.appendChild(handle);
            item.appendChild(link);
            liveList.appendChild(item);
        });
        // Render a single calm note for upcoming TBD channels and HR contact slots.
        if (tbdNote) {
            // Collect remaining TBD platform names alongside upcoming HR contact slots.
            const tbdNames = channels
                .filter((ch) => ch.status !== "reference")
                .map((ch) => ch.platform);
            const upcoming = [...tbdNames, "HR Email", "Phone"];
            tbdNote.textContent = `Coming soon (TBD): ${upcoming.join(", ")}.`;
        }
    }
    /**
     * Wire the Zero-PII-at-Rest contact intake form with honeypot check,
     * safe local preview while INTAKE_ENDPOINT is "TBD", and 1-click RAM wipe.
     */
    function initContactIntake() {
        const form = document.getElementById("contact-intake-form");
        const clearBtn = document.getElementById("intake-clear-btn");
        const statusEl = document.getElementById("intake-status");
        if (!form || !statusEl) {
            return;
        }
        // Wipe every form field from browser memory immediately on request.
        const wipeFormMemory = (announce) => {
            form.reset();
            if (announce) {
                statusEl.className = "form-note note-ok";
                statusEl.textContent = "Cleared from memory. Nothing is saved on this site.";
            }
        };
        if (clearBtn) {
            clearBtn.addEventListener("click", () => {
                wipeFormMemory(true);
            });
        }
        form.addEventListener("submit", (event) => {
            event.preventDefault();
            // Silent honeypot trap: discard automated bot submissions without feedback.
            const honey = document.getElementById("company-website");
            if (honey && honey.value.trim().length > 0) {
                wipeFormMemory(false);
                statusEl.className = "form-note note-ok";
                statusEl.textContent = "Submission checked.";
                return;
            }
            const nameEl = document.getElementById("intake-name");
            const interestEl = document.getElementById("intake-interest");
            const emailEl = document.getElementById("intake-email");
            const phoneEl = document.getElementById("intake-phone");
            const noteEl = document.getElementById("intake-note");
            // Ephemeral payload lives strictly inside this callback stack (zero persistence).
            const payload = {
                name: cleanInputText(nameEl ? nameEl.value : "", 80),
                interest: cleanInputText(interestEl ? interestEl.value : "", 60),
                email: cleanInputText(emailEl ? emailEl.value : "", 120),
                phone: cleanInputText(phoneEl ? phoneEl.value : "", 40),
                note: cleanMultilineText(noteEl ? noteEl.value : "", 300),
            };
            // Validate name or handle gently.
            if (payload.name.length < 2) {
                statusEl.className = "form-note note-warn";
                statusEl.textContent = "Please enter your name or handle (at least 2 characters).";
                return;
            }
            // Validate basic email structure gently.
            if (!isPlausibleEmail(payload.email)) {
                statusEl.className = "form-note note-warn";
                statusEl.textContent = "Please enter a valid email address.";
                return;
            }
            // Safe local preview mode while INTAKE_ENDPOINT remains "TBD".
            if (INTAKE_ENDPOINT === "TBD") {
                statusEl.className = "form-note note-ok";
                statusEl.textContent =
                    `Intake relay is currently TBD. Validated locally for ${payload.name} (${payload.interest}) with zero network send and zero browser storage. Click "Clear Now" anytime to wipe memory.`;
                return;
            }
            // Future HTTPS relay path once INTAKE_ENDPOINT is deployed.
            statusEl.className = "form-note note-ok";
            statusEl.textContent = "Sending encrypted intake to Team Kiiplo Volunteer Services...";
        });
    }
    // --------------------------------------------------------------------------
    // 10. Cookies & Privacy Native <dialog> Controller
    //     Discloses 0-cookie architecture, GitHub Pages host logs, and 1-click reset.
    // --------------------------------------------------------------------------
    /**
     * Remove only the two allowlisted non-PII UI preference keys from localStorage.
     *
     * @returns True when removal completes without storage errors.
     */
    function clearLocalPreferences() {
        try {
            window.localStorage.removeItem("kiiplo-theme");
            window.localStorage.removeItem("kiiplo-tab");
            return true;
        }
        catch {
            return false;
        }
    }
    /**
     * Wire the footer Cookies & Privacy link, native <dialog id="privacy-modal">,
     * focus restoration, returnValue reset, and Reset Local Preferences button.
     */
    function initPrivacyModal() {
        const openBtn = document.getElementById("privacy-open-btn");
        const modal = document.getElementById("privacy-modal");
        const closeBtn = document.getElementById("privacy-close-btn");
        const resetBtn = document.getElementById("reset-prefs-btn");
        const statusEl = document.getElementById("privacy-status");
        if (!openBtn || !modal) {
            return;
        }
        // Wire open trigger for the Cookies & Privacy native top-layer dialog.
        openBtn.addEventListener("click", () => {
            // Clear any previous reset confirmation message before opening.
            if (statusEl) {
                statusEl.className = "form-note";
                statusEl.textContent = "";
            }
            // Reset returnValue and show the modal if not already open.
            modal.returnValue = "";
            if (!modal.open) {
                modal.showModal();
            }
        });
        // Wire header Close button to dismiss the native <dialog>.
        if (closeBtn) {
            closeBtn.addEventListener("click", () => {
                modal.close();
            });
        }
        // Wire 1-click Reset Local Preferences button to clear non-PII keys.
        if (resetBtn) {
            resetBtn.addEventListener("click", () => {
                // Attempt removal of only kiiplo-theme and kiiplo-tab.
                const cleared = clearLocalPreferences();
                if (statusEl) {
                    if (cleared) {
                        // Confirm localStorage cleanup calmly in forest-green tint.
                        statusEl.className = "form-note note-ok";
                        statusEl.textContent = "Local preferences cleared (kiiplo-theme and kiiplo-tab removed).";
                    }
                    else {
                        // Inform user gracefully when browser privacy settings block storage.
                        statusEl.className = "form-note note-warn";
                        statusEl.textContent = "Browser storage is already restricted or unavailable in this session.";
                    }
                }
            });
        }
        // Clear returnValue on close and return keyboard focus to the footer trigger.
        modal.addEventListener("close", () => {
            modal.returnValue = "";
            openBtn.focus();
        });
        // Backdrop click fallback for browsers without native closedby="any".
        modal.addEventListener("click", (event) => {
            if (event.target === modal) {
                modal.close();
            }
        });
    }
    // --------------------------------------------------------------------------
    // 11. Catalog Fetch & Startup Bootstrap
    //     Loads ./data/kiiplo_catalog.json and hydrates Photos, HR Desk, and Links.
    // --------------------------------------------------------------------------
    /**
     * Fetch ./data/kiiplo_catalog.json and hydrate all catalog-backed views.
     * Displays a calm plain-text note if opened directly via file:// without HTTP.
     */
    async function loadCatalog() {
        try {
            const response = await fetch("./data/kiiplo_catalog.json", {
                cache: "no-cache",
            });
            if (!response.ok) {
                throw new Error(`HTTP ${response.status}`);
            }
            const parsed = (await response.json());
            catalogData = parsed;
            // Hydrate the 6 real Kiiplo photos, HR handbook index, and official links.
            renderPhotoGrid();
            renderHrDocIndex();
            renderOfficialLinks();
        }
        catch {
            const grid = document.getElementById("gallery-grid");
            if (grid) {
                grid.replaceChildren(createEl("p", "grid-message", "Could not load kiiplo_catalog.json. Serve site/ over HTTP to view the photo gallery."));
            }
        }
    }
    /**
     * Initialize all interactive controls synchronously, then load the catalog,
     * 27-language moderation lexicon, and live/session Community Uses wall.
     * Keeps startup non-blocking so the warm editorial UI renders immediately.
     */
    function bootstrap() {
        // Wire theme preference, 4-tab navigation, and Surprise Me hero prompt.
        initTheme();
        initTabs();
        initSurprisePrompt();
        // Wire native <dialog> photo lightbox, Share a Use form, and Mod Console.
        initPhotoModal();
        initShareForm();
        initTakedownModal();
        // Wire Zero-PII contact intake and Cookies & Privacy disclosure dialog.
        initContactIntake();
        initPrivacyModal();
        // Hydrate external JSON assets asynchronously without blocking first paint.
        void loadModerationLexicon();
        void loadCommunityUses();
        void loadCatalog();
    }
    // Start immediately if DOM is ready, or wait for DOMContentLoaded otherwise.
    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", bootstrap);
    }
    else {
        bootstrap();
    }
})();
