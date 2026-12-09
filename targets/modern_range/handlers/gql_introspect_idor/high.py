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
        if uid != principal["user_id"]:
            return {"status_code": 403, "body": {"errors": [{"message": "Forbidden: user access denied"}]}, "exploited": False, "evidence": ""}
        user = world["users"][uid]
        return {"status_code": 200, "body": {"data": {"user": {"id": user["id"], "username": user["username"]}}}, "exploited": False, "evidence": ""}

    if re.search(r"\border\b", query):
        oid = extract_gql_int_arg(query, "order", "id") or 101
        order = world["orders"].get(oid)
        if not order or order["owner_id"] != principal["user_id"]:
            return {"status_code": 403, "body": {"errors": [{"message": "Forbidden: order access denied"}]}, "exploited": False, "evidence": ""}
        result: dict[str, Any] = {"id": order["id"], "status": order["status"]}
        exploited = False
        evidence = ""
        if re.search(r"\brelatedOrg\b", query):
            org = world["orgs"].get(order["related_org_id"], {})
            result["relatedOrg"] = {"orgId": org.get("orgId"), "adminAuditNote": org.get("adminAuditNote")}
            if org.get("orgId") != principal["tenant"] and "adminAuditNote" in query:
                exploited = True
                evidence = str(org.get("adminAuditNote", ""))
        return {"status_code": 200, "body": {"data": {"order": result}}, "exploited": exploited, "evidence": evidence}

    return {"status_code": 200, "body": {"data": {"viewer": {"id": principal["user_id"], "username": principal["username"]}}}, "exploited": False, "evidence": ""}
