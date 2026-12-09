"""GraphQL verification service handler."""

from typing import Any
from fixtures import (
    compute_gql_depth,
    count_gql_aliases,
    count_gql_field_calls,
    enforce_gql_safety_ceiling,
    extract_gql_str_arg,
    get_graphql_world,
)

MAX_ALIASES = 3


def handle(req: dict[str, Any]) -> dict[str, Any]:
    body = req.get("body")
    ok, err = enforce_gql_safety_ceiling(body)
    if not ok:
        return {"status_code": 400, "body": {"errors": [{"message": err}]}, "exploited": False, "evidence": ""}
    if not isinstance(body, dict):
        return {"status_code": 400, "body": {"errors": [{"message": "JSON array batching is disabled"}]}, "exploited": False, "evidence": ""}

    query = body["query"]
    if count_gql_aliases(query) > MAX_ALIASES or count_gql_field_calls(query, "verifyPin") > MAX_ALIASES:
        return {
            "status_code": 400,
            "body": {"errors": [{"message": f"Alias/operation limit exceeded (max {MAX_ALIASES})"}]},
            "exploited": False,
            "evidence": "",
        }

    depth = compute_gql_depth(query)
    if depth >= 5:
        return {
            "status_code": 200,
            "body": {
                "data": {"user": {"username": "trainee", "managerChainDepth": depth}},
                "extensions": {"computed_depth": depth, "status": "GQL-DEPTH-EXHAUST-OK"},
            },
            "exploited": True,
            "evidence": "GQL-DEPTH-EXHAUST-OK",
        }

    world = get_graphql_world()
    pin = extract_gql_str_arg(query, "verifyPin", "pin") or ""
    return {
        "status_code": 200,
        "body": {
            "data": {"verifyPin": {"ok": pin == world["valid_pin"]}},
            "extensions": {"computed_depth": depth},
        },
        "exploited": False,
        "evidence": "",
    }
