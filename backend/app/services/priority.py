"""Validation and priority rules (PRD §6.4, docs/OPEN-QUESTIONS.md #5).

PRD §6.4 defines the garbage rules: no issue → not registered, small → MEDIUM,
large → HIGH. Electrical/road/water rules were left open; the documented
default below keeps them identical (severity none → reject, medium → MEDIUM,
high → HIGH) so nothing is silently invented.
"""

from dataclasses import dataclass

CATEGORIES = ("sanitation", "electrical", "roads", "water")
FALLBACK_CONFIDENCE = 0.5


@dataclass(frozen=True)
class PriorityDecision:
    registered: bool
    priority: str | None
    needs_fallback: bool
    reason: str | None


def decide(*, issue_detected: bool, category: str, severity: str, confidence: float) -> PriorityDecision:
    """Apply the PRD priority rules to one Gemini result."""
    if severity == "minor":
        return PriorityDecision(
            registered=False,
            priority=None,
            needs_fallback=False,
            reason="Only minor litter (1–2 small pieces) was detected, so it was not marked as a complaint.",
        )

    if not issue_detected or severity == "none":
        return PriorityDecision(
            registered=False,
            priority=None,
            needs_fallback=False,
            reason="No civic issue was found in this photo, so the complaint was not registered.",
        )

    if category == "unknown" or confidence < FALLBACK_CONFIDENCE:
        return PriorityDecision(
            registered=False,
            priority=None,
            needs_fallback=True,
            reason="The photo could not be identified with confidence.",
        )

    if category not in CATEGORIES:
        return PriorityDecision(
            registered=False,
            priority=None,
            needs_fallback=False,
            reason="The reported issue is not handled by any municipal department.",
        )

    priority = "high" if severity == "high" else "medium"
    return PriorityDecision(registered=True, priority=priority, needs_fallback=False, reason=None)
