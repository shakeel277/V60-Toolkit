#!/usr/bin/env python3
"""Fail closed unless the candidate can replace the currently distributed APK."""
import hashlib
import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def output(*args):
    return subprocess.check_output(args, text=True, stderr=subprocess.STDOUT)


def package_info(apk):
    badging = output("aapt", "dump", "badging", str(apk))
    package = re.search(r"^package: name='([^']+)' versionCode='([0-9]+)' versionName='([^']*)'", badging, re.M)
    if not package:
        raise ValueError(f"Cannot read package/version from {apk.name}")
    name, code, version = package.groups()
    return name, int(code), version


def signer_fingerprints(apk):
    result = output("apksigner", "verify", "--min-sdk-version", "28", "--print-certs", str(apk))
    fingerprints = re.findall(r"^Signer #\d+ certificate SHA-256 digest:\s*([0-9a-fA-F]{64})\s*$", result, re.M)
    if not fingerprints:
        raise ValueError(f"No verified signer fingerprint for {apk.name}")
    return sorted(f.lower() for f in fingerprints)


def verify(candidate):
    metadata = json.loads((ROOT / "toolkit/app.json").read_text())["update"]
    baseline = (ROOT / "toolkit" / metadata["file"]).resolve()
    if baseline.parent != (ROOT / "toolkit").resolve():
        raise ValueError("Invalid distributed APK path")
    if hashlib.sha256(baseline.read_bytes()).hexdigest() != metadata["sha256"].lower():
        raise ValueError("Published APK SHA-256 does not match update metadata")
    old_pkg, old_code, old_version = package_info(baseline)
    new_pkg, new_code, new_version = package_info(candidate)
    if old_pkg != "dev.lgv60.toolkit" or new_pkg != old_pkg:
        raise ValueError("APK package name does not match the current app")
    if old_code != metadata["code"] or old_version != metadata["version"]:
        raise ValueError("Published APK version does not match update metadata")
    if new_code <= old_code:
        raise ValueError(f"Candidate code {new_code} must exceed published code {old_code}")
    old_signers = signer_fingerprints(baseline)
    new_signers = signer_fingerprints(candidate)
    if new_signers != old_signers:
        raise ValueError("Candidate signing certificate differs from the published APK; refusing upload")
    print(f"Verified upgrade: {old_version} ({old_code}) -> {new_version} ({new_code})")
    print("Matching signing certificate(s): " + ", ".join(new_signers))


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("Usage: verify-update.py candidate.apk")
    try:
        verify(Path(sys.argv[1]).resolve())
    except (ValueError, OSError, KeyError, subprocess.CalledProcessError) as exc:
        sys.exit(f"Upgrade verification failed: {exc}")
