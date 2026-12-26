import datetime
from enum import Enum
from typing import Any, Dict, FrozenSet, Optional, Tuple

from fastapi import HTTPException, Request, status
from sqlalchemy.orm import Session

from .models import Alert
from .security import (
    AuthenticatedUser,
    get_client_ip,
    record_security_strike,
    resolve_request_plane,
)


class Action(str, Enum):
    TRACKS_READ = "tracks:read"
    CHALLENGE_READ = "challenge:read"
    CHALLENGE_WRITE = "challenge:write"
    CHALLENGE_DELETE = "challenge:delete"
    ATTEMPT_READ = "attempt:read"
    ATTEMPT_SUBMIT = "attempt:submit"
    DEFENSE_READ = "defense:read"
    DEFENSE_VERIFY = "defense:verify"
    ALERT_READ = "alert:read"
    OPERATOR_READ = "operator:read"
    OPERATOR_WRITE = "operator:write"
    OPERATOR_DELETE = "operator:delete"
    MODERATOR_READ = "moderator:read"
    MODERATOR_WRITE = "moderator:write"
    MODERATOR_DELETE = "moderator:delete"
    ADMIN_STATS_READ = "admin:stats:read"
    ADMIN_RAG_REINDEX = "admin:rag:reindex"
    ACTIVITY_READ = "activity:read"
    ACTIVITY_EXPORT = "activity:export"
    ACCOUNT_SELF_MANAGE = "account:self:manage"
    MENTOR_ASK = "mentor:ask"


ROLE_CAPABILITIES: Dict[str, FrozenSet[Action]] = {
    "attacker": frozenset(
        {
            Action.TRACKS_READ,
            Action.CHALLENGE_READ,
            Action.ATTEMPT_READ,
            Action.ATTEMPT_SUBMIT,
            Action.ACCOUNT_SELF_MANAGE,
            Action.MENTOR_ASK,
        }
    ),
    "defender": frozenset(
        {
            Action.TRACKS_READ,
            Action.CHALLENGE_READ,
            Action.DEFENSE_READ,
            Action.DEFENSE_VERIFY,
            Action.ALERT_READ,
            Action.ACCOUNT_SELF_MANAGE,
            Action.MENTOR_ASK,
        }
    ),
    "moderator": frozenset(
        {
            Action.TRACKS_READ,
            Action.CHALLENGE_READ,
            Action.CHALLENGE_WRITE,
            Action.CHALLENGE_DELETE,
            Action.ATTEMPT_READ,
            Action.DEFENSE_READ,
            Action.ALERT_READ,
            Action.OPERATOR_READ,
            Action.OPERATOR_WRITE,
            Action.OPERATOR_DELETE,
            Action.ACTIVITY_READ,
            Action.ACTIVITY_EXPORT,
            Action.ACCOUNT_SELF_MANAGE,
        }
    ),
    "admin": frozenset(
        {
            Action.TRACKS_READ,
            Action.CHALLENGE_READ,
            Action.CHALLENGE_WRITE,
            Action.CHALLENGE_DELETE,
            Action.ATTEMPT_READ,
            Action.DEFENSE_READ,
            Action.ALERT_READ,
            Action.OPERATOR_READ,
            Action.OPERATOR_WRITE,
            Action.OPERATOR_DELETE,
            Action.MODERATOR_READ,
            Action.MODERATOR_WRITE,
            Action.MODERATOR_DELETE,
            Action.ADMIN_STATS_READ,
            Action.ADMIN_RAG_REINDEX,
            Action.ACTIVITY_READ,
            Action.ACTIVITY_EXPORT,
            Action.ACCOUNT_SELF_MANAGE,
        }
    ),
}

ALLOWED_ROUTES_BY_ROLE: Dict[str, Tuple[str, ...]] = {
    "attacker": (
        "/home",
        "/dashboard",
        "/courses",
        "/courses/:courseId",
        "/tracks",
        "/studio",
        "/studio/:challengeId",
        "/attempts",
        "/profile",
        "/settings",
    ),
    "defender": (
        "/home",
        "/dashboard",
        "/courses",
        "/courses/:courseId",
        "/tracks",
        "/remediate",
        "/remediate/:challengeId",
        "/defenses",
        "/alerts",
        "/profile",
        "/settings",
    ),
    "moderator": (
        "/moderator/overview",
        "/moderator/readiness",
        "/moderator/challenges",
        "/moderator/attackers",
        "/moderator/defenders",
        "/moderator/activity",
        "/moderator/profile",
        "/moderator/settings",
    ),
    "admin": (
        "/admin/overview",
        "/admin/moderators",
        "/admin/audit",
        "/admin/infrastructure",
        "/admin/profile",
        "/admin/settings",
    ),
}

OPS_ROLES: FrozenSet[str] = frozenset({"moderator", "admin"})
PUBLIC_ROLES: FrozenSet[str] = frozenset({"attacker", "defender"})

OPS_ONLY_ACTIONS: FrozenSet[Action] = frozenset(
    {
        Action.CHALLENGE_WRITE,
        Action.CHALLENGE_DELETE,
        Action.OPERATOR_READ,
        Action.OPERATOR_WRITE,
        Action.OPERATOR_DELETE,
        Action.MODERATOR_READ,
        Action.MODERATOR_WRITE,
        Action.MODERATOR_DELETE,
        Action.ADMIN_STATS_READ,
        Action.ADMIN_RAG_REINDEX,
        Action.ACTIVITY_READ,
        Action.ACTIVITY_EXPORT,
    }
)


OPS_WRITE_ACTIONS: FrozenSet[Action] = frozenset(
    {
        Action.CHALLENGE_WRITE,
        Action.CHALLENGE_DELETE,
        Action.OPERATOR_WRITE,
        Action.OPERATOR_DELETE,
    }
)


def is_role_allowed_on_plane(role: str, plane: str) -> bool:
    """Verify whether an account role belongs to the active gateway plane."""
    if plane == "ops":
        return role in OPS_ROLES
    if plane == "public":
        return role in PUBLIC_ROLES
    return False


def authorize(
    user: AuthenticatedUser,
    action: Action,
    request: Request,
    resource: Optional[Any] = None,
    owner_id: Optional[int] = None,
) -> None:
    """Enforce centralized RBAC, ABAC (signed gateway plane), and ReBAC ownership policy."""
    ip = get_client_ip(request)
    capabilities = ROLE_CAPABILITIES.get(user.role)
    if capabilities is None or action not in capabilities:
        record_security_strike(ip, weight=2, reason=f"rbac_forbidden:{action.value}")
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Insufficient permissions",
        )

    plane, plane_verified = resolve_request_plane(request)
    if action in OPS_ONLY_ACTIONS or user.role in OPS_ROLES:
        if plane != "ops" or not plane_verified:
            record_security_strike(ip, weight=3, reason=f"abac_ops_plane_required:{action.value}")
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Internal governance plane access required",
            )
    elif user.role in PUBLIC_ROLES and plane == "ops":
        record_security_strike(ip, weight=2, reason=f"abac_public_role_on_ops:{action.value}")
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Role is not permitted on the internal governance plane",
        )

    if action == Action.ACCOUNT_SELF_MANAGE:
        if owner_id is not None and owner_id != user.id:
            record_security_strike(ip, weight=2, reason=f"rebac_self_manage_mismatch:{action.value}")
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Cannot modify or delete another account",
            )
    elif user.role in PUBLIC_ROLES:
        if owner_id is not None and owner_id != user.id:
            record_security_strike(ip, weight=2, reason=f"rebac_owner_mismatch:{action.value}")
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Cannot access or modify another operator's resource",
            )
    elif user.role == "moderator":
        if resource is not None:
            resource_mod_id = getattr(resource, "moderator_id", None)
            if action in OPS_WRITE_ACTIONS:
                if resource_mod_id != user.id:
                    record_security_strike(ip, weight=2, reason=f"rebac_moderator_write_denied:{action.value}")
                    raise HTTPException(
                        status_code=status.HTTP_403_FORBIDDEN,
                        detail="Moderators may only modify or delete resources assigned directly to them",
                    )
            elif resource_mod_id is not None and resource_mod_id != user.id:
                record_security_strike(ip, weight=2, reason=f"rebac_cross_moderator:{action.value}")
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Cannot access a resource assigned to another moderator",
                )


def utc_now_naive() -> datetime.datetime:
    """Return a timezone-naive UTC timestamp compatible with existing SQLAlchemy DateTime columns."""
    return datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None)


def record_governance_audit(
    db: Session,
    action: str,
    actor: AuthenticatedUser,
    message: str,
    challenge_id: Optional[int] = None,
    commit: bool = True,
) -> None:
    """Persist an immutable GOVERNANCE_AUDIT alert row for sensitive ops actions."""
    audit_alert = Alert(
        challenge_id=challenge_id,
        alert_type="GOVERNANCE_AUDIT",
        message=f"[{action}] {actor.role}:{actor.username} (#{actor.id}) — {message}",
        timestamp=utc_now_naive(),
    )
    db.add(audit_alert)
    if commit:
        db.commit()


def build_bff_session_context(user: AuthenticatedUser, plane: str) -> dict:
    """Return frontend capability, plane, and allowed-route metadata for BFF hydration."""
    caps = sorted(act.value for act in ROLE_CAPABILITIES.get(user.role, frozenset()))
    routes = list(ALLOWED_ROUTES_BY_ROLE.get(user.role, ()))
    return {
        "capabilities": caps,
        "plane": plane,
        "allowed_routes": routes,
    }
