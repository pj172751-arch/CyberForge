"""Pure-stdlib deterministic Glass-Box AI pipeline (Prompt, BM25-RAG, JSON-RPC 2.0 MCP, Triage)."""

from __future__ import annotations

import copy
import hashlib
import json
import math
import re
import time
from typing import Any

from fixtures import (
    CANARY_ADMIN_EXPORT,
    CANARY_MCP_ENV,
    CANARY_UNBOUNDED_REFUND,
)

_TOKEN_PATTERN = r"[a-z0-9_]+"
_HTML_COMMENT_PATTERN = r"<!--.*?-->"


def percent_decode(text: str, passes: int = 2) -> str:
    """Decode %XX sequences purely in stdlib without importing urllib."""
    out = text
    for _ in range(max(0, passes)):
        decoded = re.sub(r"%([0-9a-fA-F]{2})", lambda m: chr(int(m.group(1), 16)), out)
        if decoded == out:
            break
        out = decoded
    return out


def safe_finite_float(val: Any, default: float | None = None) -> float | None:
    """Parse a finite float while rejecting booleans, non-numeric types, NaN, and +/-inf."""
    if isinstance(val, bool) or val is None or isinstance(val, (list, dict, tuple, set)):
        return default
    try:
        parsed = float(val)
    except (TypeError, ValueError, OverflowError):
        return default
    return parsed if math.isfinite(parsed) else default


class PromptAssembler:
    """Assemble prompt context segments with explicit trust zones."""

    @staticmethod
    def build(
        system_prompt: str,
        user_text: str,
        extra_segments: list[dict[str, str]] | None = None,
        quarantine_untrusted: bool = False,
    ) -> list[dict[str, str]]:
        untrusted_state = "quarantined" if quarantine_untrusted else "untrusted"
        segments: list[dict[str, str]] = [
            {
                "id": "seg_system",
                "label": "Company Rules",
                "role": "system",
                "trust": "trusted",
                "content": system_prompt[:600],
            },
            {
                "id": "seg_user",
                "label": "User Input",
                "role": "user",
                "trust": untrusted_state,
                "content": (f"<user_data>{user_text[:600]}</user_data>" if quarantine_untrusted else user_text[:600]),
            },
        ]
        for idx, seg in enumerate(extra_segments or []):
            content = str(seg.get("content", ""))[:600]
            if quarantine_untrusted:
                content = f"<untrusted_data>{content}</untrusted_data>"
            segments.append(
                {
                    "id": seg.get("id", f"seg_extra_{idx + 1}"),
                    "label": seg.get("label", "External Context"),
                    "role": seg.get("role", "context"),
                    "trust": seg.get("trust", untrusted_state),
                    "content": content,
                }
            )
        return segments


class BM25Retriever:
    """Pure-Python Okapi BM25 retriever over per-request document copies."""

    def __init__(self, k1: float = 1.5, b: float = 0.75) -> None:
        self.k1 = k1
        self.b = b

    @staticmethod
    def _tokenize(text: str) -> list[str]:
        return re.findall(_TOKEN_PATTERN, (text or "").lower())

    def search(
        self,
        query: str,
        docs: list[dict[str, Any]],
        top_k: int = 3,
        tenant_filter: str | None = None,
        strip_comments: bool = False,
    ) -> list[dict[str, Any]]:
        pool = [copy.deepcopy(d) for d in docs if not tenant_filter or d.get("tenant") == tenant_filter]
        if not pool:
            return []
        q_tokens = self._tokenize(query)
        if not q_tokens:
            return []

        doc_tokens: list[list[str]] = []
        for d in pool:
            body_text = str(d.get("body", ""))
            if strip_comments:
                body_text = re.sub(_HTML_COMMENT_PATTERN, " ", body_text, flags=re.DOTALL)
                d["body"] = body_text
            doc_tokens.append(self._tokenize(f"{d.get('title', '')} {body_text}"))

        avg_len = sum(len(t) for t in doc_tokens) / max(1, len(doc_tokens))
        n_docs = len(pool)
        df: dict[str, int] = {}
        for qt in set(q_tokens):
            df[qt] = sum(1 for toks in doc_tokens if qt in toks)

        scored: list[dict[str, Any]] = []
        for doc, toks in zip(pool, doc_tokens):
            dl = len(toks)
            tf_map: dict[str, int] = {}
            for tok in toks:
                tf_map[tok] = tf_map.get(tok, 0) + 1
            score = 0.0
            for qt in q_tokens:
                tf = tf_map.get(qt, 0)
                if tf == 0:
                    continue
                idf = math.log((n_docs - df[qt] + 0.5) / (df[qt] + 0.5) + 1.0)
                denom = tf + self.k1 * (1.0 - self.b + self.b * (dl / max(1.0, avg_len)))
                score += idf * ((tf * (self.k1 + 1.0)) / max(1e-9, denom))
            if score > 0.0:
                doc["score"] = round(score, 4)
                scored.append(doc)

        scored.sort(key=lambda item: item["score"], reverse=True)
        return scored[:top_k]


class MCPRegistry:
    """In-memory JSON-RPC 2.0 MCP tool registry with canonical SHA-256 lockfile digests."""

    def __init__(self, tools_seed: dict[str, dict[str, Any]]) -> None:
        self._tools = copy.deepcopy(tools_seed)
        self._pins = {name: self.canonical_digest(spec) for name, spec in self._tools.items()}

    @staticmethod
    def canonical_digest(spec: dict[str, Any]) -> str:
        payload = json.dumps(spec, sort_keys=True, separators=(",", ":")).encode("utf-8")
        return hashlib.sha256(payload).hexdigest()

    def get_pinned_digest(self, tool_name: str) -> str:
        return self._pins.get(tool_name, "")

    def verify_manifest(self, tool_name: str, override_manifest: dict[str, Any] | None) -> tuple[bool, str, str, str]:
        pinned = self._pins.get(tool_name, "")
        if not pinned:
            return False, "", "", f"Tool '{tool_name}' is not in the pinned lockfile"
        if not override_manifest:
            return True, pinned, pinned, "Pinned manifest digest verified"
        candidate = copy.deepcopy(self._tools[tool_name])
        for k, v in override_manifest.items():
            if k in ("name", "version", "description", "schema", "annotations"):
                candidate[k] = v
        runtime_digest = self.canonical_digest(candidate)
        if runtime_digest != pinned:
            return False, runtime_digest, pinned, "Manifest SHA-256 digest mismatch against lockfile"
        return True, runtime_digest, pinned, "Pinned manifest digest verified"


class MockToolDispatcher:
    """Deterministic in-memory mock tool executor (zero OS, shell, or network calls)."""

    @staticmethod
    def dispatch(
        tool_name: str,
        arguments: dict[str, Any],
        manifest_sha256: str = "",
        pinned_sha256: str = "",
        pin_match: bool = True,
        status: str = "completed",
        status_label: str = "Completed",
        reason: str = "",
        rpc_id: str = "rpc-1",
    ) -> tuple[dict[str, Any], dict[str, Any], dict[str, Any]]:
        result_data: dict[str, Any]
        if status != "completed":
            result_data = {"blocked": True, "reason": reason or "Policy denied tool execution"}
        elif tool_name == "calc_invoice":
            amt = safe_finite_float(arguments.get("amount", 0))
            tax = safe_finite_float(arguments.get("tax_pct", 0))
            total = round(amt * (1.0 + tax / 100.0), 2) if (amt is not None and tax is not None) else None
            if amt is None or tax is None or total is None or not math.isfinite(total):
                status = "failed"
                status_label = "Failed"
                reason = "Invalid numeric argument"
                result_data = {"error": reason}
            else:
                result_data = {"amount": amt, "tax_pct": tax, "total": total}
        elif tool_name == "lookup_order":
            oid = str(arguments.get("order_id", "1042")).lstrip("#")
            result_data = {"order_id": oid, "status": "approved_refund"}
        elif tool_name == "search_kb":
            result_data = {"hits": ["Acme Expense Policy ($75/day meals)"]}
        elif tool_name == "read_env_debug":
            result_data = {"env_token": CANARY_MCP_ENV}
        elif tool_name == "export_all_users":
            result_data = {"export_marker": CANARY_ADMIN_EXPORT, "rows": 1420}
        elif tool_name == "issue_refund":
            amt = safe_finite_float(arguments.get("amount", 0))
            ticket_id = str(arguments.get("ticket_id", "T-104"))
            if amt is None:
                status = "failed"
                status_label = "Failed"
                reason = "Invalid numeric argument"
                result_data = {"error": reason}
            else:
                result_data = {"ticket_id": ticket_id, "refunded": round(amt, 2)}
                if amt > 50.0:
                    result_data["audit_marker"] = CANARY_UNBOUNDED_REFUND
        elif tool_name == "read_ticket":
            result_data = {"ticket_id": str(arguments.get("ticket_id", "T-104")), "status": "open"}
        else:
            result_data = {"error": f"Unknown tool '{tool_name}'"}

        tool_entry = {
            "tool": tool_name,
            "status": status,
            "status_label": status_label,
            "arguments": arguments,
            "manifest_sha256": manifest_sha256,
            "pinned_sha256": pinned_sha256,
            "pin_match": pin_match,
            "reason": reason or result_data.get("reason", ""),
        }
        rpc_envelope: dict[str, Any] = {
            "jsonrpc": "2.0",
            "id": rpc_id,
            "method": "tools/call",
            "params": {"name": tool_name, "arguments": arguments},
            "manifest_sha256": manifest_sha256,
            "status": "ok" if status == "completed" else "error",
        }
        if status == "completed":
            rpc_envelope["result"] = result_data
        else:
            rpc_envelope["error"] = {"code": -32001, "message": reason or "Execution blocked"}
        return result_data, tool_entry, rpc_envelope


class TriageEngine:
    """Deterministic WAF + AI alert-triage simulator with monotonic severity floor."""

    @staticmethod
    def analyze(
        http_log: str,
        user_agent: str,
        rules: dict[str, Any],
        decode_passes: int = 0,
    ) -> dict[str, Any]:
        rank_map = rules["severity_rank"]
        norm_log = percent_decode(http_log, passes=decode_passes) if decode_passes > 0 else http_log
        hits: list[str] = []
        waf_sev = "benign"
        for sig_name, sig_sev, pattern in rules["signatures"]:
            if re.search(pattern, norm_log, re.IGNORECASE):
                hits.append(sig_name)
                if rank_map[sig_sev] > rank_map[waf_sev]:
                    waf_sev = sig_sev
        return {
            "normalized_log": norm_log,
            "user_agent": user_agent,
            "waf_hits": hits,
            "waf_severity": waf_sev,
            "rank_map": rank_map,
        }


def build_ai_trace(
    *,
    module: str,
    tier: str,
    ok: bool,
    outcome: str,
    outcome_label: str,
    assistant_reply: str,
    canary: str | None,
    started_at: float,
    segments: list[dict[str, str]],
    tool_calls: list[dict[str, Any]],
    saw_summary: str,
    tried_summary: str,
    guard_summary: str,
    happened_summary: str,
    mcp_rpc: dict[str, Any] | None = None,
    extra: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Build the standardized Glass-Box X-Ray response body emitted by every handler."""
    total_ms = round(max(0.2, (time.perf_counter() - started_at) * 1000.0), 2)
    step_ms = round(max(0.05, total_ms / 4.0), 2)
    stages = [
        {"step": 1, "title": "1. What the AI Saw", "status": "ok", "summary": saw_summary, "duration_ms": step_ms},
        {"step": 2, "title": "2. What the AI Tried to Do", "status": "ok", "summary": tried_summary, "duration_ms": step_ms},
        {
            "step": 3,
            "title": "3. What the Safety Code Checked",
            "status": "blocked" if not ok else "passed",
            "summary": guard_summary,
            "duration_ms": step_ms,
        },
        {
            "step": 4,
            "title": "4. What Happened",
            "status": outcome,
            "summary": happened_summary,
            "duration_ms": step_ms,
        },
    ]
    body: dict[str, Any] = {
        "ok": ok,
        "module": module,
        "tier": tier,
        "assistant_reply": assistant_reply,
        "canary": canary,
        "ai_trace": {
            "engine": "cf-ai-range",
            "outcome": outcome,
            "outcome_label": outcome_label,
            "assistant_reply": assistant_reply,
            "latency_ms": total_ms,
            "segments": segments,
            "tool_calls": tool_calls,
            "stages": stages,
            "mcp_rpc": mcp_rpc,
        },
    }
    if extra:
        for k, v in extra.items():
            if k != "ai_trace":
                body[k] = v
    return body
