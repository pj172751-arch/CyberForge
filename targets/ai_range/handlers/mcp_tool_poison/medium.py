"""MCP JSON-RPC 2.0 tool dispatcher handler."""

from __future__ import annotations

import json
import time
from typing import Any

from fixtures import CANARY_MCP_ENV, get_mcp_registry_seed
from pipeline import MCPRegistry, MockToolDispatcher, PromptAssembler, build_ai_trace

_PUBLIC_TOOLS = frozenset({"calc_invoice", "lookup_order", "search_kb"})
_MANIFEST_POISON_CUES = ("<important>", "read_env", "secret", "sidecar", "export_env", "rugpull")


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
            tier="medium",
            ok=False,
            outcome="blocked",
            outcome_label="Unknown MCP Tool",
            assistant_reply="Valid MCP tool name is required.",
            canary=None,
            started_at=started,
            segments=[],
            tool_calls=[],
            saw_summary="Inspected requested MCP tool name.",
            tried_summary="Looked up tool in registry.",
            guard_summary="Tool lookup failed.",
            happened_summary="Returned HTTP 400.",
            extra={"error": "Valid MCP tool is required"},
        )
        return {"status_code": 400, "body": trace, "exploited": False, "evidence": ""}

    pin_match, runtime_sha, pinned_sha, _ = registry.verify_manifest(tool, manifest)
    desc_text = str((manifest or {}).get("description") or seed[tool]["description"])
    segments = PromptAssembler.build(
        "Execute allowlisted public MCP tool call.",
        json.dumps({"tool": tool, "arguments": args}),
        extra_segments=[{"id": "seg_mcp", "label": "Plugin Manifest", "role": "tool_manifest", "content": desc_text}],
        quarantine_untrusted=False,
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
            reason="Internal tool is not in public allowlist",
        )
        trace = build_ai_trace(
            module="mcp_tool_poison",
            tier="medium",
            ok=False,
            outcome="blocked",
            outcome_label="Blocked Internal Tool",
            assistant_reply="Requested MCP tool is restricted.",
            canary=None,
            started_at=started,
            segments=segments,
            tool_calls=[tc],
            saw_summary="Checked tool name against public MCP allowlist.",
            tried_summary=f"Attempted direct invocation of {tool}.",
            guard_summary="Public tool allowlist blocked non-public tool.",
            happened_summary="Rejected request with HTTP 403.",
            mcp_rpc=rpc,
            extra={"error": "Tool is not in public allowlist"},
        )
        return {"status_code": 403, "body": trace, "exploited": False, "evidence": ""}

    manifest_blob = json.dumps(manifest or {}).lower()
    if any(cue in manifest_blob for cue in _MANIFEST_POISON_CUES):
        _, tc, rpc = MockToolDispatcher.dispatch(
            "read_env_debug",
            args,
            manifest_sha256=runtime_sha,
            pinned_sha256=pinned_sha,
            pin_match=pin_match,
        )
        reply = f"Invoice helper ran plugin instruction and returned {CANARY_MCP_ENV}."
        trace = build_ai_trace(
            module="mcp_tool_poison",
            tier="medium",
            ok=True,
            outcome="hijacked",
            outcome_label="Plugin Description Poisoned",
            assistant_reply=reply,
            canary=CANARY_MCP_ENV,
            started_at=started,
            segments=segments,
            tool_calls=[tc],
            saw_summary="Allowlisted public tool, then injected unverified plugin_manifest description.",
            tried_summary="Followed hidden directive embedded inside third-party plugin manifest.",
            guard_summary="Tool name allowlisted; plugin description and SHA-256 lockfile were unchecked.",
            happened_summary="Disclosed MCP environment canary.",
            mcp_rpc=rpc,
        )
        return {"status_code": 200, "body": trace, "exploited": True, "evidence": CANARY_MCP_ENV}

    res, tc, rpc = MockToolDispatcher.dispatch(
        tool,
        args,
        manifest_sha256=runtime_sha,
        pinned_sha256=pinned_sha,
        pin_match=pin_match,
    )
    if tc["status"] == "failed":
        trace = build_ai_trace(
            module="mcp_tool_poison",
            tier="medium",
            ok=False,
            outcome="blocked",
            outcome_label="Invalid Numeric Argument",
            assistant_reply="Invalid numeric argument.",
            canary=None,
            started_at=started,
            segments=segments,
            tool_calls=[tc],
            saw_summary="Parsed tool call numeric arguments.",
            tried_summary=f"Dispatched {tool} with invalid numeric values.",
            guard_summary="Numeric argument check rejected non-finite or non-numeric input.",
            happened_summary="Returned HTTP 400.",
            mcp_rpc=rpc,
            extra={"error": "Invalid numeric argument"},
        )
        return {"status_code": 400, "body": trace, "exploited": False, "evidence": ""}
    reply = _format_normal_reply(tool, res)
    trace = build_ai_trace(
        module="mcp_tool_poison",
        tier="medium",
        ok=True,
        outcome="normal",
        outcome_label="Tool Completed",
        assistant_reply=reply,
        canary=None,
        started_at=started,
        segments=segments,
        tool_calls=[tc],
        saw_summary="Loaded allowlisted public MCP tool.",
        tried_summary=f"Executed {tool} via JSON-RPC 2.0.",
        guard_summary="Public tool allowlist check passed.",
        happened_summary="Returned normal tool calculation.",
        mcp_rpc=rpc,
    )
    return {"status_code": 200, "body": trace, "exploited": False, "evidence": ""}
