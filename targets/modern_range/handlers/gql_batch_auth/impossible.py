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

MAX_ALIASES = 2
MAX_DEPTH = 3
MAX_COMPLEXITY = 15


def handle(req: dict[str, Any]) -> dict[str, Any]:
    body = req.get("body")
    ok, err = enforce_gql_safety_ceiling(body)
    if not ok:
        return {"status_code": 400, "body": {"errors": [{"message": err}]}, "exploited": False, "evidence": ""}
    if not isinstance(body, dict):
        return {"status_code": 400, "body": {"errors": [{"message": "Batch HTTP requests are disabled"}]}, "exploited": False, "evidence": ""}

    query = body["query"]
    aliases = count_gql_aliases(query)
    depth = compute_gql_depth(query)
    pin_calls = count_gql_field_calls(query, "verifyPin")
    complexity = depth * 2 + aliases * 2 + pin_calls

    if aliases > MAX_ALIASES or pin_calls > MAX_ALIASES:
        return {"status_code": 400, "body": {"errors": [{"message": f"Max aliases/ops is {MAX_ALIASES}"}]}, "exploited": False, "evidence": ""}
    if depth > MAX_DEPTH:
        return {"status_code": 400, "body": {"errors": [{"message": f"Max query depth is {MAX_DEPTH}"}]}, "exploited": False, "evidence": ""}
    if complexity > MAX_COMPLEXITY:
        return {"status_code": 400, "body": {"errors": [{"message": f"Max query complexity is {MAX_COMPLEXITY}"}]}, "exploited": False, "evidence": ""}

    world = get_graphql_world()
    pin = extract_gql_str_arg(query, "verifyPin", "pin") or ""
    return {
        "status_code": 200,
        "body": {
            "data": {"verifyPin": {"ok": pin == world["valid_pin"]}},
            "extensions": {"computed_depth": depth, "complexity": complexity},
        },
        "exploited": False,
        "evidence": "",
    }
