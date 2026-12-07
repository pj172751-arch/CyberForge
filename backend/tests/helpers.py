from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

import backend.main as main_mod
import backend.security as sec
from backend.database import Base, get_db


def create_test_engine():
    """Create an isolated in-memory SQLite engine for FastAPI unittest suites."""
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(bind=engine)
    return engine


def bind_test_session(engine):
    """Bind app get_db and SessionLocal to an isolated in-memory SQLite engine."""
    testing_session_local = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    orig_session_local = main_mod.SessionLocal
    main_mod.SessionLocal = testing_session_local

    def override_get_db():
        db = testing_session_local()
        try:
            yield db
        finally:
            db.close()

    main_mod.app.dependency_overrides[get_db] = override_get_db
    return testing_session_local, orig_session_local


def restore_test_session(orig_session_local):
    """Restore original SessionLocal and dependency overrides on teardown."""
    main_mod.app.dependency_overrides.clear()
    main_mod.SessionLocal = orig_session_local


def clear_security_state():
    """Reset in-memory IP jail, rate limits, and token revocation tables between tests."""
    with sec._jail_lock:
        sec._ip_strikes.clear()
        sec._jailed_ips.clear()
    with sec._rate_limit_lock:
        sec._rate_buckets.clear()
    with sec._revocation_lock:
        sec._revoked_jtis.clear()
        sec._refresh_families.clear()


def plane_headers(plane: str, sig_override: str | None = None) -> dict:
    """Build signed BFF plane headers matching the Nginx / Vite gateway contract."""
    sig = sig_override if sig_override is not None else sec.compute_plane_signature(plane)
    return {
        "X-CyberForge-Plane": plane,
        "X-CyberForge-Gateway-Sig": sig,
    }


def origin_for_plane(plane: str) -> str:
    """Return canonical gateway origin for a plane."""
    return "http://127.0.0.1:8443" if plane == "ops" else "http://127.0.0.1:8080"


def login_with_plane(app, username: str, password: str, plane: str, client_ip: str | None = None):
    """Open an isolated TestClient and log into the specified gateway plane."""
    client = TestClient(app)
    headers = {
        **plane_headers(plane),
        "Origin": origin_for_plane(plane),
        "Sec-Fetch-Site": "same-origin",
    }
    if client_ip:
        headers["X-Real-IP"] = client_ip
    res = client.post(
        "/api/auth/login",
        json={"username_or_email": username, "password": password},
        headers=headers,
    )
    body = res.json() if res.content else {}
    return client, (body if res.status_code == 200 else {"status_code": res.status_code, "body": body})
