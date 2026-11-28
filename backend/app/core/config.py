"""Application configuration. The only reader of environment variables."""

from functools import lru_cache

from pydantic import Field, ValidationError, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

# Values without which the API must never start. A blank string is not a value.
REQUIRED_SETTINGS = (
    "supabase_url",
    "supabase_service_role_key",
    "encryption_key",
    "admin_email",
    "cron_secret",
)


class Settings(BaseSettings):
    """Backend secrets and non-secret configuration (PRD §5.2).

    Every value comes from the environment. `backend/.env` is used locally and
    is never committed; on Vercel the same names are project variables.
    """

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    # Secrets — backend only.
    supabase_url: str
    supabase_service_role_key: str
    # Legacy HS256 projects only. Asymmetric projects (created after Oct 2025)
    # leave this empty and the API verifies tokens against the project's JWKS.
    supabase_jwt_secret: str = ""
    encryption_key: str
    admin_email: str
    cron_secret: str

    # CORS: exactly the two front-end origins (PRD §9).
    allowed_origins: str = "http://localhost:5173,http://localhost:5174"

    # Third-party credentials, injected in Phase 4 (optional so the skeleton boots).
    gemini_api_key: str | None = None
    gemini_model: str = "gemini-3-flash-preview"
    elevenlabs_api_key: str | None = None
    whatsapp_api_token: str | None = None
    whatsapp_phone_number_id: str | None = None
    # Approved Fast2SMS WhatsApp template that carries the alert text.
    whatsapp_message_id: str | None = None
    sms_api_key: str | None = None
    sms_sender_id: str | None = None
    email_api_key: str | None = None
    email_from: str | None = None

    # Non-secret configuration.
    environment: str = "production"
    signed_url_ttl_seconds: int = Field(default=600, ge=60, le=3600)
    overdue_after_days: int = Field(default=7, ge=1, le=60)

    @field_validator(*REQUIRED_SETTINGS)
    @classmethod
    def _required_not_blank(cls, value: str) -> str:
        """Reject empty or whitespace-only values for required settings."""
        value = value.strip()
        if not value:
            raise ValueError("must not be blank")
        return value

    @property
    def allowed_origins_list(self) -> list[str]:
        return [origin.strip() for origin in self.allowed_origins.split(",") if origin.strip()]

    @property
    def supabase_rest_url(self) -> str:
        return f"{self.supabase_url.rstrip('/')}/rest/v1"

    @property
    def supabase_storage_url(self) -> str:
        return f"{self.supabase_url.rstrip('/')}/storage/v1"

    @property
    def is_development(self) -> bool:
        return self.environment.lower() == "development"


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    try:
        return Settings()
    except ValidationError as exc:
        # Field names only: a validation message must never echo a secret value.
        fields = sorted({str(error["loc"][0]).upper() for error in exc.errors() if error["loc"]})
        raise RuntimeError(
            "Backend configuration is incomplete or invalid: "
            f"{', '.join(fields)}. Fill backend/.env (see backend/.env.example)."
        ) from None
