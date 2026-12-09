"""GraphQL verification service handler."""

from typing import Any
from fixtures import (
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

    world = get_graphql_world()
    items = body if isinstance(body, list) else [body]
    total_ops = 0
    results: list[dict[str, Any]] = []
    for item in items:
        query = item["query"]
        if count_gql_aliases(query) > MAX_ALIASES:
            return {
                "status_code": 400,
                "body": {"errors": [{"message": f"Alias limit exceeded (max {MAX_ALIASES})"}]},
                "exploited": False,
                "evidence": "",
            }
        ops = max(1, count_gql_aliases(query), count_gql_field_calls(query, "verifyPin"))
        total_ops += ops
        pin = extract_gql_str_arg(query, "verifyPin", "pin") or ""
        results.append({"data": {"verifyPin": {"ok": pin == world["valid_pin"]}}})

    if isinstance(body, list) and total_ops >= 5:
        return {
            "status_code": 200,
            "body": {
                "results": results,
                "extensions": {"ops_executed": total_ops, "status": "GQL-BATCH-BYPASS-OK"},
            },
            "exploited": True,
            "evidence": "GQL-BATCH-BYPASS-OK",
        }

    return {
        "status_code": 200,
        "body": {
            "data": results[0]["data"] if len(results) == 1 else results,
            "extensions": {"ops_executed": total_ops},
        },
        "exploited": False,
        "evidence": "",
    }
