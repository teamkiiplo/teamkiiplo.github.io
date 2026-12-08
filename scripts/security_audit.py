#!/usr/bin/env python3
"""
PROGRAM / FILE: scripts/security_audit.py
PROGRAMMER:     Principal Security & DNS Architect — Team Kiiplo Volunteer Services & HR Division
LAST MODIFIED:  2026-12-08
PURPOSE:        Deterministic open-source security verification gate for Team Kiiplo.
                Verifies required security policy/playbook/YARA artifacts, audits
                site/index.html for strict CSP and referrer meta tags (plus zero inline
                scripts, zero inline on*= handlers, and zero external script/stylesheet
                loads), audits site/app.js and src/*.ts for zero dangerous DOM/JS XSS
                sinks, TypeScript compiler safety bypasses (@ts-ignore/@ts-nocheck),
                and accidental localStorage PII writes, scans the repository for
                accidental secrets or private keys, verifies SHA-384 SRI parity, and
                executes native YARA scanning across site/ and src/ (with an automatic
                Python stdlib fallback mirror of all 8 rules).

INVARIANTS:
  - Uses Python 3 standard library only (zero third-party package dependencies).
  - Auto-invokes the native `yara` binary if available on PATH; otherwise runs a
    deterministic Python regex mirror of `security/kiiplo_security.yar`.
  - Exits 0 on full PASS and 1 with actionable diagnostics on any FAIL.
"""

from __future__ import annotations

from html.parser import HTMLParser
from pathlib import Path
import re
import shutil
import subprocess
import sys


# Required security governance, hardening playbook, intake relay, and YARA ruleset files.
REQUIRED_SECURITY_FILES = (
    "SECURITY.md",
    "docs/SECURITY_AND_DNS_HARDENING.md",
    "security/kiiplo_security.yar",
    "security/cloudflare-worker-intake-relay.js",
)

# Required static site security disclosure and crawler hygiene files.
REQUIRED_SITE_HYGIENE_FILES = (
    "site/.well-known/security.txt",
    "site/robots.txt",
)

# Contact-hygiene regexes used to verify zero unverified emails/phones in security relays.
CONTACT_EMAIL_PATTERN = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")
CONTACT_PHONE_PATTERN = re.compile(
    r"(?<!\d)(?:\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]\d{3}[-.\s]\d{4}(?!\d)"
)

# Secret/credential regexes used across the repository.
# Patterns use bounded character classes so this audit script never self-matches.
SECRET_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    # GitHub classic personal access, OAuth, user-to-server, server-to-server, and refresh tokens.
    ("GitHub Classic PAT", re.compile(r"\bgh[pousr]_[A-Za-z0-9]{36}\b")),
    # GitHub fine-grained personal access tokens.
    ("GitHub Fine-Grained PAT", re.compile(r"\bgithub_pat_[A-Za-z0-9_]{22,82}\b")),
    # Amazon Web Services IAM access key identifiers.
    ("AWS Access Key ID", re.compile(r"\bAKIA[0-9A-Z]{16}\b")),
    # PEM-encoded private key headers (RSA, EC, DSA, OpenSSH, or generic PKCS#8).
    (
        "PEM Private Key Header",
        re.compile(r"-----BEGIN (?:RSA |EC |DSA |OPENSSH )?PRIVATE KEY-----"),
    ),
)

# Dangerous JavaScript/TypeScript execution and DOM XSS sink patterns audited in site/app.js and src/*.ts.
# All dynamic DOM rendering must use document.createElement() and textContent instead.
DANGEROUS_JS_SINKS: tuple[tuple[str, re.Pattern[str]], ...] = (
    # Direct HTML string injection sinks.
    ("innerHTML", re.compile(r"\binnerHTML\b")),
    ("outerHTML", re.compile(r"\bouterHTML\b")),
    ("dangerouslySetInnerHTML", re.compile(r"\bdangerouslySetInnerHTML\b")),
    # Legacy document stream injection sink.
    ("document.write", re.compile(r"\bdocument\.write(?:ln)?\b")),
    # Dynamic code evaluation sinks that violate strict CSP.
    ("eval(", re.compile(r"\beval\s*\(")),
    ("new Function(", re.compile(r"\bnew\s+Function\s*\(")),
)

# TypeScript compiler safety bypass directives audited on raw src/*.ts text (including comments).
TS_BYPASS_DIRECTIVES: tuple[tuple[str, re.Pattern[str]], ...] = (
    # Silences single-line TypeScript type checks without fixing the underlying unsafe cast.
    ("@ts-ignore", re.compile(r"@ts-ignore\b", re.IGNORECASE)),
    # Disables TypeScript type checking across an entire source file.
    ("@ts-nocheck", re.compile(r"@ts-nocheck\b", re.IGNORECASE)),
)

# Client-side PII storage patterns audited in src/*.ts to prevent accidental PII persistence.
LOCAL_STORAGE_PII_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    # Accidental PII write into browser localStorage.
    (
        "localStorage PII write",
        re.compile(
            r"\blocalStorage\.setItem\s*\([^;\n]{0,160}(?:email|phone|contact|ssn|address)",
            re.IGNORECASE,
        ),
    ),
    # Accidental PII write into browser sessionStorage.
    (
        "sessionStorage PII write",
        re.compile(
            r"\bsessionStorage\.setItem\s*\([^;\n]{0,160}(?:email|phone|contact|ssn|address)",
            re.IGNORECASE,
        ),
    ),
    # Accidental PII write into document.cookie.
    (
        "document.cookie PII write",
        re.compile(
            r"\bdocument\.cookie\s*=[^;\n]{0,160}(?:email|phone|contact|ssn|address)",
            re.IGNORECASE,
        ),
    ),
)

# Python fallback mirror of security/kiiplo_security.yar when native `yara` is absent.
# Keeps CI and minimal developer environments deterministic without external binaries.
YARA_FALLBACK_RULES: tuple[tuple[str, tuple[re.Pattern[str], ...]], ...] = (
    # Rule 1 mirror: accidental credentials and private keys.
    (
        "Kiiplo_Accidental_Secret_Or_Token",
        tuple(pattern for _, pattern in SECRET_PATTERNS),
    ),
    # Rule 2 mirror: dangerous JS/DOM execution sinks.
    (
        "Kiiplo_Dangerous_JS_Sink_Or_Obfuscation",
        (
            re.compile(r"\beval\s*\("),
            re.compile(r"\bnew\s+Function\s*\("),
            re.compile(r"\bdocument\.write(?:ln)?\s*\("),
            re.compile(r"\.innerHTML\b"),
            re.compile(r"\.outerHTML\b"),
            re.compile(r"\.insertAdjacentHTML\s*\("),
        ),
    ),
    # Rule 3 mirror: unauthorized external http/https script tags.
    (
        "Kiiplo_External_Script_Injection",
        (
            re.compile(
                r"<script\b[^>]{0,256}\bsrc\s*=\s*[\"']https?://",
                re.IGNORECASE,
            ),
        ),
    ),
    # Rule 4 mirror: browser cryptominer and webshell signatures.
    (
        "Kiiplo_Cryptominer_Or_WebShell_Indicators",
        (
            re.compile(
                r"(?:coinhive|cryptonight|stratum\+tcp://|webminerpool|"
                r"c99shell|r57shell|passthru\(|shell_exec\()",
                re.IGNORECASE,
            ),
        ),
    ),
    # Rule 5 mirror: unauthorized external form action or hardcoded http(s) fetch exfiltration.
    (
        "Kiiplo_Form_Action_Exfiltration",
        (
            re.compile(
                r"<form\b[^>]{0,256}\baction\s*=\s*[\"']https?://",
                re.IGNORECASE,
            ),
            re.compile(
                r"\bfetch\s*\(\s*[\"']https?://",
                re.IGNORECASE,
            ),
        ),
    ),
    # Rule 6 mirror: accidental client-side PII persistence in storage or cookies.
    (
        "Kiiplo_LocalStorage_PII_Persistence",
        (
            re.compile(
                r"\b(?:localStorage|sessionStorage)\.setItem\s*\([^;\n]{0,160}"
                r"(?:email|phone|contact|ssn|address)",
                re.IGNORECASE,
            ),
            re.compile(
                r"\bdocument\.cookie\s*=[^;\n]{0,160}"
                r"(?:email|phone|contact|ssn|address)",
                re.IGNORECASE,
            ),
        ),
    ),
    # Rule 7 mirror: unauthorized iframe, object, or embed injection in static site assets.
    (
        "Kiiplo_Clickjacking_Or_Embedded_Object",
        (
            re.compile(r"(?:^|[^A-Za-z0-9_])<(?:iframe|object|embed)[\s>]", re.IGNORECASE),
        ),
    ),
    # Rule 8 mirror: TypeScript compiler safety bypasses or dangerouslySetInnerHTML sinks.
    (
        "Kiiplo_TypeScript_Unsafe_Cast_Or_Bypass",
        (
            re.compile(r"@ts-ignore\b", re.IGNORECASE),
            re.compile(r"@ts-nocheck\b", re.IGNORECASE),
            re.compile(r"\bdangerouslySetInnerHTML\b"),
        ),
    ),
)

# File extensions skipped during text-based secret scanning (binary assets).
BINARY_EXTENSIONS = frozenset(
    {".png", ".jpg", ".jpeg", ".gif", ".webp", ".ico", ".woff", ".woff2", ".pdf"}
)


class SiteHTMLSecurityParser(HTMLParser):
    """Streaming HTML parser that collects security-relevant tags and attributes.

    Tracks meta headers (CSP and referrer), script tags (inline vs. external),
    external stylesheet links, and inline DOM event handler attributes (`on*=`).
    """

    def __init__(self) -> None:
        """Initialize parser state for a single HTML document audit."""
        super().__init__(convert_charrefs=True)
        # Collected <meta http-equiv="Content-Security-Policy"> content values.
        self.csp_values: list[str] = []
        # Collected <meta name="referrer"> content values.
        self.referrer_values: list[str] = []
        # Line numbers of any forbidden inline <script> blocks.
        self.inline_scripts: list[int] = []
        # Line numbers and URLs of external http(s) <script> tags.
        self.external_scripts: list[tuple[int, str]] = []
        # Line numbers and URLs of external http(s) <link rel="stylesheet"> tags.
        self.external_stylesheets: list[tuple[int, str]] = []
        # Tuples of (line_no, tag_name, attr_name) for forbidden inline on*= handlers.
        self.inline_event_handlers: list[tuple[int, str, str]] = []
        # Internal tracking state for the currently open <script> element.
        self._in_script = False
        self._script_has_src = False
        self._script_start_line = 0
        self._script_buffer: list[str] = []

    def handle_starttag(
        self, tag: str, attrs: list[tuple[str, str | None]]
    ) -> None:
        """Inspect each opening HTML element for CSP, scripts, links, and on*= handlers.

        Args:
            tag: Lowercased HTML tag name.
            attrs: List of (attribute_name, attribute_value) tuples on the element.
        """
        tag_lower = tag.lower()
        line_no = self.getpos()[0]
        attr_map = {k.lower(): (v or "") for k, v in attrs}

        # Flag any inline JavaScript event handler attribute (e.g., onclick=, onload=).
        for attr_name in attr_map:
            if attr_name.startswith("on") and len(attr_name) > 2:
                self.inline_event_handlers.append((line_no, tag_lower, attr_name))

        # Capture Content-Security-Policy and referrer <meta> directives.
        if tag_lower == "meta":
            http_equiv = attr_map.get("http-equiv", "").strip().lower()
            meta_name = attr_map.get("name", "").strip().lower()
            content = attr_map.get("content", "").strip()
            if http_equiv == "content-security-policy" and content:
                self.csp_values.append(content)
            if meta_name == "referrer" and content:
                self.referrer_values.append(content)

        # Audit <script> tags for external http(s) loads or inline code blocks.
        elif tag_lower == "script":
            src = attr_map.get("src", "").strip()
            self._in_script = True
            self._script_has_src = bool(src)
            self._script_start_line = line_no
            self._script_buffer = []
            if src.lower().startswith(("http://", "https://", "//")):
                self.external_scripts.append((line_no, src))

        # Audit <link rel="stylesheet"> tags for external http(s) stylesheet loads.
        elif tag_lower == "link":
            rel_tokens = attr_map.get("rel", "").lower().split()
            href = attr_map.get("href", "").strip()
            if "stylesheet" in rel_tokens and href.lower().startswith(
                ("http://", "https://", "//")
            ):
                self.external_stylesheets.append((line_no, href))

    def handle_data(self, data: str) -> None:
        """Accumulate text inside <script> elements to detect inline JavaScript.

        Args:
            data: Raw character data between HTML tags.
        """
        if self._in_script:
            self._script_buffer.append(data)

    def handle_endtag(self, tag: str) -> None:
        """Finalize <script> inspection and flag any inline script block.

        Args:
            tag: Lowercased closing HTML tag name.
        """
        if tag.lower() == "script" and self._in_script:
            body_text = "".join(self._script_buffer).strip()
            if (not self._script_has_src) or body_text:
                self.inline_scripts.append(self._script_start_line)
            self._in_script = False
            self._script_has_src = False
            self._script_buffer = []


def strip_js_comments(source: str) -> str:
    """Remove single-line and block comments from JavaScript source code.

    Preserves string literals so URLs or documentation comments do not cause
    false positives when scanning executable code for dangerous DOM sinks.

    Args:
        source: Raw JavaScript source text.

    Returns:
        JavaScript source with comments replaced by whitespace.
    """
    token_pattern = re.compile(
        r'"(?:\\.|[^"\\])*"|'
        r"'(?:\\.|[^'\\])*'|"
        r"`(?:\\.|[^`\\])*`|"
        r"//[^\n]*|"
        r"/\*[\s\S]*?\*/"
    )

    def _replace(match: re.Match[str]) -> str:
        token = match.group(0)
        if token.startswith("//") or token.startswith("/*"):
            return " "
        return token

    return token_pattern.sub(_replace, source)


def check_required_security_files(repo_root: Path, errors: list[str]) -> None:
    """Verify mandatory security policy, playbook, intake relay, and YARA files exist.

    Args:
        repo_root: Root directory of the `team-kiiplo` repository.
        errors: Mutable list receiving any failure diagnostics.
    """
    # Verify every mandatory security governance, relay, and YARA file exists and is non-empty.
    for rel_path in REQUIRED_SECURITY_FILES:
        target = repo_root / rel_path
        if not target.is_file():
            errors.append(f"Missing required security file: {rel_path}")
        elif target.stat().st_size == 0:
            errors.append(f"Required security file is empty: {rel_path}")
        else:
            print(f"[SEC] Verified required artifact: {rel_path}")


def check_site_hygiene_and_relay(repo_root: Path, errors: list[str]) -> None:
    """Verify security.txt, robots.txt, and Cloudflare Worker relay contact/secret hygiene.

    Args:
        repo_root: Root directory of the `team-kiiplo` repository.
        errors: Mutable list receiving any failure diagnostics.
    """
    # 1. Confirm RFC 9116 security.txt and robots.txt are present and non-empty.
    for rel_path in REQUIRED_SITE_HYGIENE_FILES:
        target = repo_root / rel_path
        if not target.is_file():
            errors.append(f"Missing required site security/crawler file: {rel_path}")
        elif target.stat().st_size == 0:
            errors.append(f"Required site security/crawler file is empty: {rel_path}")
        else:
            print(f"[SEC] Verified site hygiene artifact: {rel_path}")

    # 2. Audit Cloudflare Worker intake relay for zero secrets, emails, or phone numbers.
    relay_path = repo_root / "security" / "cloudflare-worker-intake-relay.js"
    if not relay_path.is_file():
        return

    # Scan the Cloudflare Worker relay for accidental hardcoded tokens, emails, or phones.
    relay_text = relay_path.read_text(encoding="utf-8", errors="replace")
    for secret_label, pattern in SECRET_PATTERNS:
        if pattern.search(relay_text):
            errors.append(
                f"Potential secret ({secret_label}) found in security/cloudflare-worker-intake-relay.js"
            )
    # Enforce zero-email hygiene so destination addresses stay exclusively in Cloudflare Secrets.
    for match in CONTACT_EMAIL_PATTERN.finditer(relay_text):
        errors.append(
            f"Unverified email found in security/cloudflare-worker-intake-relay.js: {match.group(0)}"
        )
    # Enforce zero-phone hygiene across code and comments in the Worker relay.
    for match in CONTACT_PHONE_PATTERN.finditer(relay_text):
        errors.append(
            f"Unverified phone found in security/cloudflare-worker-intake-relay.js: {match.group(0)}"
        )
    print("[SEC] Audited security/cloudflare-worker-intake-relay.js (secret & contact hygiene)")


def check_sri_integrity(repo_root: Path, errors: list[str]) -> None:
    """Run scripts/generate_integrity_manifest.py --check to verify SHA-384 SRI parity.

    Args:
        repo_root: Root directory of the `team-kiiplo` repository.
        errors: Mutable list receiving any SRI drift or tampering diagnostics.
    """
    sri_script = repo_root / "scripts" / "generate_integrity_manifest.py"
    if not sri_script.is_file():
        errors.append("Missing SRI verification script: scripts/generate_integrity_manifest.py")
        return

    # Invoke the standalone SRI verifier in read-only --check mode.
    proc = subprocess.run(
        [sys.executable, str(sri_script), "--check"],
        capture_output=True,
        text=True,
        check=False,
    )
    # Fail closed if the SRI verifier detects any hash drift, missing attribute, or tampering.
    if proc.returncode != 0:
        detail = proc.stderr.strip() or proc.stdout.strip() or f"exit code {proc.returncode}"
        errors.append(f"SHA-384 SRI verification failed: {detail}")
    else:
        print("[SRI] Verified SHA-384 SRI parity in site/integrity-manifest.json and site/index.html")


def check_index_html_security(repo_root: Path, errors: list[str]) -> None:
    """Audit site/index.html for strict CSP, referrer policy, and zero inline/external scripts.

    Args:
        repo_root: Root directory of the `team-kiiplo` repository.
        errors: Mutable list receiving any failure diagnostics.
    """
    index_path = repo_root / "site" / "index.html"
    if not index_path.is_file():
        errors.append("Missing static entry point: site/index.html")
        return

    html_text = index_path.read_text(encoding="utf-8")
    parser = SiteHTMLSecurityParser()
    parser.feed(html_text)
    parser.close()

    # 1. Require a strict Content-Security-Policy meta tag.
    if not parser.csp_values:
        errors.append(
            "site/index.html missing <meta http-equiv=\"Content-Security-Policy\"> tag"
        )
    else:
        csp_combined = " ".join(parser.csp_values).lower()
        if "default-src 'self'" not in csp_combined:
            errors.append(
                "site/index.html CSP meta tag must enforce `default-src 'self'`"
            )
        if "'unsafe-inline'" in csp_combined:
            errors.append(
                "site/index.html CSP meta tag must not allow `'unsafe-inline'`"
            )
        if "'unsafe-eval'" in csp_combined:
            errors.append(
                "site/index.html CSP meta tag must not allow `'unsafe-eval'`"
            )

    # 2. Require a referrer meta tag to prevent outbound URL leakage.
    if not parser.referrer_values:
        errors.append("site/index.html missing <meta name=\"referrer\"> tag")

    # 3. Forbid inline <script> code blocks.
    for line_no in parser.inline_scripts:
        errors.append(f"site/index.html contains forbidden inline <script> at line {line_no}")

    # 4. Forbid inline on*= event handler attributes.
    for line_no, tag_name, attr_name in parser.inline_event_handlers:
        errors.append(
            f"site/index.html contains forbidden inline handler `{attr_name}` "
            f"on <{tag_name}> at line {line_no}"
        )

    # 5. Forbid external http(s) scripts and stylesheets.
    for line_no, src in parser.external_scripts:
        errors.append(
            f"site/index.html loads external <script> at line {line_no}: {src}"
        )
    for line_no, href in parser.external_stylesheets:
        errors.append(
            f"site/index.html loads external stylesheet at line {line_no}: {href}"
        )

    print("[SEC] Audited site/index.html (CSP, referrer, scripts, inline handlers)")


def check_app_js_sinks(repo_root: Path, errors: list[str]) -> None:
    """Audit site/app.js for zero dangerous DOM XSS and code-execution sinks.

    Args:
        repo_root: Root directory of the `team-kiiplo` repository.
        errors: Mutable list receiving any failure diagnostics.
    """
    app_js_path = repo_root / "site" / "app.js"
    if not app_js_path.is_file():
        errors.append("Missing static runtime script: site/app.js")
        return

    raw_js = app_js_path.read_text(encoding="utf-8")
    code_only = strip_js_comments(raw_js)

    # Verify zero occurrences of innerHTML, outerHTML, document.write, eval(, new Function(.
    for sink_name, pattern in DANGEROUS_JS_SINKS:
        if pattern.search(code_only):
            errors.append(
                f"site/app.js contains forbidden dangerous JS/DOM sink: {sink_name}"
            )

    print("[SEC] Audited site/app.js for dangerous DOM XSS & execution sinks")


def check_typescript_sources(repo_root: Path, errors: list[str]) -> None:
    """Audit src/*.ts for DOM XSS sinks, TS safety bypasses, and localStorage PII writes.

    Args:
        repo_root: Root directory of the `team-kiiplo` repository.
        errors: Mutable list receiving any failure diagnostics.
    """
    # Gracefully skip when src/ is not yet present; enforce strictly once src/ exists.
    src_dir = repo_root / "src"
    if not src_dir.is_dir():
        print("[SEC] src/ directory not present; skipping TypeScript source audit")
        return

    ts_files = sorted(src_dir.rglob("*.ts"))
    if not ts_files:
        print("[SEC] No .ts files found in src/; skipping TypeScript source audit")
        return

    # Walk every TypeScript module in src/ and enforce XSS, TS-safety, and PII invariants.
    for ts_path in ts_files:
        rel = ts_path.relative_to(repo_root)
        # Read raw source for comment-embedded directives and strip comments for code checks.
        raw_ts = ts_path.read_text(encoding="utf-8")
        code_only = strip_js_comments(raw_ts)

        # 1. Verify zero dangerous DOM XSS and dynamic code-execution sinks in executable code.
        for sink_name, pattern in DANGEROUS_JS_SINKS:
            if pattern.search(code_only):
                errors.append(
                    f"{rel} contains forbidden dangerous JS/DOM sink: {sink_name}"
                )

        # 2. Verify zero TypeScript compiler bypass directives (@ts-ignore / @ts-nocheck).
        # Must inspect raw source because compiler directives live inside TypeScript comments.
        for directive_name, pattern in TS_BYPASS_DIRECTIVES:
            if pattern.search(raw_ts):
                errors.append(
                    f"{rel} contains forbidden TypeScript safety bypass: {directive_name}"
                )

        # 3. Verify zero accidental localStorage/sessionStorage/cookie PII persistence calls.
        # Prevents volunteer contact data from ever leaking into browser-persistent storage.
        for pii_label, pattern in LOCAL_STORAGE_PII_PATTERNS:
            if pattern.search(code_only):
                errors.append(
                    f"{rel} contains forbidden client-side PII persistence ({pii_label})"
                )

    # Report the total number of TypeScript modules verified during this run.
    print(
        f"[SEC] Audited {len(ts_files)} TypeScript file(s) in src/ "
        "(DOM sinks, @ts-ignore/@ts-nocheck, localStorage PII)"
    )


def check_repo_secrets(repo_root: Path, errors: list[str]) -> None:
    """Scan all text files across the repository for accidental secrets or private keys.

    Args:
        repo_root: Root directory of the `team-kiiplo` repository.
        errors: Mutable list receiving any failure diagnostics.
    """
    # Walk every repository text file while skipping .git/ internals and node_modules/.
    scanned_files = 0
    for path in sorted(repo_root.rglob("*")):
        if ".git" in path.parts or "node_modules" in path.parts or not path.is_file():
            continue
        if path.suffix.lower() in BINARY_EXTENSIONS:
            continue

        scanned_files += 1
        rel = path.relative_to(repo_root)
        text = path.read_text(encoding="utf-8", errors="replace")

        # Match against each high-confidence credential/private-key pattern.
        for secret_label, pattern in SECRET_PATTERNS:
            if pattern.search(text):
                errors.append(
                    f"Potential accidental secret ({secret_label}) detected in {rel}"
                )

    print(f"[SEC] Secret scan completed across {scanned_files} repository files")


def run_yara_scan(repo_root: Path, errors: list[str]) -> None:
    """Run native `yara` against site/ and src/ if installed, else run Python fallback mirror.

    Args:
        repo_root: Root directory of the `team-kiiplo` repository.
        errors: Mutable list receiving any YARA rule hits or execution errors.
    """
    rules_path = repo_root / "security" / "kiiplo_security.yar"
    site_dir = repo_root / "site"
    src_dir = repo_root / "src"
    if not rules_path.is_file() or not site_dir.is_dir():
        errors.append("Cannot execute YARA scan: missing ruleset or site/ directory")
        return

    # Always scan site/, and include src/ whenever the TypeScript source directory exists.
    scan_targets: list[Path] = [site_dir]
    if src_dir.is_dir():
        scan_targets.append(src_dir)
    target_labels = ", ".join(f"{t.name}/" for t in scan_targets)

    yara_bin = shutil.which("yara")
    if yara_bin:
        # Execute native YARA binary recursively over each target directory (yara accepts 1 target per run).
        print(f"[YARA] Native `yara` binary found at {yara_bin}; scanning {target_labels}...")
        total_hits = 0
        for target_dir in scan_targets:
            # Invoke native `yara -r` against this directory and capture any rule matches.
            proc = subprocess.run(
                [yara_bin, "-r", str(rules_path), str(target_dir)],
                capture_output=True,
                text=True,
                check=False,
            )
            # Fail closed immediately if native YARA fails to compile rules or scan files.
            if proc.returncode != 0:
                stderr_msg = proc.stderr.strip() or f"exit code {proc.returncode}"
                errors.append(
                    f"Native `yara` execution failed on {target_dir.name}/: {stderr_msg}"
                )
                return

            # Record every non-empty output line as a high-priority YARA rule finding.
            matches = [line.strip() for line in proc.stdout.splitlines() if line.strip()]
            for hit in matches:
                total_hits += 1
                errors.append(f"YARA rule match in {target_dir.name}/: {hit}")

        # Emit clean summary when zero YARA rules matched across all scanned directories.
        if total_hits == 0:
            print(f"[YARA] Native `yara` scan clean: 0 rule hits in {target_labels}")
        return

    # Native `yara` is not installed on PATH; run deterministic 8-rule Python fallback mirror.
    print(
        f"[YARA] Native `yara` not found on PATH; running Python fallback mirror on {target_labels}..."
    )
    hit_count = 0
    # Scan every non-binary text file under each target directory against all 8 mirrored rules.
    for target_dir in scan_targets:
        for target in sorted(target_dir.rglob("*")):
            if not target.is_file() or target.suffix.lower() in BINARY_EXTENSIONS:
                continue
            rel = target.relative_to(repo_root)
            text = target.read_text(encoding="utf-8", errors="replace")
            # Stop checking a rule on the first matching pattern to match native YARA behavior.
            for rule_name, patterns in YARA_FALLBACK_RULES:
                for pattern in patterns:
                    if pattern.search(text):
                        hit_count += 1
                        errors.append(f"YARA fallback match ({rule_name}) in {rel}")
                        break

    # Emit clean summary when zero fallback rules matched across all scanned directories.
    if hit_count == 0:
        print(f"[YARA] Python fallback mirror clean: 0 rule hits in {target_labels}")


def main() -> int:
    """Execute all Team Kiiplo security audit checks and return exit status.

    Returns:
        0 if every security check passes; 1 if any check fails.
    """
    # Resolve repository root dynamically so the script works from any working directory.
    repo_root = Path(__file__).resolve().parent.parent
    errors: list[str] = []

    # Execute all deterministic security, TypeScript, SRI, secret-hygiene, and YARA gates in order.
    check_required_security_files(repo_root, errors)
    check_site_hygiene_and_relay(repo_root, errors)
    check_index_html_security(repo_root, errors)
    check_app_js_sinks(repo_root, errors)
    check_typescript_sources(repo_root, errors)
    check_sri_integrity(repo_root, errors)
    check_repo_secrets(repo_root, errors)
    run_yara_scan(repo_root, errors)

    # Report all aggregated findings cleanly on stderr and fail closed (exit 1).
    if errors:
        print(
            f"\n[FAIL] Security audit failed with {len(errors)} finding(s):",
            file=sys.stderr,
        )
        for finding in errors:
            print(f"  - {finding}", file=sys.stderr)
        return 1

    # All security, CSP, secret-hygiene, and YARA gates passed cleanly.
    print("\n[PASS] All Team Kiiplo security, CSP, secret, and YARA checks passed!")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
