/**
 * ============================================================================
 * PROGRAM / FILE: src/types.ts
 * PROGRAMMER:     Team Kiiplo Frontend & Tactile UI Architecture (TWU LLC)
 * LAST MODIFIED:  2026-12-08
 * PURPOSE:        Strict TypeScript data contracts for the Team Kiiplo v2
 *                 compact tactile studio portal. Defines catalog schemas,
 *                 gallery items, HR documents, official channels, contact
 *                 intake payloads, and UI tab/theme state types.
 * ============================================================================
 */

// ----------------------------------------------------------------------------
// 1. UI Navigation & Appearance State Types
// ----------------------------------------------------------------------------

/**
 * Supported high-contrast visual themes for low eye strain.
 * "dark" maps to warm charcoal (#191815) and "paper" maps to warm paper (#F6F3EC).
 */
type KiiploTheme = "dark" | "paper";

/**
 * The four compact top-level studio tabs that replace the legacy scrolling wall.
 * Each tab renders one focused panel so navigation stays fast and predictable.
 */
type StudioTabId = "gallery" | "share" | "hr" | "join";

/**
 * Allowed category filter keys for the interactive Gallery bento grid.
 * "Real Footage" isolates verified @kiiplobyeaplo clips with direct source URLs.
 */
type GalleryFilter =
  | "All"
  | "Real Footage"
  | "Culinary"
  | "Everyday"
  | "Creative"
  | "Office & HR"
  | "Community";

// ----------------------------------------------------------------------------
// 2. Catalog JSON Schema Interfaces (site/data/kiiplo_catalog.json)
// ----------------------------------------------------------------------------

/**
 * Top-level project metadata honoring CEO Prof. Eaplo and the Golden Rule.
 */
interface KiiploMeta {
  /** Official display title for the volunteer portal. */
  project_name: string;
  /** Attribution line for CEO Prof. Eaplo in London, UK. */
  ceo: string;
  /** Primary brand slogan ("One tool, indefinite use!"). */
  slogan: string;
  /** Extended community motto about imagination and earning a Kiiplo. */
  motto: string;
  /** The Golden Rule: never define what a Kiiplo is, only what it can do. */
  golden_rule: string;
  /** Creator origin metadata (Prof. Eaplo / eaplo.engineering). */
  creator_origin: string;
  /** Short verified milestone highlights shown in hero metadata pills. */
  verified_highlights: string[];
  /** ISO date string of the last catalog update. */
  last_updated: string;
}

/**
 * Contact slot placeholders (strictly TBD until official org routing is active).
 */
interface KiiploContacts {
  /** Official HR inbox placeholder (TBD). */
  hr_email: string;
  /** Volunteer intake inbox placeholder (TBD). */
  volunteer_intake_email: string;
  /** Press and partnerships inbox placeholder (TBD). */
  press_and_partnerships_email: string;
  /** Community hotline placeholder (TBD). */
  phone_hotline: string;
  /** Physical mailing address placeholder (TBD). */
  mailing_address: string;
  /** GitHub repository reference URL string. */
  github_repo_url: string;
}

/**
 * Social channel entry rendered in the Join & Links tactile pill directory.
 */
interface KiiploSocialChannel {
  /** Stable lowercase platform identifier (e.g., "instagram", "youtube"). */
  id: string;
  /** Human-readable platform display name. */
  platform: string;
  /** Official handle or "TBD" when not yet launched. */
  handle: string;
  /** Verified HTTPS URL or "TBD" for upcoming channels. */
  url: string;
  /** Activation state: "reference" for live links or "tbd" for placeholders. */
  status: "reference" | "tbd";
  /** Concise description of the channel's role in the Kiiplo community. */
  description: string;
  /** Short action label displayed inside the channel pill. */
  cta_label: string;
}

/**
 * Individual gallery entry representing either real @kiiplobyeaplo footage
 * or an editorial SVG field observation poster.
 */
interface KiiploGalleryItem {
  /** Unique item identifier (e.g., "kiiplo-real-01" or "kiiplo-01"). */
  id: string;
  /** Display title of the verified Kiiplo capability. */
  title: string;
  /** Category tag used by the Gallery filter bar. */
  category: Exclude<GalleryFilter, "All" | "Real Footage">;
  /** Relative local asset path inside site/assets/. */
  image_path: string;
  /** Accessible alt text describing the visual frame or poster. */
  image_alt: string;
  /** Full field description of what the Kiiplo does in this scenario. */
  what_it_does: string;
  /** Attribution string (Prof. Eaplo or HR Field Observation). */
  verified_by: string;
  /** Playful difficulty rating ("Effortless", "Intermediate", "Visionary"). */
  difficulty: string;
  /** Community engagement question displayed inside the modal inspector. */
  community_prompt: string;
  /** Optional verified YouTube Short URL for real field footage entries. */
  source_url?: string;
}

/**
 * Human Resources governance document entry linking to the GitHub repository.
 */
interface KiiploHrDocument {
  /** Unique document slug. */
  id: string;
  /** Concise title rendered on the compact HR pill. */
  title: string;
  /** Repository-relative Markdown path (e.g., "hr/VOLUNTEER_HANDBOOK.md"). */
  path: string;
  /** Organizational category ("Governance", "Core Policy", "Templates", etc.). */
  category: string;
  /** Short one-sentence summary of the document's scope. */
  summary: string;
  /** Compact status badge text ("Start Here", "Essential", "Form", etc.). */
  badge: string;
}

/**
 * Complete parsed catalog payload loaded from ./data/kiiplo_catalog.json.
 */
interface KiiploCatalog {
  /** Project metadata block. */
  meta: KiiploMeta;
  /** Contact placeholder directory. */
  contacts: KiiploContacts;
  /** Official and upcoming social channels. */
  socials: KiiploSocialChannel[];
  /** Verified real footage and editorial SVG gallery items. */
  gallery: KiiploGalleryItem[];
  /** Ten HR handbook, policy, and template documents. */
  hr_documents: KiiploHrDocument[];
}

// ----------------------------------------------------------------------------
// 3. Interactive Widget Data Contracts
// ----------------------------------------------------------------------------

/**
 * Single verified capability entry for the Hero Random Kiiplo Use ticker.
 */
interface RandomUseEntry {
  /** Short punchy headline shown inside the ticker readout. */
  label: string;
  /** Tag or hashtag identifying the verified use (e.g., "#trolleyhack"). */
  tag: string;
  /** One-line playful description keeping the Golden Rule intact. */
  note: string;
}

/**
 * Single deadpan-serious Q&A item rendered in the HR Desk Quick Answers widget.
 */
interface HrQuickAnswer {
  /** Stable identifier for aria-controls and accordion state tracking. */
  id: string;
  /** Frequent question asked by prospective volunteers or curious visitors. */
  question: string;
  /** Official deadpan-serious HR response. */
  answer: string;
  /** Small stamp badge shown beside the answer (e.g., "GOLDEN RULE"). */
  stamp: string;
}

/**
 * Ephemeral in-memory contact intake payload. NEVER written to browser storage.
 */
interface IntakePayload {
  /** Volunteer or fan display name (or "Anonymous Fan" when omitted). */
  name: string;
  /** Selected topic (Fan Mail, General Message, Volunteer Onboarding, HR Inquiry). */
  interest: string;
  /** Optional contact email address held strictly in RAM until cleared or sent. */
  email: string;
  /** Optional phone number held strictly in RAM until cleared or sent. */
  phone: string;
  /** Required fan mail, question, or volunteer message held strictly in RAM. */
  message: string;
}

// ----------------------------------------------------------------------------
// 4. Multilingual Content Moderation & Community Uses Wall Contracts
// ----------------------------------------------------------------------------

/**
 * Metadata header block stored inside ./data/moderation_lexicon.json.
 * Optional fields allow the generated lexicon to evolve without breaking clients.
 */
interface ModerationLexiconMeta {
  /** Schema or lexicon version tag. */
  version?: string;
  /** Total number of covered languages across boundary and substring lists. */
  language_count?: number;
  /** Human-readable description of the conservative safety scope. */
  description?: string;
  /** ISO date or timestamp when the lexicon was generated. */
  generated_at?: string;
}

/**
 * Complete 27-language conservative moderation lexicon loaded at startup from
 * ./data/moderation_lexicon.json (or backed by the offline built-in fallback).
 */
interface ModerationLexicon {
  /** Descriptive lexicon metadata block. */
  meta?: ModerationLexiconMeta;
  /**
   * Languages using whitespace/punctuation word boundaries (e.g., English,
   * Spanish, French, German, Russian, Greek, etc.) so benign substrings never
   * trigger false positives.
   */
  word_boundary_languages: Record<string, string[]>;
  /**
   * Script families without Latin-style spaces (e.g., Chinese, Japanese,
   * Korean, Arabic, Thai, Hindi) checked via normalized substring matching.
   */
  substring_languages: Record<string, string[]>;
  /**
   * Cross-language conservative safety phrases covering hate speech, violence,
   * self-harm, scams, and explicit content.
   */
  conservative_safety: string[];
}

/**
 * Structured submission fields evaluated by moderateSubmission() prior to
 * publishing a Community Use entry or building a copyable report.
 */
interface ModerationFields {
  /** Short title describing the Kiiplo capability. */
  title: string;
  /** Body description explaining what the Kiiplo accomplished. */
  body: string;
  /** Optional volunteer name or community handle. */
  author: string;
}

/**
 * Outcome returned by moderateSubmission() for a single submission check.
 * When allowed is false, matchedWord names the exact offending token or phrase.
 */
interface ModerationResult {
  /** True when all submitted fields pass conservative moderation checks. */
  allowed: boolean;
  /** Exact original or normalized banned token when blocked, or empty string. */
  matchedWord: string;
  /** Language or safety category label (e.g., "English", "Anti-Spam"). */
  language: string;
  /** Polite, clear explanation helping the user fix their draft. */
  reason: string;
}

/**
 * Single published Community Use entry rendered in the Community Uses wall.
 * Either persisted via the Cloudflare Worker API or held in volatile session RAM.
 */
interface CommunityUseEntry {
  /** Unique entry identifier (server UUID or local session ID). */
  id: string;
  /** Sanitized short title of the Kiiplo discovery. */
  title: string;
  /** Sanitized description of what the Kiiplo did. */
  body: string;
  /** Sanitized contributor name or "Community Volunteer". */
  author: string;
  /** ISO 8601 timestamp string recording when the entry was shared. */
  created_at: string;
  /** True when stored only in volatile browser RAM while WALL_API_ENDPOINT is TBD. */
  localOnly?: boolean;
}
