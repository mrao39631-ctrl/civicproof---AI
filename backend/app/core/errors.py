"""Typed API errors. Responses never contain personal data or internal detail."""

from fastapi import Request
from fastapi.responses import JSONResponse


class ApiError(Exception):
    """An error that is safe to return to a client."""

    def __init__(self, status_code: int, code: str, message: str) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.code = code
        self.message = message


class ServiceNotConfigured(ApiError):
    """A third-party integration has no credentials yet (Phase 4)."""

    def __init__(self, service: str) -> None:
        super().__init__(
            status_code=503,
            code="SERVICE_NOT_CONFIGURED",
            message=f"{service} is not configured on this deployment.",
        )


async def api_error_handler(_: Request, exc: ApiError) -> JSONResponse:
    return JSONResponse(
        status_code=exc.status_code,
        content={"error": {"code": exc.code, "message": exc.message}},
    )


# Stable error codes used across routes.
UNAUTHORIZED = "UNAUTHORIZED"
FORBIDDEN = "FORBIDDEN"
NOT_FOUND = "NOT_FOUND"
VALIDATION_ERROR = "VALIDATION_ERROR"
CONFLICT = "CONFLICT"
UPSTREAM_ERROR = "UPSTREAM_ERROR"
