"""Strict Pydantic v2 schemas for the CyberForge modular curriculum catalog."""

from typing import Dict, List, Literal, Optional
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


class _StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class ExperienceLensSpec(_StrictModel):
    id: str = Field(min_length=1)
    label: str = Field(min_length=1)
    headline: str = Field(min_length=1)
    description: str = Field(min_length=1)
    spotlight_paths: List[str] = Field(min_length=1)


class FoundationStepOption(_StrictModel):
    id: str = Field(min_length=1)
    label: str = Field(min_length=1)


def _validate_unique_option_target(options, target_id: str, field_name: str) -> None:
    ids = [opt.id for opt in options]
    if len(ids) != len(set(ids)):
        raise ValueError(f"Duplicate option id detected in options for {field_name}")
    if target_id not in set(ids):
        raise ValueError(f"{field_name} '{target_id}' is not present in options")


class FoundationStepCheck(_StrictModel):
    id: str = Field(min_length=1)
    prompt: str = Field(min_length=1)
    options: List[FoundationStepOption] = Field(min_length=2)
    correct_id: str = Field(min_length=1)
    feedback: str = Field(min_length=1)

    @model_validator(mode="after")
    def check_valid_options(self) -> "FoundationStepCheck":
        _validate_unique_option_target(self.options, self.correct_id, "correct_id")
        return self


class FoundationFilterTestCase(_StrictModel):
    input: str
    output: str
    bypassed: bool
    note: str = Field(min_length=1)


class FoundationFilterSandbox(_StrictModel):
    function_name: str = Field(min_length=1)
    blocked_tokens: List[str] = Field(min_length=1)
    preset_inputs: List[str] = Field(min_length=1)
    pattern_type: Literal["str_replace_once", "regex_script"]
    expected_bypass_hint: str = Field(min_length=1)
    test_cases: List[FoundationFilterTestCase] = Field(default_factory=list)


class FoundationDiffTier(_StrictModel):
    tier: str = Field(min_length=1)
    summary: str = Field(min_length=1)
    verdict: Literal["vulnerable", "bypassable", "hardened"]


class TaintNodeSpec(_StrictModel):
    stage: Literal["source", "guard", "sink"]
    label: str = Field(min_length=1)
    detail: str = Field(min_length=1)
    code_hint: str = Field(min_length=1)


class FoundationInteractiveConfig(_StrictModel):
    steps: List[FoundationStepCheck] = Field(min_length=1)
    filter_sandbox: Optional[FoundationFilterSandbox] = None
    taint_nodes: List[TaintNodeSpec] = Field(default_factory=list)
    diff_tiers: List[FoundationDiffTier] = Field(default_factory=list)


class FoundationLabSpec(_StrictModel):
    id: str = Field(min_length=1)
    order: int = Field(ge=1)
    title: str = Field(min_length=1)
    badge: str = Field(min_length=1)
    estimated_mins: int = Field(ge=1)
    interaction_type: Literal["wire_inspect", "taint_trace", "filter_bypass", "diff_audit"]
    summary: str = Field(min_length=1)
    prompt: str = Field(min_length=1)
    code_or_wire: str = Field(min_length=1)
    interactive_config: FoundationInteractiveConfig
    success_explanation: str = Field(min_length=1)

    @model_validator(mode="after")
    def check_filter_sandbox_required(self) -> "FoundationLabSpec":
        if self.interaction_type == "filter_bypass" and self.interactive_config.filter_sandbox is None:
            raise ValueError("filter_bypass lab requires interactive_config.filter_sandbox")
        return self


class PlacementOptionSpec(_StrictModel):
    id: str = Field(min_length=1)
    label: str = Field(min_length=1)
    level_weight: int = Field(ge=0, le=5)


class PlacementQuestionSpec(_StrictModel):
    id: str = Field(min_length=1)
    prompt: str = Field(min_length=1)
    snippet: str = Field(min_length=1)
    options: List[PlacementOptionSpec] = Field(min_length=3)


class PlacementLensRule(_StrictModel):
    min_score: int = Field(ge=0)
    max_score: int = Field(ge=0)
    lens_id: str = Field(min_length=1)
    rationale: str = Field(min_length=1)


class PlacementCheckSpec(_StrictModel):
    title: str = Field(min_length=1)
    subtitle: str = Field(min_length=1)
    questions: List[PlacementQuestionSpec] = Field(min_length=4, max_length=4)
    recommended_lens_map: List[PlacementLensRule] = Field(min_length=3)


class FoundationsCatalog(_StrictModel):
    course_id: str = Field(min_length=1)
    title: str = Field(min_length=1)
    subtitle: str = Field(min_length=1)
    labs: List[FoundationLabSpec] = Field(min_length=4, max_length=4)
    placement_check: PlacementCheckSpec


class CourseRewindSpec(_StrictModel):
    summary_points: List[str] = Field(min_length=1)
    drill_modules: List[str] = Field(default_factory=list)


class CourseSpec(_StrictModel):
    track_id: str = Field(min_length=1)
    track_order: int = Field(ge=0)
    path_id: str = Field(min_length=1)
    title: str = Field(min_length=1)
    subtitle: str = Field(min_length=1)
    difficulty: str = Field(min_length=1)
    estimated_mins: int = Field(ge=1)
    prerequisites: List[str] = Field(default_factory=list)
    target_engine: str = Field(min_length=1)
    language: str = Field(min_length=1)
    status: Literal["live", "upcoming_m3a", "upcoming_m3b"]
    modules: List[str] = Field(default_factory=list)
    rewind_recap: Optional[CourseRewindSpec] = None


class PathSpec(_StrictModel):
    path_id: str = Field(min_length=1)
    path_order: int = Field(ge=0)
    belt_label: str = Field(min_length=1)
    title: str = Field(min_length=1)
    subtitle: str = Field(min_length=1)
    experience_level: str = Field(min_length=1)
    difficulty: str = Field(min_length=1)
    status: Literal["live", "upcoming_m3a", "upcoming_m3b"]
    courses: List[str] = Field(min_length=1)


class PathsCatalog(_StrictModel):
    experience_lenses: List[ExperienceLensSpec] = Field(min_length=3)
    paths: List[PathSpec] = Field(min_length=4, max_length=4)
    courses: List[CourseSpec] = Field(min_length=1)
    upcoming_module_titles: Dict[str, str] = Field(default_factory=dict)


class CweOptionSpec(_StrictModel):
    id: str = Field(min_length=1)
    label: str = Field(min_length=1)


class PredictOptionSpec(_StrictModel):
    id: str = Field(min_length=1)
    label: str = Field(min_length=1)


class PredictCheckSpec(_StrictModel):
    prompt: str = Field(min_length=1)
    options: List[PredictOptionSpec] = Field(min_length=2)
    correct_id: str = Field(min_length=1)
    explanation: str = Field(min_length=1)

    @model_validator(mode="after")
    def check_valid_options(self) -> "PredictCheckSpec":
        _validate_unique_option_target(self.options, self.correct_id, "correct_id")
        return self


class CrossStackFixSpec(_StrictModel):
    php: str = Field(min_length=1)
    python_fastapi: str = Field(min_length=1)
    node_express: str = Field(min_length=1)
    pr_checklist: List[str] = Field(min_length=3, max_length=3)

    @field_validator("pr_checklist")
    @classmethod
    def check_non_empty_items(cls, items: List[str]) -> List[str]:
        if any(not str(item).strip() for item in items):
            raise ValueError("pr_checklist entries must be non-empty strings")
        return items


class AttackerDebriefSpec(_StrictModel):
    title: str = Field(min_length=1)
    summary: str = Field(min_length=1)
    key_diff: str = Field(min_length=1)


class DefenderDebriefSpec(_StrictModel):
    title: str = Field(min_length=1)
    summary: str = Field(min_length=1)
    medium_bypass_anatomy: str = Field(min_length=1)


class CrossRoleDebriefSpec(_StrictModel):
    for_attacker: AttackerDebriefSpec
    for_defender: DefenderDebriefSpec


class IncidentBriefSpec(_StrictModel):
    title: str = Field(min_length=1)
    role_context: str = Field(min_length=1)
    symptom: str = Field(min_length=1)
    ai_copilot_note: str = ""


class HintSpec(_StrictModel):
    tier: int = Field(ge=1, le=3)
    label: str = Field(min_length=1)
    text: str = Field(min_length=1)


class DebriefSpec(_StrictModel):
    root_cause: str = Field(min_length=1)
    impact: str = Field(min_length=1)
    prevention: str = Field(min_length=1)


class PatchOptionSpec(_StrictModel):
    id: str = Field(min_length=1)
    label: str = Field(min_length=1)
    code_snippet: str = Field(min_length=1)
    explanation: str = Field(min_length=1)
    trap_type: Optional[str] = None


class PatchQuizSpec(_StrictModel):
    prompt: str = Field(min_length=1)
    correct_option_id: str = Field(min_length=1)
    options: List[PatchOptionSpec] = Field(min_length=3)

    @model_validator(mode="after")
    def check_valid_options(self) -> "PatchQuizSpec":
        _validate_unique_option_target(self.options, self.correct_option_id, "correct_option_id")
        return self


class StageGuideTierSpec(_StrictModel):
    label: str = Field(min_length=1)
    objective: str = Field(min_length=1)
    clue: str = Field(min_length=1)


class RecallDrillSpec(_StrictModel):
    id: str = Field(min_length=1)
    drill_id: str = Field(min_length=1)
    prompt: str = Field(min_length=1)
    language: str = Field(min_length=1)
    code_snippet: str = Field(min_length=1)
    is_vulnerable: bool
    cwe_id: str = Field(min_length=1)
    cwe_label: str = Field(min_length=1)
    explanation: str = Field(min_length=1)


class ModuleSpec(_StrictModel):
    module_key: str = Field(min_length=1)
    title: str = Field(min_length=1)
    summary: str = Field(min_length=1)
    difficulty: str = Field(min_length=1)
    estimated_mins: int = Field(ge=1)
    language: str = Field(min_length=1)
    target_engine: str = Field(min_length=1)
    request_mode: Literal["form_param", "rest_json", "graphql", "ai_prompt", "mcp_json"] = "form_param"
    starter_request: Optional[dict] = None
    tier_labels: Optional[Dict[str, str]] = None
    status: Literal["live", "upcoming_m3a", "upcoming_m3b"] = "live"
    owasp_category: str = Field(min_length=1)
    cwe_id: str = Field(min_length=1)
    cwe_label: str = Field(min_length=1)
    sink_pattern: Optional[str] = None
    incident_brief: IncidentBriefSpec
    hints: List[HintSpec] = Field(min_length=3, max_length=3)
    taint_pipeline: List[TaintNodeSpec] = Field(min_length=3, max_length=3)
    predict_check: PredictCheckSpec
    ai_offense_note: str = Field(min_length=1)
    debrief: DebriefSpec
    patch_quiz: PatchQuizSpec
    cross_stack_fixes: CrossStackFixSpec
    cross_role_debrief: CrossRoleDebriefSpec
    stage_guides: Dict[str, StageGuideTierSpec] = Field(default_factory=dict)
    recall_drill: RecallDrillSpec


class ModuleCollection(_StrictModel):
    modules: Dict[str, ModuleSpec] = Field(min_length=1)
    cwe_options: List[CweOptionSpec] = Field(default_factory=list)


class GlossaryTermSpec(_StrictModel):
    term: str = Field(min_length=1)
    plain_english: str = Field(min_length=1)


class StoryCompareSpec(_StrictModel):
    normal_title: str = "How It Normally Works"
    normal_steps: List[str] = Field(min_length=3, max_length=3)
    contrast_title: str = Field(min_length=1)
    contrast_steps: List[str] = Field(min_length=3, max_length=3)

    @field_validator("normal_steps", "contrast_steps")
    @classmethod
    def check_steps_non_empty(cls, items: List[str]) -> List[str]:
        if any(not str(item).strip() for item in items):
            raise ValueError("story_compare steps must be non-empty strings")
        return items


class RoleCourseLessonSection(_StrictModel):
    id: str = Field(min_length=1)
    kind: Literal["concept", "code_walkthrough"]
    title: str = Field(min_length=1)
    estimated_mins: int = Field(ge=1)
    summary: str = Field(min_length=1)
    language: str = Field(min_length=1)
    code_snippet: str = Field(min_length=1)
    takeaways: List[str] = Field(min_length=1)
    taint_nodes: List[TaintNodeSpec] = Field(default_factory=list)
    highlight_line: Optional[int] = Field(default=None, ge=1)
    highlight_reason: Optional[str] = None
    plain_english_analogy: Optional[str] = None
    story_compare: Optional[StoryCompareSpec] = None
    key_terms: List[GlossaryTermSpec] = Field(default_factory=list)
    real_world_example: Optional[str] = None
    code_translation: List[str] = Field(default_factory=list)

    @field_validator("takeaways")
    @classmethod
    def check_takeaways_non_empty(cls, items: List[str]) -> List[str]:
        if any(not str(item).strip() for item in items):
            raise ValueError("takeaways entries must be non-empty strings")
        return items

    @model_validator(mode="after")
    def check_kind_fields(self) -> "RoleCourseLessonSection":
        if self.kind == "concept":
            if len(self.taint_nodes) != 3 or [n.stage for n in self.taint_nodes] != ["source", "guard", "sink"]:
                raise ValueError(f"concept section '{self.id}' must define 3 taint_nodes in source -> guard -> sink order")
            if self.highlight_line is not None or self.highlight_reason is not None:
                raise ValueError(f"concept section '{self.id}' must not define highlight_line/highlight_reason")
        else:
            line_count = len(self.code_snippet.splitlines())
            if self.highlight_line is None or self.highlight_line > line_count:
                raise ValueError(
                    f"code_walkthrough section '{self.id}' highlight_line ({self.highlight_line}) "
                    f"must be between 1 and {line_count}"
                )
            if not (self.highlight_reason or "").strip():
                raise ValueError(f"code_walkthrough section '{self.id}' must define highlight_reason")
        return self


class RoleCourseExamOption(_StrictModel):
    id: str = Field(min_length=1)
    label: str = Field(min_length=1)


class RoleCourseExamQuestion(_StrictModel):
    id: str = Field(min_length=1)
    prompt: str = Field(min_length=1)
    code_snippet: str = Field(min_length=1)
    language: str = Field(min_length=1)
    options: List[RoleCourseExamOption] = Field(min_length=3, max_length=4)
    correct_id: str = Field(min_length=1)
    explanation: str = Field(min_length=1)

    @model_validator(mode="after")
    def check_valid_options(self) -> "RoleCourseExamQuestion":
        _validate_unique_option_target(self.options, self.correct_id, "correct_id")
        return self


class RoleCourseMiniExam(_StrictModel):
    pass_threshold: int = Field(ge=1)
    questions: List[RoleCourseExamQuestion] = Field(min_length=3)

    @model_validator(mode="after")
    def check_threshold_and_ids(self) -> "RoleCourseMiniExam":
        q_ids = [q.id for q in self.questions]
        if len(set(q_ids)) != len(q_ids):
            raise ValueError("mini_exam contains duplicate question IDs")
        if self.pass_threshold > len(self.questions):
            raise ValueError(f"pass_threshold ({self.pass_threshold}) exceeds question count ({len(self.questions)})")
        return self


class RoleCourseSpec(_StrictModel):
    course_id: str = Field(min_length=1)
    code: str = Field(min_length=1)
    order: int = Field(ge=0)
    role_scope: Literal["attacker", "defender"]
    title: str = Field(min_length=1)
    subtitle: str = Field(min_length=1)
    level: Literal["Beginner", "Intermediate", "Advanced", "Specialist"]
    status: Literal["foundation", "live", "upcoming"]
    estimated_mins: int = Field(ge=1)
    target_engine: Literal["client", "dvwa", "modern", "ai", "mixed"]
    language: str = Field(min_length=1)
    engine_label: str = Field(min_length=1)
    prerequisites: List[str] = Field(default_factory=list)
    foundation_ids: List[str] = Field(default_factory=list)
    modules: List[str] = Field(default_factory=list)
    lesson_sections: List[RoleCourseLessonSection] = Field(min_length=1)
    mini_exam: Optional[RoleCourseMiniExam] = None

    @model_validator(mode="after")
    def check_course_structure(self) -> "RoleCourseSpec":
        sec_ids = [s.id for s in self.lesson_sections]
        if len(set(sec_ids)) != len(sec_ids):
            raise ValueError(f"course '{self.course_id}' contains duplicate lesson_section IDs")
        kinds = [s.kind for s in self.lesson_sections]
        if self.status != "upcoming":
            if "concept" not in kinds or "code_walkthrough" not in kinds:
                raise ValueError(f"course '{self.course_id}' must include both 'concept' and 'code_walkthrough' sections")
            if self.mini_exam is None:
                raise ValueError(f"course '{self.course_id}' (status={self.status}) must include a mini_exam")
        if self.status == "foundation":
            if not self.foundation_ids or self.modules:
                raise ValueError(f"foundation course '{self.course_id}' must set foundation_ids and empty modules")
        return self


class RoleCoursesCatalog(_StrictModel):
    courses: List[RoleCourseSpec] = Field(min_length=25)

    @model_validator(mode="after")
    def check_unique_courses(self) -> "RoleCoursesCatalog":
        ids = [c.course_id for c in self.courses]
        if len(set(ids)) != len(ids):
            raise ValueError("Duplicate course_id in role_courses catalog")
        role_orders = [(c.role_scope, c.order) for c in self.courses]
        if len(set(role_orders)) != len(role_orders):
            raise ValueError("Duplicate (role_scope, order) in role_courses catalog")
        role_codes = [(c.role_scope, c.code) for c in self.courses]
        if len(set(role_codes)) != len(role_codes):
            raise ValueError("Duplicate (role_scope, code) in role_courses catalog")
        return self
