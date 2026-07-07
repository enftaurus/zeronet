"""
core/security.py — Fernet-based symmetric encryption for OAuth token storage.
Tokens are encrypted immediately after receipt and never stored in plaintext.
"""

from cryptography.fernet import Fernet
from app.core.config import get_settings


def _get_fernet() -> Fernet:
    settings = get_settings()
    return Fernet(settings.token_encryption_key.encode())


def encrypt_token(plaintext: str) -> str:
    """Encrypt an OAuth token and return a UTF-8 string safe for DB storage."""
    return _get_fernet().encrypt(plaintext.encode()).decode()


def decrypt_token(ciphertext: str) -> str:
    """Decrypt a stored encrypted token back to its plaintext value."""
    return _get_fernet().decrypt(ciphertext.encode()).decode()
