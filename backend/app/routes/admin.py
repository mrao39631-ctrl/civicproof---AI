"""Admin dashboard routes (PRD §6.6–§6.8, §8). Every route passes the guard."""

import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, File, Form, Query, UploadFile

from app.core.config import get_settings
from app.core.crypto import EncryptionService
from app.core.errors import CONFLICT, NOT_FOUND, VALIDATION_ERROR, ApiError
from app.core.security import CurrentUser, require_admin
from app.core.supabase import insert, select, select_one, update
from app.models.schemas import ALLOWED_IMAGE_TYPES, MAX_UPLOAD_BYTES
from app.services import notifications, storage
from app.services.complaints import (
    admin_detail,
    admin_row,
    overdue_cutoff,
    reference,
    summary_from_rows,
)

router = APIRouter(tags=["admin"], dependencies=[Depends(require_admin)])

_COMPLAINTS = "complaints"
_DEPARTMENTS = "departments"
_USERS = "users_private"
_NOTIFICATIONS = "notification_log"

_PRIORITIES = ("medium", "high")
_STATUSES = ("analysing", "pending", "overdue", "completed")


async def _departments() -> list[dict]:
    return await select(_DEPARTMENTS, columns="id,slug,name", order="id.asc")


def _require_uuid(value: str) -> str:
    try:
        uuid.UUID(value)
    except ValueError as exc:
        raise ApiError(404, NOT_FOUND, "Complaint not found.") from exc
    return value


@router.get("/complaints")
async def list_complaints(
    department: str | None = Query(default=None, description="Department slug"),
    status: str | None = Query(default=None),
    priority: str | None = Query(default=None),
    sort: str = Query(default="days_desc", pattern="^(days_desc|days_asc)$"),
    _: CurrentUser = Depends(require_admin),
) -> dict:
    """Complaint list with the PRD §8 filters, plus the Overview summary.

    Overdue is derived: `status=overdue` selects pending rows past the cutoff,
    `status=pending` excludes them, so both filter chips match the status chip.
    """
    settings = get_settings()
    departments = await _departments()
    by_id = {dept["id"]: dept for dept in departments}

    filters: dict[str, str] = {}
    cutoff = overdue_cutoff(settings.overdue_after_days).isoformat()

    if department:
        match = next((dept for dept in departments if dept["slug"] == department), None)
        if not match:
            raise ApiError(404, NOT_FOUND, "Department not found.")
        filters["department_id"] = f"eq.{match['id']}"

    if priority:
        if priority not in _PRIORITIES:
            raise ApiError(422, VALIDATION_ERROR, "priority must be medium or high.")
        filters["priority"] = f"eq.{priority}"

    if status and status != "all":
        if status not in _STATUSES:
            raise ApiError(422, VALIDATION_ERROR, "Unknown status filter.")
        if status == "overdue":
            filters["status"] = "eq.pending"
            filters["created_at"] = f"lte.{cutoff}"
        elif status == "pending":
            filters["status"] = "eq.pending"
            filters["created_at"] = f"gt.{cutoff}"
        else:
            filters["status"] = f"eq.{status}"

    order = "created_at.asc" if sort == "days_desc" else "created_at.desc"
    rows = await select(_COMPLAINTS, filters=filters or None, order=order, limit=500)

    photo_paths = [row.get("photo_path") or "" for row in rows]
    photo_urls = await storage.signed_urls(storage.COMPLAINT_PHOTOS, photo_paths)

    all_rows = await select(
        _COMPLAINTS, columns="id,department_id,priority,status,created_at,completed_at"
    )

    return {
        "complaints": [
            admin_row(
                row,
                department_name=(by_id.get(row.get("department_id")) or {}).get("name"),
                photo_url=photo_urls.get(row.get("photo_path") or ""),
                overdue_after_days=settings.overdue_after_days,
            )
            for row in rows
        ],
        "summary": summary_from_rows(all_rows, departments),
        "filters": {"department": department, "status": status, "priority": priority, "sort": sort},
    }


@router.get("/complaints/{complaint_id}")
async def get_complaint(
    complaint_id: str,
    _: CurrentUser = Depends(require_admin),
) -> dict:
    _require_uuid(complaint_id)
    settings = get_settings()

    row = await select_one(_COMPLAINTS, filters={"id": f"eq.{complaint_id}"})
    if not row:
        raise ApiError(404, NOT_FOUND, "Complaint not found.")

    department = await select_one(_DEPARTMENTS, columns="id,slug,name", filters={"id": f"eq.{row['department_id']}"})
    photos = await storage.signed_urls(storage.COMPLAINT_PHOTOS, [row.get("photo_path") or ""])
    proofs = await storage.signed_urls(
        storage.COMPLETION_PROOF, [row.get("completion_proof_path") or ""]
    )

    return admin_detail(
        row,
        department_name=(department or {}).get("name"),
        photo_url=photos.get(row.get("photo_path") or ""),
        proof_url=proofs.get(row.get("completion_proof_path") or ""),
        overdue_after_days=settings.overdue_after_days,
    )


@router.post("/complaints/{complaint_id}/complete")
async def complete_complaint(
    complaint_id: str,
    proof: UploadFile = File(...),
    note: str = Form(...),
    _: CurrentUser = Depends(require_admin),
) -> dict:
    """Store completion proof, complete the complaint, notify through the token.

    The contact details are decrypted here — inside the backend, in this one
    request — and are never returned (PRD §6.8, §9).
    """
    _require_uuid(complaint_id)

    note = (note or "").strip()
    if not note:
        raise ApiError(422, VALIDATION_ERROR, "A completion note is required.")

    content_type = (proof.content_type or "").split(";")[0].strip().lower()
    if content_type not in ALLOWED_IMAGE_TYPES:
        raise ApiError(422, VALIDATION_ERROR, "Completion proof must be a JPEG, PNG or WebP image.")
    data = await proof.read()
    if not data:
        raise ApiError(422, VALIDATION_ERROR, "The completion proof is empty.")
    if len(data) > MAX_UPLOAD_BYTES:
        raise ApiError(422, VALIDATION_ERROR, "The completion proof must be smaller than 10 MB.")

    row = await select_one(_COMPLAINTS, filters={"id": f"eq.{complaint_id}"})
    if not row:
        raise ApiError(404, NOT_FOUND, "Complaint not found.")
    if row.get("status") == "completed":
        raise ApiError(409, CONFLICT, "This complaint is already completed.")

    extension = {"image/png": "png", "image/webp": "webp"}.get(content_type, "jpg")
    proof_path = f"{complaint_id}/proof-{uuid.uuid4().hex[:6]}.{extension}"
    await storage.upload_object(storage.COMPLETION_PROOF, proof_path, data, content_type, upsert=True)

    completed_at = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
    gemini_result = dict(row.get("gemini_result") or {}) if isinstance(row.get("gemini_result"), dict) else {}
    gemini_result["verification"] = {
        "status": "awaiting_confirmation",
        "submitted_at": completed_at,
    }
    updated = await update(
        _COMPLAINTS,
        filters={"id": f"eq.{complaint_id}"},
        values={
            "status": "completed",
            "completed_at": completed_at,
            "completion_proof_path": proof_path,
            "completion_note": note,
            "gemini_result": gemini_result,
        },
    )
    if not updated:
        raise ApiError(409, CONFLICT, "This complaint could not be completed.")

    reference_code = reference(complaint_id)
    body = notifications.completion_message(reference_code, note)
    delivered = await _notify_citizen(
        complaint_id, row.get("token_id"), reference_code, body, note
    )

    return {
        "id": complaint_id,
        "reference": reference_code,
        "status": "completed",
        "completed_at": completed_at,
        "notifications": delivered,
    }


@router.get("/alerts")
async def list_alerts(_: CurrentUser = Depends(require_admin)) -> dict:
    """Overdue complaints grouped department-wise (PRD §6.7, §8)."""
    settings = get_settings()
    cutoff = overdue_cutoff(settings.overdue_after_days).isoformat()
    departments = await _departments()
    by_id = {dept["id"]: dept for dept in departments}

    rows = await select(
        _COMPLAINTS,
        filters={"status": "eq.pending", "created_at": f"lte.{cutoff}"},
        order="created_at.asc",
        limit=500,
    )
    photo_urls = await storage.signed_urls(
        storage.COMPLAINT_PHOTOS, [row.get("photo_path") or "" for row in rows]
    )

    groups: dict[int, dict] = {}
    for row in rows:
        department = by_id.get(row.get("department_id"))
        if not department:
            continue
        group = groups.setdefault(
            int(department["id"]),
            {
                "department": department["name"],
                "slug": department["slug"],
                "count": 0,
                "complaints": [],
            },
        )
        group["count"] += 1
        group["complaints"].append(
            admin_row(
                row,
                department_name=department["name"],
                photo_url=photo_urls.get(row.get("photo_path") or ""),
                overdue_after_days=settings.overdue_after_days,
            )
        )

    return {
        "overdue_total": len(rows),
        "departments": list(groups.values()),
    }


# ---------------------------------------------------------------------------
# Citizen notification (PRD §6.8) — decryption happens only here.
# ---------------------------------------------------------------------------


async def _notify_citizen(
    complaint_id: str,
    token_id: str | None,
    reference_code: str,
    body: str,
    note: str,
) -> list[dict]:
    if not token_id:
        return []

    identity = await select_one(
        _USERS,
        columns="phone_enc",
        filters={"token_id": f"eq.{token_id}"},
    )
    if not identity:
        return []

    try:
        service = EncryptionService(get_settings().encryption_key)
        phone = service.decrypt(identity.get("phone_enc"))
    except ValueError:
        phone = None

    if not phone:
        results = [
            {"channel": "whatsapp", "status": "failed", "detail": "No contact number on file."},
            {"channel": "voice", "status": "failed", "detail": "No contact number on file."},
        ]
    else:
        results = [
            await _deliver(
                "whatsapp",
                notifications.send_whatsapp,
                phone,
                body,
                [reference_code, note],
            ),
            await _deliver("voice", notifications.send_voice, phone, body),
        ]

    # The decrypted number goes out of scope here; it is never returned or logged.
    for result in results:
        await _log_delivery(complaint_id, "citizen", "completion", result)
    return results


async def _deliver(channel: str, sender, *args) -> dict:
    """Run one delivery adapter; a provider failure must never fail completion."""
    try:
        delivery = await sender(*args)
        return {"channel": delivery.channel, "status": delivery.status, "detail": delivery.detail}
    except ApiError as exc:
        return {"channel": channel, "status": "failed", "detail": exc.message}
    except Exception:  # noqa: BLE001 - provider isolation by design
        return {"channel": channel, "status": "failed", "detail": "Delivery failed."}


async def _log_delivery(complaint_id: str, recipient: str, kind: str, result: dict) -> None:
    """Write one notification_log row (PRD §6.7 step 5, §6.8 step 6)."""
    try:
        await insert(
            _NOTIFICATIONS,
            {
                "complaint_id": complaint_id,
                "recipient": recipient,
                "channel": result["channel"],
                "kind": kind,
                "status": result["status"],
            },
        )
    except ApiError:
        # Logging the outcome must not undo a completed complaint.
        return
