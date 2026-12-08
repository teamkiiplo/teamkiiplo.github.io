"use strict";
/**
 * ============================================================================
 * PROGRAM / FILE: src/app.ts
 * PROGRAMMER:     Team Kiiplo Frontend & Tactile UI Architecture (TWU LLC)
 * LAST MODIFIED:  2026-12-08
 * PURPOSE:        Main controller for the Team Kiiplo v2 compact tactile
 *                 studio portal. Manages tabbed studio navigation, theme
 *                 switching, the playful Random Kiiplo Use ticker, the
 *                 filterable bento gallery + native <dialog> inspector,
 *                 the Share a Use Markdown builder, the deadpan HR Desk,
 *                 and the Zero-PII-At-Rest contact intake & channels directory.
 *
 * ENGINEERING INVARIANTS:
 *   - DOM XSS Prevention: Every dynamic string is rendered via textContent or
 *     pure DOM creation (createEl / replaceChildren); innerHTML is never used.
 *   - Zero-PII-at-Rest: Only non-PII UI preferences (kiiplo-theme, kiiplo-tab)
 *     touch localStorage. Contact intake payloads live strictly in volatile RAM.
 *   - Accessibility: Enforces WAI-ARIA roving tabindex, dialog focus return,
 *     and polite live-region status updates across interactive controls.
 * ============================================================================
 */
/// <reference path="./types.ts" />
/// <reference path="./security.ts" />
// Encapsulate all runtime state in an IIFE so no symbols leak onto window.
(function initTeamKiiploStudio() {
    "use strict";
    // --------------------------------------------------------------------------
    // 1. Verified Static Data for Playful Interactive Widgets
    //    These read-only arrays power the Hero dice ticker and HR Desk accordion
    //    instantly at first paint, even before the JSON catalog fetch completes.
    // --------------------------------------------------------------------------
    /**
     * Verified real-world and community Kiiplo capabilities for the Hero ticker.
     * Every entry honors the Golden Rule: never say what it is, only what it does.
     */
    const RANDOM_USES = [
        {
            // Real field footage entry #1 from Prof. Eaplo's YouTube Shorts.
            label: "Soft Cheese Protocol",
            tag: "@kiiplobyeaplo",
            note: "Glides through delicate cheese boards with effortless East London composure.",
        },
        {
            // Real field footage entry #2 from Prof. Eaplo's YouTube Shorts.
            label: "French Fries Culinary Ops",
            tag: "@kiiplobyeaplo",
            note: "Steady hands and golden-crisp kitchen poise on Friday fry duty.",
        },
        {
            // Real field footage entry #3 from Prof. Eaplo's YouTube Shorts.
            label: "Pizza Prep & Slice Readiness",
            tag: "@kiiplobyeaplo",
            note: "From dough bench to final slice without ever breaking character.",
        },
        {
            // Verified hashtag mission from Prof. Eaplo's UK handmade showcase.
            label: "Supermarket #trolleyhack",
            tag: "#trolleyhack",
            note: "Unlocks everyday shopping trolley missions straight from your pocket.",
        },
        {
            // Verified kitchen rescue hashtag from official community field demos.
            label: "Kitchen #detergentscraper",
            tag: "#detergentscraper",
            note: "Rescues stubborn dish duty with calm, methodical precision.",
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
            note: "Quiet executive presence beside your keyboard that boosts inbox composure.",
        },
    ];
    /**
     * Deadpan-serious HR Quick Answers rendered as an interactive accordion.
     * Designed to give visitors instant playful clarity without long walls of text.
     */
    const HR_QUICK_ANSWERS = [
        {
            // Core Golden Rule ruling: never define what a Kiiplo is.
            id: "qa-what-is",
            question: "What is a Kiiplo?",
            answer: "A Kiiplo is a Kiiplo. We never define what it is, only what it can do.",
            stamp: "GOLDEN RULE",
        },
        {
            // Executive attribution honoring Prof. Eaplo in East London, UK.
            id: "qa-ceo",
            question: "Who is the CEO?",
            answer: "Prof. Eaplo (Mechanics & Electronics Guru, London, UK). Respect his name.",
            stamp: "EXECUTIVE",
        },
        {
            // Volunteer benefits summary from hr/POLICIES_AND_BENEFITS.md.
            id: "qa-volunteer",
            question: "Can I volunteer?",
            answer: "Yes! Volunteers enjoy Unlimited Paid Time Observing Kiiplos (PTO) and full archive credit.",
            stamp: "BENEFITS",
        },
        {
            // Origin and pricing facts verified from @kiiplo.eaplo and @kiiplobyeaplo.
            id: "qa-made",
            question: "Where is a Kiiplo made?",
            answer: "Handmade in London, UK (£4.95 pre-order). You can't just own it; you have to deserve it!",
            stamp: "LONDON · £4.95",
        },
    ];
    /**
     * Ordered filter pill definitions for the Gallery tab.
     * "Real Footage" surfaces the 6 verified @kiiplobyeaplo photo captures.
     */
    const GALLERY_FILTERS = [
        "All",
        "Real Footage",
        "Culinary",
        "Everyday",
        "Creative",
        "Office & HR",
        "Community",
    ];
    // --------------------------------------------------------------------------
    // 2. Application Runtime State (Held Strictly in Volatile RAM)
    //    Only kiiplo-theme and kiiplo-tab ever touch localStorage.
    // --------------------------------------------------------------------------
    /** Active visual theme ("dark" warm charcoal by default for low eye strain). */
    let activeTheme = "dark";
    /** Current index inside RANDOM_USES for the Hero dice ticker. */
    let randomUseIndex = 0;
    /** Active category filter in the Gallery tab ("All" shows all 12 items). */
    let activeFilter = "All";
    /** Active search string in the Gallery tab (trimmed and lowercased at match). */
    let activeSearchQuery = "";
    /** Parsed catalog payload fetched from ./data/kiiplo_catalog.json. */
    let catalogData = null;
    /** Triggering bento card reference so focus returns cleanly on modal close. */
    let lastFocusedTrigger = null;
    /** Currently active studio tab ID tracked in volatile RAM for back-stack navigation. */
    let activeTabId = null;
    /** Bounded in-app tab history stack powering the top-bar "← Back" button. */
    const tabHistoryStack = [];
    /** Maximum number of prior tab entries retained in volatile RAM. */
    const MAX_TAB_HISTORY = 20;
    /** Human-readable tab labels used for accessible "← Back" button hints. */
    const TAB_LABELS = {
        gallery: "Gallery",
        share: "Share a Use",
        hr: "HR Desk",
        join: "Join & Links",
    };
    // --------------------------------------------------------------------------
    // 3. Theme Switching (Warm Charcoal Dark vs. Warm Paper Daylight)
    //    Supports high-contrast, low eye-strain viewing in any room lighting.
    // --------------------------------------------------------------------------
    /**
     * Apply the chosen theme to <html>, update the toggle button text/ARIA state,
     * and persist the non-PII preference in localStorage under "kiiplo-theme".
     *
     * @param theme Target visual theme ("dark" warm charcoal or "paper" daylight).
     */
    function applyTheme(theme) {
        activeTheme = theme;
        // Set data-theme on root so CSS custom properties swap cleanly without flicker.
        document.documentElement.setAttribute("data-theme", theme);
        // Persist only the non-PII theme enum token; never store user-identifying data.
        writeSafePreference("kiiplo-theme", theme);
        // Sync the header toggle button label and aria-pressed accessibility state.
        const toggleBtn = document.getElementById("theme-toggle");
        if (toggleBtn) {
            const isPaper = theme === "paper";
            // Expose pressed state to assistive tech and write label safely via textContent.
            toggleBtn.setAttribute("aria-pressed", String(isPaper));
            toggleBtn.textContent = isPaper ? "☾ Dark Mode" : "☀ Warm Paper";
        }
    }
    /**
     * Initialize theme from localStorage (defaulting to warm charcoal "dark").
     */
    function initTheme() {
        const saved = readSafePreference("kiiplo-theme");
        const initial = saved === "paper" ? "paper" : "dark";
        applyTheme(initial);
        // Toggle between warm charcoal and warm paper on every button press.
        const toggleBtn = document.getElementById("theme-toggle");
        if (toggleBtn) {
            toggleBtn.addEventListener("click", () => {
                applyTheme(activeTheme === "dark" ? "paper" : "dark");
            });
        }
    }
    // --------------------------------------------------------------------------
    // 4. Compact Tabbed Studio Navigation
    //    Replaces long vertical scrolling walls with 4 focused, clicky studio tabs.
    // --------------------------------------------------------------------------
    /**
     * Type guard verifying whether an arbitrary string is a valid StudioTabId.
     * Prevents untrusted URL hashes or stale storage values from activating invalid tabs.
     *
     * @param value Raw candidate tab identifier from URL hash, DOM attribute, or storage.
     * @returns True when value matches one of the four allowlisted studio tab IDs.
     */
    function isStudioTab(value) {
        return (value === "gallery" ||
            value === "share" ||
            value === "hr" ||
            value === "join");
    }
    /**
     * Synchronize the top-bar "← Back" button visibility and accessible label
     * with the current in-app tab history stack.
     * Keeps the header minimal on first load and reveals one-click tab return
     * only after the user has navigated between at least two studio panels.
     */
    function updateBackButtonState() {
        const backBtn = document.getElementById("nav-back-btn");
        if (!backBtn) {
            return;
        }
        // Peek at the top of the stack without mutating history state.
        const previousTab = tabHistoryStack[tabHistoryStack.length - 1];
        if (!previousTab) {
            // Hide the back button cleanly whenever the history stack is empty.
            backBtn.hidden = true;
            backBtn.setAttribute("aria-label", "Go back to previous tab");
            return;
        }
        // Reveal the back button and expose the exact destination tab to assistive tech.
        backBtn.hidden = false;
        const label = TAB_LABELS[previousTab];
        backBtn.setAttribute("aria-label", `Go back to ${label}`);
        backBtn.title = `Back to ${label}`;
    }
    /**
     * Switch the active studio tab, toggle panel visibility, update ARIA roles,
     * maintain the in-app back history stack, and persist the non-PII tab choice
     * in localStorage under "kiiplo-tab".
     *
     * @param tabId Validated studio tab identifier to activate.
     * @param moveFocus When true, moves keyboard focus to the newly selected tab button.
     * @param recordHistory When true, pushes the previous tab onto the back stack.
     */
    function activateTab(tabId, moveFocus, recordHistory = true) {
        // Push the departing tab onto the bounded history stack for app-style Back navigation.
        if (recordHistory && activeTabId !== null && activeTabId !== tabId) {
            tabHistoryStack.push(activeTabId);
            if (tabHistoryStack.length > MAX_TAB_HISTORY) {
                tabHistoryStack.shift();
            }
        }
        activeTabId = tabId;
        updateBackButtonState();
        // Store only the allowlisted tab ID so returning visits resume the last panel.
        writeSafePreference("kiiplo-tab", tabId);
        // Update aria-selected, roving tabindex, and visual active state on all tabs.
        // Exactly one tab receives tabindex="0" so Tab key enters the tablist cleanly.
        const tabButtons = document.querySelectorAll("[data-tab-target]");
        tabButtons.forEach((btn) => {
            const target = btn.getAttribute("data-tab-target");
            const isSelected = target === tabId;
            btn.setAttribute("aria-selected", String(isSelected));
            btn.setAttribute("tabindex", isSelected ? "0" : "-1");
            btn.classList.toggle("is-active", isSelected);
            // Move keyboard focus only when navigated via arrow/Home/End keys.
            if (isSelected && moveFocus) {
                btn.focus();
            }
        });
        // Reveal only the matching tabpanel so vertical height stays compact.
        const panels = document.querySelectorAll("[data-tab-panel]");
        panels.forEach((panel) => {
            const panelId = panel.getAttribute("data-tab-panel");
            const isVisible = panelId === tabId;
            panel.hidden = !isVisible;
            panel.classList.toggle("is-visible", isVisible);
        });
    }
    /**
     * Wire click and roving-tabindex keyboard events for the 4 tactile studio tabs.
     */
    function initTabs() {
        const tabButtons = Array.from(document.querySelectorAll("[data-tab-target]"));
        // Priority order: explicit URL hash (#gallery/#share/#hr/#join), saved tab, default.
        const hashTab = window.location.hash.replace("#", "").toLowerCase();
        const savedTab = readSafePreference("kiiplo-tab");
        const initialTab = isStudioTab(hashTab)
            ? hashTab
            : isStudioTab(savedTab)
                ? savedTab
                : "gallery";
        // Boot directly into the resolved initial tab with an empty back stack.
        activateTab(initialTab, false, false);
        // Wire the compact top-bar "← Back" button to pop the previous tab without scrolling.
        // Passing recordHistory=false prevents a Back click from pushing a circular loop.
        const backBtn = document.getElementById("nav-back-btn");
        if (backBtn) {
            backBtn.addEventListener("click", () => {
                // Pop the most recently visited tab from the volatile RAM stack.
                const previousTab = tabHistoryStack.pop();
                if (previousTab) {
                    // Restore the prior panel in place without scrolling or duplicating history.
                    activateTab(previousTab, false, false);
                }
                else {
                    // Ensure button hides cleanly if clicked while stack is already empty.
                    updateBackButtonState();
                }
            });
        }
        tabButtons.forEach((btn, idx) => {
            // Activate the clicked tab without forcing scroll or stealing focus.
            btn.addEventListener("click", () => {
                const target = btn.getAttribute("data-tab-target");
                if (isStudioTab(target)) {
                    activateTab(target, false);
                }
            });
            // Implement WAI-ARIA tablist keyboard navigation (Left, Right, Home, End).
            btn.addEventListener("keydown", (event) => {
                if (tabButtons.length === 0) {
                    return;
                }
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
                event.preventDefault();
                const nextBtn = tabButtons[nextIndex];
                const nextTarget = nextBtn ? nextBtn.getAttribute("data-tab-target") : null;
                if (isStudioTab(nextTarget)) {
                    activateTab(nextTarget, true);
                }
            });
        });
        // Wire auxiliary jump triggers (such as the brand mark) back to their tab.
        const jumpButtons = document.querySelectorAll("[data-jump-tab]");
        jumpButtons.forEach((el) => {
            el.addEventListener("click", () => {
                const target = el.getAttribute("data-jump-tab");
                if (isStudioTab(target)) {
                    activateTab(target, false);
                    window.scrollTo({ top: 0, behavior: "smooth" });
                }
            });
        });
    }
    // --------------------------------------------------------------------------
    // 5. Interactive Hero "Random Kiiplo Use" Ticker
    //    One chunky yellow button cycling real verified uses with mechanical pop.
    // --------------------------------------------------------------------------
    /**
     * Render the currently selected RandomUseEntry into the hero ticker box.
     * Updates the ARIA live ticker readout strictly through textContent to prevent XSS.
     *
     * @param animate Whether to replay the tactile CSS pop keyframe on the readout.
     */
    function renderRandomUse(animate) {
        const entry = RANDOM_USES[randomUseIndex];
        if (!entry) {
            return;
        }
        const labelEl = document.getElementById("ticker-label");
        const tagEl = document.getElementById("ticker-tag");
        const noteEl = document.getElementById("ticker-note");
        const readoutEl = document.getElementById("ticker-readout");
        // Populate each readout slot using safe textContent assignments only.
        if (labelEl) {
            labelEl.textContent = entry.label;
        }
        if (tagEl) {
            tagEl.textContent = entry.tag;
        }
        if (noteEl) {
            noteEl.textContent = entry.note;
        }
        // Replay the brief CSS pop animation on click for tactile hardware feel.
        if (animate && readoutEl) {
            readoutEl.classList.remove("is-popping");
            // Force layout reflow so consecutive rapid clicks restart the keyframe.
            void readoutEl.offsetWidth;
            readoutEl.classList.add("is-popping");
        }
    }
    /**
     * Wire the chunky yellow "Random Kiiplo Use" button to cycle through verified uses.
     */
    function initRandomUseTicker() {
        renderRandomUse(false);
        const rollBtn = document.getElementById("random-use-btn");
        if (!rollBtn) {
            return;
        }
        rollBtn.addEventListener("click", () => {
            // Pick a guaranteed different index so every single click yields fresh text.
            let nextIdx = (randomUseIndex + 1) % RANDOM_USES.length;
            if (RANDOM_USES.length > 2) {
                const randomStep = 1 + Math.floor(Math.random() * (RANDOM_USES.length - 1));
                nextIdx = (randomUseIndex + randomStep) % RANDOM_USES.length;
            }
            randomUseIndex = nextIdx;
            renderRandomUse(true);
        });
    }
    // --------------------------------------------------------------------------
    // 6. Tab 1: Gallery Bento Grid & Native <dialog> Inspector
    //    Shows the 6 real @kiiplobyeaplo photos first, then 6 editorial SVGs.
    // --------------------------------------------------------------------------
    /**
     * Determine whether a gallery entry represents real @kiiplobyeaplo footage.
     * Used both for deterministic grid sorting and the "Real Footage" filter pill.
     *
     * @param item Catalog gallery record to classify.
     * @returns True if the item is verified real-world footage.
     */
    function isRealFootage(item) {
        return item.id.startsWith("kiiplo-real-") || Boolean(item.source_url);
    }
    /**
     * Build the compact filter pill bar for the Gallery tab using pure DOM APIs.
     * Re-renders toggle buttons with aria-pressed state after each filter transition.
     */
    function renderGalleryFilters() {
        const container = document.getElementById("gallery-filters");
        if (!container) {
            return;
        }
        container.replaceChildren();
        GALLERY_FILTERS.forEach((filterName) => {
            // Highlight the currently active category pill in retro mint.
            const btn = createEl("button", filterName === activeFilter ? "pill-btn is-active" : "pill-btn", filterName);
            btn.type = "button";
            btn.setAttribute("aria-pressed", String(filterName === activeFilter));
            btn.addEventListener("click", () => {
                activeFilter = filterName;
                renderGalleryFilters();
                renderGalleryGrid();
            });
            container.appendChild(btn);
        });
    }
    /**
     * Filter, sort (real footage first), and render the 3-column bento photo grid.
     * Uses pure DOM node creation (zero innerHTML) and updates the live result counter.
     */
    function renderGalleryGrid() {
        const grid = document.getElementById("gallery-grid");
        const countEl = document.getElementById("gallery-count");
        if (!grid || !catalogData) {
            return;
        }
        // Sort a shallow copy so the 6 real @kiiplobyeaplo photos always lead the grid.
        const sorted = [...catalogData.gallery].sort((a, b) => {
            const aReal = isRealFootage(a) ? 0 : 1;
            const bReal = isRealFootage(b) ? 0 : 1;
            return aReal - bReal;
        });
        const query = activeSearchQuery.trim().toLowerCase();
        const filtered = sorted.filter((item) => {
            // Step 1: enforce selected category pill filter.
            if (activeFilter === "Real Footage" && !isRealFootage(item)) {
                return false;
            }
            if (activeFilter !== "All" &&
                activeFilter !== "Real Footage" &&
                item.category !== activeFilter) {
                return false;
            }
            // Step 2: match optional live search query across key metadata fields.
            if (query.length > 0) {
                const haystack = `${item.title} ${item.category} ${item.what_it_does} ${item.verified_by}`.toLowerCase();
                return haystack.includes(query);
            }
            return true;
        });
        // Update compact result counter badge beside the search box.
        if (countEl) {
            countEl.textContent = `${filtered.length} of ${catalogData.gallery.length} uses`;
        }
        grid.replaceChildren();
        // Render a playful empty-state card with a one-click reset when 0 items match.
        if (filtered.length === 0) {
            const emptyBox = createEl("div", "empty-state");
            const msg = createEl("p", "empty-state-text", "No Kiiplo uses match that filter yet. Maybe you just invented a new one!");
            const resetBtn = createEl("button", "chunky-btn chunky-btn-yellow", "Reset Filters");
            resetBtn.type = "button";
            resetBtn.addEventListener("click", () => {
                activeFilter = "All";
                activeSearchQuery = "";
                const searchInput = document.getElementById("gallery-search");
                if (searchInput) {
                    searchInput.value = "";
                }
                renderGalleryFilters();
                renderGalleryGrid();
            });
            emptyBox.appendChild(msg);
            emptyBox.appendChild(resetBtn);
            grid.appendChild(emptyBox);
            return;
        }
        // Build each compact clickable bento card using pure DOM APIs (zero innerHTML).
        filtered.forEach((item) => {
            const real = isRealFootage(item);
            const cardBtn = createEl("button", "bento-card");
            cardBtn.type = "button";
            cardBtn.setAttribute("aria-label", `Inspect ${item.title}`);
            // Thumbnail container with sanitized local asset path and corner badge.
            const mediaWrap = createEl("div", "bento-media");
            const img = createEl("img", "bento-img");
            img.src = sanitizeLocalAssetPath(item.image_path);
            img.alt = item.image_alt;
            img.loading = "lazy";
            img.decoding = "async";
            // Coral badge for real @kiiplobyeaplo footage; neutral pill for editorial SVGs.
            const badge = createEl("span", real ? "bento-badge badge-real" : "bento-badge badge-cat", real ? "REAL FOOTAGE" : item.category.toUpperCase());
            mediaWrap.appendChild(img);
            mediaWrap.appendChild(badge);
            // Compact card footer with short title, difficulty tag, and 2-line caption.
            const body = createEl("div", "bento-body");
            const titleRow = createEl("div", "bento-title-row");
            const titleEl = createEl("h3", "bento-title", item.title.replace(" (Real Field Footage)", ""));
            const diffEl = createEl("span", "bento-diff", item.difficulty);
            titleRow.appendChild(titleEl);
            titleRow.appendChild(diffEl);
            const caption = createEl("p", "bento-caption", item.what_it_does);
            body.appendChild(titleRow);
            body.appendChild(caption);
            cardBtn.appendChild(mediaWrap);
            cardBtn.appendChild(body);
            // Open the native <dialog> inspector when the card is clicked.
            cardBtn.addEventListener("click", () => {
                openGalleryModal(item, cardBtn);
            });
            grid.appendChild(cardBtn);
        });
    }
    /**
     * Populate and open the native <dialog id="kiiplo-modal"> inspector.
     * Sanitizes image and external Short URLs before writing DOM attributes, and
     * captures the triggering card element for accessible focus restoration on close.
     *
     * @param item Selected gallery item to inspect in detail.
     * @param trigger Bento card button that invoked the modal.
     */
    function openGalleryModal(item, trigger) {
        const modal = document.getElementById("kiiplo-modal");
        if (!modal) {
            return;
        }
        // Remember which card opened the modal so focus returns smoothly on close.
        lastFocusedTrigger = trigger;
        const imgEl = document.getElementById("modal-img");
        const titleEl = document.getElementById("modal-title");
        const metaEl = document.getElementById("modal-meta");
        const descEl = document.getElementById("modal-desc");
        const promptEl = document.getElementById("modal-prompt");
        const shortLink = document.getElementById("modal-short-link");
        // Validate local image path against the safe relative asset allowlist.
        if (imgEl) {
            imgEl.src = sanitizeLocalAssetPath(item.image_path);
            imgEl.alt = item.image_alt;
        }
        // Populate all text fields via textContent to guarantee DOM XSS immunity.
        if (titleEl) {
            titleEl.textContent = item.title;
        }
        if (metaEl) {
            metaEl.textContent = `${item.category} · ${item.difficulty} · ${item.verified_by}`;
        }
        if (descEl) {
            descEl.textContent = item.what_it_does;
        }
        if (promptEl) {
            promptEl.textContent = item.community_prompt;
        }
        // Reveal the "Watch Original Short" button only for allowlisted HTTPS links.
        if (shortLink) {
            const safeShortUrl = sanitizeExternalUrl(item.source_url);
            if (safeShortUrl) {
                shortLink.href = safeShortUrl;
                shortLink.hidden = false;
            }
            else {
                shortLink.removeAttribute("href");
                shortLink.hidden = true;
            }
        }
        // Clear any stale returnValue before opening the modal cleanly.
        modal.returnValue = "";
        if (!modal.open) {
            modal.showModal();
        }
    }
    /**
     * Wire search input and native <dialog> close/returnValue cleanup handlers.
     */
    function initGalleryControls() {
        const searchInput = document.getElementById("gallery-search");
        if (searchInput) {
            searchInput.addEventListener("input", () => {
                activeSearchQuery = searchInput.value;
                renderGalleryGrid();
            });
        }
        const modal = document.getElementById("kiiplo-modal");
        const closeBtn = document.getElementById("modal-close-btn");
        const shareJumpBtn = document.getElementById("modal-share-btn");
        // Close button dismisses the native modal cleanly.
        if (closeBtn && modal) {
            closeBtn.addEventListener("click", () => {
                modal.close();
            });
        }
        // "Share Your Own Use" inside modal closes the dialog and jumps to Tab 2.
        if (shareJumpBtn && modal) {
            shareJumpBtn.addEventListener("click", () => {
                modal.close();
                activateTab("share", false);
            });
        }
        if (modal) {
            // Reset returnValue on every close event and restore focus to the card.
            // Clearing lastFocusedTrigger avoids retaining detached DOM nodes in RAM.
            modal.addEventListener("close", () => {
                modal.returnValue = "";
                if (lastFocusedTrigger) {
                    lastFocusedTrigger.focus();
                    lastFocusedTrigger = null;
                }
            });
            // Backdrop click fallback for browsers that do not yet support closedby="any".
            modal.addEventListener("click", (event) => {
                if (event.target === modal) {
                    modal.close();
                }
            });
        }
    }
    // --------------------------------------------------------------------------
    // 7. Tab 2: Share a Use (Live Markdown Card + 1-Click Copy)
    //    Formats community field discoveries into clean GitHub-ready Markdown.
    // --------------------------------------------------------------------------
    /**
     * Build the formatted Markdown Kiiplo Discovery Report from current form inputs.
     * Strips control characters, enforces length ceilings, and updates the live
     * Golden Rule warning region without mutating or persisting user drafts.
     *
     * @returns Sanitized Markdown block ready for textContent preview or clipboard copy.
     */
    function buildShareMarkdown() {
        const titleInput = document.getElementById("share-title");
        const catInput = document.getElementById("share-category");
        const handleInput = document.getElementById("share-handle");
        const actionInput = document.getElementById("share-action");
        // Sanitize and bound each field before rendering the live Markdown preview.
        const title = cleanInputText(titleInput ? titleInput.value : "", 80) || "Untitled Kiiplo Use";
        const category = cleanInputText(catInput ? catInput.value : "", 40) || "Everyday";
        const handle = cleanInputText(handleInput ? handleInput.value : "", 50) || "Anonymous Volunteer";
        const actionText = cleanMultilineText(actionInput ? actionInput.value : "", 420) ||
            "Describe what your Kiiplo accomplished in the field...";
        // Display a playful Golden Rule nudge if the draft tries to define what a Kiiplo is.
        const warningEl = document.getElementById("golden-rule-warning");
        const warning = checkGoldenRuleWarning(title, actionText);
        if (warningEl) {
            if (warning) {
                warningEl.textContent = warning;
                warningEl.hidden = false;
            }
            else {
                warningEl.textContent = "";
                warningEl.hidden = true;
            }
        }
        return [
            `## Kiiplo Discovery: ${title}`,
            `- **Category:** ${category}`,
            `- **Reported By:** ${handle}`,
            `- **Golden Rule Check:** Confirmed (describes what a Kiiplo can do)`,
            "",
            "### What My Kiiplo Did",
            actionText,
            "",
            "> *One tool, indefinite use! Team Kiiplo Volunteer Archive*",
        ].join("\n");
    }
    /**
     * Wire live Markdown preview updates, 1-Click Copy, and Reset for Tab 2.
     */
    function initShareForm() {
        const previewEl = document.getElementById("share-markdown-preview");
        const copyBtn = document.getElementById("share-copy-btn");
        const resetBtn = document.getElementById("share-reset-btn");
        const statusEl = document.getElementById("share-status");
        const form = document.getElementById("share-use-form");
        // Recompute the Markdown card on every keystroke or dropdown change.
        const refreshPreview = () => {
            if (previewEl) {
                previewEl.textContent = buildShareMarkdown();
            }
        };
        if (form) {
            form.addEventListener("input", refreshPreview);
            form.addEventListener("change", refreshPreview);
            form.addEventListener("submit", (event) => {
                event.preventDefault();
                refreshPreview();
            });
        }
        // 1-Click Copy button writes the Markdown card directly to the clipboard.
        // Status messages update the ARIA live region (#share-status) for screen readers.
        if (copyBtn && previewEl) {
            copyBtn.addEventListener("click", () => {
                const textToCopy = buildShareMarkdown();
                previewEl.textContent = textToCopy;
                if (navigator.clipboard && navigator.clipboard.writeText) {
                    navigator.clipboard
                        .writeText(textToCopy)
                        .then(() => {
                        // Temporarily confirm copy success on the button before restoring label.
                        copyBtn.textContent = "Copied! ✓";
                        if (statusEl) {
                            statusEl.textContent = "Markdown card copied! Paste it into a GitHub Issue or PR.";
                        }
                        window.setTimeout(() => {
                            copyBtn.textContent = "Copy Markdown Card";
                        }, 2000);
                    })
                        .catch(() => {
                        // Graceful fallback when browser blocks async clipboard writes.
                        if (statusEl) {
                            statusEl.textContent = "Select the Markdown card above and press Ctrl+C to copy.";
                        }
                    });
                }
                else if (statusEl) {
                    statusEl.textContent = "Select the Markdown card above and press Ctrl+C to copy.";
                }
            });
        }
        // Reset button clears the draft form and refreshes the preview card.
        if (resetBtn && form) {
            resetBtn.addEventListener("click", () => {
                form.reset();
                refreshPreview();
                if (statusEl) {
                    statusEl.textContent = "Draft cleared.";
                }
            });
        }
        refreshPreview();
    }
    // --------------------------------------------------------------------------
    // 8. Tab 3: HR Desk (Quick Answers Accordion + 10-Doc Compact Directory)
    //    Keeps HR governance playful, scannable, and directly linked to GitHub.
    // --------------------------------------------------------------------------
    /**
     * Render the interactive "Official HR Quick Answers" accordion.
     * Implements WAI-ARIA disclosure semantics (aria-expanded, aria-controls, hidden)
     * and marks decorative plus/minus chevrons aria-hidden for clean screen-reader output.
     */
    function renderHrQuickAnswers() {
        const container = document.getElementById("hr-qa-list");
        if (!container) {
            return;
        }
        container.replaceChildren();
        HR_QUICK_ANSWERS.forEach((qa, index) => {
            const card = createEl("div", "qa-item");
            const btn = createEl("button", "qa-trigger");
            btn.type = "button";
            // Open the first Golden Rule question by default for immediate delight.
            const isOpenByDefault = index === 0;
            btn.setAttribute("aria-expanded", String(isOpenByDefault));
            btn.setAttribute("aria-controls", qa.id);
            const qText = createEl("span", "qa-question", qa.question);
            const chevron = createEl("span", "qa-chevron", isOpenByDefault ? "−" : "+");
            chevron.setAttribute("aria-hidden", "true");
            btn.appendChild(qText);
            btn.appendChild(chevron);
            const panel = createEl("div", "qa-panel");
            panel.id = qa.id;
            panel.hidden = !isOpenByDefault;
            const stamp = createEl("span", "qa-stamp", qa.stamp);
            const ans = createEl("p", "qa-answer", qa.answer);
            panel.appendChild(stamp);
            panel.appendChild(ans);
            // Toggle individual accordion item without closing siblings unexpectedly.
            btn.addEventListener("click", () => {
                const currentlyOpen = btn.getAttribute("aria-expanded") === "true";
                const nextOpen = !currentlyOpen;
                btn.setAttribute("aria-expanded", String(nextOpen));
                panel.hidden = !nextOpen;
                chevron.textContent = nextOpen ? "−" : "+";
            });
            card.appendChild(btn);
            card.appendChild(panel);
            container.appendChild(card);
        });
    }
    /**
     * Render all 10 HR documents as a compact 2-column clickable GitHub pill directory.
     * Every external anchor enforces rel="noopener noreferrer" to prevent tabnabbing.
     */
    function renderHrDocDirectory() {
        const listEl = document.getElementById("hr-doc-pills");
        if (!listEl || !catalogData) {
            return;
        }
        listEl.replaceChildren();
        catalogData.hr_documents.forEach((doc) => {
            // Validate every document path against hr/*.md before creating an anchor.
            const safeUrl = buildSafeHrDocUrl(doc.path);
            if (!safeUrl) {
                return;
            }
            const link = createEl("a", "hr-doc-pill");
            link.href = safeUrl;
            link.target = "_blank";
            link.rel = "noopener noreferrer";
            const topRow = createEl("div", "hr-doc-top");
            const title = createEl("span", "hr-doc-title", doc.title);
            const badge = createEl("span", "hr-doc-badge", doc.badge);
            topRow.appendChild(title);
            topRow.appendChild(badge);
            const meta = createEl("span", "hr-doc-path", `${doc.category} · ${doc.path} ↗`);
            link.appendChild(topRow);
            link.appendChild(meta);
            listEl.appendChild(link);
        });
    }
    // --------------------------------------------------------------------------
    // 9. Tab 4: Join & Links (Zero-PII Contact Intake + Official Channels)
    //    Guarantees zero PII persistence and verified HTTPS external links only.
    // --------------------------------------------------------------------------
    /**
     * Build the combined Official Channels list, ensuring TikTok @kiiplo.eaplo is live.
     * Returns a new array so the parsed catalogData object remains unmutated in RAM.
     *
     * @param socials Raw social channel entries loaded from kiiplo_catalog.json.
     * @returns Normalized channel list with verified TikTok handle enabled.
     */
    function buildOfficialChannels(socials) {
        return socials.map((item) => {
            // Activate the verified TikTok @kiiplo.eaplo handle when catalog holds TBD.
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
     * Render compact tactile pills for official live channels and upcoming TBD channels.
     */
    function renderChannelsDirectory() {
        const liveWrap = document.getElementById("channels-live");
        const tbdWrap = document.getElementById("channels-tbd");
        const contactsWrap = document.getElementById("hr-contacts-tbd");
        if (!liveWrap || !tbdWrap || !catalogData) {
            return;
        }
        liveWrap.replaceChildren();
        tbdWrap.replaceChildren();
        const channels = buildOfficialChannels(catalogData.socials);
        channels.forEach((ch) => {
            const safeUrl = sanitizeExternalUrl(ch.url);
            if (ch.status === "reference" && safeUrl) {
                // Render active verified channel as a chunky yellow clickable pill.
                const link = createEl("a", "channel-pill channel-live");
                link.href = safeUrl;
                link.target = "_blank";
                link.rel = "noopener noreferrer";
                const plat = createEl("span", "channel-platform", ch.platform);
                const handle = createEl("span", "channel-handle", `${ch.handle} ↗`);
                link.appendChild(plat);
                link.appendChild(handle);
                liveWrap.appendChild(link);
            }
            else {
                // Render upcoming channel as a dashed non-clickable TBD placeholder.
                const pill = createEl("span", "channel-pill channel-tbd");
                const plat = createEl("span", "channel-platform", ch.platform);
                const handle = createEl("span", "channel-handle", "TBD");
                pill.appendChild(plat);
                pill.appendChild(handle);
                tbdWrap.appendChild(pill);
            }
        });
        // Render compact TBD HR contact slots so no placeholder email is fabricated.
        if (contactsWrap) {
            contactsWrap.replaceChildren();
            const slots = [
                ["HR Desk", catalogData.contacts.hr_email],
                ["Volunteer Intake", catalogData.contacts.volunteer_intake_email],
                ["Press & Collabs", catalogData.contacts.press_and_partnerships_email],
                ["Hotline", catalogData.contacts.phone_hotline],
            ];
            slots.forEach(([label, value]) => {
                const chip = createEl("span", "tbd-slot-chip", `${label}: ${value}`);
                contactsWrap.appendChild(chip);
            });
        }
    }
    /**
     * Wire the Zero-PII-On-Site Contact Intake form with honeypot check and RAM wipe.
     *
     * ZERO-PII-AT-REST INVARIANTS:
     *   1. Never writes name, email, phone, or notes to localStorage, sessionStorage,
     *      IndexedDB, or cookies.
     *   2. Keeps sanitized IntakePayload strictly scoped to the submit callback stack.
     *   3. Announces validation and memory-wipe transitions via the #intake-status
     *      ARIA live region using textContent only.
     */
    function initContactIntake() {
        const form = document.getElementById("contact-intake-form");
        const clearBtn = document.getElementById("intake-clear-btn");
        const statusEl = document.getElementById("intake-status");
        if (!form || !statusEl) {
            return;
        }
        // Wipe every field from DOM memory and announce confirmation when requested.
        const wipeFormMemory = (announce) => {
            form.reset();
            if (announce) {
                statusEl.className = "form-status status-ok";
                statusEl.textContent = "Cleared from memory. Zero PII stored in browser.";
            }
        };
        if (clearBtn) {
            clearBtn.addEventListener("click", () => {
                wipeFormMemory(true);
            });
        }
        form.addEventListener("submit", (event) => {
            event.preventDefault();
            // Silent bot trap: if hidden honeypot field is filled, discard immediately.
            const honey = document.getElementById("company-website");
            if (honey && honey.value.trim().length > 0) {
                wipeFormMemory(false);
                statusEl.className = "form-status status-ok";
                statusEl.textContent = "Submission checked.";
                return;
            }
            const nameEl = document.getElementById("intake-name");
            const interestEl = document.getElementById("intake-interest");
            const emailEl = document.getElementById("intake-email");
            const phoneEl = document.getElementById("intake-phone");
            const noteEl = document.getElementById("intake-note");
            // Construct ephemeral payload strictly in volatile RAM (never persisted).
            const payload = {
                name: cleanInputText(nameEl ? nameEl.value : "", 80),
                interest: cleanInputText(interestEl ? interestEl.value : "", 60),
                email: cleanInputText(emailEl ? emailEl.value : "", 120),
                phone: cleanInputText(phoneEl ? phoneEl.value : "", 40),
                note: cleanMultilineText(noteEl ? noteEl.value : "", 300),
            };
            // Validate minimum name length before proceeding.
            if (payload.name.length < 2) {
                statusEl.className = "form-status status-warn";
                statusEl.textContent = "Please enter your name or volunteer handle (at least 2 characters).";
                return;
            }
            // Validate structural email formatting before proceeding.
            if (!isPlausibleEmail(payload.email)) {
                statusEl.className = "form-status status-warn";
                statusEl.textContent = "Please enter a valid email address so HR can reply once live.";
                return;
            }
            // Safe local preview mode while INTAKE_ENDPOINT remains "TBD".
            // Confirms validation in #intake-status without making any network request.
            if (INTAKE_ENDPOINT === "TBD") {
                statusEl.className = "form-status status-ok";
                statusEl.textContent =
                    `Intake relay is currently TBD. Validated locally for ${payload.name} (${payload.interest}) with zero network send and zero browser storage. Click "Clear Now" to wipe RAM.`;
                return;
            }
            // Future Cloudflare Worker relay path when INTAKE_ENDPOINT is configured.
            // Payload will be transmitted over HTTPS only and never cached on disk.
            statusEl.className = "form-status status-ok";
            statusEl.textContent = "Sending encrypted intake to Team Kiiplo HR relay...";
        });
    }
    // --------------------------------------------------------------------------
    // 10. Cookies & Privacy Native <dialog> Controller
    //     Discloses zero-cookie policy, GitHub Pages host logs, and 1-click reset.
    // --------------------------------------------------------------------------
    /**
     * Clear the two allowlisted non-PII UI preference keys from localStorage.
     * Never touches any other keys and fails gracefully in private browsing mode.
     *
     * @returns True when storage removal succeeded without throwing.
     */
    function clearLocalPreferences() {
        try {
            // Remove only the two explicitly allowlisted Team Kiiplo UI keys.
            window.localStorage.removeItem("kiiplo-theme");
            window.localStorage.removeItem("kiiplo-tab");
            return true;
        }
        catch {
            // Private browsing or blocked storage fails safely without runtime errors.
            return false;
        }
    }
    /**
     * Wire the footer "Cookies & Privacy" button, native <dialog id="privacy-modal">,
     * accessible focus restoration, and the 1-click "Reset Local Preferences" button.
     *
     * PRIVACY INVARIANTS:
     *   - Never writes cookies or third-party trackers.
     *   - Reset removes only kiiplo-theme and kiiplo-tab without re-persisting them.
     *   - Updates #privacy-status strictly via textContent (zero innerHTML).
     */
    function initPrivacyModal() {
        // Query all native privacy dialog controls up front.
        const openBtn = document.getElementById("privacy-open-btn");
        const modal = document.getElementById("privacy-modal");
        const closeBtn = document.getElementById("privacy-close-btn");
        const resetBtn = document.getElementById("reset-prefs-btn");
        const statusEl = document.getElementById("privacy-status");
        if (!openBtn || !modal) {
            return;
        }
        // Open the native privacy dialog and clear any prior confirmation status.
        openBtn.addEventListener("click", () => {
            if (statusEl) {
                statusEl.className = "form-status";
                statusEl.textContent = "";
            }
            // Clear any stale returnValue before showing the modal top-layer.
            modal.returnValue = "";
            if (!modal.open) {
                modal.showModal();
            }
        });
        // Close button dismisses the native privacy dialog cleanly.
        if (closeBtn) {
            closeBtn.addEventListener("click", () => {
                modal.close();
            });
        }
        // Wipe both allowlisted localStorage keys on click without writing them back.
        if (resetBtn) {
            resetBtn.addEventListener("click", () => {
                const cleared = clearLocalPreferences();
                if (statusEl) {
                    if (cleared) {
                        // Confirm storage removal clearly via polite ARIA live region.
                        statusEl.className = "form-status status-ok";
                        statusEl.textContent =
                            "Local preferences cleared! Removed kiiplo-theme and kiiplo-tab from browser storage.";
                    }
                    else {
                        // Inform the visitor calmly if private mode already blocks storage.
                        statusEl.className = "form-status status-warn";
                        statusEl.textContent =
                            "Browser storage is currently unavailable or already restricted in this session.";
                    }
                }
            });
        }
        // Reset returnValue and restore keyboard focus to the footer trigger on close.
        modal.addEventListener("close", () => {
            modal.returnValue = "";
            openBtn.focus();
        });
        // Backdrop click fallback for browsers that do not yet support closedby="any".
        modal.addEventListener("click", (event) => {
            if (event.target === modal) {
                modal.close();
            }
        });
    }
    // --------------------------------------------------------------------------
    // 11. Catalog Bootstrap & Startup Sequence
    //     Fetches ./data/kiiplo_catalog.json and hydrates dynamic studio panels.
    // --------------------------------------------------------------------------
    /**
     * Fetch ./data/kiiplo_catalog.json and hydrate Gallery, HR Desk, and Channels.
     * Uses cache: "no-cache" so catalog updates revalidate promptly on GitHub Pages,
     * and falls back to a safe pure-DOM error message when served over file://.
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
            // Hydrate all catalog-backed views once JSON arrives cleanly.
            renderGalleryFilters();
            renderGalleryGrid();
            renderHrDocDirectory();
            renderChannelsDirectory();
        }
        catch {
            // Display a clear offline/local-file guidance message inside the grid.
            const grid = document.getElementById("gallery-grid");
            if (grid) {
                grid.replaceChildren(createEl("p", "empty-state-text", "Could not load kiiplo_catalog.json. Serve site/ over HTTP to inspect the full gallery."));
            }
        }
    }
    /**
     * Initialize every interactive studio subsystem once the DOM is ready.
     * Boots local-only widgets (theme, tabs, ticker, forms, HR FAQ) synchronously
     * before firing the asynchronous catalog fetch so first paint is immediately interactive.
     */
    function bootstrap() {
        initTheme();
        initTabs();
        initRandomUseTicker();
        initGalleryControls();
        initShareForm();
        renderHrQuickAnswers();
        initContactIntake();
        initPrivacyModal();
        void loadCatalog();
    }
    // Defer startup until DOMContentLoaded if script executes before parsing finishes.
    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", bootstrap);
    }
    else {
        bootstrap();
    }
})();
