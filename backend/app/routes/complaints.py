"""Citizen complaint routes (PRD §6.2–§6.5, §8) plus the two read endpoints
approved for the History screen (docs/OPEN-QUESTIONS.md #4).
"""

import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, File, Form, UploadFile
from pydantic import BaseModel, Field

from app.core.config import get_settings
from app.core.errors import CONFLICT, NOT_FOUND, VALIDATION_ERROR, ApiError
from app.core.security import CurrentUser, get_current_user
from app.core.supabase import insert, select, select_one, update
from app.models.schemas import ALLOWED_IMAGE_TYPES, INPUT_METHODS, MAX_UPLOAD_BYTES
from app.services import gemini, storage
from app.services.complaints import (
    citizen_detail,
    citizen_summary,
    parse_ts,
    reference,
    reward_for_priority,
    verification_info,
)
from app.services.priority import FALLBACK_CONFIDENCE, decide

router = APIRouter(prefix="/complaints", tags=["complaints"])

_COMPLAINTS = "complaints"
_USERS = "users_private"
_DEPARTMENTS = "departments"


# ---------------------------------------------------------------------------
# Input helpers
# ---------------------------------------------------------------------------


async def _read_image(upload: UploadFile, field: str) -> tuple[bytes, str]:
    content_type = (upload.content_type or "").split(";")[0].strip().lower()
    if content_type not in ALLOWED_IMAGE_TYPES:
        raise ApiError(422, VALIDATION_ERROR, f"{field} must be a JPEG, PNG or WebP image.")

    data = await upload.read()
    if not data:
        raise ApiError(422, VALIDATION_ERROR, f"{field} is empty.")
    if len(data) > MAX_UPLOAD_BYTES:
        raise ApiError(422, VALIDATION_ERROR, f"{field} must be smaller than 10 MB.")
    return data, content_type


def _validate_geo(latitude: float, longitude: float, altitude: float | None) -> None:
    if not -90 <= latitude <= 90:
        raise ApiError(422, VALIDATION_ERROR, "latitude is out of range.")
    if not -180 <= longitude <= 180:
        raise ApiError(422, VALIDATION_ERROR, "longitude is out of range.")
    if altitude is not None and not -500 <= altitude <= 9000:
        raise ApiError(422, VALIDATION_ERROR, "altitude is out of range.")


def _parse_captured_at(value: str) -> str:
    parsed = parse_ts(value)
    if parsed is None:
        raise ApiError(422, VALIDATION_ERROR, "captured_at must be an ISO-8601 timestamp.")
    return parsed.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


async def _token_for(user_id: str) -> str:
    row = await select_one(_USERS, columns="token_id", filters={"id": f"eq.{user_id}"})
    if not row:
        raise ApiError(409, CONFLICT, "Finish setting up your account first.")
    return str(row["token_id"])


async def _department_id_for(category: str) -> int:
    row = await select_one(_DEPARTMENTS, columns="id", filters={"slug": f"eq.{category}"})
    if not row:
        raise ApiError(500, "UPSTREAM_ERROR", "The department for this category is missing.")
    return int(row["id"])


def _extension_for(content_type: str) -> str:
    return {"image/png": "png", "image/webp": "webp", "image/heic": "heic", "image/heif": "heif"}.get(
        content_type, "jpg"
    )


# ---------------------------------------------------------------------------
# POST /api/complaints/analyze — Gemini check before registering (PRD §6.3)
# ---------------------------------------------------------------------------


@router.post("/analyze")
async def analyze_photo(
    photo: UploadFile = File(...),
    latitude: float = Form(...),
    longitude: float = Form(...),
    altitude: float | None = Form(default=None),
    captured_at: str = Form(...),
    description: str | None = Form(default=None),
    _: CurrentUser = Depends(get_current_user),
) -> dict:
    _validate_geo(latitude, longitude, altitude)
    captured = _parse_captured_at(captured_at)
    image, content_type = await _read_image(photo, "photo")

    result = await gemini.analyze(
        image=image,
        content_type=content_type,
        latitude=latitude,
        longitude=longitude,
        captured_at=captured,
        citizen_text=description,
    )
    decision = decide(
        issue_detected=result.issue_detected,
        category=result.category,
        severity=result.severity,
        confidence=result.confidence,
    )

    return {
        **result.as_json(),
        "needs_fallback": decision.needs_fallback,
        "reason": decision.reason,
    }


# ---------------------------------------------------------------------------
# POST /api/complaints — validate and register (PRD §6.4, §6.5)
# ---------------------------------------------------------------------------


@router.post("", status_code=201)
async def create_complaint(
    photo: UploadFile = File(...),
    latitude: float = Form(...),
    longitude: float = Form(...),
    altitude: float | None = Form(default=None),
    captured_at: str = Form(...),
    description: str | None = Form(default=None),
    input_method: str = Form(default="photo"),
    option: str | None = Form(default=None),
    user: CurrentUser = Depends(get_current_user),
) -> dict:
    if input_method not in INPUT_METHODS:
        raise ApiError(422, VALIDATION_ERROR, "input_method must be photo, voice or option.")

    _validate_geo(latitude, longitude, altitude)
    captured = _parse_captured_at(captured_at)
    image, content_type = await _read_image(photo, "photo")

    description_clean = (description or "").strip()
    option_clean = (option or "").strip()
    if option_clean and description_clean and option_clean.lower() != description_clean.lower():
        citizen_text: str | None = f"{option_clean} — {description_clean}"
    else:
        citizen_text = (description_clean or option_clean) or None

    if input_method == "option" and not citizen_text:
        raise ApiError(422, VALIDATION_ERROR, "Choose an option or describe the issue.")
    if input_method == "voice" and not citizen_text:
        raise ApiError(422, VALIDATION_ERROR, "Say what the problem is first.")

    # PRD §6.3: pass citizen description/fallback text whenever provided so
    # both Gemini analysis and the stored report include the citizen's notes.
    result = await gemini.analyze(
        image=image,
        content_type=content_type,
        latitude=latitude,
        longitude=longitude,
        captured_at=captured,
        citizen_text=citizen_text,
    )
    decision = decide(
        issue_detected=result.issue_detected,
        category=result.category,
        severity=result.severity,
        confidence=result.confidence,
    )

    if not decision.registered:
        still_uncertain = decision.needs_fallback or (
            result.category == "unknown" or result.confidence < FALLBACK_CONFIDENCE
        )
        base_reason = (
            decision.reason
            or "The issue could not be identified from the photo and your description."
        )
        reason = (
            f"{base_reason} ({result.summary})"
            if result.summary and result.severity in ("minor", "none")
            else base_reason
        )
        return {
            "registered": False,
            "needs_fallback": still_uncertain and citizen_text is None,
            "reason": reason,
        }

    token_id = await _token_for(user.id)
    department_id = await _department_id_for(result.category)
    complaint_id = str(uuid.uuid4())
    object_path = f"{complaint_id}/photo.{_extension_for(content_type)}"

    await storage.upload_object(
        storage.COMPLAINT_PHOTOS, object_path, image, content_type or "image/jpeg"
    )

    row = await insert(
        _COMPLAINTS,
        {
            "id": complaint_id,
            "token_id": token_id,
            "category": result.category,
            "department_id": department_id,
            "priority": decision.priority,
            "status": "pending",
            "description": citizen_text,
            "input_method": input_method,
            "photo_path": object_path,
            "latitude": latitude,
            "longitude": longitude,
            "altitude": altitude,
            "captured_at": captured,
            "gemini_result": result.as_json(),
        },
    )
    if not row:
        raise ApiError(502, "UPSTREAM_ERROR", "The complaint could not be saved.")

    return {
        "registered": True,
        "complaint": {
            "id": complaint_id,
            "reference": reference(complaint_id),
            "category": result.category,
            "priority": decision.priority,
            "status": "pending",
            "created_at": row.get("created_at"),
        },
    }


# ---------------------------------------------------------------------------
# GET /api/complaints — my complaints (History list, Home last card)
# ---------------------------------------------------------------------------


@router.get("")
async def list_my_complaints(user: CurrentUser = Depends(get_current_user)) -> dict:
    token_id = await _token_for(user.id)
    overdue_days = get_settings().overdue_after_days
    rows = await select(
        _COMPLAINTS,
        filters={"token_id": f"eq.{token_id}"},
        order="created_at.desc",
        limit=100,
    )
    photos = await storage.signed_urls(
        storage.COMPLAINT_PHOTOS, [row.get("photo_path") or "" for row in rows]
    )
    proofs = await storage.signed_urls(
        storage.COMPLETION_PROOF, [row.get("completion_proof_path") or "" for row in rows]
    )
    return {
        "complaints": [
            citizen_summary(
                row,
                overdue_days,
                photo_url=photos.get(row.get("photo_path") or ""),
                proof_url=proofs.get(row.get("completion_proof_path") or ""),
            )
            for row in rows
        ]
    }


# ---------------------------------------------------------------------------
# GET /api/complaints/{id} — my complaint detail
# ---------------------------------------------------------------------------


@router.get("/{complaint_id}")
async def get_my_complaint(
    complaint_id: str,
    user: CurrentUser = Depends(get_current_user),
) -> dict:
    try:
        uuid.UUID(complaint_id)
    except ValueError as exc:
        raise ApiError(404, NOT_FOUND, "Complaint not found.") from exc

    token_id = await _token_for(user.id)
    row = await select_one(
        _COMPLAINTS,
        filters={"id": f"eq.{complaint_id}", "token_id": f"eq.{token_id}"},
    )
    if not row:
        raise ApiError(404, NOT_FOUND, "Complaint not found.")

    urls = await storage.signed_urls(
        storage.COMPLAINT_PHOTOS, [row.get("photo_path") or ""]
    )
    proof_urls = await storage.signed_urls(
        storage.COMPLETION_PROOF, [row.get("completion_proof_path") or ""]
    )
    return citizen_detail(
        row,
        photo_url=urls.get(row.get("photo_path") or ""),
        proof_url=proof_urls.get(row.get("completion_proof_path") or ""),
        overdue_after_days=get_settings().overdue_after_days,
    )


class ConfirmWorkRequest(BaseModel):
    resolved: bool
    reason: str | None = Field(default=None, max_length=300)


@router.post("/{complaint_id}/confirm")
async def confirm_complaint_work(
    complaint_id: str,
    body: ConfirmWorkRequest,
    user: CurrentUser = Depends(get_current_user),
) -> dict:
    """Citizen confirms whether admin-submitted work resolved the issue.

    Confirmed work credits a reward; rejected work reopens the complaint back
    to pending for the department.
    """
    try:
        uuid.UUID(complaint_id)
    except ValueError as exc:
        raise ApiError(404, NOT_FOUND, "Complaint not found.") from exc

    token_id = await _token_for(user.id)
    row = await select_one(
        _COMPLAINTS,
        filters={"id": f"eq.{complaint_id}", "token_id": f"eq.{token_id}"},
    )
    if not row:
        raise ApiError(404, NOT_FOUND, "Complaint not found.")

    ver = verification_info(row)
    if row.get("status") != "completed":
        raise ApiError(409, CONFLICT, "This complaint is not awaiting confirmation yet.")
    if ver["confirmation_status"] == "confirmed":
        raise ApiError(409, CONFLICT, "You have already confirmed this complaint.")

    now = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
    gemini_result = dict(row.get("gemini_result") or {}) if isinstance(row.get("gemini_result"), dict) else {}

    if body.resolved:
        reward = reward_for_priority(row.get("priority"))
        gemini_result["verification"] = {
            **ver,
            "status": "confirmed",
            "confirmed_at": now,
            "reward_amount": reward,
        }
        updated = await update(
            _COMPLAINTS,
            filters={"id": f"eq.{complaint_id}"},
            values={"gemini_result": gemini_result},
        )
        if not updated:
            raise ApiError(502, "UPSTREAM_ERROR", "Could not save your confirmation.")
        return {
            "id": complaint_id,
            "reference": reference(complaint_id),
            "confirmation_status": "confirmed",
            "reward_earned": reward,
            "status": "completed",
        }

    reason = (body.reason or "").strip() or "Citizen reported the issue is still not resolved."
    gemini_result["verification"] = {
        "status": "rejected",
        "rejected_at": now,
        "rejection_reason": reason,
        "reward_amount": 0,
    }
    updated = await update(
        _COMPLAINTS,
        filters={"id": f"eq.{complaint_id}"},
        values={
            "status": "pending",
            "completed_at": None,
            "completion_proof_path": None,
            "completion_note": None,
            "gemini_result": gemini_result,
        },
    )
    if not updated:
        raise ApiError(502, "UPSTREAM_ERROR", "Could not reopen this complaint.")

    return {
        "id": complaint_id,
        "reference": reference(complaint_id),
        "confirmation_status": "rejected",
        "reward_earned": 0,
        "status": "pending",
    }
