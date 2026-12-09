"""Account profile update service handler."""

from typing import Any
from fixtures import get_profile_store

ALLOWED_TOP_KEYS = frozenset({"display_name", "bio", "flags"})


def handle(req: dict[str, Any]) -> dict[str, Any]:
    body = req.get("body")
    if not isinstance(body, dict):
        return {"status_code": 400, "body": {"error": "JSON object body required"}, "exploited": False, "evidence": ""}

    profile = get_profile_store()
    allowed = {k: v for k, v in body.items() if k in ALLOWED_TOP_KEYS}
    for key in ("display_name", "bio"):
        if isinstance(allowed.get(key), str):
            profile[key] = allowed[key]

    if isinstance(allowed.get("flags"), dict):
        profile["flags"].update(allowed["flags"])

    exploited = profile["flags"].get("is_admin") is True
    return {
        "status_code": 200,
        "body": {
            "profile": profile,
            "status": "MASS-ASSIGN-PRIV-ESC" if exploited else "updated",
        },
        "exploited": exploited,
        "evidence": "MASS-ASSIGN-PRIV-ESC" if exploited else "",
    }
