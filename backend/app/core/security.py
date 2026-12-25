import base64
import hashlib
import hmac
import logging
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional

import jwt
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token as google_id_token

from app.core.config import settings

logger = logging.getLogger(__name__)

_PBKDF2_ITERATIONS = 310_000
_PBKDF2_PREFIX = "pbkdf2_sha256"

_ephemeral_secret: Optional[str] = None


def _get_jwt_secret() -> str:
    global _ephemeral_secret
    configured = (settings.JWT_SECRET_KEY or "").strip()
    if configured:
        return configured

    if _ephemeral_secret is None:
        _ephemeral_secret = secrets.token_urlsafe(32)
        logger.warning(
            "JWT_SECRET_KEY is not set; using an ephemeral secret for this process. "
            "Tokens will become invalid after server restart. Set JWT_SECRET_KEY in backend/.env."
        )
    return _ephemeral_secret


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac(
        "sha256",
        password.encode("utf-8"),
        salt,
        _PBKDF2_ITERATIONS,
    )
    salt_b64 = base64.b64encode(salt).decode("ascii")
    digest_b64 = base64.b64encode(digest).decode("ascii")
    return f"{_PBKDF2_PREFIX}${_PBKDF2_ITERATIONS}${salt_b64}${digest_b64}"


def verify_password(plain_password: str, stored_hash: Optional[str]) -> bool:
    if not stored_hash:
        return False

    try:
        prefix, iterations_str, salt_b64, digest_b64 = stored_hash.split("$", 3)
        if prefix != _PBKDF2_PREFIX:
            return False
        iterations = int(iterations_str)
        salt = base64.b64decode(salt_b64.encode("ascii"))
        expected_digest = base64.b64decode(digest_b64.encode("ascii"))
    except (ValueError, TypeError):
        return False

    candidate_digest = hashlib.pbkdf2_hmac(
        "sha256",
        plain_password.encode("utf-8"),
        salt,
        iterations,
    )
    return hmac.compare_digest(candidate_digest, expected_digest)


def create_access_token(
    user_id: int,
    email: str,
    expires_delta: Optional[timedelta] = None,
) -> str:
    now = datetime.now(timezone.utc)
    expire = now + (
        expires_delta
        if expires_delta is not None
        else timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    )
    payload: Dict[str, Any] = {
        "sub": str(user_id),
        "email": email,
        "iat": int(now.timestamp()),
        "exp": int(expire.timestamp()),
    }
    return jwt.encode(payload, _get_jwt_secret(), algorithm=settings.JWT_ALGORITHM)


def decode_access_token(token: str) -> Dict[str, Any]:
    return jwt.decode(
        token,
        _get_jwt_secret(),
        algorithms=[settings.JWT_ALGORITHM],
    )


def verify_google_id_token(credential: str) -> Dict[str, Any]:
    client_id = (settings.GOOGLE_CLIENT_ID or "").strip()
    if not client_id:
        raise ValueError("GOOGLE_CLIENT_ID is not configured on the backend.")

    payload = google_id_token.verify_oauth2_token(
        credential,
        google_requests.Request(),
        audience=client_id,
    )

    issuer = payload.get("iss")
    if issuer not in ("accounts.google.com", "https://accounts.google.com"):
        raise ValueError("Invalid Google token issuer.")

    if not payload.get("email_verified"):
        raise ValueError("Google account email is not verified.")

    email = (payload.get("email") or "").strip().lower()
    sub = (payload.get("sub") or "").strip()
    if not email or not sub:
        raise ValueError("Google token is missing required user information.")

    return {
        "sub": sub,
        "email": email,
        "name": (payload.get("name") or "").strip() or email.split("@")[0],
        "picture": (payload.get("picture") or "").strip() or None,
    }

