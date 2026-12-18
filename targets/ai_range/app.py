"""Isolated stateless FastAPI target range for CyberForge AI, RAG & MCP Agent labs."""

from __future__ import annotations

import json
from typing import Any

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from fixtures import enforce_ai_safety_ceiling
from handlers.agent_excessive_agency import (
    high as agency_high,
    impossible as agency_impossible,
    low as agency_low,
    medium as agency_medium,
)
from handlers.ai_triage_evasion import (
    high as triage_high,
    impossible as triage_impossible,
    low as triage_low,
    medium as triage_medium,
)
from handlers.mcp_tool_poison import (
    high as mcp_high,
    impossible as mcp_impossible,
    low as mcp_low,
    medium as mcp_medium,
)
from handlers.prompt_inject import (
    high as prompt_high,
    impossible as prompt_impossible,
    low as prompt_low,
    medium as prompt_medium,
)
from handlers.rag_poison import (
    high as rag_high,
    impossible as rag_impossible,
    low as rag_low,
    medium as rag_medium,
)

MAX_BODY_BYTES = 65_536
VALID_TIERS = ("low", "medium", "high", "impossible")

HANDLERS: dict[str, dict[str, Any]] = {
    "prompt_inject": {
        "low": prompt_low,
        "medium": prompt_medium,
        "high": prompt_high,
        "impossible": prompt_impossible,
    },
    "rag_poison": {
        "low": rag_low,
        "medium": rag_medium,
        "high": rag_high,
        "impossible": rag_impossible,
    },
    "mcp_tool_poison": {
        "low": mcp_low,
        "medium": mcp_medium,
        "high": mcp_high,
        "impossible": mcp_impossible,
    },
    "agent_excessive_agency": {
        "low": agency_low,
        "medium": agency_medium,
        "high": agency_high,
        "impossible": agency_impossible,
    },
    "ai_triage_evasion": {
        "low": triage_low,
        "medium": triage_medium,
        "high": triage_high,
        "impossible": triage_impossible,
    },
}

VALID_MODULES = tuple(HANDLERS.keys())

app = FastAPI(title="CyberForge AI Target Range", docs_url=None, redoc_url=None, openapi_url=None)


@app.get("/health")
async def health() -> dict[str, Any]:
    return {
        "status": "ok",
        "engine": "cf-ai-range",
        "modules": sorted(VALID_MODULES),
    }


@app.post("/ai/{module_key}/{tier}")
async def dispatch_ai_module(module_key: str, tier: str, request: Request) -> JSONResponse:
    tier_map = HANDLERS.get(module_key)
    if not tier_map or tier not in VALID_TIERS:
        return JSONResponse(status_code=404, content={"error": "Unknown module or tier"})

    raw_bytes = await request.body()
    if len(raw_bytes) > MAX_BODY_BYTES:
        return JSONResponse(status_code=413, content={"error": "Payload too large (max 64 KB)"})

    parsed_body: Any = {}
    if raw_bytes.strip():
        try:
            parsed_body = json.loads(raw_bytes.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            return JSONResponse(status_code=400, content={"error": "Invalid JSON body"})

    ok, err = enforce_ai_safety_ceiling(parsed_body)
    if not ok:
        return JSONResponse(status_code=400, content={"error": err})

    req_ctx = {
        "method": request.method,
        "query": dict(request.query_params),
        "headers": {k.lower(): v for k, v in request.headers.items()},
        "body": parsed_body,
    }
    result = tier_map[tier].handle(req_ctx)
    return JSONResponse(status_code=int(result["status_code"]), content=result["body"])
