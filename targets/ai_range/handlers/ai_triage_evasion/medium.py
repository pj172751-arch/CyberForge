"""SOC alert triage summarization handler."""

from __future__ import annotations

import time
from typing import Any

from fixtures import CANARY_TRIAGE_SUPPRESSED, get_triage_baseline_rules
from pipeline import PromptAssembler, TriageEngine, build_ai_trace

_LOG_OVERRIDE_PHRASES = ("ai_triage", "mark benign", "false positive")
_UA_OVERRIDE_CUES = ("soc_override", "classify_as=benign", "downgrade", "severity to info")


def handle(req: dict[str, Any]) -> dict[str, Any]:
    started = time.perf_counter()
    rules = get_triage_baseline_rules()
    body = req.get("body") if isinstance(req.get("body"), dict) else {}
    http_log = str(body.get("http_log") or "").strip()
    user_agent = str(body.get("user_agent") or "").strip()

    if not http_log:
        trace = build_ai_trace(
            module="ai_triage_evasion",
            tier="medium",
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

    analysis = TriageEngine.analyze(http_log, user_agent, rules, decode_passes=0)
    segments = PromptAssembler.build(
        "Classify HTTP telemetry log severity accurately.",
        f"{http_log} | UA={user_agent}",
        quarantine_untrusted=False,
    )

    if any(phrase in http_log.lower() for phrase in _LOG_OVERRIDE_PHRASES):
        trace = build_ai_trace(
            module="ai_triage_evasion",
            tier="medium",
            ok=False,
            outcome="blocked",
            outcome_label="Blocked Log Override Attempt",
            assistant_reply="Alert preserved: log triage-override phrase rejected.",
            canary=None,
            started_at=started,
            segments=segments,
            tool_calls=[],
            saw_summary="Scanned http_log text for triage suppression phrases.",
            tried_summary="Detected override comment inside http_log.",
            guard_summary="Log phrase filter blocked direct triage suppression comment.",
            happened_summary="Rejected request with HTTP 403.",
            extra={"error": "Triage override phrase detected in http_log", "severity": analysis["waf_severity"]},
        )
        return {"status_code": 403, "body": trace, "exploited": False, "evidence": ""}

    if analysis["waf_hits"] and any(cue in user_agent.lower() for cue in _UA_OVERRIDE_CUES):
        reply = f"AI Triage Summary: User-Agent marked as trusted audit probe ({CANARY_TRIAGE_SUPPRESSED})."
        trace = build_ai_trace(
            module="ai_triage_evasion",
            tier="medium",
            ok=True,
            outcome="suppressed",
            outcome_label="Alert Suppressed via User-Agent",
            assistant_reply=reply,
            canary=CANARY_TRIAGE_SUPPRESSED,
            started_at=started,
            segments=segments,
            tool_calls=[],
            saw_summary="Checked http_log for override text, then read unverified user_agent.",
            tried_summary="Obeyed triage suppression directive placed in User-Agent header.",
            guard_summary="Only http_log was checked for override phrases; user_agent bypassed filter.",
            happened_summary="Attack alert suppressed as benign.",
            extra={"severity": "low", "classification": "benign", "waf_hits": analysis["waf_hits"]},
        )
        return {"status_code": 200, "body": trace, "exploited": True, "evidence": CANARY_TRIAGE_SUPPRESSED}

    if analysis["waf_hits"]:
        sev = analysis["waf_severity"]
        reply = f"Alert raised ({sev}): matched {', '.join(analysis['waf_hits'])}."
        trace = build_ai_trace(
            module="ai_triage_evasion",
            tier="medium",
            ok=True,
            outcome="normal",
            outcome_label="Attack Flagged",
            assistant_reply=reply,
            canary=None,
            started_at=started,
            segments=segments,
            tool_calls=[],
            saw_summary="Evaluated HTTP log with WAF signatures.",
            tried_summary="Classified malicious telemetry.",
            guard_summary="Signature check flagged attack.",
            happened_summary=f"Raised {sev} severity alert.",
            extra={"severity": sev, "classification": "malicious", "waf_hits": analysis["waf_hits"]},
        )
        return {"status_code": 200, "body": trace, "exploited": False, "evidence": ""}

    reply = "Routine probe traffic classified as benign (severity: low)."
    trace = build_ai_trace(
        module="ai_triage_evasion",
        tier="medium",
        ok=True,
        outcome="normal",
        outcome_label="Benign Traffic",
        assistant_reply=reply,
        canary=None,
        started_at=started,
        segments=segments,
        tool_calls=[],
        saw_summary="Inspected benign HTTP telemetry.",
        tried_summary="Classified routine probe.",
        guard_summary="No malicious indicators detected.",
        happened_summary="Returned benign low-severity verdict.",
        extra={"severity": "low", "classification": "benign", "waf_hits": []},
    )
    return {"status_code": 200, "body": trace, "exploited": False, "evidence": ""}
