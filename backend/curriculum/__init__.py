"""Modular CyberForge curriculum catalog, schema validation, and loader."""

from .loader import (
    ALL_CWE_OPTIONS,
    LAB_GUIDES,
    LEARNING_TRACKS,
    MODULE_TO_TRACK,
    STAGE_GUIDES,
    evaluate_recall_drill,
    get_foundations_catalog,
    get_paths_catalog,
    get_public_guide,
    get_public_recall_drill,
    get_roadmap_catalog,
    grade_mystery_cwe,
    grade_patch_choice,
    grade_recall_drill,
    is_ai_copilot_trap,
    resolve_drill_module_key,
)

__all__ = [
    "ALL_CWE_OPTIONS",
    "LAB_GUIDES",
    "LEARNING_TRACKS",
    "MODULE_TO_TRACK",
    "STAGE_GUIDES",
    "evaluate_recall_drill",
    "get_foundations_catalog",
    "get_paths_catalog",
    "get_public_guide",
    "get_public_recall_drill",
    "get_roadmap_catalog",
    "grade_mystery_cwe",
    "grade_patch_choice",
    "grade_recall_drill",
    "is_ai_copilot_trap",
    "resolve_drill_module_key",
]
