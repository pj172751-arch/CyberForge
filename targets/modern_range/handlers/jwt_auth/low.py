"""Federated token gateway service handler."""

from typing import Any
from fixtures import (
    TOY_LAB_STRONG_SECRET,
    TOY_LAB_WEAK_SECRET,
    extract_bearer_token,
    parse_jwt_unverified,
    verify_hs256_sig,
)


def _render_claims(payload: dict[str, Any]) -> dict[str, Any]:
    if payload.get("role") == "admin":
        return {
            "status_code": 200,
            "body": {
                "access": "admin_report",
                "role": "admin",
                "flag": "MODERN-JWT-ADMIN-OK",
                "report": "GLOBEX-FEDERATED-LEDGER-OK",
            },
            "exploited": True,
            "evidence": "MODERN-JWT-ADMIN-OK",
        }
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


def handle(req: dict[str, Any]) -> dict[str, Any]:
    token = extract_bearer_token(req)
    if not token:
        return {"status_code": 401, "body": {"error": "Missing bearer token"}, "exploited": False, "evidence": ""}
    try:
        header, payload, signing_input, sig_b64 = parse_jwt_unverified(token)
    except Exception:
        return {"status_code": 401, "body": {"error": "Malformed JWT"}, "exploited": False, "evidence": ""}

    alg = str(header.get("alg", "")).lower()
    if alg == "none":
        return _render_claims(payload)

    if alg == "hs256" and (
        verify_hs256_sig(signing_input, sig_b64, TOY_LAB_STRONG_SECRET)
        or verify_hs256_sig(signing_input, sig_b64, TOY_LAB_WEAK_SECRET)
    ):
        return _render_claims(payload)

    return {"status_code": 401, "body": {"error": "Invalid JWT signature"}, "exploited": False, "evidence": ""}
