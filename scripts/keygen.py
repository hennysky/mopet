#!/usr/bin/env python3
"""
SquishPet Author Offline License Keygen (Scheme A — 1 Machine = 1 Code, Zero Server!)

Usage:
  python3 scripts/keygen.py A7F2-9C4E

Keep the SECRET matching `LICENSE_SECRET` in `src-tauri/src/lib.rs`.
Change this secret to your own private passphrase before releasing commercial builds!
"""

import hashlib
import hmac
import sys

LICENSE_SECRET = b"SQUISHPET-ETHAN-2026-PRIVATE-SECRET-CHANGE-ME"


def normalize_device_code(raw: str) -> str:
    clean = "".join(ch for ch in raw.upper() if ch.isalnum())
    if len(clean) == 8:
        return f"{clean[:4]}-{clean[4:]}"
    return clean


def generate_activation_code(device_code: str) -> str:
    norm = normalize_device_code(device_code)
    digest = hmac.new(LICENSE_SECRET, norm.encode("utf-8"), hashlib.sha256).hexdigest().upper()
    return f"SP-{digest[:4]}-{digest[4:8]}"


def main():
    if len(sys.argv) < 2:
        print("用法: python3 scripts/keygen.py <买家8位设备码>")
        print("示例: python3 scripts/keygen.py A7F2-9C4E")
        sys.exit(1)

    for arg in sys.argv[1:]:
        norm = normalize_device_code(arg)
        key = generate_activation_code(norm)
        print(f"设备码: {norm}  ==>  激活码: {key}")


if __name__ == "__main__":
    main()
