import datetime
from types import SimpleNamespace
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import func
from sqlalchemy.orm import Session, sessionmaker

from ..curriculum import (
    LAB_GUIDES,
    LEARNING_TRACKS,
    evaluate_recall_drill,
    get_paths_catalog,
    get_role_course_detail,
    get_role_courses_for_role,
    grade_role_course_exam,
    get_public_guide,
    get_public_recall_drill,
    get_roadmap_catalog,
    grade_patch_choice,
    grade_patch_workbench_slots,
    has_patch_workbench,
    is_ai_copilot_trap,
)
from ..database import get_db
from ..dvwa import (
    fetch_all_dvwa_sources as _raw_fetch_all_dvwa_sources,
    verify_attack as _raw_verify_attack,
    verify_defense as _raw_verify_defense,
)
from ..models import Alert, Attempt, Attacker, Challenge, Defense, Defender
from ..policy import Action, authorize, utc_now_naive
from ..schemas import (
    AlertResponse,
    AttemptCreate,
    AttemptResponse,
    ChallengeResponse,
    ChallengeSourceResponse,
    DefenseCreate,
    DefenseResponse,
    LocateSinkRequest,
    LocateSinkResponse,
    MentorAskRequest,
    MentorAskResponse,
    ProbeRequest,
    ProbeResponse,
    RecallCheckRequest,
    RecallCheckResponse,
    RoleCourseExamSubmitRequest,
)
from ..security import AuthenticatedUser, check_rate_limit, get_current_user
from ..services import (
    DIFFICULTY_POINTS,
    SENSITIVE_ALERT_TYPES,
    TIER_SCORE_MULTIPLIER,
    assert_cohort_challenge_access,
    compute_vulnerable_lines,
    decode_tier_payload,
    encode_tier_payload,
    evaluate_attempt_payload,
    format_defender_alert_message,
    get_learner_cohort_moderator_id,
    get_other_cohort_usernames,
    is_alert_visible_to_moderator,
    resolve_main_callable,
    scope_challenges_for_actor,
)
from ..rag_mentor import answer_mentor_question
from ..targets import resolve_target_adapter
from ..tutor_engine import (
    compute_decay_status,
    compute_mastery_profile,
    compute_tier_diffs,
    diagnose_attempt,
    get_user_course_exam_map,
    record_course_exam_result,
    diagnose_defense,
    has_located_sink,
    has_probed_challenge,
    mark_challenge_probed,
    mark_sink_located,
    verify_sink_line,
)

router = APIRouter()


def _fetch_sources(adapter, module_key: str) -> dict[str, str]:
    if adapter.engine_id == "dvwa":
        fn = resolve_main_callable("fetch_all_dvwa_sources", _raw_fetch_all_dvwa_sources)
        if fn is not _raw_fetch_all_dvwa_sources:
            return fn(module_key)
    return adapter.fetch_all_sources(module_key)


def _run_attack(adapter, challenge, payload: str, level: str, overrides: dict):
    if adapter.engine_id == "dvwa":
        fn = resolve_main_callable("verify_attack", _raw_verify_attack)
        if fn is not _raw_verify_attack:
            return fn(challenge, payload, target_security_level=level, request_overrides=overrides)
    return adapter.verify_attack(challenge, payload, level=level, request_overrides=overrides)


def _run_defense(adapter, challenge, security_level_applied: str, cohort_payloads: list[str]):
    if adapter.engine_id == "dvwa":
        fn = resolve_main_callable("verify_defense", _raw_verify_defense)
        if fn is not _raw_verify_defense:
            return fn(challenge, security_level_applied, cohort_payloads=cohort_payloads)
    return adapter.verify_defense(challenge, security_level_applied, cohort_payloads=cohort_payloads)


def _get_user_decay_state(
    db: Session,
    current_user: AuthenticatedUser,
    by_module: dict[str, int],
) -> tuple[dict[str, str], dict[str, int]]:
    """Compute per-module memory decay status and summary counts from Postgres verification timestamps."""
    last_verified_by_cid: dict[int, datetime.datetime] = {}
    if current_user.role == "attacker":
        rows = (
            db.query(Attempt.challenge_id, func.max(Attempt.timestamp))
            .filter(Attempt.attacker_id == current_user.id, Attempt.status == "success")
            .group_by(Attempt.challenge_id)
            .all()
        )
        for cid, ts in rows:
            if ts is not None:
                last_verified_by_cid[cid] = ts
    elif current_user.role == "defender":
        rows = (
            db.query(Defense.challenge_id, func.max(Defense.timestamp))
            .filter(Defense.defender_id == current_user.id, Defense.verified.is_(True))
            .group_by(Defense.challenge_id)
            .all()
        )
        for cid, ts in rows:
            if ts is not None:
                last_verified_by_cid[cid] = ts

    now_utc = utc_now_naive()
    decay_map: dict[str, str] = {}
    decay_counts = {"fresh": 0, "fading": 0, "review_due": 0, "unattempted": 0}
    for tr in LEARNING_TRACKS:
        for mod in tr["modules"]:
            cid = by_module.get(mod)
            status_val = compute_decay_status(last_verified_by_cid.get(cid), now=now_utc) if cid is not None else "unattempted"
            decay_map[mod] = status_val
            decay_counts[status_val] += 1
    return decay_map, decay_counts


@router.get("/api/tracks", tags=["Challenges"])
def list_learning_tracks(
    request: Request,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return the 4 structured OWASP learning tracks with cohort-scoped challenges and spoiler-free metadata."""
    authorize(current_user, Action.TRACKS_READ, request)
    challenges = scope_challenges_for_actor(db.query(Challenge), db, current_user).order_by(Challenge.challenge_id.asc()).all()
    by_module: dict[str, ChallengeResponse] = {}
    cid_by_module: dict[str, int] = {}
    for ch in challenges:
        adapter = resolve_target_adapter(ch.dvwa_page_ref)
        mod = adapter.resolve_module(ch.dvwa_page_ref)
        if mod and mod not in by_module:
            ch_resp = ChallengeResponse.model_validate(ch)
            if current_user.role == "attacker":
                ch_resp.reference_payload = None
            by_module[mod] = ch_resp
            cid_by_module[mod] = ch.challenge_id

    decay_map, _ = _get_user_decay_state(db, current_user, cid_by_module)
    courses_by_id = {c.track_id: c.model_dump() for c in get_paths_catalog().courses}

    result = []
    for tr in LEARNING_TRACKS:
        items = [by_module[m] for m in tr["modules"] if m in by_module]
        course_meta = courses_by_id.get(tr["track_id"], {})
        module_meta = {}
        for mod in tr["modules"]:
            guide = LAB_GUIDES.get(mod)
            if guide:
                module_meta[mod] = {
                    "title": guide["title"],
                    "summary": guide["summary"],
                    "difficulty": guide["difficulty"],
                    "estimated_mins": guide["estimated_mins"],
                    "language": guide["language"],
                    "target_engine": guide["target_engine"],
                    "request_mode": guide.get("request_mode", "form_param"),
                    "status": guide["status"],
                    "decay_status": decay_map.get(mod, "unattempted"),
                }
        result.append(
            {
                "track_id": tr["track_id"],
                "track_order": tr["track_order"],
                "path_id": course_meta.get("path_id", "path_1_classic_web"),
                "title": tr["title"],
                "subtitle": tr["subtitle"],
                "difficulty": course_meta.get("difficulty", "Easy -> Hard"),
                "estimated_mins": course_meta.get("estimated_mins", 60),
                "prerequisites": course_meta.get("prerequisites", []),
                "target_engine": course_meta.get("target_engine", "dvwa"),
                "language": course_meta.get("language", "php"),
                "rewind_recap": course_meta.get("rewind_recap"),
                "modules": tr["modules"],
                "module_meta": module_meta,
                "challenges": items,
            }
        )
    return result


_LAB_ROUTE_PREFIX = {"attacker": "/studio", "defender": "/remediate"}
_DECAY_DUE = frozenset({"fading", "review_due"})


def _build_role_course_context(db: Session, current_user: AuthenticatedUser) -> dict:
    """Collect cohort-scoped challenges, learner solve/tier state, decay map, and exam results (Postgres-verified)."""
    challenges = (
        scope_challenges_for_actor(db.query(Challenge), db, current_user)
        .order_by(Challenge.challenge_id.asc())
        .all()
    )
    ch_by_module: dict[str, Challenge] = {}
    for ch in challenges:
        adapter = resolve_target_adapter(ch.dvwa_page_ref)
        mod = adapter.resolve_module(ch.dvwa_page_ref)
        if mod and mod not in ch_by_module:
            ch_by_module[mod] = ch

    tiers_by_cid: dict[int, set[str]] = {}
    if current_user.role == "attacker":
        for cid, payload in (
            db.query(Attempt.challenge_id, Attempt.payload_used)
            .filter(Attempt.attacker_id == current_user.id, Attempt.status == "success")
            .all()
        ):
            tiers_by_cid.setdefault(cid, set()).add(decode_tier_payload(payload)[0])
    elif current_user.role == "defender":
        for (cid,) in (
            db.query(Defense.challenge_id)
            .filter(Defense.defender_id == current_user.id, Defense.verified.is_(True))
            .distinct()
            .all()
        ):
            tiers_by_cid[cid] = {"verified"}

    decay_map, _ = _get_user_decay_state(
        db, current_user, {m: ch.challenge_id for m, ch in ch_by_module.items()}
    )
    return {
        "ch_by_module": ch_by_module,
        "tiers_by_cid": tiers_by_cid,
        "decay_map": decay_map,
        "exam_map": get_user_course_exam_map(current_user.role, current_user.id),
        "track_by_module": {m: tr["track_id"] for tr in LEARNING_TRACKS for m in tr["modules"]},
    }


def _course_linked_labs(course: dict, role: str, ctx: dict) -> list[dict]:
    """Build spoiler-safe lab summaries for a topic course."""
    seen: set[int] = set()
    labs: list[dict] = []
    for mod in course["modules"]:
        ch = ctx["ch_by_module"].get(mod)
        if ch is None or ch.challenge_id in seen:
            continue
        seen.add(ch.challenge_id)
        cid = ch.challenge_id
        tiers = ctx["tiers_by_cid"].get(cid, set())
        done = bool(tiers)
        route = f"{_LAB_ROUTE_PREFIX[role]}/{cid}?course={course['course_id']}"
        labs.append(
            {
                "challenge_id": cid,
                "module_key": mod,
                "title": (LAB_GUIDES.get(mod) or {}).get("title") or ch.title,
                "track_id": ctx["track_by_module"].get(mod, ""),
                "tier_solved_count": len(tiers),
                "completed": done,
                "solved": done,
                "verified": done if role == "defender" else False,
                "decay_status": ctx["decay_map"].get(mod, "unattempted"),
                "route_path": route,
            }
        )
    return labs


def _enrich_role_course(course: dict, role: str, ctx: dict) -> dict:
    """Overlay Postgres-derived progress, decay, and exam state onto a loader course dict."""
    exam = ctx["exam_map"].get(course["course_id"]) or {}
    exam_passed = bool(exam.get("passed"))
    labs = _course_linked_labs(course, role, ctx)
    if course["status"] == "foundation":
        # ponytail: foundation micro-labs are client-side; the server-graded exam is the only verifiable signal.
        total_labs = len(course["foundation_ids"])
        completed_labs = total_labs if exam_passed else 0
    else:
        total_labs = len(labs)
        completed_labs = sum(1 for lab in labs if lab["completed"])
    live = course["status"] != "upcoming"
    needs_exam = bool(course.get("has_mini_exam", course.get("mini_exam") is not None))
    completed = bool(
        live
        and total_labs > 0
        and completed_labs >= total_labs
        and (exam_passed or not needs_exam)
    )
    decays = [ctx["decay_map"].get(m, "unattempted") for m in course["modules"]]
    fading_due = any(d in _DECAY_DUE for d in decays)
    worst = "review_due" if "review_due" in decays else "fading" if "fading" in decays else (
        "fresh" if "fresh" in decays else "unattempted"
    )
    enriched = dict(course)
    enriched.update(
        {
            "course_code": course["code"],
            "linked_labs": labs,
            "completed_labs": completed_labs,
            "total_labs": total_labs,
            "solved_labs": completed_labs,
            "exam_passed": exam_passed,
            "last_score": exam.get("score"),
            "completed": completed,
            "fading_due": fading_due,
            "decay_status": worst,
        }
    )
    return enriched


def _adjacent_courses(course_id: str, role: str) -> tuple[Optional[dict], Optional[dict]]:
    """Return (previous, next) non-upcoming courses in curriculum order for this role."""
    ordered = [c for c in get_role_courses_for_role(role) if c["status"] != "upcoming"]
    for idx, c in enumerate(ordered):
        if c["course_id"] == course_id:
            return (ordered[idx - 1] if idx > 0 else None, ordered[idx + 1] if idx + 1 < len(ordered) else None)
    return None, None


@router.get("/api/curriculum/courses", tags=["Challenges"])
def list_role_courses(
    request: Request,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return role-scoped topic courses with Postgres-derived lab progress, decay, and exam state (spoiler-free)."""
    authorize(current_user, Action.TRACKS_READ, request)
    try:
        base_courses = get_role_courses_for_role(current_user.role)
    except PermissionError:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Courses are not available for this role")
    ctx = _build_role_course_context(db, current_user)
    ctx["user_id"] = current_user.id
    courses = [_enrich_role_course(c, current_user.role, ctx) for c in base_courses]

    by_id = {c["course_id"]: c for c in courses}
    next_course_id = None
    for c in courses:
        if c["status"] == "upcoming" or c["completed"]:
            continue
        if all(by_id.get(p, {}).get("completed") for p in c["prerequisites"]):
            next_course_id = c["course_id"]
            break
    live = [c for c in courses if c["status"] != "upcoming"]
    fading = [c for c in courses if c["fading_due"]]
    summary = {
        "total_courses": len(courses),
        "live_courses": len(live),
        "completed_courses": sum(1 for c in courses if c["completed"]),
        "completed_labs": sum(c["completed_labs"] for c in live if c["status"] != "foundation"),
        "total_labs": sum(c["total_labs"] for c in live if c["status"] != "foundation"),
        "passed_exams": sum(1 for c in courses if c["exam_passed"]),
        "fading_courses": len(fading),
        "next_course_id": next_course_id,
        "due_course_id": fading[0]["course_id"] if fading else None,
    }
    summary["labs_cleared"] = summary["completed_labs"]
    summary["fading_count"] = summary["fading_courses"]
    return {"courses": courses, "summary": summary}


@router.get("/api/curriculum/courses/{course_id}", tags=["Challenges"])
def get_role_course(
    course_id: str,
    request: Request,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return one role-scoped course syllabus with linked labs; exam answer keys never leave the server."""
    authorize(current_user, Action.TRACKS_READ, request)
    try:
        detail = get_role_course_detail(course_id, current_user.role)
    except PermissionError:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Course is not available for this role")
    except KeyError:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found")
    ctx = _build_role_course_context(db, current_user)
    ctx["user_id"] = current_user.id
    detail["has_mini_exam"] = detail["mini_exam"] is not None
    enriched = _enrich_role_course(detail, current_user.role, ctx)
    enriched.pop("has_mini_exam", None)
    if enriched["mini_exam"] is not None:
        enriched["mini_exam"]["passed"] = enriched["exam_passed"]
        enriched["mini_exam"]["score"] = enriched.get("last_score")
    prev_c, next_c = _adjacent_courses(course_id, current_user.role)
    enriched.update(
        {
            "prev_course_id": prev_c["course_id"] if prev_c else None,
            "next_course_id": next_c["course_id"] if next_c else None,
            "next_course_title": next_c["title"] if next_c else None,
        }
    )
    return enriched


@router.post("/api/curriculum/courses/{course_id}/exam", tags=["Challenges"])
def submit_role_course_exam(
    course_id: str,
    body: RoleCourseExamSubmitRequest,
    request: Request,
    current_user: AuthenticatedUser = Depends(get_current_user),
):
    """Server-grade a topic mini-exam; reveals diagnostics only for correct answers, never unchosen keys."""
    authorize(current_user, Action.TRACKS_READ, request)
    check_rate_limit("course_exam_user", f"{current_user.role}:{current_user.id}", limit=15, window_seconds=60)
    try:
        result = grade_role_course_exam(course_id, current_user.role, body.answers)
    except PermissionError:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Course is not available for this role")
    except KeyError:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found")
    record_course_exam_result(
        current_user.role, current_user.id, result["course_id"], result["passed"], result["score"], result["total"]
    )
    best = get_user_course_exam_map(current_user.role, current_user.id).get(result["course_id"]) or {}
    _, next_c = _adjacent_courses(result["course_id"], current_user.role)
    return {
        **result,
        "exam_passed": bool(best.get("passed")),
        "next_course_id": next_c["course_id"] if next_c else None,
        "next_course_title": next_c["title"] if next_c else None,
    }


@router.get("/api/curriculum/roadmap", tags=["Challenges"])
def get_curriculum_roadmap(
    request: Request,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return spoiler-free 4-path curriculum roadmap, Course 0.1 micro-labs, placement check, and decay summary."""
    authorize(current_user, Action.TRACKS_READ, request)
    challenges = scope_challenges_for_actor(db.query(Challenge), db, current_user).order_by(Challenge.challenge_id.asc()).all()
    cid_by_module: dict[str, int] = {}
    for ch in challenges:
        adapter = resolve_target_adapter(ch.dvwa_page_ref)
        mod = adapter.resolve_module(ch.dvwa_page_ref)
        if mod and mod not in cid_by_module:
            cid_by_module[mod] = ch.challenge_id
    decay_map, decay_counts = _get_user_decay_state(db, current_user, cid_by_module)
    catalog = get_roadmap_catalog()
    for mod, card in catalog["module_cards"].items():
        card["decay_status"] = decay_map.get(mod, "unattempted")
    catalog["decay_summary"] = decay_counts
    return catalog


@router.get("/api/challenges", response_model=List[ChallengeResponse], tags=["Challenges"])
def list_challenges(
    request: Request,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """List available cohort-scoped challenges ordered by ID, redacting reference payloads for attackers."""
    authorize(current_user, Action.CHALLENGE_READ, request)
    challenges = scope_challenges_for_actor(db.query(Challenge), db, current_user).order_by(Challenge.challenge_id.asc()).all()
    results = []
    for ch in challenges:
        ch_resp = ChallengeResponse.model_validate(ch)
        if current_user.role == "attacker":
            ch_resp.reference_payload = None
        results.append(ch_resp)
    return results


@router.get("/api/challenges/{challenge_id}/source", response_model=ChallengeSourceResponse, tags=["Challenges"])
def get_challenge_source(
    challenge_id: int,
    request: Request,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return server-gated target handler source, tier diffs, progressive Socratic hints, and unspoiled patch quiz."""
    authorize(current_user, Action.CHALLENGE_READ, request)
    challenge = db.query(Challenge).filter(Challenge.challenge_id == challenge_id).first()
    if not challenge:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Challenge not found")
    assert_cohort_challenge_access(challenge, current_user, request, db)

    adapter = resolve_target_adapter(challenge.dvwa_page_ref)
    module_key = adapter.resolve_module(challenge.dvwa_page_ref)
    sources_by_tier = _fetch_sources(adapter, module_key) if module_key else {}
    vulnerable_code = sources_by_tier.get("low")
    source_available = bool(module_key and sources_by_tier)
    guide_meta = get_public_guide(module_key)
    raw_vulnerable_lines = compute_vulnerable_lines(vulnerable_code, guide_meta.get("sink_pattern"))

    solved_tiers: List[str] = []
    verified_flag = False
    unlocked_hint_tier = 3
    include_debrief = True
    sink_located = True
    probed = has_probed_challenge(current_user.role, current_user.id, challenge_id)

    if current_user.role == "attacker":
        rows = (
            db.query(Attempt.status, Attempt.payload_used)
            .filter(
                Attempt.attacker_id == current_user.id,
                Attempt.challenge_id == challenge_id,
            )
            .all()
        )
        seen_tiers: List[str] = []
        failed_count = 0
        for row_status, row_payload in rows:
            if row_status == "success":
                tier, _ = decode_tier_payload(row_payload)
                if tier not in seen_tiers:
                    seen_tiers.append(tier)
            else:
                failed_count += 1
        solved_tiers = seen_tiers
        solved_any = len(solved_tiers) > 0
        include_debrief = solved_any
        sink_located = solved_any or has_located_sink("attacker", current_user.id, challenge_id)
        unlocked_hint_tier = (
            3
            if solved_any
            else min(
                3,
                1
                + (1 if (failed_count >= 1 or (sink_located and probed)) else 0)
                + (1 if (failed_count >= 2 or (failed_count >= 1 and sink_located and probed)) else 0),
            )
        )
    elif current_user.role == "defender":
        def_rows = (
            db.query(Defense.verified)
            .filter(
                Defense.defender_id == current_user.id,
                Defense.challenge_id == challenge_id,
            )
            .all()
        )
        verified_flag = any(bool(r[0]) for r in def_rows)
        failed_count = sum(1 for (v,) in def_rows if not v)
        include_debrief = verified_flag
        sink_located = verified_flag or has_located_sink("defender", current_user.id, challenge_id)
        unlocked_hint_tier = (
            3
            if verified_flag
            else min(
                3,
                1
                + (1 if (failed_count >= 1 or sink_located) else 0)
                + (1 if failed_count >= 2 else 0),
            )
        )

    hide_impossible = (
        (current_user.role == "attacker" and not solved_tiers)
        or (current_user.role == "defender" and not verified_flag)
    )
    visible_sources = dict(sources_by_tier)
    if hide_impossible:
        visible_sources.pop("impossible", None)

    hardened_code = visible_sources.get("impossible")
    tier_diffs = compute_tier_diffs(visible_sources)
    guide = get_public_guide(
        module_key,
        unlocked_hint_tier=unlocked_hint_tier,
        include_debrief=include_debrief,
        role=current_user.role,
    )

    return ChallengeSourceResponse(
        challenge_id=challenge.challenge_id,
        module_key=module_key,
        source_available=source_available,
        vulnerable_code=vulnerable_code,
        hardened_code=hardened_code,
        sources_by_tier=visible_sources,
        sink_pattern=guide.get("sink_pattern") if sink_located else None,
        vulnerable_lines=raw_vulnerable_lines if sink_located else [],
        sink_located=sink_located,
        track_id=guide.get("track_id", ""),
        track_title=guide.get("track_title", ""),
        track_order=int(guide.get("track_order") or 0),
        language=guide.get("language", "php"),
        target_engine=guide.get("target_engine", "dvwa"),
        estimated_mins=int(guide.get("estimated_mins") or 20),
        stage_guides=guide.get("stage_guides", {}),
        incident_brief=guide.get("incident_brief", {}),
        owasp_category=guide["owasp_category"],
        cwe_id=guide.get("cwe_id"),
        cwe_label=guide.get("cwe_label"),
        hints=guide["hints"],
        unlocked_hint_tier=int(guide.get("unlocked_hint_tier") or 1),
        total_hint_tiers=int(guide.get("total_hint_tiers") or 3),
        taint_pipeline=guide.get("taint_pipeline", []),
        predict_check=guide.get("predict_check"),
        ai_offense_note=guide.get("ai_offense_note"),
        probed=probed,
        tier_diffs=tier_diffs,
        debrief=guide["debrief"],
        cross_stack_fixes=guide.get("cross_stack_fixes"),
        cross_role_debrief=guide.get("cross_role_debrief"),
        patch_quiz=guide["patch_quiz"],
        patch_workbench=guide.get("patch_workbench") if current_user.role == "defender" else None,
        solved_tiers=solved_tiers,
        verified=verified_flag,
        request_mode=guide.get("request_mode", "form_param"),
        starter_request=guide.get("starter_request"),
        tier_labels=guide.get("tier_labels"),
    )


@router.post("/api/challenges/{challenge_id}/locate-sink", response_model=LocateSinkResponse, tags=["Challenges"])
def locate_challenge_sink(
    challenge_id: int,
    body: LocateSinkRequest,
    request: Request,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Verify learner click on the vulnerable PHP source line without spoiling lines on wrong guesses."""
    authorize(current_user, Action.CHALLENGE_READ, request)
    check_rate_limit("locate_sink_user", f"{current_user.role}:{current_user.id}", limit=25, window_seconds=60)
    challenge = db.query(Challenge).filter(Challenge.challenge_id == challenge_id).first()
    if not challenge:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Challenge not found")
    assert_cohort_challenge_access(challenge, current_user, request, db)

    adapter = resolve_target_adapter(challenge.dvwa_page_ref)
    module_key = adapter.resolve_module(challenge.dvwa_page_ref)
    sources_by_tier = _fetch_sources(adapter, module_key) if module_key else {}
    low_code = sources_by_tier.get("low")
    guide_meta = get_public_guide(module_key)
    vuln_lines = compute_vulnerable_lines(low_code, guide_meta.get("sink_pattern"))

    correct, feedback = verify_sink_line(body.line_number, vuln_lines)
    if correct:
        mark_sink_located(current_user.role, current_user.id, challenge_id, body.line_number)
    return LocateSinkResponse(
        correct=correct,
        sink_located=correct or has_located_sink(current_user.role, current_user.id, challenge_id),
        feedback=feedback,
        vulnerable_lines=vuln_lines if correct else [],
        sink_pattern=guide_meta.get("sink_pattern") if correct else None,
    )


@router.post("/api/challenges/{challenge_id}/probe", response_model=ProbeResponse, tags=["Attacker"])
def probe_challenge(
    challenge_id: int,
    probe_in: ProbeRequest,
    request: Request,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Run a non-scoring HTTP Workbench recon probe against the live range without recording Attempt rows."""
    authorize(current_user, Action.ATTEMPT_SUBMIT, request)
    check_rate_limit("probes_user", f"{current_user.role}:{current_user.id}", limit=30, window_seconds=60)

    challenge = db.query(Challenge).filter(Challenge.challenge_id == challenge_id).first()
    if not challenge:
        raise HTTPException(status_code=404, detail="Challenge not found")
    assert_cohort_challenge_access(challenge, current_user, request, db)

    req_level = (probe_in.target_security_level or "low").strip().lower()
    if req_level not in {"low", "medium", "high"}:
        req_level = "low"

    overrides = {
        "probe_only": True,
        "method": probe_in.method,
        "headers": probe_in.headers,
        "cookies": probe_in.cookies,
        "filename": probe_in.filename,
        "mime_type": probe_in.mime_type,
        "file_header": probe_in.file_header,
    }
    adapter = resolve_target_adapter(challenge.dvwa_page_ref)
    module_key = adapter.resolve_module(challenge.dvwa_page_ref)
    db.rollback()
    with adapter.acquire_slot(f"{current_user.role}:{current_user.id}"):
        dvwa_res = _run_attack(adapter, challenge, probe_in.payload_used, req_level, overrides)

    if dvwa_res is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Live {adapter.engine_id.upper()} target container is unreachable — cannot execute HTTP probe.",
        )

    mark_challenge_probed(current_user.role, current_user.id, challenge_id)
    wire_trace = dvwa_res.wire_trace
    evidence = dvwa_res.evidence
    diagnostic = diagnose_attempt(
        module_key,
        req_level,
        probe_in.payload_used,
        wire_trace,
        evidence,
    )
    return ProbeResponse(
        challenge_id=challenge_id,
        target_security_level=req_level,
        dvwa_http_status=dvwa_res.http_status,
        verification_mode=dvwa_res.verification_mode,
        evidence=evidence,
        wire_trace=wire_trace,
        diagnostic=diagnostic,
    )


@router.get("/api/attempts", response_model=List[AttemptResponse], tags=["Attacker"])
def list_attempts(
    request: Request,
    attacker_id: Optional[int] = None,
    limit: int = Query(default=500, ge=1, le=1000),
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """List exploit attempts newest-first, enforcing centralized RBAC/ABAC/ReBAC ownership."""
    authorize(current_user, Action.ATTEMPT_READ, request, owner_id=attacker_id)
    effective_attacker_id = current_user.id if current_user.role == "attacker" else attacker_id

    if current_user.role == "moderator" and effective_attacker_id is not None:
        target_attacker = db.query(Attacker).filter(Attacker.attacker_id == effective_attacker_id).first()
        if target_attacker is not None:
            authorize(current_user, Action.ATTEMPT_READ, request, resource=target_attacker)

    q = db.query(Attempt, Challenge.title).join(Challenge, Attempt.challenge_id == Challenge.challenge_id)
    if current_user.role == "moderator":
        q = q.join(Attacker, Attempt.attacker_id == Attacker.attacker_id).filter(
            (Attacker.moderator_id == current_user.id) | (Attacker.moderator_id.is_(None)),
            (Challenge.moderator_id == current_user.id) | (Challenge.moderator_id.is_(None)),
        )
    if effective_attacker_id is not None:
        q = q.filter(Attempt.attacker_id == effective_attacker_id)
    rows = q.order_by(Attempt.timestamp.desc(), Attempt.attempt_id.desc()).limit(limit).all()
    results = []
    for attempt, ch_title in rows:
        target_level, clean_payload = decode_tier_payload(attempt.payload_used)
        col_level = (attempt.target_security_level or "").strip().lower()
        effective_level = col_level if col_level in {"low", "medium", "high", "impossible"} else target_level
        results.append(
            AttemptResponse(
                attempt_id=attempt.attempt_id,
                attacker_id=attempt.attacker_id,
                challenge_id=attempt.challenge_id,
                challenge_title=ch_title,
                payload_used=clean_payload,
                status=attempt.status,
                timestamp=attempt.timestamp,
                score_earned=attempt.score_earned,
                target_security_level=effective_level,
                dvwa_security_level=effective_level,
            )
        )
    return results


@router.post("/api/attempts", response_model=AttemptResponse, status_code=status.HTTP_201_CREATED, tags=["Attacker"])
def submit_attempt(
    attempt_in: AttemptCreate,
    request: Request,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Evaluate an exploit payload against the live range, prevent score farming, and log an Alert."""
    authorize(current_user, Action.ATTEMPT_SUBMIT, request, owner_id=attempt_in.attacker_id)
    check_rate_limit("attempts_user", f"attacker:{current_user.id}", limit=30, window_seconds=60)

    challenge = db.query(Challenge).filter(Challenge.challenge_id == attempt_in.challenge_id).first()
    if not challenge:
        raise HTTPException(status_code=404, detail="Challenge not found")
    assert_cohort_challenge_access(challenge, current_user, request, db)

    attacker = db.query(Attacker).filter(Attacker.attacker_id == current_user.id).first()
    if not attacker:
        raise HTTPException(status_code=404, detail="Attacker not found")

    req_level = (attempt_in.target_security_level or "low").strip().lower()
    if req_level not in {"low", "medium", "high"}:
        req_level = "low"

    overrides = {
        "method": attempt_in.method,
        "headers": attempt_in.headers,
        "cookies": attempt_in.cookies,
        "filename": attempt_in.filename,
        "mime_type": attempt_in.mime_type,
        "file_header": attempt_in.file_header,
    }
    adapter = resolve_target_adapter(challenge.dvwa_page_ref)
    module_key = adapter.resolve_module(challenge.dvwa_page_ref)
    ch_snapshot = SimpleNamespace(
        challenge_id=challenge.challenge_id,
        title=challenge.title,
        difficulty=challenge.difficulty,
        dvwa_page_ref=challenge.dvwa_page_ref,
        reference_payload=challenge.reference_payload,
    )
    session_factory = sessionmaker(autocommit=False, autoflush=False, bind=db.get_bind())
    db.close()

    with adapter.acquire_slot(f"{current_user.role}:{current_user.id}"):
        dvwa_result = _run_attack(adapter, ch_snapshot, attempt_in.payload_used, req_level, overrides)

    wire_trace = None
    if dvwa_result is not None:
        is_success = dvwa_result.matched
        verification_mode = dvwa_result.verification_mode
        dvwa_http_status = dvwa_result.http_status
        dvwa_security_level = dvwa_result.security_level
        wire_trace = dvwa_result.wire_trace
        evidence = dvwa_result.evidence
    elif module_key is not None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Live {adapter.engine_id.upper()} target container is unreachable — exploit verification requires a live target.",
        )
    else:
        is_success = evaluate_attempt_payload(challenge, attempt_in.payload_used)
        verification_mode = "heuristic_fallback"
        dvwa_http_status = None
        dvwa_security_level = req_level
        evidence = (
            f"Heuristic evaluation against custom reference vector "
            f"({'matched' if is_success else 'not matched'})."
        )

    diagnostic = None
    if not is_success:
        diagnostic = diagnose_attempt(
            module_key,
            req_level,
            attempt_in.payload_used,
            wire_trace,
            evidence,
        )

    attempt_status = "success" if is_success else "failed"

    with session_factory() as write_db:
        attacker = (
            write_db.query(Attacker)
            .filter(Attacker.attacker_id == current_user.id)
            .with_for_update()
            .first()
        )
        if not attacker:
            raise HTTPException(status_code=404, detail="Attacker not found")

        challenge = write_db.query(Challenge).filter(Challenge.challenge_id == attempt_in.challenge_id).first()
        if not challenge:
            raise HTTPException(status_code=404, detail="Challenge not found")

        base_points = DIFFICULTY_POINTS.get(challenge.difficulty.strip().lower(), 100)
        multiplier = TIER_SCORE_MULTIPLIER.get(req_level, 1.0)

        already_solved_tier = False
        if is_success:
            prior_successes = (
                write_db.query(Attempt.payload_used)
                .filter(
                    Attempt.attacker_id == current_user.id,
                    Attempt.challenge_id == challenge.challenge_id,
                    Attempt.status == "success",
                )
                .all()
            )
            for (prev_payload,) in prior_successes:
                prev_tier, _ = decode_tier_payload(prev_payload)
                if prev_tier == req_level:
                    already_solved_tier = True
                    break

        score = 0 if (not is_success or already_solved_tier) else int(round(base_points * multiplier))

        now = utc_now_naive()
        stored_payload = encode_tier_payload(attempt_in.payload_used, req_level)
        attempt = Attempt(
            attacker_id=current_user.id,
            challenge_id=attempt_in.challenge_id,
            payload_used=stored_payload,
            target_security_level=req_level,
            status=attempt_status,
            timestamp=now,
            score_earned=score,
        )
        write_db.add(attempt)

        alert = Alert(
            challenge_id=challenge.challenge_id,
            alert_type="EXPLOIT_ATTEMPT",
            message=f"Attacker '{attacker.username}' launched {req_level} payload on '{challenge.title}' (Status: {attempt_status})",
            timestamp=now,
        )
        write_db.add(alert)
        write_db.commit()
        write_db.refresh(attempt)

        return AttemptResponse(
            attempt_id=attempt.attempt_id,
            attacker_id=attempt.attacker_id,
            challenge_id=attempt.challenge_id,
            challenge_title=challenge.title,
            payload_used=attempt_in.payload_used,
            status=attempt.status,
            timestamp=attempt.timestamp,
            score_earned=attempt.score_earned,
            target_security_level=req_level,
            verification_mode=verification_mode,
            dvwa_http_status=dvwa_http_status,
            dvwa_security_level=dvwa_security_level,
            evidence=evidence,
            wire_trace=wire_trace,
            diagnostic=diagnostic,
        )


@router.get("/api/defenses", response_model=List[DefenseResponse], tags=["Defender"])
def list_defenses(
    request: Request,
    defender_id: Optional[int] = None,
    limit: int = Query(default=500, ge=1, le=1000),
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """List defense submissions newest-first, enforcing centralized RBAC/ABAC/ReBAC ownership."""
    authorize(current_user, Action.DEFENSE_READ, request, owner_id=defender_id)
    effective_defender_id = current_user.id if current_user.role == "defender" else defender_id

    if current_user.role == "moderator" and effective_defender_id is not None:
        target_defender = db.query(Defender).filter(Defender.defender_id == effective_defender_id).first()
        if target_defender is not None:
            authorize(current_user, Action.DEFENSE_READ, request, resource=target_defender)

    q = db.query(Defense, Challenge.title).join(Challenge, Defense.challenge_id == Challenge.challenge_id)
    if current_user.role == "moderator":
        q = q.join(Defender, Defense.defender_id == Defender.defender_id).filter(
            (Defender.moderator_id == current_user.id) | (Defender.moderator_id.is_(None)),
            (Challenge.moderator_id == current_user.id) | (Challenge.moderator_id.is_(None)),
        )
    if effective_defender_id is not None:
        q = q.filter(Defense.defender_id == effective_defender_id)
    rows = q.order_by(Defense.timestamp.desc(), Defense.defense_id.desc()).limit(limit).all()
    return [
        DefenseResponse(
            defense_id=defense.defense_id,
            defender_id=defense.defender_id,
            challenge_id=defense.challenge_id,
            challenge_title=ch_title,
            security_level_applied=defense.security_level_applied,
            verified=defense.verified,
            timestamp=defense.timestamp,
            score_earned=defense.score_earned,
        )
        for defense, ch_title in rows
    ]


@router.post("/api/defenses", response_model=DefenseResponse, status_code=status.HTTP_201_CREATED, tags=["Defender"])
def submit_defense(
    defense_in: DefenseCreate,
    request: Request,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Apply a security level remediation, verify via live before/after target replay, grade patch choice, and log an Alert."""
    authorize(current_user, Action.DEFENSE_VERIFY, request, owner_id=defense_in.defender_id)
    check_rate_limit("defenses_user", f"defender:{current_user.id}", limit=30, window_seconds=60)

    challenge = db.query(Challenge).filter(Challenge.challenge_id == defense_in.challenge_id).first()
    if not challenge:
        raise HTTPException(status_code=404, detail="Challenge not found")
    assert_cohort_challenge_access(challenge, current_user, request, db)

    defender = db.query(Defender).filter(Defender.defender_id == current_user.id).first()
    if not defender:
        raise HTTPException(status_code=404, detail="Defender not found")

    adapter = resolve_target_adapter(challenge.dvwa_page_ref)
    module_key = adapter.resolve_module(challenge.dvwa_page_ref)
    guide_meta = get_public_guide(module_key)

    locate_ok = has_located_sink("defender", current_user.id, challenge.challenge_id)
    needs_locate_check = (
        not locate_ok
        and defense_in.located_line is not None
        and module_key is not None
    )
    locate_sink_pattern = guide_meta.get("sink_pattern")

    prior_verified_check = (
        db.query(Defense.defense_id)
        .filter(
            Defense.defender_id == current_user.id,
            Defense.challenge_id == challenge.challenge_id,
            Defense.verified.is_(True),
        )
        .first()
    )
    if prior_verified_check is not None:
        locate_ok = True

    defender_mod_id = defender.moderator_id

    cohort_q = (
        db.query(Attempt.payload_used)
        .join(Attacker, Attempt.attacker_id == Attacker.attacker_id)
        .filter(
            Attempt.challenge_id == challenge.challenge_id,
            Attempt.status == "success",
        )
    )
    if defender_mod_id is not None:
        cohort_q = cohort_q.filter(
            (Attacker.moderator_id == defender_mod_id) | (Attacker.moderator_id.is_(None))
        )
    else:
        cohort_q = cohort_q.filter(Attacker.moderator_id.is_(None))
    cohort_rows = (
        cohort_q.order_by(Attempt.timestamp.desc(), Attempt.attempt_id.desc())
        .limit(8)
        .all()
    )
    cohort_payloads = [decode_tier_payload(raw_p)[1] for (raw_p,) in cohort_rows]

    # Server-authoritative Patch-Workbench grading & tier derivation (never trust spoofed client tier).
    mapped_tier = None
    slot_results: list[dict] = []
    effective_level = defense_in.security_level_applied
    has_wb = bool(module_key and has_patch_workbench(module_key))
    use_workbench = bool(defense_in.slot_ids is not None and has_wb)
    if use_workbench:
        patch_correct, mapped_tier, patch_is_copilot_trap, patch_feedback, slot_results = (
            grade_patch_workbench_slots(module_key, defense_in.slot_ids)
        )
        effective_level = mapped_tier
    elif defense_in.patch_option_id:
        patch_correct, patch_feedback = grade_patch_choice(module_key, defense_in.patch_option_id)
        patch_is_copilot_trap = is_ai_copilot_trap(module_key, defense_in.patch_option_id)
        if has_wb and not patch_correct and effective_level == "impossible":
            effective_level = "high"
    else:
        patch_correct = False
        patch_feedback = "Mandatory root-cause patch audit required: choose the fix option that removes the vulnerable sink."
        patch_is_copilot_trap = False
        if has_wb and effective_level == "impossible":
            effective_level = "high"

    ch_snapshot = SimpleNamespace(
        challenge_id=challenge.challenge_id,
        title=challenge.title,
        difficulty=challenge.difficulty,
        dvwa_page_ref=challenge.dvwa_page_ref,
        reference_payload=challenge.reference_payload,
    )
    session_factory = sessionmaker(autocommit=False, autoflush=False, bind=db.get_bind())
    db.close()

    if needs_locate_check and not locate_ok:
        sources_map = _fetch_sources(adapter, module_key)
        vuln_lines = compute_vulnerable_lines(sources_map.get("low"), locate_sink_pattern)
        line_ok, _ = verify_sink_line(defense_in.located_line, vuln_lines)
        if line_ok:
            mark_sink_located("defender", current_user.id, ch_snapshot.challenge_id, defense_in.located_line)
            locate_ok = True

    with adapter.acquire_slot(f"{current_user.role}:{current_user.id}"):
        after_res, baseline_before, replay_matrix = _run_defense(
            adapter,
            ch_snapshot,
            effective_level,
            cohort_payloads,
        )

    wire_trace = None
    if after_res is not None:
        replay_blocked = not after_res.matched
        verification_mode = after_res.verification_mode
        dvwa_http_status = after_res.http_status
        dvwa_security_level = after_res.security_level
        evidence = after_res.evidence
        wire_trace = after_res.wire_trace
    elif module_key is not None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Live {adapter.engine_id.upper()} target container is unreachable — defense verification requires a live target.",
        )
    else:
        replay_blocked = effective_level in {"high", "impossible"}
        verification_mode = "heuristic_fallback"
        dvwa_http_status = None
        dvwa_security_level = effective_level
        evidence = (
            f"Heuristic evaluation: security tier '{effective_level}' "
            f"{'blocks' if replay_blocked else 'does not block'} the custom reference vector."
        )
        baseline_before = {
            "exploited": True,
            "http_status": None,
            "evidence": "Custom baseline: reference vector succeeds on low tier.",
        }
        replay_matrix = [
            {
                "id": "custom_ref",
                "label": "Custom Challenge Vector",
                "exploited": not replay_blocked,
                "http_status": None,
                "evidence": evidence,
            }
        ]

    verified = bool(locate_ok) and bool(patch_correct) and bool(replay_blocked)
    diagnostic = diagnose_defense(
        module_key,
        effective_level,
        replay_matrix,
        patch_correct,
        locate_ok,
    )

    with session_factory() as write_db:
        defender = (
            write_db.query(Defender)
            .filter(Defender.defender_id == current_user.id)
            .with_for_update()
            .first()
        )
        if not defender:
            raise HTTPException(status_code=404, detail="Defender not found")

        challenge = write_db.query(Challenge).filter(Challenge.challenge_id == defense_in.challenge_id).first()
        if not challenge:
            raise HTTPException(status_code=404, detail="Challenge not found")

        prior_verified = (
            write_db.query(Defense.defense_id)
            .filter(
                Defense.defender_id == current_user.id,
                Defense.challenge_id == challenge.challenge_id,
                Defense.verified.is_(True),
            )
            .first()
        )
        prior_any = (
            write_db.query(Defense.defense_id)
            .filter(
                Defense.defender_id == current_user.id,
                Defense.challenge_id == challenge.challenge_id,
            )
            .first()
        )
        if verified:
            score = 0 if prior_verified else 150
        else:
            score = 0 if prior_any else 25

        now = utc_now_naive()
        defense = Defense(
            defender_id=current_user.id,
            challenge_id=defense_in.challenge_id,
            security_level_applied=effective_level,
            verified=verified,
            timestamp=now,
            score_earned=score,
        )
        write_db.add(defense)

        alert = Alert(
            challenge_id=challenge.challenge_id,
            alert_type="DEFENSE_APPLIED",
            message=(
                f"Defender '{defender.username}' applied {effective_level} "
                f"security to '{challenge.title}' (Verified: {verified})"
            ),
            timestamp=now,
        )
        write_db.add(alert)
        write_db.commit()
        write_db.refresh(defense)

        return DefenseResponse(
            defense_id=defense.defense_id,
            defender_id=defense.defender_id,
            challenge_id=defense.challenge_id,
            challenge_title=challenge.title,
            security_level_applied=defense.security_level_applied,
            verified=defense.verified,
            timestamp=defense.timestamp,
            score_earned=defense.score_earned,
            verification_mode=verification_mode,
            dvwa_http_status=dvwa_http_status,
            dvwa_security_level=dvwa_security_level,
            evidence=evidence,
            baseline_before=baseline_before,
            replay_matrix=replay_matrix,
            sink_located=locate_ok,
            patch_correct=patch_correct,
            patch_feedback=patch_feedback,
            patch_is_copilot_trap=patch_is_copilot_trap,
            mapped_tier=mapped_tier,
            slot_results=slot_results,
            wire_trace=wire_trace,
            diagnostic=diagnostic,
        )


@router.get("/api/alerts", response_model=List[AlertResponse], tags=["Alerts"])
def list_alerts(
    request: Request,
    limit: int = Query(default=50, ge=1, le=1000),
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """List recent security alerts scoped by role, cohort ReBAC, and SOC anonymization for learners."""
    authorize(current_user, Action.ALERT_READ, request)
    if current_user.role == "admin":
        return db.query(Alert).order_by(Alert.timestamp.desc(), Alert.alert_id.desc()).limit(limit).all()
    if current_user.role == "defender":
        defender_mod_id = get_learner_cohort_moderator_id(db, current_user)
        q = (
            db.query(Alert, Challenge.title)
            .join(Challenge, Alert.challenge_id == Challenge.challenge_id)
            .filter(
                Alert.challenge_id.isnot(None),
                ~Alert.alert_type.in_(SENSITIVE_ALERT_TYPES),
            )
        )
        if defender_mod_id is not None:
            q = q.filter((Challenge.moderator_id == defender_mod_id) | (Challenge.moderator_id.is_(None)))
        else:
            q = q.filter(Challenge.moderator_id.is_(None))
        rows = q.order_by(Alert.timestamp.desc(), Alert.alert_id.desc()).limit(limit).all()
        return [
            AlertResponse(
                alert_id=alert.alert_id,
                challenge_id=alert.challenge_id,
                alert_type=alert.alert_type,
                message=format_defender_alert_message(alert, ch_title, current_user.username),
                timestamp=alert.timestamp,
            )
            for alert, ch_title in rows
        ]
    other_cohort_usernames = get_other_cohort_usernames(db, current_user.id)
    rows = (
        db.query(Alert)
        .join(Challenge, Alert.challenge_id == Challenge.challenge_id)
        .filter(
            Alert.challenge_id.isnot(None),
            ~Alert.alert_type.in_(SENSITIVE_ALERT_TYPES),
            (Challenge.moderator_id == current_user.id) | (Challenge.moderator_id.is_(None)),
        )
        .order_by(Alert.timestamp.desc(), Alert.alert_id.desc())
        .limit(min(limit * 4, 1000))
        .all()
    )
    return [a for a in rows if is_alert_visible_to_moderator(a, other_cohort_usernames)][:limit]


@router.get("/api/mastery", tags=["Challenges"])
def get_learner_mastery(
    request: Request,
    module_key: Optional[str] = Query(default=None),
    drill_id: Optional[str] = Query(default=None),
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return derived Mastery Belt, non-punitive Trust Score, decay counts, and unprimed 2-step recall drill."""
    authorize(current_user, Action.TRACKS_READ, request)
    challenges = scope_challenges_for_actor(db.query(Challenge), db, current_user).order_by(Challenge.challenge_id.asc()).all()

    by_module: dict[str, int] = {}
    for ch in challenges:
        adapter = resolve_target_adapter(ch.dvwa_page_ref)
        mod = adapter.resolve_module(ch.dvwa_page_ref)
        if mod and mod not in by_module:
            by_module[mod] = ch.challenge_id

    solved_ids: set[int] = set()
    total_submissions = 0
    failed_submissions = 0

    if current_user.role == "attacker":
        rows = (
            db.query(Attempt.challenge_id, Attempt.status)
            .filter(Attempt.attacker_id == current_user.id)
            .all()
        )
        total_submissions = len(rows)
        for cid, st in rows:
            if st == "success":
                solved_ids.add(cid)
            else:
                failed_submissions += 1
    elif current_user.role == "defender":
        rows = (
            db.query(Defense.challenge_id, Defense.verified)
            .filter(Defense.defender_id == current_user.id)
            .all()
        )
        total_submissions = len(rows)
        for cid, ver in rows:
            if ver:
                solved_ids.add(cid)
            else:
                failed_submissions += 1

    track_progress = []
    for tr in LEARNING_TRACKS:
        mods = [m for m in tr["modules"] if m in by_module]
        completed = sum(1 for m in mods if by_module[m] in solved_ids)
        track_progress.append(
            {
                "track_id": tr["track_id"],
                "title": tr["title"],
                "completed": completed,
                "total": len(mods),
            }
        )

    profile = compute_mastery_profile(
        role=current_user.role,
        total_challenges=len(by_module) or len(challenges),
        solved_ids=solved_ids,
        track_progress=track_progress,
        total_attempts=total_submissions,
        failed_attempts=failed_submissions,
    )

    decay_map, decay_counts = _get_user_decay_state(db, current_user, by_module)
    live_modules = [m for tr in LEARNING_TRACKS for m in tr["modules"]]
    priority = {"review_due": 0, "fading": 1, "fresh": 2, "unattempted": 3}
    ordered_modules = sorted(
        live_modules,
        key=lambda m: priority.get(decay_map.get(m, "unattempted"), 3),
    )

    requested_id = (drill_id or module_key or "").strip().lower() or None
    recall_drill = get_public_recall_drill(requested_id, queue=ordered_modules, decay_map=decay_map)
    profile["track_progress"] = track_progress
    profile["decay_counts"] = decay_counts
    profile["recall_queue"] = recall_drill["recall_queue"]
    profile["recall_drill"] = recall_drill
    return profile


@router.post("/api/mastery/recall-check", response_model=RecallCheckResponse, tags=["Challenges"])
def submit_recall_check(
    body: RecallCheckRequest,
    request: Request,
    current_user: AuthenticatedUser = Depends(get_current_user),
):
    """Grade a 60-second unprimed 2-step active-recall drill (Boundary + CWE classification)."""
    authorize(current_user, Action.TRACKS_READ, request)
    check_rate_limit("recall_check_user", f"{current_user.role}:{current_user.id}", limit=20, window_seconds=60)
    identifier = body.drill_id or body.module_key
    result = evaluate_recall_drill(
        identifier,
        body.answer_vulnerable,
        selected_cwe_id=body.selected_cwe_id,
    )
    return RecallCheckResponse(
        correct=result["correct"],
        cwe_label=result["cwe_label"],
        explanation=result["explanation"],
        boundary_correct=result["boundary_correct"],
        cwe_correct=result["cwe_correct"],
        cwe_id=result["cwe_id"],
    )


@router.post("/api/mentor/ask", response_model=MentorAskResponse, tags=["Mentor"])
def ask_rag_mentor(
    body: MentorAskRequest,
    request: Request,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Adaptive Socratic Hybrid RAG Mentor grounded in CyberForge docs, curriculum, and live handler code."""
    authorize(current_user, Action.MENTOR_ASK, request)
    check_rate_limit("mentor_user", f"{current_user.role}:{current_user.id}", limit=15, window_seconds=60)

    module_key: Optional[str] = None
    engine_id = "dvwa"
    sources_by_tier: Optional[dict] = None
    solved_or_verified = False
    sink_located = False
    probed = False
    reference_payload: Optional[str] = None

    if body.course_id:
        try:
            get_role_course_detail(body.course_id, current_user.role)
        except PermissionError as exc:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc))
        except KeyError as exc:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Course '{body.course_id}' not found") from exc

    if body.challenge_id is not None:
        ch = db.query(Challenge).filter(Challenge.challenge_id == body.challenge_id).first()
        if not ch:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Challenge not found")
        assert_cohort_challenge_access(ch, current_user, request, db)

        adapter = resolve_target_adapter(ch.dvwa_page_ref)
        engine_id = adapter.engine_id
        module_key = adapter.resolve_module(ch.dvwa_page_ref) or "default"
        reference_payload = ch.reference_payload

        if current_user.role == "attacker":
            solved_or_verified = (
                db.query(Attempt.attempt_id)
                .filter(
                    Attempt.attacker_id == current_user.id,
                    Attempt.challenge_id == ch.challenge_id,
                    Attempt.status == "success",
                )
                .first()
                is not None
            )
        else:
            solved_or_verified = (
                db.query(Defense.defense_id)
                .filter(
                    Defense.defender_id == current_user.id,
                    Defense.challenge_id == ch.challenge_id,
                    Defense.verified.is_(True),
                )
                .first()
                is not None
            )

        sink_located = has_located_sink(current_user.role, current_user.id, ch.challenge_id)
        probed = has_probed_challenge(current_user.role, current_user.id, ch.challenge_id)
        pending_adapter = adapter
        pending_module_key = module_key
    else:
        pending_adapter = None
        pending_module_key = None

    # Release Postgres pool connection before slow range source, embedding, or Gemini network calls.
    db.close()

    if pending_adapter is not None and pending_module_key is not None:
        try:
            fetched = _fetch_sources(pending_adapter, pending_module_key)
            if isinstance(fetched, dict):
                sources_by_tier = fetched
        except Exception:
            sources_by_tier = None

    result = answer_mentor_question(
        question=body.question,
        role=current_user.role,
        user_key=f"{current_user.role}:{current_user.id}",
        challenge_id=body.challenge_id,
        module_key=module_key,
        course_id=body.course_id,
        tier=body.tier,
        engine_id=engine_id,
        sources_by_tier=sources_by_tier,
        solved_or_verified=solved_or_verified,
        sink_located=sink_located,
        probed=probed,
        last_wire_status=body.last_wire_status,
        last_diagnostic=body.last_diagnostic,
        history=[{"role": t.role, "content": t.content} for t in body.history],
        reference_payload=reference_payload,
    )
    return MentorAskResponse(**result)
