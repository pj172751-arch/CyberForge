from dataclasses import dataclass
from typing import Dict, List, Optional, Protocol, Tuple

from ..dvwa import (
    acquire_dvwa_slot,
    check_dvwa_health,
    fetch_all_dvwa_sources,
    fetch_dvwa_source,
    resolve_dvwa_module,
    verify_attack,
    verify_defense,
)


@dataclass(frozen=True)
class TargetCapabilities:
    """Declares which interactive pedagogy surfaces a target range supports."""

    supports_tiers: bool
    supports_source_diff: bool
    supports_defense_replay: bool


class TargetAdapter(Protocol):
    """Minimal Ponytail boundary isolating range-specific HTTP clients from routers."""

    engine_id: str
    capabilities: TargetCapabilities

    def health(self, force: bool = False) -> dict: ...

    def resolve_module(self, target_ref: str) -> Optional[str]: ...

    def fetch_source(self, module_key: str, level: str) -> Optional[str]: ...

    def fetch_all_sources(self, module_key: str) -> Dict[str, str]: ...

    def acquire_slot(self, user_key: str): ...

    def verify_attack(
        self,
        challenge,
        payload: str,
        level: str = "low",
        request_overrides: Optional[dict] = None,
    ): ...

    def verify_defense(
        self,
        challenge,
        level: str,
        cohort_payloads: Optional[List[str]] = None,
    ) -> Tuple[Optional[object], Optional[dict], List[dict]]: ...


class DvwaAdapter:
    """Live DVWA container range adapter (never reuses PHPSESSID across stateful tiers)."""

    engine_id = "dvwa"
    capabilities = TargetCapabilities(
        supports_tiers=True,
        supports_source_diff=True,
        supports_defense_replay=True,
    )

    def health(self, force: bool = False) -> dict:
        return check_dvwa_health(force=force)

    def resolve_module(self, target_ref: str) -> Optional[str]:
        return resolve_dvwa_module(target_ref)

    def fetch_source(self, module_key: str, level: str) -> Optional[str]:
        return fetch_dvwa_source(module_key, level)

    def fetch_all_sources(self, module_key: str) -> Dict[str, str]:
        return fetch_all_dvwa_sources(module_key)

    def acquire_slot(self, user_key: str):
        return acquire_dvwa_slot(user_key)

    def verify_attack(
        self,
        challenge,
        payload: str,
        level: str = "low",
        request_overrides: Optional[dict] = None,
    ):
        return verify_attack(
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
        return verify_defense(
            challenge,
            security_level_applied=level,
            cohort_payloads=cohort_payloads,
        )


ADAPTERS: Dict[str, TargetAdapter] = {
    "dvwa": DvwaAdapter(),
}


def resolve_target_adapter(target_ref: Optional[str]) -> TargetAdapter:
    """Select the target adapter for a slash-namespaced ref (defaults to DVWA)."""
    clean = (target_ref or "").strip().lower()
    if clean.startswith("modern/") and "modern" in ADAPTERS:
        return ADAPTERS["modern"]
    return ADAPTERS["dvwa"]
