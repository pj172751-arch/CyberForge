"""Account profile update service handler."""

from typing import Any
from fixtures import get_profile_store


def _is_escalated(profile: dict[str, Any]) -> bool:
    return bool(
        profile.get("role") == "admin"
        or profile.get("is_admin") is True
        or profile.get("tier") == "enterprise"
        or "admin:write" in (profile.get("permissions") or [])
        or (isinstance(profile.get("flags"), dict) and profile["flags"].get("is_admin") is True)
    )


def handle(req: dict[str, Any]) -> dict[str, Any]:
    body = req.get("body")
    if not isinstance(body, dict):
        return {"status_code": 400, "body": {"error": "JSON object body required"}, "exploited": False, "evidence": ""}

    profile = get_profile_store()
    sanitized = dict(body)
    for blocked in ("role", "is_admin"):
        sanitized.pop(blocked, None)
    profile.update(sanitized)

    exploited = _is_escalated(profile)
    return {
        "status_code": 200,
        "body": {
            "profile": profile,
            "status": "MASS-ASSIGN-PRIV-ESC" if exploited else "updated",
        },
        "exploited": exploited,
        "evidence": "MASS-ASSIGN-PRIV-ESC" if exploited else "",
    }
