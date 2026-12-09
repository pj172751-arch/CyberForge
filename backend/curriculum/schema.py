"""Strict Pydantic v2 schemas for the CyberForge modular curriculum catalog."""

from typing import Dict, List, Literal, Optional
from pydantic import BaseModel, ConfigDict, Field, field_validator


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


class FoundationStepCheck(_StrictModel):
    id: str = Field(min_length=1)
    prompt: str = Field(min_length=1)
    options: List[FoundationStepOption] = Field(min_length=2)
    correct_id: str = Field(min_length=1)
    feedback: str = Field(min_length=1)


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
    status: Literal["live", "upcoming_m3a", "upcoming_m3b", "capstone"]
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
    status: Literal["live", "upcoming_m3a", "upcoming_m3b", "capstone"]
    courses: List[str] = Field(min_length=1)


class PathsCatalog(_StrictModel):
    experience_lenses: List[ExperienceLensSpec] = Field(min_length=3)
    paths: List[PathSpec] = Field(min_length=5, max_length=5)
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
    request_mode: Literal["form_param", "rest_json", "graphql"] = "form_param"
    starter_request: Optional[dict] = None
    tier_labels: Optional[Dict[str, str]] = None
    status: Literal["live", "upcoming_m3a", "upcoming_m3b", "capstone"] = "live"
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
