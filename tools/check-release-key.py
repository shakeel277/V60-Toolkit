#!/usr/bin/env python3
"""Decode only owner-configured signing secrets, never log their contents."""
import base64
import os
from pathlib import Path
import re
import subprocess
import sys

EXPECTED = "677026d29cd9f87281d5fab727f9b1854632d472df56e59ee8d9e15da1d89d27"

def normalize(data):
    data = data.strip()
    if len(data) >= 2 and data[:1] == data[-1:] and data[:1] in (b"'", b'"'):
        data = data[1:-1]
    data = data.replace(b"\\r", b"").replace(b"\\n", b"").replace(b"\\t", b"")
    return b"".join(data.split())

def decode(data):
    data = normalize(data).replace(b"-", b"+").replace(b"_", b"/")
    if not data or len(data) > 128 * 1024 or not re.fullmatch(rb"[A-Za-z0-9+/]+={0,2}", data):
        return None
    if len(data) % 4 == 1:
        return None
    return base64.b64decode(data + b"=" * (-len(data) % 4), validate=True)

def main():
    if len(sys.argv) != 2:
        return "Expected a private temporary destination."
    secret, password = os.environ.get("KEYSTORE_B64", ""), os.environ.get("KEYSTORE_PASS", "")
    if not secret or not password:
        return "Signing secrets KEYSTORE_B64 / KEYSTORE_PASS are missing."
    dest = Path(sys.argv[1])
    raw = secret.encode()
    decoded = opened = False
    key_format = False
    for _ in range(4):
        try:
            raw = decode(raw)
        except (ValueError, TypeError):
            break
        if raw is None:
            break
        if len(raw) >= 500:
            decoded = True
            key_format |= raw[:4] in (bytes.fromhex("feedfeed"), bytes.fromhex("cececece")) or raw[:1] == b"0"
            dest.write_bytes(raw)
            # Use keytool itself as format authority, not only header bytes.
            result = subprocess.run(
                ["keytool", "-list", "-v", "-keystore", str(dest), "-storepass:env", "KEYSTORE_PASS"],
                stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                text=True, env={**os.environ, "LC_ALL": "C"}, timeout=30)
            if result.returncode == 0:
                opened = True
                entries = re.split(r"(?m)^Alias name:", result.stdout)
                for entry in entries:
                    if "PrivateKeyEntry" not in entry:
                        continue
                    match = re.search(r"(?m)^\s*SHA256:\s*([0-9a-fA-F:]+)", entry)
                    if match and match.group(1).replace(":", "").lower() == EXPECTED:
                        print("Original 5.6 private-key certificate matched. Final APK verification still required.")
                        return None
            dest.write_bytes(b"")
    if opened:
        return "Configured keystore opens, but no private-key entry matches the original 5.6 certificate."
    if key_format:
        return "Decoded key-like file could not be opened with KEYSTORE_PASS."
    if decoded:
        return "Secret decoded, but its contents are not an openable Java/PKCS12 keystore."
    return "KEYSTORE_B64 is invalid, incomplete, or too short to contain a keystore."

if __name__ == "__main__":
    try:
        failure = main()
    except (OSError, subprocess.TimeoutExpired):
        failure = "Unable to validate the configured signing key."
    if failure:
        sys.exit(failure)
