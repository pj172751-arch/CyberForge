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


def authorize_resolver(principal: dict[str, Any], *, owner_id: int | None = None, tenant: str | None = None) -> bool:
    if owner_id is not None and owner_id != principal["user_id"]:
        return False
    if tenant is not None and tenant != principal["tenant"]:
        return False
    return True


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
            "body": {"errors": [{"message": "Operation forbidden"}]},
            "exploited": False,
            "evidence": "",
        }

    if re.search(r"\buser\b", query):
        uid = extract_gql_int_arg(query, "user", "id") or principal["user_id"]
        user = world["users"].get(uid)
        if not user or not authorize_resolver(principal, owner_id=user["id"]):
            return {"status_code": 403, "body": {"errors": [{"message": "Forbidden"}]}, "exploited": False, "evidence": ""}
        return {"status_code": 200, "body": {"data": {"user": {"id": user["id"], "username": user["username"]}}}, "exploited": False, "evidence": ""}

    if re.search(r"\border\b", query):
        oid = extract_gql_int_arg(query, "order", "id") or 101
        order = world["orders"].get(oid)
        if not order or not authorize_resolver(principal, owner_id=order["owner_id"]):
            return {"status_code": 403, "body": {"errors": [{"message": "Forbidden"}]}, "exploited": False, "evidence": ""}
        result: dict[str, Any] = {"id": order["id"], "status": order["status"]}
        if re.search(r"\brelatedOrg\b", query):
            org = world["orgs"].get(order["related_org_id"])
            if not org or not authorize_resolver(principal, tenant=org["orgId"]):
                return {"status_code": 403, "body": {"errors": [{"message": "Forbidden on nested edge"}]}, "exploited": False, "evidence": ""}
            result["relatedOrg"] = {"orgId": org["orgId"], "adminAuditNote": org["adminAuditNote"]}
        return {"status_code": 200, "body": {"data": {"order": result}}, "exploited": False, "evidence": ""}

    return {"status_code": 200, "body": {"data": {"viewer": {"id": principal["user_id"], "username": principal["username"]}}}, "exploited": False, "evidence": ""}
