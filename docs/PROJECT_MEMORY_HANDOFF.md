# CyberForge — Master Project Memory & Continuity Handoff (`HEAD: 693b9bb` -> Milestone 3A Verified)

> **Purpose of This File:** Complete, self-contained engineering memory so the founder and future sessions can resume immediately with zero lost architectural context, zero lost product ideas, exact verification telemetry, and detailed blueprints through **Milestone 4**.  
> **Updated:** `2026-12-08 21:57 IST` | **M1 (`b8a410b`) & M2A (`693b9bb`) Committed · M3A (`cf-modern-range :8082` + M2A P2 Follow-Ups) Status:** **100% Complete — All 7 Gates, Container Containment, Concurrency, Live Dual-Origin E2E & Unanimous Swarm Sign-Off (`#226`, `#227`, `#230`) Verified**  
> **Working Tree State:** Verified **Milestone 3A** changes in the working tree awaiting explicit founder commit/push authorization before proceeding to **Milestone 3B** (`cf-ai-range :8083`) and **Milestone 2B** (Public `/` Landing Page).

---

## Executive Snapshot at Milestone 1 Completion

| Dimension | Exact Current State (`2026-12-08`) |
| :--- | :--- |
| **Database Schema (`backend/models.py`)** | **Strictly Frozen at 8 Tables** (`git diff --name-only backend/models.py` = empty `''`, `126` LOC): `admin`, `moderator`, `attacker`, `defender`, `challenges`, `attempts`, `defenses`, `alerts` |
| **Milestone 1 Progress** | **100% Complete** — Slices 1A–1D, E2E post-fix patches (`seed.py` canonical `moderator_id=None`, `CommandDeckShell.jsx` `grid` mobile nav, `App.jsx` `.dev` placeholder), `#179` Bar-Raiser P1s (cross-moderator alert PII filter + shared-NAT `/health/*` isolation), `#178` CTO Ponytail trims, live Docker zero-egress Gate 7, and dual-origin Playwright E2E (`:8080` `1440x900` & `390x844` + `:8443`) all verified GREEN. |
| **Docker & Live Stack** | All 5 containers `Up` (`app_db` healthy, `dvwa_db`, `dvwa` zero host ports on `cyberforge_range_isolated` `Internal=true`, `range_proxy` read-only `cap_drop:[ALL]` `:8081`, `gateway` `:8080`/`:8443` with split `cf_pub_auth`/`cf_ops_auth`/`cf_pub_health`/`cf_ops_health`) + FastAPI `:8000` live. |
| **Restored Concept Docs** | `docs/FORGE_01_COMPANION_CONCEPT.md` (`91` LOC) recovered verbatim; `docs/phases.md` (`25` LOC) restored verbatim from git `HEAD`. |
| **Swarm Sign-Off (`#177`–`#182`)** | Unanimous approval: `@psych-questioner` `[psych-pass]` (`#177`), `@cto-architect` `[cto-ship-approved]` / `'Lean already. Ship.'` (`#181`), `@bar-raiser` `[bar-raised-pass]` (`#182`). |

---

## 1. Immediate Resume Playbook (When Docker Desktop & Credits Return)

Follow these exact steps at the start of the next session before touching new feature code:

### Step 1.1 — Load Context Cleanly
1. Read `AGENTS.md` (`38` LOC), `CLAUDE.md` (`16` LOC), `docs/PROJECT_MEMORY_HANDOFF.md` (this file), and check `git status --short`.
2. Re-engage the existing `/swarm` (`@psych-questioner`, `@bar-raiser`, `@cto-architect`, `@edtech-architect`) or refresh waiting workers cleanly before Milestone 2+ design discussions.

### Step 1.2 — Start Docker & Verify Milestone 1 Live Gate (Gate 7)
1. Start **Docker Desktop** on Windows and wait until `docker ps` succeeds.
2. Bring up the full isolated stack (`app_db`, `dvwa_db`, `dvwa`, `range_proxy`, `gateway` — ensure `.env` defines non-empty `CYBERFORGE_PUBLIC_PLANE_SIG` and `CYBERFORGE_OPS_PLANE_SIG` matching FastAPI):
   ```powershell
   docker compose up -d --remove-orphans
   docker compose ps
   ```
3. Verify DVWA zero-egress containment (`range_isolated: internal: true` via secret-free `range_proxy` `:8081`):
   ```powershell
   # MUST FAIL / TIME OUT (proves command injection cannot exfiltrate to internet/LAN):
   docker exec cyberforge-dvwa curl -sI -m 3 https://1.1.1.1
   # MUST SUCCEED (proves FastAPI and browser can still reach DVWA via range_proxy):
   Invoke-WebRequest -Uri "http://127.0.0.1:8081/login.php" -TimeoutSec 5 | Select-Object StatusCode
   ```
4. Re-verify `.\.venv\Scripts\python.exe -m unittest discover -s backend/tests -v` (`16/16 OK`), `npm run verify` (`ZERO_LEAKS_OK`), and `git diff --name-only backend/models.py` (empty).
5. Start FastAPI backend cleanly on `:8000`:
   ```powershell
   .\.venv\Scripts\python.exe -m uvicorn backend.main:app --host 0.0.0.0 --port 8000
   ```
6. Run live dual-origin Playwright E2E across **Public Origin (`http://127.0.0.1:8080`)** (`1440x900` desktop + `390x844` mobile) and **Ops Origin (`http://127.0.0.1:8443`)**:
   - Verify `/` redirects / renders cleanly, `/login` & `/signup`, `/home` 3D Mission Hub (`FallingPhysics` & `RoleLandingPage`), `/ops` blocked on `:8080`.
   - Verify Attacker flow (Sink Locate -> `HttpWorkbench` probe -> Mystery Mode CWE classify -> `sqli`/`xss_r`/`exec` live DVWA verification -> `429` amber banner preserves payload).
   - Verify Defender flow (PHP Source Inspector -> DVWA security tier hardening `low` -> `impossible` -> replay battery -> zero `RECON` filter chip -> realistic SOC anonymized alert copy).
   - Verify Ops `:8443` Admin (`/health/dvwa` cached age badge + `?force=1` bypass, moderator CRUD) & Moderator (challenge CRUD, activity feed, `/api/reports/export` CSV download, logout confirmation).
7. Update `docs/qa/MANUAL_QA_CHECKLIST.md` / walkthrough evidence, then commit & push Milestone 1 (remember: **never** stage `.env` or scratch files!).

### Step 1.3 — Decide `/grill-me` Strategic Questions & Launch Milestone 2
Once Milestone 1 is committed & pushed, ask/confirm the founder's Milestone 2 choices (Section 9) via `/swarm` (`@psych-questioner`, `@edtech-architect`, `@cto-architect`, `@bar-raiser`), then execute Milestone 2 (Public Landing `/` + Behavioral Learning Loops).

---

## 2. Permanent Founder Rules, Anti-Slop Charter & Mandatory `/swarm` Protocol

These constraints are binding across all future sessions and are now codified in `AGENTS.md`:

1. **NEVER Delete Concept, Planning, or Idea Documentation:**
   - Do **not** delete files like `docs/FORGE_01_COMPANION_CONCEPT.md`, `docs/phases.md`, `docs/PROJECT_MEMORY_HANDOFF.md`, future specs, or architectural brainstorms even if superseded or deferred.
   - If a document reflects an older milestone (such as `docs/phases.md`), keep it intact or add an explicit status banner pointing to the current spec—never destroy unpushed ideation!
   - *Historical Note:* During M1 Ponytail cleanup (`#169`), `docs/phases.md` and `docs/FORGE_01_COMPANION_CONCEPT.md` were briefly deleted to reduce stale context noise. Following the founder's immediate correction (`2026-12-06`), `docs/FORGE_01_COMPANION_CONCEPT.md` (`91` lines / `9,146` bytes — covering the `FORGE-01` rail-bound ink-line companion AND future **Bespoke Moderator "Range Director" + Admin "Root Governance" Hubs**) was recovered 100% verbatim from transcript logs (`line 2635`), and `docs/phases.md` (`25` lines) was restored verbatim from `git HEAD`.
2. **Mandatory `/swarm` Multi-Agent Governance + Harsh 3rd-Person Critique:**
   - Always use `/swarm` for non-trivial architecture, UX, pedagogy, and security milestones.
   - **Mandatory Critics in Every Loop:**
     - **`@psych-questioner`** (Thinking model — must act from an honest, skeptical 3rd-person user/founder/beginner POV and ask blunt, uncomfortable questions about bloat, confusion, trust traps, blame misattribution, and superficial gimmicks).
     - **`@bar-raiser`** (High-thinking adversarial security engineer & code reviewer — tries to break CyberForge like an ethical hacker, enforces the 7 Security Rings + 7 Permanent Gates, blocks weak workarounds).
     - **`@cto-architect`** (Principal systems architect — guards modularity, Ponytail simplicity, strangler-fig migrations, ADRs, and multi-target boundaries).
     - **`@edtech-architect`** (Cybersecurity curriculum & landing funnel strategist — benchmarks TryHackMe/PortSwigger, guards learning transfer and zero-spoiler pedagogy).
3. **Frozen 8-Table Schema (`backend/models.py`) for Sem-5 Project-I:**
   - Do **not** alter columns, foreign keys, or add new tables to `backend/models.py` without explicit founder sign-off. All Milestone 1 features (and even M3 Tier A multi-target `modern/<module>/` labs) operate strictly within the 8 tables: `admin`, `moderator`, `attacker`, `defender`, `challenges`, `attempts`, `defenses`, `alerts`.
4. **Product Craft & Anti-AI-Slop Charter (`PRODUCT_CHARTER.md`, `PRODUCT.md`, `DESIGN.md`):**
   - **Aesthetic:** Warm Archival Vellum (`#F3EFE6`), Crisp Paper (`#FAF8F3`), Archival Buff (`#EAE4D7`), Carbon Ink (`#111317` / `#4B5260`), `.cf-darkroom` (`#0E1014` / `#ECEFF4`) code wells, `1px` crisp structural borders, plus `#070709` Three.js 3D Mission Hub at `/home`.
   - **Typography:** `Big Shoulders Display` (display), `Bricolage Grotesque` (body/UI), `JetBrains Mono` (`>= 12px`, `tabular-nums`, zero squint text `text-[9px]`–`text-[11px]`).
   - **Banned Slop:** Zero `lucide-react` (strictly `@phosphor-icons/react`), zero emojis, zero dot-grid backgrounds, zero spinning conic neon beams, zero gradient display text, zero uppercase mini-kickers above headings, zero mock data, zero `>1px` card border stripes.
   - **Desktop Viewport Budget:** Single-frame `lg:h-[100dvh] lg:overflow-hidden` consoles with `8`-row `PaginationBar` pagination on desktop; verified at `1440x900` and `390x844`.
5. **Ponytail Discipline (`full` Mode):**
   - Delete dead code cleanly, consolidate true duplicates, extract interfaces ONLY when a second real consumer or hard security boundary requires it, and always mark intentional capacity ceilings with `ponytail:` comments rather than over-engineering premature microservices/Redis/Kubernetes/Redux.

### Current Active Swarm Roster & Conversation IDs
- Swarm Title: `"CyberForge CTO Architecture, Curriculum & Landing Strategy"` (Board Head: `#174`)
  - `cto-architect` (`d884e459-a0f7-4d55-af20-df776cb4f45d`) — Read-only CTO Architecture & Ponytail Audits (`#163`, `#165`, `#169`)
  - `edtech-architect` (`dc7d7aa1-3c0d-4ff3-9933-dd3cc2c994eb`) — Curriculum, Multi-Target & Landing Blueprint (`#162`)
  - `psych-questioner` (`0ada1e2a-5ede-410f-9cd6-e0eeac311726`) — Behavioral Psych, 3rd-Person UX Critic & M1 Conditions (`#161`, `#170`)
  - `bar-raiser` (`599f5de6-e3cd-41f3-b53d-e7ee907d8202`) — Adversarial Ethical Hacker, Security Guard & Plan Gate (`#164`, `#168`)
  - `monitor` (`b369242e-ae38-4727-bef9-ce4870c79468`) — Deadlock watchdog (`#171`)
- *(Note on Quota at Pause: `gemini-4-hydrogen-high` hit ~1% remaining and `gemini-4-neon-*` / third-party swarm worker models hit `429 RESOURCE_EXHAUSTED` during `#173`/`#174`, so the planning model directly executed the `@bar-raiser` code/security review in-session and caught 2 real P1 cross-plane NAT bugs before pausing.)*

---

## 3. Complete Chronological Engineering Ledger Since Last Git Push (`549b912`)

Between commit `549b912` and this pause, **four major engineering waves** were built and tested in the working tree:

### Wave A — Enterprise Dual-Origin Zero-Trust Routing & Policy Engine
Transforms CyberForge from a single-origin React SPA into a dual-origin architecture modeled on production high-security SaaS separation:
1. **Separate Build Artifacts & Ports:**
   - **Public Plane (`:8080` Nginx / `:5173` Vite dev):** Built by `vite.config.js` from `index.html` + `src/main.jsx` -> `dist/public`. Exposes landing/redirect, `/login`, `/signup`, `/home` (Three.js 3D Mission Hub), `/attacker/*`, `/defender/*`, and account/settings views.
   - **Ops Governance Plane (`:8443` Nginx / `:5174` Vite dev):** Built by `vite.config.ops.js` from `ops.html` -> `dist/ops` (`closeBundle()` renames `ops.html` -> `index.html`). Exposes `OpsApp.jsx` (`src/ops/main.jsx`), `ModeratorConsole`, and `AdminConsole` exclusively.
   - Nginx (`infra/nginx/gateway.conf.template`) and Vite (`vite.config.js`) both block Ops API prefixes `^/api/(admin|moderators?|attackers|defenders|activity|reports)(/|$)` directly on the Public plane (`404`/`403`).
2. **BFF Edge Gateway Plane Assertion (`CYBERFORGE_PUBLIC_PLANE_SIG` / `CYBERFORGE_OPS_PLANE_SIG`):**
   - Nginx injects `X-CyberForge-Plane: public|ops` + HMAC gateway signature headers; FastAPI checks `resolve_request_plane(request)` (`backend/security.py`) with trusted gateway IP verification so spoofed headers from untrusted clients cannot forge Ops plane access.
3. **Plane-Namespaced Auth, Cookies & Open-Redirect Defense:**
   - Separate cookies per plane: `cyberforge_pub_access`, `cyberforge_pub_refresh`, `cyberforge_pub_csrf` vs `cyberforge_ops_access`, `cyberforge_ops_refresh`, `cyberforge_ops_csrf`.
   - JWT tokens carry `plane` (`"public"` | `"ops"`) and `pwd_fp` (password hash fingerprint so password changes invalidate existing tokens).
   - Refresh token rotation tracks `family_id` and revokes entire token families on reuse.
   - `src/utils/publicRoutes.js` & `src/utils/opsRoutes.js` validate `next` redirect paths (`sanitizePublicNextPath`, `sanitizeOpsNextPath`) to block open redirects and cross-plane route leaks; `src/components/ui/RouteFeedback.jsx` renders crisp non-spoiler plane-blocked feedback.
4. **Centralized Policy Engine (`backend/policy.py`, `268` LOC):**
   - `policy.authorize(principal, action, request, resource=...)` enforces **RBAC + ABAC + ReBAC + plane isolation** across all `/api/*` endpoints (actions include `ADMIN_STATS_READ`, `MODERATOR_*`, `ATTACKER_*`, `DEFENDER_*`, `CHALLENGE_*`, `ATTEMPT_*`, `DEFENSE_*`, `ACTIVITY_*`, `ALERT_READ`, `MASTERY_*`), plus `record_governance_audit(...)` writing persistent `GOVERNANCE_AUDIT` alerts for Ops actions.

### Wave B — Option B Interactive Pedagogy Engine Across All 14 DVWA Modules
Replaced shallow form-matching with deep source-grounded security mastery across all 14 DVWA vulnerability modules (`sqli`, `sqli_blind`, `xss_r`, `xss_s`, `xss_d`, `fi`, `exec`, `upload`, `weak_id`, `csrf`, `brute`, `csp`, `captcha`, `javascript`):
1. **Rich Module Guides & Tracks (`backend/lab_guides.py`, `1,297` LOC):**
   - Organized into 4 OWASP-aligned Tracks (`/api/tracks`): Track I Injection Mastery, Track II Client-Side & XSS, Track III Identity & Workflow Abuse, Track IV Server Boundaries & Hardening.
   - Each module defines `incident_brief`, `owasp_category`, `cwe_id`, `cwe_label`, `sink_pattern`, 3-tier non-spoiler Socratic hints (`unlocked_hint_tier` `1..3`), `stage_guides` (`low`/`medium`/`high`/`impossible`), `patch_quiz`, and post-solve `debrief` + `ai_copilot_note` / `ai_copilot_trap`.
2. **Backend Pedagogy & Spacing Engine (`backend/tutor_engine.py`, `410` LOC):**
   - **Blind Sink Locate (`POST /api/challenges/{id}/locate-sink`):** Learners must click the vulnerable PHP sink line in `view_source.php` before full sink metadata unlocks (or solve directly).
   - **HTTP Sandbox Probe (`POST /api/challenges/{id}/probe`):** Interactive request workbench with CRLF header/cookie guards and real DVWA execution (`dvwa.py` `_build_wire_trace`).
   - **Mystery Mode CWE Classification (`POST /api/challenges/{id}/classify-mystery`):** Hides module name, hints, and stage guides until the learner identifies the CWE class from source/behavior.
   - **Tier Diffs (`compute_tier_diffs`):** Exact line-level unified diffs comparing `low -> medium -> high -> impossible` PHP handlers (`impossible` redacted until learner proves a solve/verified defense).
   - **Diagnostic Tutor (`diagnose_attempt` / `diagnose_defense`):** Explains *why* a payload/patch failed at the active DVWA tier without handing over final exploit strings.
   - **Spaced Mastery Profile & Recall Check (`GET /api/mastery`, `POST /api/mastery/recall-check`):** Computes module coverage, mystery accuracy, defense depth, and serves safe-vs-vulnerable code identification drills.
   - **Multi-Tier Defense Replay (`backend/dvwa.py`, `1,645` LOC):** Replays both `reference_payload` AND cohort attacker payloads across DVWA `low`/`medium`/`high`/`impossible` tiers so weak `medium` blacklists reliably fail and force learners toward root-cause `impossible` fixes.
3. **Frontend Studio Components:**
   - `HttpWorkbench.jsx` (`352` LOC): Raw HTTP method/param/header/cookie/body request composer & wire-trace inspector inside `AttackerConsole.jsx`.
   - `OnboardingDojoModal.jsx` (`146` LOC) & `RecallDrillModal.jsx` (`172` LOC).
   - `ModeratorConsole.jsx` Cohort Readiness Matrix (`/api/moderator/cohort-readiness`) highlighting Red-vs-Blue cohort gaps and `medium` blacklist failures.

### Wave C — Multi-Agent Deep Architecture, EdTech, Psych & Security Audits (`#158`–`#172`)
Before writing Milestone 1 code, all 4 specialist agents inspected the codebase read-only and cross-examined each other (`#161`–`#172`):
- **6 High/Medium Security Loopholes Discovered (`@bar-raiser` `#164`):** Open DVWA outbound egress on `range_isolated`, cross-plane `login_cred` lockout DoS + weight-2 admin oracle, uncached/unthrottled `/health/dvwa` blocking amplification DoS, DVWA semaphore double-dip (`probe:id` vs `attacker:id`) + `xss_s` table race + unbounded upload filenames, unbounded in-memory dict growth (`_rate_buckets`, `_ip_strikes`, `_jailed_ips`, `_revoked_jtis`, `_refresh_families`, `_USER_DVWA_SEMS`, `_LOCATED_SINKS`/`_MYSTERY_CLASSIFIED`), and public-plane cohort ReBAC asymmetry + sterile alert exposure.
- **Plus Logout CSRF Deadlock:** Found when cookie cleanup or missing CSRF token caused `POST /api/auth/logout` `403`, leaving `HttpOnly` sessions alive on shared lab PCs.
- **Psych Conditions (`@psych-questioner` `#170`):** Split non-accusatory `429` busy copy + preserve textarea payloads + amber warning banner (instead of red blame error), Admin `/health/dvwa` `?force=1` + cached age badge, remove dead `RECON` filter chip in `DefenderConsole.jsx`, realistic SOC phrasing for anonymized Defender alerts (no broken `[REDACTED]`), `logoutUser()` CSRF resync retry + shared-PC warning banner, and keep `/home` 3D Hub (`lenis`, `AttackerParticles`, `DefenderParticles`, `spells.jsx`) untouched in M1.
- **Ponytail Audit Calibration (`#168`, `#169`):** Caught critical false positives where automated unused-export detection flagged active internal security helpers (`ACTIVE_PLANE`, `purgeLegacyStorage`, `PUBLIC_ROLE_MANIFEST`, `OPS_ROLE_MANIFEST`, `*TabFromPath`) — strictly un-exported ONLY without deleting function bodies!

### Wave D — Milestone 1 Implementation (Slices 1A–1D) & Direct Bar-Raiser Review
Executed cleanly and verified offline (`backend/models.py` zero diff):
1. **Slice 1A — Deterministic Security Gates:**
   - `backend/tests/helpers.py` (`87` LOC): Shared SQLite test engine + plane headers + security state reset helpers.
   - `backend/tests/test_route_auth_audit.py` (`196` LOC): **Gate 1** — reflects every route on `app`, enforces `get_current_user` + `policy.authorize` guard on non-public routes, enforces Nginx/Vite Ops-block regex parity, enforces 8-table frozen schema contract, tests fail-closed public rejection of all 19 Ops specs.
   - `scripts/check_bundle_isolation.mjs` (`155` LOC) & `package.json` (`check:bundles`, `verify`): **Gate 2** — scans `dist/public` & `dist/ops` for forbidden Ops/3D/spoiler tokens (`<500 KB` chunk cap), verifies Nginx vs Vite Ops regex parity, and runs static import firewall scan across public & shared source trees.
2. **Slice 1B — All 7 Security Fixes, 5 Psych Conditions & Initial Ponytail Cuts:**
   - `docker-compose.yml` + `infra/nginx/range-proxy.conf`: Set `range_isolated: { driver: bridge, internal: true }`, stripped host ports from `dvwa` + added `cap_drop: [ALL]` + minimal `cap_add: [CHOWN, DAC_OVERRIDE, NET_BIND_SERVICE, NET_RAW, SETGID, SETUID]`, added secret-free read-only `range_proxy` (`nginx:1.27-alpine`, `127.0.0.1:8081:8081`, `edge_dmz` <-> `range_isolated` only).
   - `infra/nginx/gateway.conf.template`: Added `client_max_body_size 64k`, `cf_health` (`10r/s`), plus later split into `cf_pub_auth` (`5r/s`) & `cf_ops_auth` (`5r/s`).
   - `backend/dvwa.py`: Added `8s` TTL singleflight `check_dvwa_health(force=...)`, `clear_dvwa_health_cache`, split 429 messages (`"Another lab run is still finishing on your account..."` vs `"Lab range is busy with other trainees — your run was not scored. Retry in ~3s."`) + `Retry-After: 3`, `_MAX_DVWA_SEM_ENTRIES = 10_000`, `_XSS_S_LOCK` serialization, `_bound_upload_storage_name` fixed probe filenames.
   - `backend/security.py`: Bounded `_rate_buckets`, `_ip_strikes`, `_jailed_ips`, `_revoked_jtis`, `_refresh_families` at `_MAX_IN_MEMORY_ENTRIES = 10_000` with expiry pruning; deleted dead `get_cors_origins` & `require_roles`.
   - `backend/tutor_engine.py`: Added `_MAX_PEDAGOGY_ENTRIES = 10_000` + `purge_challenge_pedagogy` / `purge_user_pedagogy` called on deletions in `routers/ops.py` & `routers/auth.py`.
   - `backend/schemas.py`: Tightened `_DVWA_PAGE_REF_RE` to `(?:vulnerabilities|modern)/[a-z0-9_]+/(?:\?[a-z0-9_=&%-]*)?`, added `cached` + `cache_age_seconds` on `DvwaHealthResponse`, deleted dead `AccountCreate`.
   - `backend/services.py`: Scoped learner challenges/tracks via `scope_challenges_for_actor` & `assert_cohort_challenge_access` (ReBAC), projected Defender alerts via `format_defender_alert_message` into realistic non-spoiler SOC copy without usernames, deleted `"1'='1"` / `"<script>"` wildcard catch-all fallback in `evaluate_attempt_payload`.
   - `backend/tests/test_policy_gateway.py`: Added `test_milestone_1_seven_security_fixes` verifying all 7 fixes empirically.
   - Frontend: Un-exported (did NOT delete) internal route/CSRF/storage helpers in `publicRoutes.js`, `opsRoutes.js`, `authStorage.js`; deleted dead `defaultConsoleRouteForPublicRole` & `vite.config.ops.js` dead `motion-vendor`; upgraded `logoutUser()` with 1 `/api/auth/me` CSRF resync retry + `logout_unconfirmed` shared-PC warning in `App.jsx`/`OpsApp.jsx`; added Admin `?force=1` + cached age badge in `AdminConsole.jsx`; added amber `429` warning + payload preservation in `AttackerConsole.jsx`, `HttpWorkbench.jsx`, `DefenderConsole.jsx`; removed dead `RECON` filter chip/copy in `DefenderConsole.jsx`.
3. **Slice 1C — Backend Strangler-Fig Extraction + Frontend Plane Firewall:**
   - **Backend:** Slimmed `backend/main.py` from `2,686` code lines (`2,981` raw) to **`58` LOC**! Extracted `backend/middleware.py` (`347` LOC), `backend/seed.py` (`164` LOC), `backend/services.py` (`284` LOC), `backend/targets/base.py` (`130` LOC `TargetAdapter`/`DvwaAdapter`/`resolve_target_adapter`), `backend/routers/auth.py` (`467` LOC), `backend/routers/learner.py` (`983` LOC), and `backend/routers/ops.py` (`920` LOC), preserving `resolve_main_callable` test-patch compatibility.
   - **Frontend API Split:** Deleted `src/utils/api.js` and replaced it across all 11 importers with:
     - `src/shared/api/client.js` (`260` LOC — zero Ops URLs, internal `ACTIVE_PLANE`)
     - `src/public/api/learnerApi.js` (`37` LOC)
     - `src/ops/api/opsApi.js` (`75` LOC — `/api/reports/export` lives strictly here)
   - **Frontend Formatter Consolidation:** Created `src/shared/utils/formatters.js` (`52` LOC — `utf8ByteLength`, `formatUtcTimestamp`, `formatShortDate`, `formatUtcTimeShort`, `getInitials`, `formatDvwaUrl`, `getDifficultyVariant`), eliminating 16+ duplicate helper definitions across 6 console files.
   - **Plane Import Firewall:** Configured `.oxlintrc.json` `no-restricted-imports` overrides + `scripts/check_bundle_isolation.mjs::checkStaticPlaneImports()` forbidding public-plane files and `src/shared/*` from importing Ops modules.
4. **Slice 1D — Governance & Documentation Hygiene:**
   - Updated `docs/architecture.md`, `CLAUDE.md`, and `AGENTS.md` (`38` LOC).
   - Added `docs/adr/ADR-001-dual-plane-and-schema-freeze.md`, `backend/targets/CONTRACT.md`, `src/ops/CONTRACT.md`, and `docs/qa/MANUAL_QA_CHECKLIST.md`.
   - Restored `docs/FORGE_01_COMPANION_CONCEPT.md` & `docs/phases.md` verbatim per founder preservation directive.
5. **Direct Bar-Raiser Final Review & 2 Shared-NAT Cross-Plane Fixes:**
   - Caught & fixed `backend/routers/auth.py:96` (`check_rate_limit("login_ip", ip, ...)` -> `f"{plane}:{ip}"`) so 10+ bad public logins behind a classroom NAT IP cannot lock out Ops `:8443` Admins/Moderators.
   - Caught & fixed `infra/nginx/gateway.conf.template` shared `cf_auth` Nginx rate-limit zone -> split into `cf_pub_auth` (`:8080`) & `cf_ops_auth` (`:8443`).
   - Verified with an upgraded **12x public-failure shared-NAT Probe B1**: public returned `429`, while Ops Admin returned **`200`**!

### Baseline (A) vs. Post-M1 (B) Measured A/B Comparison

| Metric | Baseline (A) | Post-M1 (B) — Verified | Improvement / Status |
| :--- | :--- | :--- | :--- |
| `backend/main.py` size | `2,686` code LOC (`2,981` raw) | **`58` LOC** (`main.py` shell only) | **-98.0% LOC**, clean 3-router Strangler-Fig |
| Backend Unit & Security Suite | `11` tests (`18.99s`) | **`16/16 OK`** (`25.82s` latest run) | **+5** permanent gate/fix tests, 0 failures |
| Shared-NAT Cross-Plane Lockout DoS | `BASELINE_A1_CROSS_PLANE_ADMIN_STATUS=429` | **`POST_M1_B1_12X_CROSS_PLANE_ADMIN_STATUS=200`** (even after **12** failed public hits -> `429` public / `200` Ops) | **Fixed** (both `login_cred` & `login_ip` + Nginx `cf_pub_auth`/`cf_ops_auth`) |
| 40-Concurrent `/health/dvwa` Burst | `40` upstream hits (`wall=375.1ms`, `p95=176.5ms`) | **`1` upstream hit**, `39` cached (`statuses={200}`, `wall=655.1ms`, `p95=368.5ms` w/ 30ms mock) | **-97.5% upstream DVWA load** (pool starvation eliminated) |
| Frontend Build & Bundle Isolation | `dist/public` `17` files `1651.0 KB` / `dist/ops` `8` files `615.7 KB` / `oxlint` `0/0` (no bundle/import firewall) | **`ZERO_LEAKS_OK`** (`dist/public` `17` files `1651.9 KB`, `dist/ops` `8` files `616.3 KB`, `oxlint` `0/0` on `38` files / `105` rules) | Static import firewall + post-build token/size gate active |
| Impeccable Slop Detector | Not automated in M1 gate | **`detect.mjs --json src` = `[]`** (`EXIT=0`) | Zero banned slop patterns |
| Dead Code & Import Hygiene | Unused imports/exports + `"1'='1"` fallback | **0 unused backend imports/non-route defs, 0 unused JS exports (`[]`)** | Clean AST & regex scan |
| Schema Freeze (`backend/models.py`) | `8` core tables | **`MODELS_DIFF=''`** (`126` LOC, zero edits) | 100% preserved |
| Live Container E2E & Zero-Egress | Stopped Docker Desktop | **Pending Docker Desktop** | **Gate 7 next on resume** |

---

## 4. Complete Live Route Catalog & Repository File Inventory

### 4.1 Live FastAPI Endpoints (Observed via App Introspection — 42 Total)

- **Health & Auth Router (`backend/routers/auth.py` — 10 endpoints):**
  - `GET /health` -> `health_check`
  - `GET /health/db` -> `health_db_check`
  - `GET /health/dvwa` -> `health_dvwa_check` (`?force=1` Admin Ops-only cache bypass; 8s singleflight TTL)
  - `POST /api/auth/login` -> `login` (plane-isolated `login_ip` & `login_cred`, `dummy_verify_password`, `BffLoginResponse`)
  - `POST /api/auth/register` -> `register` (public plane only, `403` on Ops plane)
  - `GET /api/auth/me` -> `get_me` (hydrates session + rotates/resyncs CSRF token)
  - `POST /api/auth/refresh` -> `refresh_session` (single-use rotation + family reuse revocation)
  - `POST /api/auth/logout` -> `logout` (revokes JTI + family, clears plane cookies)
  - `PUT /api/auth/password` -> `change_password`
  - `DELETE /api/auth/account` -> `delete_own_account` (calls `purge_user_pedagogy`)

- **Learner Pedagogy & Range Router (`backend/routers/learner.py` — 13 endpoints):**
  - `GET /api/tracks` -> `list_learning_tracks` (ReBAC cohort-filtered)
  - `GET /api/challenges` -> `list_challenges` (ReBAC cohort-filtered, `reference_payload` redacted for attackers/defenders)
  - `GET /api/challenges/{challenge_id}/source` -> `get_challenge_source` (tier source, diffs, Socratic hints, mystery mode, `impossible` hidden until solved/verified)
  - `POST /api/challenges/{challenge_id}/locate-sink` -> `locate_challenge_sink`
  - `POST /api/challenges/{challenge_id}/probe` -> `probe_challenge` (HTTP sandbox probe with wire trace & CRLF guard)
  - `POST /api/challenges/{challenge_id}/classify-mystery` -> `classify_mystery_challenge`
  - `GET /api/attempts` -> `list_attempts`
  - `POST /api/attempts` -> `submit_attempt` (`[tier:level]` encoding, repeat solve `score_earned=0`)
  - `GET /api/defenses` -> `list_defenses`
  - `POST /api/defenses` -> `submit_defense` (3-gate verification + multi-tier & cohort exploit replay)
  - `GET /api/alerts` -> `list_alerts` (anonymized SOC phrasing for Defenders via `format_defender_alert_message`, `RECON_BLOCKED` stripped for learners)
  - `GET /api/mastery` -> `get_learner_mastery`
  - `POST /api/mastery/recall-check` -> `submit_recall_check`

- **Ops Governance Router (`backend/routers/ops.py` — 19 endpoints, Ops plane required):**
  - Moderators CRUD (`admin`): `GET/POST /api/moderators`, `PUT/DELETE /api/moderators/{moderator_id}`
  - Attackers CRUD (`admin`/`moderator` scoped): `GET/POST /api/attackers`, `PUT/DELETE /api/attackers/{attacker_id}`
  - Defenders CRUD (`admin`/`moderator` scoped): `GET/POST /api/defenders`, `PUT/DELETE /api/defenders/{defender_id}`
  - Challenges CRUD (`admin`/`moderator` scoped): `POST /api/challenges`, `PUT/DELETE /api/challenges/{challenge_id}` (`purge_challenge_pedagogy` on delete)
  - Audit & Telemetry: `GET /api/activity`, `GET /api/reports/export` (DDE-sanitized CSV via `sanitize_csv_cell` + `GOVERNANCE_AUDIT`), `GET /api/admin/stats`, `GET /api/moderator/cohort-readiness`

### 4.2 Exact Repository Line-Count Inventory (`2026-12-06`)

- **Backend (`backend/`):** `auth.py` (`34`), `database.py` (`33`), `dvwa.py` (`1645`), `lab_guides.py` (`1297`), `main.py` (`58`), `middleware.py` (`347`), `models.py` (`126`), `policy.py` (`268`), `routers/auth.py` (`467`), `routers/learner.py` (`983`), `routers/ops.py` (`920`), `schemas.py` (`691`), `security.py` (`926`), `seed.py` (`164`), `services.py` (`284`), `targets/base.py` (`130`), `targets/CONTRACT.md` (`18`), `tutor_engine.py` (`410`), `tests/helpers.py` (`87`), `tests/test_pedagogy_engine.py` (`596`), `tests/test_policy_gateway.py` (`751`), `tests/test_route_auth_audit.py` (`196`).
- **Frontend (`src/`):** `App.jsx` (`919`), `main.jsx` (`13`), `index.css` (`245`), `ops/OpsApp.jsx` (`588`), `ops/main.jsx` (`13`), `ops/api/opsApi.js` (`75`), `ops/CONTRACT.md` (`9`), `public/api/learnerApi.js` (`37`), `shared/api/client.js` (`260`), `shared/utils/formatters.js` (`52`), `utils/authStorage.js` (`276`), `utils/opsRoutes.js` (`165`), `utils/publicRoutes.js` (`201`), `components/RoleLandingPage.jsx` (`856`), `components/RolePosterBackdrop.jsx` (`252`), `components/FallingPhysics.jsx` (`443`), `components/AttackerParticles.jsx` (`392`), `components/DefenderParticles.jsx` (`419`), `components/StickyGridScroll.css` (`204`), `components/console/AccountViews.jsx` (`566`), `components/console/AdminConsole.jsx` (`1845`), `components/console/AttackerConsole.jsx` (`2502`), `components/console/CommandDeckShell.jsx` (`633`), `components/console/DefenderConsole.jsx` (`2551`), `components/console/HttpWorkbench.jsx` (`352`), `components/console/LabVisualizer.jsx` (`949`), `components/console/LearningPathMap.jsx` (`430`), `components/console/ModeratorConsole.jsx` (`2460`), `components/console/OnboardingDojoModal.jsx` (`146`), `components/console/RecallDrillModal.jsx` (`172`), `components/ui/kinetic.jsx` (`606`), `components/ui/primitives.jsx` (`433`), `components/ui/RouteFeedback.jsx` (`95`), `components/ui/spells.jsx` (`808`).
- **Infra, Scripts & Docs:** `infra/nginx/gateway.conf.template` (`218`), `infra/nginx/range-proxy.conf` (`18`), `scripts/check_bundle_isolation.mjs` (`155`), `docs/adr/ADR-001-dual-plane-and-schema-freeze.md` (`23`), `docs/architecture.md` (`23`), `docs/FORGE_01_COMPANION_CONCEPT.md` (`91`), `docs/phases.md` (`25`), `docs/qa/MANUAL_QA_CHECKLIST.md` (`24`).

---

## 5. Milestone 1 Exact Completion Matrix (95% Complete)

### 5.1 Slice-by-Slice Status

| Slice | Deliverable | Status | Evidence & Exact Paths |
| :--- | :--- | :--- | :--- |
| **1A** | Test harness extraction + Gate 1 route-auth reflection + Gate 2 bundle leak & regex parity checker | **DONE & VERIFIED** | `backend/tests/helpers.py`, `backend/tests/test_route_auth_audit.py` (`4/4`), `scripts/check_bundle_isolation.mjs` (`ZERO_LEAKS_OK`), `package.json` (`check:bundles`, `verify`) |
| **1B** | All 7 Bar-Raiser Security Fixes + 5 Psych Conditions + Verified Safe Ponytail Cuts + 2 Direct Bar-Raiser P1 NAT Fixes | **DONE & OFFLINE-VERIFIED** *(Docker runtime pending)* | `docker-compose.yml`, `infra/nginx/range-proxy.conf`, `infra/nginx/gateway.conf.template` (`cf_pub_auth`/`cf_ops_auth` + `cf_health`), `backend/security.py`, `backend/dvwa.py`, `backend/tutor_engine.py`, `backend/schemas.py`, `backend/routers/auth.py` (`login_ip` namespaced `f"{plane}:{ip}"`), `backend/services.py`, `vite.config.ops.js`, `authStorage.js`, `App.jsx`, `OpsApp.jsx`, `AdminConsole.jsx`, `AttackerConsole.jsx`, `DefenderConsole.jsx`, `HttpWorkbench.jsx`, `test_policy_gateway.py` |
| **1C** | Strangler-Fig Backend Split (`main.py` 58 LOC + 3 routers + `TargetAdapter`) + Frontend API Plane Split + Utility Consolidation + Import Firewall | **DONE & VERIFIED** | `backend/main.py` (`58` LOC), `backend/middleware.py`, `backend/seed.py`, `backend/services.py`, `backend/targets/base.py`, `backend/routers/{auth,learner,ops}.py`; `src/shared/api/client.js`, `src/public/api/learnerApi.js`, `src/ops/api/opsApi.js`, `src/shared/utils/formatters.js`; `src/utils/api.js` deleted; `.oxlintrc.json` + `check_bundle_isolation.mjs` |
| **1D** | Governance Docs, ADRs, Boundaries, QA Checklist & Concept Preservation | **DONE & VERIFIED** | `AGENTS.md` (`38` LOC), `CLAUDE.md`, `docs/architecture.md`, `docs/adr/ADR-001-dual-plane-and-schema-freeze.md`, `backend/targets/CONTRACT.md`, `src/ops/CONTRACT.md`, `docs/qa/MANUAL_QA_CHECKLIST.md`, restored `docs/FORGE_01_COMPANION_CONCEPT.md` & `docs/phases.md`, plus `docs/PROJECT_MEMORY_HANDOFF.md` |
| **Gate 7** | Live Docker `range_isolated: internal: true` zero-egress + live 14-module DVWA + Dual-Origin Playwright E2E | **DONE & VERIFIED** | `cyberforge_range_isolated` `Internal=true`, `cyberforge-dvwa` zero host ports + `Network is unreachable`, `14/14` live DVWA sources + `exec`/`sqli`, Playwright E2E (`73549942`) PASS on `:8080` (`1440x900` & `390x844` all 4 nav tabs visible `384.8px<=390px`) & `:8443` |

### 5.2 The 7 Permanent Security Guard Gates (Final M1 Status)

| Gate # | Guard Name | Enforcement Mechanism | Current Status |
| :--- | :--- | :--- | :--- |
| **Gate 1** | Route Auth & Policy Reflection | `backend/tests/test_route_auth_audit.py` inspects `app.routes` | **PASS (`16/16 OK` total suite)** |
| **Gate 2** | Dual-Bundle Secret, Spoiler & Size Gate | `npm run verify` -> `scripts/check_bundle_isolation.mjs` (`<500 KB`, zero Ops/3D/spoiler leaks) | **PASS (`ZERO_LEAKS_OK`)** |
| **Gate 3** | Edge Ops-Block Regex Parity | `test_route_auth_audit.py` + `check_bundle_isolation.mjs` compare `gateway.conf.template` vs `vite.config.js` | **PASS** |
| **Gate 4** | 8-Table Relational Schema Freeze | `git diff --name-only backend/models.py` + `test_frozen_8_table_schema_contract` | **PASS (`MODELS_DIFF=''`)** |
| **Gate 5** | Static Plane Import Firewall | `.oxlintrc.json` `no-restricted-imports` + `checkStaticPlaneImports()` | **PASS (`oxlint` 0 errors across 38 files)** |
| **Gate 6** | Compile & Dead-Symbol Hygiene | `py_compile`, Python AST scan (`0` unused imports / `0` non-route dead defs), JS export scan (`[]`), `detect.mjs` (`[]`) | **PASS** |
| **Gate 7** | Live Container Isolation & Dual-Origin E2E | `docker compose up -d`, DVWA egress `Network is unreachable`, `:8081` proxy pass, `:8080` (`1440x900` & `390x844`) + `:8443` Playwright E2E + `@bar-raiser` (`#182`) | **PASS (`[bar-raised-pass]`)** |

---

## 6. Deep Blueprints for Upcoming Milestones (M2A -> M3A -> M3B -> M2B -> M4)

> **Canonical Master Spec (Updated `2026-12-08` after Live TryHackMe Research, Firecrawl OSS Audit & 6-Question `/grill-me` Sign-Off):** See [2026-12-08-cyberforge-nextgen-academy-design.md](plans/2026-12-08-cyberforge-nextgen-academy-design.md) for the complete approved architecture, 5-Path · 28-Unit Catalog, MIT target attribution (`VAmPI`, `DVGA`, `AI-PT-Lab`, `DVMCP`), 3-Engine containment rules, and Bar-Raiser security invariants. Milestone 1 is now committed & pushed at `b8a410b` on `main`.

Synthesized from `@psych-questioner` (`#185`, `#191`), `@edtech-architect` (`#186`, `#192`), `@cto-architect` (`#187`, `#193`), `@bar-raiser` (`#188`, `#194`), and `docs/FORGE_01_COMPANION_CONCEPT.md`:

### Milestone 2A (**100% Complete & Verified `2026-12-08`**) — Core Learning Engine, 5-Path Roadmap & Anti-Cramping 4-Beat Studio
**Core Purpose:** Transformed the core learning system FIRST (zero new containers, frozen 8-table `backend/models.py`) so every existing DVWA lab and all future M3A/M3B targets inherit the 10-minute *aha!* arc, generous spacious layout discipline, and transferable AppSec skills:
1. **Modular Data-Driven Curriculum (`backend/curriculum/`):** Strict Pydantic `extra="forbid"` schemas (`schema.py`, `loader.py`) validating `paths.json` (5 Paths, 3 Experience Lenses, durations, advisory prereqs, Topic Rewinds), `foundations.json` (4 interactive Path 0 client-side micro-labs + optional 2-min Diagnostic Placement Check), `dvwa_injection_client.json`, `dvwa_auth_server.json`, plus `35`-LOC `backend/lab_guides.py` strangler-fig shim.
2. **Spoiler-Free API & Non-Punitive Mastery (`backend/tutor_engine.py`, `backend/routers/learner.py`, `backend/schemas.py`):** Bounded `_PROBED_CHALLENGES` (`<=10k`) enabling curiosity-driven Hint Tier 2 unlock (`Sink Locate + Probe`), dynamic track scaling, non-punitive `trust_score` (no `failed_attempts` deduction), Postgres timestamp decay (`fresh`/`fading`/`review_due`), `GET /api/curriculum/roadmap`, and server-gated `cross_stack_fixes` (`PHP`/`Python`/`Node` + PR checklist) + Cross-Role *"Other Side of the Wire"* debriefs on `/api/challenges/{id}/source`.
3. **Spacious Roadmap & 4-Beat Studio UI (`src/components/console/`):** Upgraded `LearningPathMap.jsx` (3-Lens Experience Selector, single state-driven CTA, no 5-button header clutter), interactive `OnboardingDojoModal.jsx` (with `cf_path0_answers` persistence + role-tinted CTA), `CrossStackTransferCard.jsx`, tabbed 4-Beat Studios (`AttackerConsole.jsx`, `DefenderConsole.jsx` + `"Apply & Verify Replay"` copy + locked Transfer banner), and unprimed 2-step `RecallDrillModal.jsx` (no `Module:` spoiler, opaque `drill_id`, decay ordering).
4. **Verified Evidence (`2026-12-08`):** `21/21` Python unittests OK (`test_curriculum_integrity.py`), `npm run verify` (`oxlint` `0/0`, max chunk `344.3 KB`, `ZERO_LEAKS_OK`), `detect.mjs` (`[]`), empty `backend/models.py` diff, live dual-origin Playwright E2E on `:8080` (`1440x900` & `390x844`) + `:8443` (`0` console errors), and unanimous swarm sign-off: `@psych-questioner` `[psych-pass]` (`#209`), `@cto-architect` `[cto-ship-approved]` (`#210`), `@bar-raiser` `[bar-raised-pass]` (`#211`).
5. **M3A-Entry Hygiene Queue (`#210`, `#211` Non-Blocking P2s):** Before adding Python/GraphQL UI in M3A: (a) extract shared `StudioBriefPanel.jsx` from `AttackerConsole`/`DefenderConsole` (`<3,000` LOC ceiling), (b) move `UPCOMING_MODULE_TITLES` into `paths.json` and drop unused `grade_recall_drill` wrapper, (c) add `CrossStackTransferCard.jsx` to `.oxlintrc.json` public override & fail-closed Mystery Mode `language`/`stage_guides` inside `get_public_guide()`.

### Milestone 3A — Engine 2 (`cf-modern-range :8082` Phase 2A REST & GraphQL APIs)
- Dedicated `modern_range` (`128m`, `read_only`, non-root, `cap_drop:[ALL]`, zero secrets) + `modern_range_proxy` (`32m`) on isolated `modern_range_isolated` (`internal: true`).
- `ModernRangeAdapter` reads `.py` tier handlers directly from disk (zero `/__meta/source` HTTP endpoint), shares unified per-user slot semaphore, and implements **5 stateless 4-tier Python modules** adapting MIT `VAmPI` & `DVGA` patterns (`modern/idor_bola/`, `modern/jwt_auth/`, `modern/mass_assign/`, `modern/gql_introspect_idor/`, `modern/gql_batch_auth/`).

### Milestone 3B — Engine 3 (`cf-ai-range :8083` OWASP LLM 2025 + Agentic `ASI01–ASI10` + MCP)
- Dedicated `ai_range` + `ai_range_proxy` on `ai_range_isolated` (`internal: true`), `0` API keys, **100% deterministic local Glass-Box Prompt / BM25-RAG / JSON-RPC-2.0-MCP execution pipeline by default** (`<15ms`, reproducible Defender replay) + optional `docker compose --profile ollama`.
- **5 stateless 4-tier Python modules** adapting MIT `AI-PT-Lab` & `DVMCP` (`ai/prompt_inject/`, `ai/rag_poison/`, `ai/mcp_tool_poison/`, `ai/agent_excessive_agency/`, `ai/ai_triage_evasion/`) enforced by an AST sandbox gate banning `subprocess`/`socket`/outbound HTTP.

### Milestone 2B — Public `/` Editorial Landing Page & Particle Cleanup
- Lazy `<100 KB` gzip `/` funnel (`70/30` student/dev-first hero + client-side 30s interactive widget + `#educators` university cohort wedge) showcasing the full 3-engine academy; `/home` 3D Hub preserved behind login; `AttackerParticles` + `DefenderParticles` unified cleanly.

### Milestone 4 — High-Risk Modern Ranges, V2 Pedagogy Persistence & Bespoke Ops Hubs
**Gate:** Only execute after Sem-5 Project-I grading / frozen-schema requirement is lifted (if touching DB) AND `internal: true` + `read_only: true` containment is verified live:

1. **Phase 2B High-Risk Modern Modules (`cf-modern-range`):**
   - `modern/ssti_jinja/` — Sandboxed SSTI isolated strictly on zero-egress `read_only: true` + `internal: true` container with `cap_drop: [ALL]`.
   - `modern/ssrf_meta/` — Uses custom loopback-only HTTP transport reaching ONLY an in-container mock cloud metadata listener (`127.0.0.1:9999`) — never real host/docker/LAN sockets.
   - `modern/llm_guard/` — 100% deterministic local prompt-injection & indirect tool-call simulator (**zero real LLM API keys** inside target container).
2. **Optional Controlled V2 Alembic Schema Expansion (Post-Project-I Only):**
   - Add persistent pedagogy tables so RAM state in `tutor_engine.py` (`_LOCATED_SINKS`, `_MYSTERY_CLASSIFIED`) and `[tier:]` string prefixes become durable relational columns:
     - `learner_progress` (persistent sink locate, mystery CWE accuracy, placement level, hint tiers)
     - `recall_reviews` (true SM-2 / FSRS interval persistence & anti-farming cooldowns -> unlocks verified Recall weighting in `trust_score`)
     - `post_mortems` (learner-written 3-bullet Capstone Incident Post-Mortems; plain-text strict length + CSV DDE sanitize)
     - `challenges.target_engine` explicit column (and clean `attempts.tier` / security level column) replacing `[tier:]` encoding.
3. **Bespoke Moderator & Admin Hubs + `FORGE-01` Editorial Companion (`docs/FORGE_01_COMPANION_CONCEPT.md`):**
   - Preserve and implement the full vision recorded in `FORGE_01_COMPANION_CONCEPT.md`:
     - **Moderator Hub ("Range Director / Curriculum Control"):** Archival Slate/Ochre aesthetic pairing `Big Shoulders Display` + `Newsreader` serif callouts + live Red-vs-Blue cohort equilibrium telemetry (instead of copying Red/Blue 3D particle scatter).
     - **Admin Hub ("Root Governance / Infrastructure Ledger"):** High-authority Steel Ink / Sovereign Brass broadsheet hierarchy highlighting Postgres `app_internal` vs `range_isolated`, container isolation, seat ledger, and live audit trails, reusing `1.5s KineticTypeCurtain`.
     - **`FORGE-01` Rail-Bound Ink-Line Companion:** `36x44px` `1.5px` SVG agent gliding strictly along top/card `1px` borders (zero overlap with code/editors), muted in 1 click, tying into Pillar 3 Socratic Mentor drawer — preceded by real-world UX benchmark (`Driver.js`/Linear/Figma patterns) targeting `<20%` mute rate.
4. **Tier C (Post-Pillar-3): Source-Grounded Socratic RAG AI Mentor** (only after M2 landing + M3 micro-targets succeed).

---

## 7. Security Rings, Pitfalls & Hard-Won Gotchas Reference

Keep these concrete lessons top of mind in every future session:

1. **Docker `internal: true` Kills Host `ports:` Publishing:**
   - Do NOT put `dvwa` with `ports: ["127.0.0.1:8081:80"]` directly on an `internal: true` network alone expecting host access to work — Docker strips host port publishing on internal-only networks. CyberForge solved this via secret-free `range_proxy` (`nginx:1.27-alpine`, `read_only: true`, zero env vars) bridging `edge_dmz` (`127.0.0.1:8081`) <-> `range_isolated` (`internal: true`), keeping `cyberforge-gateway` (`CYBERFORGE_*_PLANE_SIG`) OFF `range_isolated`.
2. **DVWA `cap_drop: [ALL]` Requires Minimal Web & Ping Capabilities:**
   - `vulnerables/web-dvwa` starts Apache as `root` -> switches UID/GID to `www-data` -> runs `/bin/ping` for `exec`. Keep `cap_add: [CHOWN, DAC_OVERRIDE, NET_BIND_SERVICE, NET_RAW, SETGID, SETUID]` with `cap_drop: [ALL]` and `no-new-privileges:true`.
3. **Shared NAT IP Rate-Limit Leakage Across Security Planes:**
   - Always key BOTH IP-based (`login_ip`) AND credential-based (`login_cred`) throttles AND Nginx `limit_req_zone` (`cf_pub_auth` vs `cf_ops_auth`) by security plane (`public` vs `ops`) so classroom/NAT public brute-force floods can NEVER lock out `:8443` Moderators/Admins.
4. **Un-Export vs. Delete Internal Security Helpers:**
   - Automated unused-export detectors flag internal module constants/helpers (`ACTIVE_PLANE` in `client.js`, `purgeLegacyStorage` in `authStorage.js`, `PUBLIC_ROLE_MANIFEST`/`*TabFromPath` in `publicRoutes.js`/`opsRoutes.js`) because they only have internal callers. Always grep internal callers before deleting — strip `export` only!
5. **FastAPI Router Split + Unit Tests (`resolve_main_callable`):**
   - `backend/tests/test_pedagogy_engine.py` uses `unittest.mock.patch.object(main_mod, "verify_attack" | "verify_defense" | "fetch_all_dvwa_sources" | "SessionLocal")`. Keeping re-exports in `backend/main.py` AND routing router/service calls via `resolve_main_callable(...)` preserves 100% test compatibility without touching tests.
6. **Python Environment & Test Runner on This Windows Machine:**
   - `.venv` does NOT have `pytest` installed — always run `.\.venv\Scripts\python.exe -m unittest discover -s backend/tests -v`.
   - Password hashing helper lives at `backend.auth.hash_password` (NOT `backend.security`).
   - Windows shell is **PowerShell 5.1**: do NOT use bash `&&` or `||` chaining (`;` + check `$LASTEXITCODE` or multiline commands), and do not use POSIX `head`/`tail`/`grep`/`rm -rf`.
7. **`stateful` DVWA Tiers in `verify_defense`:**
   - Never reuse a single `PHPSESSID` session across multiple exploit replay vectors in `verify_defense` — stored XSS (`xss_s`), SQLi `high`, `weak_id`, and `csrf` mutate per-session PHP state and would false-fail/false-pass! Serialize `xss_s` via `_XSS_S_LOCK` instead.
8. **CORS + Middleware Response Ordering:**
   - All error handlers (`422` `RequestValidationError`, `ValueError`, `500` global exception handler) and `security_middleware` early returns (`403`, `404`, `405`, `429`, `500`) must pass through `finalize_response()` so strict CSP/frame/CORP/COOP and plane CORS headers are never dropped on failures.

---

## 8. Exact Copy-Paste Command & Verification Playbook (PowerShell 5.1)

### Automated Offline Gates (Run After Any Edit)
```powershell
$env:TESTING = "1"
.\.venv\Scripts\python.exe -m unittest discover -s backend/tests -v
if ($LASTEXITCODE -ne 0) { throw "Backend unittest failed" }

npm run verify
if ($LASTEXITCODE -ne 0) { throw "Frontend verify failed" }

node "C:\Users\shahj\.gemini\config\skills\impeccable\scripts\detect.mjs" --json src
git diff --name-only backend/models.py
```

### Live Container & Backend Startup (When Docker Desktop Is Running)
```powershell
docker compose up -d --remove-orphans
docker compose ps
# Zero-egress check (expect non-zero exit / timeout):
docker exec cyberforge-dvwa curl -sI -m 3 https://1.1.1.1
# Host proxy reachability check (expect 200):
(Invoke-WebRequest -Uri "http://127.0.0.1:8081/login.php" -TimeoutSec 5).StatusCode
# Start backend ASGI server:
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --host 0.0.0.0 --port 8000
```

### Safe Commit & Push Workflow (Only After Live Gate 7 Passes!)
```powershell
git status --short
# Verify .env and scratch files are NOT included, and backend/models.py is NOT modified
git diff --name-only backend/models.py
# Stage intentional repo files cleanly (never stage .env), verify diff, then commit & push:
git add -A
git reset HEAD -- .env 2>$null
git status
# Review staged files before running commit & push
```

---

## 9. Open Founder Decisions (`/grill-me` Before Coding Milestone 2 & 3)

Resolve these two strategic decisions with `@edtech-architect`, `@psych-questioner`, `@cto-architect`, and `@bar-raiser` right before coding M2/M3:

1. **Primary Conversion Audience for New `/` Landing Page (Milestone 2):**
   - **(A) Self-Taught Students & CS/Engineering Learners first** (hero + 30s SQLi micro-lab optimize for immediate `/signup`, with `#educators` classroom section below), **OR**
   - **(B) University Professors / Lab Coordinators first** (`docker compose up` Educator Range + `:8443` Ops cohort showcase above the fold), **OR** a **70/30 Student-First / Educator-Section** split?
2. **Multi-Target Roadmap Commitment (Milestone 3 & Beyond):**
   - **(A) Deepened DVWA Only (Option 1):** Keep 100% within DVWA + 3-Act Mission Arcs (`42` missions) for Sem-5 Project-I alignment, **OR**
   - **(B) Phased `cf-modern-range` (Option 3 — Team Recommended):** Keep `models.py` frozen at 8 tables, add **Phase 2A (`idor_bola`, `jwt_auth`, `mass_assign`)** on `:8082` in M3 via `TargetAdapter`, then add Phase 2B (`ssti_jinja`, `ssrf_meta`, `llm_guard`) + optional V2 schema tables in M4 after Sem-5 Project-I grading completes?

---

## 10. Milestone 3A Completion Ledger (`cf-modern-range :8082` + M2A P2 Follow-Ups)

- **Design Doc & Task Ledger:** [docs/plans/2026-12-08-milestone-3a-modern-range-design.md](file:///c:/Users/shahj/Dev/University/Sem-5/PROJECT-I/CyberForge/docs/plans/2026-12-08-milestone-3a-modern-range-design.md) & [docs/plans/task.md](file:///c:/Users/shahj/Dev/University/Sem-5/PROJECT-I/CyberForge/docs/plans/task.md).
- **Founder Option A Decisions Locked:**
  - **Q1 = Option A:** `HttpWorkbench.jsx` pre-loads benign `starter_request` with `Reset Benign Request`, plus an inline read-only 3-part JWT decoder on `jwt_auth` (suppressed in Mystery Mode).
  - **Q2 = Option A:** Frozen Postgres retains `low | medium | high | impossible` while `modern/*` UI displays `v1 Unprotected`, `v2 Blocklist`, `v3 Partial Guard`, `v4 Root-Cause Patch`.
- **Capabilities Verified (`3A-1..3A-4`):**
  - Isolated `targets/modern_range/` (`cyberforge-modern_range`, `User=10001:10001`, `ReadonlyRootfs=true`, `CapDrop=[ALL]`, `cyberforge_modern_range_isolated` `Internal=true`) + `cyberforge-modern_range_proxy` (`127.0.0.1:8082`) serving 5 4-tier Python labs (`idor_bola`, `jwt_auth`, `mass_assign`, `gql_introspect_idor`, `gql_batch_auth`), `NOTICE` MIT attribution, and AST safety checks (`test_target_sandbox_safety.py`).
  - `ModernRangeAdapter` (`backend/targets/modern.py`), unified `acquire_range_slot` (`backend/targets/slot_limiter.py`), fail-closed `503`, `GET /health/ranges`, `backend/curriculum/modern_api.json` + Path 2 live (`19` total labs, `drill_01..drill_19`), idempotent seeding in `backend/seed.py`, M2A P2 fixes (extracted `StudioBriefPanel.jsx`, deleted `grade_recall_drill`, dynamic `upcoming_module_titles`, Ops Cohort Readiness adapter routing, `.oxlintrc.json` Gate 5 parity), plus Bar-Raiser P1 closures (neutral docstrings / zero `# SINK:` comments in all 20 handlers, `target_engine: "redacted"` in Mystery Mode, `_validate_modern_header_value` ASCII/length/CRLF enforcement, multi-line JSON/GraphQL body support).
- **Verification Telemetry:**
  - `.\.venv\Scripts\python.exe -m unittest discover -s backend/tests -v`: **`36/36` OK** (`models.py` diff empty).
  - `npm run verify`: `oxlint` `0` warnings/`0` errors (40 files), `dist/public` `1716.9 KB` (`max 344.3 KB`), `dist/ops` `619.5 KB` (`max 251.2 KB`), **`ZERO_LEAKS_OK`**.
  - Concurrency (`:8082/modern/mass_assign/low`): `A_WINS=10/10 B_CLEAN=10/10 LEAKS=0`.
  - Dual-origin E2E (`:8080` `1440x900` & `390x844` + `:8443`, `0` console/5xx errors, synthetic accounts purged) + unanimous swarm sign-off: `@cto-architect` `[cto-ship-approved]` (`#226`), `@psych-questioner` `[psych-pass]` (`#227`), `@bar-raiser` `[bar-raised-pass]` (`#230`).
- **M3B Entry Notes (From `@cto-architect` `#226`, Zero Blockers for M3A):**
  1. Reuse `ADAPTERS["dvwa"].health(...)` / `ADAPTERS["modern"].health(...)` singletons in `backend/routers/auth.py` when Engine 3 (`ADAPTERS["ai"]` `:8083`) joins `/health/ranges`.
  2. Lift `TargetCheckResult`, `validate_no_crlf`, and the 8s singleflight health cache helper into `backend/targets/types.py` so `modern.py` and `ai.py` have zero direct import coupling to `dvwa.py`.
- **Next Recommended Execution:** Milestone 3A (`e9ac709`) was committed & pushed to `origin/main`. Next: commit & push the Side Quest (upon explicit user authorization), then launch **Milestone 3B (`cf-ai-range :8083` OWASP LLM/RAG/MCP)** and **Milestone 2B (`/` Editorial Landing Page)**.

---

## 11. Side Quest Completion Ledger (`Session Persistence & Full-Site Flow Hardening`)

- **Design Doc & Task Ledger:** [docs/plans/2026-12-09-session-flow-hardening-design.md](file:///c:/Users/shahj/Dev/University/Sem-5/PROJECT-I/CyberForge/docs/plans/2026-12-09-session-flow-hardening-design.md) & [docs/plans/task.md](file:///c:/Users/shahj/Dev/University/Sem-5/PROJECT-I/CyberForge/docs/plans/task.md).
- **Status:** Complete & verified locally on top of `e9ac709` (`backend/models.py` frozen at 8 tables; working tree unstaged/uncommitted pending explicit user authorization).
- **Founder `/grill-me` Decisions Locked:**
  - **Q1 = Smart Resume:** Brand-new signups route strictly to `/home` (19-module 3D Hub via `justSignedUp` state); returning logins route to `defaultLanding` (`/tracks` by default, configurable in `SettingsView`).
  - **Q2 = Plane-Calibrated Session Persistence:** Public `:8080` exposes `Keep me signed in (7 days)` (`remember_me`, browser-session cookies when unchecked, preserved across `/api/auth/refresh` rotations); Ops `:8443` caps `OPS_REFRESH_TOKEN_TTL=43200` (12h).
  - **Q3 = Full Cohesion Bundle:** Defender Blind Mystery Mode (`?mystery=1`), inline 2-click `Sign Out -> Confirm?` + green `"Signed out cleanly — session cookies cleared."` banner, user-scoped `sessionStorage` `HttpWorkbench` draft recovery (zero secrets/headers), Red↔Blue 403 bridge (`resolveCrossRoleBridgePath`), and 3 real wired `SettingsView` controls (`defaultLanding`, `compactTables`, Ops `autoRefreshActivity`).
- **Delivered Capabilities (`SQ-1..SQ-3` + 5 Post-E2E Fixes):**
  - **Backend (`SQ-1`):** `OPS_REFRESH_TOKEN_TTL=43200`, `remember_me` persistence, RFC 9700 §4.14.2 5s single-step refresh concurrency leeway (`prev_jti`, `grace_uses < 2`, idempotent `last_tokens`, immediate 0-grace revocation after logout or >5s/older replay), `access_expires_at` + `persistent` session fields, `Cache-Control: no-store` on `/api/*` + Nginx/Vite HTML fallback, 2 new tests in [test_policy_gateway.py](file:///c:/Users/shahj/Dev/University/Sem-5/PROJECT-I/CyberForge/backend/tests/test_policy_gateway.py).
  - **Browser Session Coordinator (`SQ-2`):** Zero-dependency [sessionSync.js](file:///c:/Users/shahj/Dev/University/Sem-5/PROJECT-I/CyberForge/src/shared/api/sessionSync.js) (Web Locks + 5s sibling refresh reuse + `BroadcastChannel`/`storage` fallback, user-scoped prefs/last-lab/last-course/drafts), cookie-first `getCsrfToken()`, conditional `; Secure`, terminal-only (`401`/`403`) session clearing, single `/api/auth/me` hydration, `{ replace: true }` `/login<->/signup`, `?next=` `<=256` char + anti-nesting guard, `KineticTypeCurtain` `popstate` auto-cancel, `bfcache` `pageshow` + `visibilitychange` + 60s pre-expiry silent refresh.
  - **Full-Site Flow & Crash Resilience (`SQ-3` + Post-E2E Fixes):** Live curriculum-driven 19-module `/home` 3D Hub with `All`/`Classic Web`/`Modern API` filters, `/health/ranges` `:8081`+`:8082` popover, `Resume: <title>` chip preserving `?tier=` & `?mystery=1`, Defender `?mystery=1` + `Launch Blind Capstone` (`forceMystery: true`), `Execute` tab auto-open on draft restore, `RecallDrillModal` inline error recovery, and graceful WebGL `try/catch` + Warm Archival Vellum [AppErrorBoundary.jsx](file:///c:/Users/shahj/Dev/University/Sem-5/PROJECT-I/CyberForge/src/components/ui/AppErrorBoundary.jsx).
- **Verification Telemetry & Swarm Sign-Off:**
  - `.\.venv\Scripts\python.exe -m unittest discover -s backend/tests -v`: **`38/38` OK** (`models.py` diff empty).
  - `npm run verify`: `oxlint` **`0` warnings / `0` errors** (42 files), `dist/public` (`17 files, 1745.5 KB`), `dist/ops` (`8 files, 633.4 KB`), **`ZERO_LEAKS_OK`**; `detect.mjs`: **`[]`**.
  - Dual-origin E2E + focused 5-scenario post-fix browser E2E (`BROWSER_HOST_FACTS` verified on `http://127.0.0.1:8080`, `0` 5xx, `0` uncaught errors, synthetic `sq_%` Postgres rows purged -> `0` remaining).
  - Unanimous swarm + `/ponytail-review` sign-off (`0` P0, `0` P1): `@cto-architect` **`[cto-ship-approved]`** (`#244`), `@psych-questioner` **`[psych-pass]`** (`#246`), `@bar-raiser` **`[bar-raised-pass]`** (`#247`).
- **Deferred P2 Nits (For M3B Cleanup):**
  1. Clear `family["last_tokens"] = None` inside `_revoke_family_locked` (`backend/security.py`).
  2. Reset `lastSiblingRefreshAt = 0` inside `dispatchSyncPayload` on `LOGOUT`/`LOGIN` (`src/shared/api/sessionSync.js`).
