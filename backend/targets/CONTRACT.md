# Target Engine Boundary Contract (`backend/targets`)

Routers and pedagogy services must talk to vulnerable lab ranges exclusively through `backend/targets/base.py` (`TargetAdapter` protocol resolved via `resolve_target_adapter(engine_id)`).

## Required Interface (`TargetAdapter`)
- `engine_id: str` and `capabilities: TargetCapabilities(supports_tiers, supports_source_diff, supports_defense_replay)`
- `health(force: bool = False) -> dict` — Must support `force=False` singleflight caching to protect target health probes from bursts.
- `resolve_module(target_ref: str) -> Optional[str]`
- `fetch_source(module_key: str, level: str) -> Optional[str]`
- `fetch_all_sources(module_key: str) -> Dict[str, str]`
- `acquire_slot(user_key: str)` — Context manager gating per-user and global concurrency.
- `verify_attack(challenge, payload: str, level: str = "low", request_overrides: Optional[dict] = None)`
- `verify_defense(challenge, level: str, cohort_payloads: Optional[List[str]] = None) -> Tuple[Optional[object], Optional[dict], List[dict]]`

## Rules
1. Never leak CSRF tokens, cookies, or raw `PHPSESSID` material outside the adapter.
2. Enforce SSRF host/path allowlists, bounded response reads, and `follow_redirects=False` inside the adapter.
3. Never hardcode reference exploit payloads in public API responses (`reference_payload` stays Ops-only).
