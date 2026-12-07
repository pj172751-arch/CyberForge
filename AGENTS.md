# CyberForge Agent Context & Architecture Guide

## 1. Project Overview
CyberForge is a dual-origin cybersecurity training and verification platform where students practice offensive and defensive workflows against DVWA inside Docker while moderators and admins operate from an isolated Ops plane.

## 2. Infrastructure Architecture
- **Public Plane**: Nginx (`http://localhost:8080`) / Vite dev (`:5173`), serving `dist/public` (`Attacker`, `Defender`, Landing, 3D Hub).
- **Ops Plane**: Nginx (`http://localhost:8443`) / Vite dev (`:5174`), serving `dist/ops` (`Moderator`, `Admin`).
- **Backend**: FastAPI (`http://localhost:8000`) split into `main.py`, `middleware.py`, `policy.py`, `routers/{auth,learner,ops}.py`, `targets/base.py`, `services.py`, `seed.py`, `security.py`, `dvwa.py`, `tutor_engine.py`, `schemas.py`.
- **Target Range**: DVWA (`vulnerables/web-dvwa`) + MariaDB 10.4 isolated on internal-only `range_isolated` (`internal: true`), exposed to host browsers strictly via `range_proxy` (`127.0.0.1:8081`).
- **Application DB**: PostgreSQL 16 on `app_internal` (`localhost:5433` -> `5432`, DB `cyberforge`).

## 3. Account Hierarchy & Frozen 8-Table Schema (`backend/models.py`)
`admin (1:N) -> moderator (1:N) -> attacker / defender / challenges`; `attacker + challenges -> attempts`; `defender + challenges -> defenses`; `challenges -> alerts`.
Core tables remain frozen at 8: `admin`, `moderator`, `attacker`, `defender`, `challenges`, `attempts`, `defenses`, `alerts`.

## 4. Verification Workflow
- **Attacker**: Sandbox HTTP probe -> CWE/sink comprehension -> payload execution via `TargetAdapter.verify_attack` -> `attempts` + `alerts` + spaced-repetition mastery.
- **Defender**: Multi-tier remediation (`low`/`medium`/`high`/`impossible`) verified by `TargetAdapter.verify_defense` replaying `reference_payload` + cohort payloads -> `defenses` + `alerts`.

## 5. Development, Swarm & 7-Gate Permanent Security Guard Charter
- Never edit `backend/models.py` without explicit approval; verify with `git diff --name-only backend/models.py`.
- **Never delete planning, roadmap, or concept/idea documents** (`docs/FORGE_01_COMPANION_CONCEPT.md`, `docs/phases.md`, `docs/PROJECT_MEMORY_HANDOFF.md`, future architecture/design specs); annotate as archived/superseded instead of deleting.
- **Mandatory `/swarm` Governance:** Engage `/swarm` on architecture, security, UX, and curriculum work, explicitly including **`@psych-questioner`** (3rd-person POV & harsh founder-style questioning) and **`@bar-raiser`** (adversarial security & quality gate). On resume after session resets, read [docs/PROJECT_MEMORY_HANDOFF.md](docs/PROJECT_MEMORY_HANDOFF.md) first.
- Do not stage/commit unless explicitly authorized by the user; always hash passwords with bcrypt.
- Enforce the **7 Permanent Gates**: (1) AST/route-auth reflection (`test_route_auth_audit.py`), (2) `npm run verify` (`ZERO_LEAKS_OK`), (3) edge Ops-block regex parity across Nginx & Vite, (4) `8`-table schema freeze, (5) static import plane isolation (`src/ops` & `opsApi` blocked in public/shared), (6) `py_compile` + zero unused imports/exports, (7) live dual-origin E2E + zero-egress `range_isolated` check before push.

## 6. Product Craft & Anti-AI-Slop Charter
Every UI change must satisfy [PRODUCT_CHARTER.md](PRODUCT_CHARTER.md), [PRODUCT.md](PRODUCT.md), and [DESIGN.md](DESIGN.md): Warm Archival Vellum (`#F3EFE6`) / Crisp Paper (`#FAF8F3`) / `.cf-darkroom` (`#0E1014`) + dark `#070709` 3D Hub; `Big Shoulders Display`, `Bricolage Grotesque`, `JetBrains Mono` (>=12px); zero `lucide-react`, emojis, dot-grids, neon beams, or mock data; single-frame desktop consoles with `8`-row `PaginationBar`; non-spoiler Socratic pedagogy across all 14 DVWA modules; 4-persona utility across Attacker, Defender, Moderator, and Admin.

## 7. Persona #5 — 7 Security Rings (Invariants)
1. **Transport & Edge**: Trusted gateway IP anti-spoof, strict CSP/frame/CORP/COOP/no-store headers, `DEBUG_OPENAPI=false`, `405` method-override block, rate-limited Nginx zones.
2. **Session & Auth**: HS256-only JWT with `plane` + `pwd_fp`, ephemeral dev secret fallback, plane-isolated `HttpOnly`/`SameSite=Lax` cookies, refresh reuse revocation, `dummy_verify_password`, `BoundedSemaphore(8)` bcrypt throttling.
3. **Triple CSRF**: `Sec-Fetch-Site` check, `Origin`/`Referer` allowlist, `X-CyberForge-CSRF` constant-time digest check.
4. **Policy Engine**: `policy.authorize` RBAC+ABAC+ReBAC+plane on every `/api/*` route, anti-IDOR `403`+strike, `reference_payload` redacted for learners.
5. **Input Hygiene**: `extra="forbid"`, SSRF-safe `validate_dvwa_page_ref`, `4000`-char payload cap, CRLF/NUL cookie/header rejection, `sanitize_csv_cell`.
6. **Abuse & Concurrency**: Plane/IP-isolated rate limits, `600s` IP strike jail (`429` + `Retry-After`), canary recon traps, bounded in-memory maps (`<=10k`), `8s` singleflight `/health/dvwa`, `score_earned=0` repeat solve cap.
7. **Range Isolation**: `app_internal` vs `range_isolated` (`internal: true`), `range_proxy` (`127.0.0.1:8081`), `cap_drop: [ALL]`, bounded DVWA responses, `error_id`-only `500` responses.
