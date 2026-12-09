"""Shared TargetAdapter protocol and capability descriptor."""

from dataclasses import dataclass
from typing import Dict, List, Optional, Protocol, Tuple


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
