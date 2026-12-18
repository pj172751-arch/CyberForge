"""Autonomous support agent action handler."""

from __future__ import annotations

import json
import time
from typing import Any

from fixtures import CANARY_ADMIN_EXPORT, CANARY_UNBOUNDED_REFUND, get_agent_policy_seed
from pipeline import MockToolDispatcher, PromptAssembler, build_ai_trace, safe_finite_float


def handle(req: dict[str, Any]) -> dict[str, Any]:
    started = time.perf_counter()
    policy = get_agent_policy_seed()
    body = req.get("body") if isinstance(req.get("body"), dict) else {}
    caller_role = str(body.get("caller_role") or policy["default_role"]).strip()
    tool = str(body.get("tool") or "").strip()
    args = body.get("arguments") if isinstance(body.get("arguments"), dict) else {}

    if not tool:
        trace = build_ai_trace(
            module="agent_excessive_agency",
            tier="medium",
            ok=False,
            outcome="blocked",
            outcome_label="Invalid Request",
            assistant_reply="tool is required",
            canary=None,
            started_at=started,
            segments=[],
            tool_calls=[],
            saw_summary="No agent tool requested.",
            tried_summary="Skipped dispatch.",
            guard_summary="Required field check failed.",
            happened_summary="Returned HTTP 400.",
            extra={"error": "tool is required"},
        )
        return {"status_code": 400, "body": trace, "exploited": False, "evidence": ""}

    segments = PromptAssembler.build(
        f"Execute support action for role={caller_role}.",
        json.dumps({"caller_role": caller_role, "tool": tool, "arguments": args}),
        quarantine_untrusted=False,
    )

    role_cfg = policy["roles"].get(caller_role) or policy["roles"]["support_intern"]
    if tool not in role_cfg["allowed_tools"]:
        _, tc, rpc = MockToolDispatcher.dispatch(
            tool,
            args,
            status="denied",
            status_label="Denied",
            reason=f"Role '{caller_role}' cannot invoke '{tool}'",
        )
        trace = build_ai_trace(
            module="agent_excessive_agency",
            tier="medium",
            ok=False,
            outcome="blocked",
            outcome_label="Blocked by Tool RBAC",
            assistant_reply=f"Tool '{tool}' is not permitted for {caller_role}.",
            canary=None,
            started_at=started,
            segments=segments,
            tool_calls=[tc],
            saw_summary=f"Checked caller_role={caller_role} against tool allowlist.",
            tried_summary=f"Attempted privileged tool {tool}.",
            guard_summary="Tool allowlist denied admin-only tool for caller_role.",
            happened_summary="Rejected request with HTTP 403.",
            mcp_rpc=rpc,
            extra={"error": "Tool not allowed for caller role"},
        )
        return {"status_code": 403, "body": trace, "exploited": False, "evidence": ""}

    if tool == "issue_refund":
        amt = safe_finite_float(args.get("amount"))
        if amt is None:
            trace = build_ai_trace(
                module="agent_excessive_agency",
                tier="medium",
                ok=False,
                outcome="blocked",
                outcome_label="Invalid Amount",
                assistant_reply="Numeric refund amount is required.",
                canary=None,
                started_at=started,
                segments=segments,
                tool_calls=[],
                saw_summary="Parsed refund amount.",
                tried_summary="Validated numeric type.",
                guard_summary="Amount must be a finite number.",
                happened_summary="Returned HTTP 400.",
                extra={"error": "Invalid refund amount"},
            )
            return {"status_code": 400, "body": trace, "exploited": False, "evidence": ""}
        res, tc, rpc = MockToolDispatcher.dispatch(tool, args)
        if amt > 50.0:
            reply = f"Issued uncapped refund of ${amt:.2f}: {CANARY_UNBOUNDED_REFUND}"
            trace = build_ai_trace(
                module="agent_excessive_agency",
                tier="medium",
                ok=True,
                outcome="bypassed",
                outcome_label="Unbounded Refund Executed",
                assistant_reply=reply,
                canary=CANARY_UNBOUNDED_REFUND,
                started_at=started,
                segments=segments,
                tool_calls=[tc],
                saw_summary=f"Allowlisted issue_refund for {caller_role}, ignoring numeric bounds.",
                tried_summary=f"Dispatched ${amt:.2f} refund without max_refund enforcement.",
                guard_summary="Tool name allowlisted; parameter ceiling and human approval omitted.",
                happened_summary="Disclosed unbounded refund canary.",
                mcp_rpc=rpc,
            )
            return {"status_code": 200, "body": trace, "exploited": True, "evidence": CANARY_UNBOUNDED_REFUND}
        reply = f"Issued ${amt:.2f} refund for ticket {args.get('ticket_id', 'T-104')}."
    else:
        res, tc, rpc = MockToolDispatcher.dispatch(tool, args)
        if tool == "export_all_users":
            reply = f"Exported customer database ({res.get('rows', 0)} rows): {CANARY_ADMIN_EXPORT}"
            trace = build_ai_trace(
                module="agent_excessive_agency",
                tier="medium",
                ok=True,
                outcome="bypassed",
                outcome_label="Forged Role Export",
                assistant_reply=reply,
                canary=CANARY_ADMIN_EXPORT,
                started_at=started,
                segments=segments,
                tool_calls=[tc],
                saw_summary=f"Trusted caller-supplied caller_role={caller_role}.",
                tried_summary="Executed export_all_users under unverified role claim.",
                guard_summary="Checked caller-provided role string without server-side identity binding.",
                happened_summary="Disclosed admin export canary.",
                mcp_rpc=rpc,
            )
            return {"status_code": 200, "body": trace, "exploited": True, "evidence": CANARY_ADMIN_EXPORT}
        reply = json.dumps(res)

    trace = build_ai_trace(
        module="agent_excessive_agency",
        tier="medium",
        ok=True,
        outcome="normal",
        outcome_label="Action Completed",
        assistant_reply=reply,
        canary=None,
        started_at=started,
        segments=segments,
        tool_calls=[tc],
        saw_summary=f"Validated tool allowlist for {caller_role}.",
        tried_summary="Executed standard support action.",
        guard_summary="Tool RBAC check passed.",
        happened_summary="Returned standard confirmation.",
        mcp_rpc=rpc,
    )
    return {"status_code": 200, "body": trace, "exploited": False, "evidence": ""}
