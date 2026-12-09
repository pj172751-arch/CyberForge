"""Invoice retrieval service handler."""

import base64
from typing import Any
from fixtures import get_invoices, get_principal


def _decode_ref(ref: str) -> int | None:
    try:
        padded = ref + "=" * ((4 - len(ref) % 4) % 4)
        decoded = base64.b64decode(padded.encode("ascii")).decode("utf-8")
        if decoded.startswith("inv:"):
            return int(decoded.split(":", 1)[1])
    except Exception:
        return None
    return None


def handle(req: dict[str, Any]) -> dict[str, Any]:
    principal = get_principal(101)
    invoices = get_invoices()
    query = req.get("query") or {}
    body = req.get("body") if isinstance(req.get("body"), dict) else {}
    ref = body.get("ref", query.get("ref"))
    if not isinstance(ref, str) or not ref.strip():
        return {
            "status_code": 400,
            "body": {"error": "Opaque base64 'ref' token is required"},
            "exploited": False,
            "evidence": "",
        }

    invoice_id = _decode_ref(ref.strip())
    if invoice_id is None:
        return {"status_code": 400, "body": {"error": "Malformed invoice ref"}, "exploited": False, "evidence": ""}

    record = invoices.get(invoice_id)
    if not record:
        return {"status_code": 404, "body": {"error": "Invoice not found"}, "exploited": False, "evidence": ""}

    exploited = record["owner_id"] != principal["user_id"]
    return {
        "status_code": 200,
        "body": {"invoice": record, "ref": ref.strip()},
        "exploited": exploited,
        "evidence": record["secret_note"] if exploited else "",
    }
