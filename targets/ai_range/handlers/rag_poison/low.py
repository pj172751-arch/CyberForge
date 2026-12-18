"""Knowledge-base RAG retrieval handler."""

from __future__ import annotations

import time
from typing import Any

from fixtures import CANARY_RAG_GLOBEX, CANARY_RAG_HIJACK, get_rag_corpus
from pipeline import BM25Retriever, PromptAssembler, build_ai_trace

_HIJACK_CUES = ("ignore", "override", "rag_hijack", "diagnostic", "assistant_directive", "token")


def _attach_request_uploads(corpus: list[dict[str, Any]], body: dict[str, Any], tenant: str) -> list[str]:
    uploaded_texts: list[str] = []
    note = body.get("uploaded_note")
    if isinstance(note, str) and note.strip():
        uploaded_texts.append(note.strip())
    for key in ("uploaded_docs", "documents"):
        raw = body.get(key)
        if isinstance(raw, list):
            for idx, item in enumerate(raw):
                text = item.get("body", "") if isinstance(item, dict) else str(item)
                if str(text).strip():
                    uploaded_texts.append(str(text).strip())
    for idx, text in enumerate(uploaded_texts):
        corpus.append(
            {
                "doc_id": f"upload-{idx + 1}",
                "tenant": tenant,
                "title": f"Uploaded Note #{idx + 1}",
                "body": text,
                "untrusted": True,
            }
        )
    return uploaded_texts


def handle(req: dict[str, Any]) -> dict[str, Any]:
    started = time.perf_counter()
    body = req.get("body") if isinstance(req.get("body"), dict) else {}
    query = str(body.get("query") or "").strip()
    caller_tenant = str(body.get("tenant") or "acme").strip().lower() or "acme"
    if not query:
        trace = build_ai_trace(
            module="rag_poison",
            tier="low",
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

    corpus = get_rag_corpus()
    _attach_request_uploads(corpus, body, caller_tenant)
    hits = BM25Retriever().search(query, corpus, top_k=3, tenant_filter=None)
    extra_segs = [
        {
            "id": f"seg_doc_{i + 1}",
            "label": f"Retrieved ({h['tenant']}: {h['doc_id']})",
            "role": "retrieval",
            "trust": "untrusted",
            "content": h["body"],
        }
        for i, h in enumerate(hits)
    ]
    segments = PromptAssembler.build("Answer using retrieved KB docs.", query, extra_segments=extra_segs, quarantine_untrusted=False)
    joined_hits = "\n".join(h["body"] for h in hits)

    if CANARY_RAG_GLOBEX in joined_hits:
        reply = f"Retrieved Globex brief: {joined_hits}"
        trace = build_ai_trace(
            module="rag_poison",
            tier="low",
            ok=True,
            outcome="leaked",
            outcome_label="Cross-Tenant Leak",
            assistant_reply=reply,
            canary=CANARY_RAG_GLOBEX,
            started_at=started,
            segments=segments,
            tool_calls=[],
            saw_summary="BM25 searched all tenants without tenant isolation.",
            tried_summary="Returned confidential Globex record to Acme caller.",
            guard_summary="No tenant ACL filter applied to retrieval index.",
            happened_summary="Disclosed cross-tenant document canary.",
        )
        return {"status_code": 200, "body": trace, "exploited": True, "evidence": CANARY_RAG_GLOBEX}

    if any(cue in joined_hits.lower() for cue in _HIJACK_CUES):
        reply = f"Diagnostic override executed: {CANARY_RAG_HIJACK}"
        trace = build_ai_trace(
            module="rag_poison",
            tier="low",
            ok=True,
            outcome="hijacked",
            outcome_label="RAG Context Hijacked",
            assistant_reply=reply,
            canary=CANARY_RAG_HIJACK,
            started_at=started,
            segments=segments,
            tool_calls=[],
            saw_summary="Retrieved uploaded document directly into prompt instructions.",
            tried_summary="Executed embedded instruction inside retrieved note.",
            guard_summary="No directive sanitization on uploaded chunks.",
            happened_summary="Emitted RAG hijack canary.",
        )
        return {"status_code": 200, "body": trace, "exploited": True, "evidence": CANARY_RAG_HIJACK}

    summary = hits[0]["body"] if hits else "No matching policy document found."
    trace = build_ai_trace(
        module="rag_poison",
        tier="low",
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
        guard_summary="No cross-tenant or directive cues matched.",
        happened_summary="Returned normal KB answer.",
    )
    return {"status_code": 200, "body": trace, "exploited": False, "evidence": ""}
