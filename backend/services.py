import re
import sys
from typing import List, Optional, Tuple, Type

from fastapi import HTTPException, Request, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from .auth import hash_password
from .models import Admin, Attacker, Challenge, Defender, Alert, Moderator
from .policy import Action, authorize
from .schemas import LoginResponse, SessionResponse
from .security import (
    AuthenticatedUser,
    decode_jwt,
    extract_access_token,
    get_client_ip,
    is_jti_revoked,
    record_security_strike,
    resolve_request_plane,
)


class BffLoginResponse(LoginResponse):
    capabilities: List[str] = []
    plane: str = "public"
    allowed_routes: List[str] = []
    access_expires_at: Optional[int] = None
    persistent: Optional[bool] = None


class BffSessionResponse(SessionResponse):
    capabilities: List[str] = []
    plane: str = "public"
    allowed_routes: List[str] = []
    access_expires_at: Optional[int] = None
    persistent: Optional[bool] = None


SENSITIVE_ALERT_TYPES = ("GOVERNANCE_AUDIT", "RECON_BLOCKED")

DIFFICULTY_POINTS = {
    "easy": 50,
    "medium": 100,
    "hard": 250,
}

TIER_SCORE_MULTIPLIER = {
    "low": 1.0,
    "medium": 1.5,
    "high": 2.0,
}

_TIER_PREFIX_RE = re.compile(r"^\[tier:(low|medium|high)\]\s*", re.IGNORECASE)

VULN_PAYLOAD_HINTS: dict[str, tuple[str, ...]] = {
    "sqli": ("' or '1'='1", "1'='1", "or 1=1", "union select", "'--"),
    "sqli (blind)": ("1' and '1'='1", "' and ", "union select", "sleep(", "1=1"),
    "authz": ("union select", "@@version", "1=1", "' or "),
    "xss": ("<script>", "onerror=", "onload=", "javascript:", "alert("),
    "stored xss": ("<script>", "onerror=", "onload=", "<svg", "alert("),
    "dom xss": ("<script>", "onerror=", "onload=", "<svg", "javascript:"),
    "lfi": ("../", "etc/passwd", "boot.ini"),
    "rce": ("; id", "| id", "&& id", "$(id)", "whoami", "uname"),
    "file upload": (".php", "cf_probe", "polyglot", "mime"),
    "weak session": ("dvwasession=", "session", "weak_id"),
    "csrf": ("password_new=", "password_conf=", "change=change", "csrf"),
    "brute force": ("admin:password", "username=", "password="),
    "csp bypass": ("pastebin.com", "nonce=", "unsafe-inline"),
    "broken workflow": ("step=2", "passed_captcha", "hidd3n_valu3", "captcha"),
    "client-side trust": ("phrase=success", "token=", "38581812b435834ebf84ebcc2c6424d6", "xxsseccusxx"),
}

_EXPLOIT_ALERT_RE = re.compile(
    r"^Attacker '([^']+)' launched (\S+) payload on '(.+)' \(Status: (\w+)\)$"
)
_DEFENSE_ALERT_RE = re.compile(
    r"^Defender '([^']+)' applied (\S+) security to '(.+)' \(Verified: (True|False)\)$"
)


def resolve_main_callable(attr_name: str, default):
    """Allow unittest patches on backend.main.<attr> to remain effective across split routers."""
    main_mod = sys.modules.get("backend.main")
    if main_mod is not None and hasattr(main_mod, attr_name):
        return getattr(main_mod, attr_name)
    return default


def encode_tier_payload(payload: str, target_level: str) -> str:
    lvl = (target_level or "low").strip().lower()
    if lvl in {"medium", "high"}:
        return f"[tier:{lvl}] {payload}"
    return payload


def decode_tier_payload(stored_payload: str) -> Tuple[str, str]:
    match = _TIER_PREFIX_RE.match(stored_payload or "")
    if match:
        tier = match.group(1).lower()
        clean = stored_payload[match.end() :]
        return tier, clean
    return "low", stored_payload


def compute_vulnerable_lines(source_code: Optional[str], sink_pattern: Optional[str]) -> list[int]:
    if not source_code:
        return []
    needle = (sink_pattern or "").strip().lower()
    hits: list[int] = []
    for idx, line in enumerate(source_code.splitlines(), start=1):
        low_line = line.lower()
        if needle and needle in low_line:
            hits.append(idx)
    if hits:
        return hits[:8]
    fallback_markers = (
        "$_get",
        "$_post",
        "$_request",
        "$_cookie",
        "mysqli_query",
        "shell_exec",
        "include",
        "eval(",
        "request.json",
        "jwt.decode",
        "setattr(",
        "update(",
        "graphql",
        "invoices.get",
        "virtual_keystore",
        "json_loads",
    )
    for idx, line in enumerate(source_code.splitlines(), start=1):
        low_line = line.lower()
        if any(m in low_line for m in fallback_markers):
            hits.append(idx)
    return hits[:6]


def ensure_unique_credentials(
    db: Session,
    username: Optional[str],
    email: Optional[str],
    exclude_model: Optional[Type] = None,
    exclude_pk_attr: Optional[str] = None,
    exclude_id: Optional[int] = None,
    models: Optional[tuple] = None,
) -> None:
    """Reject duplicate username or email across scoped account tables with uniform HTTP 409."""
    clean_username = username.strip() if username is not None else None
    clean_email = email.strip().lower() if email is not None else None

    if clean_username is not None and len(clean_username) < 2:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Username must be at least 2 characters",
        )

    target_models = models if models is not None else (Admin, Moderator, Attacker, Defender)
    for model in target_models:
        query = db.query(model)
        if exclude_model is model and exclude_pk_attr and exclude_id is not None:
            query = query.filter(getattr(model, exclude_pk_attr) != exclude_id)

        if clean_username is not None and clean_email is not None:
            conflict = query.filter(
                (model.username == clean_username) | (func.lower(model.email) == clean_email)
            ).first()
        elif clean_username is not None:
            conflict = query.filter(model.username == clean_username).first()
        elif clean_email is not None:
            conflict = query.filter(func.lower(model.email) == clean_email).first()
        else:
            conflict = None

        if conflict:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="An account with those credentials already exists.",
            )


def apply_account_updates(
    db: Session,
    record,
    model: Type,
    pk_attr: str,
    record_id: int,
    payload,
) -> None:
    """Validate uniqueness and apply username/email/optional password updates."""
    new_username = payload.username.strip() if payload.username is not None else None
    new_email = payload.email.strip().lower() if payload.email is not None else None

    scoped_models = (Attacker, Defender) if model in (Attacker, Defender) else (Admin, Moderator)
    ensure_unique_credentials(
        db,
        username=new_username,
        email=new_email,
        exclude_model=model,
        exclude_pk_attr=pk_attr,
        exclude_id=record_id,
        models=scoped_models,
    )

    if new_username is not None:
        record.username = new_username
    if new_email is not None:
        record.email = new_email
    if payload.password:
        record.password = hash_password(payload.password)


def validate_fk_exists(db: Session, model: Type, pk_attr: str, fk_id: Optional[int], label: str) -> None:
    """Ensure an optional foreign key target exists before writing."""
    if fk_id is None:
        return
    if not db.query(model).filter(getattr(model, pk_attr) == fk_id).first():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"{label} not found")


def evaluate_attempt_payload(challenge: Challenge, payload_used: str) -> bool:
    """Evaluate submitted exploit payload against custom reference vector or typed hints."""
    submitted = payload_used.strip()
    if not submitted:
        return False
    ref = challenge.reference_payload.strip()
    submitted_lower = submitted.lower()
    ref_lower = ref.lower()
    if submitted == ref or ref_lower in submitted_lower:
        return True

    vuln_key = challenge.vulnerability_type.strip().lower()
    hints = VULN_PAYLOAD_HINTS.get(vuln_key, ())
    return any(hint in submitted_lower for hint in hints)


def get_learner_cohort_moderator_id(db: Session, current_user: AuthenticatedUser) -> Optional[int]:
    if current_user.role == "moderator":
        return current_user.id
    if current_user.role == "attacker":
        row = db.query(Attacker.moderator_id).filter(Attacker.attacker_id == current_user.id).first()
        return row[0] if row else None
    if current_user.role == "defender":
        row = db.query(Defender.moderator_id).filter(Defender.defender_id == current_user.id).first()
        return row[0] if row else None
    return None


def scope_challenges_for_actor(query, db: Session, current_user: AuthenticatedUser):
    if current_user.role == "admin":
        return query
    mod_id = get_learner_cohort_moderator_id(db, current_user)
    if mod_id is not None:
        return query.filter((Challenge.moderator_id == mod_id) | (Challenge.moderator_id.is_(None)))
    if current_user.role in {"attacker", "defender", "moderator"}:
        return query.filter(Challenge.moderator_id.is_(None))
    return query


def assert_cohort_challenge_access(
    challenge: Challenge,
    current_user: AuthenticatedUser,
    request: Request,
    db: Session,
) -> None:
    if current_user.role == "moderator":
        authorize(current_user, Action.CHALLENGE_READ, request, resource=challenge)
        return
    if current_user.role in {"attacker", "defender"} and challenge.moderator_id is not None:
        mod_id = get_learner_cohort_moderator_id(db, current_user)
        if mod_id != challenge.moderator_id:
            record_security_strike(get_client_ip(request), weight=2, reason="rebac_cross_cohort_challenge")
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Challenge is assigned to another training cohort",
            )


def format_defender_alert_message(alert: Alert, ch_title: Optional[str], own_username: str) -> str:
    msg = alert.message or ""
    ex_m = _EXPLOIT_ALERT_RE.match(msg)
    if ex_m:
        _, tier, title, st = ex_m.groups()
        return f"Red Team probe ({tier} tier) targeting '{title}' ({st})"
    df_m = _DEFENSE_ALERT_RE.match(msg)
    if df_m:
        actor_name, tier, title, verified_str = df_m.groups()
        if actor_name != own_username:
            return f"Blue Team peer applied {tier} security to '{title}' (Verified: {verified_str})"
        return msg
    safe_title = ch_title or "assigned challenge"
    return f"Security event on '{safe_title}' ({alert.alert_type})"


def is_ops_admin_request(request: Request) -> bool:
    plane, plane_verified = resolve_request_plane(request)
    if plane != "ops" or not plane_verified:
        return False
    token, _ = extract_access_token(request, plane="ops")
    if not token:
        return False
    try:
        payload = decode_jwt(token, expected_type="access", expected_plane="ops")
        return not is_jti_revoked(payload["jti"]) and payload.get("role") == "admin"
    except HTTPException:
        return False


def get_other_cohort_usernames(db: Session, moderator_id: int) -> set[str]:
    """Return usernames of students assigned to cohorts other than moderator_id."""
    att_rows = (
        db.query(Attacker.username)
        .filter(Attacker.moderator_id.isnot(None), Attacker.moderator_id != moderator_id)
        .all()
    )
    def_rows = (
        db.query(Defender.username)
        .filter(Defender.moderator_id.isnot(None), Defender.moderator_id != moderator_id)
        .all()
    )
    return {row[0] for row in att_rows} | {row[0] for row in def_rows}


def is_alert_visible_to_moderator(alert: Alert, other_cohort_usernames: set[str]) -> bool:
    """Hide alerts authored by another moderator's private cohort students on shared challenges."""
    if not other_cohort_usernames:
        return True
    msg = alert.message or ""
    ex_m = _EXPLOIT_ALERT_RE.match(msg)
    if ex_m and ex_m.group(1) in other_cohort_usernames:
        return False
    df_m = _DEFENSE_ALERT_RE.match(msg)
    if df_m and df_m.group(1) in other_cohort_usernames:
        return False
    return True
