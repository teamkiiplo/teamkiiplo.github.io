#!/usr/bin/env python3
"""
PROGRAM / FILE: scripts/sync_site_assets.py
PROGRAMMER:     Magi 2 (antigravity, archbox) — Team Kiiplo Volunteer Services & HR Division
LAST MODIFIED:  2026-12-07
PURPOSE:        Deterministically synchronize canonical data and gallery visual assets
                from `data/kiiplo_catalog.json` and `gallery/assets/` into the static
                GitHub Pages publishing directory (`site/data/` and `site/assets/`),
                verifying SHA-256 parity after every copy.

INVARIANTS:
  - Uses strictly relative paths derived from this script's repository root (no hardcoded
    home directories, portable across Linux, macOS, and Windows).
  - Fails closed (non-zero exit code) if canonical source files are missing or if any
    SHA-256 parity check fails after synchronization.
"""

from __future__ import annotations

import hashlib
import shutil
import sys
from pathlib import Path


def compute_sha256(file_path: Path) -> str:
    """Compute the hexadecimal SHA-256 digest for a file on disk.

    Args:
        file_path: Path to an existing readable file.

    Returns:
        Lowercase 64-character hexadecimal SHA-256 digest string.

    Raises:
        OSError: If the file cannot be opened or read.
    """
    # Stream in 64 KiB chunks so even large future photo uploads never spike memory.
    hasher = hashlib.sha256()
    with file_path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(65536), b""):
            hasher.update(chunk)
    return hasher.hexdigest()


def copy_with_parity_check(source: Path, destination: Path) -> str:
    """Copy a single file and verify byte-for-byte SHA-256 parity.

    Args:
        source: Canonical source file path.
        destination: Target file path inside `site/`.

    Returns:
        The verified SHA-256 digest shared by source and destination.

    Raises:
        FileNotFoundError: If `source` does not exist.
        RuntimeError: If source and destination digests diverge after copy.
    """
    # Fail closed immediately if the canonical source asset is missing.
    if not source.is_file():
        raise FileNotFoundError(f"Canonical source file not found: {source}")

    # Ensure the parent directory exists before copying the artifact.
    destination.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(source, destination)

    # Re-hash both sides independently to guarantee deterministic parity.
    src_hash = compute_sha256(source)
    dst_hash = compute_sha256(destination)
    if src_hash != dst_hash:
        raise RuntimeError(
            f"SHA-256 mismatch after copying {source.name}: {src_hash} != {dst_hash}"
        )
    return dst_hash


def sync_all(repo_root: Path) -> int:
    """Synchronize the catalog JSON and all gallery media assets into `site/`.

    Args:
        repo_root: Root directory of the `team-kiiplo` repository.

    Returns:
        Count of successfully synchronized and verified files.

    Raises:
        FileNotFoundError: If required source directories or files are missing.
        RuntimeError: If any asset fails parity verification.
    """
    # Step 1: Synchronize the canonical Kiiplo catalog JSON into site/data/.
    catalog_src = repo_root / "data" / "kiiplo_catalog.json"
    catalog_dst = repo_root / "site" / "data" / "kiiplo_catalog.json"
    synced_count = 0

    catalog_digest = copy_with_parity_check(catalog_src, catalog_dst)
    print(f"[SYNC] data/kiiplo_catalog.json -> site/data/kiiplo_catalog.json ({catalog_digest[:12]})")
    synced_count += 1

    # Step 2: Synchronize all supported static visual assets from gallery/assets/.
    gallery_dir = repo_root / "gallery" / "assets"
    site_assets_dir = repo_root / "site" / "assets"
    if not gallery_dir.is_dir():
        raise FileNotFoundError(f"Gallery assets directory not found: {gallery_dir}")

    # Allow standard web image formats so real photos work seamlessly alongside SVGs.
    allowed_suffixes = {".svg", ".png", ".jpg", ".jpeg", ".webp", ".avif"}
    asset_files = sorted(
        path for path in gallery_dir.iterdir()
        if path.is_file() and path.suffix.lower() in allowed_suffixes
    )
    if not asset_files:
        raise RuntimeError(f"No visual assets found in {gallery_dir}")

    # Copy each asset and verify SHA-256 parity.
    for asset_path in asset_files:
        target_path = site_assets_dir / asset_path.name
        digest = copy_with_parity_check(asset_path, target_path)
        print(f"[SYNC] gallery/assets/{asset_path.name} -> site/assets/{asset_path.name} ({digest[:12]})")
        synced_count += 1

    return synced_count


def main() -> int:
    """CLI entry point for synchronizing Team Kiiplo static website assets.

    Returns:
        Process exit code: 0 on full parity success, 1 on any error.
    """
    # Resolve repository root dynamically relative to this script's location.
    repo_root = Path(__file__).resolve().parent.parent
    try:
        total = sync_all(repo_root)
    except Exception as exc:
        # Print a clear diagnostic message and fail closed with exit code 1.
        print(f"[ERROR] Asset synchronization failed: {exc}", file=sys.stderr)
        return 1

    print(f"[OK] Synchronized and SHA-256 verified {total} file(s) for GitHub Pages.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
