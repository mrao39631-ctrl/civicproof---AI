"""Supabase JWT verification and the role guards (PRD §6, §8, §9).

Citizen and admin both authenticate through Supabase Auth. The backend never
trusts the client: it verifies the signature, the expiry and the audience of
every token, reads the email claim, and enforces the single-admin rule on the
server for every admin route.
"""

import secrets
import time
from dataclasses import dataclass, field
from typing import Any

import httpx
import jwt
from fastapi import Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.config import get_settings
from app.core.errors import FORBIDDEN, UNAUTHORIZED, UPSTREAM_ERROR, ApiError

_bearer = HTTPBearer(auto_error=False, description="Supabase access token")

# Supabase projects created after October 2025 sign access tokens with an
# asymmetric key (ES256/RS256) published at the project's JWKS endpoint.
# Legacy projects sign HS256 with SUPABASE_JWT_SECRET. Both are supported.
_ASYMMETRIC_ALGORITHMS = frozenset({"ES256", "RS256"})
_JWKS_TTL_SECONDS = 600.0
# Supabase stamps `iat` with its own clock. A client whose clock is a few
# seconds behind would otherwise be rejected as an immature token.
_JWT_LEEWAY_SECONDS = 60
_JWKS_TIMEOUT = httpx.Timeout(10.0, connect=5.0)
_jwks_cache: dict[str, Any] = {"url": "", "keys": {}, "expires_at": 0.0}


@dataclass(frozen=True)
class CurrentUser:
    """The verified identity behind a request."""

    id: str
    email: str | None
    role: str
    claims: dict[str, Any] = field(default_factory=dict, repr=False)


async def _jwks_keys(force: bool = False) -> dict[str, dict[str, Any]]:
    """Public signing keys, cached for ten minutes (Supabase rotates rarely)."""
    settings = get_settings()
    url = f"{settings.supabase_url.rstrip('/')}/auth/v1/.well-known/jwks.json"
    now = time.monotonic()
    if not force and _jwks_cache["url"] == url and _jwks_cache["expires_at"] > now:
        return _jwks_cache["keys"]

    try:
        async with httpx.AsyncClient(timeout=_JWKS_TIMEOUT) as client:
            response = await client.get(url)
    except httpx.HTTPError as exc:
        raise ApiError(503, UPSTREAM_ERROR, "Authentication is unavailable right now.") from exc

    if response.status_code >= 400:
        raise ApiError(503, UPSTREAM_ERROR, "Authentication is unavailable right now.")

    payload = response.json()
    keys: dict[str, dict[str, Any]] = {}
    for jwk in payload.get("keys", []) if isinstance(payload, dict) else []:
        if isinstance(jwk, dict) and jwk.get("kid"):
            keys[str(jwk["kid"])] = jwk

    _jwks_cache.update(url=url, keys=keys, expires_at=now + _JWKS_TTL_SECONDS)
    return keys


async def _asymmetric_key(token: str, algorithm: str) -> Any:
    """Resolve the public key for one token from the project's JWKS."""
    kid = jwt.get_unverified_header(token).get("kid")
    keys = await _jwks_keys()
    jwk = keys.get(str(kid)) if kid else None
    if jwk is None:
        jwk = (await _jwks_keys(force=True)).get(str(kid)) if kid else None
    if jwk is None:
        raise ApiError(401, UNAUTHORIZED, "Invalid session token.")
    try:
        return jwt.PyJWK(jwk, algorithm=algorithm).key
    except jwt.PyJWTError as exc:
        raise ApiError(401, UNAUTHORIZED, "Invalid session token.") from exc


async def _decode(token: str) -> dict[str, Any]:
    settings = get_settings()
    try:
        algorithm = str(jwt.get_unverified_header(token).get("alg") or "")
    except jwt.PyJWTError as exc:
        raise ApiError(401, UNAUTHORIZED, "Invalid session token.") from exc

    if algorithm == "HS256" and settings.supabase_jwt_secret:
        key: Any = settings.supabase_jwt_secret
    elif algorithm in _ASYMMETRIC_ALGORITHMS:
        key = await _asymmetric_key(token, algorithm)
    else:
        # No shared secret configured and not an asymmetric token: reject rather
        # than fall back to an unverified claim set.
        raise ApiError(401, UNAUTHORIZED, "Invalid session token.")

    try:
        return jwt.decode(
            token,
            key,
            algorithms=[algorithm],
            audience="authenticated",
            leeway=_JWT_LEEWAY_SECONDS,
            options={"require": ["exp", "sub"]},
        )
    except jwt.ExpiredSignatureError as exc:
        raise ApiError(401, UNAUTHORIZED, "Your session has expired. Sign in again.") from exc
    except jwt.PyJWTError as exc:
        raise ApiError(401, UNAUTHORIZED, "Invalid session token.") from exc


async def get_current_user(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
) -> CurrentUser:
    """Verify the Supabase JWT on every non-cron request (PRD §9)."""
    if credentials is None or not credentials.credentials:
        raise ApiError(401, UNAUTHORIZED, "Authentication required.")

    claims = await _decode(credentials.credentials)
    subject = claims.get("sub")
    if not isinstance(subject, str) or not subject:
        raise ApiError(401, UNAUTHORIZED, "Invalid session token.")

    email = claims.get("email")
    role = claims.get("role") or "authenticated"
    user = CurrentUser(
        id=subject,
        email=email if isinstance(email, str) else None,
        role=str(role),
        claims=claims,
    )
    request.state.user = user
    return user


def is_admin_email(email: str | None) -> bool:
    """Single-admin rule (PRD §2, §9). Case/whitespace tolerant, no DB trust."""
    if not email:
        return False
    return email.strip().lower() == get_settings().admin_email.strip().lower()


async def require_admin(user: CurrentUser = Depends(get_current_user)) -> CurrentUser:
    """Admin guard applied server-side to every /api/admin/* route."""
    if user.role not in ("authenticated", "admin"):
        raise ApiError(403, FORBIDDEN, "Admin access is restricted.")
    if not is_admin_email(user.email):
        raise ApiError(403, FORBIDDEN, "This account is not authorised for the admin dashboard.")
    return user


async def require_cron_secret(request: Request) -> None:
    """CRON_SECRET guard for the single unauthenticated route (PRD §6.7, §9).

    Vercel Cron sends `Authorization: Bearer $CRON_SECRET`; an explicit
    `x-cron-secret` header is accepted for manual/protected runs.
    """
    expected = get_settings().cron_secret
    presented = request.headers.get("x-cron-secret") or ""
    authorization = request.headers.get("authorization") or ""
    if authorization.lower().startswith("bearer "):
        presented = authorization[7:].strip() or presented

    if not expected or not presented or not secrets.compare_digest(presented, expected):
        raise ApiError(401, UNAUTHORIZED, "Cron authorisation required.")
