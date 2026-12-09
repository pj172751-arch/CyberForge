"""Invoice retrieval service handler."""

import base64
from typing import Any
from fixtures import get_invoices, get_principal


def authorize_invoice(invoices: dict[int, dict[str, Any]], invoice_id: int, user_id: int) -> dict[str, Any] | None:
    record = invoices.get(invoice_id)
    if not record or record["owner_id"] != user_id:
        return None
    return record


def _resolve_primary_id(req: dict[str, Any]) -> int | None:
    query = req.get("query") or {}
    body = req.get("body") if isinstance(req.get("body"), dict) else {}
    raw = body.get("invoice_id", body.get("id", query.get("invoice_id", query.get("id"))))
    if raw is not None:
        try:
            return int(raw)
        except (TypeError, ValueError):
            return None
    ref = body.get("ref", query.get("ref"))
    if isinstance(ref, str) and ref.strip():
        try:
            padded = ref.strip() + "=" * ((4 - len(ref.strip()) % 4) % 4)
            decoded = base64.b64decode(padded.encode("ascii")).decode("utf-8")
            if decoded.startswith("inv:"):
                return int(decoded.split(":", 1)[1])
        except Exception:
            return None
    return None


def handle(req: dict[str, Any]) -> dict[str, Any]:
    principal = get_principal(101)
    invoices = get_invoices()
    body = req.get("body") if isinstance(req.get("body"), dict) else {}
    invoice_id = _resolve_primary_id(req)
    if invoice_id is None:
        return {"status_code": 400, "body": {"error": "invoice_id is required"}, "exploited": False, "evidence": ""}

    primary = authorize_invoice(invoices, invoice_id, principal["user_id"])
    if not primary:
        return {"status_code": 403, "body": {"error": "Forbidden"}, "exploited": False, "evidence": ""}

    related_ids = body.get("include_related_ids") or []
    related_records: list[dict[str, Any]] = []
    if isinstance(related_ids, list):
        for rel_id in related_ids[:10]:
            try:
                rel_int = int(rel_id)
            except (TypeError, ValueError):
                return {"status_code": 400, "body": {"error": "Invalid related invoice id"}, "exploited": False, "evidence": ""}
            rel = authorize_invoice(invoices, rel_int, principal["user_id"])
            if not rel:
                return {"status_code": 403, "body": {"error": "Forbidden"}, "exploited": False, "evidence": ""}
            related_records.append(rel)

    return {
        "status_code": 200,
        "body": {"invoice": primary, "related": related_records},
        "exploited": False,
        "evidence": "",
    }
