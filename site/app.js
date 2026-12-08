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
        tabButtons.forEach((btn, idx) => {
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
        // Clicking the Team Kiiplo brand name returns calmly to the Photos tab.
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
        if (imgEl) {
            imgEl.src = sanitizeLocalAssetPath(item.image_path);
            imgEl.alt = item.image_alt;
        }
        if (titleEl) {
            titleEl.textContent = formatPhotoTitle(item.title);
        }
        if (descEl) {
            descEl.textContent = item.what_it_does;
        }
        // Show the "Watch Short on YouTube" button only for allowlisted HTTPS links.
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
    /**
     * Wire the cozy Share a Use form, Golden Rule check, copyable output reveal,
     * 1-click Copy button, and Reset button.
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
        form.addEventListener("input", updateRuleReminder);
        // Reveal the clean copyable report card below the form upon submission.
        form.addEventListener("submit", (event) => {
            event.preventDefault();
            updateRuleReminder();
            const title = cleanInputText(titleInput ? titleInput.value : "", 80);
            const actionText = cleanMultilineText(actionInput ? actionInput.value : "", 420);
            const handle = cleanInputText(handleInput ? handleInput.value : "", 50) || "Community Volunteer";
            const ruleChecked = Boolean(ruleCheckbox && ruleCheckbox.checked);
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
                    statusEl.textContent = "Please check the Golden Rule box before preparing your report.";
                }
                return;
            }
            // Populate and reveal the clean copyable output block beneath the form.
            const reportText = formatShareReport(title, actionText, handle);
            if (previewEl) {
                previewEl.textContent = reportText;
            }
            if (outputWrap) {
                outputWrap.hidden = false;
            }
            if (statusEl) {
                statusEl.className = "form-note note-ok";
                statusEl.textContent = "Your report is ready below.";
            }
        });
        // Copy button writes the prepared report directly to the clipboard.
        if (copyBtn && previewEl) {
            copyBtn.addEventListener("click", () => {
                const textToCopy = previewEl.textContent || "";
                if (!textToCopy) {
                    return;
                }
                if (navigator.clipboard && navigator.clipboard.writeText) {
                    navigator.clipboard
                        .writeText(textToCopy)
                        .then(() => {
                        copyBtn.textContent = "Copied";
                        if (statusEl) {
                            statusEl.className = "form-note note-ok";
                            statusEl.textContent = "Copied to clipboard. Ready to paste into GitHub Issues.";
                        }
                        window.setTimeout(() => {
                            copyBtn.textContent = "Copy Report";
                        }, 2000);
                    })
                        .catch(() => {
                        if (statusEl) {
                            statusEl.className = "form-note";
                            statusEl.textContent = "Select the text below and press Ctrl+C to copy.";
                        }
                    });
                }
                else if (statusEl) {
                    statusEl.className = "form-note";
                    statusEl.textContent = "Select the text below and press Ctrl+C to copy.";
                }
            });
        }
        // Reset clears inputs, hides the output block, and clears status notes.
        if (resetBtn) {
            resetBtn.addEventListener("click", () => {
                form.reset();
                if (warningEl) {
                    warningEl.textContent = "";
                    warningEl.hidden = true;
                }
                if (previewEl) {
                    previewEl.textContent = "";
                }
                if (outputWrap) {
                    outputWrap.hidden = true;
                }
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
        const liveChannels = channels
            .filter((ch) => ch.status === "reference" && sanitizeExternalUrl(ch.url) !== null)
            .sort((a, b) => {
            const idxA = preferredOrder.indexOf(a.id);
            const idxB = preferredOrder.indexOf(b.id);
            const rankA = idxA === -1 ? 99 : idxA;
            const rankB = idxB === -1 ? 99 : idxB;
            return rankA - rankB;
        });
        liveChannels.forEach((ch) => {
            const safeUrl = sanitizeExternalUrl(ch.url);
            if (!safeUrl) {
                return;
            }
            const item = createEl("li");
            const link = createEl("a", "channel-link");
            link.href = safeUrl;
            link.target = "_blank";
            link.rel = "noopener noreferrer";
            const platform = createEl("span", "channel-platform", ch.platform);
            const handle = createEl("span", "channel-handle", `${ch.handle} ↗`);
            link.appendChild(platform);
            link.appendChild(handle);
            item.appendChild(link);
            liveList.appendChild(item);
        });
        // Render a single calm note for upcoming TBD channels and HR contact slots.
        if (tbdNote) {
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
        openBtn.addEventListener("click", () => {
            if (statusEl) {
                statusEl.className = "form-note";
                statusEl.textContent = "";
            }
            modal.returnValue = "";
            if (!modal.open) {
                modal.showModal();
            }
        });
        if (closeBtn) {
            closeBtn.addEventListener("click", () => {
                modal.close();
            });
        }
        if (resetBtn) {
            resetBtn.addEventListener("click", () => {
                const cleared = clearLocalPreferences();
                if (statusEl) {
                    if (cleared) {
                        statusEl.className = "form-note note-ok";
                        statusEl.textContent = "Local preferences cleared (kiiplo-theme and kiiplo-tab removed).";
                    }
                    else {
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
     * Initialize all interactive controls synchronously, then fetch catalog JSON.
     */
    function bootstrap() {
        initTheme();
        initTabs();
        initSurprisePrompt();
        initPhotoModal();
        initShareForm();
        initContactIntake();
        initPrivacyModal();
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
