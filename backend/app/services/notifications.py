"""Department alerts and citizen notifications (PRD §6.7, §6.8).

Providers (docs/OPEN-QUESTIONS.md #3): WhatsApp through Fast2SMS templates,
email through Resend. Each channel is a thin adapter that reports ``failed``
with a clear detail instead of raising when its credentials are absent, so one
missing provider never stops an alert run or a completion.
"""

from dataclasses import dataclass
from typing import Any

import httpx

from app.core.config import get_settings
from app.core.errors import ServiceNotConfigured
from app.services import elevenlabs

_TIMEOUT = httpx.Timeout(25.0, connect=10.0)

# Fast2SMS WhatsApp template API (docs.fast2sms.com/reference/send-template-message).
_WHATSAPP_ENDPOINT = "https://www.fast2sms.com/dev/whatsapp"
# Resend transactional email API.
_EMAIL_ENDPOINT = "https://api.resend.com/emails"


@dataclass(frozen=True)
class DeliveryResult:
    channel: str
    status: str  # queued | sent | failed
    detail: str


def _national(phone: str) -> str:
    """Fast2SMS expects 10 Indian digits; it strips a leading 91 for us."""
    digits = "".join(character for character in phone if character.isdigit())
    return digits[-10:] if len(digits) > 10 else digits


def _payload(response: httpx.Response) -> dict[str, Any]:
    try:
        body = response.json()
    except ValueError:
        return {}
    return body if isinstance(body, dict) else {}


def _template_value(value: str) -> str:
    """One template variable: single line, no pipe (the variable separator)."""
    return " ".join(value.split()).replace("|", "-")[:900]


async def send_whatsapp(
    to_phone: str, body: str, variables: list[str] | None = None
) -> DeliveryResult:
    """Send the approved completion template through Fast2SMS.

    The template (docs/WHATSAPP-TEMPLATE.md) has {{1}} = complaint reference
    and {{2}} = completion outcome, so callers pass those two values. Without
    them the whole body is sent as the single variable. A template must be
    approved in the Fast2SMS WhatsApp Manager and its Message ID set as
    WHATSAPP_MESSAGE_ID; without it nothing can be sent.
    """
    settings = get_settings()
    if not (settings.whatsapp_api_token and settings.whatsapp_message_id):
        return DeliveryResult("whatsapp", "failed", "WhatsApp provider not configured.")

    values = variables if variables else [body]
    payload: dict[str, Any] = {
        "message_id": settings.whatsapp_message_id,
        "numbers": _national(to_phone),
        # Template variables are pipe-separated, in {{1}}, {{2}} order.
        "variables_values": "|".join(_template_value(value) for value in values),
    }
    if settings.whatsapp_phone_number_id:
        payload["phone_number_id"] = settings.whatsapp_phone_number_id

    try:
        async with httpx.AsyncClient(timeout=_TIMEOUT) as client:
            response = await client.post(
                _WHATSAPP_ENDPOINT,
                json=payload,
                headers={"authorization": settings.whatsapp_api_token},
            )
    except httpx.HTTPError:
        return DeliveryResult("whatsapp", "failed", "WhatsApp provider is unreachable.")

    if response.status_code >= 400:
        return DeliveryResult("whatsapp", "failed", "WhatsApp provider rejected the message.")

    result = _payload(response)
    if result.get("return") is False or result.get("status") is False:
        return DeliveryResult("whatsapp", "failed", "WhatsApp provider rejected the message.")

    request_id = result.get("request_id")
    detail = "WhatsApp template accepted."
    if isinstance(request_id, str) and request_id:
        detail = f"WhatsApp template accepted ({request_id})."
    return DeliveryResult("whatsapp", "sent", detail)


async def send_sms(to_phone: str, body: str) -> DeliveryResult:
    settings = get_settings()
    if not (settings.sms_api_key and settings.sms_sender_id):
        return DeliveryResult("sms", "failed", "SMS provider not configured.")
    raise ServiceNotConfigured("SMS delivery")


async def send_email(to_email: str, subject: str, body: str) -> DeliveryResult:
    """Send one plain-text email through Resend."""
    settings = get_settings()
    if not (settings.email_api_key and settings.email_from):
        return DeliveryResult("email", "failed", "Email provider not configured.")

    try:
        async with httpx.AsyncClient(timeout=_TIMEOUT) as client:
            response = await client.post(
                _EMAIL_ENDPOINT,
                json={
                    "from": settings.email_from,
                    "to": [to_email],
                    "subject": subject,
                    "text": body,
                },
                headers={
                    "Authorization": f"Bearer {settings.email_api_key}",
                    "Content-Type": "application/json",
                },
            )
    except httpx.HTTPError:
        return DeliveryResult("email", "failed", "Email provider is unreachable.")

    if response.status_code >= 400:
        return DeliveryResult("email", "failed", "Email provider rejected the message.")

    message_id = _payload(response).get("id")
    detail = "Email accepted."
    if isinstance(message_id, str) and message_id:
        detail = f"Email accepted ({message_id})."
    return DeliveryResult("email", "sent", detail)


async def send_voice(to_phone: str, text: str) -> DeliveryResult:
    """Generate the voice message, then deliver it over the messaging channel."""
    if not elevenlabs.is_configured():
        return DeliveryResult("voice", "failed", "ElevenLabs not configured.")
    await elevenlabs.synthesize(text)
    # Delivering the rendered audio needs a public media URL (Fast2SMS media_url).
    return DeliveryResult("voice", "failed", "Voice delivery channel not configured.")


def completion_message(complaint_reference: str, completion_note: str) -> str:
    """The written and spoken outcome text (language: OPEN-QUESTIONS #9)."""
    return (
        f"Your complaint {complaint_reference} has been completed by the Municipal Corporation. "
        f"Outcome: {completion_note.strip()}"
    )
