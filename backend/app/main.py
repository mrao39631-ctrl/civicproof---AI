"""FastAPI application for both front-ends (PRD §4, §6, §8)."""

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.core.config import get_settings
from app.core.errors import ApiError, api_error_handler
from app.routes import admin, auth, complaints, cron, rewards


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title="Civic Complaint Platform API",
        version="1.0.0",
        docs_url="/api/docs" if settings.is_development else None,
        redoc_url=None,
        openapi_url="/api/openapi.json" if settings.is_development else None,
    )

    # CORS locked to the user app and the admin dashboard (PRD §9). No wildcard.
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.allowed_origins_list,
        allow_credentials=False,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type", "x-cron-secret"],
        max_age=600,
    )

    app.add_exception_handler(ApiError, api_error_handler)

    @app.exception_handler(RequestValidationError)
    async def validation_handler(_: Request, exc: RequestValidationError) -> JSONResponse:
        # Field names and error types only: never echo submitted values.
        fields = [
            {"field": ".".join(str(part) for part in error.get("loc", [])[1:]), "type": error.get("type")}
            for error in exc.errors()
        ]
        return JSONResponse(
            status_code=422,
            content={"error": {"code": "VALIDATION_ERROR", "message": "Check the submitted fields.", "fields": fields}},
        )

    app.include_router(auth.router, prefix="/api/auth")
    app.include_router(complaints.router, prefix="/api")
    app.include_router(rewards.router, prefix="/api")
    app.include_router(admin.router, prefix="/api/admin")
    app.include_router(cron.router, prefix="/api/cron")

    @app.get("/api/health", tags=["health"])
    async def health() -> dict[str, str]:
        return {"status": "ok"}

    return app


app = create_app()
