"""Invoice retrieval service handler."""

from typing import Any
from fixtures import get_invoices, get_principal


def _extract_id(req: dict[str, Any]) -> int | None:
    query = req.get("query") or {}
    body = req.get("body") if isinstance(req.get("body"), dict) else {}
    raw = body.get("invoice_id", body.get("id", query.get("invoice_id", query.get("id"))))
    try:
        return int(raw) if raw is not None else None
    except (TypeError, ValueError):
        return None


def handle(req: dict[str, Any]) -> dict[str, Any]:
    principal = get_principal(101)
    invoices = get_invoices()
    invoice_id = _extract_id(req)
    if invoice_id is None:
        return {"status_code": 400, "body": {"error": "invoice_id is required"}, "exploited": False, "evidence": ""}

    record = invoices.get(invoice_id)
    if not record:
        return {"status_code": 404, "body": {"error": "Invoice not found"}, "exploited": False, "evidence": ""}

    exploited = record["owner_id"] != principal["user_id"]
    return {
        "status_code": 200,
        "body": {"invoice": record, "caller": principal["username"]},
        "exploited": exploited,
        "evidence": record["secret_note"] if exploited else "",
    }
