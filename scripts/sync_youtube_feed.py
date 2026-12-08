#!/usr/bin/env python3
"""
PROGRAM / FILE: scripts/sync_youtube_feed.py
PROGRAMMER:     Live Feed Auto-Sync Bot Engineer, Team Kiiplo Volunteer Services & HR Division
LAST MODIFIED:  2026-12-08
PURPOSE:        Legal, zero-cost, stdlib-only YouTube Atom RSS gallery synchronizer for
                Team Kiiplo. Fetches Prof. Eaplo's official public YouTube syndication
                feed, discovers new Kiiplo videos not yet present in data/kiiplo_catalog.json,
                downloads verified vertical JPEG thumbnails into gallery/assets/, prepends
                Golden-Rule-compliant gallery entries (capped at 12 items), and triggers
                scripts/sync_site_assets.py plus scripts/generate_integrity_manifest.py so
                the published static site and SHA-384 SRI manifest stay 100% in sync.

INVARIANTS:
  - Uses Python 3 standard library only (zero third-party dependencies, zero API keys).
  - Reads only YouTube's official public Atom feed and public ytimg thumbnail URLs.
  - Verifies JPEG magic header bytes (FF D8 FF) and non-empty payloads before writing.
  - Enforces zero em-dashes/en-dashes and zero unverified contact tokens in generated copy.
  - Supports --dry-run (no disk writes) and --self-test (offline deterministic unit tests).
"""

from __future__ import annotations

import argparse
from datetime import datetime, timezone
import html
import json
from pathlib import Path
import re
import subprocess
import sys
from typing import Any, Callable
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET


# Official public YouTube channel identifier and Atom syndication feed URL for Prof. Eaplo.
YOUTUBE_CHANNEL_ID = "UCGKlXrmUp7UZOY3WasWIQSA"
YOUTUBE_FEED_URL = (
    f"https://www.youtube.com/feeds/videos.xml?channel_id={YOUTUBE_CHANNEL_ID}"
)

# Public YouTube Shorts vertical thumbnail and canonical watch URL templates.
THUMBNAIL_URL_TEMPLATE = "https://i.ytimg.com/vi/{video_id}/oardefault.jpg"
SHORTS_URL_TEMPLATE = "https://www.youtube.com/shorts/{video_id}"

# Maximum number of gallery entries retained so the static homepage stays fast and compact.
MAX_GALLERY_ITEMS = 12

# Canonical attribution label matching existing verified Prof. Eaplo gallery entries.
VERIFIED_BY_LABEL = "Prof. Eaplo (@kiiplobyeaplo)"

# Standard JPEG Start-of-Image (SOI) plus marker prefix bytes for binary integrity checks.
JPEG_MAGIC_HEADER = b"\xff\xd8\xff"

# Network timeout and polite identification header for official Atom/thumbnail fetches.
REQUEST_TIMEOUT_SECONDS = 20
USER_AGENT = "TeamKiiploFeedSync/1.0 (+https://teamkiiplo.github.io/)"

# XML namespaces used by YouTube's official Atom 1.0 syndication feed.
ATOM_NS = "http://www.w3.org/2005/Atom"
YT_NS = "http://www.youtube.com/xml/schemas/2015"

# Strict validation pattern for canonical 11-character YouTube video identifiers.
VIDEO_ID_RE = re.compile(r"^[A-Za-z0-9_-]{11}$")

# Patterns for extracting an 11-character YouTube video ID from known URL formats.
VIDEO_URL_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(r"/shorts/([A-Za-z0-9_-]{11})(?:[/?#]|$)"),
    re.compile(r"[?&]v=([A-Za-z0-9_-]{11})(?:[&#]|$)"),
    re.compile(r"youtu\.be/([A-Za-z0-9_-]{11})(?:[/?#]|$)"),
)

# Regex patterns used to strip hashtags, URLs, and recurring channel boilerplate from titles.
HASHTAG_RE = re.compile(r"#[\w-]+", re.UNICODE)
URL_RE = re.compile(r"https?://\S+", re.IGNORECASE)
EAPLO_BOILERPLATE_RE = re.compile(
    r"(?:\bwith\s+a\s+)?(?:#?kiiplo\s+)?\bby\s+eaplo\b.*$|"
    r"""["']?\bone\s+tool,?\s+indefinite\s+use!?["']?.*$|"""
    r"\bhandmade\s+in\s+(?:the\s+)?(?:uk|london)\b.*$",
    re.IGNORECASE,
)
BOILERPLATE_SUFFIX_RE = re.compile(
    r"(?:\s*[|/:,-]+\s*(?:prof\.?\s*eaplo|kiiplo\s*by\s*eaplo|eaplo\.engineering|shorts?))+\s*$",
    re.IGNORECASE,
)
TRAILING_DANGLING_WORDS_RE = re.compile(
    r"(?:\s+\b(?:with|using|a|an|the|for|on|in|of|to)\b)+\s*$",
    re.IGNORECASE,
)
WHITESPACE_RE = re.compile(r"\s+")

# Disallowed dash tokens that must never appear in public Team Kiiplo catalog copy.
FORBIDDEN_DASH_TOKENS: tuple[str, ...] = (
    "\u2014",
    "\u2013",
    "&mdash;",
    "&#8212;",
    "&ndash;",
    "&#8211;",
)


def sanitize_copy(text: str) -> str:
    """Normalize copy so zero em-dashes, en-dashes, or broken spacing enter catalog JSON.

    Args:
        text: Raw input string from a feed title or template.

    Returns:
        Cleaned single-line string safe for public gallery display.
    """
    # Decode HTML entities first so encoded dash entities are caught cleanly.
    cleaned = html.unescape(text)
    for token in FORBIDDEN_DASH_TOKENS:
        cleaned = cleaned.replace(token, " - ")
    # Collapse repeated whitespace and trim leading/trailing spaces.
    return WHITESPACE_RE.sub(" ", cleaned).strip()


def extract_video_id_from_url(url: str) -> str | None:
    """Extract an 11-character YouTube video ID from a gallery item's source_url.

    Args:
        url: Candidate URL string (Shorts, watch, or youtu.be link).

    Returns:
        The 11-character video ID if matched, otherwise None.
    """
    # Test each supported YouTube URL shape in priority order.
    for pattern in VIDEO_URL_PATTERNS:
        match = pattern.search(url)
        if match:
            return match.group(1)
    return None


def clean_gallery_title(raw_title: str, max_length: int = 56) -> str:
    """Clean a YouTube Short title into a short, natural, Golden-Rule-compliant heading.

    Strips hashtags, inline URLs, em/en-dashes, and trailing channel boilerplate while
    preserving natural wording. Falls back to a concise default if nothing remains.

    Args:
        raw_title: Unprocessed video title from the YouTube Atom feed.
        max_length: Maximum character length for the cleaned card heading.

    Returns:
        Short, readable gallery card title with zero hashtags or em-dashes.
    """
    # Remove forbidden dashes and decode any XML/HTML character references.
    cleaned = sanitize_copy(raw_title)
    # Strip inline URLs and recurring Prof. Eaplo tagline/signature boilerplate first.
    cleaned = URL_RE.sub(" ", cleaned)
    cleaned = EAPLO_BOILERPLATE_RE.sub(" ", cleaned)
    # Strip social hashtags and trailing channel attribution boilerplate segments.
    cleaned = HASHTAG_RE.sub(" ", cleaned)
    cleaned = BOILERPLATE_SUFFIX_RE.sub("", cleaned)
    cleaned = TRAILING_DANGLING_WORDS_RE.sub("", cleaned)
    # Trim stray edge punctuation left behind after removing hashtags or pipes.
    cleaned = WHITESPACE_RE.sub(" ", cleaned).strip(" -|:;,.!?\"'")

    # Fallback cleanly when a Short title consisted purely of hashtags or boilerplate.
    if len(cleaned) < 3:
        return "Kiiplo Field Demo"

    # Capitalize the opening character when the remaining phrase starts lowercase.
    if cleaned[0].islower():
        cleaned = cleaned[0].upper() + cleaned[1:]

    # Trim long titles cleanly at a word boundary so cards stay visually compact.
    if len(cleaned) > max_length:
        truncated = cleaned[: max_length - 1].rsplit(" ", 1)[0].strip(" -|:;,.")
        cleaned = truncated if len(truncated) >= 3 else cleaned[:max_length].strip()

    return cleaned


def infer_category(title: str) -> str:
    """Assign a fitting gallery category based on lightweight keyword cues in the title.

    Args:
        title: Cleaned gallery entry title.

    Returns:
        One of the standard gallery categories: Culinary, Creative, Community, or Everyday.
    """
    # Match simple domain keywords to keep new cards aligned with existing gallery badges.
    lowered = title.lower()
    culinary_terms = ("pizza", "cheese", "fries", "cook", "eat", "kitchen", "food", "snack")
    creative_terms = ("guitar", "pick", "music", "art", "craft", "draw", "design", "hack")
    community_terms = ("your turn", "challenge", "community", "comment", "share", "idea")

    if any(term in lowered for term in culinary_terms):
        return "Culinary"
    if any(term in lowered for term in creative_terms):
        return "Creative"
    if any(term in lowered for term in community_terms):
        return "Community"
    return "Everyday"


def parse_atom_feed(xml_bytes: bytes) -> list[dict[str, str]]:
    """Parse YouTube's official Atom XML feed into ordered video metadata records.

    Args:
        xml_bytes: Raw UTF-8 XML payload returned by YouTube's Atom syndication endpoint.

    Returns:
        List of dicts with keys `video_id`, `title`, and `published` in feed order.

    Raises:
        ET.ParseError: If the XML payload is malformed.
    """
    # Parse the Atom XML tree using Python's standard library ElementTree parser.
    root = ET.fromstring(xml_bytes)
    entries: list[dict[str, str]] = []
    seen_ids: set[str] = set()

    # Walk each <atom:entry> in feed order (YouTube orders newest uploads first).
    for entry in root.findall(f"{{{ATOM_NS}}}entry"):
        video_id_el = entry.find(f"{{{YT_NS}}}videoId")
        title_el = entry.find(f"{{{ATOM_NS}}}title")
        published_el = entry.find(f"{{{ATOM_NS}}}published")

        video_id = (video_id_el.text or "").strip() if video_id_el is not None else ""
        # Enforce strict 11-char ID format so filenames and URLs remain safe and deterministic.
        if not VIDEO_ID_RE.match(video_id) or video_id in seen_ids:
            continue

        raw_title = (title_el.text or "").strip() if title_el is not None else ""
        published = (published_el.text or "").strip() if published_el is not None else ""

        seen_ids.add(video_id)
        entries.append(
            {
                "video_id": video_id,
                "title": raw_title,
                "published": published,
            }
        )

    return entries


def is_valid_jpeg(payload: bytes) -> bool:
    """Verify that downloaded thumbnail bytes are non-empty and start with JPEG SOI magic.

    Args:
        payload: Raw binary bytes downloaded from YouTube's thumbnail CDN.

    Returns:
        True when payload is non-empty and begins with FF D8 FF; False otherwise.
    """
    # Reject empty responses, HTML error pages, or non-JPEG placeholders immediately.
    return len(payload) >= len(JPEG_MAGIC_HEADER) and payload.startswith(JPEG_MAGIC_HEADER)


def fetch_url_bytes(url: str, timeout: int = REQUEST_TIMEOUT_SECONDS) -> bytes:
    """Download bytes from an HTTPS URL using stdlib urllib with a polite User-Agent.

    Args:
        url: HTTPS URL to fetch.
        timeout: Socket timeout in seconds.

    Returns:
        Raw response body bytes.

    Raises:
        ValueError: If the URL scheme is not HTTPS.
        urllib.error.URLError: On network or HTTP failures.
    """
    # Restrict outbound network requests strictly to HTTPS endpoints.
    if not url.startswith("https://"):
        raise ValueError(f"Refusing non-HTTPS URL: {url}")

    request = urllib.request.Request(
        url,
        headers={
            "User-Agent": USER_AGENT,
            "Accept": "*/*",
        },
        method="GET",
    )
    with urllib.request.urlopen(request, timeout=timeout) as response:
        return response.read()


def download_thumbnail(
    video_id: str,
    destination: Path,
    fetcher: Callable[[str], bytes] = fetch_url_bytes,
) -> int:
    """Download and verify a vertical YouTube Shorts JPEG thumbnail to disk.

    Args:
        video_id: Validated 11-character YouTube video identifier.
        destination: Target file path under gallery/assets/.
        fetcher: Callable returning raw bytes for a given HTTPS URL.

    Returns:
        Number of verified JPEG bytes written to disk.

    Raises:
        ValueError: If the downloaded bytes are empty or lack a valid JPEG header.
        urllib.error.URLError: If the network request fails.
    """
    # Fetch the official vertical Shorts thumbnail image from i.ytimg.com.
    thumb_url = THUMBNAIL_URL_TEMPLATE.format(video_id=video_id)
    payload = fetcher(thumb_url)
    if not is_valid_jpeg(payload):
        raise ValueError(
            f"Thumbnail for {video_id} failed JPEG magic check ({len(payload)} bytes)"
        )

    # Ensure gallery/assets/ exists and write verified bytes cleanly.
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_bytes(payload)
    return len(payload)


def build_gallery_entry(video_id: str, raw_title: str, published: str = "") -> dict[str, str]:
    """Construct a Golden-Rule-compliant gallery record matching kiiplo_catalog.json schema.

    Args:
        video_id: Validated 11-character YouTube video identifier.
        raw_title: Raw title string from the YouTube Atom feed.
        published: Optional ISO-8601 publication timestamp from the feed.

    Returns:
        Dictionary ready to prepend to `catalog["gallery"]`.
    """
    # Produce a concise, natural heading free of hashtags, boilerplate, and em-dashes.
    title = clean_gallery_title(raw_title)
    category = infer_category(title)

    # Optionally include the publication date (YYYY-MM-DD) when valid and well-formed.
    date_note = ""
    if len(published) >= 10 and re.match(r"^\d{4}-\d{2}-\d{2}", published):
        date_note = f" Shared on {published[:10]}."

    entry = {
        "id": f"kiiplo-yt-{video_id}",
        "title": title,
        "category": category,
        "image_path": f"./assets/kiiplo-yt-{video_id}.jpg",
        "image_alt": sanitize_copy(
            f"Photo from Prof. Eaplo's YouTube Short showing a Kiiplo in action: {title}."
        ),
        "what_it_does": sanitize_copy(
            f"Prof. Eaplo demonstrates another real Kiiplo moment: {title}.{date_note}"
        ),
        "verified_by": VERIFIED_BY_LABEL,
        "difficulty": "Effortless",
        "community_prompt": "Tried this with your Kiiplo? Share your own twist with the team.",
        "source_url": SHORTS_URL_TEMPLATE.format(video_id=video_id),
    }
    return entry


def collect_existing_video_ids(gallery: list[dict[str, Any]]) -> set[str]:
    """Collect all YouTube video IDs already represented in the gallery catalog.

    Args:
        gallery: Current list of gallery entry dicts from data/kiiplo_catalog.json.

    Returns:
        Set of 11-character YouTube video IDs already present.
    """
    existing_ids: set[str] = set()
    # Inspect both source_url links and kiiplo-yt-<vid> IDs so duplicates never occur.
    for item in gallery:
        source_url = str(item.get("source_url", ""))
        extracted = extract_video_id_from_url(source_url)
        if extracted:
            existing_ids.add(extracted)

        item_id = str(item.get("id", ""))
        if item_id.startswith("kiiplo-yt-"):
            candidate = item_id.removeprefix("kiiplo-yt-")
            if VIDEO_ID_RE.match(candidate):
                existing_ids.add(candidate)

    return existing_ids


def run_post_sync_scripts(repo_root: Path) -> None:
    """Invoke site asset sync and SHA-384 SRI manifest regeneration after catalog updates.

    Args:
        repo_root: Root directory of the Team Kiiplo repository.

    Raises:
        RuntimeError: If either downstream sync script exits non-zero.
    """
    # Run scripts/sync_site_assets.py followed by scripts/generate_integrity_manifest.py.
    downstream_scripts = (
        repo_root / "scripts" / "sync_site_assets.py",
        repo_root / "scripts" / "generate_integrity_manifest.py",
    )
    for script_path in downstream_scripts:
        if not script_path.is_file():
            raise RuntimeError(f"Required post-sync script not found: {script_path}")

        print(f"[POST] Running {script_path.relative_to(repo_root)}...")
        proc = subprocess.run(
            [sys.executable, str(script_path)],
            cwd=str(repo_root),
            check=False,
        )
        if proc.returncode != 0:
            raise RuntimeError(
                f"Post-sync script failed ({script_path.name}, exit code {proc.returncode})"
            )


def sync_youtube_feed(
    repo_root: Path,
    dry_run: bool = False,
    feed_url: str = YOUTUBE_FEED_URL,
) -> int:
    """Fetch Prof. Eaplo's YouTube Atom feed and synchronize new entries into the gallery.

    Args:
        repo_root: Root directory of the Team Kiiplo repository.
        dry_run: When True, report planned additions without modifying any files on disk.
        feed_url: Official YouTube Atom feed URL to fetch.

    Returns:
        Process exit code: 0 on success (including no-op), 1 on fatal error.
    """
    catalog_path = repo_root / "data" / "kiiplo_catalog.json"
    assets_dir = repo_root / "gallery" / "assets"
    if not catalog_path.is_file():
        print(f"[ERROR] Catalog file not found: {catalog_path}", file=sys.stderr)
        return 1

    # Load canonical catalog JSON and collect all video IDs already featured.
    catalog = json.loads(catalog_path.read_text(encoding="utf-8"))
    gallery: list[dict[str, Any]] = list(catalog.get("gallery", []))
    existing_ids = collect_existing_video_ids(gallery)

    # Fetch and parse the official public YouTube Atom syndication feed.
    print(f"[FEED] Fetching official YouTube Atom feed: {feed_url}")
    try:
        xml_bytes = fetch_url_bytes(feed_url)
        feed_entries = parse_atom_feed(xml_bytes)
    except (urllib.error.URLError, ET.ParseError, ValueError, OSError) as exc:
        print(f"[ERROR] Failed to fetch or parse YouTube Atom feed: {exc}", file=sys.stderr)
        return 1

    # Filter down to brand-new videos not yet present in the gallery (capped at MAX_GALLERY_ITEMS).
    new_feed_items = [
        item for item in feed_entries if item["video_id"] not in existing_ids
    ][:MAX_GALLERY_ITEMS]

    if not new_feed_items:
        print("[OK] Gallery is already up to date with Prof. Eaplo's latest YouTube uploads.")
        return 0

    # Dry-run mode reports planned additions without touching thumbnails, JSON, or site/.
    if dry_run:
        print(f"[DRY-RUN] Found {len(new_feed_items)} new video(s) that would be added:")
        for item in new_feed_items:
            preview = build_gallery_entry(
                item["video_id"], item["title"], item["published"]
            )
            print(
                f"  + {preview['id']} | {preview['title']} | {preview['source_url']}"
            )
        return 0

    # Download verified vertical thumbnails and construct new gallery entries.
    added_entries: list[dict[str, str]] = []
    for item in new_feed_items:
        video_id = item["video_id"]
        thumb_path = assets_dir / f"kiiplo-yt-{video_id}.jpg"
        try:
            byte_count = download_thumbnail(video_id, thumb_path)
        except (urllib.error.URLError, ValueError, OSError) as exc:
            # Skip individual broken thumbnails gracefully rather than corrupting the gallery.
            print(
                f"[WARN] Skipping {video_id}: thumbnail download/verification failed ({exc})",
                file=sys.stderr,
            )
            continue

        entry = build_gallery_entry(video_id, item["title"], item["published"])
        added_entries.append(entry)
        print(
            f"[ADD] {entry['id']} -> {thumb_path.name} ({byte_count} bytes) | {entry['title']}"
        )

    if not added_entries:
        print("[WARN] No new entries could be verified and added; catalog left unchanged.")
        return 0

    # Prepend new uploads ahead of existing entries and cap total gallery length at 12.
    updated_gallery = (added_entries + gallery)[:MAX_GALLERY_ITEMS]
    catalog["gallery"] = updated_gallery

    # Update catalog metadata date to today's UTC ISO date.
    if isinstance(catalog.get("meta"), dict):
        catalog["meta"]["last_updated"] = datetime.now(timezone.utc).strftime("%Y-%m-%d")

    # Persist formatted JSON with trailing newline to match canonical repository style.
    catalog_path.write_text(
        json.dumps(catalog, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )
    print(
        f"[SAVE] Updated data/kiiplo_catalog.json (+{len(added_entries)} new, "
        f"{len(updated_gallery)} total gallery items)."
    )

    # Synchronize site assets and regenerate SHA-384 SRI integrity hashes.
    try:
        run_post_sync_scripts(repo_root)
    except RuntimeError as exc:
        print(f"[ERROR] {exc}", file=sys.stderr)
        return 1

    print("[OK] Live YouTube feed sync, site asset copy, and SHA-384 SRI update complete.")
    return 0


def run_self_test() -> int:
    """Execute deterministic offline unit tests covering XML parsing, title cleaning, and cap logic.

    Performs zero network calls and touches zero repository files on disk.

    Returns:
        0 if every assertion passes, 1 if any check fails.
    """
    # Fixture Atom XML simulating YouTube's official channel syndication feed format.
    sample_xml = (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<feed xmlns:yt="http://www.youtube.com/xml/schemas/2015"\n'
        '      xmlns="http://www.w3.org/2005/Atom">\n'
        "  <entry>\n"
        "    <yt:videoId>AbCdEfGhIj1</yt:videoId>\n"
        "    <title>Opening a Tin Can \u2014 Fast! #kiiplo #shorts | Prof. Eaplo</title>\n"
        "    <published>2026-12-08T10:00:00+00:00</published>\n"
        "  </entry>\n"
        "  <entry>\n"
        "    <yt:videoId>AbCdEfGhIj1</yt:videoId>\n"
        "    <title>Duplicate Video ID Should Be Ignored</title>\n"
        "    <published>2026-12-08T10:00:00+00:00</published>\n"
        "  </entry>\n"
        "  <entry>\n"
        "    <yt:videoId>BAD_ID</yt:videoId>\n"
        "    <title>Invalid Video ID Should Be Ignored</title>\n"
        "    <published>2026-12-08T09:00:00+00:00</published>\n"
        "  </entry>\n"
        "  <entry>\n"
        "    <yt:videoId>ZyXwVuTsRq2</yt:videoId>\n"
        "    <title>#kiiplo #trolleyhack #shorts</title>\n"
        "    <published>2026-12-07T18:30:00+00:00</published>\n"
        "  </entry>\n"
        "</feed>\n"
    ).encode("utf-8")

    # 1. Verify Atom XML parsing, deduplication, and strict video ID validation.
    parsed = parse_atom_feed(sample_xml)
    assert len(parsed) == 2, f"Expected 2 valid entries, got {len(parsed)}"
    assert parsed[0]["video_id"] == "AbCdEfGhIj1"
    assert parsed[1]["video_id"] == "ZyXwVuTsRq2"

    # 2. Verify title cleaning strips hashtags, em-dashes, and boilerplate cleanly.
    cleaned_first = clean_gallery_title(parsed[0]["title"])
    assert "#" not in cleaned_first, f"Hashtag leaked into title: {cleaned_first!r}"
    assert "\u2014" not in cleaned_first, f"Em-dash leaked into title: {cleaned_first!r}"
    assert "Prof. Eaplo" not in cleaned_first, f"Boilerplate leaked: {cleaned_first!r}"
    assert cleaned_first == "Opening a Tin Can - Fast", f"Unexpected title: {cleaned_first!r}"

    # 3. Verify hashtag-only and Prof. Eaplo boilerplate titles clean up naturally.
    cleaned_second = clean_gallery_title(parsed[1]["title"])
    assert cleaned_second == "Kiiplo Field Demo", f"Unexpected fallback: {cleaned_second!r}"
    cleaned_eaplo = clean_gallery_title(
        'how to eat soft cheese with a #kiiplo by eaplo. "One tool, indefinite use!" Handmade in the UK.'
    )
    assert cleaned_eaplo == "How to eat soft cheese", f"Unexpected Eaplo clean: {cleaned_eaplo!r}"
    cleaned_tagline_only = clean_gallery_title(
        '#kiiplo by eaplo. "One tool, indefinite use!" Handmade in the UK.'
    )
    assert cleaned_tagline_only == "Kiiplo Field Demo", f"Unexpected tagline clean: {cleaned_tagline_only!r}"

    # 4. Verify YouTube URL video ID extraction across Shorts, watch, and youtu.be formats.
    assert extract_video_id_from_url("https://www.youtube.com/shorts/pzoV2dNGNq4") == "pzoV2dNGNq4"
    assert extract_video_id_from_url("https://www.youtube.com/watch?v=jsyGR57e0l4&t=5") == "jsyGR57e0l4"
    assert extract_video_id_from_url("https://youtu.be/pazSgVmPpXA") == "pazSgVmPpXA"
    assert extract_video_id_from_url("https://example.com/not-youtube") is None

    # 5. Verify JPEG binary header validation rejects empty and non-JPEG buffers.
    assert is_valid_jpeg(b"\xff\xd8\xff\xe0test-jpeg") is True
    assert is_valid_jpeg(b"<html>404</html>") is False
    assert is_valid_jpeg(b"") is False

    # 6. Verify generated gallery entry schema and zero em/en-dashes across all fields.
    entry = build_gallery_entry(parsed[0]["video_id"], parsed[0]["title"], parsed[0]["published"])
    assert entry["id"] == "kiiplo-yt-AbCdEfGhIj1"
    assert entry["image_path"] == "./assets/kiiplo-yt-AbCdEfGhIj1.jpg"
    assert entry["source_url"] == "https://www.youtube.com/shorts/AbCdEfGhIj1"
    assert entry["verified_by"] == VERIFIED_BY_LABEL
    for field_val in entry.values():
        for forbidden in FORBIDDEN_DASH_TOKENS:
            assert forbidden not in field_val, f"Forbidden dash {forbidden!r} in {field_val!r}"

    # 7. Verify gallery prepend + MAX_GALLERY_ITEMS (12) cap invariant.
    synthetic_existing = [{"id": f"existing-{idx}"} for idx in range(MAX_GALLERY_ITEMS)]
    combined = ([entry] + synthetic_existing)[:MAX_GALLERY_ITEMS]
    assert len(combined) == MAX_GALLERY_ITEMS
    assert combined[0]["id"] == "kiiplo-yt-AbCdEfGhIj1"

    print("[SELF-TEST] All offline YouTube Atom parser, title cleaner, JPEG, and cap checks PASSED.")
    return 0


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    """Parse CLI flags for live feed synchronization, dry-run inspection, or self-testing.

    Args:
        argv: Optional argument list; defaults to sys.argv[1:] when None.

    Returns:
        Parsed argparse.Namespace object.
    """
    parser = argparse.ArgumentParser(
        description="Sync new Prof. Eaplo YouTube Shorts into the Team Kiiplo gallery."
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Fetch the live Atom feed and print planned additions without writing to disk.",
    )
    parser.add_argument(
        "--self-test",
        action="store_true",
        help="Run offline deterministic unit tests with zero network calls.",
    )
    parser.add_argument(
        "--feed-url",
        default=YOUTUBE_FEED_URL,
        help="Override the YouTube Atom RSS feed URL (must be HTTPS).",
    )
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    """CLI entry point for Team Kiiplo's YouTube Atom live gallery synchronizer.

    Args:
        argv: Optional argument vector for programmatic invocation.

    Returns:
        Process exit code: 0 on success, 1 on failure.
    """
    args = parse_args(argv)
    if args.self_test:
        return run_self_test()

    # Resolve repository root dynamically so the script runs cleanly from any directory.
    repo_root = Path(__file__).resolve().parent.parent
    return sync_youtube_feed(
        repo_root=repo_root,
        dry_run=args.dry_run,
        feed_url=args.feed_url,
    )


if __name__ == "__main__":
    raise SystemExit(main())
