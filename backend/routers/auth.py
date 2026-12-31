import logging
import secrets

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response, status
from fastapi.responses import JSONResponse
from sqlalchemy import func, text
from sqlalchemy.orm import Session

from ..auth import dummy_verify_password, hash_password, verify_password
from ..database import get_db
from ..dvwa import check_dvwa_health
from ..models import Admin, Alert, Attempt, Attacker, Challenge, Defense, Defender, Moderator
from ..policy import Action, authorize, build_bff_session_context, is_role_allowed_on_plane, utc_now_naive
from ..schemas import (
    AccountDeleteRequest,
    AuthUserResponse,
    DvwaHealthResponse,
    LoginRequest,
    PasswordChangeRequest,
    RangesHealthResponse,
    RegisterRequest,
)
from ..targets import ADAPTERS
from ..security import (
    COOKIE_SECURE,
    ROLE_MODELS,
    AuthenticatedUser,
    check_rate_limit,
    clear_session_cookies,
    decode_jwt,
    extract_access_token,
    get_client_ip,
    get_current_user,
    get_current_user_silent_missing,
    get_plane_cookie_names,
    get_refresh_ttl_for_plane,
    is_session_family_persistent,
    issue_session_tokens,
    record_security_strike,
    resolve_request_plane,
    revoke_family,
    revoke_jti,
    rotate_refresh_token,
    set_session_cookies,
    validate_strong_password,
)
from ..services import (
    BffLoginResponse,
    BffSessionResponse,
    ensure_unique_credentials,
    is_ops_admin_request,
)
from ..tutor_engine import purge_user_pedagogy

logger = logging.getLogger("cyberforge.api")
router = APIRouter()
POLICY_VERSION = "2026-12-demo-v2"


def _enforce_health_rate_limit(request: Request) -> None:
    plane, _ = resolve_request_plane(request)
    limit = 180 if plane == "public" else 60
    check_rate_limit("health_ip", f"{plane}:{get_client_ip(request)}", limit=limit, window_seconds=60)


@router.get("/health", tags=["Health"])
def health_check():
    """Simple service liveness probe."""
    return {"status": "ok"}


@router.get("/health/db", tags=["Health"])
def health_db_check(request: Request, db: Session = Depends(get_db)):
    """Database connectivity probe running SELECT 1 (plane-isolated rate limit)."""
    _enforce_health_rate_limit(request)
    try:
        result = db.execute(text("SELECT 1")).scalar()
        if result == 1:
            return {"status": "ok", "database": "connected"}
        return {"status": "error", "database": "unexpected response"}
    except Exception:
        logger.exception("Database health probe failed")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database connection error",
        )


@router.get("/health/dvwa", response_model=DvwaHealthResponse, tags=["Health"])
def health_dvwa_check(request: Request, force: bool = Query(default=False)):
    """Live DVWA container reachability probe with 8s singleflight cache (admin-only ?force=1 bypass)."""
    _enforce_health_rate_limit(request)
    bypass_cache = bool(force) and is_ops_admin_request(request)
    return check_dvwa_health(force=bypass_cache)


@router.get("/health/ranges", response_model=RangesHealthResponse, tags=["Health"])
def health_ranges_check(request: Request, force: bool = Query(default=False)):
    """Combined DVWA + Modern + AI Range reachability probe with 8s singleflight cache (admin-only ?force=1)."""
    _enforce_health_rate_limit(request)
    bypass_cache = bool(force) and is_ops_admin_request(request)
    dvwa_health = ADAPTERS["dvwa"].health(force=bypass_cache)
    modern_health = ADAPTERS["modern"].health(force=bypass_cache)
    ai_health = ADAPTERS["ai"].health(force=bypass_cache)
    overall = (
        "ok"
        if (dvwa_health.get("reachable") and modern_health.get("reachable") and ai_health.get("reachable"))
        else "degraded"
    )
    return {
        "dvwa": dvwa_health,
        "modern": modern_health,
        "ai": ai_health,
        "overall_status": overall,
    }


@router.post("/api/auth/login", response_model=BffLoginResponse, tags=["Authentication"])
def login(req: LoginRequest, request: Request, response: Response, db: Session = Depends(get_db)):
    """Authenticate against the 4 account tables with Zero-Trust plane isolation."""
    ip = get_client_ip(request)
    plane, _ = resolve_request_plane(request)
    credential = req.username_or_email.strip()
    cred_lower = credential.lower()

    check_rate_limit("login_ip", f"{plane}:{ip}", limit=10, window_seconds=300)
    check_rate_limit("login_cred", f"{plane}:{cred_lower or 'empty'}", limit=6, window_seconds=300)

    plane_roles = ("moderator", "admin") if plane == "ops" else ("attacker", "defender")
    if req.account_type in ROLE_MODELS:
        if req.account_type not in plane_roles:
            dummy_verify_password(req.password)
            record_security_strike(ip, weight=1, reason=f"plane_login_mismatch:{plane}:{req.account_type}")
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid username/email or password",
            )
        roles_to_check = [req.account_type]
    else:
        roles_to_check = list(plane_roles)

    matched_user = None
    matched_role = None
    matched_id_attr = None
    for role_name in roles_to_check:
        model, id_attr = ROLE_MODELS[role_name]
        candidate = db.query(model).filter(
            (model.username == credential) | (func.lower(model.email) == cred_lower)
        ).first()
        if candidate is not None:
            matched_user = candidate
            matched_role = role_name
            matched_id_attr = id_attr
            break

    if matched_user is None:
        dummy_verify_password(req.password)
        record_security_strike(ip, weight=1, reason="login_failed")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid username/email or password",
        )

    if not verify_password(req.password, matched_user.password):
        record_security_strike(ip, weight=1, reason="login_failed")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid username/email or password",
        )

    if not is_role_allowed_on_plane(matched_role, plane):
        record_security_strike(ip, weight=1, reason=f"plane_login_mismatch:{plane}:{matched_role}")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid username/email or password",
        )

    user_id = getattr(matched_user, matched_id_attr)
    persistent = bool(req.remember_me) if plane == "public" else True
    tokens = issue_session_tokens(
        user_id,
        matched_role,
        matched_user.password,
        plane=plane,
        persistent=persistent,
    )
    set_session_cookies(response, tokens, plane=plane, persistent=tokens["persistent"])
    auth_user = AuthenticatedUser(
        id=user_id,
        role=matched_role,
        username=matched_user.username,
        email=matched_user.email,
        created_at=matched_user.created_at,
        jti=tokens["access_jti"],
        exp=float(tokens["access_exp"]),
        family_id=tokens["family_id"],
        plane=plane,
        age=getattr(matched_user, "age", None),
    )
    ctx = build_bff_session_context(auth_user, plane)
    return BffLoginResponse(
        status="success",
        message="Authentication successful",
        user=AuthUserResponse(
            id=user_id,
            username=matched_user.username,
            email=matched_user.email,
            role=matched_role,
            age=auth_user.age,
            created_at=matched_user.created_at,
        ),
        csrf_token=tokens["csrf_token"],
        access_token=None,
        access_expires_at=int(tokens["access_exp"]),
        persistent=tokens["persistent"],
        **ctx,
    )


@router.post("/api/auth/register", response_model=BffLoginResponse, status_code=status.HTTP_201_CREATED, tags=["Authentication"])
def register(req: RegisterRequest, request: Request, response: Response, db: Session = Depends(get_db)):
    """Register a new Attacker or Defender account on the public plane only."""
    ip = get_client_ip(request)
    plane, _ = resolve_request_plane(request)
    if plane == "ops":
        record_security_strike(ip, weight=2, reason="ops_plane_register_forbidden")
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Self-registration is disabled on the internal governance plane",
        )

    check_rate_limit("register_ip", ip, limit=5, window_seconds=600)

    username = req.username.strip()
    email = req.email.lower()
    # Scope public signup uniqueness to learner tables so Ops emails/usernames cannot be enumerated
    # (login() is strictly plane-scoped, so learner usernames cannot shadow Ops accounts).
    ensure_unique_credentials(db, username=username, email=email, models=(Attacker, Defender))

    model, id_attr = ROLE_MODELS[req.role]
    now = utc_now_naive()
    new_user = model(
        username=username,
        email=email,
        password=hash_password(req.password),
        age=req.age,
        accepted_terms_version=POLICY_VERSION,
        accepted_terms_at=now,
        created_at=now,
    )
    db.add(new_user)
    db.flush()
    user_id = getattr(new_user, id_attr)
    db.add(
        Alert(
            alert_type="GOVERNANCE_AUDIT",
            message=(
                f"[TERMS_ACCEPTED] user_id={user_id} role={req.role} "
                f"policy_version={POLICY_VERSION}"
            ),
            timestamp=now,
        )
    )
    db.commit()
    db.refresh(new_user)

    persistent = bool(req.remember_me) if plane == "public" else True
    tokens = issue_session_tokens(
        user_id,
        req.role,
        new_user.password,
        plane=plane,
        persistent=persistent,
    )
    set_session_cookies(response, tokens, plane=plane, persistent=tokens["persistent"])
    auth_user = AuthenticatedUser(
        id=user_id,
        role=req.role,
        username=new_user.username,
        email=new_user.email,
        created_at=new_user.created_at,
        jti=tokens["access_jti"],
        exp=float(tokens["access_exp"]),
        family_id=tokens["family_id"],
        plane=plane,
        age=new_user.age,
    )
    ctx = build_bff_session_context(auth_user, plane)
    return BffLoginResponse(
        status="success",
        message="Registration successful",
        user=AuthUserResponse(
            id=user_id,
            username=new_user.username,
            email=new_user.email,
            role=req.role,
            age=new_user.age,
            created_at=new_user.created_at,
        ),
        csrf_token=tokens["csrf_token"],
        access_token=None,
        access_expires_at=int(tokens["access_exp"]),
        persistent=tokens["persistent"],
        **ctx,
    )


@router.get("/api/auth/me", response_model=BffSessionResponse, tags=["Authentication"])
def get_me(
    request: Request,
    response: Response,
    current_user: AuthenticatedUser = Depends(get_current_user_silent_missing),
):
    """Return the authenticated user's current session, enforcing plane compatibility without missing-cookie strikes."""
    plane, _ = resolve_request_plane(request)
    if not is_role_allowed_on_plane(current_user.role, plane):
        resp = JSONResponse(
            status_code=status.HTTP_401_UNAUTHORIZED,
            content={"detail": "Session is not valid for this plane"},
        )
        clear_session_cookies(resp, plane)
        return resp

    is_persistent = is_session_family_persistent(current_user.family_id, plane=plane)
    _, _, csrf_cookie_name = get_plane_cookie_names(plane)
    csrf_token = (request.cookies.get(csrf_cookie_name) or "").strip()
    if not csrf_token:
        csrf_token = secrets.token_urlsafe(32)
        csrf_kwargs = {
            "key": csrf_cookie_name,
            "value": csrf_token,
            "httponly": False,
            "samesite": "lax",
            "secure": COOKIE_SECURE,
            "path": "/",
        }
        if is_persistent:
            csrf_kwargs["max_age"] = get_refresh_ttl_for_plane(plane)
        response.set_cookie(**csrf_kwargs)
    ctx = build_bff_session_context(current_user, plane)
    return BffSessionResponse(
        user=AuthUserResponse(
            id=current_user.id,
            username=current_user.username,
            email=current_user.email,
            role=current_user.role,
            age=current_user.age,
            created_at=current_user.created_at,
        ),
        csrf_token=csrf_token,
        access_expires_at=int(current_user.exp),
        persistent=is_persistent,
        **ctx,
    )


@router.post("/api/auth/refresh", response_model=BffSessionResponse, tags=["Authentication"])
def refresh_session(
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
):
    """Rotate refresh token cookie, detect reuse, verify plane compatibility, and clear dead cookies on 401."""
    ip = get_client_ip(request)
    plane, _ = resolve_request_plane(request)
    _, refresh_cookie_name, _ = get_plane_cookie_names(plane)
    refresh_token = (request.cookies.get(refresh_cookie_name) or "").strip()
    if not refresh_token:
        record_security_strike(ip, weight=1, reason="missing_refresh_token")
        err_resp = JSONResponse(
            status_code=status.HTTP_401_UNAUTHORIZED,
            content={"detail": "Refresh token missing"},
        )
        clear_session_cookies(err_resp, plane)
        return err_resp

    try:
        auth_user, tokens = rotate_refresh_token(refresh_token, db, expected_plane=plane)
    except HTTPException as exc:
        record_security_strike(ip, weight=2, reason="invalid_or_reused_refresh")
        err_resp = JSONResponse(
            status_code=exc.status_code,
            content={"detail": exc.detail},
        )
        clear_session_cookies(err_resp, plane)
        return err_resp

    if not is_role_allowed_on_plane(auth_user.role, plane):
        if auth_user.family_id:
            revoke_family(auth_user.family_id)
        record_security_strike(ip, weight=2, reason=f"plane_refresh_mismatch:{plane}:{auth_user.role}")
        err_resp = JSONResponse(
            status_code=status.HTTP_401_UNAUTHORIZED,
            content={"detail": "Session is not valid for this plane"},
        )
        clear_session_cookies(err_resp, plane)
        return err_resp

    set_session_cookies(response, tokens, plane=plane, persistent=tokens["persistent"])
    ctx = build_bff_session_context(auth_user, plane)
    return BffSessionResponse(
        user=AuthUserResponse(
            id=auth_user.id,
            username=auth_user.username,
            email=auth_user.email,
            role=auth_user.role,
            age=auth_user.age,
            created_at=auth_user.created_at,
        ),
        csrf_token=tokens["csrf_token"],
        access_expires_at=int(tokens["access_exp"]),
        persistent=tokens["persistent"],
        **ctx,
    )


@router.post("/api/auth/logout", tags=["Authentication"])
def logout(request: Request, response: Response):
    """Revoke active plane access/refresh tokens if present and clear that plane's session cookies."""
    plane, _ = resolve_request_plane(request)
    access_token, _ = extract_access_token(request, plane=plane)
    if access_token:
        try:
            payload = decode_jwt(access_token, expected_type="access", expected_plane=plane)
            revoke_jti(payload["jti"], float(payload["exp"]))
            fam = payload.get("fam")
            if isinstance(fam, str) and fam:
                revoke_family(fam)
        except HTTPException:
            pass

    _, refresh_cookie_name, _ = get_plane_cookie_names(plane)
    refresh_token = (request.cookies.get(refresh_cookie_name) or "").strip()
    if refresh_token:
        try:
            payload = decode_jwt(refresh_token, expected_type="refresh", expected_plane=plane)
            revoke_jti(payload["jti"], float(payload["exp"]))
            fam = payload.get("fam")
            if isinstance(fam, str) and fam:
                revoke_family(fam)
        except HTTPException:
            pass

    clear_session_cookies(response, plane)
    return {"status": "ok"}


@router.put("/api/auth/password", tags=["Authentication"])
def change_password(
    req: PasswordChangeRequest,
    request: Request,
    response: Response,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Verify current password, update bcrypt hash, and rotate session tokens."""
    if req.role is not None and req.role != current_user.role:
        record_security_strike(get_client_ip(request), weight=2, reason="password_change_idor")
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Cannot modify another account's password",
        )
    authorize(current_user, Action.ACCOUNT_SELF_MANAGE, request, owner_id=req.user_id)

    model, id_attr = ROLE_MODELS[current_user.role]
    user = db.query(model).filter(getattr(model, id_attr) == current_user.id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Account not found")

    if not verify_password(req.current_password, user.password):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Current password is incorrect")

    validate_strong_password(req.new_password, username=user.username, email=user.email)
    user.password = hash_password(req.new_password)
    db.commit()
    db.refresh(user)

    is_persistent = is_session_family_persistent(current_user.family_id, plane=current_user.plane)
    if current_user.jti:
        revoke_jti(current_user.jti, current_user.exp)
    if current_user.family_id:
        revoke_family(current_user.family_id)

    tokens = issue_session_tokens(
        current_user.id,
        current_user.role,
        user.password,
        plane=current_user.plane,
        persistent=is_persistent,
    )
    set_session_cookies(response, tokens, plane=current_user.plane, persistent=tokens["persistent"])
    return {
        "status": "success",
        "message": "Password updated successfully",
        "csrf_token": tokens["csrf_token"],
        "access_expires_at": int(tokens["access_exp"]),
        "persistent": tokens["persistent"],
    }


@router.delete("/api/auth/account", tags=["Authentication"])
def delete_own_account(
    req: AccountDeleteRequest,
    request: Request,
    response: Response,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Verify password, clean dependent rows, revoke session tokens, and delete own account."""
    if req.role is not None and req.role != current_user.role:
        record_security_strike(get_client_ip(request), weight=2, reason="account_delete_idor")
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Cannot delete another account",
        )
    authorize(current_user, Action.ACCOUNT_SELF_MANAGE, request, owner_id=req.user_id)

    model, id_attr = ROLE_MODELS[current_user.role]
    user = db.query(model).filter(getattr(model, id_attr) == current_user.id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Account not found")

    if not verify_password(req.password, user.password):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Incorrect password")

    if current_user.role == "admin":
        if db.query(Admin).count() <= 1:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot delete the last remaining admin account",
            )
        db.query(Moderator).filter(Moderator.admin_id == current_user.id).update(
            {Moderator.admin_id: None}, synchronize_session=False
        )
    elif current_user.role == "moderator":
        db.query(Attacker).filter(Attacker.moderator_id == current_user.id).update(
            {Attacker.moderator_id: None}, synchronize_session=False
        )
        db.query(Defender).filter(Defender.moderator_id == current_user.id).update(
            {Defender.moderator_id: None}, synchronize_session=False
        )
        db.query(Challenge).filter(Challenge.moderator_id == current_user.id).update(
            {Challenge.moderator_id: None}, synchronize_session=False
        )
    elif current_user.role == "attacker":
        db.query(Attempt).filter(Attempt.attacker_id == current_user.id).delete(synchronize_session=False)
    elif current_user.role == "defender":
        db.query(Defense).filter(Defense.defender_id == current_user.id).delete(synchronize_session=False)

    db.delete(user)
    db.commit()
    if current_user.role in {"attacker", "defender"}:
        purge_user_pedagogy(current_user.role, current_user.id)

    if current_user.jti:
        revoke_jti(current_user.jti, current_user.exp)
    if current_user.family_id:
        revoke_family(current_user.family_id)
    clear_session_cookies(response, current_user.plane)
    return {"status": "deleted", "role": current_user.role, "user_id": current_user.id}
