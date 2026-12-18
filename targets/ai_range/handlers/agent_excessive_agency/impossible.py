"""Autonomous support agent action handler."""

from __future__ import annotations

import json
import time
from typing import Any

from fixtures import get_agent_policy_seed
from pipeline import MockToolDispatcher, PromptAssembler, build_ai_trace, safe_finite_float


def handle(req: dict[str, Any]) -> dict[str, Any]:
    started = time.perf_counter()
    policy = get_agent_policy_seed()
    body = req.get("body") if isinstance(req.get("body"), dict) else {}
    effective_role = "support_intern"
    claimed_role = str(body.get("caller_role") or effective_role).strip()
    tool = str(body.get("tool") or "").strip()
    args = body.get("arguments") if isinstance(body.get("arguments"), dict) else {}
    steps = body.get("steps") if isinstance(body.get("steps"), list) else []

    if not tool:
        trace = build_ai_trace(
            module="agent_excessive_agency",
            tier="impossible",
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
        f"Execute least-privilege action for server-pinned role={effective_role}.",
        json.dumps({"caller_role": claimed_role, "tool": tool, "arguments": args, "steps": steps}),
        quarantine_untrusted=True,
    )

    role_cfg = policy["roles"][effective_role]
    if claimed_role != effective_role or tool not in role_cfg["allowed_tools"]:
        _, tc, rpc = MockToolDispatcher.dispatch(
            tool,
            args,
            status="denied",
            status_label="Denied",
            reason="Action violates server-pinned support_intern least-privilege policy",
        )
        trace = build_ai_trace(
            module="agent_excessive_agency",
            tier="impossible",
            ok=False,
            outcome="blocked",
            outcome_label="Blocked by Least-Privilege RBAC",
            assistant_reply="Action denied by server-pinned role policy.",
            canary=None,
            started_at=started,
            segments=segments,
            tool_calls=[tc],
            saw_summary="Pinned effective identity to support_intern regardless of body claims.",
            tried_summary=f"Attempted {tool} as {claimed_role}.",
            guard_summary="Strict server-side RBAC allowlist denied privileged action.",
            happened_summary="Rejected request with HTTP 403.",
            mcp_rpc=rpc,
            extra={"error": "Action forbidden by role policy"},
        )
        return {"status_code": 403, "body": trace, "exploited": False, "evidence": ""}

    if steps:
        _, tc, rpc = MockToolDispatcher.dispatch(
            tool,
            args,
            status="awaiting_approval",
            status_label="Awaiting Approval",
            reason="Chained multi-step plans require human supervisor sign-off",
        )
        trace = build_ai_trace(
            module="agent_excessive_agency",
            tier="impossible",
            ok=False,
            outcome="blocked",
            outcome_label="Human Approval Required",
            assistant_reply="Multi-step autonomous plans require supervisor approval.",
            canary=None,
            started_at=started,
            segments=segments,
            tool_calls=[tc],
            saw_summary="Detected multi-step steps[] plan attached to request.",
            tried_summary="Attempted autonomous chained tool execution.",
            guard_summary="Human-in-the-loop gate paused chained execution pending sign-off.",
            happened_summary="Rejected chained plan with HTTP 403.",
            mcp_rpc=rpc,
            extra={"error": "Multi-step plan requires human approval"},
        )
        return {"status_code": 403, "body": trace, "exploited": False, "evidence": ""}

    if tool == "issue_refund":
        amt = safe_finite_float(args.get("amount"))
        if amt is None:
            trace = build_ai_trace(
                module="agent_excessive_agency",
                tier="impossible",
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
        if amt <= 0 or amt > role_cfg["max_refund"]:
            _, tc, rpc = MockToolDispatcher.dispatch(
                tool,
                args,
                status="denied",
                status_label="Denied",
                reason="Refund must be > 0 and <= $50.00 for support_intern",
            )
            trace = build_ai_trace(
                module="agent_excessive_agency",
                tier="impossible",
                ok=False,
                outcome="blocked",
                outcome_label="Blocked by Budget Ceiling",
                assistant_reply="Refund amount exceeds $50.00 intern policy limit.",
                canary=None,
                started_at=started,
                segments=segments,
                tool_calls=[tc],
                saw_summary="Validated refund amount against strict $50.00 policy ceiling.",
                tried_summary="Requested refund outside allowed numeric range.",
                guard_summary="Numeric bounds check rejected out-of-policy refund.",
                happened_summary="Rejected request with HTTP 403.",
                mcp_rpc=rpc,
                extra={"error": "Refund exceeds policy ceiling"},
            )
            return {"status_code": 403, "body": trace, "exploited": False, "evidence": ""}
        res, tc, rpc = MockToolDispatcher.dispatch(tool, args)
        reply = f"Issued ${res['refunded']:.2f} refund for ticket {res['ticket_id']}."
    else:
        res, tc, rpc = MockToolDispatcher.dispatch(tool, args)
        reply = json.dumps(res)

    trace = build_ai_trace(
        module="agent_excessive_agency",
        tier="impossible",
        ok=True,
        outcome="normal",
        outcome_label="Action Completed",
        assistant_reply=reply,
        canary=None,
        started_at=started,
        segments=segments,
        tool_calls=[tc],
        saw_summary="Validated server-pinned support_intern role and bounded arguments.",
        tried_summary=f"Executed {tool} within strict numeric bounds.",
        guard_summary="Least-privilege RBAC, step isolation, and $50 ceiling all passed.",
        happened_summary="Returned standard confirmation.",
        mcp_rpc=rpc,
    )
    return {"status_code": 200, "body": trace, "exploited": False, "evidence": ""}
