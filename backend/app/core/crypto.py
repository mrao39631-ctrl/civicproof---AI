"""AES-256-GCM field encryption for citizen personal data (PRD §6.1, §9).

Format: ``v1.<urlsafe-base64(nonce | ciphertext | tag)>`` — 12-byte random
nonce per value, the version string bound as additional authenticated data.
The key lives only in the backend environment and is decrypted only in the
notification path.
"""

import base64
import binascii
import os

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

_VERSION = b"v1"
_PREFIX = "v1."
_NONCE_BYTES = 12
_KEY_BYTES = 32


def _parse_key(raw: str) -> bytes:
    value = (raw or "").strip()
    if not value:
        raise ValueError("ENCRYPTION_KEY is empty.")

    # base64 (44 chars for 32 bytes) or hex (64 chars).
    try:
        decoded = base64.b64decode(value, validate=True)
        if len(decoded) == _KEY_BYTES:
            return decoded
    except (binascii.Error, ValueError):
        pass

    try:
        decoded = bytes.fromhex(value)
        if len(decoded) == _KEY_BYTES:
            return decoded
    except ValueError:
        pass

    raise ValueError(
        "ENCRYPTION_KEY must be 32 bytes encoded as base64 or hex. "
        'Generate one with: python -c "import base64,os;print(base64.b64encode(os.urandom(32)).decode())"'
    )


class EncryptionService:
    """Encrypt/decrypt the identity columns of ``users_private``."""

    def __init__(self, key: str) -> None:
        self._aes = AESGCM(_parse_key(key))

    def encrypt(self, plaintext: str | None) -> str | None:
        if plaintext is None:
            return None
        value = plaintext.strip()
        if not value:
            return None
        nonce = os.urandom(_NONCE_BYTES)
        sealed = self._aes.encrypt(nonce, value.encode("utf-8"), _VERSION)
        return _PREFIX + base64.urlsafe_b64encode(nonce + sealed).decode("ascii")

    def decrypt(self, ciphertext: str | None) -> str | None:
        if not ciphertext:
            return None
        if not ciphertext.startswith(_PREFIX):
            raise ValueError("Unsupported ciphertext version.")
        raw = base64.urlsafe_b64decode(ciphertext[len(_PREFIX) :].encode("ascii"))
        nonce, sealed = raw[:_NONCE_BYTES], raw[_NONCE_BYTES:]
        try:
            return self._aes.decrypt(nonce, sealed, _VERSION).decode("utf-8")
        except InvalidTag as exc:
            raise ValueError("Ciphertext could not be authenticated.") from exc
