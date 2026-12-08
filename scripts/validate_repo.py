#!/usr/bin/env python3
"""
PROGRAM / FILE: scripts/validate_repo.py
PROGRAMMER:     Magi 2 (antigravity, archbox) — Team Kiiplo Volunteer Services & HR Division
LAST MODIFIED:  2026-12-08
PURPOSE:        Deterministic repository verification gate for Team Kiiplo.
                Validates required file structure, site/favicon.svg integrity,
                catalog JSON schema and cross-references, gallery/site asset parity,
                strict TBD contact hygiene (zero hallucinated emails or phone numbers),
                Golden Rule compliance, and Rule 16 code documentation density
                (>= 25% comment/docstring ratio across scripts/*.py, site/styles.css,
                and src/*.ts or fallback site/app.js).

INVARIANTS:
  - Runs offline using Python standard library only (zero third-party dependencies).
  - Uses relative paths from the repository root so it works identically locally and in CI.
  - Exits 0 only when every single check passes; exits 1 with actionable diagnostics otherwise.
"""

from __future__ import annotations

import json
import re
import sys
import tokenize
from io import StringIO
from pathlib import Path


# Required baseline files that must exist for a complete, pristine repository.
REQUIRED_FILES = [
    "README.md",
    "LICENSE",
    ".gitignore",
    "docs/ARCHITECTURE_AND_PSEUDOCODE.md",
    "docs/GITHUB_PAGES_DEPLOYMENT.md",
    "docs/CONTACT_AND_SOCIAL_PATHWAY.md",
    "hr/README.md",
    "hr/VOLUNTEER_HANDBOOK.md",
    "hr/CODE_OF_CONDUCT.md",
    "hr/ONBOARDING_PACKET.md",
    "hr/ROLE_DESCRIPTIONS.md",
    "hr/POLICIES_AND_BENEFITS.md",
    "hr/FAQ.md",
    "hr/templates/VOLUNTEER_APPLICATION.md",
    "hr/templates/KIIPLO_DISCOVERY_REPORT.md",
    "hr/templates/HR_INCIDENT_AND_KUDOS_FORM.md",
    "gallery/README.md",
    "data/kiiplo_catalog.json",
    "site/index.html",
    "site/styles.css",
    "site/app.js",
    "site/data/kiiplo_catalog.json",
    ".github/workflows/deploy-pages.yml",
    ".github/workflows/validate.yml",
    ".github/ISSUE_TEMPLATE/kiiplo-discovery.yml",
    ".github/ISSUE_TEMPLATE/volunteer-onboarding.yml",
    ".github/ISSUE_TEMPLATE/hr-inquiry.yml",
    "scripts/sync_site_assets.py",
    "scripts/validate_repo.py",
]

# Regular expression to catch accidental real or hallucinated email addresses.
EMAIL_PATTERN = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")

# Regular expression to catch accidental US/UK phone numbers in contact fields.
PHONE_PATTERN = re.compile(r"(?<!\d)(?:\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]\d{3}[-.\s]\d{4}(?!\d)")


def check_required_files(repo_root: Path, errors: list[str]) -> None:
    """Verify that every mandatory repository file exists and is non-empty.

    Args:
        repo_root: Root path of the `team-kiiplo` repository.
        errors: Mutable list to append diagnostic failure messages into.
    """
    # Confirm every required baseline repository file is present and non-empty.
    for rel_path in REQUIRED_FILES:
        full_path = repo_root / rel_path
        if not full_path.is_file():
            errors.append(f"Missing required file: {rel_path}")
        elif full_path.stat().st_size == 0:
            errors.append(f"Required file is empty: {rel_path}")

    # Verify site/favicon.svg when present in site/ or referenced by site/index.html.
    favicon_path = repo_root / "site" / "favicon.svg"
    index_path = repo_root / "site" / "index.html"
    index_references_favicon = (
        index_path.is_file()
        and "favicon.svg" in index_path.read_text(encoding="utf-8", errors="replace")
    )
    if favicon_path.is_file():
        svg_text = favicon_path.read_text(encoding="utf-8", errors="replace").strip()
        if not svg_text:
            errors.append("site/favicon.svg exists but is empty")
        elif "<svg" not in svg_text.lower():
            errors.append("site/favicon.svg does not contain a valid <svg> root element")
        else:
            print("[SITE] Verified site/favicon.svg")
    elif index_references_favicon:
        errors.append("site/index.html references favicon.svg, but site/favicon.svg is missing")


def check_catalog_and_assets(repo_root: Path, errors: list[str]) -> None:
    """Validate `data/kiiplo_catalog.json` schema, asset paths, and HR doc references.

    Args:
        repo_root: Root path of the `team-kiiplo` repository.
        errors: Mutable list to append diagnostic failure messages into.
    """
    catalog_path = repo_root / "data" / "kiiplo_catalog.json"
    site_catalog_path = repo_root / "site" / "data" / "kiiplo_catalog.json"
    if not catalog_path.is_file():
        return

    # Parse canonical catalog JSON cleanly.
    try:
        catalog = json.loads(catalog_path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        errors.append(f"Invalid JSON in data/kiiplo_catalog.json: {exc}")
        return

    # Confirm top-level sections exist and are properly populated.
    for key in ("meta", "contacts", "socials", "gallery", "hr_documents"):
        if key not in catalog:
            errors.append(f"Catalog missing required top-level key: {key}")

    # Verify site/data/kiiplo_catalog.json matches canonical data/kiiplo_catalog.json.
    if site_catalog_path.is_file():
        if site_catalog_path.read_bytes() != catalog_path.read_bytes():
            errors.append("site/data/kiiplo_catalog.json is out of sync (run scripts/sync_site_assets.py)")

    # Verify every contact entry uses explicit TBD placeholders (no hallucinated contacts).
    contacts = catalog.get("contacts", {})
    for field_name, field_value in contacts.items():
        if not isinstance(field_value, str) or "TBD" not in field_value.upper():
            errors.append(f"Contact field '{field_name}' must contain TBD placeholder (got: {field_value!r})")

    # Verify every gallery item has a valid image in both gallery/assets/ and site/assets/.
    gallery = catalog.get("gallery", [])
    if len(gallery) < 4:
        errors.append(f"Expected at least 4 gallery entries, found {len(gallery)}")
    for item in gallery:
        img_rel = item.get("image_path", "")
        asset_name = Path(img_rel).name
        if not (repo_root / "gallery" / "assets" / asset_name).is_file():
            errors.append(f"Gallery asset missing in gallery/assets/: {asset_name}")
        if not (repo_root / "site" / "assets" / asset_name).is_file():
            errors.append(f"Gallery asset missing in site/assets/: {asset_name}")

    # Verify every HR document link points to a real file in the repository.
    for doc in catalog.get("hr_documents", []):
        doc_path = doc.get("path", "")
        if not (repo_root / doc_path).is_file():
            errors.append(f"HR document path does not exist: {doc_path}")

    # Verify required social platforms are represented in the social hub.
    social_platforms = {s.get("platform", "").lower() for s in catalog.get("socials", [])}
    for required_platform in ("instagram", "github", "linkedin", "discord", "reddit"):
        if required_platform not in social_platforms:
            errors.append(f"Social channels missing required platform: {required_platform}")


def check_contact_hygiene(repo_root: Path, errors: list[str]) -> None:
    """Ensure zero hallucinated emails or phone numbers exist in repository content.

    Args:
        repo_root: Root path of the `team-kiiplo` repository.
        errors: Mutable list to append diagnostic failure messages into.
    """
    # Scan human-facing text, markdown, JSON, HTML, JS, TS, and YAML files (skipping .git/node_modules).
    scan_suffixes = {".md", ".json", ".html", ".js", ".ts", ".yml", ".yaml"}
    for path in sorted(repo_root.rglob("*")):
        if ".git" in path.parts or "node_modules" in path.parts or not path.is_file():
            continue
        # Skip npm lockfile metadata which may contain third-party package registry URLs/fields.
        if path.name == "package-lock.json":
            continue
        if path.suffix.lower() not in scan_suffixes:
            continue

        rel = path.relative_to(repo_root)
        text = path.read_text(encoding="utf-8", errors="replace")

        # Flag any email-like token unless explicitly an allowlisted placeholder example.
        for match in EMAIL_PATTERN.finditer(text):
            found = match.group(0)
            errors.append(f"Unverified email found in {rel}: {found} (use TBD instead)")

        # Flag any phone-like pattern to prevent accidental personal or fake numbers.
        for match in PHONE_PATTERN.finditer(text):
            found = match.group(0)
            errors.append(f"Unverified phone number found in {rel}: {found} (use TBD instead)")


def compute_python_comment_ratio(source: str) -> float:
    """Compute the ratio of comment + docstring lines to non-blank lines in Python.

    Args:
        source: Full Python source code text.

    Returns:
        Float between 0.0 and 1.0 representing comment/docstring density.
    """
    lines = source.splitlines()
    non_blank = {idx for idx, line in enumerate(lines, start=1) if line.strip()}
    if not non_blank:
        return 1.0

    comment_lines: set[int] = set()
    # Use Python's official tokenizer so comments and docstrings are counted accurately.
    prev_type = tokenize.INDENT
    for tok in tokenize.generate_tokens(StringIO(source).readline):
        if tok.type == tokenize.COMMENT:
            comment_lines.add(tok.start[0])
        elif tok.type == tokenize.STRING and prev_type in (
            tokenize.INDENT,
            tokenize.NEWLINE,
            tokenize.NL,
            tokenize.ENCODING,
        ):
            for line_no in range(tok.start[0], tok.end[0] + 1):
                if line_no in non_blank:
                    comment_lines.add(line_no)
        if tok.type not in (tokenize.NL, tokenize.COMMENT):
            prev_type = tok.type

    return len(comment_lines) / len(non_blank)


def compute_c_style_comment_ratio(source: str) -> float:
    """Compute the ratio of comment lines to non-blank lines for CSS and JavaScript.

    Args:
        source: Full CSS or JS source text.

    Returns:
        Float between 0.0 and 1.0 representing comment density.
    """
    non_blank_count = 0
    comment_count = 0
    in_block_comment = False

    # Walk line-by-line tracking /* ... */ block comments and // line comments.
    for raw_line in source.splitlines():
        stripped = raw_line.strip()
        if not stripped:
            continue
        non_blank_count += 1

        if in_block_comment:
            comment_count += 1
            if "*/" in stripped:
                in_block_comment = False
            continue

        if stripped.startswith("//") or stripped.startswith("/*") or stripped.startswith("*"):
            comment_count += 1
            if "/*" in stripped and "*/" not in stripped:
                in_block_comment = True
            continue

        if "/*" in stripped and "*/" not in stripped:
            in_block_comment = True

    return (comment_count / non_blank_count) if non_blank_count else 1.0


def check_code_documentation_standard(repo_root: Path, errors: list[str]) -> None:
    """Verify Rule 16 mandatory file headers and >= 25% comment density on code files.

    Checks all `scripts/*.py` files, `site/styles.css`, and `src/*.ts` files whenever
    `src/` exists with TypeScript modules (falling back to `site/app.js` only when
    `src/` is absent, because `tsc` output may strip or normalize comments).

    Args:
        repo_root: Root path of the `team-kiiplo` repository.
        errors: Mutable list to append diagnostic failure messages into.
    """
    # Collect all Python automation scripts and the main stylesheet for Rule 16 checks.
    code_targets: list[Path] = sorted((repo_root / "scripts").glob("*.py"))
    code_targets.append(repo_root / "site" / "styles.css")

    # Prefer TypeScript source modules (src/*.ts) when present; fallback to site/app.js otherwise.
    src_dir = repo_root / "src"
    ts_targets = sorted(src_dir.rglob("*.ts")) if src_dir.is_dir() else []
    if ts_targets:
        code_targets.extend(ts_targets)
    else:
        code_targets.append(repo_root / "site" / "app.js")

    for path in code_targets:
        if not path.is_file():
            continue

        rel = path.relative_to(repo_root)
        content = path.read_text(encoding="utf-8")

        # Confirm standard Rule 16 header fields are present near the top of the file.
        head = content[:1000]
        for marker in ("PROGRAM", "PROGRAMMER", "LAST MODIFIED", "PURPOSE"):
            if marker not in head:
                errors.append(f"Rule 16 header field '{marker}' missing in {rel}")

        # Measure comment density and enforce >= 25% minimum threshold.
        if path.suffix == ".py":
            ratio = compute_python_comment_ratio(content)
        else:
            ratio = compute_c_style_comment_ratio(content)

        pct = ratio * 100.0
        print(f"[DOCS] {rel}: comment density = {pct:.1f}%")
        if ratio < 0.25:
            errors.append(f"Comment density below 25% in {rel}: {pct:.1f}%")


def check_zero_em_dashes(repo_root: Path, errors: list[str]) -> None:
    """Enforce zero em-dashes or en-dashes across public site, HR, and community copy.

    Args:
        repo_root: Root path of the `team-kiiplo` repository.
        errors: Mutable list to append diagnostic failure messages into.
    """
    # Check all public-facing site, TypeScript, catalog, HR, community, and README files.
    target_globs = [
        "README.md",
        "data/kiiplo_catalog.json",
        "docs/CONTACT_AND_SOCIAL_PATHWAY.md",
        "hr/**/*.md",
        "community/**/*.md",
        "site/index.html",
        "site/styles.css",
        "src/**/*.ts",
    ]
    forbidden_tokens = ("\u2014", "\u2013", "&mdash;", "&#8212;", "&ndash;", "&#8211;")
    checked_count = 0

    for pattern in target_globs:
        for path in sorted(repo_root.glob(pattern)):
            if not path.is_file():
                continue
            checked_count += 1
            rel = path.relative_to(repo_root)
            text = path.read_text(encoding="utf-8", errors="replace")
            for token in forbidden_tokens:
                if token in text:
                    errors.append(f"Disallowed em/en-dash ({token!r}) found in {rel}")
                    break

    print(f"[TONE] Verified zero em/en-dashes across {checked_count} public file(s)")


def main() -> int:
    """Run all Team Kiiplo repository verification gates.

    Returns:
        Process exit code: 0 if all checks pass, 1 if any check fails.
    """
    repo_root = Path(__file__).resolve().parent.parent
    errors: list[str] = []

    check_required_files(repo_root, errors)
    check_catalog_and_assets(repo_root, errors)
    check_contact_hygiene(repo_root, errors)
    check_code_documentation_standard(repo_root, errors)
    check_zero_em_dashes(repo_root, errors)

    if errors:
        print(f"\n[FAIL] Validation failed with {len(errors)} issue(s):", file=sys.stderr)
        for item in errors:
            print(f"  - {item}", file=sys.stderr)
        return 1

    print("\n[PASS] All Team Kiiplo repository checks passed cleanly!")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
