#!/usr/bin/env python3
"""
PROGRAM / FILE: scripts/generate_integrity_manifest.py
PROGRAMMER:     Adversarial Security & Anti-Spam Engineer — Team Kiiplo Volunteer Services & HR Division
LAST MODIFIED:  2026-12-08
PURPOSE:        Deterministic Subresource Integrity (SRI) generator and tamper-detection
                verifier for the Team Kiiplo static GitHub Pages website. Computes
                SHA-384 base64 digests for site/styles.css, site/app.js,
                site/data/kiiplo_catalog.json, and all files under site/assets/, writes
                site/integrity-manifest.json, and injects verified integrity="sha384-..."
                attributes into site/index.html. Supports --check mode for CI and local
                security audits to fail closed on any asset drift or tampering.

INVARIANTS:
  - Uses Python 3 standard library only (zero third-party dependencies).
  - Produces deterministic, sorted JSON with no volatile timestamps so --check is
    byte-for-byte reproducible across runs and platforms.
  - Preserves strict CSP and clean HTML formatting when updating site/index.html.
"""

from __future__ import annotations

import argparse
import base64
import hashlib
import json
from pathlib import Path
import re
import sys


# Core static files always included in the SHA-384 integrity manifest (relative to site/).
CORE_SITE_FILES: tuple[str, ...] = (
    "styles.css",
    "app.js",
    "data/kiiplo_catalog.json",
)

# Regex matching the local stylesheet <link> tag for ./styles.css in site/index.html.
STYLESHEET_TAG_RE = re.compile(
    r"""(<link\b[^>]*\bhref\s*=\s*["']\./styles\.css["'][^>]*)(>)""",
    re.IGNORECASE,
)

# Regex matching the local runtime <script> tag for ./app.js in site/index.html.
SCRIPT_TAG_RE = re.compile(
    r"""(<script\b[^>]*\bsrc\s*=\s*["']\./app\.js["'][^>]*)(>)""",
    re.IGNORECASE,
)

# Regex matching an existing integrity="..." attribute inside an HTML opening tag.
INTEGRITY_ATTR_RE = re.compile(
    r"""\s+\bintegrity\s*=\s*["']([^"']*)["']""",
    re.IGNORECASE,
)


def compute_sha384_sri(file_path: Path) -> str:
    """Compute the W3C Subresource Integrity sha384-<base64> digest for a file.

    Args:
        file_path: Absolute path to the file on disk.

    Returns:
        Formatted SRI string prefixed with `sha384-`.
    """
    # Stream file bytes in fixed chunks to handle arbitrary asset sizes cleanly.
    digest = hashlib.sha384()
    with file_path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(65536), b""):
            digest.update(chunk)
    encoded = base64.b64encode(digest.digest()).decode("ascii")
    return f"sha384-{encoded}"


def collect_target_files(site_dir: Path) -> list[Path]:
    """Collect all static assets covered by the integrity manifest in sorted order.

    Args:
        site_dir: Path to the `site/` directory.

    Returns:
        Deterministically ordered list of absolute file paths.
    """
    targets: list[Path] = []

    # Include mandatory core assets (styles.css, app.js, data/kiiplo_catalog.json).
    for rel_str in CORE_SITE_FILES:
        candidate = site_dir / rel_str
        if not candidate.is_file():
            raise FileNotFoundError(f"Required site asset missing: site/{rel_str}")
        targets.append(candidate)

    # Include every regular file inside site/assets/ in lexicographical order.
    assets_dir = site_dir / "assets"
    if not assets_dir.is_dir():
        raise FileNotFoundError("Required directory missing: site/assets/")
    for asset_path in sorted(assets_dir.rglob("*")):
        if asset_path.is_file():
            targets.append(asset_path)

    return targets


def build_manifest(site_dir: Path) -> dict[str, object]:
    """Build the complete SHA-384 integrity manifest dictionary for site/.

    Args:
        site_dir: Path to the `site/` directory.

    Returns:
        Deterministic dictionary ready for JSON serialization.
    """
    entries: dict[str, dict[str, object]] = {}

    # Compute SHA-384 SRI hash and exact byte length for every tracked file.
    for file_path in collect_target_files(site_dir):
        rel_posix = file_path.relative_to(site_dir).as_posix()
        entries[rel_posix] = {
            "bytes": file_path.stat().st_size,
            "integrity": compute_sha384_sri(file_path),
        }

    return {
        "algorithm": "sha384",
        "files": entries,
        "schema": "team-kiiplo-sri-manifest/v1",
    }


def serialize_manifest(manifest: dict[str, object]) -> str:
    """Serialize the manifest dictionary to canonical formatted JSON.

    Args:
        manifest: Manifest dictionary produced by `build_manifest`.

    Returns:
        UTF-8 JSON text with sorted keys, 2-space indentation, and trailing newline.
    """
    return json.dumps(manifest, indent=2, sort_keys=True) + "\n"


def update_tag_integrity(
    html_text: str,
    tag_pattern: re.Pattern[str],
    expected_sri: str,
    label: str,
) -> tuple[str, str | None]:
    """Insert or update the integrity attribute on a specific HTML tag.

    Args:
        html_text: Full contents of `site/index.html`.
        tag_pattern: Compiled regex locating the target opening tag.
        expected_sri: Computed `sha384-...` digest to inject.
        label: Human-readable asset label for error diagnostics.

    Returns:
        Tuple of (updated_html, previous_integrity_or_none).
    """
    match = tag_pattern.search(html_text)
    if not match:
        raise ValueError(f"Could not locate HTML tag for {label} in site/index.html")

    opening_prefix = match.group(1)
    closing_bracket = match.group(2)

    # Extract any existing integrity attribute before replacing it cleanly.
    existing_match = INTEGRITY_ATTR_RE.search(opening_prefix)
    previous_sri = existing_match.group(1) if existing_match else None
    cleaned_prefix = INTEGRITY_ATTR_RE.sub("", opening_prefix)

    # Place integrity right after href/src (before trailing attributes like defer).
    if " defer" in cleaned_prefix:
        updated_prefix = cleaned_prefix.replace(
            " defer", f' integrity="{expected_sri}" defer', 1
        )
    else:
        updated_prefix = f'{cleaned_prefix} integrity="{expected_sri}"'

    updated_tag = f"{updated_prefix}{closing_bracket}"
    updated_html = (
        html_text[: match.start()] + updated_tag + html_text[match.end() :]
    )
    return updated_html, previous_sri


def extract_tag_integrity(
    html_text: str,
    tag_pattern: re.Pattern[str],
    label: str,
) -> str | None:
    """Read the current integrity attribute value from a specific tag in site/index.html.

    Args:
        html_text: Full contents of `site/index.html`.
        tag_pattern: Compiled regex locating the target opening tag.
        label: Human-readable asset label for error diagnostics.

    Returns:
        The existing integrity string if present, or None if missing.
    """
    match = tag_pattern.search(html_text)
    if not match:
        raise ValueError(f"Could not locate HTML tag for {label} in site/index.html")

    existing_match = INTEGRITY_ATTR_RE.search(match.group(1))
    return existing_match.group(1) if existing_match else None


def verify_integrity(repo_root: Path) -> list[str]:
    """Verify manifest and site/index.html SRI attributes match disk byte-for-byte.

    Args:
        repo_root: Root directory of the `team-kiiplo` repository.

    Returns:
        List of diagnostic error strings (empty list means full PASS).
    """
    errors: list[str] = []
    site_dir = repo_root / "site"
    manifest_path = site_dir / "integrity-manifest.json"
    index_path = site_dir / "index.html"

    # 1. Recompute live SHA-384 manifest from current files on disk.
    try:
        expected_manifest = build_manifest(site_dir)
    except FileNotFoundError as exc:
        errors.append(str(exc))
        return errors

    expected_json = serialize_manifest(expected_manifest)

    # 2. Verify site/integrity-manifest.json exists and matches live hashes byte-for-byte.
    if not manifest_path.is_file():
        errors.append(
            "Missing site/integrity-manifest.json "
            "(run scripts/generate_integrity_manifest.py)"
        )
    else:
        actual_json = manifest_path.read_text(encoding="utf-8")
        if actual_json != expected_json:
            errors.append(
                "site/integrity-manifest.json does not match live disk SHA-384 digests "
                "(possible asset drift or tampering; re-run scripts/generate_integrity_manifest.py)"
            )

    # 3. Verify site/index.html carries exact matching SRI hashes for styles.css and app.js.
    if not index_path.is_file():
        errors.append("Missing static entry point: site/index.html")
        return errors

    html_text = index_path.read_text(encoding="utf-8")
    files_map = expected_manifest["files"]
    assert isinstance(files_map, dict)

    checks = (
        ("styles.css", STYLESHEET_TAG_RE, files_map["styles.css"]["integrity"]),
        ("app.js", SCRIPT_TAG_RE, files_map["app.js"]["integrity"]),
    )
    for label, pattern, expected_sri in checks:
        try:
            actual_sri = extract_tag_integrity(html_text, pattern, label)
        except ValueError as exc:
            errors.append(str(exc))
            continue

        if actual_sri is None:
            errors.append(
                f"site/index.html tag for ./{label} is missing integrity=\"sha384-...\" attribute"
            )
        elif actual_sri != expected_sri:
            errors.append(
                f"SRI mismatch in site/index.html for ./{label}: "
                f"expected {expected_sri}, found {actual_sri}"
            )

    return errors


def write_integrity(repo_root: Path) -> int:
    """Generate site/integrity-manifest.json and update SRI hashes in site/index.html.

    Args:
        repo_root: Root directory of the `team-kiiplo` repository.

    Returns:
        Process exit code (0 on success, 1 on error).
    """
    site_dir = repo_root / "site"
    manifest_path = site_dir / "integrity-manifest.json"
    index_path = site_dir / "index.html"

    # Compute fresh SHA-384 digests for all tracked static assets.
    manifest = build_manifest(site_dir)
    manifest_json = serialize_manifest(manifest)
    manifest_path.write_text(manifest_json, encoding="utf-8")

    # Inject verified SHA-384 SRI digests into site/index.html stylesheet and script tags.
    html_text = index_path.read_text(encoding="utf-8")
    files_map = manifest["files"]
    assert isinstance(files_map, dict)

    css_sri = str(files_map["styles.css"]["integrity"])
    js_sri = str(files_map["app.js"]["integrity"])

    html_text, _ = update_tag_integrity(html_text, STYLESHEET_TAG_RE, css_sri, "styles.css")
    html_text, _ = update_tag_integrity(html_text, SCRIPT_TAG_RE, js_sri, "app.js")
    index_path.write_text(html_text, encoding="utf-8")

    print(f"[SRI] Wrote {manifest_path.relative_to(repo_root)} ({len(files_map)} assets hashed)")
    print(f"[SRI] styles.css -> {css_sri}")
    print(f"[SRI] app.js     -> {js_sri}")
    print("[SRI] Updated integrity attributes in site/index.html cleanly.")
    return 0


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    """Parse CLI arguments for generate vs. --check verification mode.

    Args:
        argv: Optional argument vector (defaults to sys.argv[1:]).

    Returns:
        Parsed argparse Namespace.
    """
    parser = argparse.ArgumentParser(
        description="Generate or verify SHA-384 Subresource Integrity hashes for Team Kiiplo site/."
    )
    parser.add_argument(
        "--check",
        action="store_true",
        help="Verify site/integrity-manifest.json and site/index.html SRI hashes match disk without modifying files.",
    )
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    """Entry point for generating or verifying Team Kiiplo SRI manifests.

    Args:
        argv: Optional CLI argument list.

    Returns:
        0 on success / full verification pass, 1 on any tamper or mismatch.
    """
    args = parse_args(argv)
    repo_root = Path(__file__).resolve().parent.parent

    if args.check:
        errors = verify_integrity(repo_root)
        if errors:
            print(
                f"[FAIL] SRI integrity check failed with {len(errors)} finding(s):",
                file=sys.stderr,
            )
            for finding in errors:
                print(f"  - {finding}", file=sys.stderr)
            return 1
        print("[SRI] PASS: site/integrity-manifest.json and site/index.html SRI hashes match disk byte-for-byte.")
        return 0

    return write_integrity(repo_root)


if __name__ == "__main__":
    raise SystemExit(main())
