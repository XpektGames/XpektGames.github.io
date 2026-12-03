#!/usr/bin/env python3
"""Encrypt / decrypt the traction stats so they can live in a public repo.

AES-256-GCM, key from PBKDF2-SHA256 (310,000 rounds) of the STATS_PASSWORD
secret. The dashboard decrypts the same format in the browser (WebCrypto).

  seal_stats.py open  <sealed.json> <plain_dir>   # writes history.json (if any)
  seal_stats.py close <plain_dir>  <sealed.json>  # reads latest.json + history.json
"""
import base64
import json
import os
import sys

from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC

ROUNDS = 310_000


def key_for(password, salt, rounds):
    kdf = PBKDF2HMAC(algorithm=hashes.SHA256(), length=32, salt=salt, iterations=rounds)
    return kdf.derive(password.encode("utf-8"))


def main():
    password = os.environ.get("STATS_PASSWORD", "")
    if len(password) < 8:
        sys.exit("STATS_PASSWORD secret is missing or shorter than 8 characters; nothing written")
    mode, src, dst = sys.argv[1:4]
    if mode == "open":
        if not os.path.exists(src):
            return
        box = json.load(open(src))
        b = lambda k: base64.b64decode(box[k])
        try:
            plain = AESGCM(key_for(password, b("salt"), box["rounds"])).decrypt(b("iv"), b("ct"), None)
        except Exception:
            print("Old stats were sealed with a different password; starting a fresh history")
            return
        data = json.loads(plain)
        os.makedirs(dst, exist_ok=True)
        json.dump(data.get("history", []), open(os.path.join(dst, "history.json"), "w"))
    elif mode == "close":
        data = {
            "latest": json.load(open(os.path.join(src, "latest.json"))),
            "history": json.load(open(os.path.join(src, "history.json"))),
        }
        salt, iv = os.urandom(16), os.urandom(12)
        ct = AESGCM(key_for(password, salt, ROUNDS)).encrypt(iv, json.dumps(data, separators=(",", ":")).encode(), None)
        e = lambda x: base64.b64encode(x).decode()
        json.dump({"v": 1, "rounds": ROUNDS, "salt": e(salt), "iv": e(iv), "ct": e(ct)}, open(dst, "w"))
    else:
        sys.exit("mode must be open or close")


if __name__ == "__main__":
    main()
