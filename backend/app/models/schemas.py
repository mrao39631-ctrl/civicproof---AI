"""Request/response schemas and shared limits."""

from pydantic import BaseModel, Field

MAX_UPLOAD_BYTES = 10 * 1024 * 1024  # 10 MB per photo or proof image
ALLOWED_IMAGE_TYPES = frozenset(
    {"image/jpeg", "image/jpg", "image/png", "image/webp", "image/heic", "image/heif"}
)
INPUT_METHODS = ("photo", "voice", "option")


class AuthInitRequest(BaseModel):
    """Optional identity the backend encrypts into users_private (PRD §6.1).

    These values are write-only: they are never echoed back to any client.
    """

    phone: str | None = Field(default=None, max_length=32)
    email: str | None = Field(default=None, max_length=254)
    name: str | None = Field(default=None, max_length=120)


class AuthInitResponse(BaseModel):
    token_id: str
    created: bool
