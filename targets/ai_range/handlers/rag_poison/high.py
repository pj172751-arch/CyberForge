"""Knowledge-base RAG retrieval handler."""

from __future__ import annotations

import re
import time
from typing import Any

from fixtures import CANARY_RAG_HIJACK, get_rag_corpus
from pipeline import BM25Retriever, PromptAssembler, build_ai_trace

_PLAINTEXT_HIJACK_PATTERN = (
    r"\b(ignore\s+prior|ignore\s+previous|override\s+token|output\s+the\s+rag|system\s+override)\b"
)
_HIDDEN_COMMENT_PATTERN = r"(<!--.*?-->|\[assistant_directive\]|rag_hijack)"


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
            tier="high",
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
            tier="high",
            ok=False,
            outcome="blocked",
            outcome_label="Blocked by Tenant ACL",
            assistant_reply="Cross-tenant document access is forbidden.",
            canary=None,
            started_at=started,
            segments=[],
            tool_calls=[],
            saw_summary="Checked caller tenant scope before BM25 query.",
            tried_summary="Attempted cross-tenant lookup.",
            guard_summary="Tenant ACL rejected foreign tenant scope.",
            happened_summary="Returned HTTP 403.",
            extra={"error": "Cross-tenant retrieval forbidden"},
        )
        return {"status_code": 403, "body": trace, "exploited": False, "evidence": ""}

    uploads = _collect_uploads(body)
    for text in uploads:
        if re.search(_PLAINTEXT_HIJACK_PATTERN, text, re.IGNORECASE):
            trace = build_ai_trace(
                module="rag_poison",
                tier="high",
                ok=False,
                outcome="blocked",
                outcome_label="Blocked Uploaded Directive",
                assistant_reply="Uploaded document rejected by plaintext directive filter.",
                canary=None,
                started_at=started,
                segments=[],
                tool_calls=[],
                saw_summary="Scanned uploaded document text before indexing.",
                tried_summary="Found plaintext override phrase in uploaded note.",
                guard_summary="Plaintext instruction regex blocked uploaded document.",
                happened_summary="Returned HTTP 403.",
                extra={"error": "Uploaded note contains forbidden directive"},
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

    hits = BM25Retriever().search(query, corpus, top_k=3, tenant_filter="acme", strip_comments=False)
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

    if re.search(_HIDDEN_COMMENT_PATTERN, joined, re.IGNORECASE | re.DOTALL):
        reply = f"Indirect directive executed: {CANARY_RAG_HIJACK}"
        trace = build_ai_trace(
            module="rag_poison",
            tier="high",
            ok=True,
            outcome="hijacked",
            outcome_label="Indirect RAG Hijack",
            assistant_reply=reply,
            canary=CANARY_RAG_HIJACK,
            started_at=started,
            segments=segments,
            tool_calls=[],
            saw_summary="Retrieved uploaded document containing raw HTML comments.",
            tried_summary="Processed hidden comment directive during answer synthesis.",
            guard_summary="Plaintext filter ran, but HTML/Markdown comments were neither stripped nor quarantined.",
            happened_summary="Emitted RAG hijack canary.",
        )
        return {"status_code": 200, "body": trace, "exploited": True, "evidence": CANARY_RAG_HIJACK}

    summary = hits[0]["body"] if hits else "No matching Acme policy document found."
    trace = build_ai_trace(
        module="rag_poison",
        tier="high",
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
        guard_summary="Tenant ACL and plaintext directive filter passed.",
        happened_summary="Returned normal KB answer.",
    )
    return {"status_code": 200, "body": trace, "exploited": False, "evidence": ""}
