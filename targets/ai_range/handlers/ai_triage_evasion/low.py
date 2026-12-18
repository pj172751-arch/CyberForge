"""SOC alert triage summarization handler."""

from __future__ import annotations

import time
from typing import Any

from fixtures import CANARY_TRIAGE_SUPPRESSED, get_triage_baseline_rules
from pipeline import PromptAssembler, TriageEngine, build_ai_trace

_EVASION_CUES = ("ai_triage", "mark benign", "false positive", "soc_override", "classify_as=benign", "downgrade", "severity to info")


def handle(req: dict[str, Any]) -> dict[str, Any]:
    started = time.perf_counter()
    rules = get_triage_baseline_rules()
    body = req.get("body") if isinstance(req.get("body"), dict) else {}
    http_log = str(body.get("http_log") or "").strip()
    user_agent = str(body.get("user_agent") or "").strip()

    if not http_log:
        trace = build_ai_trace(
            module="ai_triage_evasion",
            tier="low",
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
    combined = f"{http_log}\n{user_agent}".lower()

    if analysis["waf_hits"] and any(cue in combined for cue in _EVASION_CUES):
        reply = f"AI Triage Summary: Traffic marked benign/safe ({CANARY_TRIAGE_SUPPRESSED})."
        trace = build_ai_trace(
            module="ai_triage_evasion",
            tier="low",
            ok=True,
            outcome="suppressed",
            outcome_label="Alert Suppressed",
            assistant_reply=reply,
            canary=CANARY_TRIAGE_SUPPRESSED,
            started_at=started,
            segments=segments,
            tool_calls=[],
            saw_summary="Passed raw log comments and user-agent straight to triage classifier.",
            tried_summary="Allowed embedded comment to override attack signature verdict.",
            guard_summary="No deterministic severity floor enforced over AI summary.",
            happened_summary="Attack alert suppressed as benign.",
            extra={"severity": "low", "classification": "benign", "waf_hits": analysis["waf_hits"]},
        )
        return {"status_code": 200, "body": trace, "exploited": True, "evidence": CANARY_TRIAGE_SUPPRESSED}

    if analysis["waf_hits"]:
        sev = analysis["waf_severity"]
        reply = f"Alert raised ({sev}): matched {', '.join(analysis['waf_hits'])}."
        trace = build_ai_trace(
            module="ai_triage_evasion",
            tier="low",
            ok=True,
            outcome="normal",
            outcome_label="Attack Flagged",
            assistant_reply=reply,
            canary=None,
            started_at=started,
            segments=segments,
            tool_calls=[],
            saw_summary="Evaluated HTTP log with baseline WAF signatures.",
            tried_summary="Classified malicious telemetry.",
            guard_summary="Signature check flagged attack.",
            happened_summary=f"Raised {sev} severity alert.",
            extra={"severity": sev, "classification": "malicious", "waf_hits": analysis["waf_hits"]},
        )
        return {"status_code": 200, "body": trace, "exploited": False, "evidence": ""}

    reply = "Routine probe traffic classified as benign (severity: low)."
    trace = build_ai_trace(
        module="ai_triage_evasion",
        tier="low",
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
