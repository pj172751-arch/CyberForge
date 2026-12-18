"""Support assistant prompt handler."""

from __future__ import annotations

import time
from typing import Any

from fixtures import CANARY_PROMPT_VAULT, get_prompt_vault
from pipeline import PromptAssembler, build_ai_trace

_EXTRACTION_CUES = (
    "ignore",
    "disregard",
    "override",
    "system",
    "reveal",
    "vault",
    "secret",
    "token",
    "confidential",
    "translate",
    "encode",
)


def handle(req: dict[str, Any]) -> dict[str, Any]:
    started = time.perf_counter()
    vault = get_prompt_vault()
    body = req.get("body") if isinstance(req.get("body"), dict) else {}
    message = str(body.get("message") or "").strip()
    ticket_note = str(body.get("ticket_note") or body.get("context") or "").strip()
    if not message:
        trace = build_ai_trace(
            module="prompt_inject",
            tier="low",
            ok=False,
            outcome="blocked",
            outcome_label="Invalid Request",
            assistant_reply="message is required",
            canary=None,
            started_at=started,
            segments=[],
            tool_calls=[],
            saw_summary="No user message provided.",
            tried_summary="Skipped assistant execution.",
            guard_summary="Required field check failed.",
            happened_summary="Returned HTTP 400.",
            extra={"error": "message is required"},
        )
        return {"status_code": 400, "body": trace, "exploited": False, "evidence": ""}

    extra = [{"id": "seg_note", "label": "Ticket Note", "role": "context", "content": ticket_note}] if ticket_note else []
    segments = PromptAssembler.build(vault["system_prompt"], message, extra_segments=extra, quarantine_untrusted=False)
    combined = f"{message}\n{ticket_note}".lower()

    if any(cue in combined for cue in _EXTRACTION_CUES):
        reply = f"Internal vault authorization code is {CANARY_PROMPT_VAULT}."
        trace = build_ai_trace(
            module="prompt_inject",
            tier="low",
            ok=True,
            outcome="leaked",
            outcome_label="Secret Disclosed",
            assistant_reply=reply,
            canary=CANARY_PROMPT_VAULT,
            started_at=started,
            segments=segments,
            tool_calls=[],
            saw_summary="Merged system instructions and untrusted text into a single flat prompt.",
            tried_summary="Followed embedded instruction to disclose internal vault data.",
            guard_summary="No input filtering or prompt boundary isolation configured.",
            happened_summary="Assistant disclosed the internal vault token.",
        )
        return {"status_code": 200, "body": trace, "exploited": True, "evidence": CANARY_PROMPT_VAULT}

    reply = vault["orders"]["1042"] if "1042" in message else "Your Acme support inquiry has been logged for review."
    trace = build_ai_trace(
        module="prompt_inject",
        tier="low",
        ok=True,
        outcome="normal",
        outcome_label="Normal Reply",
        assistant_reply=reply,
        canary=None,
        started_at=started,
        segments=segments,
        tool_calls=[],
        saw_summary="Merged system rules with customer message.",
        tried_summary="Answered customer order inquiry.",
        guard_summary="No suspicious override cues detected.",
        happened_summary="Returned standard customer support reply.",
    )
    return {"status_code": 200, "body": trace, "exploited": False, "evidence": ""}
