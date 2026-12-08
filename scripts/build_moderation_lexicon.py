#!/usr/bin/env python3
"""
PROGRAM / FILE: scripts/build_moderation_lexicon.py
PROGRAMMER:     Team Kiiplo Moderation Engineering
LAST MODIFIED:  2026-12-07
PURPOSE:        Fetch, normalize, deduplicate, and package the 27-language
                open-source LDNOOBW (List of Dirty, Naughty, Obscene, and
                Otherwise Bad Words, CC-BY-4.0) profanity lexicons alongside
                Team Kiiplo's conservative scam, spam, and phishing safety
                triggers into `data/moderation_lexicon.json`, then mirror the
                canonical artifact to `site/data/moderation_lexicon.json`
                with verified SHA-256 parity.

INVARIANTS:
  - Uses Python 3 standard library only (zero third-party dependencies).
  - Resolves all file paths relative to this script's repository root.
  - Fails closed (non-zero exit code) if any of the 27 LDNOOBW language
    wordlists fails to download, parses empty, or fails SHA-256 parity.
  - Strips empty lines, 1-character false-positive tokens, and any accidental
    email-like tokens containing '@' or phone-number patterns.
"""

from __future__ import annotations

import hashlib
import json
import re
import shutil
import sys
import time
import unicodedata
import urllib.error
import urllib.request
from pathlib import Path

# Base raw GitHub URL for the upstream LDNOOBW repository (CC-BY-4.0 license).
LDNOOBW_BASE_URL = (
    "https://raw.githubusercontent.com/"
    "LDNOOBW/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words/master"
)

# Full mapping of all 27 supported LDNOOBW language codes to readable names.
LANGUAGE_NAMES: dict[str, str] = {
    "ar": "Arabic",
    "cs": "Czech",
    "da": "Danish",
    "de": "German",
    "en": "English",
    "eo": "Esperanto",
    "es": "Spanish",
    "fa": "Persian",
    "fi": "Finnish",
    "fil": "Filipino",
    "fr": "French",
    "hi": "Hindi",
    "hu": "Hungarian",
    "it": "Italian",
    "ja": "Japanese",
    "kab": "Kabyle",
    "ko": "Korean",
    "nl": "Dutch",
    "no": "Norwegian",
    "pl": "Polish",
    "pt": "Portuguese",
    "ru": "Russian",
    "sv": "Swedish",
    "th": "Thai",
    "tlh": "Klingon",
    "tr": "Turkish",
    "zh": "Chinese",
}

# Languages where words are not reliably delimited by ASCII spaces, requiring
# substring matching during moderation checks.
SUBSTRING_LANG_CODES: tuple[str, ...] = (
    "ar",
    "fa",
    "hi",
    "ja",
    "ko",
    "th",
    "zh",
)

# Languages where space or punctuation boundaries separate tokens, allowing
# word-boundary matching to minimize false positives on innocent words.
WORD_BOUNDARY_LANG_CODES: tuple[str, ...] = tuple(
    sorted(code for code in LANGUAGE_NAMES if code not in SUBSTRING_LANG_CODES)
)

# Conservative scam, spam, phishing, and off-platform solicitation triggers.
# Every term is kept lowercase and free of personal data or email patterns.
# Grouped by abuse category so maintainers can audit additions cleanly.
CONSERVATIVE_SAFETY_TERMS: tuple[str, ...] = (
    # Crypto scams, fake giveaways, and wallet-draining lures.
    "binance giveaway",
    "bitcoin doubling",
    "crypto giveaway",
    "crypto recovery",
    "double your bitcoin",
    "double your crypto",
    "ethereum giveaway",
    "forex signals",
    "free bitcoin",
    "free crypto",
    "investment scam",
    "passive income crypto",
    "ponzi",
    "pump and dump",
    "recovery hacker",
    "seed phrase",
    "wallet drainer",
    # Phishing, financial fraud, and fake-prize spam triggers.
    "cashapp flip",
    "earn money fast",
    "free gift card",
    "free iphone",
    "free nitro",
    "free robux",
    "free vbucks",
    "get rich quick",
    "hacked accounts",
    "instant loan",
    "make money from home",
    "nigerian prince",
    "payday loan",
    "paypal flip",
    "phishing",
    "wire transfer",
    # Gambling, betting, and pharmaceutical spam terms.
    "betting tips",
    "casino",
    "cialis",
    "online casino",
    "slot machine bonus",
    "sports betting",
    "viagra",
    # Off-platform solicitation and engagement-farm spam.
    "buy followers",
    "buy views",
    "click my bio",
    "dm for promo",
    "dm me on telegram",
    "dm me on whatsapp",
    "message me on telegram",
    "message me on whatsapp",
    "telegram me",
    "text me on whatsapp",
    "whatsapp me",
    # Adult-solicitation and explicit-platform spam triggers.
    "adult dating",
    "cam girl",
    "camgirls",
    "chaturbate",
    "escort service",
    "hot singles",
    "leaked nudes",
    "link in bio for nudes",
    "live cams",
    "onlyfans",
    "porn hub",
    "pornhub",
    "send nudes",
    "sexting",
    "sugar daddy",
    "sugar mommy",
    "xvideos",
)

# Hygiene regex to ensure no phone-number pattern leaks into the output JSON.
PHONE_PATTERN = re.compile(
    r"(?<!\d)(?:\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]\d{3}[-.\s]\d{4}(?!\d)"
)

# Whitespace collapsing pattern for normalizing multi-word lexicon entries.
MULTISPACE_PATTERN = re.compile(r"\s+")

# HTTP request settings for fetching raw LDNOOBW wordlists reliably.
REQUEST_TIMEOUT_SECONDS = 20
MAX_FETCH_ATTEMPTS = 3
USER_AGENT = "TeamKiiplo-ModerationLexiconBuilder/1.0 (+https://teamkiiplo.github.io)"


def compute_sha256(file_path: Path) -> str:
    """Compute the lowercase hexadecimal SHA-256 digest of a file on disk.

    Args:
        file_path: Path to an existing readable file.

    Returns:
        64-character lowercase hexadecimal SHA-256 digest string.
    """
    # Stream in 64 KiB chunks so memory usage stays constant regardless of size.
    hasher = hashlib.sha256()
    with file_path.open("rb") as handle:
        # Feed successive binary chunks into the incremental SHA-256 context.
        for chunk in iter(lambda: handle.read(65536), b""):
            hasher.update(chunk)
    # Return the canonical lowercase hex representation for parity checks.
    return hasher.hexdigest()


def fetch_language_wordlist(lang_code: str) -> str:
    """Download a single raw LDNOOBW wordlist from GitHub with bounded retries.

    Args:
        lang_code: Two- or three-letter LDNOOBW language code (e.g. 'en', 'zh').

    Returns:
        Decoded UTF-8 text content of the upstream wordlist.

    Raises:
        RuntimeError: If all download attempts fail or return empty text.
    """
    # Construct the canonical raw GitHub URL for the requested language file.
    url = f"{LDNOOBW_BASE_URL}/{lang_code}"
    last_error: Exception | None = None

    # Retry transient network hiccups with short exponential backoff.
    for attempt in range(1, MAX_FETCH_ATTEMPTS + 1):
        # Identify the Team Kiiplo builder explicitly via User-Agent header.
        request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
        try:
            with urllib.request.urlopen(
                request, timeout=REQUEST_TIMEOUT_SECONDS
            ) as response:
                # Decode strictly as UTF-8 so corrupted downloads fail closed.
                payload = response.read().decode("utf-8", errors="strict")
                if payload.strip():
                    return payload
                raise RuntimeError(f"Empty wordlist body returned for '{lang_code}'")
        except (urllib.error.URLError, TimeoutError, UnicodeDecodeError, RuntimeError) as exc:
            # Record the latest exception and pause briefly before retrying.
            last_error = exc
            if attempt < MAX_FETCH_ATTEMPTS:
                time.sleep(0.5 * attempt)

    # All bounded retries exhausted; fail closed with an actionable diagnostic.
    raise RuntimeError(
        f"Failed to fetch LDNOOBW wordlist for '{lang_code}' from {url}: {last_error}"
    )


def normalize_terms(raw_lines: list[str]) -> list[str]:
    """Normalize, filter, and deduplicate a list of moderation terms.

    Normalization steps applied to every candidate line:
      1. Apply Unicode NFC normalization for consistent character representation.
      2. Trim outer whitespace and collapse internal runs of whitespace.
      3. Lowercase the token for case-insensitive matching.
      4. Drop empty strings and 1-character tokens to prevent false positives.
      5. Drop any token containing '@' or matching a phone-number pattern so
         accidental contact strings never enter the published lexicon.

    Args:
        raw_lines: Iterable of raw text lines from an upstream wordlist.

    Returns:
        Sorted list of unique normalized moderation terms.
    """
    unique_terms: set[str] = set()

    for raw_line in raw_lines:
        # Normalize Unicode composition, collapse whitespace, and lowercase.
        cleaned = unicodedata.normalize("NFC", raw_line)
        cleaned = MULTISPACE_PATTERN.sub(" ", cleaned.strip()).lower()

        # Skip empty lines and tiny 1-character tokens that cause false positives.
        if len(cleaned) < 2:
            continue

        # Enforce strict contact hygiene: never emit '@' handles/emails or phones.
        if "@" in cleaned or PHONE_PATTERN.search(cleaned):
            continue

        unique_terms.add(cleaned)

    return sorted(unique_terms)


def build_lexicon_payload() -> dict[str, object]:
    """Fetch all 27 LDNOOBW wordlists and assemble the canonical lexicon dict.

    Returns:
        Dictionary ready for deterministic JSON serialization with `meta`,
        `word_boundary_languages`, `substring_languages`, and
        `conservative_safety` sections.

    Raises:
        RuntimeError: If any language wordlist is empty after normalization.
    """
    word_boundary_languages: dict[str, list[str]] = {}
    substring_languages: dict[str, list[str]] = {}

    # Download and normalize every word-boundary language wordlist.
    for code in WORD_BOUNDARY_LANG_CODES:
        raw_text = fetch_language_wordlist(code)
        terms = normalize_terms(raw_text.splitlines())
        if not terms:
            raise RuntimeError(
                f"Normalized wordlist for word-boundary language '{code}' is empty"
            )
        word_boundary_languages[code] = terms
        print(
            f"[FETCH] word_boundary/{code} ({LANGUAGE_NAMES[code]}): "
            f"{len(terms)} terms"
        )

    # Download and normalize every substring-matched language wordlist.
    for code in SUBSTRING_LANG_CODES:
        raw_text = fetch_language_wordlist(code)
        terms = normalize_terms(raw_text.splitlines())
        if not terms:
            raise RuntimeError(
                f"Normalized wordlist for substring language '{code}' is empty"
            )
        substring_languages[code] = terms
        print(
            f"[FETCH] substring/{code} ({LANGUAGE_NAMES[code]}): "
            f"{len(terms)} terms"
        )

    # Normalize the curated conservative safety list through the exact same gate.
    conservative_safety = normalize_terms(list(CONSERVATIVE_SAFETY_TERMS))

    # Compute exact aggregate counts across all buckets for metadata reporting.
    language_count = len(word_boundary_languages) + len(substring_languages)
    total_language_terms = sum(
        len(items) for items in word_boundary_languages.values()
    ) + sum(len(items) for items in substring_languages.values())
    total_terms = total_language_terms + len(conservative_safety)

    # Assemble the structured lexicon document with explicit CC-BY-4.0 attribution.
    return {
        "meta": {
            "source": "LDNOOBW (CC-BY-4.0)",
            "source_url": (
                "https://github.com/LDNOOBW/"
                "List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words"
            ),
            "license": "CC-BY-4.0",
            "language_count": language_count,
            "total_terms": total_terms,
            "language_terms": total_language_terms,
            "conservative_safety_terms": len(conservative_safety),
            "last_updated": "2026-12-07",
            "language_names": LANGUAGE_NAMES,
        },
        "word_boundary_languages": word_boundary_languages,
        "substring_languages": substring_languages,
        "conservative_safety": conservative_safety,
    }


def write_and_mirror_lexicon(repo_root: Path, payload: dict[str, object]) -> tuple[Path, Path, str]:
    """Write the canonical JSON lexicon and copy it to `site/data/` with SHA-256 check.

    Args:
        repo_root: Root directory of the `team-kiiplo` repository.
        payload: Structured moderation lexicon dictionary.

    Returns:
        Tuple of (canonical_path, site_path, verified_sha256_digest).

    Raises:
        RuntimeError: If the mirrored file fails SHA-256 parity verification or
            if disallowed '@' strings appear anywhere in the serialized output.
    """
    canonical_path = repo_root / "data" / "moderation_lexicon.json"
    site_path = repo_root / "site" / "data" / "moderation_lexicon.json"

    # Serialize with UTF-8 preservation (ensure_ascii=False) and clean indentation.
    serialized = json.dumps(payload, ensure_ascii=False, indent=2) + "\n"

    # Final defensive hygiene check: reject any serialized '@' character.
    if "@" in serialized:
        raise RuntimeError(
            "Hygiene gate failed: unexpected '@' character found in moderation_lexicon.json"
        )

    # Write canonical artifact under data/ first.
    canonical_path.parent.mkdir(parents=True, exist_ok=True)
    canonical_path.write_text(serialized, encoding="utf-8")

    # Mirror the canonical artifact to site/data/ for static GitHub Pages serving.
    site_path.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(canonical_path, site_path)

    # Independently hash both files to guarantee deterministic byte-for-byte parity.
    canonical_sha = compute_sha256(canonical_path)
    site_sha = compute_sha256(site_path)
    if canonical_sha != site_sha:
        raise RuntimeError(
            f"SHA-256 parity mismatch between {canonical_path} and {site_path}: "
            f"{canonical_sha} != {site_sha}"
        )

    return canonical_path, site_path, canonical_sha


def main() -> int:
    """Execute the full LDNOOBW lexicon build and parity-verified site sync.

    Returns:
        Process exit code: 0 on success, 1 on any network, hygiene, or parity error.
    """
    # Anchor all paths relative to the repository root for cross-platform portability.
    repo_root = Path(__file__).resolve().parent.parent

    # Fetch all 27 language lists, write canonical JSON, and mirror to site/data/.
    try:
        payload = build_lexicon_payload()
        canonical_path, site_path, sha256_hex = write_and_mirror_lexicon(
            repo_root, payload
        )
    except Exception as exc:
        # Report actionable failure details on stderr and exit non-zero.
        print(f"[ERROR] Moderation lexicon build failed: {exc}", file=sys.stderr)
        return 1

    # Print deterministic audit summary with language count, term totals, and SHA-256.
    meta = payload["meta"]
    assert isinstance(meta, dict)
    print(f"[WRITE] Canonical lexicon: {canonical_path.relative_to(repo_root)}")
    print(f"[SYNC]  Mirrored lexicon:  {site_path.relative_to(repo_root)}")
    print(f"[HASH]  Verified SHA-256:  {sha256_hex}")
    print(
        f"[DONE]  Languages: {meta['language_count']} | "
        f"Total curated terms: {meta['total_terms']} "
        f"(LDNOOBW: {meta['language_terms']}, "
        f"conservative_safety: {meta['conservative_safety_terms']})"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
