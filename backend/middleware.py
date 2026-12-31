import datetime
import hmac
import logging
import sys
import uuid
from urllib.parse import urlparse

import anyio
from fastapi import FastAPI, HTTPException, Request, Response, status
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from .database import SessionLocal
from .models import Alert
from .security import (
    CSRF_HEADER_NAME,
    check_ip_jail,
    decode_jwt,
    extract_access_token,
    get_client_ip,
    get_cors_origins_for_plane,
    get_plane_cookie_names,
    is_jti_revoked,
    record_security_strike,
    resolve_request_plane,
)

CANARY_EXACT_PATHS = frozenset(
    {
        "/.env",
        "/.git",
        "/.git/config",
        "/wp-admin",
        "/wp-login.php",
        "/phpinfo.php",
        "/actuator",
        "/graphql",
        "/api/debug",
        "/admin.php",
        "/server-status",
    }
)
_METHOD_OVERRIDE_HEADERS = ("x-http-method-override", "x-method-override", "x-original-method")


def _get_session_factory():
    main_mod = sys.modules.get("backend.main")
    return getattr(main_mod, "SessionLocal", SessionLocal) if main_mod is not None else SessionLocal


def apply_security_headers(response: Response, path: str) -> Response:
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    response.headers["Cross-Origin-Opener-Policy"] = "same-origin"
    response.headers["Cross-Origin-Resource-Policy"] = "same-origin"
    response.headers["Content-Security-Policy"] = (
        "default-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'self'"
    )
    if path.startswith("/api/") or path == "/api":
        response.headers["Cache-Control"] = "no-store"
        response.headers["Pragma"] = "no-cache"
    return response


def apply_plane_cors_headers(response: Response, request: Request, plane: str) -> Response:
    origin = (request.headers.get("origin") or "").strip().rstrip("/")
    allowed_origins = get_cors_origins_for_plane(plane)
    vary = response.headers.get("vary", "")
    if not vary:
        response.headers["Vary"] = "Origin"
    elif "origin" not in vary.lower():
        response.headers["Vary"] = f"{vary}, Origin"

    if origin and origin in allowed_origins:
        response.headers["Access-Control-Allow-Origin"] = origin
        response.headers["Access-Control-Allow-Credentials"] = "true"
    else:
        if "access-control-allow-origin" in response.headers:
            del response.headers["access-control-allow-origin"]
        if "access-control-allow-credentials" in response.headers:
            del response.headers["access-control-allow-credentials"]
    return response


def finalize_response(response: Response, request: Request, path: str, plane: str) -> Response:
    apply_security_headers(response, path)
    return apply_plane_cors_headers(response, request, plane)


def register_security_middleware_and_handlers(app: FastAPI, logger: logging.Logger) -> None:
    """Attach Ring 1/3/6 outermost HTTP security middleware and fail-closed exception handlers."""

    @app.middleware("http")
    async def security_middleware(request: Request, call_next):
        raw_path = request.url.path or "/"
        norm_path = raw_path.lower()
        trimmed_path = norm_path.rstrip("/") or "/"
        ip = get_client_ip(request)
        plane, plane_verified = resolve_request_plane(request)
        allowed_origins = get_cors_origins_for_plane(plane)
        origin = (request.headers.get("origin") or "").strip().rstrip("/")
        sec_fetch_site = (request.headers.get("sec-fetch-site") or "").strip().lower()

        if any(header in request.headers for header in _METHOD_OVERRIDE_HEADERS):
            return finalize_response(
                JSONResponse(
                    {"detail": "HTTP method override headers are not permitted"},
                    status_code=status.HTTP_405_METHOD_NOT_ALLOWED,
                ),
                request,
                raw_path,
                plane,
            )

        is_canary = (
            trimmed_path in CANARY_EXACT_PATHS
            or norm_path.startswith("/.git/")
            or norm_path.startswith("/.env.")
            or norm_path.startswith("/wp-admin/")
            or norm_path.startswith("/actuator/")
        )
        if is_canary:
            record_security_strike(ip, weight=4, reason=f"canary:{raw_path}")

            def _log_canary_alert() -> None:
                try:
                    session_factory = _get_session_factory()
                    with session_factory() as db:
                        db.add(
                            Alert(
                                challenge_id=None,
                                alert_type="RECON_BLOCKED",
                                message=f"Blocked recon probe {raw_path} from {ip}",
                                timestamp=datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None),
                            )
                        )
                        db.commit()
                except Exception:
                    pass

            await anyio.to_thread.run_sync(_log_canary_alert)
            return finalize_response(
                JSONResponse({"detail": "Not found"}, status_code=status.HTTP_404_NOT_FOUND),
                request,
                raw_path,
                plane,
            )

        try:
            check_ip_jail(ip)
        except HTTPException as exc:
            return finalize_response(
                JSONResponse({"detail": exc.detail}, status_code=exc.status_code, headers=exc.headers),
                request,
                raw_path,
                plane,
            )

        if request.method.upper() == "OPTIONS":
            if sec_fetch_site in {"cross-site", "same-site"}:
                return finalize_response(
                    JSONResponse({"detail": "Cross-origin preflight forbidden"}, status_code=status.HTTP_403_FORBIDDEN),
                    request,
                    raw_path,
                    plane,
                )
            if origin and origin in allowed_origins:
                preflight = Response(status_code=status.HTTP_204_NO_CONTENT)
                preflight.headers["Access-Control-Allow-Methods"] = "GET, POST, PUT, DELETE, OPTIONS"
                preflight.headers["Access-Control-Allow-Headers"] = "Content-Type, Authorization, X-CyberForge-CSRF"
                preflight.headers["Access-Control-Max-Age"] = "600"
                return finalize_response(preflight, request, raw_path, plane)
            return finalize_response(
                JSONResponse({"detail": "Origin not allowed for this plane"}, status_code=status.HTTP_403_FORBIDDEN),
                request,
                raw_path,
                plane,
            )

        if raw_path.startswith("/api") and sec_fetch_site in {"cross-site", "same-site"}:
            record_security_strike(ip, weight=2, reason=f"fetch_metadata_{sec_fetch_site}")
            return finalize_response(
                JSONResponse(
                    {"detail": "Cross-site and same-site API requests are forbidden"},
                    status_code=status.HTTP_403_FORBIDDEN,
                ),
                request,
                raw_path,
                plane,
            )

        if raw_path.startswith("/api") and origin and origin not in allowed_origins:
            record_security_strike(ip, weight=2, reason="cors_plane_origin_mismatch")
            return finalize_response(
                JSONResponse({"detail": "Origin not allowed for this plane"}, status_code=status.HTTP_403_FORBIDDEN),
                request,
                raw_path,
                plane,
            )

        if request.method.upper() in {"POST", "PUT", "DELETE", "PATCH"}:
            if trimmed_path == "/api/auth/register" and plane == "ops":
                record_security_strike(ip, weight=2, reason="ops_plane_register_forbidden")
                return finalize_response(
                    JSONResponse(
                        {"detail": "Self-registration is disabled on the internal governance plane"},
                        status_code=status.HTTP_403_FORBIDDEN,
                    ),
                    request,
                    raw_path,
                    plane,
                )

            auth_routes = {"/api/auth/login", "/api/auth/register", "/api/auth/refresh", "/api/auth/logout"}
            bearer_token, has_bearer = extract_access_token(request, plane=plane)
            access_cookie_name, refresh_cookie_name, csrf_cookie_name = get_plane_cookie_names(plane)
            has_plane_cookies = bool(
                (request.cookies.get(access_cookie_name) or "").strip()
                or (request.cookies.get(refresh_cookie_name) or "").strip()
            )
            is_valid_stateless_bearer = False
            if has_bearer and bearer_token and trimmed_path not in auth_routes and not has_plane_cookies:
                try:
                    bearer_payload = decode_jwt(bearer_token, expected_type="access", expected_plane=plane)
                    if not is_jti_revoked(bearer_payload["jti"]):
                        is_valid_stateless_bearer = True
                except HTTPException:
                    is_valid_stateless_bearer = False

            if not is_valid_stateless_bearer:
                if sec_fetch_site and sec_fetch_site != "same-origin":
                    record_security_strike(ip, weight=2, reason=f"csrf_fetch_site_{sec_fetch_site}")
                    return finalize_response(
                        JSONResponse({"detail": "Same-origin request required"}, status_code=status.HTTP_403_FORBIDDEN),
                        request,
                        raw_path,
                        plane,
                    )

                referer = (request.headers.get("referer") or "").strip()
                if origin:
                    if origin not in allowed_origins:
                        record_security_strike(ip, weight=2, reason="csrf_bad_origin")
                        return finalize_response(
                            JSONResponse({"detail": "Origin not allowed"}, status_code=status.HTTP_403_FORBIDDEN),
                            request,
                            raw_path,
                            plane,
                        )
                elif referer:
                    parsed_ref = urlparse(referer)
                    ref_origin = (
                        f"{parsed_ref.scheme}://{parsed_ref.netloc}"
                        if parsed_ref.scheme and parsed_ref.netloc
                        else ""
                    )
                    if ref_origin not in allowed_origins:
                        record_security_strike(ip, weight=2, reason="csrf_bad_referer")
                        return finalize_response(
                            JSONResponse({"detail": "Referer origin not allowed"}, status_code=status.HTTP_403_FORBIDDEN),
                            request,
                            raw_path,
                            plane,
                        )
                elif not (plane_verified and sec_fetch_site == "same-origin"):
                    record_security_strike(ip, weight=2, reason="csrf_missing_origin")
                    return finalize_response(
                        JSONResponse(
                            {"detail": "Origin or same-origin Fetch Metadata required"},
                            status_code=status.HTTP_403_FORBIDDEN,
                        ),
                        request,
                        raw_path,
                        plane,
                    )

                if trimmed_path not in {"/api/auth/login", "/api/auth/register"}:
                    csrf_header = (request.headers.get(CSRF_HEADER_NAME) or "").strip()
                    csrf_cookie = (request.cookies.get(csrf_cookie_name) or "").strip()
                    safe_logout_missing_cookie = (
                        trimmed_path == "/api/auth/logout"
                        and not csrf_cookie
                        and not csrf_header
                        and not has_bearer
                        and sec_fetch_site == "same-origin"
                        and (not origin or origin in allowed_origins)
                    )
                    if not safe_logout_missing_cookie and (
                        not csrf_header or not csrf_cookie or not hmac.compare_digest(csrf_header, csrf_cookie)
                    ):
                        record_security_strike(ip, weight=2, reason="csrf_token_mismatch")
                        return finalize_response(
                            JSONResponse({"detail": "CSRF validation failed"}, status_code=status.HTTP_403_FORBIDDEN),
                            request,
                            raw_path,
                            plane,
                        )

        try:
            response = await call_next(request)
        except Exception:
            err_id = uuid.uuid4().hex[:12]
            logger.exception("Unhandled error [%s] on %s %s", err_id, request.method, raw_path)
            return finalize_response(
                JSONResponse(
                    status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                    content={"detail": "Internal server error", "error_id": err_id},
                ),
                request,
                raw_path,
                plane,
            )
        return finalize_response(response, request, raw_path, plane)

    @app.exception_handler(RequestValidationError)
    async def validation_exception_handler(request: Request, exc: RequestValidationError):
        errors = exc.errors()
        if any(err.get("type") == "extra_forbidden" for err in errors):
            record_security_strike(get_client_ip(request), weight=2, reason="mass_assignment_probe")
        return JSONResponse(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            content={"detail": jsonable_encoder(errors)},
        )

    @app.exception_handler(ValueError)
    async def value_error_handler(request: Request, exc: ValueError):
        return JSONResponse(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            content={"detail": str(exc)},
        )

    @app.exception_handler(Exception)
    async def global_exception_handler(request: Request, exc: Exception):
        err_id = uuid.uuid4().hex[:12]
        logger.exception("Unhandled error [%s] on %s %s", err_id, request.method, request.url.path)
        plane, _ = resolve_request_plane(request)
        return finalize_response(
            JSONResponse(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                content={"detail": "Internal server error", "error_id": err_id},
            ),
            request,
            request.url.path or "/",
            plane,
        )
