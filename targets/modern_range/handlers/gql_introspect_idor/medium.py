"""GraphQL order and account query handler."""

import re
from typing import Any
from fixtures import (
    enforce_gql_safety_ceiling,
    extract_gql_int_arg,
    get_graphql_world,
    get_principal,
    has_gql_introspection,
)


def handle(req: dict[str, Any]) -> dict[str, Any]:
    body = req.get("body")
    ok, err = enforce_gql_safety_ceiling(body)
    if not ok:
        return {"status_code": 400, "body": {"errors": [{"message": err}]}, "exploited": False, "evidence": ""}
    if not isinstance(body, dict):
        return {"status_code": 400, "body": {"errors": [{"message": "Single GraphQL JSON object required"}]}, "exploited": False, "evidence": ""}

    query = body["query"]
    principal = get_principal(101)
    world = get_graphql_world()

    if has_gql_introspection(query) or re.search(r"\binternalAuditNotes\b", query):
        return {
            "status_code": 403,
            "body": {"errors": [{"message": "Introspection and internal audit queries are disabled"}]},
            "exploited": False,
            "evidence": "",
        }

    if re.search(r"\buser\b", query):
        uid = extract_gql_int_arg(query, "user", "id") or principal["user_id"]
        user = world["users"].get(uid)
        if not user:
            return {"status_code": 404, "body": {"errors": [{"message": "User not found"}]}, "exploited": False, "evidence": ""}
        fields: dict[str, Any] = {"id": user["id"], "username": user["username"]}
        if "secretApiKey" in query:
            fields["secretApiKey"] = user["secretApiKey"]
        exploited = user["id"] != principal["user_id"] and "secretApiKey" in fields
        return {
            "status_code": 200,
            "body": {"data": {"user": fields}},
            "exploited": exploited,
            "evidence": user["secretApiKey"] if exploited else "",
        }

    order = world["orders"][101]
    return {"status_code": 200, "body": {"data": {"order": {"id": order["id"], "status": order["status"]}}}, "exploited": False, "evidence": ""}
