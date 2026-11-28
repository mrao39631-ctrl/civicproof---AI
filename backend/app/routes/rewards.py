"""Citizen rewards & bill discount redemption routes (encrypted in users_private)."""

import json
import secrets
from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from app.core.config import get_settings
from app.core.crypto import EncryptionService
from app.core.errors import CONFLICT, VALIDATION_ERROR, ApiError
from app.core.security import CurrentUser, get_current_user
from app.core.supabase import select, select_one, update
from app.services.complaints import verification_info

router = APIRouter(prefix="/rewards", tags=["rewards"])

_USERS = "users_private"
_COMPLAINTS = "complaints"
_WALLET_PREFIX = "__wallet_v1__:"

BILL_CATEGORIES = {
    "electricity": "Electricity Bill (Bijli)",
    "water": "Water Bill (Paani)",
    "bus": "Bus / Metro Pass",
    "gas": "Gas / Municipal Tax",
}


class RedeemRequest(BaseModel):
    category: Literal["electricity", "water", "bus", "gas"]
    bill_number: str = Field(..., min_length=3, max_length=64)
    bill_amount: int = Field(..., ge=10, le=100000)
    redeem_amount: int = Field(..., ge=1, le=10000)


def _decode_wallet(service: EncryptionService, raw_enc: str | None) -> tuple[str | None, list[dict]]:
    if not raw_enc:
        return None, []
    try:
        plain = service.decrypt(raw_enc)
    except ValueError:
        return None, []
    if not plain:
        return None, []
    if plain.startswith(_WALLET_PREFIX):
        try:
            payload = json.loads(plain[len(_WALLET_PREFIX) :])
            if isinstance(payload, dict):
                return payload.get("name"), list(payload.get("redemptions") or [])
        except ValueError:
            return None, []
    return plain, []


def _encode_wallet(service: EncryptionService, name: str | None, redemptions: list[dict]) -> str:
    payload = {"name": name, "redemptions": redemptions[:50]}
    encrypted = service.encrypt(_WALLET_PREFIX + json.dumps(payload, separators=(",", ":")))
    assert encrypted is not None
    return encrypted


async def _wallet_state(user_id: str) -> tuple[dict, str | None, list[dict], EncryptionService]:
    service = EncryptionService(get_settings().encryption_key)
    user_row = await select_one(_USERS, columns="token_id,name_enc", filters={"id": f"eq.{user_id}"})
    if not user_row:
        raise ApiError(409, CONFLICT, "Finish setting up your account first.")

    token_id = str(user_row["token_id"])
    name, redemptions = _decode_wallet(service, user_row.get("name_enc"))

    rows = await select(
        _COMPLAINTS,
        columns="id,priority,status,gemini_result",
        filters={"token_id": f"eq.{token_id}"},
        limit=200,
    )
    total_earned = 0
    awaiting_confirmations = 0
    for row in rows:
        ver = verification_info(row)
        total_earned += ver["earned_reward"]
        if ver["confirmation_status"] == "awaiting_confirmation":
            awaiting_confirmations += 1

    total_redeemed = sum(int(item.get("redeem_amount") or 0) for item in redemptions)
    available_balance = max(0, total_earned - total_redeemed)

    wallet = {
        "token_id": token_id,
        "total_earned": total_earned,
        "total_redeemed": total_redeemed,
        "available_balance": available_balance,
        "awaiting_confirmations": awaiting_confirmations,
        "redemptions": redemptions,
    }
    return wallet, name, redemptions, service


@router.get("")
async def get_rewards(user: CurrentUser = Depends(get_current_user)) -> dict:
    wallet, _, _, _ = await _wallet_state(user.id)
    return wallet


@router.post("/redeem")
async def redeem_rewards(
    body: RedeemRequest,
    user: CurrentUser = Depends(get_current_user),
) -> dict:
    wallet, name, redemptions, service = await _wallet_state(user.id)
    available = wallet["available_balance"]
    if available <= 0:
        raise ApiError(422, VALIDATION_ERROR, "You have no reward balance yet. Confirm a completed report first.")
    if body.redeem_amount > available:
        raise ApiError(422, VALIDATION_ERROR, f"Only ₹{available} reward balance is available.")
    if body.redeem_amount > body.bill_amount:
        raise ApiError(422, VALIDATION_ERROR, "Redeem amount cannot exceed the bill amount.")

    bill_number = body.bill_number.strip()
    if len(bill_number) < 3:
        raise ApiError(422, VALIDATION_ERROR, "Enter a valid bill or pass number.")

    voucher_code = "RWD-" + "".join(secrets.choice("ABCDEFGHJKLMNPQRSTUVWXYZ23456789") for _ in range(8))
    now = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
    entry = {
        "id": voucher_code,
        "category": body.category,
        "category_label": BILL_CATEGORIES[body.category],
        "bill_number": bill_number,
        "bill_amount": body.bill_amount,
        "redeem_amount": body.redeem_amount,
        "final_payable": body.bill_amount - body.redeem_amount,
        "redeemed_at": now,
    }

    next_redemptions = [entry, *redemptions][:50]
    await update(
        _USERS,
        filters={"id": f"eq.{user.id}"},
        values={"name_enc": _encode_wallet(service, name, next_redemptions)},
    )

    updated_wallet = {
        **wallet,
        "total_redeemed": wallet["total_redeemed"] + body.redeem_amount,
        "available_balance": available - body.redeem_amount,
        "redemptions": next_redemptions,
    }
    return {"redemption": entry, "wallet": updated_wallet}
