"""Validated loader and pedagogy helpers for CyberForge modular curriculum."""

from copy import deepcopy
from functools import lru_cache
import hashlib
import json
from pathlib import Path
from typing import Dict, List, Optional, Tuple

from ..targets.modern import mint_member_token
from .schema import (
    FoundationsCatalog,
    ModuleCollection,
    PathsCatalog,
    RoleCourseSpec,
    RoleCoursesCatalog,
)

_CURRICULUM_DIR = Path(__file__).resolve().parent


def _read_json(filename: str) -> dict:
    return json.loads((_CURRICULUM_DIR / filename).read_text(encoding="utf-8"))


@lru_cache(maxsize=1)
def get_paths_catalog() -> PathsCatalog:
    """Load and strictly validate paths, courses, and experience lenses."""
    return PathsCatalog.model_validate(_read_json("paths.json"))


@lru_cache(maxsize=1)
def get_foundations_catalog() -> FoundationsCatalog:
    """Load and strictly validate Course 0.1 interactive micro-labs and placement check."""
    return FoundationsCatalog.model_validate(_read_json("foundations.json"))


@lru_cache(maxsize=1)
def get_role_courses_catalog() -> RoleCoursesCatalog:
    """Load and strictly validate role-native Attacker and Defender topic courses."""
    return RoleCoursesCatalog.model_validate(_read_json("role_courses.json"))


@lru_cache(maxsize=1)
def get_module_collection() -> ModuleCollection:
    """Load and strictly validate all DVWA, Modern API, and AI/Agentic module specifications and CWE options."""
    inj_client = _read_json("dvwa_injection_client.json")
    auth_server = _read_json("dvwa_auth_server.json")
    modern_api = _read_json("modern_api.json")
    ai_agentic = _read_json("ai_agentic.json")
    merged_modules = {
        **inj_client.get("modules", {}),
        **auth_server.get("modules", {}),
        **modern_api.get("modules", {}),
        **ai_agentic.get("modules", {}),
    }
    merged_cwes = [
        *inj_client.get("cwe_options", []),
        *modern_api.get("cwe_options", []),
        *ai_agentic.get("cwe_options", []),
    ]
    return ModuleCollection.model_validate(
        {
            "modules": merged_modules,
            "cwe_options": merged_cwes,
        }
    )


def _build_legacy_exports():
    paths_cat = get_paths_catalog()
    mod_col = get_module_collection()

    live_courses = sorted(
        [
            c
            for c in paths_cat.courses
            if c.status == "live" and c.target_engine != "client"
        ],
        key=lambda c: c.track_order,
    )
    learning_tracks = [
        {
            "track_id": c.track_id,
            "track_order": c.track_order,
            "title": c.title,
            "subtitle": c.subtitle,
            "modules": list(c.modules),
        }
        for c in live_courses
    ]

    module_to_track: Dict[str, dict] = {}
    for tr in learning_tracks:
        for mod in tr["modules"]:
            module_to_track[mod] = tr

    lab_guides: Dict[str, dict] = {}
    stage_guides: Dict[str, Dict[str, dict]] = {}
    drill_to_module: Dict[str, str] = {}
    module_to_drill: Dict[str, str] = {}

    for key, mod_spec in mod_col.modules.items():
        dumped = mod_spec.model_dump()
        lab_guides[key] = dumped
        if dumped.get("stage_guides"):
            stage_guides[key] = dumped["stage_guides"]
        drill_id = dumped["recall_drill"]["drill_id"]
        drill_to_module[drill_id] = key
        module_to_drill[key] = drill_id

    all_cwe_options = [opt.model_dump() for opt in mod_col.cwe_options]
    return learning_tracks, module_to_track, lab_guides, stage_guides, all_cwe_options, drill_to_module, module_to_drill


(
    LEARNING_TRACKS,
    MODULE_TO_TRACK,
    LAB_GUIDES,
    STAGE_GUIDES,
    ALL_CWE_OPTIONS,
    _DRILL_TO_MODULE,
    _MODULE_TO_DRILL,
) = _build_legacy_exports()


def resolve_drill_module_key(identifier: Optional[str]) -> str:
    """Resolve either an opaque drill_id (e.g. 'drill_01') or a module_key (e.g. 'sqli')."""
    raw = (identifier or "").strip().lower()
    if raw in _DRILL_TO_MODULE:
        return _DRILL_TO_MODULE[raw]
    if raw in LAB_GUIDES:
        return raw
    return "default"


def get_drill_id_for_module(module_key: Optional[str]) -> str:
    key = (module_key or "").strip().lower()
    return _MODULE_TO_DRILL.get(key, _MODULE_TO_DRILL["default"])


def _resolve_guide(module_key: Optional[str]) -> dict:
    key = (module_key or "").strip().lower()
    return LAB_GUIDES.get(key, LAB_GUIDES["default"])


def get_roadmap_catalog() -> dict:
    """Return spoiler-free hierarchical curriculum roadmap (paths, courses, foundations, placement, module cards)."""
    paths_cat = get_paths_catalog().model_dump()
    raw_found = get_foundations_catalog()
    module_cards = {
        key: {
            "module_key": guide["module_key"],
            "title": guide["title"],
            "summary": guide["summary"],
            "difficulty": guide["difficulty"],
            "estimated_mins": guide["estimated_mins"],
            "language": guide["language"],
            "target_engine": guide["target_engine"],
            "request_mode": guide.get("request_mode", "form_param"),
            "status": guide["status"],
        }
        for key, guide in LAB_GUIDES.items()
        if key != "default"
    }
    return {
        "experience_lenses": paths_cat["experience_lenses"],
        "paths": paths_cat["paths"],
        "courses": paths_cat["courses"],
        "upcoming_module_titles": paths_cat.get("upcoming_module_titles", {}),
        "foundations": {
            "course_id": raw_found.course_id,
            "title": raw_found.title,
            "subtitle": raw_found.subtitle,
            "labs": [
                _serialize_public_foundation_lab(lab)
                for lab in raw_found.labs
                if lab.id.startswith("L0.")
            ],
        },
        "placement_check": raw_found.placement_check.model_dump(),
        "module_cards": module_cards,
    }


def get_public_guide(
    module_key: Optional[str],
    unlocked_hint_tier: int = 1,
    include_debrief: bool = False,
    role: str = "attacker",
) -> dict:
    """Return spoiler-free guide payload respecting hint tier, debrief gating, and role transfer."""
    key = (module_key or "").strip().lower()
    guide = deepcopy(_resolve_guide(key))
    quiz = guide.get("patch_quiz", {})
    public_options = [
        {
            "id": opt["id"],
            "label": opt["label"],
            "code_snippet": opt["code_snippet"],
        }
        for opt in quiz.get("options", [])
    ]
    all_hints = guide.get("hints", [])
    max_tier = len(all_hints)
    allowed_tier = max(1, min(int(unlocked_hint_tier), max_tier or 1))
    visible_hints = [h for h in all_hints if int(h.get("tier", 1)) <= allowed_tier]

    track = MODULE_TO_TRACK.get(key) or {"track_id": "track_custom", "title": "Custom Labs", "track_order": 99}
    incident_brief = deepcopy(guide.get("incident_brief", {}))

    owasp_cat = guide["owasp_category"]
    track_id = track["track_id"]
    track_title = track["title"]
    track_order = track["track_order"]
    public_quiz = {
        "prompt": quiz.get("prompt", ""),
        "options": public_options,
    }
    taint_pipeline = guide.get("taint_pipeline", [])
    raw_predict = guide.get("predict_check")
    predict_check = (
        {
            "prompt": raw_predict.get("prompt", ""),
            "options": [{"id": o["id"], "label": o["label"]} for o in raw_predict.get("options", [])],
        }
        if isinstance(raw_predict, dict)
        else None
    )
    ai_offense_note = guide.get("ai_offense_note")

    raw_pw = guide.get("patch_workbench")
    patch_workbench = None
    if isinstance(raw_pw, dict):
        # Strictly strip correct_slot_ids, slot_tier_map, and choice trap/explanation keys!
        patch_workbench = {
            "prompt": raw_pw.get("prompt", ""),
            "language": raw_pw.get("language", guide.get("language", "php")),
            "vulnerable_snippet": raw_pw.get("vulnerable_snippet", ""),
            "slots": [
                {
                    "id": s["id"],
                    "label": s["label"],
                    "prompt": s["prompt"],
                    "choices": [
                        {
                            "id": c["id"],
                            "intent_label": c["intent_label"],
                            "code_snippet": c["code_snippet"],
                        }
                        for c in s.get("choices", [])
                    ],
                }
                for s in raw_pw.get("slots", [])
            ],
        }

    allow_transfer = bool(include_debrief)
    norm_role = (role or "attacker").strip().lower()
    cross_stack_fixes = guide.get("cross_stack_fixes") if allow_transfer else None
    cross_role_debrief = (
        guide.get("cross_role_debrief", {}).get("for_defender" if norm_role == "defender" else "for_attacker")
        if allow_transfer
        else None
    )
    starter_request = None
    if isinstance(guide.get("starter_request"), dict):
        starter_request = deepcopy(guide["starter_request"])
        hdrs = starter_request.get("headers")
        if isinstance(hdrs, dict) and hdrs.get("Authorization") == "Bearer __MINT_MEMBER_JWT__":
            hdrs["Authorization"] = f"Bearer {mint_member_token('high')}"

    return {
        "owasp_category": owasp_cat,
        "cwe_id": guide.get("cwe_id"),
        "cwe_label": guide.get("cwe_label"),
        "sink_pattern": guide.get("sink_pattern"),
        "track_id": track_id,
        "track_title": track_title,
        "track_order": track_order,
        "language": guide.get("language", "php"),
        "target_engine": guide.get("target_engine", "dvwa"),
        "request_mode": guide.get("request_mode", "form_param"),
        "starter_request": starter_request,
        "tier_labels": deepcopy(guide.get("tier_labels")),
        "estimated_mins": int(guide.get("estimated_mins", 20)),
        "stage_guides": STAGE_GUIDES.get(key, {}),
        "incident_brief": incident_brief,
        "hints": visible_hints,
        "unlocked_hint_tier": allowed_tier,
        "total_hint_tiers": max_tier,
        "taint_pipeline": taint_pipeline,
        "predict_check": predict_check,
        "ai_offense_note": ai_offense_note,
        "debrief": guide.get("debrief", {}) if allow_transfer else {},
        "cross_stack_fixes": cross_stack_fixes,
        "cross_role_debrief": cross_role_debrief,
        "patch_quiz": public_quiz,
        "patch_workbench": patch_workbench,
    }


def is_ai_copilot_trap(module_key: Optional[str], patch_option_id: Optional[str]) -> bool:
    """Return True if the submitted patch choice is marked as an AI-Copilot trap distractor."""
    guide = _resolve_guide(module_key)
    chosen = (patch_option_id or "").strip()
    for opt in guide.get("patch_quiz", {}).get("options", []):
        if opt.get("id") == chosen:
            return opt.get("trap_type") == "ai_copilot_trap"
    return False


def grade_patch_choice(module_key: Optional[str], patch_option_id: Optional[str]) -> Tuple[bool, str]:
    """Grade a defender's selected patch quiz option without revealing the right answer on misses."""
    guide = _resolve_guide(module_key)
    quiz = guide.get("patch_quiz", {})
    correct_id = quiz.get("correct_option_id")
    options = {opt["id"]: opt for opt in quiz.get("options", [])}
    chosen = (patch_option_id or "").strip()

    if chosen == correct_id and chosen in options:
        return True, options[chosen]["explanation"]
    if chosen in options:
        return False, options[chosen]["explanation"]
    return False, "Select a valid root-cause remediation option before verifying this defense."


def has_patch_workbench(module_key: Optional[str]) -> bool:
    guide = _resolve_guide(module_key)
    return isinstance(guide.get("patch_workbench"), dict)


def grade_patch_workbench_slots(
    module_key: Optional[str],
    slot_ids: Optional[Dict[str, str]],
) -> Tuple[bool, str, bool, str, List[dict]]:
    """Server-grade assembled patch_workbench slots and derive the live container replay tier.

    Returns (all_correct, mapped_tier, is_copilot_trap, feedback, slot_results).
    Never reveals correct slot IDs on misses.
    """
    guide = _resolve_guide(module_key)
    pw = guide.get("patch_workbench")
    if not isinstance(pw, dict):
        return False, "medium", False, "This lab uses the single-choice patch audit.", []

    submitted = slot_ids if isinstance(slot_ids, dict) else {}
    correct_map = pw.get("correct_slot_ids") or {}
    tier_map = pw.get("slot_tier_map") or {}
    slots = pw.get("slots") or []

    slot_results: List[dict] = []
    canonical_parts: List[str] = []
    all_correct = len(slots) > 0
    is_trap = False
    first_miss_feedback = ""

    for slot in slots:
        sid = slot["id"]
        chosen_id = str(submitted.get(sid) or "").strip()
        by_cid = {c["id"]: c for c in slot.get("choices", [])}
        chosen_obj = by_cid.get(chosen_id)
        is_ok = bool(chosen_obj is not None and chosen_id == correct_map.get(sid))
        if chosen_obj is not None:
            canonical_parts.append(f"{sid}={chosen_id}")
            if chosen_obj.get("trap_type") == "ai_copilot_trap":
                is_trap = True
            diag = chosen_obj["explanation"]
        else:
            diag = f"Choose a guard option for '{slot['label']}'."
        if not is_ok:
            all_correct = False
            if not first_miss_feedback:
                first_miss_feedback = diag
        slot_results.append(
            {
                "slot_id": sid,
                "label": slot["label"],
                "selected_id": chosen_id,
                "correct": is_ok,
                "feedback": diag,
            }
        )

    combo_key = "|".join(sorted(canonical_parts))
    if all_correct:
        mapped_tier = "impossible"
        feedback = "All guard slots structurally address the vulnerable sink. Replaying live attacks + normal traffic against the hardened handler."
    else:
        mapped_tier = tier_map.get(combo_key) or pw.get("default_tier") or "medium"
        if mapped_tier == "impossible":
            mapped_tier = "high"
        feedback = first_miss_feedback or "Your guard pattern leaves the vulnerable boundary partially open."

    return all_correct, mapped_tier, is_trap, feedback, slot_results


def _deterministic_cwe_options(drill_id: str, expected_cwe_id: str) -> List[dict]:
    """Build 4 deterministic CWE options including the ground-truth CWE without exposing position patterns."""
    by_id = {opt["id"]: opt for opt in ALL_CWE_OPTIONS}
    true_opt = by_id.get(expected_cwe_id) or {"id": expected_cwe_id, "label": expected_cwe_id}
    distractors = [opt for opt in ALL_CWE_OPTIONS if opt["id"] != true_opt["id"]]
    scored_distractors = sorted(
        distractors,
        key=lambda opt: hashlib.sha256(f"{drill_id}:{opt['id']}".encode("utf-8")).hexdigest(),
    )[:3]
    options = [deepcopy(true_opt), *[deepcopy(d) for d in scored_distractors]]
    return sorted(
        options,
        key=lambda opt: hashlib.sha256(f"order:{drill_id}:{opt['id']}".encode("utf-8")).hexdigest(),
    )


def get_public_recall_drill(
    identifier: Optional[str] = None,
    queue: Optional[List[str]] = None,
    decay_map: Optional[Dict[str, str]] = None,
) -> dict:
    """Return an unprimed 2-step recall drill without module_key or is_vulnerable spoilers."""
    default_modules = [m for tr in LEARNING_TRACKS for m in tr["modules"]]
    raw_queue = list(queue) if queue else default_modules
    recall_queue: List[str] = []
    for item in raw_queue:
        mod_k = resolve_drill_module_key(item)
        did = get_drill_id_for_module(mod_k)
        if did not in recall_queue:
            recall_queue.append(did)

    if identifier:
        resolved_mod = resolve_drill_module_key(identifier)
    elif recall_queue:
        resolved_mod = resolve_drill_module_key(recall_queue[0])
    else:
        resolved_mod = "sqli"

    guide = _resolve_guide(resolved_mod)
    drill = guide["recall_drill"]
    drill_id = drill["drill_id"]
    if drill_id not in recall_queue and resolved_mod != "default":
        recall_queue.insert(0, drill_id)

    dmap = decay_map or {}
    decay_status = dmap.get(resolved_mod) or dmap.get(drill_id) or "unattempted"
    queue_index = recall_queue.index(drill_id) if drill_id in recall_queue else 0

    return {
        "drill_id": drill_id,
        "prompt": drill["prompt"],
        "language": drill["language"],
        "code_snippet": drill["code_snippet"],
        "cwe_options": _deterministic_cwe_options(drill_id, drill["cwe_id"]),
        "decay_status": decay_status,
        "queue_index": queue_index,
        "queue_total": len(recall_queue),
        "recall_queue": recall_queue,
    }


def evaluate_recall_drill(
    identifier: Optional[str],
    answer_vulnerable: bool,
    selected_cwe_id: Optional[str] = None,
) -> dict:
    """Evaluate both boundary judgment and CWE classification for a recall drill."""
    mod_key = resolve_drill_module_key(identifier)
    guide = _resolve_guide(mod_key)
    drill = guide["recall_drill"]
    boundary_correct = bool(answer_vulnerable) == bool(drill["is_vulnerable"])
    expected_cwe = drill["cwe_id"].strip().upper()
    if selected_cwe_id is not None:
        cwe_correct: Optional[bool] = selected_cwe_id.strip().upper() == expected_cwe
    else:
        cwe_correct = None
    correct = boundary_correct and (cwe_correct if cwe_correct is not None else True)
    return {
        "correct": correct,
        "boundary_correct": boundary_correct,
        "cwe_correct": cwe_correct,
        "cwe_id": expected_cwe,
        "cwe_label": drill["cwe_label"],
        "explanation": drill["explanation"],
    }


def _normalize_role_scope(role: Optional[str]) -> str:
    norm = (role or "").strip().lower()
    if norm not in ("attacker", "defender"):
        raise PermissionError(f"Role '{role}' is not scoped to learner role courses.")
    return norm


def _resolve_role_course(course_id: str, role: str) -> RoleCourseSpec:
    norm_role = _normalize_role_scope(role)
    target_id = (course_id or "").strip()
    catalog = get_role_courses_catalog()
    course = next((c for c in catalog.courses if c.course_id == target_id), None)
    if course is None:
        raise KeyError(f"Unknown role course: {course_id}")
    if course.role_scope != norm_role:
        raise PermissionError(
            f"Course '{target_id}' belongs to '{course.role_scope}', forbidden for '{norm_role}'."
        )
    return course


def get_role_courses_for_role(role: str) -> List[dict]:
    """Return spoiler-free role-scoped course catalog summaries ordered by curriculum sequence."""
    norm_role = _normalize_role_scope(role)
    courses = sorted(
        [c for c in get_role_courses_catalog().courses if c.role_scope == norm_role],
        key=lambda c: c.order,
    )
    return [
        {
            "course_id": c.course_id,
            "code": c.code,
            "order": c.order,
            "role_scope": c.role_scope,
            "title": c.title,
            "subtitle": c.subtitle,
            "level": c.level,
            "status": c.status,
            "course_format": c.course_format,
            "estimated_mins": c.estimated_mins,
            "target_engine": c.target_engine,
            "language": c.language,
            "engine_label": c.engine_label,
            "prerequisites": list(c.prerequisites),
            "foundation_ids": list(c.foundation_ids),
            "modules": list(c.modules),
            "lesson_count": len(c.lesson_sections),
            "has_mini_exam": c.mini_exam is not None,
            "mini_exam_question_count": len(c.mini_exam.questions) if c.mini_exam else 0,
            "pass_threshold": c.mini_exam.pass_threshold if c.mini_exam else None,
        }
        for c in courses
    ]


def _serialize_public_foundation_lab(lab) -> dict:
    """Explicit public-field allowlist for ungraded practice sandboxes (no server-graded keys leaked)."""
    cfg = lab.interactive_config
    public_cfg: dict = {
        "steps": [
            {
                "id": st.id,
                "prompt": st.prompt,
                "options": [{"id": o.id, "label": o.label} for o in st.options],
                "correct_id": st.correct_id,
                "feedback": st.feedback,
            }
            for st in cfg.steps
        ],
    }
    if cfg.filter_sandbox is not None:
        public_cfg["filter_sandbox"] = cfg.filter_sandbox.model_dump(exclude_none=True)
    if cfg.taint_nodes:
        public_cfg["taint_nodes"] = [n.model_dump(exclude_none=True) for n in cfg.taint_nodes]
    if cfg.diff_tiers:
        public_cfg["diff_tiers"] = [d.model_dump(exclude_none=True) for d in cfg.diff_tiers]
    if cfg.soc_triage_cases:
        public_cfg["soc_triage_cases"] = [c.model_dump(exclude_none=True) for c in cfg.soc_triage_cases]
    if cfg.patch_slot_sandbox is not None:
        public_cfg["patch_slot_sandbox"] = cfg.patch_slot_sandbox.model_dump(exclude_none=True)
    if cfg.defense_layers_sandbox is not None:
        public_cfg["defense_layers_sandbox"] = cfg.defense_layers_sandbox.model_dump(exclude_none=True)
    return {
        "id": lab.id,
        "order": lab.order,
        "title": lab.title,
        "badge": lab.badge,
        "estimated_mins": lab.estimated_mins,
        "interaction_type": lab.interaction_type,
        "summary": lab.summary,
        "prompt": lab.prompt,
        "code_or_wire": lab.code_or_wire,
        "interactive_config": public_cfg,
        "success_explanation": lab.success_explanation,
    }


def _serialize_public_lesson_section(sec) -> dict:
    """Explicit public-field allowlist for course concept and walkthrough sections."""
    out = {
        "id": sec.id,
        "kind": sec.kind,
        "title": sec.title,
        "estimated_mins": sec.estimated_mins,
        "summary": sec.summary,
        "language": sec.language,
        "code_snippet": sec.code_snippet,
        "takeaways": list(sec.takeaways),
    }
    if sec.taint_nodes:
        out["taint_nodes"] = [n.model_dump(exclude_none=True) for n in sec.taint_nodes]
    if sec.highlight_line is not None:
        out["highlight_line"] = sec.highlight_line
    if sec.highlight_reason:
        out["highlight_reason"] = sec.highlight_reason
    if sec.plain_english_analogy:
        out["plain_english_analogy"] = sec.plain_english_analogy
    if sec.story_compare is not None:
        out["story_compare"] = sec.story_compare.model_dump(exclude_none=True)
    if sec.key_terms:
        out["key_terms"] = [kt.model_dump(exclude_none=True) for kt in sec.key_terms]
    if sec.real_world_example:
        out["real_world_example"] = sec.real_world_example
    if sec.code_translation:
        out["code_translation"] = list(sec.code_translation)
    return out


def get_role_course_detail(course_id: str, role: str) -> dict:
    """Return full role-scoped course syllabus with correct_id and explanation stripped from mini_exam."""
    course = _resolve_role_course(course_id, role)
    stripped_exam = None
    if course.mini_exam is not None:
        stripped_exam = {
            "pass_threshold": course.mini_exam.pass_threshold,
            "total_questions": len(course.mini_exam.questions),
            "questions": [
                {
                    "id": q.id,
                    "prompt": q.prompt,
                    "code_snippet": q.code_snippet,
                    "language": q.language,
                    "options": [{"id": o.id, "label": o.label} for o in q.options],
                }
                for q in course.mini_exam.questions
            ],
        }

    foundation_labs = []
    if course.foundation_ids:
        by_lab_id = {lab.id: lab for lab in get_foundations_catalog().labs}
        for fid in course.foundation_ids:
            lab_obj = by_lab_id.get(fid)
            if lab_obj is None:
                raise ValueError(f"Course '{course.course_id}' references unknown foundation lab '{fid}'")
            foundation_labs.append(_serialize_public_foundation_lab(lab_obj))
        foundation_labs.sort(key=lambda item: item.get("order", 0))

    return {
        "course_id": course.course_id,
        "code": course.code,
        "order": course.order,
        "role_scope": course.role_scope,
        "title": course.title,
        "subtitle": course.subtitle,
        "level": course.level,
        "status": course.status,
        "course_format": course.course_format,
        "estimated_mins": course.estimated_mins,
        "target_engine": course.target_engine,
        "language": course.language,
        "engine_label": course.engine_label,
        "prerequisites": list(course.prerequisites),
        "foundation_ids": list(course.foundation_ids),
        "foundation_labs": foundation_labs,
        "modules": list(course.modules),
        "lesson_sections": [_serialize_public_lesson_section(s) for s in course.lesson_sections],
        "mini_exam": stripped_exam,
    }


def grade_role_course_exam(course_id: str, role: str, answers: dict[str, str]) -> dict:
    """Server-grade a role-scoped mini-exam without revealing unchosen correct_id on wrong answers."""
    course = _resolve_role_course(course_id, role)
    if course.mini_exam is None:
        raise KeyError(f"Course '{course.course_id}' has no mini-exam.")

    submitted = answers if isinstance(answers, dict) else {}
    score = 0
    per_question = []
    for q in course.mini_exam.questions:
        selected_id = str(submitted.get(q.id) or "").strip()
        is_correct = bool(selected_id and selected_id == q.correct_id)
        if is_correct:
            score += 1
            diagnostic = q.explanation
        elif not selected_id:
            diagnostic = "No option selected. Review the snippet and choose an answer."
        else:
            diagnostic = (
                "Not quite. Re-examine how untrusted input interacts with the guard and sink in this snippet."
            )
        per_question.append(
            {
                "id": q.id,
                "selected_id": selected_id,
                "correct": is_correct,
                "diagnostic": diagnostic,
            }
        )

    total = len(course.mini_exam.questions)
    return {
        "course_id": course.course_id,
        "passed": score >= course.mini_exam.pass_threshold,
        "score": score,
        "total": total,
        "pass_threshold": course.mini_exam.pass_threshold,
        "per_question": per_question,
    }
