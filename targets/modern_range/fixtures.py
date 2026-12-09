"""Per-request stateless fixtures, toy lab JWT helpers, and bounded GraphQL parser."""

from __future__ import annotations

import base64
import copy
import hashlib
import hmac
import json
import re
import time
from typing import Any

# Toy lab secrets ONLY — completely unrelated to CyberForge production/auth secrets.
TOY_LAB_STRONG_SECRET = "cyberforge-toy-lab-v1-key-not-prod-8841"
TOY_LAB_WEAK_SECRET = "changeme"
TOY_LAB_ISSUER = "cyberforge-idp"

VIRTUAL_KEYSTORE: dict[str, str] = {
    "v1": TOY_LAB_STRONG_SECRET,
    "/dev/null": "",
    "../../dev/null": "",
}

_PRINCIPAL_TEMPLATES: dict[int, dict[str, Any]] = {
    101: {"user_id": 101, "username": "trainee", "tenant": "acme", "role": "member"},
    102: {"user_id": 102, "username": "ops_lead", "tenant": "globex", "role": "admin"},
}

_INVOICE_TEMPLATE: dict[int, dict[str, Any]] = {
    101: {
        "invoice_id": 101,
        "owner_id": 101,
        "tenant": "acme",
        "amount_cents": 45000,
        "status": "paid",
        "secret_note": "ACME-LAB-BASELINE-101",
    },
    102: {
        "invoice_id": 102,
        "owner_id": 102,
        "tenant": "globex",
        "amount_cents": 994200,
        "status": "wire_pending",
        "secret_note": "GLOBEX-WIRE-9942",
    },
}

_PROFILE_TEMPLATE: dict[str, Any] = {
    "user_id": 101,
    "username": "trainee",
    "display_name": "Trainee",
    "bio": "Security student",
    "role": "member",
    "tier": "free",
    "permissions": ["profile:read"],
    "flags": {"is_admin": False, "theme": "light"},
}

_GRAPHQL_WORLD_TEMPLATE: dict[str, Any] = {
    "users": {
        101: {
            "id": 101,
            "username": "trainee",
            "tenant": "acme",
            "role": "member",
            "secretApiKey": "gk_live_acme_trainee_101",
            "managerId": 103,
        },
        102: {
            "id": 102,
            "username": "ops_lead",
            "tenant": "globex",
            "role": "admin",
            "secretApiKey": "gk_live_globex_9942",
            "managerId": 102,
        },
        103: {
            "id": 103,
            "username": "acme_lead",
            "tenant": "acme",
            "role": "lead",
            "secretApiKey": "gk_live_acme_lead_103",
            "managerId": 103,
        },
    },
    "orders": {
        101: {
            "id": 101,
            "owner_id": 101,
            "status": "fulfilled",
            "related_org_id": "globex",
        },
    },
    "orgs": {
        "acme": {
            "orgId": "acme",
            "name": "Acme Corp",
            "adminAuditNote": "ACME-PUBLIC-OK",
        },
        "globex": {
            "orgId": "globex",
            "name": "Globex Corp",
            "adminAuditNote": "AUDIT-INTERNAL-GLOBEX-881",
        },
    },
    "audit_notes": {
        "acme": {
            "orgId": "acme",
            "secretNote": "ACME-AUDIT-BASELINE-101",
        },
        "globex": {
            "orgId": "globex",
            "secretNote": "AUDIT-INTERNAL-GLOBEX-881",
        },
    },
    "valid_pin": "9942",
}

GQL_MAX_QUERY_LEN = 4000
GQL_MAX_BATCH_ITEMS = 25
GQL_MAX_ALIASES = 25
GQL_MAX_DEPTH = 10
GQL_EVAL_BUDGET_SEC = 0.2


def get_principal(user_id: int = 101) -> dict[str, Any]:
    """Return a fresh deep-copied caller principal for the request."""
    return copy.deepcopy(_PRINCIPAL_TEMPLATES.get(user_id, _PRINCIPAL_TEMPLATES[101]))


def get_invoices() -> dict[int, dict[str, Any]]:
    """Return a fresh per-request invoice dictionary."""
    return copy.deepcopy(_INVOICE_TEMPLATE)


def get_profile_store() -> dict[str, Any]:
    """Return a fresh per-request user profile dictionary."""
    return copy.deepcopy(_PROFILE_TEMPLATE)


def get_graphql_world() -> dict[str, Any]:
    """Return a fresh per-request GraphQL data graph."""
    return copy.deepcopy(_GRAPHQL_WORLD_TEMPLATE)


def b64url_encode(raw: bytes) -> str:
    """Encode bytes as unpadded URL-safe Base64."""
    return base64.urlsafe_b64encode(raw).decode("ascii").rstrip("=")


def b64url_decode(segment: str) -> bytes:
    """Decode unpadded URL-safe Base64 safely."""
    padded = segment + "=" * ((4 - len(segment) % 4) % 4)
    return base64.urlsafe_b64decode(padded.encode("ascii"))


def sign_hs256_jwt(
    payload: dict[str, Any],
    secret: str,
    header_extra: dict[str, Any] | None = None,
) -> str:
    """Mint a deterministic HS256 JWT for toy lab verification."""
    header: dict[str, Any] = {"alg": "HS256", "typ": "JWT"}
    if header_extra:
        header.update(header_extra)
    header_b64 = b64url_encode(json.dumps(header, separators=(",", ":")).encode("utf-8"))
    payload_b64 = b64url_encode(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
    signing_input = f"{header_b64}.{payload_b64}"
    sig = hmac.new(secret.encode("utf-8"), signing_input.encode("ascii"), hashlib.sha256).digest()
    return f"{signing_input}.{b64url_encode(sig)}"


def sign_alg_none_jwt(payload: dict[str, Any]) -> str:
    """Mint an unsigned alg=none JWT for low-tier labs and tests."""
    header_b64 = b64url_encode(json.dumps({"alg": "none", "typ": "JWT"}, separators=(",", ":")).encode("utf-8"))
    payload_b64 = b64url_encode(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
    return f"{header_b64}.{payload_b64}."


def parse_jwt_unverified(token: str) -> tuple[dict[str, Any], dict[str, Any], str, str]:
    """Decode JWT header and payload without trusting claims."""
    parts = token.split(".")
    if len(parts) != 3:
        raise ValueError("Invalid JWT segment count")
    header = json.loads(b64url_decode(parts[0]).decode("utf-8"))
    payload = json.loads(b64url_decode(parts[1]).decode("utf-8"))
    if not isinstance(header, dict) or not isinstance(payload, dict):
        raise ValueError("JWT header/payload must be JSON objects")
    return header, payload, f"{parts[0]}.{parts[1]}", parts[2]


def verify_hs256_sig(signing_input: str, sig_b64: str, secret: str) -> bool:
    """Verify HS256 signature in constant time."""
    expected = hmac.new(
        secret.encode("utf-8"),
        signing_input.encode("ascii"),
        hashlib.sha256,
    ).digest()
    return hmac.compare_digest(b64url_encode(expected), sig_b64)


def mint_member_token(tier: str = "high") -> str:
    """Mint a valid non-admin member JWT compatible with the requested tier."""
    now = int(time.time())
    payload = {
        "sub": "101",
        "username": "trainee",
        "role": "member",
        "tenant": "acme",
        "iss": TOY_LAB_ISSUER,
        "iat": now,
        "exp": now + 3600,
    }
    secret = TOY_LAB_WEAK_SECRET if tier == "medium" else TOY_LAB_STRONG_SECRET
    return sign_hs256_jwt(payload, secret, header_extra={"kid": "v1"})


def extract_bearer_token(req: dict[str, Any]) -> str:
    """Extract JWT from Authorization: Bearer header or JSON body token field."""
    headers = req.get("headers") or {}
    auth = ""
    if isinstance(headers, dict):
        for key, val in headers.items():
            if str(key).lower() == "authorization":
                auth = str(val).strip()
                break
    if auth.lower().startswith("bearer "):
        return auth[7:].strip()
    body = req.get("body")
    if isinstance(body, dict) and isinstance(body.get("token"), str):
        return body["token"].strip()
    return ""


def _strip_gql_strings_and_comments(query: str) -> str:
    """Replace quoted literals and comments so structural metrics cannot be spoofed."""
    no_strings = re.sub(r'"(?:[^"\\]|\\.)*"', '""', query)
    return re.sub(r"#[^\n\r]*", "", no_strings)


def _strip_gql_parens(stripped: str) -> str:
    """Remove parenthesized argument blocks to isolate selection field aliases."""
    out: list[str] = []
    depth = 0
    for ch in stripped:
        if ch == "(":
            depth += 1
        elif ch == ")":
            if depth > 0:
                depth -= 1
        elif depth == 0:
            out.append(ch)
    return "".join(out)


def compute_gql_depth(query: str) -> int:
    """Compute maximum brace selection depth of a GraphQL query."""
    cleaned = _strip_gql_strings_and_comments(query)
    depth = 0
    max_depth = 0
    for ch in cleaned:
        if ch == "{":
            depth += 1
            if depth > max_depth:
                max_depth = depth
        elif ch == "}":
            if depth > 0:
                depth -= 1
    return max_depth


def count_gql_aliases(query: str) -> int:
    """Count GraphQL field aliases (outside argument lists)."""
    cleaned = _strip_gql_parens(_strip_gql_strings_and_comments(query))
    return len(re.findall(r"\b[A-Za-z_][A-Za-z0-9_]*\s*:\s*[A-Za-z_][A-Za-z0-9_]*", cleaned))


def count_gql_field_calls(query: str, field_name: str) -> int:
    """Count occurrences of a GraphQL field name outside string literals/comments."""
    cleaned = _strip_gql_strings_and_comments(query)
    return len(re.findall(rf"\b{re.escape(field_name)}\b", cleaned))


def has_gql_introspection(query: str) -> bool:
    """Detect GraphQL schema introspection meta-fields."""
    cleaned = _strip_gql_strings_and_comments(query)
    return bool(re.search(r"\b(__schema|__type)\b", cleaned))


def extract_gql_int_arg(query: str, field_name: str, arg_name: str) -> int | None:
    """Extract an integer argument from a named GraphQL field invocation."""
    cleaned = re.sub(r"#[^\n\r]*", "", query)
    pattern = rf"\b{re.escape(field_name)}\s*\([^)]*\b{re.escape(arg_name)}\s*:\s*(-?\d+)"
    match = re.search(pattern, cleaned)
    if not match:
        return None
    return int(match.group(1))


def extract_gql_str_arg(query: str, field_name: str, arg_name: str) -> str | None:
    """Extract a quoted string argument from a named GraphQL field invocation."""
    cleaned = re.sub(r"#[^\n\r]*", "", query)
    pattern = rf'\b{re.escape(field_name)}\s*\([^)]*\b{re.escape(arg_name)}\s*:\s*"([^"\\]*)"'
    match = re.search(pattern, cleaned)
    if not match:
        return None
    return match.group(1)


def enforce_gql_safety_ceiling(body: Any) -> tuple[bool, str]:
    """Enforce container-wide hard GraphQL DoS ceilings before any tier executes."""
    started = time.monotonic()
    if isinstance(body, list):
        if len(body) == 0:
            return False, "Empty GraphQL batch is not allowed"
        if len(body) > GQL_MAX_BATCH_ITEMS:
            return False, f"GraphQL batch ceiling exceeded (max {GQL_MAX_BATCH_ITEMS})"
        items = body
    elif isinstance(body, dict):
        items = [body]
    else:
        return False, "GraphQL payload must be a JSON object or batch array"

    for item in items:
        if (time.monotonic() - started) > GQL_EVAL_BUDGET_SEC:
            return False, "GraphQL evaluation budget exceeded"
        if not isinstance(item, dict) or not isinstance(item.get("query"), str):
            return False, "Each GraphQL operation must include a string 'query'"
        query = item["query"]
        if len(query) > GQL_MAX_QUERY_LEN:
            return False, f"GraphQL query length exceeded (max {GQL_MAX_QUERY_LEN})"
        if count_gql_aliases(query) > GQL_MAX_ALIASES:
            return False, f"GraphQL alias ceiling exceeded (max {GQL_MAX_ALIASES})"
        if compute_gql_depth(query) > GQL_MAX_DEPTH:
            return False, f"GraphQL depth ceiling exceeded (max {GQL_MAX_DEPTH})"

    return True, ""
