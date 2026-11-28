"""POST /api/auth/init — issue or return the citizen's token (PRD §6.1, §8)."""

import secrets

from fastapi import APIRouter, Depends

from app.core.config import get_settings
from app.core.crypto import EncryptionService
from app.core.errors import CONFLICT, ApiError
from app.core.security import CurrentUser, get_current_user
from app.core.supabase import insert, select_one, update
from app.models.schemas import AuthInitRequest, AuthInitResponse

router = APIRouter(tags=["auth"])

# No 0/O/1/I: the token is read aloud and typed by people.
_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
_TOKEN_LENGTH = 8
_USERS_TABLE = "users_private"


def generate_token() -> str:
    return "USR-" + "".join(secrets.choice(_ALPHABET) for _ in range(_TOKEN_LENGTH))


def _encrypt_identity(service: EncryptionService, body: AuthInitRequest | None) -> dict[str, str]:
    if body is None:
        return {}
    encrypted: dict[str, str] = {}
    if (phone := service.encrypt(body.phone)) is not None:
        encrypted["phone_enc"] = phone
    if (email := service.encrypt(body.email)) is not None:
        encrypted["email_enc"] = email
    if (name := service.encrypt(body.name)) is not None:
        encrypted["name_enc"] = name
    return encrypted


@router.post("/init", response_model=AuthInitResponse)
async def init_identity(
    body: AuthInitRequest | None = None,
    user: CurrentUser = Depends(get_current_user),
) -> AuthInitResponse:
    """Create (first login) or return the user's token, storing identity encrypted.

    Idempotent. Retries on a unique-token collision, and re-reads on a race
    where a parallel first login already inserted the row.
    """
    service = EncryptionService(get_settings().encryption_key)
    identity = _encrypt_identity(service, body)

    existing = await select_one(_USERS_TABLE, columns="token_id", filters={"id": f"eq.{user.id}"})
    if existing:
        if identity:
            await update(_USERS_TABLE, filters={"id": f"eq.{user.id}"}, values=identity)
        return AuthInitResponse(token_id=existing["token_id"], created=False)

    for _ in range(5):
        token = generate_token()
        try:
            created = await insert(
                _USERS_TABLE,
                {"id": user.id, "token_id": token, **identity},
            )
        except ApiError:
            # Either the id already exists (parallel init) or the token collided.
            raced = await select_one(_USERS_TABLE, columns="token_id", filters={"id": f"eq.{user.id}"})
            if raced:
                return AuthInitResponse(token_id=raced["token_id"], created=False)
            continue

        if created:
            return AuthInitResponse(token_id=created["token_id"], created=True)


    raise ApiError(409, CONFLICT, "Could not create a token. Try again.")
