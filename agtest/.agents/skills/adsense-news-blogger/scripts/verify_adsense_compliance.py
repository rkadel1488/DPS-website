#!/usr/bin/env python3
"""
verify_adsense_compliance.py

Validates a Markdown blog post against Google AdSense policies,
SEO best practices, and anti-thin-content standards.
"""

import sys
import re
import os
import json
import argparse

PROHIBITED_OR_CLICKBAIT_PATTERNS = [
    r"\byou won't believe\b",
    r"\bshocking (truth|secret|video|revelation)\b",
    r"\bdoctors hate (this|him|her)\b",
    r"\bnumber \d+ will blow your mind\b",
    r"\bclick here before it's deleted\b",
    r"\bgory\b",
    r"\bblood bath\b",
    r"\bgraphic video\b",
    r"\bget rich quick\b",
    r"\b100% guaranteed return\b",
]

REQUIRED_FRONTMATTER_KEYS = [
    "title",
    "meta_description",
    "slug",
    "focus_keyword",
    "category",
]

def parse_markdown(filepath):
    with open(filepath, "r", encoding="utf-8") as f:
        content = f.read()

    frontmatter = {}
    body = content

    # Parse YAML frontmatter
    fm_match = re.match(r"^---\s*\n(.*?)\n---\s*\n(.*)$", content, re.DOTALL)
    if fm_match:
        fm_text = fm_match.group(1)
        body = fm_match.group(2)
        for line in fm_text.splitlines():
            if ":" in line:
                key, val = line.split(":", 1)
                frontmatter[key.strip()] = val.strip().strip('"\'')

    return frontmatter, body, content

def analyze_post(filepath):
    frontmatter, body, full_text = parse_markdown(filepath)
    words = re.findall(r"\b\w+\b", body)
    word_count = len(words)

    issues = []
    warnings = []
    checks_passed = []

    # 1. Frontmatter Validation
    missing_keys = [k for k in REQUIRED_FRONTMATTER_KEYS if k not in frontmatter or not frontmatter[k]]
    if missing_keys:
        issues.append(f"Missing required frontmatter keys: {', '.join(missing_keys)}")
    else:
        checks_passed.append("Frontmatter contains all essential SEO keys")

    # Meta description length
    meta_desc = frontmatter.get("meta_description", "")
    if meta_desc:
        if len(meta_desc) < 120 or len(meta_desc) > 170:
            warnings.append(f"Meta description length is {len(meta_desc)} chars (recommended: 140-160)")
        else:
            checks_passed.append("Meta description length is optimal")

    # 2. Thin Content Check
    if word_count < 600:
        issues.append(f"Article is too short ({word_count} words). Minimum for AdSense quality is 800+ words to prevent thin content penalties.")
    elif word_count < 800:
        warnings.append(f"Article word count is {word_count} words. 800-1200+ words recommended for authoritative news coverage.")
    else:
        checks_passed.append(f"Word count is healthy ({word_count} words)")

    # 3. Heading Structure
    h1_matches = re.findall(r"^#\s+(.+)$", body, re.MULTILINE)
    h2_matches = re.findall(r"^##\s+(.+)$", body, re.MULTILINE)
    if not h1_matches and "title" not in frontmatter:
        issues.append("No primary H1 title found.")
    elif len(h1_matches) > 1:
        warnings.append("Multiple H1 tags detected. Best practice is exactly one H1 per article.")
    else:
        checks_passed.append("H1 heading structure is valid")

    if len(h2_matches) < 3:
        warnings.append(f"Only {len(h2_matches)} H2 headings found. Recommend at least 3-4 H2 sections for scannability and ad layout.")
    else:
        checks_passed.append(f"Sufficient subheadings present ({len(h2_matches)} H2 sections)")

    # 4. Clickbait & Prohibited Language
    flagged_terms = []
    for pattern in PROHIBITED_OR_CLICKBAIT_PATTERNS:
        matches = re.findall(pattern, full_text, re.IGNORECASE)
        if matches:
            flagged_terms.append(pattern)
    if flagged_terms:
        issues.append(f"Flagged potential clickbait/policy risk patterns: {', '.join(flagged_terms)}")
    else:
        checks_passed.append("No prohibited clickbait or policy-violating trigger terms found")

    # 5. Ad Placement Marker Check
    ad_markers = re.findall(r"<!--\s*Ad Placement:.*-->", body, re.IGNORECASE)
    if not ad_markers:
        warnings.append("No in-article ad placement markers found (e.g. <!-- Ad Placement: In-Article Slot 1 -->)")
    else:
        checks_passed.append(f"Found {len(ad_markers)} properly formatted ad placement slot markers")

    # FAQ or Depth Check
    has_faq = bool(re.search(r"##\s*Frequently Asked Questions|##\s*FAQ", body, re.IGNORECASE))
    if has_faq:
        checks_passed.append("Includes FAQ section for enhanced snippet and user value")
    else:
        warnings.append("No FAQ section detected. Adding 2-3 FAQs helps search rankings and user engagement.")

    is_compliant = len(issues) == 0
    return {
        "file": filepath,
        "compliant": is_compliant,
        "word_count": word_count,
        "frontmatter": frontmatter,
        "passed_checks": checks_passed,
        "warnings": warnings,
        "issues": issues,
    }

def main():
    parser = argparse.ArgumentParser(description="Verify Markdown blog post for AdSense compliance.")
    parser.add_argument("file", help="Path to the markdown article file")
    parser.add_argument("--json", action="store_true", help="Output results in JSON format")
    args = parser.parse_args()

    if not os.path.isfile(args.file):
        print(f"Error: File '{args.file}' not found.", file=sys.stderr)
        sys.exit(1)

    result = analyze_post(args.file)

    if args.json:
        print(json.dumps(result, indent=2))
    else:
        status_str = "PASSED (AdSense Ready)" if result["compliant"] else "FAILED (Policy/Quality Issues Found)"
        print("=" * 60)
        print(f"AdSense Compliance Report: {os.path.basename(args.file)}")
        print(f"Status: {status_str}")
        print(f"Word Count: {result['word_count']}")
        print("=" * 60)

        if result["passed_checks"]:
            print("\n[Passed Checks]:")
            for c in result["passed_checks"]:
                print(f"  + {c}")

        if result["warnings"]:
            print("\n[Warnings / Optimization Suggestions]:")
            for w in result["warnings"]:
                print(f"  ! {w}")

        if result["issues"]:
            print("\n[Critical Issues to Resolve]:")
            for issue in result["issues"]:
                print(f"  x {issue}")

        print("=" * 60)

    sys.exit(0 if result["compliant"] else 1)

if __name__ == "__main__":
    main()
