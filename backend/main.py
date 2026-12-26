import logging
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException

from .database import Base, SessionLocal, engine
from .dvwa import fetch_all_dvwa_sources, verify_attack, verify_defense
from .lab_guides import get_public_guide
from .middleware import register_security_middleware_and_handlers
from .routers import auth, learner, ops
from .seed import align_legacy_challenge_refs, ensure_schema_upgrades, seed_initial_accounts, seed_initial_challenges
from .services import evaluate_attempt_payload as _evaluate_attempt_payload

logger = logging.getLogger("cyberforge.api")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Initialize schema and optionally seed configured accounts and challenges on startup."""
    try:
        Base.metadata.create_all(bind=engine)
        ensure_schema_upgrades(engine)
        print("CyberForge database tables verified.")
        seed_initial_accounts()
        seed_initial_challenges()
        align_legacy_challenge_refs()
    except Exception as e:
        print(f"Notice: Database connection not ready on startup ({e}). Run docker compose up -d.")
    yield


debug_openapi = os.getenv("DEBUG_OPENAPI", "false").strip().lower() == "true"

app = FastAPI(
    title="CyberForge API",
    description="Cybersecurity Training & Verification Backend against DVWA",
    version="1.0.0",
    lifespan=lifespan,
    docs_url="/docs" if debug_openapi else None,
    redoc_url="/redoc" if debug_openapi else None,
    openapi_url="/openapi.json" if debug_openapi else None,
)

register_security_middleware_and_handlers(app, logger)
app.include_router(auth.router)
app.include_router(learner.router)
app.include_router(ops.router)

__all__ = [
    "HTTPException",
    "SessionLocal",
    "_evaluate_attempt_payload",
    "app",
    "fetch_all_dvwa_sources",
    "get_public_guide",
    "verify_attack",
    "verify_defense",
]
