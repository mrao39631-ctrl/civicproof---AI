"""Complaint presentation helpers: tokens, days pending, status, timeline.

These functions shape DB rows into API payloads. They are the only place that
decides what a citizen or an admin may see — and neither payload ever carries
personal data, because the complaints table holds none (PRD §9).
"""

from datetime import datetime, timedelta, timezone
from typing import Any

STATUS_LABELS = {
    "analysing": "Analysing",
    "pending": "Pending",
    "overdue": "Overdue",
    "completed": "Completed",
}


def reference(complaint_id: str) -> str:
    """Short display reference for one complaint, e.g. CMP-4F3K29QD."""
    compact = complaint_id.replace("-", "").upper()
    return f"CMP-{compact[:8]}"


def parse_ts(value: Any) -> datetime | None:
    if isinstance(value, datetime):
        return value if value.tzinfo else value.replace(tzinfo=timezone.utc)
    if not isinstance(value, str) or not value:
        return None
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return None
    return parsed if parsed.tzinfo else parsed.replace(tzinfo=timezone.utc)


def iso(value: Any) -> str | None:
    parsed = parse_ts(value)
    return parsed.astimezone(timezone.utc).isoformat().replace("+00:00", "Z") if parsed else None


def days_pending(created_at: Any, now: datetime | None = None) -> int:
    created = parse_ts(created_at)
    if created is None:
        return 0
    current = now or datetime.now(timezone.utc)
    return max(0, (current - created).days)


def overdue_cutoff(days: int, now: datetime | None = None) -> datetime:
    return (now or datetime.now(timezone.utc)) - timedelta(days=days)


def effective_status(row: dict[str, Any], overdue_after_days: int) -> str:
    """PRD §6.9: overdue is derived from pending + age, never stored."""
    status = str(row.get("status") or "pending")
    if status == "pending":
        created = parse_ts(row.get("created_at"))
        if created and created <= overdue_cutoff(overdue_after_days):
            return "overdue"
    return status


def is_overdue(row: dict[str, Any], overdue_after_days: int) -> bool:
    return effective_status(row, overdue_after_days) == "overdue"


def citizen_summary(
    row: dict[str, Any],
    overdue_after_days: int,
    photo_url: str | None = None,
) -> dict[str, Any]:
    status = effective_status(row, overdue_after_days)
    gemini = row.get("gemini_result") if isinstance(row.get("gemini_result"), dict) else {}
    return {
        "id": row.get("id"),
        "reference": reference(str(row.get("id", ""))),
        "category": row.get("category"),
        "priority": row.get("priority"),
        "status": status,
        "status_label": STATUS_LABELS.get(status, status),
        "description": row.get("description"),
        "ai_summary": gemini.get("summary"),
        "ai_confidence": gemini.get("confidence"),
        "latitude": row.get("latitude"),
        "longitude": row.get("longitude"),
        "captured_at": iso(row.get("captured_at")),
        "created_at": iso(row.get("created_at")),
        "completed_at": iso(row.get("completed_at")),
        "days_pending": days_pending(row.get("created_at")),
        "photo_url": photo_url,
    }


def citizen_detail(
    row: dict[str, Any],
    *,
    photo_url: str | None,
    proof_url: str | None,
    overdue_after_days: int,
) -> dict[str, Any]:
    payload = citizen_summary(row, overdue_after_days, photo_url=photo_url)
    payload.update(
        {
            "description": row.get("description"),
            "input_method": row.get("input_method"),
            "latitude": row.get("latitude"),
            "longitude": row.get("longitude"),
            "altitude": row.get("altitude"),
            "completion_note": row.get("completion_note"),
            "completion_proof_url": proof_url,
            "timeline": timeline(row, overdue_after_days=overdue_after_days),
        }
    )
    return payload


def admin_row(
    row: dict[str, Any],
    *,
    department_name: str | None,
    photo_url: str | None,
    overdue_after_days: int,
) -> dict[str, Any]:
    status = effective_status(row, overdue_after_days)
    return {
        "id": row.get("id"),
        "reference": reference(str(row.get("id", ""))),
        "token_id": row.get("token_id"),
        "category": row.get("category"),
        "department": department_name,
        "priority": row.get("priority"),
        "status": status,
        "status_label": STATUS_LABELS.get(status, status),
        "description": row.get("description"),
        "days_pending": days_pending(row.get("created_at")),
        "captured_at": iso(row.get("captured_at")),
        "created_at": iso(row.get("created_at")),
        "photo_url": photo_url,
        "alert_count": int(row.get("alert_count") or 0),
        "last_alert_at": iso(row.get("last_alert_at")),
    }


def admin_detail(
    row: dict[str, Any],
    *,
    department_name: str | None,
    photo_url: str | None,
    proof_url: str | None,
    overdue_after_days: int,
) -> dict[str, Any]:
    payload = admin_row(
        row,
        department_name=department_name,
        photo_url=photo_url,
        overdue_after_days=overdue_after_days,
    )
    payload.update(
        {
            "latitude": row.get("latitude"),
            "longitude": row.get("longitude"),
            "altitude": row.get("altitude"),
            "description": row.get("description"),
            "input_method": row.get("input_method"),
            "gemini_result": row.get("gemini_result"),
            "completed_at": iso(row.get("completed_at")),
            "completion_note": row.get("completion_note"),
            "completion_proof_url": proof_url,
            "timeline": timeline(row, overdue_after_days=overdue_after_days),
        }
    )
    return payload


def timeline(row: dict[str, Any], *, overdue_after_days: int) -> list[dict[str, Any]]:
    """Full event history derived from the row (PRD §8 detail: history)."""
    events: list[dict[str, Any]] = []
    created_at = iso(row.get("created_at"))

    if created_at:
        events.append({"kind": "received", "label": "Complaint received", "at": created_at})

    gemini = row.get("gemini_result") or {}
    if created_at and isinstance(gemini, dict) and gemini:
        summary = str(gemini.get("summary") or "").strip()
        events.append(
            {
                "kind": "analysed",
                "label": "AI verification passed",
                "at": created_at,
                "detail": summary or None,
                "confidence": gemini.get("confidence"),
            }
        )

    if created_at and str(row.get("status")) in ("pending", "completed"):
        events.append({"kind": "pending", "label": "Pending with the department", "at": created_at})

    alert_count = int(row.get("alert_count") or 0)
    last_alert = iso(row.get("last_alert_at"))
    if alert_count > 0 and last_alert:
        events.append(
            {
                "kind": "alert",
                "label": f"{alert_count} overdue alert(s) sent",
                "at": last_alert,
            }
        )

    completed_at = iso(row.get("completed_at"))
    if completed_at:
        events.append(
            {
                "kind": "completed",
                "label": "Completed by the Municipal Corporation",
                "at": completed_at,
                "detail": row.get("completion_note"),
            }
        )

    events.sort(key=lambda event: event["at"] or "")
    return events


def summary_from_rows(rows: list[dict[str, Any]], departments: list[dict[str, Any]]) -> dict[str, Any]:
    """Overview numbers: one card per department plus a total strip (PRD §6.6).

    Derived from the same complaint list the table uses, so both screens always
    agree. "Completed today" is measured in UTC (OPEN-QUESTIONS #15).
    """
    today = datetime.now(timezone.utc).date()
    by_slug: dict[str, dict[str, Any]] = {
        str(dept.get("slug")): {
            "slug": dept.get("slug"),
            "name": dept.get("name"),
            "received": 0,
            "pending": 0,
            "overdue": 0,
            "completed_today": 0,
        }
        for dept in departments
    }
    by_id: dict[Any, dict[str, Any]] = {dept.get("id"): by_slug[str(dept.get("slug"))] for dept in departments}
    totals = {"received": 0, "pending": 0, "overdue": 0, "completed_today": 0}

    for row in rows:
        bucket = by_id.get(row.get("department_id"))
        if bucket is None:
            continue
        status = str(row.get("status") or "pending")
        bucket["received"] += 1
        totals["received"] += 1

        if status == "pending":
            bucket["pending"] += 1
            totals["pending"] += 1
            if is_overdue(row, overdue_after_days=_overdue_days()):
                bucket["overdue"] += 1
                totals["overdue"] += 1

        if status == "completed":
            completed_at = parse_ts(row.get("completed_at"))
            if completed_at and completed_at.date() == today:
                bucket["completed_today"] += 1
                totals["completed_today"] += 1

    return {"total": totals, "departments": list(by_slug.values())}


def _overdue_days() -> int:
    from app.core.config import get_settings

    return get_settings().overdue_after_days
