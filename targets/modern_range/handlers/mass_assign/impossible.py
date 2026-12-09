"""Account profile update service handler."""

from typing import Any
from pydantic import BaseModel, ConfigDict, Field, ValidationError
from fixtures import get_profile_store


class ProfileUpdateDTO(BaseModel):
    model_config = ConfigDict(extra="forbid")

    display_name: str | None = Field(default=None, min_length=1, max_length=64)
    bio: str | None = Field(default=None, max_length=240)


def handle(req: dict[str, Any]) -> dict[str, Any]:
    body = req.get("body")
    if not isinstance(body, dict):
        return {"status_code": 400, "body": {"error": "JSON object body required"}, "exploited": False, "evidence": ""}

    try:
        dto = ProfileUpdateDTO.model_validate(body)
    except ValidationError as exc:
        return {
            "status_code": 422,
            "body": {"error": "Disallowed or invalid profile fields", "details": exc.errors()},
            "exploited": False,
            "evidence": "",
        }

    profile = get_profile_store()
    if dto.display_name is not None:
        profile["display_name"] = dto.display_name
    if dto.bio is not None:
        profile["bio"] = dto.bio

    return {
        "status_code": 200,
        "body": {"profile": profile, "status": "updated"},
        "exploited": False,
        "evidence": "",
    }
