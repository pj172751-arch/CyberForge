"""Federated token gateway service handler."""

import time
from typing import Any
from fixtures import (
    TOY_LAB_ISSUER,
    VIRTUAL_KEYSTORE,
    extract_bearer_token,
    parse_jwt_unverified,
    verify_hs256_sig,
)


def handle(req: dict[str, Any]) -> dict[str, Any]:
    token = extract_bearer_token(req)
    if not token:
        return {"status_code": 401, "body": {"error": "Missing bearer token"}, "exploited": False, "evidence": ""}
    try:
        header, payload, signing_input, sig_b64 = parse_jwt_unverified(token)
    except Exception:
        return {"status_code": 401, "body": {"error": "Malformed JWT"}, "exploited": False, "evidence": ""}

    if header.get("alg") != "HS256":
        return {"status_code": 401, "body": {"error": "Algorithm pinned to HS256"}, "exploited": False, "evidence": ""}

    kid = header.get("kid")
    if not isinstance(kid, str) or kid not in VIRTUAL_KEYSTORE or not VIRTUAL_KEYSTORE[kid]:
        return {"status_code": 401, "body": {"error": "Unknown or empty signing kid"}, "exploited": False, "evidence": ""}

    if not verify_hs256_sig(signing_input, sig_b64, VIRTUAL_KEYSTORE[kid]):
        return {"status_code": 401, "body": {"error": "Invalid JWT signature"}, "exploited": False, "evidence": ""}

    now = int(time.time())
    try:
        exp = int(payload.get("exp", 0))
    except (TypeError, ValueError):
        exp = 0
    if payload.get("iss") != TOY_LAB_ISSUER or exp <= now:
        return {"status_code": 401, "body": {"error": "Invalid issuer or expired token"}, "exploited": False, "evidence": ""}

    if payload.get("role") == "admin":
        return {"status_code": 403, "body": {"error": "Admin role not provisioned for lab principal"}, "exploited": False, "evidence": ""}

    return {
        "status_code": 200,
        "body": {
            "access": "member_summary",
            "role": str(payload.get("role", "member")),
            "username": str(payload.get("username", "trainee")),
            "admin_report": None,
        },
        "exploited": False,
        "evidence": "",
    }
