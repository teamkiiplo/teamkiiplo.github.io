/*
 * PROGRAM / FILE: security/kiiplo_security.yar
 * PROGRAMMER:     Principal Security & DNS Architect / Adversarial Security Engineer — Team Kiiplo Volunteer Services & HR Division
 * LAST MODIFIED:  2026-12-08
 * PURPOSE:        Open-source YARA detection ruleset for the Team Kiiplo static website,
 *                 TypeScript sources (src/*.ts), and repository. Detects accidental
 *                 secrets/tokens, dangerous JavaScript/TypeScript DOM/XSS sinks,
 *                 unauthorized external script injections, browser cryptominer or
 *                 webshell indicators, external form/fetch exfiltration, accidental
 *                 localStorage/sessionStorage/cookie PII persistence, clickjacking/
 *                 embedded object injections, and TypeScript compiler safety bypasses.
 */

rule Kiiplo_Accidental_Secret_Or_Token
{
    meta:
        description = "Detects accidental GitHub tokens, AWS access keys, or PEM private keys"
        author = "Team Kiiplo Security & DNS Architecture"
        severity = "critical"
        version = "1.0"

    strings:
        $gh_classic_pat = /gh[pousr]_[A-Za-z0-9]{36}/
        $gh_fine_pat = /github_pat_[A-Za-z0-9_]{22,82}/
        $aws_access_key = /\bAKIA[0-9A-Z]{16}\b/
        $pem_private_key = /-----BEGIN (RSA |EC |DSA |OPENSSH )?PRIVATE KEY-----/

    condition:
        any of them
}

rule Kiiplo_Dangerous_JS_Sink_Or_Obfuscation
{
    meta:
        description = "Detects dangerous JavaScript/TypeScript execution sinks and DOM XSS injection points"
        author = "Team Kiiplo Security & DNS Architecture"
        severity = "high"
        version = "1.1"

    strings:
        $eval_call = /\beval\s*\(/
        $new_func = /\bnew\s+Function\s*\(/
        $doc_write = /\bdocument\.write(ln)?\s*\(/
        $inner_html = /\.innerHTML\b/
        $outer_html = /\.outerHTML\b/
        $insert_adj = /\.insertAdjacentHTML\s*\(/

    condition:
        any of them
}

rule Kiiplo_External_Script_Injection
{
    meta:
        description = "Detects unauthorized external http/https script tags in static HTML assets"
        author = "Team Kiiplo Security & DNS Architecture"
        severity = "high"
        version = "1.0"

    strings:
        $ext_script_dq = /<script\b[^>]{0,256}\bsrc\s*=\s*"https?:\/\// nocase
        $ext_script_sq = /<script\b[^>]{0,256}\bsrc\s*=\s*'https?:\/\// nocase

    condition:
        any of them
}

rule Kiiplo_Cryptominer_Or_WebShell_Indicators
{
    meta:
        description = "Detects known browser cryptominer and server-side webshell indicators"
        author = "Team Kiiplo Security & DNS Architecture"
        severity = "critical"
        version = "1.0"

    strings:
        $miner_coinhive = "CoinHive" nocase
        $miner_coinhive_js = "coinhive.min.js" nocase
        $miner_cryptonight = "cryptonight" nocase
        $miner_stratum = "stratum+tcp://" nocase
        $miner_webminer = "webminerpool" nocase
        $shell_c99 = "c99shell" nocase
        $shell_r57 = "r57shell" nocase
        $shell_passthru = "passthru(" nocase
        $shell_exec = "shell_exec(" nocase

    condition:
        any of them
}

rule Kiiplo_Form_Action_Exfiltration
{
    meta:
        description = "Detects unauthorized external form action or hardcoded http(s) fetch exfiltration in static site and TypeScript assets"
        author = "Team Kiiplo Adversarial Security Engineering"
        severity = "high"
        version = "1.1"

    strings:
        $form_action_dq = /<form\b[^>]{0,256}\baction\s*=\s*"https?:\/\// nocase
        $form_action_sq = /<form\b[^>]{0,256}\baction\s*=\s*'https?:\/\// nocase
        $fetch_ext_dq   = /\bfetch\s*\(\s*"https?:\/\// nocase
        $fetch_ext_sq   = /\bfetch\s*\(\s*'https?:\/\// nocase

    condition:
        any of them
}

rule Kiiplo_LocalStorage_PII_Persistence
{
    meta:
        description = "Detects accidental client-side persistence of PII (email, phone, contact, ssn, address) in web storage or cookies"
        author = "Team Kiiplo Adversarial Security Engineering"
        severity = "critical"
        version = "1.1"

    strings:
        $ls_pii     = /\blocalStorage\.setItem\s*\([^;\n]{0,160}(email|phone|contact|ssn|address)/ nocase
        $ss_pii     = /\bsessionStorage\.setItem\s*\([^;\n]{0,160}(email|phone|contact|ssn|address)/ nocase
        $cookie_pii = /\bdocument\.cookie\s*=[^;\n]{0,160}(email|phone|contact|ssn|address)/ nocase

    condition:
        any of them
}

rule Kiiplo_Clickjacking_Or_Embedded_Object
{
    meta:
        description = "Detects unauthorized iframe, object, or embed tag injection in static site assets"
        author = "Team Kiiplo Adversarial Security Engineering"
        severity = "high"
        version = "1.1"

    strings:
        $iframe_tag = /(^|[^A-Za-z0-9_])<iframe[\s>]/ nocase
        $object_tag = /(^|[^A-Za-z0-9_])<object[\s>]/ nocase
        $embed_tag  = /(^|[^A-Za-z0-9_])<embed[\s>]/ nocase

    condition:
        any of them
}

rule Kiiplo_TypeScript_Unsafe_Cast_Or_Bypass
{
    meta:
        description = "Detects TypeScript compiler safety bypasses (@ts-ignore, @ts-nocheck) or dangerouslySetInnerHTML sinks"
        author = "Team Kiiplo Adversarial Security Engineering"
        severity = "high"
        version = "1.2"

    strings:
        $ts_ignore = /@ts-ignore\b/ nocase
        $ts_nocheck = /@ts-nocheck\b/ nocase
        $dangerously_set_html = /\bdangerouslySetInnerHTML\b/

    condition:
        any of them
}
