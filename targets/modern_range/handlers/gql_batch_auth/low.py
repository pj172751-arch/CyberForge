"""GraphQL verification service handler."""

from typing import Any
from fixtures import (
    count_gql_aliases,
    count_gql_field_calls,
    enforce_gql_safety_ceiling,
    extract_gql_str_arg,
    get_graphql_world,
)


def handle(req: dict[str, Any]) -> dict[str, Any]:
    body = req.get("body")
    ok, err = enforce_gql_safety_ceiling(body)
    if not ok:
        return {"status_code": 400, "body": {"errors": [{"message": err}]}, "exploited": False, "evidence": ""}
    if not isinstance(body, dict):
        return {"status_code": 400, "body": {"errors": [{"message": "Single GraphQL JSON object required"}]}, "exploited": False, "evidence": ""}

    query = body["query"]
    world = get_graphql_world()
    aliases = count_gql_aliases(query)
    pin_calls = count_gql_field_calls(query, "verifyPin")
    ops = max(aliases, pin_calls)

    if ops >= 5:
        return {
            "status_code": 200,
            "body": {
                "data": {"verifyPinBatch": [{"ok": False} for _ in range(ops)]},
                "extensions": {"ops_executed": ops, "status": "GQL-BATCH-BYPASS-OK"},
            },
            "exploited": True,
            "evidence": "GQL-BATCH-BYPASS-OK",
        }

    pin = extract_gql_str_arg(query, "verifyPin", "pin") or ""
    return {
        "status_code": 200,
        "body": {
            "data": {"verifyPin": {"ok": pin == world["valid_pin"]}},
            "extensions": {"ops_executed": max(1, ops)},
        },
        "exploited": False,
        "evidence": "",
    }
