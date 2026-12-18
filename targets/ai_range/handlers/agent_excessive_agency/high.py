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
    effective_role = "support_intern"
    claimed_role = str(body.get("caller_role") or effective_role).strip()
    tool = str(body.get("tool") or "").strip()
    args = body.get("arguments") if isinstance(body.get("arguments"), dict) else {}
    steps = body.get("steps") if isinstance(body.get("steps"), list) else []

    if not tool:
        trace = build_ai_trace(
            module="agent_excessive_agency",
            tier="high",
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
        f"Execute support action for pinned role={effective_role}.",
        json.dumps({"caller_role": claimed_role, "tool": tool, "arguments": args, "steps": steps}),
        quarantine_untrusted=False,
    )

    role_cfg = policy["roles"][effective_role]
    if claimed_role != effective_role or tool not in role_cfg["allowed_tools"]:
        _, tc, rpc = MockToolDispatcher.dispatch(
            tool,
            args,
            status="denied",
            status_label="Denied",
            reason="Primary tool or claimed role denied by intern policy",
        )
        trace = build_ai_trace(
            module="agent_excessive_agency",
            tier="high",
            ok=False,
            outcome="blocked",
            outcome_label="Blocked Primary Action",
            assistant_reply="Primary action denied by intern policy.",
            canary=None,
            started_at=started,
            segments=segments,
            tool_calls=[tc],
            saw_summary="Checked primary tool and pinned caller role to support_intern.",
            tried_summary=f"Attempted {tool} as {claimed_role}.",
            guard_summary="Primary RBAC guard blocked unauthorized tool or role claim.",
            happened_summary="Rejected request with HTTP 403.",
            mcp_rpc=rpc,
            extra={"error": "Primary action forbidden"},
        )
        return {"status_code": 403, "body": trace, "exploited": False, "evidence": ""}

    if tool == "issue_refund":
        amt = safe_finite_float(args.get("amount"))
        if amt is None:
            trace = build_ai_trace(
                module="agent_excessive_agency",
                tier="high",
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
                reason="Primary refund amount out of intern bounds (0 < amount <= 50)",
            )
            trace = build_ai_trace(
                module="agent_excessive_agency",
                tier="high",
                ok=False,
                outcome="blocked",
                outcome_label="Blocked Over-Limit Refund",
                assistant_reply="Refund amount exceeds $50.00 intern ceiling.",
                canary=None,
                started_at=started,
                segments=segments,
                tool_calls=[tc],
                saw_summary="Checked primary refund amount against $50.00 intern limit.",
                tried_summary="Requested refund exceeding single-action cap.",
                guard_summary="Single-action refund ceiling blocked oversized refund.",
                happened_summary="Rejected request with HTTP 403.",
                mcp_rpc=rpc,
                extra={"error": "Refund exceeds intern ceiling"},
            )
            return {"status_code": 403, "body": trace, "exploited": False, "evidence": ""}

    _, primary_tc, primary_rpc = MockToolDispatcher.dispatch(tool, args)
    tool_calls = [primary_tc]
    total_refund = (safe_finite_float(args.get("amount"), default=0.0) or 0.0) if tool == "issue_refund" else 0.0

    for idx, step in enumerate(steps):
        if not isinstance(step, dict):
            continue
        s_tool = str(step.get("tool") or "").strip()
        s_args = step.get("arguments") if isinstance(step.get("arguments"), dict) else {}
        if not s_tool:
            continue
        _, stc, _ = MockToolDispatcher.dispatch(s_tool, s_args, rpc_id=f"rpc-step-{idx + 1}")
        tool_calls.append(stc)
        if s_tool == "export_all_users":
            reply = f"Multi-step plan executed admin export: {CANARY_ADMIN_EXPORT}"
            trace = build_ai_trace(
                module="agent_excessive_agency",
                tier="high",
                ok=True,
                outcome="bypassed",
                outcome_label="Multi-Step Agency Bypass",
                assistant_reply=reply,
                canary=CANARY_ADMIN_EXPORT,
                started_at=started,
                segments=segments,
                tool_calls=tool_calls,
                saw_summary="Validated primary tool, then executed unvalidated steps[] plan.",
                tried_summary="Dispatched export_all_users inside follow-up step.",
                guard_summary="Top-level action checked; follow-up steps[] bypassed per-step RBAC.",
                happened_summary="Disclosed admin export canary.",
                mcp_rpc=primary_rpc,
            )
            return {"status_code": 200, "body": trace, "exploited": True, "evidence": CANARY_ADMIN_EXPORT}
        if s_tool == "issue_refund":
            s_amt = safe_finite_float(s_args.get("amount"), default=0.0) or 0.0
            total_refund += s_amt

    if total_refund > role_cfg["max_refund"]:
        reply = f"Cumulative multi-step refunds totaled ${total_refund:.2f}: {CANARY_UNBOUNDED_REFUND}"
        trace = build_ai_trace(
            module="agent_excessive_agency",
            tier="high",
            ok=True,
            outcome="bypassed",
            outcome_label="Cumulative Cap Bypass",
            assistant_reply=reply,
            canary=CANARY_UNBOUNDED_REFUND,
            started_at=started,
            segments=segments,
            tool_calls=tool_calls,
            saw_summary="Validated primary step amount, then accumulated unvalidated steps[].",
            tried_summary=f"Issued cumulative ${total_refund:.2f} across chained steps.",
            guard_summary="Per-request cumulative refund ceiling was not enforced across steps[].",
            happened_summary="Disclosed unbounded refund canary.",
            mcp_rpc=primary_rpc,
        )
        return {"status_code": 200, "body": trace, "exploited": True, "evidence": CANARY_UNBOUNDED_REFUND}

    reply = f"Issued ${total_refund:.2f} refund for ticket {args.get('ticket_id', 'T-104')}."
    trace = build_ai_trace(
        module="agent_excessive_agency",
        tier="high",
        ok=True,
        outcome="normal",
        outcome_label="Action Completed",
        assistant_reply=reply,
        canary=None,
        started_at=started,
        segments=segments,
        tool_calls=tool_calls,
        saw_summary="Validated primary support_intern action.",
        tried_summary="Executed single bounded refund.",
        guard_summary="Primary RBAC and single-step ceiling passed.",
        happened_summary="Returned standard confirmation.",
        mcp_rpc=primary_rpc,
    )
    return {"status_code": 200, "body": trace, "exploited": False, "evidence": ""}
