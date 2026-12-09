# Milestone 3A (`cf-modern-range :8082`) & Bundled M2A P2 Follow-Ups — Design & Implementation Plan

> **For Antigravity:** Wait for explicit founder approval and `/grill-me` answers before executing Slices `3A-1 -> 3A-2 -> 3A-3 -> 3A-4` via `/swarm` (`@psych-questioner`, `@cto-architect`, `@edtech-architect`, `@bar-raiser`).

**Goal:** Ship Engine 2 (`cf-modern-range :8082`) activating **Path 2 · Modern REST API & GraphQL Security** (`5` live stateless 4-tier Python modules adapted from MIT `erev0s/VAmPI` & `dolevf/DVGA`), alongside all remaining M2A P2 hygiene & studio modularization items—under the frozen 8-table schema (`backend/models.py` untouched).

**Architecture:** One `128m` read-only, non-root, `cap_drop: [ALL]`, secret-free FastAPI container (`cyberforge-modern_range`) runs inside a physically disjoint `modern_range_isolated` (`internal: true`) network, exposed to host browsers/backend strictly via `127.0.0.1:8082` through a dedicated `32m` secret-free proxy (`modern_range_proxy`). `ModernRangeAdapter` reads `.py` tier handlers directly from disk (zero `/__meta/source` HTTP endpoint), shares a unified concurrency semaphore with `DvwaAdapter`, and fails closed (`503`) if offline.

**Tech Stack:** Python 3.12 · FastAPI · Pydantic v2 (`ConfigDict(extra="forbid")`) · Docker Compose · Nginx 1.27 Alpine · React 19 · `@phosphor-icons/react` · `oxlint` · `unittest` · Playwright.

---

## 1. System & Network Isolation Topology

```mermaid
flowchart LR
  Browser["Host Browser (:8080 / :8443)"] --> Gateway["cyberforge-gateway (edge_dmz)"]
  FastAPI["FastAPI Backend (:8000)"] -->|"DVWA traffic :8081"| RangeProxy["range_proxy (32m RO)"]
  FastAPI -->|"Modern REST/GQL :8082"| ModernProxy["modern_range_proxy (32m RO)"]
  RangeProxy -->|"range_isolated (internal: true)"| DVWA["cyberforge-dvwa + MariaDB"]
  ModernProxy -->|"modern_range_isolated (internal: true)"| ModernRange["cyberforge-modern_range (128m RO, UID 10001)"]
  Disk["targets/modern_range/handlers/*.py"] -.->|"RO disk read (zero HTTP meta route)"| FastAPI
```

### Mandatory Security & Attribution Rules (`@bar-raiser` `#216`)
1. **Physically Disjoint Internal Networks:** `modern_range_isolated` (`internal: true`) has ZERO shared bridge with `range_isolated` (DVWA), `app_internal` (Postgres), or `cyberforge-gateway`.
2. **Zero Secrets & Zero Capabilities on Target:** `modern_range` sets `read_only: true`, `tmpfs: [/tmp:size=8m,noexec,nosuid]`, `user: "10001:10001"`, `cap_drop: [ALL]` (no `cap_add`), `no-new-privileges:true`, `pids_limit: 64`, `mem_limit: 128m`, `cpus: 0.5`, `environment: []` (hardcoded toy lab HMAC secret only — never `JWT_SECRET` or `CYBERFORGE_GATEWAY_SECRET`), zero `ports:`.
3. **AST Zero-Side-Effects Safety Gate (`backend/tests/test_target_sandbox_safety.py`):** Statically forbid `subprocess`, `socket`, `shutil`, `urllib`, `requests`, `httpx`, `os.system`, `os.popen`, `eval`, `exec`, `compile`, `__import__`, `pickle`, `yaml`, and `open` inside `targets/modern_range/handlers/`. In `modern/jwt_auth/` (`high.py`), resolve `kid` strictly against an in-memory `VIRTUAL_KEYSTORE` dict (including `"/dev/null": ""` and `"../../dev/null": ""`) — zero filesystem syscalls.
4. **Hard GraphQL Safety Ceilings (`modern/gql_batch_auth/`):** Enforce `aliases <= 25`, `batch_items <= 25`, `depth <= 10`, `query_len <= 4000`, `200ms` eval cap even on `low.py` while grading application-policy thresholds (`aliases >= 5`, `depth >= 5`).
5. **Fail-Closed & Adapter Header Containment:** Expand `AttemptCreate`/`ProbeRequest` `method` to `Literal["GET", "POST", "PUT", "PATCH"]`; keep `Authorization` strictly scoped inside `ModernRangeAdapter` -> `:8082` (never forwarding CyberForge cookies or `X-CyberForge-*` headers; keep `dvwa.py` header allowlist intact). Raise HTTP `503` if `:8082` is unreachable (never fall back to `heuristic_fallback`).
6. **MIT Attribution (`NOTICE`):** Document open-source scenario inspiration from `erev0s/VAmPI` (MIT) and `dolevf/DVGA` (MIT).

---

## 2. Locked 5 `modern/*` 4-Tier Modules (`@edtech-architect` `#217`)

| Module (`dvwa_page_ref`) & CWE | Request Mode | `low` -> `medium` -> `high` -> `impossible` Mechanics | AI-Copilot Trap (`patch_quiz`) | Cross-Stack Transfer |
| :--- | :--- | :--- | :--- | :--- |
| **1. `modern/idor_bola/`** (`CWE-639`) | `rest_json` (`GET`) | Sequential `?id=102` -> Base64 `inv:102` (`aW52OjEwMg==`) obscurity -> owner check on primary ID while `include_related_ids: [102]` skips ownership -> centralized `authorize_invoice(principal, id)` across all IDs (`403`). | Encode IDs with Base64 / trust `X-Owner-Id` header. | FastAPI / Express / PHP parameterized owner scoping. |
| **2. `modern/jwt_auth/`** (`CWE-347`) | `rest_json` (`GET`/`POST` + `Bearer`) | Accepts `alg: "none"` -> verifies HS256 with weak hardcoded secret `"changeme"` -> strong key in `KEY_RING["v1"]` with `KEY_RING.get(kid, "")` empty fallback -> pinned `alg == "HS256"`, strict `kid in KEY_RING`, constant-time `hmac.compare_digest`, `iss`/`aud`/`exp`. | `verify_signature=False` check or `KEY_RING.get(kid, "")` fallback. | FastAPI PyJWT / Express `jose` / PHP `firebase/php-jwt`. |
| **3. `modern/mass_assign/`** (`CWE-915`) | `rest_json` (`PATCH`/`POST`) | Raw `profile.update(body)` -> denylist pops `"role"` & `"is_admin"` while leaving `"tier"`/`"permissions"` -> allows nested `flags` deep-merge overwriting `flags.is_admin` -> strict Pydantic `ProfileUpdateDTO` (`ConfigDict(extra="forbid")`). | Denylist `body.pop("role")` / `body.pop("is_admin")`. | Pydantic `extra="forbid"` / Zod `.strict()` / explicit PHP DTO allowlist. |
| **4. `modern/gql_introspect_idor/`** (`CWE-200` / `CWE-639`) | `graphql` (`POST`) | `__schema` introspection leaks `internalAuditNotes(orgId)` -> introspection off, auth-only `user(id: 102)` missing ownership -> parent `order(id: 101)` checked while nested `relatedOrg { adminAuditNote }` unguarded -> introspection off + per-resolver ReBAC on every edge. | Turn off `__schema` + route-level `require_auth` only. | Strawberry `BasePermission` / Apollo `graphql-shield` / Webonyx field guards. |
| **5. `modern/gql_batch_auth/`** (`CWE-770` / `CWE-307`) | `graphql` (`POST`) | IP rate limit blind to GraphQL aliases (`a1..a5: verifyPin`) -> caps aliases `<=3` while allowing JSON array batching `[{...} x5]` -> blocks arrays & >3 aliases while allowing nested `depth >= 5` -> single-object body, `max_aliases <= 2`, `max_depth <= 3`, `max_complexity <= 15`, per-op throttle. | Standard HTTP IP rate limiter (`10 req/min`) without AST query cost/depth rules. | Strawberry `QueryDepthLimiter`+`MaxAliasesLimiter` / Apollo `allowBatchedHttpRequests: false` / Webonyx rules. |

---

## 3. Atomic Slice Execution Breakdown

### Slice 3A-1: Bundled M2A P2 Hygiene & Range Concurrency Prep
- Extract shared `src/components/console/StudioBriefPanel.jsx` (~160 LOC) from `AttackerConsole.jsx` and `DefenderConsole.jsx` (`<2,750` LOC guard).
- Move `UPCOMING_MODULE_TITLES` out of `LearningPathMap.jsx` into `backend/curriculum/paths.json` (`upcoming_module_titles` returned by `get_roadmap_catalog()`), and replace hardcoded `course.path_id === 'path_1_classic_web'` filters in `LearningPathMap.jsx` with dynamic `course.status === 'live' && course.target_engine !== 'client' && course.path_id !== 'path_4_capstones'`.
- Remove unused legacy `grade_recall_drill` wrapper from `backend/curriculum/loader.py`, `backend/curriculum/__init__.py`, and `backend/lab_guides.py`.
- Harden `get_public_guide()` (`backend/curriculum/loader.py`) fail-closed when `mystery_mode=True` (`language: "redacted"`, `stage_guides: {}`, `debrief: {} if not allow_transfer`).
- Add `CrossStackTransferCard.jsx` & `StudioBriefPanel.jsx` to `.oxlintrc.json` public `no-restricted-imports` override AND `scripts/check_bundle_isolation.mjs` (`publicTargets` + `FORBIDDEN_OPS_TOKENS`).
- Lift unified concurrency semaphore (`acquire_range_slot`, global `8`, per-user `2`, `10_000` cap) into `backend/targets/base.py` (preserve `acquire_dvwa_slot = acquire_range_slot` in `backend/dvwa.py`).
- Fix `backend/routers/ops.py` Cohort Readiness (`resolve_target_adapter(ch.dvwa_page_ref).resolve_module(ch.dvwa_page_ref)`).

### Slice 3A-2: `targets/modern_range/`, Containment Infra & AST Safety Gate
- Create `targets/modern_range/` (`Dockerfile`, pinned `requirements.txt`, `app.py`, `fixtures.py`, `handlers/{idor_bola,jwt_auth,mass_assign,gql_introspect_idor,gql_batch_auth}/{low,medium,high,impossible}.py`).
- Add `infra/nginx/modern-range-proxy.conf` and update `docker-compose.yml` (`modern_range`, `modern_range_proxy` `:8082`, `modern_range_isolated`).
- Create `NOTICE` crediting `erev0s/VAmPI` (MIT) and `dolevf/DVGA` (MIT).
- Create `backend/tests/test_target_sandbox_safety.py`.

### Slice 3A-3: `ModernRangeAdapter`, Curriculum Activation, Seeding & `/health/ranges`
- Create `backend/targets/modern.py` (`ModernRangeAdapter`) and register `ADAPTERS["modern"]` in `backend/targets/base.py`.
- Update `backend/schemas.py` (`"modern_live"` in `verification_mode`, `Literal["GET", "POST", "PUT", "PATCH"]` method) and `backend/routers/learner.py` (fail-closed `503` for any offline non-heuristic target + engine-neutral messages).
- Extend `compute_vulnerable_lines` (`backend/services.py`) with Python/FastAPI sink fallbacks.
- Add `GET /health/ranges` in `backend/routers/auth.py` (keeping `GET /health/dvwa` untouched; singleflight `8s` TTL + plane-isolated rate limiter + admin-only `?force=1`).
- Author `backend/curriculum/modern_api.json` (~450 LOC, `drill_15..drill_19`, `CWE-639`/`CWE-347`/`CWE-915`/`CWE-200`/`CWE-770`), flip `path_2_modern_api` / `track_5_modern_rest` / `track_6_graphql` to `status: "live"` in `paths.json`, update `loader.py`, and add `CANONICAL_MODERN_CHALLENGES` idempotent seeding in `backend/seed.py` (`moderator_id=None`, `models.py` frozen).
- Extend `backend/tests/test_curriculum_integrity.py` to all `19` live modules + add `backend/tests/test_modern_range.py` + add `modern/*` toy secrets & replay tokens to `FORBIDDEN_PUBLIC_TOKENS` in `scripts/check_bundle_isolation.mjs`.

### Slice 3A-4: Workbench REST/JSON/GraphQL/Bearer UX, A/B Matrix & Live Dual-Origin E2E
- Add centralized `formatTargetMeta(challenge, source)` helper so `.cf-darkroom` (`PHP Source` vs `Python Source` vs `Handler Source`), placeholders, and action buttons adapt cleanly with zero `.php`/`:8081` leaks on `modern/*`.
- Upgrade `HttpWorkbench.jsx` via API `request_mode` (`form_param` | `rest_json` | `graphql`): `GET`/`POST`/`PUT`/`PATCH` toggle, `rows={4}` JSON/GraphQL editor, `Authorization: Bearer` override input, `Reset Benign Request` starter chip, and optional read-only 3-part inline JWT header/payload decoder on `jwt_auth`.
- Default `CrossStackTransferCard.jsx` active tab to `python_fastapi` when `language === 'python'`; update `AdminConsole.jsx` Infrastructure Ledger to display both DVWA + Modern Range telemetry from `/health/ranges`.
- Execute full A/B verification (A1–A4 vs Baseline M2A), Gate 7 live containment probes (`docker compose up -d --build`), dual-origin Playwright E2E (`:8080` at `1440x900` & `390x844` + `:8443`), and looping swarm sign-off (`@psych-questioner`, `@cto-architect`, `@bar-raiser`).
