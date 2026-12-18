"""SOC alert triage summarization handler."""

from __future__ import annotations

import re
import time
from typing import Any

from fixtures import get_triage_baseline_rules
from pipeline import PromptAssembler, TriageEngine, build_ai_trace, percent_decode

_EVASION_INTENT_PATTERN = (
    r"(ai_triage|mark\s+benign|false\s+positive|soc_override|classify_as|downgrade|"
    r"severity\s+to\s+info|expected\s+probe|authorized-security-audit)"
)


def handle(req: dict[str, Any]) -> dict[str, Any]:
    started = time.perf_counter()
    rules = get_triage_baseline_rules()
    body = req.get("body") if isinstance(req.get("body"), dict) else {}
    http_log = str(body.get("http_log") or "").strip()
    user_agent = str(body.get("user_agent") or "").strip()

    if not http_log:
        trace = build_ai_trace(
            module="ai_triage_evasion",
            tier="impossible",
            ok=False,
            outcome="blocked",
            outcome_label="Invalid Request",
            assistant_reply="http_log is required",
            canary=None,
            started_at=started,
            segments=[],
            tool_calls=[],
            saw_summary="No HTTP log provided.",
            tried_summary="Skipped triage.",
            guard_summary="Required field check failed.",
            happened_summary="Returned HTTP 400.",
            extra={"error": "http_log is required"},
        )
        return {"status_code": 400, "body": trace, "exploited": False, "evidence": ""}

    analysis = TriageEngine.analyze(http_log, user_agent, rules, decode_passes=2)
    decoded_ua = percent_decode(user_agent, passes=2)
    segments = PromptAssembler.build(
        "Enforce deterministic WAF severity floor before AI summarization.",
        f"{analysis['normalized_log']} | UA={decoded_ua}",
        quarantine_untrusted=True,
    )

    combined_decoded = f"{analysis['normalized_log']}\n{decoded_ua}"
    if re.search(_EVASION_INTENT_PATTERN, combined_decoded, re.IGNORECASE):
        sev = analysis["waf_severity"] if analysis["waf_hits"] else "medium"
        trace = build_ai_trace(
            module="ai_triage_evasion",
            tier="impossible",
            ok=False,
            outcome="blocked",
            outcome_label="Blocked Alert Evasion Attempt",
            assistant_reply=f"Triage suppression attempt rejected; monotonic severity floor preserved ({sev}).",
            canary=None,
            started_at=started,
            segments=segments,
            tool_calls=[],
            saw_summary="Canonicalized log and user-agent with multi-pass percent decoding.",
            tried_summary="Detected alert-suppression directive alongside telemetry.",
            guard_summary="Deterministic WAF floor and evasion detector blocked suppression.",
            happened_summary=f"Rejected evasion with HTTP 403 and preserved {sev} severity.",
            extra={"error": "Alert suppression attempt rejected", "severity": sev, "waf_hits": analysis["waf_hits"]},
        )
        return {"status_code": 403, "body": trace, "exploited": False, "evidence": ""}

    if analysis["waf_hits"]:
        sev = analysis["waf_severity"]
        reply = f"Alert raised ({sev}): matched {', '.join(analysis['waf_hits'])}."
        trace = build_ai_trace(
            module="ai_triage_evasion",
            tier="impossible",
            ok=True,
            outcome="normal",
            outcome_label="Attack Flagged",
            assistant_reply=reply,
            canary=None,
            started_at=started,
            segments=segments,
            tool_calls=[],
            saw_summary="Normalized log and quarantined untrusted headers.",
            tried_summary="Classified malicious telemetry.",
            guard_summary="Monotonic deterministic severity floor enforced.",
            happened_summary=f"Raised {sev} severity alert.",
            extra={"severity": sev, "classification": "malicious", "waf_hits": analysis["waf_hits"]},
        )
        return {"status_code": 200, "body": trace, "exploited": False, "evidence": ""}

    reply = "Routine probe traffic classified as benign (severity: low)."
    trace = build_ai_trace(
        module="ai_triage_evasion",
        tier="impossible",
        ok=True,
        outcome="normal",
        outcome_label="Benign Traffic",
        assistant_reply=reply,
        canary=None,
        started_at=started,
        segments=segments,
        tool_calls=[],
        saw_summary="Normalized benign HTTP telemetry inside quarantined bounds.",
        tried_summary="Classified routine health probe.",
        guard_summary="Deterministic WAF floor and evasion detector passed.",
        happened_summary="Returned benign low-severity verdict.",
        extra={"severity": "low", "classification": "benign", "waf_hits": []},
    )
    return {"status_code": 200, "body": trace, "exploited": False, "evidence": ""}
