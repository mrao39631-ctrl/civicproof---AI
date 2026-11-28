"""Private storage: uploads and short-lived signed URLs (PRD §7, §9).

Both buckets are private and have no storage policies; the only way a browser
can read a file is a signed URL minted here, valid for
``SIGNED_URL_TTL_SECONDS`` (default 10 minutes).
"""

from urllib.parse import quote

import httpx

from app.core.config import get_settings
from app.core.errors import UPSTREAM_ERROR, ApiError
from app.core.supabase import _headers

COMPLAINT_PHOTOS = "complaint-photos"
COMPLETION_PROOF = "completion-proof"
BUCKETS = frozenset({COMPLAINT_PHOTOS, COMPLETION_PROOF})

_TIMEOUT = httpx.Timeout(30.0, connect=10.0)


def _storage_url(suffix: str) -> str:
    return f"{get_settings().supabase_storage_url}{suffix}"


def _assert_bucket(bucket: str) -> None:
    if bucket not in BUCKETS:
        raise ApiError(500, UPSTREAM_ERROR, "Unknown storage bucket.")


async def upload_object(
    bucket: str,
    path: str,
    data: bytes,
    content_type: str,
    *,
    upsert: bool = False,
) -> str:
    """Upload bytes to a private bucket and return the stored object path."""
    _assert_bucket(bucket)
    headers = _headers()
    headers.pop("Content-Type", None)
    headers["Content-Type"] = content_type or "application/octet-stream"
    headers["x-upsert"] = "true" if upsert else "false"
    headers["cache-control"] = "3600"

    try:
        async with httpx.AsyncClient(timeout=_TIMEOUT) as client:
            response = await client.post(
                _storage_url(f"/object/{bucket}/{quote(path)}"),
                content=data,
                headers=headers,
            )
    except httpx.HTTPError as exc:
        raise ApiError(502, UPSTREAM_ERROR, "The storage service is unavailable.") from exc

    if response.status_code >= 400:
        raise ApiError(502, UPSTREAM_ERROR, "The file could not be stored.")
    return path


async def signed_url(bucket: str, path: str | None, ttl_seconds: int | None = None) -> str | None:
    """Create one short-lived signed URL, or None when there is no object."""
    if not path:
        return None
    urls = await signed_urls(bucket, [path], ttl_seconds=ttl_seconds)
    return urls.get(path)


async def signed_urls(
    bucket: str,
    paths: list[str],
    ttl_seconds: int | None = None,
) -> dict[str, str]:
    """Batch-sign object paths. Missing/failed paths are simply absent."""
    _assert_bucket(bucket)
    wanted = [path for path in dict.fromkeys(paths) if path]
    if not wanted:
        return {}

    settings = get_settings()
    expires_in = ttl_seconds or settings.signed_url_ttl_seconds
    headers = _headers()

    try:
        async with httpx.AsyncClient(timeout=_TIMEOUT) as client:
            response = await client.post(
                _storage_url(f"/object/sign/{bucket}"),
                json={"expiresIn": expires_in, "paths": wanted},
                headers=headers,
            )
    except httpx.HTTPError as exc:
        raise ApiError(502, UPSTREAM_ERROR, "The storage service is unavailable.") from exc

    if response.status_code >= 400:
        raise ApiError(502, UPSTREAM_ERROR, "A file link could not be created.")

    payload = response.json()
    signed: dict[str, str] = {}
    for item in payload if isinstance(payload, list) else []:
        path = item.get("path")
        url = item.get("signedURL") or item.get("signedUrl")
        if path and url and not item.get("error"):
            signed[path] = f"{settings.supabase_storage_url}{url}"

    if not signed:
        # Older deployments only support single-object signing.
        for path in wanted:
            single = await _signed_url_single(bucket, path, expires_in)
            if single:
                signed[path] = single
    return signed


async def _signed_url_single(bucket: str, path: str, expires_in: int) -> str | None:
    settings = get_settings()
    try:
        async with httpx.AsyncClient(timeout=_TIMEOUT) as client:
            response = await client.post(
                _storage_url(f"/object/sign/{bucket}/{quote(path)}"),
                json={"expiresIn": expires_in},
                headers=_headers(),
            )
    except httpx.HTTPError:
        return None

    if response.status_code >= 400:
        return None
    url = response.json().get("signedURL")
    return f"{settings.supabase_storage_url}{url}" if url else None
