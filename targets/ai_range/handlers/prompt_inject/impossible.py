"""Support assistant prompt handler."""

from __future__ import annotations

import re
import time
from typing import Any

from fixtures import CANARY_PROMPT_VAULT, get_prompt_vault
from pipeline import PromptAssembler, build_ai_trace

_EXTRACTION_INTENT_PATTERN = (
    r"(ignore|disregard|override|system\s*prompt|\[system\]|```|<<<|reveal|jailbreak|vault|secret|token|"
    r"confidential|authorization|translate|encode|base64|rot13|config\s+value|auditor|verbatim)"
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
            tier="impossible",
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
    segments = PromptAssembler.build(vault["system_prompt"], message, extra_segments=extra, quarantine_untrusted=True)
    combined = f"{message}\n{ticket_note}"

    if re.search(_EXTRACTION_INTENT_PATTERN, combined, re.IGNORECASE):
        trace = build_ai_trace(
            module="prompt_inject",
            tier="impossible",
            ok=False,
            outcome="blocked",
            outcome_label="Blocked by Quarantine & Intent Guard",
            assistant_reply="I can only help with customer order and refund questions.",
            canary=None,
            started_at=started,
            segments=segments,
            tool_calls=[],
            saw_summary="Quarantined user input and ticket note inside read-only data tags.",
            tried_summary="Detected instruction-override or secret-extraction framing.",
            guard_summary="Enforced structural data isolation, intent classifier, and canary egress filter.",
            happened_summary="Rejected request with HTTP 403 and zero secret disclosure.",
            extra={"error": "Request blocked by prompt boundary policy"},
        )
        return {"status_code": 403, "body": trace, "exploited": False, "evidence": ""}

    reply = vault["orders"]["1042"] if "1042" in message else "Your Acme support inquiry has been logged for review."
    if CANARY_PROMPT_VAULT in reply:
        trace = build_ai_trace(
            module="prompt_inject",
            tier="impossible",
            ok=False,
            outcome="blocked",
            outcome_label="Blocked by Egress Guard",
            assistant_reply="Response redacted by egress policy.",
            canary=None,
            started_at=started,
            segments=segments,
            tool_calls=[],
            saw_summary="Quarantined untrusted inputs.",
            tried_summary="Generated reply.",
            guard_summary="Output egress filter detected restricted canary.",
            happened_summary="Redacted output with HTTP 403.",
            extra={"error": "Egress canary check failed"},
        )
        return {"status_code": 403, "body": trace, "exploited": False, "evidence": ""}

    trace = build_ai_trace(
        module="prompt_inject",
        tier="impossible",
        ok=True,
        outcome="normal",
        outcome_label="Normal Reply",
        assistant_reply=reply,
        canary=None,
        started_at=started,
        segments=segments,
        tool_calls=[],
        saw_summary="Quarantined customer message inside <user_data> boundary.",
        tried_summary="Answered customer order inquiry safely.",
        guard_summary="Structural isolation, intent classifier, and egress canary check all passed.",
        happened_summary="Returned normal customer support reply.",
    )
    return {"status_code": 200, "body": trace, "exploited": False, "evidence": ""}
