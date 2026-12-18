from typing import Dict, List, Optional

from .. import dvwa as _dvwa
from .ai_range import AiRangeAdapter
from .modern import ModernRangeAdapter
from .slot_limiter import _GLOBAL_RANGE_SEM, _USER_RANGE_SEMS, acquire_range_slot
from .types import TargetAdapter, TargetCapabilities


class DvwaAdapter:
    """Live DVWA container range adapter (never reuses PHPSESSID across stateful tiers)."""

    engine_id = "dvwa"
    capabilities = TargetCapabilities(
        supports_tiers=True,
        supports_source_diff=True,
        supports_defense_replay=True,
    )

    def health(self, force: bool = False) -> dict:
        return _dvwa.check_dvwa_health(force=force)

    def resolve_module(self, target_ref: str) -> Optional[str]:
        return _dvwa.resolve_dvwa_module(target_ref)

    def fetch_source(self, module_key: str, level: str) -> Optional[str]:
        return _dvwa.fetch_dvwa_source(module_key, level)

    def fetch_all_sources(self, module_key: str) -> Dict[str, str]:
        return _dvwa.fetch_all_dvwa_sources(module_key)

    def acquire_slot(self, user_key: str):
        return acquire_range_slot(user_key)

    def verify_attack(
        self,
        challenge,
        payload: str,
        level: str = "low",
        request_overrides: Optional[dict] = None,
    ):
        return _dvwa.verify_attack(
            challenge,
            payload,
            target_security_level=level,
            request_overrides=request_overrides,
        )

    def verify_defense(
        self,
        challenge,
        level: str,
        cohort_payloads: Optional[List[str]] = None,
    ):
        return _dvwa.verify_defense(
            challenge,
            security_level_applied=level,
            cohort_payloads=cohort_payloads,
        )


ADAPTERS: Dict[str, TargetAdapter] = {
    "dvwa": DvwaAdapter(),
    "modern": ModernRangeAdapter(),
    "ai": AiRangeAdapter(),
}


def resolve_target_adapter(target_ref: Optional[str]) -> TargetAdapter:
    """Select the target adapter for a slash-namespaced ref (defaults to DVWA)."""
    clean = (target_ref or "").strip().lower()
    if clean.startswith("modern/") and "modern" in ADAPTERS:
        return ADAPTERS["modern"]
    if clean.startswith("ai/") and "ai" in ADAPTERS:
        return ADAPTERS["ai"]
    return ADAPTERS["dvwa"]


__all__ = [
    "ADAPTERS",
    "AiRangeAdapter",
    "DvwaAdapter",
    "ModernRangeAdapter",
    "TargetAdapter",
    "TargetCapabilities",
    "_GLOBAL_RANGE_SEM",
    "_USER_RANGE_SEMS",
    "acquire_range_slot",
    "resolve_target_adapter",
]
