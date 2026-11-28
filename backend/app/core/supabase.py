"""Minimal Supabase client for the service role (PostgREST + Storage).

Only the backend holds the service role key (PRD §4.1, §9). Every query uses
bound PostgREST parameters; no string interpolation of user input into SQL.
"""

from typing import Any

import httpx

from app.core.config import get_settings
from app.core.errors import UPSTREAM_ERROR, ApiError

_TIMEOUT = httpx.Timeout(15.0, connect=10.0)


def _headers() -> dict[str, str]:
    """Service-role headers for PostgREST and Storage.

    Legacy `service_role` keys are JWTs and also travel as the Bearer token.
    The newer `sb_secret_...` keys are not JWTs and must only go on `apikey`
    (Supabase docs: secret keys are rejected when verified as a JWT).
    """
    settings = get_settings()
    key = settings.supabase_service_role_key
    headers = {"apikey": key, "Content-Type": "application/json"}
    if key.startswith("eyJ"):
        headers["Authorization"] = f"Bearer {key}"
    return headers


async def request(
    method: str,
    path: str,
    *,
    params: dict[str, str] | None = None,
    json: Any | None = None,
    prefer: str | None = None,
    content: bytes | None = None,
    extra_headers: dict[str, str] | None = None,
) -> httpx.Response:
    """Call PostgREST and translate transport/provider failures to ApiError."""
    settings = get_settings()
    headers = _headers()
    if prefer:
        headers["Prefer"] = prefer
    if extra_headers:
        headers.update(extra_headers)

    try:
        async with httpx.AsyncClient(timeout=_TIMEOUT) as client:
            response = await client.request(
                method,
                f"{settings.supabase_rest_url}{path}",
                params=params,
                json=json,
                content=content,
                headers=headers,
            )
    except httpx.HTTPError as exc:
        raise ApiError(502, UPSTREAM_ERROR, "The data service is unavailable.") from exc

    if response.status_code >= 500:
        raise ApiError(502, UPSTREAM_ERROR, "The data service returned an error.")
    return response


def _raise_for_status(response: httpx.Response) -> None:
    if response.status_code < 400:
        return
    if response.status_code == 404:
        return
    raise ApiError(502, UPSTREAM_ERROR, "The data service rejected the request.")


async def select(
    table: str,
    *,
    columns: str = "*",
    filters: dict[str, str] | None = None,
    order: str | None = None,
    limit: int | None = None,
) -> list[dict[str, Any]]:
    """SELECT with PostgREST filters, e.g. ``{"status": "eq.pending"}``."""
    params: dict[str, str] = {"select": columns}
    if filters:
        params.update({key: value for key, value in filters.items()})
    if order:
        params["order"] = order
    if limit is not None:
        params["limit"] = str(limit)

    response = await request("GET", f"/{table}", params=params)
    _raise_for_status(response)
    if response.status_code == 404:
        return []
    payload = response.json()
    return payload if isinstance(payload, list) else []


async def select_one(
    table: str,
    *,
    columns: str = "*",
    filters: dict[str, str] | None = None,
) -> dict[str, Any] | None:
    rows = await select(table, columns=columns, filters=filters, limit=1)
    return rows[0] if rows else None


async def insert(
    table: str,
    row: dict[str, Any],
    *,
    on_conflict: str | None = None,
) -> dict[str, Any] | None:
    """INSERT and return the created row (None when nothing came back)."""
    params = {"on_conflict": on_conflict} if on_conflict else None
    prefer = "return=representation"
    if on_conflict:
        prefer += ",resolution=merge-duplicates"

    response = await request("POST", f"/{table}", params=params, json=row, prefer=prefer)
    _raise_for_status(response)
    payload = response.json() if response.content else []
    return payload[0] if isinstance(payload, list) and payload else None


async def update(
    table: str,
    *,
    filters: dict[str, str],
    values: dict[str, Any],
) -> list[dict[str, Any]]:
    """PATCH rows matched by filters and return them."""
    params = dict(filters)
    response = await request(
        "PATCH", f"/{table}", params=params, json=values, prefer="return=representation"
    )
    _raise_for_status(response)
    payload = response.json() if response.content else []
    return payload if isinstance(payload, list) else []


async def rpc(function: str, args: dict[str, Any]) -> Any:
    response = await request("POST", f"/rpc/{function}", json=args)
    _raise_for_status(response)
    return response.json() if response.content else None
