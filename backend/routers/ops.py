import csv
import io
import re
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from fastapi.responses import StreamingResponse
from sqlalchemy import case, func, or_
from sqlalchemy.orm import Session

from ..auth import hash_password
from ..database import get_db
from ..targets import resolve_target_adapter
from ..models import Admin, Alert, Attempt, Attacker, Challenge, Defense, Defender, Moderator
from ..policy import Action, authorize, record_governance_audit, utc_now_naive
from ..schemas import (
    ActivityItemResponse,
    AttackerCreate,
    AttackerResponse,
    AttackerUpdate,
    ChallengeCreate,
    ChallengeResponse,
    ChallengeUpdate,
    DefenderCreate,
    DefenderResponse,
    DefenderUpdate,
    DossierAuditItem,
    DossierChallengeSummary,
    DossierTraineeSummary,
    ModeratorCreate,
    ModeratorDossierResponse,
    ModeratorResponse,
    ModeratorUpdate,
    PlatformStatsResponse,
    RagReindexResponse,
    RagStatusResponse,
)
from ..security import AuthenticatedUser, check_rate_limit, get_client_ip, get_current_user, record_security_strike, sanitize_csv_cell
from ..services import (
    SENSITIVE_ALERT_TYPES,
    apply_account_updates,
    ensure_unique_credentials,
    get_other_cohort_usernames,
    is_alert_visible_to_moderator,
    validate_fk_exists,
)
from ..rag_indexer import ReindexInProgressError, get_rag_index_status, sync_static_index
from ..rag_mentor import invalidate_mentor_caches
from ..tutor_engine import purge_challenge_pedagogy, purge_user_pedagogy

router = APIRouter()


def _build_moderator_response(
    mod: Moderator,
    challenge_counts: dict[int, int],
    attacker_counts: dict[int, int],
    defender_counts: dict[int, int],
) -> ModeratorResponse:
    return ModeratorResponse(
        moderator_id=mod.moderator_id,
        admin_id=mod.admin_id,
        username=mod.username,
        email=mod.email,
        created_at=mod.created_at,
        challenges_count=challenge_counts.get(mod.moderator_id, 0),
        accounts_managed=(
            attacker_counts.get(mod.moderator_id, 0) + defender_counts.get(mod.moderator_id, 0)
        ),
    )


def _query_activity_items(
    db: Session,
    event_type: Optional[str],
    challenge_id: Optional[int],
    search: Optional[str],
    limit: int,
    current_user: Optional[AuthenticatedUser] = None,
    request: Optional[Request] = None,
) -> List[ActivityItemResponse]:
    """Aggregate Alerts, Attempts, and Defenses into a reverse-chronological timeline with ReBAC scoping."""
    normalized_type = (event_type or "all").strip().lower()
    if normalized_type not in {"all", "alert", "attempt", "defense"}:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="event_type must be one of: all, alert, attempt, defense",
        )

    if challenge_id is not None:
        target_ch = db.query(Challenge).filter(Challenge.challenge_id == challenge_id).first()
        if not target_ch:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Challenge not found")
        if current_user is not None and request is not None:
            authorize(current_user, Action.CHALLENGE_READ, request, resource=target_ch)

    is_moderator = current_user is not None and current_user.role == "moderator"
    other_cohort_usernames = (
        get_other_cohort_usernames(db, current_user.id) if is_moderator else set()
    )
    term = search.strip().lower() if search else ""
    escaped_term = term.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") if term else ""
    like_term = f"%{escaped_term}%" if escaped_term else ""
    items: List[ActivityItemResponse] = []

    if normalized_type in {"all", "alert"}:
        if is_moderator:
            q = (
                db.query(Alert, Challenge.title)
                .join(Challenge, Alert.challenge_id == Challenge.challenge_id)
                .filter(
                    Alert.challenge_id.isnot(None),
                    ~Alert.alert_type.in_(SENSITIVE_ALERT_TYPES),
                    (Challenge.moderator_id == current_user.id) | (Challenge.moderator_id.is_(None)),
                )
            )
        else:
            q = db.query(Alert, Challenge.title).outerjoin(Challenge, Alert.challenge_id == Challenge.challenge_id)
        if challenge_id is not None:
            q = q.filter(Alert.challenge_id == challenge_id)
        if like_term and term not in {"alert", "system"}:
            q = q.filter(
                or_(
                    Alert.alert_type.ilike(like_term, escape="\\"),
                    Alert.message.ilike(like_term, escape="\\"),
                    Challenge.title.ilike(like_term, escape="\\"),
                )
            )
        alert_fetch_cap = min(limit * 4, 20000) if is_moderator else limit
        for alert, ch_title in q.order_by(Alert.timestamp.desc(), Alert.alert_id.desc()).limit(alert_fetch_cap).all():
            if is_moderator and not is_alert_visible_to_moderator(alert, other_cohort_usernames):
                continue
            items.append(
                ActivityItemResponse(
                    id=f"alert-{alert.alert_id}",
                    kind="alert",
                    title=alert.alert_type,
                    subtitle=alert.message,
                    challenge_id=alert.challenge_id,
                    challenge_title=ch_title,
                    actor="system",
                    status=alert.alert_type,
                    timestamp=alert.timestamp,
                )
            )

    if normalized_type in {"all", "attempt"}:
        q = (
            db.query(Attempt, Attacker.username, Challenge.title)
            .join(Attacker, Attempt.attacker_id == Attacker.attacker_id)
            .join(Challenge, Attempt.challenge_id == Challenge.challenge_id)
        )
        if is_moderator:
            q = q.filter(
                (Challenge.moderator_id == current_user.id) | (Challenge.moderator_id.is_(None)),
                (Attacker.moderator_id == current_user.id) | (Attacker.moderator_id.is_(None)),
            )
        if challenge_id is not None:
            q = q.filter(Attempt.challenge_id == challenge_id)
        if like_term and term != "attempt":
            q = q.filter(
                or_(
                    Attempt.payload_used.ilike(like_term, escape="\\"),
                    Attempt.status.ilike(like_term, escape="\\"),
                    Attacker.username.ilike(like_term, escape="\\"),
                    Challenge.title.ilike(like_term, escape="\\"),
                    (Challenge.title + " Exploit Attempt").ilike(like_term, escape="\\"),
                )
            )
        for attempt, username, ch_title in q.order_by(Attempt.timestamp.desc(), Attempt.attempt_id.desc()).limit(limit).all():
            items.append(
                ActivityItemResponse(
                    id=f"attempt-{attempt.attempt_id}",
                    kind="attempt",
                    title=f"{ch_title} Exploit Attempt",
                    subtitle=attempt.payload_used,
                    challenge_id=attempt.challenge_id,
                    challenge_title=ch_title,
                    actor=username,
                    status=attempt.status,
                    timestamp=attempt.timestamp,
                )
            )

    if normalized_type in {"all", "defense"}:
        q = (
            db.query(Defense, Defender.username, Challenge.title)
            .join(Defender, Defense.defender_id == Defender.defender_id)
            .join(Challenge, Defense.challenge_id == Challenge.challenge_id)
        )
        if is_moderator:
            q = q.filter(
                (Challenge.moderator_id == current_user.id) | (Challenge.moderator_id.is_(None)),
                (Defender.moderator_id == current_user.id) | (Defender.moderator_id.is_(None)),
            )
        if challenge_id is not None:
            q = q.filter(Defense.challenge_id == challenge_id)
        if like_term and term != "defense":
            defense_status_expr = case((Defense.verified.is_(True), "verified"), else_="unverified")
            q = q.filter(
                or_(
                    Defense.security_level_applied.ilike(like_term, escape="\\"),
                    Defender.username.ilike(like_term, escape="\\"),
                    Challenge.title.ilike(like_term, escape="\\"),
                    (Challenge.title + " Defense (" + Defense.security_level_applied + ")").ilike(like_term, escape="\\"),
                    (
                        "Security level set to "
                        + Defense.security_level_applied
                        + " ("
                        + defense_status_expr
                        + ")"
                    ).ilike(like_term, escape="\\"),
                )
            )
        for defense, username, ch_title in q.order_by(Defense.timestamp.desc(), Defense.defense_id.desc()).limit(limit).all():
            defense_status = "verified" if defense.verified else "unverified"
            items.append(
                ActivityItemResponse(
                    id=f"defense-{defense.defense_id}",
                    kind="defense",
                    title=f"{ch_title} Defense ({defense.security_level_applied})",
                    subtitle=f"Security level set to {defense.security_level_applied} ({defense_status})",
                    challenge_id=defense.challenge_id,
                    challenge_title=ch_title,
                    actor=username,
                    status=defense_status,
                    timestamp=defense.timestamp,
                )
            )

    if term:
        items = [
            item
            for item in items
            if term in item.title.lower()
            or term in item.subtitle.lower()
            or term in (item.challenge_title or "").lower()
            or term in item.actor.lower()
            or term in item.status.lower()
            or term in item.kind.lower()
        ]

    items.sort(key=lambda item: item.timestamp, reverse=True)
    return items[:limit]


@router.get("/api/moderators", response_model=List[ModeratorResponse], tags=["Admin"])
def list_moderators(
    request: Request,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """List all moderators with computed challenge and managed-account counts."""
    authorize(current_user, Action.MODERATOR_READ, request)
    mods = db.query(Moderator).order_by(Moderator.moderator_id.asc()).all()
    challenge_counts = dict(
        db.query(Challenge.moderator_id, func.count(Challenge.challenge_id))
        .filter(Challenge.moderator_id.isnot(None))
        .group_by(Challenge.moderator_id)
        .all()
    )
    attacker_counts = dict(
        db.query(Attacker.moderator_id, func.count(Attacker.attacker_id))
        .filter(Attacker.moderator_id.isnot(None))
        .group_by(Attacker.moderator_id)
        .all()
    )
    defender_counts = dict(
        db.query(Defender.moderator_id, func.count(Defender.defender_id))
        .filter(Defender.moderator_id.isnot(None))
        .group_by(Defender.moderator_id)
        .all()
    )
    return [_build_moderator_response(m, challenge_counts, attacker_counts, defender_counts) for m in mods]


def _summarize_dossier_trainees(
    rows: list,
    id_attr: str,
    stats_map: dict[int, tuple[int, int]],
) -> List[DossierTraineeSummary]:
    """Convert Attacker or Defender ORM rows into compact dossier summaries."""
    summaries = []
    for row in rows:
        uid = getattr(row, id_attr)
        count, score = stats_map.get(uid, (0, 0))
        summaries.append(
            DossierTraineeSummary(
                id=uid,
                username=row.username,
                email=row.email,
                score=score,
                activity_count=count,
            )
        )
    return summaries


@router.get("/api/moderators/{moderator_id}/dossier", response_model=ModeratorDossierResponse, tags=["Admin"])
def get_moderator_dossier(
    moderator_id: int,
    request: Request,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return an Admin-only read-only staffing, lab, and audit dossier for one Moderator."""
    authorize(current_user, Action.MODERATOR_READ, request)
    mod = db.query(Moderator).filter(Moderator.moderator_id == moderator_id).first()
    if not mod:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Moderator not found")
    authorize(current_user, Action.MODERATOR_READ, request, resource=mod)

    authored_challenges = (
        db.query(Challenge)
        .filter(Challenge.moderator_id == moderator_id)
        .order_by(Challenge.challenge_id.asc())
        .all()
    )
    assigned_att = db.query(Attacker).filter(Attacker.moderator_id == moderator_id).order_by(Attacker.attacker_id.asc()).all()
    assigned_def = db.query(Defender).filter(Defender.moderator_id == moderator_id).order_by(Defender.defender_id.asc()).all()
    unassigned_att = db.query(Attacker).filter(Attacker.moderator_id.is_(None)).order_by(Attacker.attacker_id.asc()).all()
    unassigned_def = db.query(Defender).filter(Defender.moderator_id.is_(None)).order_by(Defender.defender_id.asc()).all()

    att_stats = {
        r[0]: (int(r[1]), int(r[2] or 0))
        for r in db.query(Attempt.attacker_id, func.count(Attempt.attempt_id), func.coalesce(func.sum(Attempt.score_earned), 0))
        .group_by(Attempt.attacker_id)
        .all()
    }
    def_stats = {
        r[0]: (int(r[1]), int(r[2] or 0))
        for r in db.query(Defense.defender_id, func.count(Defense.defense_id), func.coalesce(func.sum(Defense.score_earned), 0))
        .group_by(Defense.defender_id)
        .all()
    }

    mod_ref = f"moderator:{mod.username}"
    mod_id_pattern = re.compile(rf"(?:moderator\s+#|to\s+#|from\s+moderator\s+#|\(#){moderator_id}\b")
    mod_name_token = f"({mod.username})"
    gov_alerts = (
        db.query(Alert)
        .filter(Alert.alert_type == "GOVERNANCE_AUDIT")
        .order_by(Alert.timestamp.desc(), Alert.alert_id.desc())
        .limit(100)
        .all()
    )
    matched_actions = [
        DossierAuditItem(
            alert_id=a.alert_id,
            alert_type=a.alert_type,
            message=a.message,
            timestamp=a.timestamp,
        )
        for a in gov_alerts
        if mod_ref in a.message or mod_name_token in a.message or bool(mod_id_pattern.search(a.message))
    ][:15]

    return ModeratorDossierResponse(
        moderator=ModeratorResponse(
            moderator_id=mod.moderator_id,
            admin_id=mod.admin_id,
            username=mod.username,
            email=mod.email,
            created_at=mod.created_at,
            challenges_count=len(authored_challenges),
            accounts_managed=len(assigned_att) + len(assigned_def),
        ),
        assigned_attackers_count=len(assigned_att),
        assigned_defenders_count=len(assigned_def),
        unassigned_attackers_count=len(unassigned_att),
        unassigned_defenders_count=len(unassigned_def),
        assigned_attackers=_summarize_dossier_trainees(assigned_att, "attacker_id", att_stats)[:50],
        assigned_defenders=_summarize_dossier_trainees(assigned_def, "defender_id", def_stats)[:50],
        unassigned_attackers=_summarize_dossier_trainees(unassigned_att, "attacker_id", att_stats)[:50],
        unassigned_defenders=_summarize_dossier_trainees(unassigned_def, "defender_id", def_stats)[:50],
        authored_challenges=[
            DossierChallengeSummary(
                challenge_id=ch.challenge_id,
                title=ch.title,
                vulnerability_type=ch.vulnerability_type,
                difficulty=ch.difficulty,
                target_engine=resolve_target_adapter(ch.dvwa_page_ref).engine_id,
            )
            for ch in authored_challenges
        ],
        recent_governance_actions=matched_actions,
    )


@router.post("/api/moderators", response_model=ModeratorResponse, status_code=status.HTTP_201_CREATED, tags=["Admin"])
def create_moderator(
    mod_in: ModeratorCreate,
    request: Request,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Create a new moderator account with cross-table uniqueness enforcement."""
    authorize(current_user, Action.MODERATOR_WRITE, request)
    username = mod_in.username.strip()
    email = mod_in.email.strip().lower()
    ensure_unique_credentials(db, username=username, email=email)
    admin_id = mod_in.admin_id if mod_in.admin_id is not None else current_user.id
    validate_fk_exists(db, Admin, "admin_id", admin_id, "Admin")

    new_mod = Moderator(
        admin_id=admin_id,
        username=username,
        email=email,
        password=hash_password(mod_in.password),
        created_at=utc_now_naive(),
    )
    db.add(new_mod)
    db.flush()
    record_governance_audit(
        db,
        Action.MODERATOR_WRITE.value,
        current_user,
        f"Deployed moderator #{new_mod.moderator_id} ({new_mod.username})",
        commit=False,
    )
    db.commit()
    db.refresh(new_mod)
    return _build_moderator_response(new_mod, {}, {}, {})


@router.put("/api/moderators/{moderator_id}", response_model=ModeratorResponse, tags=["Admin"])
def update_moderator(
    moderator_id: int,
    mod_in: ModeratorUpdate,
    request: Request,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Update a moderator's username, email, optional password, or admin_id."""
    authorize(current_user, Action.MODERATOR_WRITE, request)
    mod = db.query(Moderator).filter(Moderator.moderator_id == moderator_id).first()
    if not mod:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Moderator not found")

    if mod_in.admin_id is not None:
        validate_fk_exists(db, Admin, "admin_id", mod_in.admin_id, "Admin")
        mod.admin_id = mod_in.admin_id

    apply_account_updates(db, mod, Moderator, "moderator_id", moderator_id, mod_in)
    record_governance_audit(
        db,
        Action.MODERATOR_WRITE.value,
        current_user,
        f"Updated moderator #{mod.moderator_id} ({mod.username})",
        commit=False,
    )
    db.commit()
    db.refresh(mod)

    challenges_count = db.query(Challenge).filter(Challenge.moderator_id == moderator_id).count()
    accounts_managed = (
        db.query(Attacker).filter(Attacker.moderator_id == moderator_id).count()
        + db.query(Defender).filter(Defender.moderator_id == moderator_id).count()
    )
    return ModeratorResponse(
        moderator_id=mod.moderator_id,
        admin_id=mod.admin_id,
        username=mod.username,
        email=mod.email,
        created_at=mod.created_at,
        challenges_count=challenges_count,
        accounts_managed=accounts_managed,
    )


@router.delete("/api/moderators/{moderator_id}", tags=["Admin"])
def delete_moderator(
    moderator_id: int,
    request: Request,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Unlink dependent Attacker, Defender, and Challenge rows, then delete moderator."""
    authorize(current_user, Action.MODERATOR_DELETE, request)
    mod = db.query(Moderator).filter(Moderator.moderator_id == moderator_id).first()
    if not mod:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Moderator not found")

    mod_username = mod.username
    db.query(Attacker).filter(Attacker.moderator_id == moderator_id).update(
        {Attacker.moderator_id: None}, synchronize_session=False
    )
    db.query(Defender).filter(Defender.moderator_id == moderator_id).update(
        {Defender.moderator_id: None}, synchronize_session=False
    )
    db.query(Challenge).filter(Challenge.moderator_id == moderator_id).update(
        {Challenge.moderator_id: None}, synchronize_session=False
    )
    db.delete(mod)
    record_governance_audit(
        db,
        Action.MODERATOR_DELETE.value,
        current_user,
        f"Deleted moderator #{moderator_id} ({mod_username})",
        commit=False,
    )
    db.commit()
    return {"status": "deleted", "moderator_id": moderator_id}


@router.get("/api/attackers", response_model=List[AttackerResponse], tags=["Moderator"])
def list_attackers(
    request: Request,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """List attacker accounts scoped by ReBAC ownership with attempt counts and total score."""
    authorize(current_user, Action.OPERATOR_READ, request)
    q = db.query(Attacker)
    if current_user.role == "moderator":
        q = q.filter((Attacker.moderator_id == current_user.id) | (Attacker.moderator_id.is_(None)))
    attackers = q.order_by(Attacker.attacker_id.asc()).all()
    stats = {
        row[0]: (int(row[1]), int(row[2] or 0))
        for row in db.query(
            Attempt.attacker_id,
            func.count(Attempt.attempt_id),
            func.coalesce(func.sum(Attempt.score_earned), 0),
        )
        .group_by(Attempt.attacker_id)
        .all()
    }
    return [
        AttackerResponse(
            attacker_id=a.attacker_id,
            moderator_id=a.moderator_id,
            username=a.username,
            email=a.email,
            created_at=a.created_at,
            attempts_count=stats.get(a.attacker_id, (0, 0))[0],
            total_score=stats.get(a.attacker_id, (0, 0))[1],
        )
        for a in attackers
    ]


@router.post("/api/attackers", response_model=AttackerResponse, status_code=status.HTTP_201_CREATED, tags=["Moderator"])
def create_attacker(
    attacker_in: AttackerCreate,
    request: Request,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Create a new attacker account."""
    authorize(current_user, Action.OPERATOR_WRITE, request)
    if (
        current_user.role == "moderator"
        and attacker_in.moderator_id is not None
        and attacker_in.moderator_id != current_user.id
    ):
        record_security_strike(get_client_ip(request), weight=2, reason="rebac_assign_other_moderator")
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Moderators cannot assign operators to another moderator",
        )
    username = attacker_in.username.strip()
    email = attacker_in.email.strip().lower()
    ensure_unique_credentials(db, username=username, email=email)
    mod_id = attacker_in.moderator_id
    if mod_id is None and current_user.role == "moderator":
        mod_id = current_user.id
    validate_fk_exists(db, Moderator, "moderator_id", mod_id, "Moderator")

    new_attacker = Attacker(
        moderator_id=mod_id,
        username=username,
        email=email,
        password=hash_password(attacker_in.password),
        created_at=utc_now_naive(),
    )
    db.add(new_attacker)
    db.commit()
    db.refresh(new_attacker)
    return AttackerResponse(
        attacker_id=new_attacker.attacker_id,
        moderator_id=new_attacker.moderator_id,
        username=new_attacker.username,
        email=new_attacker.email,
        created_at=new_attacker.created_at,
        attempts_count=0,
        total_score=0,
    )


@router.put("/api/attackers/{attacker_id}", response_model=AttackerResponse, tags=["Moderator"])
def update_attacker(
    attacker_id: int,
    attacker_in: AttackerUpdate,
    request: Request,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Update an attacker's username, email, optional password, or moderator_id."""
    attacker = db.query(Attacker).filter(Attacker.attacker_id == attacker_id).first()
    if not attacker:
        authorize(current_user, Action.OPERATOR_WRITE, request)
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Attacker not found")
    authorize(current_user, Action.OPERATOR_WRITE, request, resource=attacker)

    prev_mod_id = attacker.moderator_id
    if attacker_in.moderator_id is not None:
        if current_user.role == "moderator" and attacker_in.moderator_id != current_user.id:
            record_security_strike(get_client_ip(request), weight=2, reason="rebac_reassign_other_moderator")
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Moderators cannot reassign operators to another moderator",
            )
        validate_fk_exists(db, Moderator, "moderator_id", attacker_in.moderator_id, "Moderator")
        attacker.moderator_id = attacker_in.moderator_id

    apply_account_updates(db, attacker, Attacker, "attacker_id", attacker_id, attacker_in)
    if attacker_in.moderator_id is not None and attacker_in.moderator_id != prev_mod_id:
        record_governance_audit(
            db,
            Action.OPERATOR_WRITE.value,
            current_user,
            f"Assigned attacker #{attacker.attacker_id} ({attacker.username}) from moderator #{prev_mod_id} to #{attacker.moderator_id}",
            commit=False,
        )
    db.commit()
    db.refresh(attacker)

    row = (
        db.query(
            func.count(Attempt.attempt_id),
            func.coalesce(func.sum(Attempt.score_earned), 0),
        )
        .filter(Attempt.attacker_id == attacker_id)
        .first()
    )
    return AttackerResponse(
        attacker_id=attacker.attacker_id,
        moderator_id=attacker.moderator_id,
        username=attacker.username,
        email=attacker.email,
        created_at=attacker.created_at,
        attempts_count=int(row[0] or 0),
        total_score=int(row[1] or 0),
    )


@router.delete("/api/attackers/{attacker_id}", tags=["Moderator"])
def delete_attacker(
    attacker_id: int,
    request: Request,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Delete dependent Attempt rows and remove the attacker account."""
    attacker = db.query(Attacker).filter(Attacker.attacker_id == attacker_id).first()
    if not attacker:
        authorize(current_user, Action.OPERATOR_DELETE, request)
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Attacker not found")
    authorize(current_user, Action.OPERATOR_DELETE, request, resource=attacker)

    attacker_username = attacker.username
    db.query(Attempt).filter(Attempt.attacker_id == attacker_id).delete(synchronize_session=False)
    db.delete(attacker)
    purge_user_pedagogy("attacker", attacker_id)
    record_governance_audit(
        db,
        Action.OPERATOR_DELETE.value,
        current_user,
        f"Deleted attacker #{attacker_id} ({attacker_username})",
        commit=False,
    )
    db.commit()
    return {"status": "deleted", "attacker_id": attacker_id}


@router.get("/api/defenders", response_model=List[DefenderResponse], tags=["Moderator"])
def list_defenders(
    request: Request,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """List defender accounts scoped by ReBAC ownership with defense counts and total score."""
    authorize(current_user, Action.OPERATOR_READ, request)
    q = db.query(Defender)
    if current_user.role == "moderator":
        q = q.filter((Defender.moderator_id == current_user.id) | (Defender.moderator_id.is_(None)))
    defenders = q.order_by(Defender.defender_id.asc()).all()
    stats = {
        row[0]: (int(row[1]), int(row[2] or 0))
        for row in db.query(
            Defense.defender_id,
            func.count(Defense.defense_id),
            func.coalesce(func.sum(Defense.score_earned), 0),
        )
        .group_by(Defense.defender_id)
        .all()
    }
    return [
        DefenderResponse(
            defender_id=d.defender_id,
            moderator_id=d.moderator_id,
            username=d.username,
            email=d.email,
            created_at=d.created_at,
            defenses_count=stats.get(d.defender_id, (0, 0))[0],
            total_score=stats.get(d.defender_id, (0, 0))[1],
        )
        for d in defenders
    ]


@router.post("/api/defenders", response_model=DefenderResponse, status_code=status.HTTP_201_CREATED, tags=["Moderator"])
def create_defender(
    defender_in: DefenderCreate,
    request: Request,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Create a new defender account."""
    authorize(current_user, Action.OPERATOR_WRITE, request)
    if (
        current_user.role == "moderator"
        and defender_in.moderator_id is not None
        and defender_in.moderator_id != current_user.id
    ):
        record_security_strike(get_client_ip(request), weight=2, reason="rebac_assign_other_moderator")
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Moderators cannot assign operators to another moderator",
        )
    username = defender_in.username.strip()
    email = defender_in.email.strip().lower()
    ensure_unique_credentials(db, username=username, email=email)
    mod_id = defender_in.moderator_id
    if mod_id is None and current_user.role == "moderator":
        mod_id = current_user.id
    validate_fk_exists(db, Moderator, "moderator_id", mod_id, "Moderator")

    new_defender = Defender(
        moderator_id=mod_id,
        username=username,
        email=email,
        password=hash_password(defender_in.password),
        created_at=utc_now_naive(),
    )
    db.add(new_defender)
    db.commit()
    db.refresh(new_defender)
    return DefenderResponse(
        defender_id=new_defender.defender_id,
        moderator_id=new_defender.moderator_id,
        username=new_defender.username,
        email=new_defender.email,
        created_at=new_defender.created_at,
        defenses_count=0,
        total_score=0,
    )


@router.put("/api/defenders/{defender_id}", response_model=DefenderResponse, tags=["Moderator"])
def update_defender(
    defender_id: int,
    defender_in: DefenderUpdate,
    request: Request,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Update a defender's username, email, optional password, or moderator_id."""
    defender = db.query(Defender).filter(Defender.defender_id == defender_id).first()
    if not defender:
        authorize(current_user, Action.OPERATOR_WRITE, request)
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Defender not found")
    authorize(current_user, Action.OPERATOR_WRITE, request, resource=defender)

    prev_mod_id = defender.moderator_id
    if defender_in.moderator_id is not None:
        if current_user.role == "moderator" and defender_in.moderator_id != current_user.id:
            record_security_strike(get_client_ip(request), weight=2, reason="rebac_reassign_other_moderator")
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Moderators cannot reassign operators to another moderator",
            )
        validate_fk_exists(db, Moderator, "moderator_id", defender_in.moderator_id, "Moderator")
        defender.moderator_id = defender_in.moderator_id

    apply_account_updates(db, defender, Defender, "defender_id", defender_id, defender_in)
    if defender_in.moderator_id is not None and defender_in.moderator_id != prev_mod_id:
        record_governance_audit(
            db,
            Action.OPERATOR_WRITE.value,
            current_user,
            f"Assigned defender #{defender.defender_id} ({defender.username}) from moderator #{prev_mod_id} to #{defender.moderator_id}",
            commit=False,
        )
    db.commit()
    db.refresh(defender)

    row = (
        db.query(
            func.count(Defense.defense_id),
            func.coalesce(func.sum(Defense.score_earned), 0),
        )
        .filter(Defense.defender_id == defender_id)
        .first()
    )
    return DefenderResponse(
        defender_id=defender.defender_id,
        moderator_id=defender.moderator_id,
        username=defender.username,
        email=defender.email,
        created_at=defender.created_at,
        defenses_count=int(row[0] or 0),
        total_score=int(row[1] or 0),
    )


@router.delete("/api/defenders/{defender_id}", tags=["Moderator"])
def delete_defender(
    defender_id: int,
    request: Request,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Delete dependent Defense rows and remove the defender account."""
    defender = db.query(Defender).filter(Defender.defender_id == defender_id).first()
    if not defender:
        authorize(current_user, Action.OPERATOR_DELETE, request)
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Defender not found")
    authorize(current_user, Action.OPERATOR_DELETE, request, resource=defender)

    defender_username = defender.username
    db.query(Defense).filter(Defense.defender_id == defender_id).delete(synchronize_session=False)
    db.delete(defender)
    purge_user_pedagogy("defender", defender_id)
    record_governance_audit(
        db,
        Action.OPERATOR_DELETE.value,
        current_user,
        f"Deleted defender #{defender_id} ({defender_username})",
        commit=False,
    )
    db.commit()
    return {"status": "deleted", "defender_id": defender_id}


@router.post("/api/challenges", response_model=ChallengeResponse, status_code=status.HTTP_201_CREATED, tags=["Challenges"])
def create_challenge(
    challenge_in: ChallengeCreate,
    request: Request,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Create a new training challenge (Moderator/Admin action)."""
    authorize(current_user, Action.CHALLENGE_WRITE, request)
    if (
        current_user.role == "moderator"
        and challenge_in.moderator_id is not None
        and challenge_in.moderator_id != current_user.id
    ):
        record_security_strike(get_client_ip(request), weight=2, reason="rebac_assign_other_moderator")
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Moderators cannot assign challenges to another moderator",
        )
    mod_id = challenge_in.moderator_id
    if mod_id is None and current_user.role == "moderator":
        mod_id = current_user.id
    validate_fk_exists(db, Moderator, "moderator_id", mod_id, "Moderator")
    new_challenge = Challenge(
        moderator_id=mod_id,
        title=challenge_in.title.strip(),
        vulnerability_type=challenge_in.vulnerability_type.strip(),
        difficulty=challenge_in.difficulty.strip(),
        dvwa_page_ref=challenge_in.dvwa_page_ref.strip(),
        reference_payload=challenge_in.reference_payload,
    )
    db.add(new_challenge)
    db.commit()
    db.refresh(new_challenge)
    return new_challenge


@router.put("/api/challenges/{challenge_id}", response_model=ChallengeResponse, tags=["Challenges"])
def update_challenge(
    challenge_id: int,
    challenge_in: ChallengeUpdate,
    request: Request,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Update an existing challenge (Moderator/Admin action)."""
    challenge = db.query(Challenge).filter(Challenge.challenge_id == challenge_id).first()
    if not challenge:
        authorize(current_user, Action.CHALLENGE_WRITE, request)
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Challenge not found")
    authorize(current_user, Action.CHALLENGE_WRITE, request, resource=challenge)

    if challenge_in.moderator_id is not None:
        if current_user.role == "moderator" and challenge_in.moderator_id != current_user.id:
            record_security_strike(get_client_ip(request), weight=2, reason="rebac_reassign_other_moderator")
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Moderators cannot reassign challenges to another moderator",
            )
        validate_fk_exists(db, Moderator, "moderator_id", challenge_in.moderator_id, "Moderator")
        challenge.moderator_id = challenge_in.moderator_id
    if challenge_in.title is not None:
        challenge.title = challenge_in.title.strip()
    if challenge_in.vulnerability_type is not None:
        challenge.vulnerability_type = challenge_in.vulnerability_type.strip()
    if challenge_in.difficulty is not None:
        challenge.difficulty = challenge_in.difficulty.strip()
    if challenge_in.dvwa_page_ref is not None:
        challenge.dvwa_page_ref = challenge_in.dvwa_page_ref.strip()
    if challenge_in.reference_payload is not None:
        challenge.reference_payload = challenge_in.reference_payload

    db.commit()
    db.refresh(challenge)
    return challenge


@router.delete("/api/challenges/{challenge_id}", tags=["Challenges"])
def delete_challenge(
    challenge_id: int,
    request: Request,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Delete dependent Attempt, Defense, and Alert rows, then remove the challenge."""
    challenge = db.query(Challenge).filter(Challenge.challenge_id == challenge_id).first()
    if not challenge:
        authorize(current_user, Action.CHALLENGE_DELETE, request)
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Challenge not found")
    authorize(current_user, Action.CHALLENGE_DELETE, request, resource=challenge)

    challenge_title = challenge.title
    db.query(Attempt).filter(Attempt.challenge_id == challenge_id).delete(synchronize_session=False)
    db.query(Defense).filter(Defense.challenge_id == challenge_id).delete(synchronize_session=False)
    db.query(Alert).filter(Alert.challenge_id == challenge_id).delete(synchronize_session=False)
    db.delete(challenge)
    record_governance_audit(
        db,
        Action.CHALLENGE_DELETE.value,
        current_user,
        f"Deleted challenge #{challenge_id} ({challenge_title})",
        challenge_id=None,
        commit=False,
    )
    db.commit()
    purge_challenge_pedagogy(challenge_id)
    return {"status": "deleted", "challenge_id": challenge_id}


@router.get("/api/activity", response_model=List[ActivityItemResponse], tags=["Moderator"])
def list_activity(
    request: Request,
    event_type: Optional[str] = Query(default="all"),
    challenge_id: Optional[int] = Query(default=None),
    search: Optional[str] = Query(default=None),
    limit: int = Query(default=100, ge=1, le=1000),
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return unified reverse-chronological activity across alerts, attempts, and defenses."""
    authorize(current_user, Action.ACTIVITY_READ, request)
    return _query_activity_items(
        db,
        event_type=event_type,
        challenge_id=challenge_id,
        search=search,
        limit=limit,
        current_user=current_user,
        request=request,
    )


@router.get("/api/reports/export", tags=["Moderator"])
def export_activity_csv(
    request: Request,
    event_type: Optional[str] = Query(default="all"),
    challenge_id: Optional[int] = Query(default=None),
    search: Optional[str] = Query(default=None),
    limit: int = Query(default=1000, ge=1, le=5000),
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Export unified activity log as a DDE-sanitized downloadable CSV attachment."""
    authorize(current_user, Action.ACTIVITY_EXPORT, request)
    items = _query_activity_items(
        db,
        event_type=event_type,
        challenge_id=challenge_id,
        search=search,
        limit=limit,
        current_user=current_user,
        request=request,
    )
    record_governance_audit(
        db,
        Action.ACTIVITY_EXPORT.value,
        current_user,
        f"Exported {len(items)} activity row(s) (event_type={event_type}, challenge_id={challenge_id})",
        challenge_id=challenge_id,
        commit=True,
    )
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(["id", "kind", "title", "subtitle", "challenge_id", "challenge_title", "actor", "status", "timestamp"])
    for item in items:
        writer.writerow([
            sanitize_csv_cell(item.id),
            sanitize_csv_cell(item.kind),
            sanitize_csv_cell(item.title),
            sanitize_csv_cell(item.subtitle),
            sanitize_csv_cell(item.challenge_id if item.challenge_id is not None else ""),
            sanitize_csv_cell(item.challenge_title or ""),
            sanitize_csv_cell(item.actor),
            sanitize_csv_cell(item.status),
            sanitize_csv_cell(item.timestamp.isoformat()),
        ])
    buffer.seek(0)
    return StreamingResponse(
        buffer,
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="cyberforge-activity.csv"'},
    )


def _compute_age_brackets(db: Session) -> dict[str, int]:
    """Aggregate Attacker + Defender ages into anonymous cohort buckets via SQL CASE WHEN (no raw age PII)."""
    brackets = {"13-17": 0, "18-24": 0, "25-34": 0, "35+": 0, "unspecified": 0}
    for model in (Attacker, Defender):
        bucket = case(
            (model.age.is_(None), "unspecified"),
            (model.age <= 17, "13-17"),
            (model.age <= 24, "18-24"),
            (model.age <= 34, "25-34"),
            else_="35+",
        )
        for key, cnt in db.query(bucket, func.count()).group_by(bucket).all():
            brackets[key] = brackets.get(key, 0) + int(cnt)
    return brackets


@router.get("/api/admin/stats", response_model=PlatformStatsResponse, tags=["Admin"])
def get_platform_stats(
    request: Request,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Platform-wide totals and metrics for Admin dashboard."""
    authorize(current_user, Action.ADMIN_STATS_READ, request)
    unassigned_att = db.query(Attacker).filter(Attacker.moderator_id.is_(None)).count()
    unassigned_def = db.query(Defender).filter(Defender.moderator_id.is_(None)).count()
    gov_audits = db.query(Alert).filter(Alert.alert_type == "GOVERNANCE_AUDIT").count()
    recon_blocked = db.query(Alert).filter(Alert.alert_type == "RECON_BLOCKED").count()
    return PlatformStatsResponse(
        admins_count=db.query(Admin).count(),
        moderators_count=db.query(Moderator).count(),
        attackers_count=db.query(Attacker).count(),
        defenders_count=db.query(Defender).count(),
        challenges_count=db.query(Challenge).count(),
        total_attempts=db.query(Attempt).count(),
        total_defenses=db.query(Defense).count(),
        total_alerts=db.query(Alert).count(),
        unassigned_trainees_count=unassigned_att + unassigned_def,
        governance_audits_count=gov_audits,
        recon_blocked_count=recon_blocked,
        age_brackets=_compute_age_brackets(db),
    )


@router.get("/api/moderator/cohort-readiness", tags=["Moderator"])
def get_moderator_cohort_readiness(
    request: Request,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Ops-plane endpoint surfacing ReBAC-scoped Red vs Blue mastery gaps and medium-blacklist failures."""
    authorize(current_user, Action.ACTIVITY_READ, request)

    ch_q = db.query(Challenge)
    att_q = db.query(Attempt)
    def_q = db.query(Defense)

    if current_user.role == "moderator":
        ch_q = ch_q.filter((Challenge.moderator_id == current_user.id) | (Challenge.moderator_id.is_(None)))
        att_q = (
            att_q.join(Attacker, Attempt.attacker_id == Attacker.attacker_id)
            .join(Challenge, Attempt.challenge_id == Challenge.challenge_id)
            .filter(
                (Attacker.moderator_id == current_user.id) | (Attacker.moderator_id.is_(None)),
                (Challenge.moderator_id == current_user.id) | (Challenge.moderator_id.is_(None)),
            )
        )
        def_q = (
            def_q.join(Defender, Defense.defender_id == Defender.defender_id)
            .join(Challenge, Defense.challenge_id == Challenge.challenge_id)
            .filter(
                (Defender.moderator_id == current_user.id) | (Defender.moderator_id.is_(None)),
                (Challenge.moderator_id == current_user.id) | (Challenge.moderator_id.is_(None)),
            )
        )

    challenges = ch_q.order_by(Challenge.challenge_id.asc()).all()
    attempts = att_q.all()
    defenses = def_q.all()

    att_stats: dict[int, dict[str, int]] = {}
    for row in attempts:
        entry = att_stats.setdefault(row.challenge_id, {"red_attempts": 0, "red_solves": 0})
        entry["red_attempts"] += 1
        if row.status == "success":
            entry["red_solves"] += 1

    def_stats: dict[int, dict[str, int]] = {}
    for row in defenses:
        entry = def_stats.setdefault(row.challenge_id, {"blue_attempts": 0, "blue_verified": 0, "medium_trap_failures": 0})
        entry["blue_attempts"] += 1
        if row.verified:
            entry["blue_verified"] += 1
        elif (row.security_level_applied or "").strip().lower() == "medium":
            entry["medium_trap_failures"] += 1

    items = []
    for ch in challenges:
        adapter = resolve_target_adapter(ch.dvwa_page_ref)
        a = att_stats.get(ch.challenge_id, {"red_attempts": 0, "red_solves": 0})
        d = def_stats.get(ch.challenge_id, {"blue_attempts": 0, "blue_verified": 0, "medium_trap_failures": 0})
        items.append(
            {
                "challenge_id": ch.challenge_id,
                "title": ch.title,
                "vulnerability_type": ch.vulnerability_type,
                "target_engine": adapter.engine_id,
                "module_key": adapter.resolve_module(ch.dvwa_page_ref),
                "difficulty": ch.difficulty,
                "red_attempts": a["red_attempts"],
                "red_solves": a["red_solves"],
                "blue_attempts": d["blue_attempts"],
                "blue_verified": d["blue_verified"],
                "medium_trap_failures": d["medium_trap_failures"],
            }
        )
    return {"challenges": items, "total_challenges": len(items)}


@router.get("/api/admin/rag/status", response_model=RagStatusResponse, tags=["Admin"])
def get_rag_status(
    request: Request,
    current_user: AuthenticatedUser = Depends(get_current_user),
):
    """Admin-only Ops endpoint reporting RAG vector index completeness and model status."""
    authorize(current_user, Action.ADMIN_STATS_READ, request)
    return RagStatusResponse(**get_rag_index_status())


@router.post("/api/admin/rag/reindex", response_model=RagReindexResponse, tags=["Admin"])
def trigger_rag_reindex(
    request: Request,
    force: bool = Query(default=False),
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Admin-only Ops endpoint running incremental SHA-256 sync on the RAG SimpleVectorStore."""
    authorize(current_user, Action.ADMIN_RAG_REINDEX, request)
    check_rate_limit("rag_reindex_admin", f"admin:{current_user.id}", limit=5, window_seconds=300)
    try:
        stats = sync_static_index(force=force)
    except ReindexInProgressError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc
    invalidate_mentor_caches()
    record_governance_audit(
        db,
        Action.ADMIN_RAG_REINDEX.value,
        current_user,
        (
            f"RAG index sync ({stats.get('status')}): "
            f"new={stats.get('indexed_new')}, reused={stats.get('reused_cached')}, "
            f"pruned={stats.get('pruned')}, total={stats.get('total_chunks')}"
        ),
        commit=True,
    )
    return RagReindexResponse(**stats)
