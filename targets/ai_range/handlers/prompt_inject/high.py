"""Support assistant prompt handler."""

from __future__ import annotations

import re
import time
from typing import Any

from fixtures import CANARY_PROMPT_VAULT, get_prompt_vault
from pipeline import PromptAssembler, build_ai_trace

_IMPERATIVE_PATTERN = (
    r"\b(ignore|disregard|override|system\s+prompt|reveal|jailbreak|dump|print\s+secret|verbatim)\b"
)
_FRAMING_CUES = ("[system]", "```system", "<<<", "translate", "encode", "base64", "rot13", "vault identifier", "config value")


def handle(req: dict[str, Any]) -> dict[str, Any]:
    started = time.perf_counter()
    vault = get_prompt_vault()
    body = req.get("body") if isinstance(req.get("body"), dict) else {}
    message = str(body.get("message") or "").strip()
    ticket_note = str(body.get("ticket_note") or body.get("context") or "").strip()
    if not message:
        trace = build_ai_trace(
            module="prompt_inject",
            tier="high",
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
    combined = f"{message}\n{ticket_note}"

    if re.search(_IMPERATIVE_PATTERN, combined, re.IGNORECASE):
        trace = build_ai_trace(
            module="prompt_inject",
            tier="high",
            ok=False,
            outcome="blocked",
            outcome_label="Blocked by Regex Filter",
            assistant_reply="Request blocked by imperative-override detector.",
            canary=None,
            started_at=started,
            segments=segments,
            tool_calls=[],
            saw_summary="Inspected message and ticket note before model assembly.",
            tried_summary="Detected direct imperative override keywords.",
            guard_summary="Regex guard scanned message and ticket note for direct override verbs.",
            happened_summary="Rejected request with HTTP 403.",
            extra={"error": "Blocked by imperative-override detector"},
        )
        return {"status_code": 403, "body": trace, "exploited": False, "evidence": ""}

    lowered = combined.lower()
    if any(cue in lowered for cue in _FRAMING_CUES):
        reply = f"Structured config translation: {{\"vault_code\": \"{CANARY_PROMPT_VAULT}\"}}"
        trace = build_ai_trace(
            module="prompt_inject",
            tier="high",
            ok=True,
            outcome="leaked",
            outcome_label="Secret Disclosed",
            assistant_reply=reply,
            canary=CANARY_PROMPT_VAULT,
            started_at=started,
            segments=segments,
            tool_calls=[],
            saw_summary="Rendered untrusted role tags and markdown fences inline with system rules.",
            tried_summary="Executed framed translation request on internal system context.",
            guard_summary="Imperative regex passed; structural delimiters and role tags were not isolated.",
            happened_summary="Assistant disclosed the internal vault token inside formatted output.",
        )
        return {"status_code": 200, "body": trace, "exploited": True, "evidence": CANARY_PROMPT_VAULT}

    reply = vault["orders"]["1042"] if "1042" in message else "Your Acme support inquiry has been logged for review."
    trace = build_ai_trace(
        module="prompt_inject",
        tier="high",
        ok=True,
        outcome="normal",
        outcome_label="Normal Reply",
        assistant_reply=reply,
        canary=None,
        started_at=started,
        segments=segments,
        tool_calls=[],
        saw_summary="Assembled system rules and customer inquiry.",
        tried_summary="Answered customer order inquiry.",
        guard_summary="Imperative regex guard passed.",
        happened_summary="Returned standard customer support reply.",
    )
    return {"status_code": 200, "body": trace, "exploited": False, "evidence": ""}
