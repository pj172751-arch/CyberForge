# Target Engine Boundary Contract (`backend/targets`)

Routers and pedagogy services must talk to vulnerable lab ranges exclusively through `backend/targets/` (`TargetAdapter` protocol in `types.py`, resolved via `resolve_target_adapter(target_ref)` in `base.py` — never pass `engine_id` to `resolve_target_adapter`, pass the slash-namespaced `target_ref` string).

## Registered & Planned Adapters
- **`DvwaAdapter`** (`engine_id = "dvwa"`, `backend/targets/base.py` -> `backend/dvwa.py`): Live DVWA range behind `range_proxy` (`127.0.0.1:8081`) on `range_isolated` (`internal: true`). Never reuses `PHPSESSID` across stateful tiers during `verify_defense`.
- **`ModernRangeAdapter`** (`engine_id = "modern"`, `backend/targets/modern.py`): Isolated Python REST & GraphQL range (`targets/modern_range/`) behind `modern_range_proxy` (`127.0.0.1:8082`) on `modern_range_isolated` (`internal: true`). Resolves `modern/<module>/...` refs, reads `.py` tier handlers directly from disk (no HTTP source endpoint), and enforces ASCII/length/CRLF header guards.
- **`AiRangeAdapter`** (`engine_id = "ai"`, `backend/targets/ai_range.py`): Deterministic Glass-Box LLM / BM25-RAG / MCP range (`targets/ai_range/`) behind `ai_range_proxy` (`127.0.0.1:8083`) on `ai_range_isolated` (`internal: true`). Resolves `ai/<module>/...` refs, reads `.py` tier handlers directly from disk, enforces allowlisted ASCII/length/CRLF header guards, attaches `wire_trace["ai_trace"]` + `legitimate_check`, and provides `sanitize_ai_trace_for_mystery()` for unclassified Mystery Mode.
- **Shared Adapter Utilities (`backend/targets/http_utils.py`):** Centralizes `TargetCheckResult`, `SingleflightHealthCache(ttl=8.0)`, `validate_no_crlf()`, `validate_ascii_header_value()`, `sanitize_allowlisted_headers()`, `safe_resp_bytes_text()`, `read_disk_handler()`, and `build_json_wire_trace()` across `dvwa`, `modern`, and `ai` adapters.

## Concurrency Limiter (`backend/targets/slot_limiter.py`)
- All adapters share `acquire_range_slot(user_key)` (`RANGE_MAX_USER_CONCURRENCY=2`, `RANGE_MAX_GLOBAL_CONCURRENCY=8`, bounded `_MAX_RANGE_SEM_ENTRIES = 10_000` with stale eviction).
- Exceeding per-user or global slots fails closed with `HTTP 429` + `Retry-After: 3` and non-accusatory trainee copy (no score penalty).

## Required Interface (`TargetAdapter`)
- `engine_id: str` and `capabilities: TargetCapabilities(supports_tiers, supports_source_diff, supports_defense_replay)`
- `health(force: bool = False) -> dict` — Must support `force=False` 8s singleflight caching to protect target health probes from bursts (used by `/health/dvwa` and `/health/ranges`).
- `resolve_module(target_ref: str) -> Optional[str]`
- `fetch_source(module_key: str, level: str) -> Optional[str]`
- `fetch_all_sources(module_key: str) -> Dict[str, str]`
- `acquire_slot(user_key: str)` — Context manager delegating to `acquire_range_slot(user_key)` gating per-user and global concurrency.
- `verify_attack(challenge, payload: str, level: str = "low", request_overrides: Optional[dict] = None)`
- `verify_defense(challenge, level: str, cohort_payloads: Optional[List[str]] = None) -> Tuple[Optional[object], Optional[dict], List[dict]]`

## Rules
1. Never leak CSRF tokens, cookies, or raw `PHPSESSID` material outside the adapter.
2. Enforce SSRF host/path allowlists, CRLF/NUL guards, bounded response reads, and `follow_redirects=False` inside the adapter.
3. Never expose `reference_payload` in public API responses (`reference_payload` stays Ops-only).
