"""POST /api/cron/pending-alerts — the one-week rule (PRD §6.7, §8, §9).

Protected by CRON_SECRET, not by a Supabase JWT: it is the only such route.
Each run marks overdue complaints, alerts the department on all three channels
(dashboard row, email, SMS) and repeats every day until completion.
"""

from datetime import datetime, timezone

from fastapi import APIRouter, Depends

from app.core.config import get_settings
from app.core.errors import ApiError
from app.core.security import require_cron_secret
from app.core.supabase import insert, select, update
from app.services import notifications
from app.services.complaints import overdue_cutoff, reference

router = APIRouter(tags=["cron"], dependencies=[Depends(require_cron_secret)])

_COMPLAINTS = "complaints"
_DEPARTMENTS = "departments"
_NOTIFICATIONS = "notification_log"


@router.post("/pending-alerts")
async def pending_alerts() -> dict:
    settings = get_settings()
    cutoff = overdue_cutoff(settings.overdue_after_days).isoformat()

    departments = await select(
        _DEPARTMENTS, columns="id,slug,name,contact_email,contact_phone", order="id.asc"
    )
    by_id = {dept["id"]: dept for dept in departments}

    overdue = await select(
        _COMPLAINTS,
        columns="id,token_id,department_id,category,created_at,alert_count",
        filters={"status": "eq.pending", "created_at": f"lte.{cutoff}"},
        order="created_at.asc",
        limit=500,
    )

    now = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
    alerted = 0
    channels: dict[str, int] = {"dashboard": 0, "email": 0, "sms": 0}

    for complaint in overdue:
        complaint_id = str(complaint["id"])
        department = by_id.get(complaint.get("department_id"))
        if not department:
            continue

        reference_code = reference(complaint_id)
        days = max(0, (datetime.now(timezone.utc) - _parse(complaint["created_at"])).days)
        body = (
            f"Overdue complaint {reference_code} ({complaint.get('category')}) in "
            f"{department['name']} has been pending for {days} days. "
            "Open the admin dashboard to review it."
        )

        await update(
            _COMPLAINTS,
            filters={"id": f"eq.{complaint_id}"},
            values={
                "alert_count": int(complaint.get("alert_count") or 0) + 1,
                "last_alert_at": now,
            },
        )

        results = [
            {"channel": "dashboard", "status": "sent", "detail": "Dashboard alert recorded."},
            await _deliver(
                "email",
                notifications.send_email,
                department["contact_email"],
                f"Overdue complaint {reference_code}",
                body,
            ),
            await _deliver("sms", notifications.send_sms, department["contact_phone"], body),
        ]

        for result in results:
            await _log(complaint_id, "department", "pending_alert", result)
            if result["status"] == "sent":
                channels[result["channel"]] = channels.get(result["channel"], 0) + 1
        alerted += 1

    return {
        "checked": len(overdue),
        "alerted": alerted,
        "channels": channels,
        "ran_at": now,
    }


def _parse(value: str) -> datetime:
    from app.services.complaints import parse_ts

    parsed = parse_ts(value)
    return parsed or datetime.now(timezone.utc)


async def _deliver(channel: str, sender, *args) -> dict:
    try:
        delivery = await sender(*args)
        return {"channel": delivery.channel, "status": delivery.status, "detail": delivery.detail}
    except ApiError as exc:
        return {"channel": channel, "status": "failed", "detail": exc.message}
    except Exception:  # noqa: BLE001 - one channel must not stop the run
        return {"channel": channel, "status": "failed", "detail": "Delivery failed."}


async def _log(complaint_id: str, recipient: str, kind: str, result: dict) -> None:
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
        return
