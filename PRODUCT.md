# CyberForge Product Specification

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

CyberForge serves four distinct cybersecurity training and governance personas, strictly separated across authentication, cookie, bundle, and authorization boundaries:

1. **Attacker (Red Team Learner):** Students and self-taught practitioners mastering **Locate -> Predict -> Probe -> Patch** AppSec methodology across CyberForge's extensible `Paths -> Courses -> Modules` curriculum and **28 role-native courses** (`A00..A12` Attacker, `D00`/`D00B`/`D00C`/`D00D` Beginner Defense Academy V2 + `D01..D11` Defender) across **4 paths**. Today's live baseline covers **14 interactive micro-labs** (`L0.1`–`L0.4` shared + `D0.1`–`D0.10` Defender Academy drills) and **24 live verified range labs** (**14 Classic Web PHP modules** on DVWA `:8081` + **5 Modern REST & GraphQL API modules** on `cf-modern-range :8082` + **5 deterministic AI/RAG/MCP/SOC modules** on `cf-ai-range :8083`). Includes Blind Sink Locate (line diffs across `low`/`medium`/`high` or `v1`–`v4`), an interactive HTTP Request Workbench (method toggle, headers, cookies, multipart uploads, non-scoring `Probe`, JWT decoder on `jwt_auth`, Repeater history), the V2 interactive **Glass-Box AI X-Ray** (`GlassBoxTraceView`), the hardened **Hybrid RAG Socratic AI Tutor** (`Ask AI Tutor why this failed`), Socratic diagnostics, and Mastery Belts (`White -> Black`).
2. **Defender (Blue Team / SOC / Developer Learner):** Trainees learning root-cause remediation through a strict **3-Gate Mastery Flow** (`1. Blind Sink Locate` -> `2. Root-Cause Patch Audit Quiz` flagging AI-Copilot blacklist traps without answer spoilers -> `3. Multi-Tier + Live Cohort Exploit Replay` proving *why* naive `medium` / `v2` blocklists shatter before `impossible` / `v4` holds, with mandatory benign-traffic regression checks on AI labs), plus Cross-Stack Transfer (`PHP`/`Python`/`Node`) and the grounded **Hybrid RAG Socratic AI Tutor**.
3. **Moderator (Instructor / Range Operator):** Lab instructors operating on the isolated `:8443` **Ops Governance V2 / V2.1** console (`OpsSidebarShell`, modular 6-page workspace, Recharts telemetry) to author/calibrate multi-engine challenges, monitor Cohort Readiness & Medium-Blacklist Trap failures across cohorts (`/api/moderator/cohort-readiness`), triage security alerts, manage Attacker and Defender cohorts, and export DDE-safe CSV audit logs.
4. **Admin (Platform Owner):** Root operators on the isolated `:8443` **Ops Governance V2 / V2.1** console (modular 4-page workspace) governing Moderator accounts, monitoring PostgreSQL / FastAPI / 3-engine range health (`/health/ranges` covering `:8081`, `:8082`, and `:8083`), and overseeing identity distribution across the cyber range.

## Product Purpose

CyberForge bridges conceptual OWASP study and real-world vulnerability verification across an extensible multi-engine academy. Every lab submission executes (or replays) against isolated containerized targets (`127.0.0.1:8081` DVWA PHP + `127.0.0.1:8082` Python REST/GraphQL APIs + `127.0.0.1:8083` deterministic Glass-Box AI/RAG/MCP/SOC labs), exposes real HTTP wire traces, AI execution traces, and server-side source sinks, and enforces non-spoiler learning with server-graded remediation checks and anti-farming scoring.

## Positioning

Unlike static CTF platforms with mocked flag strings or unsafe exposed target containers, CyberForge pairs an **anti-AI-hardened 7-ring control plane** (blocking CSRF, IDOR, mass assignment, brute force, spoiler leakage, and recon probing against the platform itself) with **live dual-role Red vs. Blue verification** against real source handlers inside zero-egress Docker networks.

## Operating Context

- **Runtime & Origin Planes:** Dual split Vite micro-frontend builds served via Nginx edge gateway (`cyberforge-gateway`) — **Public Academy Portal (`http://localhost:8080`, `dist/public/`)** and **Isolated Ops Portal (`http://localhost:8443`, `dist/ops/`)** — backed by FastAPI (`http://localhost:8000` with `backend/policy.py` RBAC/ABAC/ReBAC), PostgreSQL 16 (`cyberforge` on `app_internal`), DVWA + MariaDB 10.4 (`127.0.0.1:8081` on `range_isolated`), `cf-modern-range` (`127.0.0.1:8082` on `modern_range_isolated`), and `cf-ai-range` (`127.0.0.1:8083` on `ai_range_isolated`) — **9 Docker containers total**.
- **Extensible Curriculum Architecture (`backend/curriculum/`):** `Paths -> Courses -> Modules` engine organized into **28 role-native courses** (`13` Attacker `A00..A12`, `15` Defender `D00`/`D00B`/`D00C`/`D00D` Beginner Defense Academy V2 + `D01..D11`) across **4 paths** with 3 Experience Lenses (`Starting from scratch`, `Know Web Basics`, `AI & AppSec Specialist`). Live baseline (`24` range labs + `14` interactive micro-labs) spans:
  - **Path 0 · Foundations (`course_0_foundations`):** `L0.1`–`L0.4` client-side wire, taint, blocklist, and diff micro-labs
  - **Path 1 · Classic Web (`dvwa :8081`, 14 modules):** Track I Injection (`sqli`, `sqli_blind`, `exec`), Track II Client-Side (`xss_r`, `xss_s`, `xss_d`, `csp`, `javascript`), Track III Auth & Workflow (`brute`, `weak_id`, `csrf`, `captcha`), Track IV Server & Files (`fi`, `upload`)
  - **Path 2 · Modern REST & GraphQL (`modern :8082`, 5 modules):** Track V Modern REST Auth (`idor_bola`, `jwt_auth`, `mass_assign`), Track VI GraphQL (`gql_introspect_idor`, `gql_batch_auth`)
  - **Path 3 · LLM, RAG & MCP (`ai :8083`, 5 modules — Live):** Track VII LLM & RAG (`prompt_inject`, `rag_poison`), Track VIII Agentic MCP (`mcp_tool_poison`, `agent_excessive_agency`, `ai_triage_evasion`)
- **Scoring & Verification Model:** Base points (`Easy = 50`, `Medium = 100`, `Hard = 250`) scaled by tier (`low = 1.0x`, `medium = 1.5x`, `high = 2.0x`), with transactional `.with_for_update()` locking (`score_earned = 0` on repeat solves/verifications).

## Capabilities and Constraints

- **Permanently Re-Frozen 8-Table Schema v2 (`backend/models.py`):** All relationships point upward (`admin` -> `moderator` -> `attacker` / `defender` / `challenges` -> `attempts` / `defenses` / `alerts`). M2B v3 added `age` (`CHECK 13..120`, nullable for legacy seeds), `accepted_terms_version`, and `accepted_terms_at` on `attacker`/`defender`, `target_security_level` on `attempts`, `_utc_now_naive()` defaults, and FK/query indexes, then permanently re-froze exact column sets via `test_frozen_8_table_schema_contract`. Raw `age` is visible only on the learner's own `/profile`; Admin `/api/admin/stats` exposes aggregated `age_brackets` only.
- **Anti-Spoiler & Non-Bypassable Mastery Enforcement:** Learner `/api/challenges` and `/api/tracks` responses redact `reference_payload=None`; `GET /api/challenges/{id}/source` redacts `sink_pattern` and `vulnerable_lines` until `POST /locate-sink` passes, unlocks hint tiers `2` and `3` only on `Sink Locate + Probe` or attempt thresholds (with zero literal exploit payloads), locks `source_impossible` and `cross_stack_fixes` until verified solve/remediation, and strips `correct_option_id` + spoiler rationales from `patch_quiz` choices. `POST /api/mentor/ask` enforces prompt-injection detection across question/diagnostic/history, PII/XML scrubbing, and a post-generation Spoiler Firewall.
- **Zero Public-Bundle Admin/Ops Leakage:** Public Vite bundle (`dist/public/`) excludes all Admin/Moderator views and `/api/moderator*`/`/api/admin*` client references; Nginx `:8080` and Vite `:5173` return edge `404`/`403` on Ops API prefixes.
- **Seven Defense-in-Depth Security Rings:**
  1. Edge & Transport headers (`CSP`, `X-Frame-Options: DENY`, `nosniff`, `Cache-Control: no-store` on **all `/api/*` responses** plus **Public & Ops SPA HTML fallbacks**), `DEBUG_OPENAPI=false`, `405` on method overrides.
  2. HS256-only JWTs (`plane` + `pwd_fp` binding), `HttpOnly` + `SameSite=Lax` path-scoped cookies (`remember_me` 7d vs session on Public; 12h cap on Ops), single-use refresh rotation with 5s RFC 9700 concurrency grace & family reuse revocation, 12-round bcrypt (`BoundedSemaphore(8)`), `10–72` byte password validation.
  3. Triple-layer CSRF (`Sec-Fetch-Site`, `Origin`/`Referer` allowlist, `hmac.compare_digest` double-submit token).
  4. Centralized policy engine (`backend/policy.py` RBAC + ABAC + ReBAC + plane) + cross-user IDOR strike enforcement (`403`).
  5. Strict Pydantic schemas (`ConfigDict(extra="forbid")`), SSRF-safe `validate_dvwa_page_ref` (`vulnerabilities|modern|ai`), `4000`-char payload cap, DDE-safe CSV cell sanitization.
  6. Plane-scoped rate limiting (`login_ip` / `login_cred` / Nginx `cf_pub_auth` & `cf_ops_auth`), rolling `600s` IP strike jail (`429`), canary `RECON_BLOCKED` traps (`404`), unified `acquire_range_slot` semaphores, and anti-farming locks.
  7. Isolated Docker networks (`app_internal`, `range_isolated`, `modern_range_isolated`, `ai_range_isolated` with `internal: true` on all 3 target networks), localhost-only bindings, `no-new-privileges:true`, `cap_drop: [ALL]`, resource caps, response size caps, and opaque `error_id` `500` responses.
- **Confirmed Planned / Post-Project-I Scope:** `M2B` Public `/` Editorial Landing Page is currently **in progress**; `M4` (`modern/ssrf_meta`, `modern/ssti_jinja`, RAG Socratic Mentor, `FORGE-01`, optional `--profile ollama`, and optional V2 Alembic schema expansion) is deferred post-Project-I and must not be fabricated as already live.

## Brand Commitments

- **Product Name & Identity:** **CyberForge** — authoritative cyber-range academy anchored on the **Split Aperture Hex** emblem (`src/components/ui/BrandMark.jsx`, `docs/BRAND_AND_DESIGN_SYSTEM.md`), Warm Archival Vellum (`#F3EFE6`) operational consoles, `.cf-darkroom` (`#0E1014`) code/X-Ray wells, and a `#070709` Three.js 3D Mission Hub.
- **Rules of Engagement:** Strictly local sandboxed target execution (`127.0.0.1:8081`, `127.0.0.1:8082`, `127.0.0.1:8083`); clear scope & ethics notice at authentication.

## Evidence on Hand

- Verified working FastAPI + PostgreSQL + DVWA + `cf-modern-range` + `cf-ai-range` + Nginx dual-gateway endpoints (`backend/main.py`, `backend/targets/{base,modern,ai_range,http_utils,slot_limiter}.py`, `backend/curriculum/loader.py`, `backend/tutor_engine.py`, `backend/policy.py`, `backend/security.py`).
- Verified `61/61` backend unit & security tests across `8` test files (`test_route_auth_audit.py`, `test_policy_gateway.py`, `test_pedagogy_engine.py`, `test_curriculum_integrity.py`, `test_target_sandbox_safety.py`, `test_modern_range.py`, `test_ai_range.py`, `test_ai_sandbox_safety.py`), `npm run verify` (`ZERO_LEAKS_OK`, `oxlint` `0/0`), `detect.mjs` (`[]`), `motion_check.mjs` (`0` hard `✗`), and dual-origin Playwright E2E across `1440×900` desktop and `390×844` mobile viewports.

## Product Principles

1. **Real Target Depth Over Mock Flag Checking:** Every payload and hardening check validates against actual containerized PHP/Python handlers and real source sinks.
2. **Guided Understanding Over Brute-Force Trial:** Enforce progressive hints, sink highlighting, and mandatory pre-replay patch quizzes so learners grasp root causes.
3. **Platform Invulnerability Alongside Vulnerable Labs:** Never weaken authentication, CSRF, RBAC, or host isolation while running deliberately vulnerable student targets.
4. **Zero Cognitive Clutter:** Favor single-frame desktop focus, explicit actions over hidden chrome, and honest feedback over decorative widgets.

## Accessibility & Inclusion

- Desktop `1440×900` single-frame layout with keyboard-accessible focus rings, `Ctrl+K` command navigation, `Escape`-dismissible drawers/modals, and `>=4.5:1` foreground contrast; responsive `<lg` (`390×844`) stacking with zero horizontal overflow.
- Minimum `12px` text floor (`text-xs` or larger everywhere) and full `prefers-reduced-motion: reduce` support across motion and kinetic typography primitives.
