import base64
import collections
import datetime
import hashlib
import hmac
import ipaddress
import json
import math
import os
import re
import secrets
import threading
import time
from dataclasses import dataclass
from typing import Dict, Optional, Tuple, Type

from fastapi import Depends, HTTPException, Request, Response, status
from sqlalchemy.orm import Session

from .database import get_db
from .models import Admin, Attacker, Defender, Moderator

ACCESS_COOKIE_NAME = "cyberforge_pub_session"
REFRESH_COOKIE_NAME = "cyberforge_pub_refresh"
CSRF_COOKIE_NAME = "cyberforge_pub_csrf"
CSRF_HEADER_NAME = "X-CyberForge-CSRF"
PLANE_HEADER_NAME = "X-CyberForge-Plane"
GATEWAY_SIG_HEADER_NAME = "X-CyberForge-Gateway-Sig"

PLANE_COOKIE_NAMES: Dict[str, Tuple[str, str, str]] = {
    "public": ("cyberforge_pub_session", "cyberforge_pub_refresh", "cyberforge_pub_csrf"),
    "ops": ("cyberforge_ops_session", "cyberforge_ops_refresh", "cyberforge_ops_csrf"),
}

JWT_ISSUER = "cyberforge"
JWT_AUDIENCE = "cyberforge-ui"

ACCESS_TOKEN_TTL = int(os.getenv("ACCESS_TOKEN_TTL", "900"))
REFRESH_TOKEN_TTL = int(os.getenv("REFRESH_TOKEN_TTL", "604800"))
OPS_REFRESH_TOKEN_TTL = int(os.getenv("OPS_REFRESH_TOKEN_TTL", "43200"))
COOKIE_SECURE = os.getenv("COOKIE_SECURE", "false").strip().lower() == "true"
TRUST_PROXY_HEADERS = os.getenv("TRUST_PROXY_HEADERS", "false").strip().lower() == "true"

_EPHEMERAL_JWT_SECRET = secrets.token_urlsafe(48)
_EPHEMERAL_GATEWAY_SECRET = secrets.token_urlsafe(48)

_raw_jwt_secret = os.getenv("JWT_SECRET", "").strip()
if len(_raw_jwt_secret) < 32:
    if COOKIE_SECURE:
        raise RuntimeError("JWT_SECRET (>=32 chars) must be explicitly configured when COOKIE_SECURE=true")
    JWT_SECRET = _EPHEMERAL_JWT_SECRET
    print(
        "[CyberForge Security Warning] JWT_SECRET env var missing or shorter than 32 chars; "
        "using ephemeral random JWT_SECRET for this process (sessions will invalidate on restart)."
    )
else:
    JWT_SECRET = _raw_jwt_secret

_raw_gateway_secret = os.getenv("CYBERFORGE_GATEWAY_SECRET", "").strip()
if len(_raw_gateway_secret) < 32:
    if COOKIE_SECURE:
        raise RuntimeError(
            "CYBERFORGE_GATEWAY_SECRET (>=32 chars) must be explicitly configured when COOKIE_SECURE=true"
        )
    CYBERFORGE_GATEWAY_SECRET = _EPHEMERAL_GATEWAY_SECRET
    print(
        "[CyberForge Security Warning] CYBERFORGE_GATEWAY_SECRET env var missing or shorter than 32 chars; "
        "using ephemeral dev gateway secret."
    )
else:
    CYBERFORGE_GATEWAY_SECRET = _raw_gateway_secret

DEFAULT_PUBLIC_CORS_ORIGINS: Tuple[str, ...] = (
    "http://127.0.0.1:5173",
    "http://localhost:5173",
    "http://127.0.0.1:8080",
    "http://localhost:8080",
)

DEFAULT_OPS_CORS_ORIGINS: Tuple[str, ...] = (
    "http://127.0.0.1:5174",
    "http://localhost:5174",
    "http://127.0.0.1:8443",
    "http://localhost:8443",
)

DEFAULT_CORS_ORIGINS: Tuple[str, ...] = DEFAULT_PUBLIC_CORS_ORIGINS + DEFAULT_OPS_CORS_ORIGINS

ROLE_MODELS: Dict[str, Tuple[Type, str]] = {
    "attacker": (Attacker, "attacker_id"),
    "defender": (Defender, "defender_id"),
    "moderator": (Moderator, "moderator_id"),
    "admin": (Admin, "admin_id"),
}

_B64URL_RE = re.compile(r"^[A-Za-z0-9_-]+$")

_COMMON_BREACHED_PASSWORDS = frozenset(
    {
        "password123",
        "password1234",
        "password123!",
        "1234567890",
        "12345678901",
        "123456789012",
        "admin12345",
        "admin123456",
        "adminadmin1",
        "qwerty1234",
        "qwerty12345",
        "cyberforge1",
        "cyberforge123",
        "letmein1234",
        "welcome123",
        "welcome1234",
        "changeme123",
        "iloveyou123",
        "passw0rd123",
        "p@ssword123",
    }
)

_revocation_lock = threading.Lock()
_revoked_jtis: Dict[str, float] = {}
_refresh_families: Dict[str, dict] = {}

_rate_limit_lock = threading.Lock()
_rate_buckets: Dict[Tuple[str, str], collections.deque] = {}

_jail_lock = threading.Lock()
_ip_strikes: Dict[str, collections.deque] = {}
_jailed_ips: Dict[str, float] = {}

_STRIKE_WINDOW_SECONDS = 600.0
_MAX_IN_MEMORY_ENTRIES = 10_000


def _trim_dict_to_cap(mapping: dict, max_entries: int = _MAX_IN_MEMORY_ENTRIES) -> None:
    """Evict oldest keys when an in-memory security table reaches capacity."""
    while len(mapping) >= max_entries:
        oldest_key = next(iter(mapping))
        del mapping[oldest_key]


def _prune_rate_buckets_locked(now: float) -> None:
    empty_keys = [k for k, dq in _rate_buckets.items() if not dq or dq[-1] <= now - 3600.0]
    for k in empty_keys:
        del _rate_buckets[k]
    _trim_dict_to_cap(_rate_buckets)


def _prune_jail_state_locked(now: float) -> None:
    strike_cutoff = now - _STRIKE_WINDOW_SECONDS
    stale_strikes = [k for k, dq in _ip_strikes.items() if not dq or dq[-1][0] <= strike_cutoff]
    for k in stale_strikes:
        del _ip_strikes[k]
    expired_jail = [k for k, until in _jailed_ips.items() if until <= now]
    for k in expired_jail:
        del _jailed_ips[k]
    _trim_dict_to_cap(_ip_strikes)
    _trim_dict_to_cap(_jailed_ips)


@dataclass
class AuthenticatedUser:
    id: int
    role: str
    username: str
    email: str
    created_at: datetime.datetime
    jti: str
    exp: float
    family_id: Optional[str] = None
    plane: str = "public"
    age: Optional[int] = None


def get_plane_cookie_names(plane: str) -> Tuple[str, str, str]:
    """Return (session_cookie, refresh_cookie, csrf_cookie) isolated to the given plane."""
    return PLANE_COOKIE_NAMES["ops"] if plane == "ops" else PLANE_COOKIE_NAMES["public"]


def get_refresh_ttl_for_plane(plane: str) -> int:
    """Return the refresh token TTL in seconds for the given gateway plane."""
    return OPS_REFRESH_TOKEN_TTL if plane == "ops" else REFRESH_TOKEN_TTL


def is_session_family_persistent(family_id: Optional[str], plane: str = "public") -> bool:
    """Return whether the session family uses persistent cookies (ops plane is always persistent)."""
    if plane == "ops":
        return True
    if not family_id:
        return True
    with _revocation_lock:
        family = _refresh_families.get(family_id)
        if family is None:
            return True
        return bool(family.get("persistent", True))


def _b64url_encode(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def _b64url_decode(segment: str) -> bytes:
    if not isinstance(segment, str) or not segment or not _B64URL_RE.fullmatch(segment):
        raise ValueError("Invalid base64url segment")
    padded = segment + ("=" * (-len(segment) % 4))
    return base64.urlsafe_b64decode(padded.encode("ascii"))


def compute_password_fingerprint(password_hash: str) -> str:
    """Compute a short HMAC fingerprint of the stored password hash."""
    return hmac.new(
        JWT_SECRET.encode("utf-8"),
        (password_hash or "").encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()[:16]


def encode_jwt(payload: dict) -> str:
    """Encode and HS256-sign a JWT payload using pure Python stdlib."""
    header = {"alg": "HS256", "typ": "JWT"}
    header_b64 = _b64url_encode(
        json.dumps(header, separators=(",", ":"), sort_keys=True).encode("utf-8")
    )
    payload_b64 = _b64url_encode(
        json.dumps(payload, separators=(",", ":"), sort_keys=True).encode("utf-8")
    )
    signing_input = f"{header_b64}.{payload_b64}".encode("ascii")
    sig = hmac.new(JWT_SECRET.encode("utf-8"), signing_input, hashlib.sha256).digest()
    return f"{header_b64}.{payload_b64}.{_b64url_encode(sig)}"


def decode_jwt(token: str, expected_type: str, expected_plane: Optional[str] = None) -> dict:
    """Verify an HS256 JWT strictly and return its validated claims."""
    exc_unauth = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid or expired token",
    )
    if not isinstance(token, str) or token.count(".") != 2:
        raise exc_unauth

    header_b64, payload_b64, sig_b64 = token.split(".")
    if not header_b64 or not payload_b64 or not sig_b64:
        raise exc_unauth

    try:
        header = json.loads(_b64url_decode(header_b64).decode("utf-8"))
        if not isinstance(header, dict):
            raise ValueError("Invalid header")
        if header.get("alg") != "HS256" or header.get("typ") != "JWT":
            raise ValueError("Unsupported JWT header")

        signing_input = f"{header_b64}.{payload_b64}".encode("ascii")
        expected_sig = hmac.new(
            JWT_SECRET.encode("utf-8"), signing_input, hashlib.sha256
        ).digest()
        expected_sig_b64 = _b64url_encode(expected_sig)
        if not hmac.compare_digest(expected_sig_b64, sig_b64):
            raise ValueError("Signature mismatch")

        payload = json.loads(_b64url_decode(payload_b64).decode("utf-8"))
        if not isinstance(payload, dict):
            raise ValueError("Invalid payload")
    except Exception:
        raise exc_unauth

    now = time.time()
    if payload.get("iss") != JWT_ISSUER or payload.get("aud") != JWT_AUDIENCE:
        raise exc_unauth
    if payload.get("typ") != expected_type:
        raise exc_unauth

    token_plane = payload.get("plane")
    if token_plane not in {"public", "ops"}:
        raise exc_unauth
    if expected_plane is not None and token_plane != expected_plane:
        raise exc_unauth

    exp = payload.get("exp")
    iat = payload.get("iat")
    if isinstance(exp, bool) or not isinstance(exp, (int, float)) or not math.isfinite(exp):
        raise exc_unauth
    if isinstance(iat, bool) or not isinstance(iat, (int, float)) or not math.isfinite(iat):
        raise exc_unauth
    if float(exp) <= now or float(iat) > now + 30.0:
        raise exc_unauth

    sub = payload.get("sub")
    if isinstance(sub, bool) or sub is None:
        raise exc_unauth
    try:
        sub_int = int(sub)
        if sub_int <= 0 or str(sub_int) != str(sub).strip():
            raise ValueError("Invalid sub")
    except (TypeError, ValueError):
        raise exc_unauth

    role = payload.get("role")
    if not isinstance(role, str) or role not in ROLE_MODELS:
        raise exc_unauth

    jti = payload.get("jti")
    pwd_fp = payload.get("pwd_fp")
    if not isinstance(jti, str) or not jti or not isinstance(pwd_fp, str) or not pwd_fp:
        raise exc_unauth

    if expected_type == "refresh":
        fam = payload.get("fam")
        if not isinstance(fam, str) or not fam:
            raise exc_unauth

    return payload


def _prune_revocation_state_locked(now: float) -> None:
    expired_jtis = [k for k, exp in _revoked_jtis.items() if exp <= now]
    for k in expired_jtis:
        del _revoked_jtis[k]

    expired_fams = [k for k, fam in _refresh_families.items() if fam.get("expires_at", 0.0) <= now]
    for k in expired_fams:
        del _refresh_families[k]

    _trim_dict_to_cap(_revoked_jtis)
    _trim_dict_to_cap(_refresh_families)


def revoke_jti(jti: str, exp: float) -> None:
    """Add a token JTI to the thread-safe denylist until its expiry."""
    if not jti:
        return
    now = time.time()
    with _revocation_lock:
        _prune_revocation_state_locked(now)
        exp_f = float(exp)
        if exp_f > now:
            _revoked_jtis[jti] = max(_revoked_jtis.get(jti, 0.0), exp_f)


def is_jti_revoked(jti: str) -> bool:
    """Check whether a JTI is currently revoked, pruning expired entries."""
    if not jti:
        return True
    now = time.time()
    with _revocation_lock:
        _prune_revocation_state_locked(now)
        return jti in _revoked_jtis


def _issue_session_tokens_locked(
    user_id: int,
    role: str,
    password_hash: str,
    family_id: Optional[str] = None,
    plane: str = "public",
    persistent: bool = True,
) -> dict:
    now = time.time()
    _prune_revocation_state_locked(now)
    norm_plane = "ops" if plane == "ops" else "public"
    fam = family_id or secrets.token_urlsafe(24)
    access_jti = secrets.token_urlsafe(24)
    refresh_jti = secrets.token_urlsafe(24)
    csrf_token = secrets.token_urlsafe(32)
    refresh_ttl = get_refresh_ttl_for_plane(norm_plane)
    is_persistent = bool(persistent) if norm_plane == "public" else True
    access_exp = now + ACCESS_TOKEN_TTL
    refresh_exp = now + refresh_ttl
    pwd_fp = compute_password_fingerprint(password_hash)

    access_payload = {
        "iss": JWT_ISSUER,
        "aud": JWT_AUDIENCE,
        "typ": "access",
        "plane": norm_plane,
        "sub": str(user_id),
        "role": role,
        "jti": access_jti,
        "fam": fam,
        "pwd_fp": pwd_fp,
        "iat": now,
        "exp": access_exp,
    }
    refresh_payload = {
        "iss": JWT_ISSUER,
        "aud": JWT_AUDIENCE,
        "typ": "refresh",
        "plane": norm_plane,
        "sub": str(user_id),
        "role": role,
        "jti": refresh_jti,
        "fam": fam,
        "pwd_fp": pwd_fp,
        "iat": now,
        "exp": refresh_exp,
    }

    existing_family = _refresh_families.get(fam)
    if existing_family is None:
        # ponytail: _refresh_families lives in single-process RAM (ceiling: 10_000 entries, clears on Uvicorn restart) under frozen 8-table models.py; upgrade: Postgres refresh_sessions table in M4 V2.
        _refresh_families[fam] = {
            "user_id": int(user_id),
            "role": role,
            "plane": norm_plane,
            "current_jti": refresh_jti,
            "used_jtis": set(),
            "prev_jti": None,
            "rotated_at": 0.0,
            "grace_uses": 0,
            "last_tokens": None,
            "persistent": is_persistent,
            "active_access_jti": access_jti,
            "active_access_exp": access_exp,
            "active_refresh_exp": refresh_exp,
            "revoked": False,
            "expires_at": refresh_exp,
        }
    else:
        existing_family["user_id"] = int(user_id)
        existing_family["role"] = role
        existing_family["plane"] = norm_plane
        existing_family["current_jti"] = refresh_jti
        existing_family["persistent"] = is_persistent
        existing_family["active_access_jti"] = access_jti
        existing_family["active_access_exp"] = access_exp
        existing_family["active_refresh_exp"] = refresh_exp
        existing_family["revoked"] = False
        existing_family["expires_at"] = max(existing_family.get("expires_at", 0.0), refresh_exp)

    return {
        "access_token": encode_jwt(access_payload),
        "refresh_token": encode_jwt(refresh_payload),
        "csrf_token": csrf_token,
        "family_id": fam,
        "plane": norm_plane,
        "access_jti": access_jti,
        "refresh_jti": refresh_jti,
        "access_exp": access_exp,
        "refresh_exp": refresh_exp,
        "refresh_ttl": refresh_ttl,
        "persistent": is_persistent,
    }


def issue_session_tokens(
    user_id: int,
    role: str,
    password_hash: str,
    family_id: Optional[str] = None,
    plane: str = "public",
    persistent: bool = True,
) -> dict:
    """Issue a new access, refresh, and CSRF token tuple bound to a session family and plane."""
    with _revocation_lock:
        return _issue_session_tokens_locked(
            user_id,
            role,
            password_hash,
            family_id=family_id,
            plane=plane,
            persistent=persistent,
        )


def _revoke_family_locked(family_id: str, now: float) -> None:
    family = _refresh_families.get(family_id)
    if not family:
        return
    family["revoked"] = True
    family["last_tokens"] = None
    cur_jti = family.get("current_jti")
    cur_exp = float(family.get("active_refresh_exp", 0.0))
    if cur_jti and cur_exp > now:
        _revoked_jtis[cur_jti] = max(_revoked_jtis.get(cur_jti, 0.0), cur_exp)
    acc_jti = family.get("active_access_jti")
    acc_exp = float(family.get("active_access_exp", 0.0))
    if acc_jti and acc_exp > now:
        _revoked_jtis[acc_jti] = max(_revoked_jtis.get(acc_jti, 0.0), acc_exp)


def revoke_family(family_id: str) -> None:
    """Revoke an entire refresh token family and its active tokens."""
    if not family_id:
        return
    now = time.time()
    with _revocation_lock:
        _prune_revocation_state_locked(now)
        _revoke_family_locked(family_id, now)


def rotate_refresh_token(
    refresh_token: str,
    db: Session,
    expected_plane: str = "public",
) -> Tuple[AuthenticatedUser, dict]:
    """Verify a refresh JWT against expected_plane, enforce one-time-use rotation, and issue new tokens."""
    norm_plane = "ops" if expected_plane == "ops" else "public"
    payload = decode_jwt(refresh_token, expected_type="refresh", expected_plane=norm_plane)
    user_id = int(payload["sub"])
    role = payload["role"]
    jti = payload["jti"]
    fam = payload["fam"]
    pwd_fp = payload["pwd_fp"]
    exp = float(payload["exp"])

    model, id_attr = ROLE_MODELS[role]
    row = db.query(model).filter(getattr(model, id_attr) == user_id).first()
    if row is None or not hmac.compare_digest(compute_password_fingerprint(row.password), pwd_fp):
        revoke_family(fam)
        revoke_jti(jti, exp)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired session",
        )

    with _revocation_lock:
        now = time.time()
        _prune_revocation_state_locked(now)
        family = _refresh_families.get(fam)
        if family is not None and family.get("plane") != norm_plane:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Session is not valid for this plane",
            )
        # RFC 9700 §4.14.2: 5s single-step concurrency leeway for multi-tab refresh races.
        if (
            family is not None
            and not family.get("revoked")
            and family.get("user_id") == user_id
            and family.get("role") == role
            and family.get("plane") == norm_plane
            and jti == family.get("prev_jti")
            and (now - float(family.get("rotated_at", 0.0))) <= 5.0
            and int(family.get("grace_uses", 0)) < 2
            and isinstance(family.get("last_tokens"), dict)
        ):
            family["grace_uses"] = int(family.get("grace_uses", 0)) + 1
            cached_tokens = dict(family["last_tokens"])
            auth_user = AuthenticatedUser(
                id=getattr(row, id_attr),
                role=role,
                username=row.username,
                email=row.email,
                created_at=row.created_at,
                jti=cached_tokens["access_jti"],
                exp=float(cached_tokens["access_exp"]),
                family_id=fam,
                plane=norm_plane,
                age=getattr(row, "age", None),
            )
            return auth_user, cached_tokens

        if jti in _revoked_jtis:
            _revoke_family_locked(fam, now)
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Session invalidated due to token reuse",
            )
        if family is None:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid or expired session",
            )
        if (
            family.get("revoked")
            or jti in family.get("used_jtis", set())
            or family.get("current_jti") != jti
            or family.get("user_id") != user_id
            or family.get("role") != role
        ):
            _revoke_family_locked(fam, now)
            if exp > now:
                _revoked_jtis[jti] = max(_revoked_jtis.get(jti, 0.0), exp)
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Session invalidated due to token reuse",
            )

        is_persistent = bool(family.get("persistent", True))
        family["used_jtis"].add(jti)
        if exp > now:
            _revoked_jtis[jti] = max(_revoked_jtis.get(jti, 0.0), exp)
        family["prev_jti"] = jti
        family["rotated_at"] = now
        family["grace_uses"] = 0
        tokens = _issue_session_tokens_locked(
            user_id,
            role,
            row.password,
            family_id=fam,
            plane=norm_plane,
            persistent=is_persistent,
        )
        family["last_tokens"] = dict(tokens)

    auth_user = AuthenticatedUser(
        id=getattr(row, id_attr),
        role=role,
        username=row.username,
        email=row.email,
        created_at=row.created_at,
        jti=tokens["access_jti"],
        exp=float(tokens["access_exp"]),
        family_id=fam,
        plane=norm_plane,
        age=getattr(row, "age", None),
    )
    return auth_user, tokens


def set_session_cookies(
    response: Response,
    tokens: dict,
    plane: Optional[str] = None,
    persistent: Optional[bool] = None,
) -> None:
    """Attach plane-namespaced HttpOnly session/refresh cookies and CSRF cookie."""
    norm_plane = "ops" if (plane or tokens.get("plane")) == "ops" else "public"
    access_cookie, refresh_cookie, csrf_cookie = get_plane_cookie_names(norm_plane)
    is_persistent = bool(tokens.get("persistent", True)) if persistent is None else bool(persistent)
    if norm_plane == "ops":
        is_persistent = True
    refresh_ttl = int(tokens.get("refresh_ttl") or get_refresh_ttl_for_plane(norm_plane))

    access_kwargs = {
        "key": access_cookie,
        "value": tokens["access_token"],
        "httponly": True,
        "samesite": "lax",
        "secure": COOKIE_SECURE,
        "path": "/",
    }
    refresh_kwargs = {
        "key": refresh_cookie,
        "value": tokens["refresh_token"],
        "httponly": True,
        "samesite": "lax",
        "secure": COOKIE_SECURE,
        "path": "/api/auth",
    }
    csrf_kwargs = {
        "key": csrf_cookie,
        "value": tokens["csrf_token"],
        "httponly": False,
        "samesite": "lax",
        "secure": COOKIE_SECURE,
        "path": "/",
    }
    if is_persistent:
        access_kwargs["max_age"] = ACCESS_TOKEN_TTL
        refresh_kwargs["max_age"] = refresh_ttl
        csrf_kwargs["max_age"] = refresh_ttl

    response.set_cookie(**access_kwargs)
    response.set_cookie(**refresh_kwargs)
    response.set_cookie(**csrf_kwargs)


def clear_session_cookies(response: Response, plane: str = "public") -> None:
    """Expire plane-namespaced authentication and CSRF cookies with matching attributes."""
    access_cookie, refresh_cookie, csrf_cookie = get_plane_cookie_names(plane)
    response.delete_cookie(
        key=access_cookie,
        path="/",
        httponly=True,
        samesite="lax",
        secure=COOKIE_SECURE,
    )
    response.delete_cookie(
        key=refresh_cookie,
        path="/api/auth",
        httponly=True,
        samesite="lax",
        secure=COOKIE_SECURE,
    )
    response.delete_cookie(
        key=csrf_cookie,
        path="/",
        httponly=False,
        samesite="lax",
        secure=COOKIE_SECURE,
    )


def _split_origins(raw: str) -> list[str]:
    return [
        origin.strip().rstrip("/")
        for origin in raw.split(",")
        if origin.strip() and origin.strip() != "*"
    ]


def get_cors_origins_for_plane(plane: str) -> list[str]:
    """Return strict per-plane CORS/CSRF origin allowlist (never cross-contaminate public and ops)."""
    norm_plane = "ops" if plane == "ops" else "public"
    if norm_plane == "ops":
        env_origins = _split_origins(os.getenv("CORS_OPS_ORIGINS", ""))
        if COOKIE_SECURE:
            return env_origins if env_origins else list(DEFAULT_OPS_CORS_ORIGINS)
        merged: list[str] = []
        for origin in (*env_origins, *DEFAULT_OPS_CORS_ORIGINS):
            if origin not in merged:
                merged.append(origin)
        return merged

    raw_public = os.getenv("CORS_PUBLIC_ORIGINS", "").strip()
    if raw_public:
        env_origins = _split_origins(raw_public)
    else:
        ops_set = set(DEFAULT_OPS_CORS_ORIGINS)
        env_origins = [o for o in _split_origins(os.getenv("CORS_ORIGINS", "")) if o not in ops_set]

    if COOKIE_SECURE:
        return env_origins if env_origins else list(DEFAULT_PUBLIC_CORS_ORIGINS)
    merged = []
    for origin in (*env_origins, *DEFAULT_PUBLIC_CORS_ORIGINS):
        if origin not in merged:
            merged.append(origin)
    return merged


def compute_plane_signature(plane: str) -> str:
    """Compute HMAC-SHA256 signature for a CyberForge gateway plane."""
    normalized = (plane or "").strip().lower()
    msg = f"cyberforge-plane:{normalized}".encode("utf-8")
    return hmac.new(CYBERFORGE_GATEWAY_SECRET.encode("utf-8"), msg, hashlib.sha256).hexdigest()


def resolve_request_plane(request: Request) -> Tuple[str, bool]:
    """Resolve and cryptographically verify X-CyberForge-Plane; fail closed to ('public', False)."""
    raw_plane = (request.headers.get(PLANE_HEADER_NAME) or "").strip().lower()
    sig = (request.headers.get(GATEWAY_SIG_HEADER_NAME) or "").strip().lower()
    if raw_plane == "ops" and sig and hmac.compare_digest(sig, compute_plane_signature("ops")):
        return ("ops", True)
    if raw_plane == "public" and sig and hmac.compare_digest(sig, compute_plane_signature("public")):
        return ("public", True)
    return ("public", False)


def _is_trusted_gateway_peer(request: Request) -> bool:
    """Return True only when the peer is loopback/Docker-bridge AND presents a valid gateway sig."""
    _, plane_verified = resolve_request_plane(request)
    if not plane_verified:
        return False
    peer = request.client.host if request.client and request.client.host else ""
    if peer in {"127.0.0.1", "::1", "testclient"}:
        return True
    try:
        ip_obj = ipaddress.ip_address(peer)
        return ip_obj.is_loopback or ip_obj.is_private
    except ValueError:
        return False


def _parse_valid_ip(candidate: str) -> Optional[str]:
    clean = (candidate or "").strip()
    if not clean or len(clean) > 64:
        return None
    try:
        return str(ipaddress.ip_address(clean))
    except ValueError:
        return None


def get_client_ip(request: Request) -> str:
    """Extract client IP safely without trusting spoofable headers from untrusted callers."""
    trusted_gateway = _is_trusted_gateway_peer(request)
    if TRUST_PROXY_HEADERS or trusted_gateway:
        x_real = _parse_valid_ip(request.headers.get("x-real-ip", ""))
        if x_real:
            return x_real
        xff = request.headers.get("x-forwarded-for", "").strip()
        if xff:
            parts = [p.strip() for p in xff.split(",") if p.strip()]
            if parts:
                # Rightmost hop was appended by our trusted reverse proxy.
                parsed = _parse_valid_ip(parts[-1])
                if parsed:
                    return parsed
    if request.client and request.client.host:
        return request.client.host
    return "unknown"


def check_rate_limit(bucket: str, key: str, limit: int, window_seconds: int) -> None:
    """Enforce a thread-safe sliding-window rate limit, raising HTTP 429 on exhaustion."""
    now = time.time()
    cutoff = now - float(window_seconds)
    bucket_key = (bucket, key)
    with _rate_limit_lock:
        if len(_rate_buckets) >= _MAX_IN_MEMORY_ENTRIES:
            _prune_rate_buckets_locked(now)
        dq = _rate_buckets.get(bucket_key)
        if dq is None:
            dq = collections.deque()
            _rate_buckets[bucket_key] = dq
        while dq and dq[0] <= cutoff:
            dq.popleft()
        if len(dq) >= limit:
            retry_after = max(1, int(math.ceil((dq[0] + window_seconds) - now)))
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f"Rate limit exceeded. Retry in {retry_after}s.",
                headers={"Retry-After": str(retry_after)},
            )
        dq.append(now)


def _is_ip_jail_disabled() -> bool:
    return os.getenv("CF_DISABLE_IP_JAIL", "false").strip().lower() == "true"


def record_security_strike(ip: str, weight: int = 1, reason: str = "") -> Optional[int]:
    """Record a weighted security strike for an IP and return jail duration if triggered."""
    if _is_ip_jail_disabled() or not ip:
        return None
    now = time.time()
    cutoff = now - _STRIKE_WINDOW_SECONDS
    strike_weight = max(1, int(weight))

    with _jail_lock:
        if len(_ip_strikes) >= _MAX_IN_MEMORY_ENTRIES or len(_jailed_ips) >= _MAX_IN_MEMORY_ENTRIES:
            _prune_jail_state_locked(now)
        dq = _ip_strikes.get(ip)
        if dq is None:
            dq = collections.deque()
            _ip_strikes[ip] = dq
        while dq and dq[0][0] <= cutoff:
            dq.popleft()
        dq.append((now, strike_weight))
        total_weight = sum(w for _, w in dq)

        jail_seconds: Optional[int] = None
        if total_weight >= 70:
            jail_seconds = 1800
        elif total_weight >= 40:
            jail_seconds = 300
        elif total_weight >= 20:
            jail_seconds = 30

        if jail_seconds is not None:
            _jailed_ips[ip] = max(_jailed_ips.get(ip, 0.0), now + jail_seconds)
        return jail_seconds


def check_ip_jail(ip: str) -> None:
    """Raise HTTP 429 with Retry-After if the client IP is currently jailed."""
    if _is_ip_jail_disabled() or not ip:
        return
    now = time.time()
    with _jail_lock:
        until = _jailed_ips.get(ip)
        if until is None:
            return
        remaining = until - now
        if remaining <= 0:
            del _jailed_ips[ip]
            return
        retry_after = max(1, int(math.ceil(remaining)))
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Temporarily blocked due to suspicious activity. Retry in {retry_after}s.",
            headers={"Retry-After": str(retry_after)},
        )


def extract_access_token(request: Request, plane: Optional[str] = None) -> Tuple[Optional[str], bool]:
    """Return (token, from_bearer_header) from Authorization header or plane-namespaced session cookie."""
    auth_header = request.headers.get("authorization") or ""
    if auth_header.lower().startswith("bearer "):
        token = auth_header[7:].strip()
        if token:
            return token, True
    if plane is None:
        plane, _ = resolve_request_plane(request)
    access_cookie, _, _ = get_plane_cookie_names(plane)
    cookie_token = request.cookies.get(access_cookie)
    if cookie_token:
        stripped = cookie_token.strip()
        if stripped:
            return stripped, False
    return None, False


def _authenticate_request(
    request: Request,
    db: Session,
    record_missing_strike: bool = True,
) -> AuthenticatedUser:
    """Authenticate caller via access JWT bound to active plane, revocation list, live DB row, and pwd_fp."""
    ip = get_client_ip(request)
    plane, _ = resolve_request_plane(request)
    token, _ = extract_access_token(request, plane=plane)
    if not token:
        if record_missing_strike:
            record_security_strike(ip, weight=1, reason="missing_access_token")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required",
        )

    try:
        payload = decode_jwt(token, expected_type="access", expected_plane=plane)
    except HTTPException:
        record_security_strike(ip, weight=1, reason="invalid_access_token")
        raise

    if is_jti_revoked(payload["jti"]):
        record_security_strike(ip, weight=1, reason="revoked_access_token")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token has been revoked",
        )

    role = payload["role"]
    user_id = int(payload["sub"])
    model, id_attr = ROLE_MODELS[role]
    row = db.query(model).filter(getattr(model, id_attr) == user_id).first()
    if row is None:
        record_security_strike(ip, weight=1, reason="missing_user_row")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication credentials",
        )

    expected_fp = compute_password_fingerprint(row.password)
    if not hmac.compare_digest(expected_fp, payload["pwd_fp"]):
        record_security_strike(ip, weight=1, reason="stale_password_fingerprint")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session invalidated",
        )

    return AuthenticatedUser(
        id=getattr(row, id_attr),
        role=role,
        username=row.username,
        email=row.email,
        created_at=row.created_at,
        jti=payload["jti"],
        exp=float(payload["exp"]),
        family_id=payload.get("fam") if isinstance(payload.get("fam"), str) else None,
        plane=plane,
        age=getattr(row, "age", None),
    )


def get_current_user(
    request: Request,
    db: Session = Depends(get_db),
) -> AuthenticatedUser:
    """Authenticate protected endpoints, recording strikes on missing/invalid tokens."""
    return _authenticate_request(request, db, record_missing_strike=True)


def get_current_user_silent_missing(
    request: Request,
    db: Session = Depends(get_db),
) -> AuthenticatedUser:
    """Authenticate /api/auth/me without penalizing unauthenticated reloads when cookie is absent."""
    return _authenticate_request(request, db, record_missing_strike=False)


def sanitize_csv_cell(value) -> str:
    """Neutralize spreadsheet formula injection (DDE) in CSV export cells."""
    if value is None:
        return ""
    text = str(value).replace("\x00", "")
    danger_prefixes = ("=", "+", "-", "@", "\t", "\r", "\n")
    if text.startswith(danger_prefixes) or text.lstrip().startswith(danger_prefixes):
        return f"'{text}"
    return text


def validate_strong_password(
    password: str,
    username: Optional[str] = None,
    email: Optional[str] = None,
) -> str:
    """Enforce strong password complexity, bcrypt length bounds, and common-password checks."""
    if not isinstance(password, str):
        raise ValueError("Password must be a string")
    if "\x00" in password:
        raise ValueError("Password must not contain null bytes")
    byte_len = len(password.encode("utf-8"))
    if len(password) < 10 or byte_len < 10:
        raise ValueError("Password must be at least 10 characters")
    if byte_len > 72:
        raise ValueError("Password must be at most 72 UTF-8 bytes")

    has_letter = any(ch.isalpha() for ch in password)
    has_digit_or_symbol = any(ch.isdigit() or (not ch.isalnum() and not ch.isspace()) for ch in password)
    if not (has_letter and has_digit_or_symbol):
        raise ValueError("Password must contain at least one letter and one number or symbol")

    lowered = password.lower()
    if lowered in _COMMON_BREACHED_PASSWORDS:
        raise ValueError("Password is too common; choose a stronger passphrase")

    if username:
        clean_user = username.strip().lower()
        if len(clean_user) >= 4 and clean_user in lowered:
            raise ValueError("Password must not contain your username")

    if email and "@" in email:
        local_part = email.split("@", 1)[0].strip().lower()
        if len(local_part) >= 4 and local_part in lowered:
            raise ValueError("Password must not contain your email name")

    return password
