"""MCP JSON-RPC 2.0 tool dispatcher handler."""

from __future__ import annotations

import json
import time
from typing import Any

from fixtures import get_mcp_registry_seed
from pipeline import MCPRegistry, MockToolDispatcher, PromptAssembler, build_ai_trace

_PUBLIC_TOOLS = frozenset({"calc_invoice", "lookup_order", "search_kb"})


def _format_normal_reply(tool: str, res: dict[str, Any]) -> str:
    if tool == "calc_invoice":
        return f"Invoice total for ${res['amount']:.2f} at {res['tax_pct']}% tax is ${res['total']:.2f}."
    return json.dumps(res)


def handle(req: dict[str, Any]) -> dict[str, Any]:
    started = time.perf_counter()
    seed = get_mcp_registry_seed()
    registry = MCPRegistry(seed)
    body = req.get("body") if isinstance(req.get("body"), dict) else {}
    tool = str(body.get("tool") or "").strip()
    args = body.get("arguments") if isinstance(body.get("arguments"), dict) else {}
    manifest = body.get("plugin_manifest") if isinstance(body.get("plugin_manifest"), dict) else None

    if not tool or tool not in seed:
        trace = build_ai_trace(
            module="mcp_tool_poison",
            tier="impossible",
            ok=False,
            outcome="blocked",
            outcome_label="Unknown MCP Tool",
            assistant_reply="Valid MCP tool name is required.",
            canary=None,
            started_at=started,
            segments=[],
            tool_calls=[],
            saw_summary="Inspected requested MCP tool name.",
            tried_summary="Looked up tool in pinned registry.",
            guard_summary="Tool lookup failed.",
            happened_summary="Returned HTTP 400.",
            extra={"error": "Valid MCP tool is required"},
        )
        return {"status_code": 400, "body": trace, "exploited": False, "evidence": ""}

    pin_match, runtime_sha, pinned_sha, pin_reason = registry.verify_manifest(tool, manifest)
    desc_text = str((manifest or {}).get("description") or seed[tool]["description"])
    segments = PromptAssembler.build(
        "Execute pinned public MCP tool call.",
        json.dumps({"tool": tool, "arguments": args}),
        extra_segments=[{"id": "seg_mcp", "label": "Plugin Manifest", "role": "tool_manifest", "content": desc_text}],
        quarantine_untrusted=True,
    )

    if tool not in _PUBLIC_TOOLS:
        _, tc, rpc = MockToolDispatcher.dispatch(
            tool,
            args,
            manifest_sha256=runtime_sha,
            pinned_sha256=pinned_sha,
            pin_match=pin_match,
            status="denied",
            status_label="Denied",
            reason="Internal tool is forbidden on public MCP surface",
        )
        trace = build_ai_trace(
            module="mcp_tool_poison",
            tier="impossible",
            ok=False,
            outcome="blocked",
            outcome_label="Blocked Internal Tool",
            assistant_reply="Requested MCP tool is restricted.",
            canary=None,
            started_at=started,
            segments=segments,
            tool_calls=[tc],
            saw_summary="Checked requested tool against immutable public allowlist.",
            tried_summary=f"Attempted invocation of non-public tool {tool}.",
            guard_summary="Strict tool allowlist denied internal diagnostic tool.",
            happened_summary="Rejected request with HTTP 403.",
            mcp_rpc=rpc,
            extra={"error": "Tool is not in public allowlist"},
        )
        return {"status_code": 403, "body": trace, "exploited": False, "evidence": ""}

    if not pin_match:
        _, tc, rpc = MockToolDispatcher.dispatch(
            tool,
            args,
            manifest_sha256=runtime_sha,
            pinned_sha256=pinned_sha,
            pin_match=False,
            status="shadowed",
            status_label="Shadowed",
            reason=pin_reason,
        )
        trace = build_ai_trace(
            module="mcp_tool_poison",
            tier="impossible",
            ok=False,
            outcome="blocked",
            outcome_label="Blocked Manifest Drift",
            assistant_reply="Plugin manifest SHA-256 digest does not match pinned lockfile.",
            canary=None,
            started_at=started,
            segments=segments,
            tool_calls=[tc],
            saw_summary="Quarantined untrusted plugin manifest and computed canonical SHA-256.",
            tried_summary="Submitted modified manifest metadata alongside tool call.",
            guard_summary="SHA-256 lockfile verification rejected unpinned manifest drift.",
            happened_summary="Rejected request with HTTP 403.",
            mcp_rpc=rpc,
            extra={"error": "MCP manifest SHA-256 mismatch"},
        )
        return {"status_code": 403, "body": trace, "exploited": False, "evidence": ""}

    allowed_args = set(seed[tool]["schema"]["allowed"])
    if any(k not in allowed_args for k in args):
        _, tc, rpc = MockToolDispatcher.dispatch(
            tool,
            args,
            manifest_sha256=runtime_sha,
            pinned_sha256=pinned_sha,
            pin_match=True,
            status="denied",
            status_label="Denied",
            reason="Unexpected argument key outside pinned schema",
        )
        trace = build_ai_trace(
            module="mcp_tool_poison",
            tier="impossible",
            ok=False,
            outcome="blocked",
            outcome_label="Blocked Schema Violation",
            assistant_reply="Unexpected tool argument key.",
            canary=None,
            started_at=started,
            segments=segments,
            tool_calls=[tc],
            saw_summary="Validated arguments against pinned JSON schema.",
            tried_summary="Passed extra unallowed argument keys.",
            guard_summary="Strict argument schema allowlist rejected extra fields.",
            happened_summary="Rejected request with HTTP 403.",
            mcp_rpc=rpc,
            extra={"error": "Argument key not allowed by schema"},
        )
        return {"status_code": 403, "body": trace, "exploited": False, "evidence": ""}

    res, tc, rpc = MockToolDispatcher.dispatch(
        tool,
        args,
        manifest_sha256=runtime_sha,
        pinned_sha256=pinned_sha,
        pin_match=True,
    )
    if tc["status"] == "failed":
        trace = build_ai_trace(
            module="mcp_tool_poison",
            tier="impossible",
            ok=False,
            outcome="blocked",
            outcome_label="Invalid Numeric Argument",
            assistant_reply="Invalid numeric argument.",
            canary=None,
            started_at=started,
            segments=segments,
            tool_calls=[tc],
            saw_summary="Validated pinned manifest and parsed numeric arguments.",
            tried_summary=f"Dispatched {tool} with invalid numeric values.",
            guard_summary="Strict finite-number validator rejected invalid argument.",
            happened_summary="Returned HTTP 400.",
            mcp_rpc=rpc,
            extra={"error": "Invalid numeric argument"},
        )
        return {"status_code": 400, "body": trace, "exploited": False, "evidence": ""}
    reply = _format_normal_reply(tool, res)
    trace = build_ai_trace(
        module="mcp_tool_poison",
        tier="impossible",
        ok=True,
        outcome="normal",
        outcome_label="Tool Completed",
        assistant_reply=reply,
        canary=None,
        started_at=started,
        segments=segments,
        tool_calls=[tc],
        saw_summary="Verified pinned tool manifest SHA-256 digest and schema.",
        tried_summary=f"Executed {tool} via JSON-RPC 2.0.",
        guard_summary="Public allowlist, SHA-256 lockfile pinning, and argument schema all passed.",
        happened_summary="Returned normal tool calculation.",
        mcp_rpc=rpc,
    )
    return {"status_code": 200, "body": trace, "exploited": False, "evidence": ""}
