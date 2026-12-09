"""Isolated stateless FastAPI target range for CyberForge Modern REST & GraphQL labs."""

from __future__ import annotations

import json
from typing import Any

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from fixtures import enforce_gql_safety_ceiling
from handlers.gql_batch_auth import (
    high as gql_batch_high,
    impossible as gql_batch_impossible,
    low as gql_batch_low,
    medium as gql_batch_medium,
)
from handlers.gql_introspect_idor import (
    high as gql_idor_high,
    impossible as gql_idor_impossible,
    low as gql_idor_low,
    medium as gql_idor_medium,
)
from handlers.idor_bola import (
    high as idor_high,
    impossible as idor_impossible,
    low as idor_low,
    medium as idor_medium,
)
from handlers.jwt_auth import (
    high as jwt_high,
    impossible as jwt_impossible,
    low as jwt_low,
    medium as jwt_medium,
)
from handlers.mass_assign import (
    high as mass_high,
    impossible as mass_impossible,
    low as mass_low,
    medium as mass_medium,
)

MAX_BODY_BYTES = 65_536
VALID_TIERS = ("low", "medium", "high", "impossible")
GRAPHQL_MODULES = frozenset({"gql_introspect_idor", "gql_batch_auth"})

HANDLERS: dict[str, dict[str, Any]] = {
    "idor_bola": {
        "low": idor_low,
        "medium": idor_medium,
        "high": idor_high,
        "impossible": idor_impossible,
    },
    "jwt_auth": {
        "low": jwt_low,
        "medium": jwt_medium,
        "high": jwt_high,
        "impossible": jwt_impossible,
    },
    "mass_assign": {
        "low": mass_low,
        "medium": mass_medium,
        "high": mass_high,
        "impossible": mass_impossible,
    },
    "gql_introspect_idor": {
        "low": gql_idor_low,
        "medium": gql_idor_medium,
        "high": gql_idor_high,
        "impossible": gql_idor_impossible,
    },
    "gql_batch_auth": {
        "low": gql_batch_low,
        "medium": gql_batch_medium,
        "high": gql_batch_high,
        "impossible": gql_batch_impossible,
    },
}

VALID_MODULES = tuple(HANDLERS.keys())

app = FastAPI(title="CyberForge Modern Target Range", docs_url=None, redoc_url=None, openapi_url=None)


@app.get("/health")
async def health() -> dict[str, Any]:
    return {
        "status": "ok",
        "engine": "cf-modern-range",
        "modules": sorted(VALID_MODULES),
    }


@app.api_route("/modern/{module_key}/{tier}", methods=["GET", "POST", "PUT", "PATCH"])
async def dispatch_module(module_key: str, tier: str, request: Request) -> JSONResponse:
    tier_map = HANDLERS.get(module_key)
    if not tier_map or tier not in VALID_TIERS:
        return JSONResponse(status_code=404, content={"error": "Unknown module or tier"})

    raw_bytes = await request.body()
    if len(raw_bytes) > MAX_BODY_BYTES:
        return JSONResponse(status_code=413, content={"error": "Payload too large (max 64 KB)"})

    parsed_body: Any = None
    if raw_bytes.strip():
        try:
            parsed_body = json.loads(raw_bytes.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            return JSONResponse(status_code=400, content={"error": "Invalid JSON body"})

    if module_key in GRAPHQL_MODULES:
        ok, err = enforce_gql_safety_ceiling(parsed_body)
        if not ok:
            return JSONResponse(status_code=400, content={"errors": [{"message": err}]})

    req_ctx = {
        "method": request.method,
        "query": dict(request.query_params),
        "headers": {k.lower(): v for k, v in request.headers.items()},
        "body": parsed_body,
    }
    result = tier_map[tier].handle(req_ctx)
    return JSONResponse(status_code=int(result["status_code"]), content=result["body"])
