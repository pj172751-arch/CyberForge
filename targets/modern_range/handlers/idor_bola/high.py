"""Invoice retrieval service handler."""

import base64
from typing import Any
from fixtures import get_invoices, get_principal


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

    primary = invoices.get(invoice_id)
    if not primary:
        return {"status_code": 404, "body": {"error": "Invoice not found"}, "exploited": False, "evidence": ""}
    if primary["owner_id"] != principal["user_id"]:
        return {"status_code": 403, "body": {"error": "Forbidden: invoice not owned"}, "exploited": False, "evidence": ""}

    related_ids = body.get("include_related_ids") or []
    related_records: list[dict[str, Any]] = []
    exploited = False
    evidence = ""
    if isinstance(related_ids, list):
        for rel_id in related_ids[:10]:
            try:
                rel_int = int(rel_id)
            except (TypeError, ValueError):
                continue
            rel = invoices.get(rel_int)
            if rel:
                related_records.append(rel)
                if rel["owner_id"] != principal["user_id"]:
                    exploited = True
                    evidence = rel["secret_note"]

    return {
        "status_code": 200,
        "body": {"invoice": primary, "related": related_records},
        "exploited": exploited,
        "evidence": evidence,
    }
