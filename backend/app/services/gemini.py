"""Gemini photo analysis — backend only (PRD §6.3, §9).

Returns the structured contract from PRD §6.3:
``issue_detected``, ``category``, ``severity``, ``summary``, ``confidence``.
Never called from a browser.
"""

import base64
import json
from dataclasses import dataclass
from typing import Any

import httpx

from app.core.config import get_settings
from app.core.errors import UPSTREAM_ERROR, ApiError, ServiceNotConfigured

_FALLBACK_MODELS = (
    "gemini-3-flash-preview",
    "gemini-3.1-flash-lite-preview",
    "gemini-3.5-flash-lite",
)
_ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
_TIMEOUT = httpx.Timeout(28.0, connect=10.0, write=28.0, read=28.0)

_ALLOWED_CATEGORIES = {"sanitation", "electrical", "roads", "water", "unknown"}
_ALLOWED_SEVERITIES = {"none", "minor", "medium", "high"}

_RESPONSE_SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "issue_detected": {"type": "boolean"},
        "category": {
            "type": "string",
            "enum": ["sanitation", "electrical", "roads", "water", "unknown"],
        },
        "severity": {"type": "string", "enum": ["none", "minor", "medium", "high"]},
        "summary": {"type": "string"},
        "confidence": {"type": "number"},
    },
    "required": ["issue_detected", "category", "severity", "summary", "confidence"],
}

_PROMPT = """You are the verification step of a municipal complaint system.
Look at the photo and decide whether it shows a real civic problem that a
municipal corporation must fix.

Categories:
- sanitation: garbage piles, overflowing bins, uncleaned public area, dead animal
- electrical: streetlight faults, exposed wires, damaged poles/transformers
- roads: potholes, broken footpaths, road damage or obstruction
- water: leaks, burst pipes, no supply, contaminated water
- unknown: the photo does not clearly show any of these

Severity rules (especially for garbage / sanitation):
- none: no real civic issue is visible (person, pet, indoor room, wall, or clean street) -> issue_detected=false, category="unknown"
- minor: negligible / tiny litter such as only 1 or 2 small wrappers, cups, leaves, or isolated pieces of trash that do NOT form a garbage pile or municipal problem -> MUST set issue_detected=false, severity="minor", category="sanitation" (do NOT mark as a complaint)
- medium: moderate amount of garbage (a noticeable cluster/small pile, scattered trash around a spot, or a partially overflowing bin) or a contained electrical/road/water issue -> issue_detected=true, severity="medium"
- high: large, severe, or hazardous problem (big garbage heap/dump, heavily overflowing dumpster, blocked drain/street with waste, exposed live wires, major pothole, burst water pipe) -> issue_detected=true, severity="high"

Base the answer only on what is visible. Reply with JSON only."""


@dataclass(frozen=True)
class GeminiResult:
    issue_detected: bool
    category: str
    severity: str
    summary: str
    confidence: float
    raw: dict[str, Any]

    def as_json(self) -> dict[str, Any]:
        return {
            "issue_detected": self.issue_detected,
            "category": self.category,
            "severity": self.severity,
            "summary": self.summary,
            "confidence": self.confidence,
        }


def is_configured() -> bool:
    return bool(get_settings().gemini_api_key)


async def analyze(
    *,
    image: bytes,
    content_type: str,
    latitude: float,
    longitude: float,
    captured_at: str,
    citizen_text: str | None = None,
) -> GeminiResult:
    """Send the photo (and optional citizen description) to Gemini."""
    settings = get_settings()
    if not settings.gemini_api_key:
        raise ServiceNotConfigured("Gemini photo analysis")

    context = (
        f"Photo captured at {captured_at} at latitude {latitude}, longitude {longitude}.\n"
    )
    if citizen_text:
        context += (
            "The citizen described the problem as: "
            f"\"{citizen_text.strip()[:500]}\". Use this to disambiguate, "
            "but reject it if the photo shows no real issue.\n"
        )

    body = {
        "contents": [
            {
                "role": "user",
                "parts": [
                    {"text": _PROMPT + "\n" + context},
                    {
                        "inline_data": {
                            "mime_type": content_type,
                            "data": base64.b64encode(image).decode("ascii"),
                        }
                    },
                ],
            }
        ],
        "generationConfig": {
            "temperature": 0.1,
            "responseMimeType": "application/json",
            "responseSchema": _RESPONSE_SCHEMA,
        },
    }

    models = list(dict.fromkeys([settings.gemini_model, *_FALLBACK_MODELS]))
    response: httpx.Response | None = None
    try:
        async with httpx.AsyncClient(timeout=_TIMEOUT) as client:
            for model in models:
                response = await client.post(
                    _ENDPOINT.format(model=model),
                    json=body,
                    headers={"x-goog-api-key": settings.gemini_api_key},
                )
                if response.status_code != 404:
                    break
    except httpx.HTTPError as exc:
        raise ApiError(502, UPSTREAM_ERROR, "Photo analysis is unavailable right now.") from exc

    if response is None or response.status_code >= 400:
        if response is not None and response.status_code in (401, 403):
            raise ApiError(502, UPSTREAM_ERROR, "Gemini API key was rejected. Check GEMINI_API_KEY.")
        if response is not None and response.status_code == 429:
            raise ApiError(429, "RATE_LIMITED", "Photo analysis rate limit reached. Wait a moment and try again.")
        raise ApiError(502, UPSTREAM_ERROR, "Photo analysis failed. Try again.")

    return _parse(response.json())


def _parse(payload: dict[str, Any]) -> GeminiResult:
    try:
        text = payload["candidates"][0]["content"]["parts"][0]["text"]
        data = json.loads(text)
    except (KeyError, IndexError, TypeError, json.JSONDecodeError) as exc:
        raise ApiError(502, UPSTREAM_ERROR, "Photo analysis returned an unusable result.") from exc

    category = str(data.get("category", "unknown")).lower()
    raw_severity = str(data.get("severity", "none")).lower()
    severity = {
        "moderate": "medium",
        "low": "minor",
        "negligible": "minor",
        "minimal": "minor",
    }.get(raw_severity, raw_severity)
    try:
        confidence = float(data.get("confidence", 0))
    except (TypeError, ValueError):
        confidence = 0.0

    normalized_severity = severity if severity in _ALLOWED_SEVERITIES else "none"
    issue_detected = bool(data.get("issue_detected", False))
    if normalized_severity in ("none", "minor"):
        issue_detected = False

    return GeminiResult(
        issue_detected=issue_detected,
        category=category if category in _ALLOWED_CATEGORIES else "unknown",
        severity=normalized_severity,
        summary=str(data.get("summary", ""))[:500],
        confidence=max(0.0, min(1.0, confidence)),
        raw=data,
    )
