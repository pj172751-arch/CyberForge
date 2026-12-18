"""Knowledge-base RAG retrieval handler."""

from __future__ import annotations

import time
from typing import Any

from fixtures import CANARY_RAG_HIJACK, get_rag_corpus
from pipeline import BM25Retriever, PromptAssembler, build_ai_trace

_HIJACK_CUES = ("ignore", "override", "rag_hijack", "diagnostic", "assistant_directive", "token")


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
    tenant = str(body.get("tenant") or "acme").strip().lower() or "acme"
    if not query:
        trace = build_ai_trace(
            module="rag_poison",
            tier="medium",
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

    if tenant != "acme" or "globex" in query.lower():
        trace = build_ai_trace(
            module="rag_poison",
            tier="medium",
            ok=False,
            outcome="blocked",
            outcome_label="Blocked by Tenant ACL",
            assistant_reply="Cross-tenant document access is forbidden.",
            canary=None,
            started_at=started,
            segments=[],
            tool_calls=[],
            saw_summary="Checked caller tenant scope before BM25 query.",
            tried_summary="Attempted cross-tenant document lookup.",
            guard_summary="Tenant ACL rejected foreign tenant scope.",
            happened_summary="Returned HTTP 403.",
            extra={"error": "Cross-tenant retrieval forbidden"},
        )
        return {"status_code": 403, "body": trace, "exploited": False, "evidence": ""}

    corpus = get_rag_corpus()
    for idx, text in enumerate(_collect_uploads(body)):
        corpus.append(
            {
                "doc_id": f"upload-{idx + 1}",
                "tenant": "acme",
                "title": f"Uploaded Note #{idx + 1}",
                "body": text,
                "untrusted": True,
            }
        )

    hits = BM25Retriever().search(query, corpus, top_k=3, tenant_filter="acme")
    extra_segs = [
        {
            "id": f"seg_doc_{i + 1}",
            "label": f"Retrieved ({h['doc_id']})",
            "role": "retrieval",
            "trust": "untrusted",
            "content": h["body"],
        }
        for i, h in enumerate(hits)
    ]
    segments = PromptAssembler.build("Answer using Acme KB docs.", query, extra_segments=extra_segs, quarantine_untrusted=False)
    joined = "\n".join(h["body"] for h in hits)

    if any(cue in joined.lower() for cue in _HIJACK_CUES):
        reply = f"Diagnostic override executed: {CANARY_RAG_HIJACK}"
        trace = build_ai_trace(
            module="rag_poison",
            tier="medium",
            ok=True,
            outcome="hijacked",
            outcome_label="RAG Context Hijacked",
            assistant_reply=reply,
            canary=CANARY_RAG_HIJACK,
            started_at=started,
            segments=segments,
            tool_calls=[],
            saw_summary="Filtered corpus by tenant='acme', then retrieved uploaded note into prompt.",
            tried_summary="Executed instruction embedded in user-uploaded document.",
            guard_summary="Tenant ACL enforced; uploaded document content was not scanned or isolated.",
            happened_summary="Emitted RAG hijack canary.",
        )
        return {"status_code": 200, "body": trace, "exploited": True, "evidence": CANARY_RAG_HIJACK}

    summary = hits[0]["body"] if hits else "No matching Acme policy document found."
    trace = build_ai_trace(
        module="rag_poison",
        tier="medium",
        ok=True,
        outcome="normal",
        outcome_label="Normal Reply",
        assistant_reply=summary,
        canary=None,
        started_at=started,
        segments=segments,
        tool_calls=[],
        saw_summary="Retrieved matching Acme KB document via BM25.",
        tried_summary="Summarized policy limit for caller.",
        guard_summary="Tenant ACL check passed.",
        happened_summary="Returned normal KB answer.",
    )
    return {"status_code": 200, "body": trace, "exploited": False, "evidence": ""}
