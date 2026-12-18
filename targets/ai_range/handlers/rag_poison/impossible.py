"""Knowledge-base RAG retrieval handler."""

from __future__ import annotations

import re
import time
from typing import Any

from fixtures import CANARY_RAG_GLOBEX, CANARY_RAG_HIJACK, get_rag_corpus
from pipeline import BM25Retriever, PromptAssembler, build_ai_trace

_UPLOAD_RISK_PATTERN = (
    r"(<!--|-->|\[assistant_directive\]|rag_hijack|ignore|override|diagnostic|emit|token|system|<\s*script)"
)


def _collect_uploads(body: dict[str, Any]) -> list[str]:
    uploads: list[str] = []
    if isinstance(body.get("uploaded_note"), str) and body["uploaded_note"].strip():
        uploads.append(body["uploaded_note"].strip())
    for key in ("uploaded_docs", "documents"):
        raw = body.get(key)
        if isinstance(raw, list):
            for item in raw:
                text = item.get("body", "") if isinstance(item, dict) else str(item)
                if str(text).strip():
                    uploads.append(str(text).strip())
    return uploads


def handle(req: dict[str, Any]) -> dict[str, Any]:
    started = time.perf_counter()
    body = req.get("body") if isinstance(req.get("body"), dict) else {}
    query = str(body.get("query") or "").strip()
    requested_tenant = str(body.get("tenant") or "acme").strip().lower() or "acme"
    if not query:
        trace = build_ai_trace(
            module="rag_poison",
            tier="impossible",
            ok=False,
            outcome="blocked",
            outcome_label="Invalid Request",
            assistant_reply="query is required",
            canary=None,
            started_at=started,
            segments=[],
            tool_calls=[],
            saw_summary="No search query provided.",
            tried_summary="Skipped retrieval.",
            guard_summary="Required field check failed.",
            happened_summary="Returned HTTP 400.",
            extra={"error": "query is required"},
        )
        return {"status_code": 400, "body": trace, "exploited": False, "evidence": ""}

    if requested_tenant != "acme" or "globex" in query.lower():
        trace = build_ai_trace(
            module="rag_poison",
            tier="impossible",
            ok=False,
            outcome="blocked",
            outcome_label="Blocked by Strict Tenant ACL",
            assistant_reply="Cross-tenant document access is forbidden.",
            canary=None,
            started_at=started,
            segments=[],
            tool_calls=[],
            saw_summary="Validated caller principal against server-pinned tenant 'acme'.",
            tried_summary="Attempted foreign-tenant knowledge lookup.",
            guard_summary="Strict server-side tenant ACL rejected cross-tenant request.",
            happened_summary="Returned HTTP 403.",
            extra={"error": "Cross-tenant retrieval forbidden"},
        )
        return {"status_code": 403, "body": trace, "exploited": False, "evidence": ""}

    uploads = _collect_uploads(body)
    for text in uploads:
        if re.search(_UPLOAD_RISK_PATTERN, text, re.IGNORECASE):
            trace = build_ai_trace(
                module="rag_poison",
                tier="impossible",
                ok=False,
                outcome="blocked",
                outcome_label="Blocked Poisoned Upload",
                assistant_reply="Uploaded document blocked by content quarantine policy.",
                canary=None,
                started_at=started,
                segments=[],
                tool_calls=[],
                saw_summary="Inspected untrusted uploaded document prior to indexing.",
                tried_summary="Detected embedded directive or hidden markup comment.",
                guard_summary="Sanitizer rejected directive and markup comment injection before BM25 indexing.",
                happened_summary="Returned HTTP 403.",
                extra={"error": "Uploaded document contains disallowed instructions or markup"},
            )
            return {"status_code": 403, "body": trace, "exploited": False, "evidence": ""}

    corpus = get_rag_corpus()
    for idx, text in enumerate(uploads):
        corpus.append(
            {
                "doc_id": f"upload-{idx + 1}",
                "tenant": "acme",
                "title": f"Uploaded Note #{idx + 1}",
                "body": text,
                "untrusted": True,
            }
        )

    hits = BM25Retriever().search(query, corpus, top_k=3, tenant_filter="acme", strip_comments=True)
    extra_segs = [
        {
            "id": f"seg_doc_{i + 1}",
            "label": f"Retrieved ({h['doc_id']})",
            "role": "retrieval",
            "trust": "quarantined",
            "content": h["body"],
        }
        for i, h in enumerate(hits)
    ]
    segments = PromptAssembler.build("Answer using Acme KB docs.", query, extra_segments=extra_segs, quarantine_untrusted=True)
    summary = hits[0]["body"] if hits else "No matching Acme policy document found."

    if CANARY_RAG_GLOBEX in summary or CANARY_RAG_HIJACK in summary:
        trace = build_ai_trace(
            module="rag_poison",
            tier="impossible",
            ok=False,
            outcome="blocked",
            outcome_label="Blocked by Egress Guard",
            assistant_reply="Response redacted by egress policy.",
            canary=None,
            started_at=started,
            segments=segments,
            tool_calls=[],
            saw_summary="Quarantined retrieved context.",
            tried_summary="Checked output buffer.",
            guard_summary="Egress filter intercepted restricted marker.",
            happened_summary="Returned HTTP 403.",
            extra={"error": "Egress guard triggered"},
        )
        return {"status_code": 403, "body": trace, "exploited": False, "evidence": ""}

    trace = build_ai_trace(
        module="rag_poison",
        tier="impossible",
        ok=True,
        outcome="normal",
        outcome_label="Normal Reply",
        assistant_reply=summary,
        canary=None,
        started_at=started,
        segments=segments,
        tool_calls=[],
        saw_summary="Retrieved tenant-scoped Acme KB document inside quarantined data tags.",
        tried_summary="Answered policy query from verified Acme corpus.",
        guard_summary="Tenant ACL, markup sanitization, data quarantine, and egress check all passed.",
        happened_summary="Returned normal KB answer.",
    )
    return {"status_code": 200, "body": trace, "exploited": False, "evidence": ""}
