#!/usr/bin/env python3
"""
PROGRAM / FILE: scripts/dns_security_check.py
PROGRAMMER:     DNS & Threat-Model Defense Architect — Team Kiiplo Volunteer Services & HR Division
LAST MODIFIED:  2026-12-08
PURPOSE:        Stdlib-only NATO-grade DNS and HTTPS security posture auditor for Team Kiiplo
                domains. Queries real DNS records (DNSKEY/DS, CAA, SPF, DMARC, MX) using dig
                with host/nslookup fallback, probes HTTPS TLS reachability and browser security
                headers, and provides a deterministic offline --self-test mode for CI pipelines.

INVARIANTS:
  - Uses Python 3 standard library only (zero third-party dependencies).
  - Never executes shell interpolation; all subprocess invocations pass argument lists.
  - Strictly validates domain names before querying to prevent flag/argument injection.
  - Offline --self-test executes zero network calls and deterministically verifies all parsers.
  - Zero unverified emails or phone numbers anywhere in code or fixtures (TBD contact hygiene).
"""

from __future__ import annotations

import argparse
from dataclasses import asdict, dataclass
import json
import re
import shutil
import ssl
import subprocess
import sys
import urllib.error
import urllib.request


# Strict RFC 1035 / RFC 1123 hostname validation pattern (prevents CLI flag injection).
DOMAIN_LABEL_RE = re.compile(
    r"^(?=.{1,253}$)(?!-)[a-z0-9-]{1,63}(?<!-)(\.(?!-)[a-z0-9-]{1,63}(?<!-))+$"
)

# Minimum recommended HSTS max-age (1 year in seconds) for preload-grade transport security.
MIN_HSTS_MAX_AGE = 31536000


@dataclass(frozen=True)
class CheckResult:
    """Structured outcome for a single DNS or HTTPS security check.

    Attributes:
        name: Human-readable check identifier (e.g., 'DNSSEC', 'DMARC').
        status: One of 'PASS', 'WARN', 'FAIL', or 'INFO'.
        summary: Short high-contrast status line for terminal output.
        details: List of observed records or remediation hints.
    """

    name: str
    status: str
    summary: str
    details: list[str]


def normalize_domain(raw_value: str) -> str:
    """Normalize and strictly validate a target domain name.

    Strips optional URL schemes, paths, ports, and trailing dots, then verifies
    the result is a valid multi-label DNS hostname safe to pass to CLI tools.

    Args:
        raw_value: User-supplied domain or URL string.

    Returns:
        Lowercase canonical domain name without trailing dot.

    Raises:
        ValueError: If the supplied value is not a valid domain name.
    """
    # Normalize whitespace and case before stripping URL components.
    cleaned = raw_value.strip().lower()
    # Strip optional http:// or https:// scheme prefix.
    cleaned = re.sub(r"^https?://", "", cleaned)
    # Remove any URL path, query, or fragment component.
    cleaned = cleaned.split("/", 1)[0].split("?", 1)[0].split("#", 1)[0]
    # Remove optional port suffix if present.
    cleaned = cleaned.split(":", 1)[0]
    # Strip trailing DNS root dot for canonical comparisons.
    cleaned = cleaned.rstrip(".")

    # Reject empty strings, leading dashes (CLI option injection), or invalid labels.
    if not cleaned or cleaned.startswith("-") or not DOMAIN_LABEL_RE.match(cleaned):
        raise ValueError(f"Invalid domain name: {raw_value!r}")
    return cleaned


def detect_dns_tool() -> str | None:
    """Locate the preferred local DNS lookup binary on PATH.

    Prefers `dig` for clean `+short` output, falling back to `host` and `nslookup`.

    Returns:
        Tool name ('dig', 'host', or 'nslookup') or None if none are installed.
    """
    # Check tools in order of output reliability: dig > host > nslookup.
    for candidate in ("dig", "host", "nslookup"):
        if shutil.which(candidate):
            return candidate
    return None


def parse_host_output(raw_output: str, rrtype: str) -> list[str]:
    """Extract normalized record payloads from `host -t <rrtype>` output.

    Args:
        raw_output: Standard output returned by the `host` command.
        rrtype: Requested DNS record type (e.g., 'TXT', 'MX', 'CAA', 'DNSKEY', 'DS').

    Returns:
        List of cleaned record value strings.
    """
    # Normalize record type once for case-insensitive matching against `host` output.
    records: list[str] = []
    rr = rrtype.upper()

    for line in raw_output.splitlines():
        text = line.strip()
        # Skip empty lines and negative-answer notices emitted by `host`.
        if not text or "has no " in text or "not found:" in text:
            continue

        # Parse `host` phrasing for TXT, MX, CAA, and generic record types.
        if rr == "TXT" and "descriptive text " in text:
            records.append(text.split("descriptive text ", 1)[1].strip())
        elif rr == "MX" and "mail is handled by " in text:
            records.append(text.split("mail is handled by ", 1)[1].strip())
        elif rr == "CAA" and "has CAA record " in text:
            records.append(text.split("has CAA record ", 1)[1].strip())
        elif f"has {rr} record " in text:
            records.append(text.split(f"has {rr} record ", 1)[1].strip())

    return records


def parse_nslookup_output(raw_output: str, rrtype: str) -> list[str]:
    """Extract normalized record payloads from `nslookup -type=<rrtype>` output.

    Args:
        raw_output: Standard output returned by the `nslookup` command.
        rrtype: Requested DNS record type.

    Returns:
        List of cleaned record value strings.
    """
    # Normalize requested RR type before scanning nslookup stdout lines.
    records: list[str] = []
    rr = rrtype.upper()

    for line in raw_output.splitlines():
        text = line.strip()
        # Ignore blank separator lines between resolver header and answer blocks.
        if not text:
            continue

        # Match standard BIND nslookup output formats per record type.
        if rr == "TXT" and "text =" in text:
            records.append(text.split("text =", 1)[1].strip())
        elif rr == "MX" and "mail exchanger =" in text:
            records.append(text.split("mail exchanger =", 1)[1].strip())
        elif rr == "CAA" and "caa =" in text.lower():
            records.append(text.split("=", 1)[1].strip())
        elif rr in ("DNSKEY", "DS") and ("rdata" in text.lower() or f"{rr.lower()} =" in text.lower()):
            records.append(text)

    return records


def query_dns_records(name: str, rrtype: str, timeout: int = 8) -> tuple[list[str], str]:
    """Query DNS records for `name` and `rrtype` using dig, host, or nslookup.

    Args:
        name: Validated DNS owner name (e.g., 'example.org' or '_dmarc.example.org').
        rrtype: DNS RR type ('DNSKEY', 'DS', 'CAA', 'TXT', 'MX').
        timeout: Subprocess timeout in seconds.

    Returns:
        Tuple of (list of record strings, tool name or error note).
    """
    tool = detect_dns_tool()
    if tool is None:
        return [], "No DNS CLI tool found (install bind/dnsutils for dig, host, or nslookup)"

    # Bound individual query timeouts so a stalled resolver cannot hang the audit.
    query_wait = max(2, min(timeout, 5))

    # Build argument list without shell=True to prevent command injection.
    if tool == "dig":
        cmd = ["dig", "+short", f"+time={query_wait}", "+tries=1", name, rrtype]
    elif tool == "host":
        cmd = ["host", "-W", str(query_wait), "-t", rrtype, name]
    else:
        cmd = ["nslookup", f"-timeout={query_wait}", f"-type={rrtype}", name]

    # Run the DNS utility with captured stdout/stderr and hard wall-clock timeout.
    try:
        proc = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            timeout=timeout,
            check=False,
        )
    except (subprocess.TimeoutExpired, OSError) as exc:
        return [], f"{tool} error: {exc}"

    # Dispatch stdout to the parser matching the selected DNS CLI tool.
    stdout = proc.stdout or ""
    if tool == "dig":
        # Ignore dig comment/diagnostic lines starting with `;`.
        lines = [ln.strip() for ln in stdout.splitlines() if ln.strip() and not ln.startswith(";")]
        return lines, tool
    if tool == "host":
        return parse_host_output(stdout, rrtype), tool
    return parse_nslookup_output(stdout, rrtype), tool


def unquote_txt_record(raw_txt: str) -> str:
    """Concatenate and unquote RFC 1035 multi-chunk TXT record strings.

    DNS tools frequently split long TXT records into adjacent quoted chunks
    such as `"v=DMARC1; " "p=reject;"`. This joins them cleanly.

    Args:
        raw_txt: Raw TXT record line from dig, host, or nslookup.

    Returns:
        Unquoted single TXT string.
    """
    chunks = re.findall(r'"([^"]*)"', raw_txt)
    if chunks:
        return "".join(chunks).strip()
    return raw_txt.strip().strip('"')


def parse_dnssec(dnskey_records: list[str], ds_records: list[str]) -> CheckResult:
    """Evaluate DNSSEC signing and registrar DS delegation posture.

    Args:
        dnskey_records: Observed DNSKEY records at the domain apex.
        ds_records: Observed DS records published at the parent zone/registrar.

    Returns:
        CheckResult indicating full chain (PASS), partial (WARN), or unsigned (FAIL).
    """
    # Both DNSKEY (zone signing) and DS (parent delegation) are needed for full validation.
    has_key = len(dnskey_records) > 0
    has_ds = len(ds_records) > 0

    # Complete cryptographic chain of trust from root -> TLD DS -> zone DNSKEY.
    if has_key and has_ds:
        return CheckResult(
            name="DNSSEC",
            status="PASS",
            summary=f"DNSSEC active ({len(dnskey_records)} DNSKEY, {len(ds_records)} DS)",
            details=[f"DNSKEY count: {len(dnskey_records)}", f"DS count: {len(ds_records)}"],
        )
    # Partial deployment leaves resolvers unable to validate signatures end-to-end.
    if has_key or has_ds:
        return CheckResult(
            name="DNSSEC",
            status="WARN",
            summary="Partial DNSSEC state (missing DNSKEY or registrar DS record)",
            details=[
                f"DNSKEY count: {len(dnskey_records)}",
                f"DS count: {len(ds_records)}",
                "Action: Publish the Cloudflare DS record at your registrar to complete the trust chain.",
            ],
        )
    # Unsigned zone is vulnerable to DNS cache poisoning and forged responses.
    return CheckResult(
        name="DNSSEC",
        status="FAIL",
        summary="DNSSEC not detected (no DNSKEY or DS records found)",
        details=["Action: Enable DNSSEC in Cloudflare and publish the DS record at your registrar."],
    )


def parse_caa(caa_records: list[str]) -> CheckResult:
    """Evaluate Certificate Authority Authorization (CAA) records.

    Checks for explicit `issue` restrictions and verifies whether wildcard
    certificate issuance is explicitly locked down (`issuewild`).

    Args:
        caa_records: Observed CAA record strings.

    Returns:
        CheckResult indicating hardened CAA (PASS), partial (WARN), or missing (FAIL).
    """
    # Absence of CAA leaves certificate issuance open to every public CA worldwide.
    if not caa_records:
        return CheckResult(
            name="CAA",
            status="FAIL",
            summary="No CAA records found (any public CA may issue certificates)",
            details=[
                'Action: Add CAA `0 issue "letsencrypt.org"`, `0 issue "pki.goog"`, and `0 issuewild ";"`.'
            ],
        )

    # Track standard `issue` tags separately from wildcard `issuewild` restrictions.
    issue_entries: list[str] = []
    issuewild_entries: list[str] = []
    blocks_wildcards = False

    # Inspect each CAA record for `issue` and `issuewild` tags.
    for rec in caa_records:
        normalized = rec.strip()
        lower = normalized.lower()
        if re.search(r"\bissuewild\b", lower):
            issuewild_entries.append(normalized)
            # Semicolon (`;`) in RFC 8659 explicitly forbids wildcard cert issuance.
            if '";"' in normalized or normalized.endswith(";"):
                blocks_wildcards = True
        elif re.search(r"\bissue\b", lower):
            issue_entries.append(normalized)

    # Hardened CAA requires both authorized `issue` CAs and an explicit `issuewild` policy.
    if issue_entries and issuewild_entries:
        note = "wildcard issuance explicitly blocked" if blocks_wildcards else "wildcard CAs restricted"
        return CheckResult(
            name="CAA",
            status="PASS",
            summary=f"CAA enforced ({len(issue_entries)} issue, {len(issuewild_entries)} issuewild; {note})",
            details=list(caa_records),
        )
    # Warn if `issue` exists without an explicit `issuewild` lockdown.
    if issue_entries:
        return CheckResult(
            name="CAA",
            status="WARN",
            summary=f"CAA issue present ({len(issue_entries)}), but no explicit `issuewild` policy",
            details=list(caa_records)
            + ['Action: Add `0 issuewild ";"` to explicitly forbid unauthorized wildcard certificates.'],
        )
    # Fallback when CAA records exist (e.g., `iodef` only) without any `issue` tag.
    return CheckResult(
        name="CAA",
        status="WARN",
        summary="CAA records found but no `issue` authorization tag parsed",
        details=list(caa_records),
    )


def parse_spf(txt_records: list[str]) -> CheckResult:
    """Evaluate Sender Policy Framework (SPF) TXT records on the apex domain.

    Args:
        txt_records: Raw TXT records queried at the domain apex.

    Returns:
        CheckResult distinguishing hard-fail `-all` (PASS), soft-fail `~all` (WARN),
        and missing/permissive/duplicate SPF (FAIL).
    """
    # Filter all apex TXT records down to RFC 7208 SPF policies (`v=spf1`).
    spf_records = []
    for raw in txt_records:
        unquoted = unquote_txt_record(raw)
        if unquoted.lower().startswith("v=spf1"):
            spf_records.append(unquoted)

    # Missing SPF allows any mail server to claim authorization for this domain.
    if not spf_records:
        return CheckResult(
            name="SPF",
            status="FAIL",
            summary="No SPF record found (`v=spf1` missing)",
            details=['Action: Publish TXT `"v=spf1 -all"` for web-only domains.'],
        )
    # RFC 7208 forbids publishing more than one SPF record at the same owner name.
    if len(spf_records) > 1:
        return CheckResult(
            name="SPF",
            status="FAIL",
            summary=f"Multiple SPF records detected ({len(spf_records)}); RFC 7208 PermError",
            details=spf_records + ["Action: Consolidate into a single `v=spf1` TXT record."],
        )

    # Tokenize the single SPF record to inspect the `all` fallback mechanism.
    spf = spf_records[0]
    tokens = spf.lower().split()

    # Evaluate the terminal `all` qualifier for strictness.
    if "-all" in tokens:
        return CheckResult(
            name="SPF",
            status="PASS",
            summary="SPF strict hard-fail (`-all`) enforced",
            details=[spf],
        )
    if "~all" in tokens:
        return CheckResult(
            name="SPF",
            status="WARN",
            summary="SPF soft-fail (`~all`) detected; upgrade to `-all` for strict anti-spoofing",
            details=[spf],
        )
    # Reject `+all`, `?all`, or missing fallback qualifiers as non-enforcing.
    return CheckResult(
        name="SPF",
        status="FAIL",
        summary="SPF policy is permissive or missing `-all`",
        details=[spf, 'Action: End your SPF record with `-all` (e.g., `"v=spf1 -all"`).'],
    )


def parse_dmarc(dmarc_txt_records: list[str]) -> CheckResult:
    """Evaluate DMARC policy from `_dmarc.<domain>` TXT records.

    Distinguishes `p=reject` (PASS), `p=quarantine` (WARN), and `p=none` or missing (FAIL),
    while also reporting subdomain policy (`sp`) and strict DKIM/SPF alignment (`adkim`/`aspf`).

    Args:
        dmarc_txt_records: Raw TXT records queried at `_dmarc.<domain>`.

    Returns:
        CheckResult summarizing DMARC enforcement strength.
    """
    # Extract RFC 7489 DMARC records (`v=DMARC1`) from `_dmarc.<domain>`.
    dmarc_records = []
    for raw in dmarc_txt_records:
        unquoted = unquote_txt_record(raw)
        if unquoted.lower().startswith("v=dmarc1"):
            dmarc_records.append(unquoted)

    # Missing DMARC permits unauthenticated spoofing of the domain in email clients.
    if not dmarc_records:
        return CheckResult(
            name="DMARC",
            status="FAIL",
            summary="No DMARC record found at `_dmarc`",
            details=['Action: Publish `"v=DMARC1; p=reject; sp=reject; adkim=s; aspf=s; pct=100"`.'],
        )

    record = dmarc_records[0]
    # Parse semicolon-delimited tag=value pairs into a normalized dictionary.
    tags: dict[str, str] = {}
    for part in record.split(";"):
        if "=" in part:
            key, val = part.split("=", 1)
            tags[key.strip().lower()] = val.strip().lower()

    # Extract apex policy, subdomain policy, and DKIM/SPF alignment strictness.
    policy = tags.get("p", "")
    sub_policy = tags.get("sp", policy)
    adkim = tags.get("adkim", "r")
    aspf = tags.get("aspf", "r")

    alignment_note = f"p={policy or 'missing'}, sp={sub_policy or 'inherited'}, adkim={adkim}, aspf={aspf}"
    # Strict `p=reject` instructs receiving mail servers to drop spoofed messages.
    if policy == "reject":
        return CheckResult(
            name="DMARC",
            status="PASS",
            summary=f"DMARC strict reject active ({alignment_note})",
            details=[record],
        )
    # `p=quarantine` routes spoofed mail to spam rather than outright rejecting it.
    if policy == "quarantine":
        return CheckResult(
            name="DMARC",
            status="WARN",
            summary=f"DMARC quarantine active ({alignment_note}); upgrade to `p=reject`",
            details=[record],
        )
    # `p=none` is monitor-only and provides zero active anti-spoofing enforcement.
    return CheckResult(
        name="DMARC",
        status="FAIL",
        summary=f"DMARC non-enforcing (`p={policy or 'missing'}`); spoofed mail is not blocked",
        details=[record, "Action: Set `p=reject; sp=reject; adkim=s; aspf=s; pct=100`."],
    )


def parse_mx(mx_records: list[str]) -> CheckResult:
    """Evaluate MX records for Null MX (RFC 7505) or verified mail hosts.

    Args:
        mx_records: Observed MX record strings.

    Returns:
        CheckResult indicating Null MX (PASS), active mail host (PASS), or missing MX (WARN).
    """
    if not mx_records:
        return CheckResult(
            name="MX",
            status="WARN",
            summary="No MX records found (publish Null MX `0 .` on web-only domains)",
            details=["Action: Add `MX 0 .` (RFC 7505) so mail servers never attempt delivery."],
        )

    # RFC 7505 Null MX is represented as preference 0 pointing to root `.`
    cleaned = [rec.strip() for rec in mx_records if rec.strip()]
    if len(cleaned) == 1 and re.match(r"^0\s+\.$", cleaned[0]):
        return CheckResult(
            name="MX",
            status="PASS",
            summary="Null MX (`0 .`) active — web-only domain explicitly rejects inbound mail",
            details=cleaned,
        )

    return CheckResult(
        name="MX",
        status="PASS",
        summary=f"Mail host MX configured ({len(cleaned)} host(s)) — verify SPF/DKIM/MTA-STS alignment",
        details=cleaned,
    )


def evaluate_security_headers(headers: dict[str, str], status_code: int) -> list[CheckResult]:
    """Evaluate HTTPS transport reachability and key browser security headers.

    Args:
        headers: Mapping of HTTP response header names to values.
        status_code: HTTP status code returned by `https://<domain>`.

    Returns:
        List of CheckResult objects for TLS reachability and each security header.
    """
    # Normalize header keys to lowercase for RFC 9110 case-insensitive lookup.
    norm = {k.lower(): v.strip() for k, v in headers.items()}
    results: list[CheckResult] = [
        CheckResult(
            name="HTTPS_TLS",
            status="PASS" if 200 <= status_code < 400 else "WARN",
            summary=f"HTTPS TLS handshake verified (HTTP {status_code})",
            details=[f"HTTP status: {status_code}"],
        )
    ]

    # 1. Strict-Transport-Security (HSTS) — prevents SSL-stripping downgrade attacks.
    hsts = norm.get("strict-transport-security", "")
    if not hsts:
        results.append(
            CheckResult(
                name="HEADER_HSTS",
                status="FAIL",
                summary="Missing `Strict-Transport-Security` header",
                details=["Action: Enable HSTS (max-age=31536000; includeSubDomains; preload) in Cloudflare."],
            )
        )
    else:
        # Extract numeric max-age directive and compare against the 1-year preload floor.
        age_match = re.search(r"max-age=(\d+)", hsts, re.IGNORECASE)
        max_age = int(age_match.group(1)) if age_match else 0
        if max_age >= MIN_HSTS_MAX_AGE:
            results.append(
                CheckResult(
                    name="HEADER_HSTS",
                    status="PASS",
                    summary=f"HSTS active (max-age={max_age})",
                    details=[hsts],
                )
            )
        else:
            results.append(
                CheckResult(
                    name="HEADER_HSTS",
                    status="WARN",
                    summary=f"HSTS max-age too short ({max_age} < {MIN_HSTS_MAX_AGE})",
                    details=[hsts],
                )
            )

    # 2. Content-Security-Policy (CSP) — constrains script/style/connect origins against XSS.
    csp = norm.get("content-security-policy", "")
    if csp:
        results.append(
            CheckResult(
                name="HEADER_CSP",
                status="PASS",
                summary="Content-Security-Policy header present",
                details=[csp[:160] + ("..." if len(csp) > 160 else "")],
            )
        )
    else:
        # Static GitHub Pages sites often set meta CSP in HTML; advise mirroring at edge.
        results.append(
            CheckResult(
                name="HEADER_CSP",
                status="WARN",
                summary="No HTTP `Content-Security-Policy` header (verify HTML meta CSP or Cloudflare Transform Rule)",
                details=["Tip: Mirror site/index.html CSP as an HTTP response header via Cloudflare."],
            )
        )

    # 3. X-Content-Type-Options — blocks MIME-sniffing script execution in browsers.
    xcto = norm.get("x-content-type-options", "")
    if xcto.lower() == "nosniff":
        results.append(
            CheckResult(
                name="HEADER_XCTO",
                status="PASS",
                summary="X-Content-Type-Options set to `nosniff`",
                details=[xcto],
            )
        )
    else:
        results.append(
            CheckResult(
                name="HEADER_XCTO",
                status="FAIL",
                summary=f"X-Content-Type-Options missing or weak ({xcto or 'missing'})",
                details=["Action: Enable No-Sniff header in Cloudflare SSL/TLS HSTS settings."],
            )
        )

    # 4. Referrer-Policy — prevents leaking full page URLs to third-party origins.
    ref_pol = norm.get("referrer-policy", "")
    if ref_pol:
        results.append(
            CheckResult(
                name="HEADER_REFERRER",
                status="PASS",
                summary=f"Referrer-Policy active (`{ref_pol}`)",
                details=[ref_pol],
            )
        )
    else:
        results.append(
            CheckResult(
                name="HEADER_REFERRER",
                status="WARN",
                summary="Missing `Referrer-Policy` header",
                details=["Action: Set `Referrer-Policy: strict-origin-when-cross-origin` or `no-referrer`."],
            )
        )

    return results


def probe_https(domain: str, timeout: int = 8) -> list[CheckResult]:
    """Perform a live TLS-verified HTTPS GET probe against `https://<domain>`.

    Args:
        domain: Validated target domain name.
        timeout: Network socket timeout in seconds.

    Returns:
        List of CheckResult objects covering TLS reachability and security headers.
    """
    url = f"https://{domain}/"
    req = urllib.request.Request(
        url,
        headers={"User-Agent": "TeamKiiplo-DNS-Security-Audit/1.0"},
        method="GET",
    )
    # Enforce strict certificate and hostname verification using system trust store.
    ctx = ssl.create_default_context()

    try:
        with urllib.request.urlopen(req, timeout=timeout, context=ctx) as resp:
            headers = dict(resp.headers.items())
            status_code = getattr(resp, "status", 200)
            return evaluate_security_headers(headers, status_code)
    except urllib.error.HTTPError as exc:
        # Even 4xx/5xx responses over verified TLS still carry HTTP security headers.
        headers = dict(exc.headers.items()) if exc.headers else {}
        return evaluate_security_headers(headers, exc.code)
    except (urllib.error.URLError, ssl.SSLError, TimeoutError, OSError) as exc:
        return [
            CheckResult(
                name="HTTPS_TLS",
                status="FAIL",
                summary=f"HTTPS probe failed for {url}",
                details=[str(exc)],
            )
        ]


def run_live_audit(domain: str, timeout: int = 8) -> list[CheckResult]:
    """Run all live DNS and HTTPS security checks for a target domain.

    Args:
        domain: Validated canonical domain name.
        timeout: Per-query timeout in seconds.

    Returns:
        Ordered list of CheckResult items across DNS and HTTPS posture.
    """
    # Query all five DNS security layers in sequence using the detected DNS CLI tool.
    dnskey_recs, _ = query_dns_records(domain, "DNSKEY", timeout=timeout)
    ds_recs, _ = query_dns_records(domain, "DS", timeout=timeout)
    caa_recs, _ = query_dns_records(domain, "CAA", timeout=timeout)
    txt_recs, _ = query_dns_records(domain, "TXT", timeout=timeout)
    dmarc_recs, _ = query_dns_records(f"_dmarc.{domain}", "TXT", timeout=timeout)
    mx_recs, _ = query_dns_records(domain, "MX", timeout=timeout)

    # Assemble structured DNS results before appending live HTTPS header probes.
    results = [
        parse_dnssec(dnskey_recs, ds_recs),
        parse_caa(caa_recs),
        parse_spf(txt_recs),
        parse_dmarc(dmarc_recs),
        parse_mx(mx_recs),
    ]
    results.extend(probe_https(domain, timeout=timeout))
    return results


def run_self_test() -> int:
    """Execute deterministic offline unit tests for all DNS and header parsers.

    Performs zero network calls so CI pipelines can validate script correctness
    reliably in air-gapped or restricted environments.

    Returns:
        0 if every self-test assertion passes, 1 otherwise.
    """
    # Track deterministic pass/fail counters across all offline unit assertions.
    passed = 0
    failed = 0

    def assert_eq(label: str, actual: object, expected: object) -> None:
        # Compare actual vs expected parser output and print immediate status line.
        nonlocal passed, failed
        if actual == expected:
            passed += 1
            print(f"[PASS] {label}")
        else:
            failed += 1
            print(f"[FAIL] {label}: expected {expected!r}, got {actual!r}", file=sys.stderr)

    # 1. Domain normalization and injection-rejection tests.
    assert_eq("normalize_domain strips URL scheme and path", normalize_domain("HTTPS://Example.ORG/team/"), "example.org")
    assert_eq("normalize_domain strips trailing root dot", normalize_domain("kiiplo.example.org."), "kiiplo.example.org")
    bad_rejected = False
    try:
        normalize_domain("-bad;rm -rf /")
    except ValueError:
        bad_rejected = True
    assert_eq("normalize_domain rejects flag/shell injection", bad_rejected, True)

    # 2. DNSSEC parser tests (PASS, WARN, FAIL).
    assert_eq("parse_dnssec full chain -> PASS", parse_dnssec(["257 3 13 ABC"], ["12345 13 2 DEF"]).status, "PASS")
    assert_eq("parse_dnssec DNSKEY-only -> WARN", parse_dnssec(["257 3 13 ABC"], []).status, "WARN")
    assert_eq("parse_dnssec unsigned -> FAIL", parse_dnssec([], []).status, "FAIL")

    # 3. CAA parser tests (PASS, WARN, FAIL).
    hardened_caa = ['0 issue "letsencrypt.org"', '0 issue "pki.goog"', '0 issuewild ";"']
    assert_eq("parse_caa hardened issue + issuewild ';' -> PASS", parse_caa(hardened_caa).status, "PASS")
    assert_eq("parse_caa issue without issuewild -> WARN", parse_caa(['0 issue "letsencrypt.org"']).status, "WARN")
    assert_eq("parse_caa empty -> FAIL", parse_caa([]).status, "FAIL")

    # 4. SPF parser tests (PASS, WARN, FAIL, duplicate FAIL).
    assert_eq("parse_spf strict -all -> PASS", parse_spf(['"v=spf1 -all"']).status, "PASS")
    assert_eq("parse_spf softfail ~all -> WARN", parse_spf(['"v=spf1 include:_spf.example.org ~all"']).status, "WARN")
    assert_eq("parse_spf permissive +all -> FAIL", parse_spf(['"v=spf1 +all"']).status, "FAIL")
    assert_eq("parse_spf duplicate records -> FAIL", parse_spf(['"v=spf1 -all"', '"v=spf1 ~all"']).status, "FAIL")
    assert_eq("parse_spf missing -> FAIL", parse_spf(['"google-site-verification=abc"']).status, "FAIL")

    # 5. DMARC parser tests (reject PASS, quarantine WARN, none FAIL, missing FAIL).
    strict_dmarc = ['"v=DMARC1; p=reject; " "sp=reject; adkim=s; aspf=s; pct=100"']
    assert_eq("parse_dmarc multi-chunk p=reject -> PASS", parse_dmarc(strict_dmarc).status, "PASS")
    assert_eq("parse_dmarc p=quarantine -> WARN", parse_dmarc(['"v=DMARC1; p=quarantine; pct=100"']).status, "WARN")
    assert_eq("parse_dmarc p=none -> FAIL", parse_dmarc(['"v=DMARC1; p=none;"']).status, "FAIL")
    assert_eq("parse_dmarc missing -> FAIL", parse_dmarc([]).status, "FAIL")

    # 6. MX parser tests (Null MX PASS, active mail host PASS, missing WARN).
    assert_eq("parse_mx Null MX (0 .) -> PASS", parse_mx(["0 ."]).status, "PASS")
    assert_eq("parse_mx active mail host -> PASS", parse_mx(["10 mail.example.org."]).status, "PASS")
    assert_eq("parse_mx missing -> WARN", parse_mx([]).status, "WARN")

    # 7. HTTPS security header evaluator tests (hardened vs weak).
    good_headers = {
        "Strict-Transport-Security": "max-age=31536000; includeSubDomains; preload",
        "Content-Security-Policy": "default-src 'self'",
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "strict-origin-when-cross-origin",
    }
    good_res = {r.name: r.status for r in evaluate_security_headers(good_headers, 200)}
    assert_eq("evaluate_security_headers hardened -> all PASS", all(v == "PASS" for v in good_res.values()), True)

    weak_res = {r.name: r.status for r in evaluate_security_headers({"Strict-Transport-Security": "max-age=60"}, 200)}
    assert_eq("evaluate_security_headers short HSTS -> WARN", weak_res["HEADER_HSTS"], "WARN")
    assert_eq("evaluate_security_headers missing XCTO -> FAIL", weak_res["HEADER_XCTO"], "FAIL")

    # 8. Fallback DNS tool output parsers (host & nslookup).
    host_sample = 'example.org descriptive text "v=spf1 -all"\nexample.org mail is handled by 0 .\n'
    assert_eq("parse_host_output TXT", parse_host_output(host_sample, "TXT"), ['"v=spf1 -all"'])
    assert_eq("parse_host_output MX", parse_host_output(host_sample, "MX"), ["0 ."])

    nslookup_sample = 'example.org\ttext = "v=DMARC1; p=reject;"\nexample.org\tmail exchanger = 0 .\n'
    assert_eq("parse_nslookup_output TXT", parse_nslookup_output(nslookup_sample, "TXT"), ['"v=DMARC1; p=reject;"'])
    assert_eq("parse_nslookup_output MX", parse_nslookup_output(nslookup_sample, "MX"), ["0 ."])

    print(f"\n[SUMMARY] Self-test completed: {passed} passed, {failed} failed (offline, zero network calls).")
    return 0 if failed == 0 else 1


def print_report(domain: str, results: list[CheckResult], as_json: bool) -> None:
    """Render audit results in high-contrast terminal text or JSON format.

    Args:
        domain: Target domain name audited.
        results: List of CheckResult objects.
        as_json: When True, emit machine-readable JSON to stdout.
    """
    # Emit structured JSON for CI ingestion when `--json` is requested.
    if as_json:
        payload = {"domain": domain, "checks": [asdict(r) for r in results]}
        print(json.dumps(payload, indent=2))
        return

    # Otherwise render a high-contrast, well-spaced human-readable summary.
    print(f"=== Team Kiiplo NATO-Grade DNS & TLS Audit: {domain} ===\n")
    for item in results:
        print(f"[{item.status:4s}] {item.name:16s} | {item.summary}")
        for detail in item.details:
            print(f"       -> {detail}")
        print()

    # Tally PASS, WARN, and FAIL counts for quick executive triage.
    pass_cnt = sum(1 for r in results if r.status == "PASS")
    warn_cnt = sum(1 for r in results if r.status == "WARN")
    fail_cnt = sum(1 for r in results if r.status == "FAIL")
    print(f"Summary: {pass_cnt} PASS | {warn_cnt} WARN | {fail_cnt} FAIL")


def build_arg_parser() -> argparse.ArgumentParser:
    """Construct the CLI argument parser for dns_security_check.py.

    Returns:
        Configured argparse.ArgumentParser instance.
    """
    parser = argparse.ArgumentParser(
        description="Team Kiiplo NATO-grade DNSSEC, CAA, SPF, DMARC, MX, and HTTPS header auditor.",
    )
    parser.add_argument(
        "domain",
        nargs="?",
        help="Target domain to audit (e.g., example.org). Omit when using --self-test.",
    )
    parser.add_argument(
        "--self-test",
        action="store_true",
        help="Run deterministic offline unit tests for all parsers with zero network calls.",
    )
    parser.add_argument(
        "--timeout",
        type=int,
        default=8,
        help="Per-query timeout in seconds for DNS and HTTPS probes (default: 8).",
    )
    parser.add_argument(
        "--json",
        action="store_true",
        help="Output live audit results as JSON.",
    )
    return parser


def main(argv: list[str] | None = None) -> int:
    """CLI entry point for Team Kiiplo DNS and HTTPS security verification.

    Args:
        argv: Optional argument vector override for programmatic invocation.

    Returns:
        Exit code 0 on pass (no FAIL findings), 1 on FAIL or invalid invocation.
    """
    # Parse CLI arguments and handle offline --self-test mode first.
    parser = build_arg_parser()
    args = parser.parse_args(argv)

    if args.self_test:
        return run_self_test()

    # Require a target domain whenever --self-test is not specified.
    if not args.domain:
        parser.print_usage(sys.stderr)
        print("Error: provide a <domain> to audit or pass --self-test.", file=sys.stderr)
        return 1

    # Strictly normalize and validate the domain before invoking DNS or HTTPS probes.
    try:
        domain = normalize_domain(args.domain)
    except ValueError as exc:
        print(f"[FAIL] {exc}", file=sys.stderr)
        return 1

    # Execute live DNS and HTTPS checks, print report, and exit non-zero on any FAIL.
    results = run_live_audit(domain, timeout=max(2, args.timeout))
    print_report(domain, results, as_json=args.json)

    has_fail = any(r.status == "FAIL" for r in results)
    return 1 if has_fail else 0


if __name__ == "__main__":
    raise SystemExit(main())
