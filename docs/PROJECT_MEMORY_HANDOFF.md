# CyberForge — Master Project Memory & Continuity Handoff (`M3C-V2 Active · 24 Labs / 25 Courses / 4 Paths`)

> **Purpose of This File:** Complete, self-contained engineering memory so the founder and future sessions can resume immediately with zero lost architectural context, zero lost product ideas, exact verification telemetry, and detailed blueprints through **Milestone 4**.  
> **Updated:** `2026-12-30` | **HEAD:** **`430ffd3` + `PUBLIC-HERO-V3`** (`FLOW-V2 · Waves 1–5`, QA docs reconciliation, and `PUBLIC-HERO-V3` Dune hero/SEO/Liquid Glass ALL `DONE`)  
> **Completed Milestones:** **`M1` (`b8a410b`)** · **`M2A` (`693b9bb`)** · **`M3A` (`e9ac709`)** · **`Side Quest` (`076e4a5`)** · **`DOCS-SYNC` (`33e04a2`)** · **`REV-1..5` + `UX-1..5` (`9d86b77`)** · **`M3B` (`e8b16ea`)** · **`OPS-V2` + `OPS-V2.1` (`c615fb8`)** · **`M2B` (`209f968`)** · **`M3C-V2` + `M2B-v3` (`8e08538`)** · **`FLOW-V1` (`874e439`)** · **`FLOW-V2 · W1` (`69ff73a`)** · **`FLOW-V2 · W2` (`2d73458`)** · **`FLOW-V2 · W3` (`48c0203`)** · **`FLOW-V2 · W4+W5` (`1d522ad`)** · **`QA-DOCS` (`430ffd3`)** · **`PUBLIC-HERO-V3` (pushed post-`430ffd3`)**  
> **Next Active Candidate:** Set `VITE_PUBLIC_SITE_URL=https://<production-domain>` at build time when deploying, optional 1-chunk RAG delta sync (`378 -> 379`), or `M4` (`ssrf_meta` + `ssti_jinja`, post-Project-I V2 schema/Ops hubs/`FORGE-01`)

---

## Executive Snapshot (`2026-12-30` · `HEAD 430ffd3 + PUBLIC-HERO-V3`)

| Dimension | Exact Current State |
| :--- | :--- |
| **Database Schema (`backend/models.py`)** | **Permanently Re-Frozen at 8 Tables (v2):** `admin`, `moderator`, `attacker`, `defender`, `challenges`, `attempts`, `defenses`, `alerts` (`age` `13..120`, `accepted_terms_*`, `attempts.target_security_level`, FK/query indexes; locked by `test_frozen_8_table_schema_contract`) |
| **Completed Milestones** | **`M1`** Dual-Origin Zero-Trust · **`M2A`** Modular Curriculum & 4-Beat Studio · **`M3A`** Modern REST/GraphQL (`:8082`) · **`Side Quest`** Session Persistence & Flow Cohesion · **`REV-1..5 + UX-1..5`** Role Courses, Headerless App Rail & Resizable Split · **`M3B`** Engine 3 AI/RAG/MCP (`:8083`) + `GlassBoxTraceView` · **`OPS-V2` / `OPS-V2.1`** Ops Governance + 6 Recharts · **`M2B` / `M2B-v3`** Public Site + Retro Auth + Schema v2 · **`M3C-V2`** Hybrid RAG Socratic Tutor (`378/379` chunks post-`430ffd3` doc edit) · **`FLOW-V1` + `FLOW-V2 · W1–W5`** Beginner-First Lessons, `LabStepRail`, Zero `:8080` Infra Leaks, Replay/Alert & Ops Deep Links · **`PUBLIC-HERO-V3`** Dune-inspired `0%`-crop hero, Liquid Glass CTA, transparent-to-solid header, SEO/`llms.txt`, `VITE_PUBLIC_SITE_URL` build injection & plane art/SEO isolation |
| **Docker & Live Stack (`9` Containers)** | `app_db` (Postgres 16 on `app_internal`), `dvwa_db` + `dvwa` + `range_proxy :8081` (`range_isolated`), `modern_range` + `modern_range_proxy :8082` (`modern_range_isolated`), `ai_range` + `ai_range_proxy :8083` (`ai_range_isolated`), `gateway` (`:8080` Public / `:8443` Ops) + FastAPI `:8000` |
| **Backend & Frontend Verification** | `9` test files / **`71/71` unittest OK** (release-freeze QA pass); `npm run verify` (`oxlint 0/0` `91` files, `dist/public` max `344.3 KB` / `PublicHomePage` `6.13 KB` gz, `dist/ops` max `454.5 KB`, `ZERO_LEAKS_OK`); `detect.mjs` `[]`; `3x internal:true` + zero egress; live `:8080`/`:8443` E2E PASS (`0` console/CSP/5xx errors, `remaining_synthetic: 0`) |
| **Extensible Curriculum Scope** | **`Paths -> Courses -> Modules` + `25` Role Courses (`A00..A12`, `D00..D11`) across `4` paths:** `24` live verified labs (`14` DVWA `:8081` + `5` Modern REST/GraphQL `:8082` + `5` AI/RAG/MCP/SOC `:8083`) + `4` Path 0 interactive micro-labs (`Blind Mystery Mode` removed in `M3C-V2`) |
| **Visual / Brand State** | `Split Aperture Hex` `<BrandMark />`, Dune `HeroDuneWordmark` + `hero-1`/`hero-2` (`0%` crop, lazy-mounted, `-13.8 MB` dead/raw art removed), `SandIntroVeil`, Liquid Glass CTA, `Cinzel` public display font, Nano Banana archival plates, `GlassBoxTraceView`, `LessonConceptView`, `OPS-V2.1` Hairline UI + Recharts, and `M2B` multi-page public site with SEO/`llms.txt` + `VITE_PUBLIC_SITE_URL` build injection live |
| **Preserved Blueprints (`DO NOT DELETE`)** | `M2B` concept archive at [2026-12-09-ux-flow-and-m2b-showcase-concept.md](plans/2026-12-09-ux-flow-and-m2b-showcase-concept.md) · Live demo guide at [DEMO_RUNBOOK.md](qa/DEMO_RUNBOOK.md) · Wave 2–5 plans in `docs/plans/2026-12-30-flow-v2-*.md` · Post-Project-I concept at [FORGE_01_COMPANION_CONCEPT.md](FORGE_01_COMPANION_CONCEPT.md) |

---

## 1. Active Resume Playbook (`2026-12-30` · `HEAD 1d522ad`)

Follow these exact steps at the start of any session before writing new feature code:

### Step 1.1 — Load Context Cleanly (Progressive Disclosure)
1. Read root `AGENTS.md` (routing table & boundaries), `CLAUDE.md`, `docs/PROJECT_MEMORY_HANDOFF.md` (this file), and [docs/plans/task.md](plans/task.md); check `git status --short` and `git log -n 5 --oneline`.
2. Re-engage `/swarm` (`@psych-questioner`, `@bar-raiser`, `@cto-architect`, `@edtech-architect`) on all architecture, security, UX, and curriculum work.

### Step 1.2 — Start Docker & Verify All 9 Containers + Offline Gates
1. Ensure Docker Desktop is running and `.env` defines non-empty `CYBERFORGE_PUBLIC_PLANE_SIG` and `CYBERFORGE_OPS_PLANE_SIG` (see `.env.example` derivation one-liner).
2. Bring up and verify the full `9`-container stack (`app_db`, `dvwa_db`, `dvwa`, `range_proxy`, `modern_range`, `modern_range_proxy`, `ai_range`, `ai_range_proxy`, `gateway`):
   ```powershell
   docker compose up -d --remove-orphans
   docker compose ps
   ```
3. Verify zero-egress containment and host proxy reachability on all three active ranges (`:8081`, `:8082`, `:8083`):
   ```powershell
   # DVWA zero-egress check (expect DVWA_EGRESS_BLOCKED:101):
   '<?php $s = @fsockopen("1.1.1.1", 443, $e, $es, 2); echo $s ? "DVWA_EGRESS_OPEN\n" : "DVWA_EGRESS_BLOCKED:$e\n";' | docker exec -i cyberforge-dvwa php
   # Host proxy checks (all MUST return 200):
   (Invoke-WebRequest -UseBasicParsing -Uri "http://127.0.0.1:8081/login.php" -TimeoutSec 5).StatusCode
   (Invoke-WebRequest -UseBasicParsing -Uri "http://127.0.0.1:8082/health" -TimeoutSec 5).Content
   (Invoke-WebRequest -UseBasicParsing -Uri "http://127.0.0.1:8083/health" -TimeoutSec 5).Content
   ```
4. Verify all automated offline gates (`71/71` across `9` backend test files, `ZERO_LEAKS_OK`, empty `backend/models.py` diff):
   ```powershell
   $env:TESTING = "1"
   .\.venv\Scripts\python.exe -m unittest discover -s backend/tests -v
   npm run verify
   git diff --name-only backend/models.py
   ```
5. Start FastAPI backend on `:8000` when testing live browser E2E (`:8080` Public & `:8443` Ops) and verify `GET /health/ranges` reports all three engines (`dvwa`, `modern`, `ai`) reachable (`overall_status: "ok"`):
   ```powershell
   .\.venv\Scripts\python.exe -m uvicorn backend.main:app --host 0.0.0.0 --port 8000
   ```

### Step 1.3 — Select Next Active Workstream
1. **Release-Freeze QA (`Dec 30`):** Walk through [MANUAL_QA_CHECKLIST.md](qa/MANUAL_QA_CHECKLIST.md) and rehearse the 5-minute viva script in [DEMO_RUNBOOK.md](qa/DEMO_RUNBOOK.md).
2. **Optional Pre-Post-Project-I Expansion (`M4`):** `modern/ssrf_meta` + `modern/ssti_jinja` (inside `:8082`), optional V2 Alembic schema expansion, bespoke Ops Hubs, `FORGE-01` companion, and `--profile ollama` stay deferred past Dec 31.

---

## 2. Permanent Founder Rules, Anti-Slop Charter & Mandatory `/swarm` Protocol

These constraints are binding across all future sessions and are codified in `AGENTS.md`:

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
   - Do **not** alter columns, foreign keys, or add new tables to `backend/models.py` without explicit founder sign-off. All Milestone 1 features (and M2A, M3A `modern/*`, Side Quest, and M3B `ai/*`) operate strictly within the 8 tables: `admin`, `moderator`, `attacker`, `defender`, `challenges`, `attempts`, `defenses`, `alerts`.
4. **Product Craft & Anti-AI-Slop Charter (`PRODUCT_CHARTER.md`, `PRODUCT.md`, `DESIGN.md`, `docs/BRAND_AND_DESIGN_SYSTEM.md`):**
   - **Aesthetic:** Warm Archival Vellum (`#F3EFE6`), Crisp Paper (`#FAF8F3`), Archival Buff (`#EAE4D7`), Carbon Ink (`#111317` / `#4B5260`), `.cf-darkroom` (`#0E1014` / `#ECEFF4`) code wells, `1px` crisp structural borders, plus `#070709` Three.js 3D Mission Hub at `/home`.
   - **Typography:** `Big Shoulders Display` (display), `Bricolage Grotesque` (body/UI), `JetBrains Mono` (`>= 12px`, `tabular-nums`, zero squint text `text-[9px]`–`text-[11px]`).
   - **Banned Slop:** Zero `lucide-react` (strictly `@phosphor-icons/react`), zero emojis, zero dot-grid backgrounds, zero spinning conic neon beams, zero gradient display text, zero uppercase mini-kickers above headings, zero mock data, zero `>1px` card border stripes.
   - **Desktop Viewport Budget:** Single-frame `lg:h-[100dvh] lg:overflow-hidden` consoles with `8`-row `PaginationBar` pagination on desktop; verified at `1440x900` and `390x844`.
5. **Ponytail Discipline (`full` Mode):**
   - Delete dead code cleanly, consolidate true duplicates, extract interfaces ONLY when a second real consumer or hard security boundary requires it, and always mark intentional capacity ceilings with `ponytail:` comments rather than over-engineering premature microservices/Redis/Kubernetes/Redux.

### 2.1 Mandatory Unified Spec-Driven Workflow (`GSD Core + Custom /swarm`, Always Self-Activating)
> **Always-On Proactive Activation Rule:** Whether the founder explicitly names these skills or not, every agent MUST invoke the matching skills automatically before starting work: `using-superpowers`, `ask-matt`, `prompt-engineer`, `context7-mcp`, **`ponytail` (`full` mode)**, **CodeRabbit**, **GSD Core**, and **Frontend Craft** (`oil-ui`, `oil-ux`, `oil-motion-effect`, `impeccable`, `generative_ui`, `frontend-design`).

0. **Auto Pre-Flight (Before Any Action/Reply):** `using-superpowers` (check & load every applicable skill first) + `ask-matt` (route onto the right Matt Pocock flow) + `prompt-engineer` (silently sharpen vague/complex user prompts & worker briefs via `RODES`/`RISEN`/`CoT`) + `context7-mcp` (`resolve-library-id` -> `query-docs` with pinned versions before writing code or updating any library/requirement).
1. **Spec & Design Alignment:** `GSD Core` (`open-gsd/gsd-core`: `/gsd-spec-phase`, `/gsd-discuss-phase`, `/gsd-ui-phase`) + `brainstorming` + `/grill-with-docs` (`grilling` + `domain-modeling`, `/wait-what` plain-English reset) + `generative_ui` (interactive HTML previews/diagrams alongside Nano Banana renders).
2. **Tiered `/swarm` Critique:** `@psych-questioner` + `@bar-raiser` + `@cto-architect` + `@edtech-architect` running on **`medium`** (`gemini-4-neon-medium`); `@monitor` on **`low`** (`gemini-helium-low`). Never blanket High mode.
3. **GSD Wave Execution (`ponytail full` ALWAYS ON):** `/gsd-plan-phase` + `/gsd-execute-phase` + **`ponytail` (`full` mode — mandatory YAGNI, minimum clean code, `ponytail:` ceiling notes)** + `context7-mcp` live docs + `tdd` + Frontend Craft Stack (`oil-ui`, `oil-ux`, `oil-motion-effect`, `impeccable`, `generative_ui`, `frontend-design`, `design-taste-frontend`, `shadcn`, `prototype`).
4. **Paired Review & 7 Permanent Gates:** Run all 7 Gates (`60+` unittests, `npm run verify` `ZERO_LEAKS_OK`, regex parity, frozen `models.py`, static plane firewall, `py_compile`/`oxlint`/`detect.mjs`/`motion_check.mjs`, live `:8080` `1440x900` & `390x844` + `:8443` Playwright E2E) **paired directly with `ponytail-review`/`ponytail-audit` + CodeRabbit Security Review** (`coderabbit_coderabbit` MCP Deep Scan / PR review + `coderabbit-secure` + local `code-reviewer` CLI when installed) + `/gsd-verify-work` / `/gsd-secure-phase`.
5. **Final Swarm Sign-Off & Hygiene:** Escalate `@bar-raiser` / `@cto-architect` to **`high`** strictly if needed for final `[cto-ship-approved]` + `[bar-raised-pass]` (`[psych-pass]` on `medium`) -> Authorized Commit/Push -> Post-Milestone Hygiene (`improve-codebase-architecture`, `retro`, `handoff`).

#### Token-Smart Swarm Model Tiering Policy (No Blanket `High` Mode)
| Tier | Model | Assigned Roles & Use Cases |
| :--- | :--- | :--- |
| **`low`** | `gemini-helium-low` | `@monitor`, status/log watchers, trivial verification checks |
| **`medium`** *(default)* | `gemini-helium-medium` (builders/docs) · `gemini-4-neon-medium` (specialists) | Routine implementation workers, `@cto-architect`, `@bar-raiser`, `@edtech-architect`, `@psych-questioner` during brainstorming, planning & routine reviews |
| **`high`** *(escalate sparingly)* | `gemini-4-neon-high` | Reserved strictly for final adversarial security sign-offs (`@bar-raiser`), major architecture/ship sign-offs (`@cto-architect`), or P0 vulnerability audits |

#### Mandatory Skill Stack (Always-On Proactive Routing)
- **Pre-Flight & Orchestration (Every Task):** `using-superpowers`, `ask-matt`, `prompt-engineer`, `context7-mcp` (mandatory for all coding, APIs & requirement/dependency updates).
- **Spec & Planning (`GSD Core` + `Matt Pocock`):** `open-gsd/gsd-core` (`/gsd-workflow`, `/gsd-spec-phase`, `/gsd-discuss-phase`, `/gsd-ui-phase`, `/gsd-plan-phase`, `/gsd-execute-phase`, `/gsd-verify-work`, `/gsd-secure-phase`), plus `~/.agents/skills`: `grilling`, `grill-with-docs`, `domain-modeling`, `to-spec`, `to-tickets`, `wait-what`, `research`, `handoff`.
- **Frontend, Visuals & Motion (Every UI Task):** `oil-ui`, `oil-ux`, `oil-motion-effect` (`motion_check.mjs`), `impeccable` (`detect.mjs`), `generative_ui` (inline/standalone interactive HTML artifacts), `frontend-design`, `design-taste-frontend`, `shadcn`, `prototype`.
- **Lean Code & Security Gate (Every Code Change — Paired):** **`ponytail` (`full` mode ALWAYS ON + `ponytail-review`/`ponytail-audit`)** paired directly with **CodeRabbit** (`coderabbit_coderabbit` remote MCP Deep Scan / PR review + `coderabbit-secure` + local `code-reviewer` CLI when installed) + `implement`, `tdd`, `diagnosing-bugs`, `codebase-design`, `improve-codebase-architecture`, `retro`, `writing-for-agents`.

### 2.2 Low-Context Modern LLM Guardrails (`agentsmd/agents.md` #135, `johnlanda/agentic-coding-starter-kit`, `pbakaus/impeccable`)
- **Lean Root `AGENTS.md` (`<= 95` lines / `~450-550` words):** Root instructions use a **Progressive-Disclosure Routing Table** (pointing agents to `docs/architecture.md`, `backend/targets/CONTRACT.md`, `src/ops/CONTRACT.md`, `docs/BRAND_AND_DESIGN_SYSTEM.md`, `docs/PROJECT_MEMORY_HANDOFF.md` only when relevant) instead of duplicating giant inline narratives.
- **Explicit `Always / Ask / Never` Boundaries:** Clear tri-tier operational guardrails (e.g., *Always* run `npm run verify` + unittests; *Ask* before modifying `backend/models.py` or committing/pushing; *Never* delete planning/concept docs, leak `reference_payload`, or import `src/ops` into public/shared bundles).
- **Deterministic Machine-Enforced CI Gates (Never Trust Prompt Memory Alone):**
  - AST & route-auth reflection (`backend/tests/test_route_auth_audit.py` + `test_target_sandbox_safety.py`).
  - Frontend static import firewall, Nginx/Vite regex parity, `no-store` SPA fallback enforcement, zero token/CSRF persistence in `localStorage`/`sessionStorage`, and post-build secret/spoiler token checks (`scripts/check_bundle_isolation.mjs` via `npm run verify`).
  - Automated AI-slop & typography/token hygiene (`detect.mjs --json src`).

### 2.3 3-Tier Doc Ownership Hierarchy
| Tier | Role | Authoritative Files | Update Rule |
| :--- | :--- | :--- | :--- |
| **Tier 1 — Living Truth** | Active architecture, boundaries, QA & sprint state | `AGENTS.md`, `CLAUDE.md`, `docs/architecture.md`, `backend/targets/CONTRACT.md`, `src/ops/CONTRACT.md`, `docs/qa/MANUAL_QA_CHECKLIST.md`, `docs/plans/task.md` | Keep strictly reconciled with `HEAD` on every milestone/side-quest ship. |
| **Tier 2 — Active Continuity & Brand Spec** | Cross-session memory, brand North Star & craft charters | `docs/PROJECT_MEMORY_HANDOFF.md`, `docs/BRAND_AND_DESIGN_SYSTEM.md`, `PRODUCT_CHARTER.md`, `PRODUCT.md`, `DESIGN.md` | Update snapshot/ledgers cleanly; move completed historical tables into bottom archive sections rather than deleting facts. |
| **Tier 3 — Preserved Archives & Parked Concepts** | Early phases, milestone design specs & future ideation | `docs/phases.md`, `docs/FORGE_01_COMPANION_CONCEPT.md`, `docs/plans/2026-12-08-*.md`, `docs/plans/2026-12-09-*.md`, `docs/adr/*` | **Never delete.** Add top status banners (`ARCHIVED_*`, `SHIPPED`, `PARKED_CONCEPT`) only; leave historical body text intact. |

---

## 3. Milestone Status & Blueprints (`M2A -> M3A -> Side Quest -> BRAND-SYS -> M3B -> M2B -> M4`)

> **Canonical Master Spec (`2026-12-08`):** See [2026-12-08-cyberforge-nextgen-academy-design.md](plans/2026-12-08-cyberforge-nextgen-academy-design.md) for the extensible `Paths -> Courses -> Modules` academy architecture, MIT target attribution (`VAmPI`, `DVGA`, `AI-PT-Lab`, `DVMCP`), 3-Engine containment rules, and Bar-Raiser security invariants.

### Milestone 2A (`DONE` — Pushed `693b9bb`) — Core Learning Engine, 5-Path Roadmap & 4-Beat Studio
- **Modular Data-Driven Curriculum (`backend/curriculum/`):** Strict Pydantic `extra="forbid"` schemas (`schema.py`, `loader.py`) validating `paths.json`, `foundations.json` (4 interactive Path 0 client-side micro-labs + optional 2-min Diagnostic Placement Check), `dvwa_injection_client.json`, `dvwa_auth_server.json`, plus `35`-LOC `backend/lab_guides.py` strangler-fig shim.
- **Spoiler-Free API & Non-Punitive Mastery (`backend/tutor_engine.py`, `backend/routers/learner.py`, `backend/schemas.py`):** Bounded `_PROBED_CHALLENGES` (`<=10k`) enabling Hint Tier 2 unlock (`Sink Locate + Probe`), dynamic track scaling, non-punitive `trust_score`, Postgres timestamp decay (`fresh`/`fading`/`review_due`), `GET /api/curriculum/roadmap`, and server-gated `cross_stack_fixes` (`PHP`/`Python`/`Node` + PR checklist) + Cross-Role *"Other Side of the Wire"* debriefs.
- **Spacious Roadmap & 4-Beat Studio UI:** `LearningPathMap.jsx` (3-Lens Experience Selector), `OnboardingDojoModal.jsx`, `CrossStackTransferCard.jsx`, tabbed 4-Beat Studios (`AttackerConsole.jsx`, `DefenderConsole.jsx`), and unprimed 2-step `RecallDrillModal.jsx`.
- **Evidence:** `21/21` unittests OK, `ZERO_LEAKS_OK`, `detect.mjs` (`[]`), live `:8080` + `:8443` E2E, swarm sign-off (`#209`, `#210`, `#211`).

### Milestone 3A (`DONE` — Pushed `e9ac709`) — Engine 2 (`cf-modern-range :8082` REST & GraphQL APIs)
- **Design Doc & Task Ledger:** [docs/plans/2026-12-08-milestone-3a-modern-range-design.md](plans/2026-12-08-milestone-3a-modern-range-design.md) & [docs/plans/task.md](plans/task.md).
- **Founder Option A Decisions Locked:** `HttpWorkbench.jsx` pre-loads benign `starter_request` with `Reset Benign Request` + inline read-only 3-part JWT decoder on `jwt_auth` (suppressed in Mystery Mode); frozen Postgres retains `low | medium | high | impossible` while `modern/*` UI displays `v1 Unprotected`, `v2 Blocklist`, `v3 Partial Guard`, `v4 Root-Cause Patch`.
- **Capabilities Verified (`3A-1..3A-4`):**
  - Isolated `targets/modern_range/` (`cyberforge-modern_range`, `User=10001:10001`, `ReadonlyRootfs=true`, `CapDrop=[ALL]`, `cyberforge_modern_range_isolated` `Internal=true`) + `cyberforge-modern_range_proxy` (`127.0.0.1:8082`) serving 5 4-tier Python labs (`idor_bola`, `jwt_auth`, `mass_assign`, `gql_introspect_idor`, `gql_batch_auth`), `NOTICE` MIT attribution, and AST safety checks (`test_target_sandbox_safety.py`).
  - `ModernRangeAdapter` (`backend/targets/modern.py`), unified `acquire_range_slot` (`backend/targets/slot_limiter.py`), fail-closed `503`, `GET /health/ranges`, `backend/curriculum/modern_api.json` (`drill_01..drill_19` live baseline), idempotent seeding in `backend/seed.py`, M2A P2 fixes (`StudioBriefPanel.jsx`, deleted `grade_recall_drill`, dynamic `upcoming_module_titles`, Ops Cohort Readiness adapter routing, `.oxlintrc.json` Gate 5 parity), plus Bar-Raiser P1 closures (neutral docstrings / zero `# SINK:` comments, `target_engine: "redacted"` in Mystery Mode, `_validate_modern_header_value`, multi-line JSON/GraphQL body support).
- **Telemetry:** `36/36` unittest OK, `npm run verify` (`ZERO_LEAKS_OK`), concurrency (`:8082/modern/mass_assign/low`: `A_WINS=10/10 B_CLEAN=10/10 LEAKS=0`), dual-origin E2E + swarm sign-off (`#226`, `#227`, `#230`).
- **M3B Entry Notes (From `@cto-architect` `#226`):**
  1. Reuse `ADAPTERS["dvwa"].health(...)` / `ADAPTERS["modern"].health(...)` singletons in `backend/routers/auth.py` when Engine 3 (`ADAPTERS["ai"]` `:8083`) joins `/health/ranges`.
  2. Lift `TargetCheckResult`, `validate_no_crlf`, and the 8s singleflight health cache helper into `backend/targets/types.py` so `modern.py` and `ai.py` have zero direct import coupling to `dvwa.py`.

### Side Quest (`DONE` — Pushed `076e4a5`) — Session Persistence & Full-Site Flow Hardening
- **Design Doc:** [docs/plans/2026-12-09-session-flow-hardening-design.md](plans/2026-12-09-session-flow-hardening-design.md) (`SHIPPED 076e4a5`).
- **Founder `/grill-me` Decisions Locked:**
  - **Q1 = Smart Resume:** Brand-new signups route strictly to `/home` (19-module 3D Hub via `justSignedUp` state); returning logins route to `defaultLanding` (`/tracks` by default, configurable in `SettingsView`).
  - **Q2 = Plane-Calibrated Session Persistence:** Public `:8080` exposes `Keep me signed in (7 days)` (`remember_me`, browser-session cookies when unchecked, preserved across `/api/auth/refresh` rotations); Ops `:8443` caps `OPS_REFRESH_TOKEN_TTL=43200` (12h).
  - **Q3 = Full Cohesion Bundle:** Defender Blind Mystery Mode (`?mystery=1`), inline 2-click `Sign Out -> Confirm?` + green `"Signed out cleanly — session cookies cleared."` banner, user-scoped `sessionStorage` `HttpWorkbench` draft recovery (zero secrets/headers), Red↔Blue 403 bridge (`resolveCrossRoleBridgePath`), and 3 real wired `SettingsView` controls (`defaultLanding`, `compactTables`, Ops `autoRefreshActivity`).
- **Delivered Capabilities (`SQ-1..SQ-3` + 5 Post-E2E Fixes):**
  - **Backend (`SQ-1`):** `OPS_REFRESH_TOKEN_TTL=43200`, `remember_me` persistence, RFC 9700 §4.14.2 5s single-step refresh concurrency leeway (`prev_jti`, `grace_uses < 2`, idempotent `last_tokens`, immediate 0-grace revocation after logout or >5s/older replay), `access_expires_at` + `persistent` session fields, `Cache-Control: no-store` on `/api/*` + Nginx/Vite HTML fallback, 2 new tests in [test_policy_gateway.py](file:///c:/Users/shahj/Dev/University/Sem-5/PROJECT-I/CyberForge/backend/tests/test_policy_gateway.py).
  - **Browser Session Coordinator (`SQ-2`):** Zero-dependency [sessionSync.js](file:///c:/Users/shahj/Dev/University/Sem-5/PROJECT-I/CyberForge/src/shared/api/sessionSync.js) (Web Locks + 5s sibling refresh reuse + `BroadcastChannel`/`storage` fallback, user-scoped prefs/last-lab/last-course/drafts), cookie-first `getCsrfToken()`, conditional `; Secure`, terminal-only (`401`/`403`) session clearing, single `/api/auth/me` hydration, `{ replace: true }` `/login<->/signup`, `?next=` `<=256` char + anti-nesting guard, `KineticTypeCurtain` `popstate` auto-cancel, `bfcache` `pageshow` + `visibilitychange` + 60s pre-expiry silent refresh.
  - **Full-Site Flow & Crash Resilience (`SQ-3` + Post-E2E Fixes):** Live curriculum-driven 19-module `/home` 3D Hub with `All`/`Classic Web`/`Modern API` filters, `/health/ranges` `:8081`+`:8082` popover, `Resume: <title>` chip preserving `?tier=` & `?mystery=1`, Defender `?mystery=1` + `Launch Blind Capstone` (`forceMystery: true`), `Execute` tab auto-open on draft restore, `RecallDrillModal` inline error recovery, and graceful WebGL `try/catch` + Warm Archival Vellum [AppErrorBoundary.jsx](file:///c:/Users/shahj/Dev/University/Sem-5/PROJECT-I/CyberForge/src/components/ui/AppErrorBoundary.jsx).
- **Verification Telemetry & Swarm Sign-Off (`076e4a5`):**
  - `38/38` unittest OK (`6` files, `models.py` diff empty); `npm run verify` (`oxlint` `0/0` 42 files, `dist/public` `17 files, 1745.5 KB`, `dist/ops` `8 files, 633.4 KB`, `ZERO_LEAKS_OK`); `detect.mjs` (`[]`); live dual-origin E2E + 5-scenario browser verification (`0` 5xx, `0` uncaught errors, synthetic `sq_%` rows purged); unanimous swarm + `/ponytail-review` sign-off (`#244`, `#246`, `#247`).
- **Deferred P2 Nits (For M3B Cleanup):**
  1. Clear `family["last_tokens"] = None` inside `_revoke_family_locked` (`backend/security.py`).
  2. Reset `lastSiblingRefreshAt = 0` inside `dispatchSyncPayload` on `LOGOUT`/`LOGIN` (`src/shared/api/sessionSync.js`).

### Brand System & Upcoming Nano Banana Visual Wave (`BRAND-SYS`)
- **North Star Spec:** [docs/BRAND_AND_DESIGN_SYSTEM.md](BRAND_AND_DESIGN_SYSTEM.md) defines the founder-locked **`Split Aperture Hex`** mark, wordmark lockups (`CYBERFORGE`, `CYBERFORGE | OPS`, `CYBERFORGE | RANGE`), semantic role badges (`ATTACKER`, `DEFENDER`, `MODERATOR`, `ADMIN`), octagonal `VerdictStamp` seals, full visual site map, and 4 Nano Banana reference sheets (`docs/assets/brand-system/01..04`).
- **CI Guardrails (`scripts/check_bundle_isolation.mjs`):** Enforces `Cache-Control "no-store"` on Nginx SPA fallback blocks and blocks `localStorage.setItem` / `sessionStorage.setItem` from persisting sensitive token/CSRF keys across `src/**/*.{js,jsx}`.
- **Status:** Spec + CI checks in flight; **frontend React UI & brand vector components are queued** to be visually upgraded to this North Star in a dedicated UI wave.

### Milestone 3B (`DONE` — Pushed `e8b16ea`) — Engine 3 (`cf-ai-range :8083` OWASP LLM 2025 + Agentic `ASI01–ASI10` + MCP)
- Dedicated `ai_range` + `ai_range_proxy` on `ai_range_isolated` (`internal: true`), `0` API keys, **100% deterministic local Glass-Box Prompt / BM25-RAG / JSON-RPC-2.0-MCP execution pipeline by default** (`<15ms`, reproducible Defender replay) + optional `docker compose --profile ollama`.
- **5 stateless 4-tier Python modules** adapting MIT `AI-PT-Lab` & `DVMCP` (`ai/prompt_inject/`, `ai/rag_poison/`, `ai/mcp_tool_poison/`, `ai/agent_excessive_agency/`, `ai/ai_triage_evasion/`) enforced by an AST sandbox gate banning `subprocess`/`socket`/outbound HTTP.

### Milestone 2B (`DONE` — Pushed `209f968` · `M2B-v3` Schema v2 `8e08538`) — Public `/` Editorial Landing Page & Option B Polish
- Original concept & visual design dossier preserved at [docs/plans/2026-12-09-ux-flow-and-m2b-showcase-concept.md](plans/2026-12-09-ux-flow-and-m2b-showcase-concept.md) with Nano Banana concept renders in `docs/plans/assets/ux-flow-concept/` (`01-public-editorial-landing.jpg`, `02-hub-3d-runway.jpg`, `03-studio-4beat-tier-sync.jpg`) covering lazy `<100 KB` gzip `/` editorial showcase, optional `/home` Runway Strip, Studio 4-Beat Momentum & Tier-Sync, and Ops `:8443` Quick-Actions.

### Milestone 4 (`DEFERRED_POST_PROJECT_I`) — High-Risk Modern Ranges, V2 Pedagogy Persistence & Bespoke Ops Hubs
**Gate:** Only execute after Sem-5 Project-I grading / frozen-schema requirement is lifted (if touching DB) AND `internal: true` + `read_only: true` containment is verified live:
1. **Phase 2B High-Risk Modern Modules (`cf-modern-range`):**
   - `modern/ssti_jinja/` — Sandboxed SSTI isolated strictly on zero-egress `read_only: true` + `internal: true` container with `cap_drop: [ALL]`.
   - `modern/ssrf_meta/` — Uses custom loopback-only HTTP transport reaching ONLY an in-container mock cloud metadata listener (`127.0.0.1:9999`) — never real host/docker/LAN sockets.
   - *(Note: All AI/LLM/RAG/MCP guard modules live cleanly in `M3B :8083`, not duplicated under `modern/`.)*
2. **Optional Controlled V2 Alembic Schema Expansion (Post-Project-I Only):**
   - Add persistent pedagogy tables so RAM state in `tutor_engine.py` (`_LOCATED_SINKS`, `_MYSTERY_CLASSIFIED`) and `[tier:]` string prefixes become durable relational columns (`learner_progress`, `recall_reviews`, `post_mortems`, `challenges.target_engine`, `attempts.tier`).
3. **Bespoke Moderator & Admin Hubs + `FORGE-01` Editorial Companion (`docs/FORGE_01_COMPANION_CONCEPT.md`):**
   - **Moderator Hub ("Range Director / Curriculum Control"):** Archival Slate/Ochre aesthetic pairing `Big Shoulders Display` + `Newsreader` serif callouts + live Red-vs-Blue cohort equilibrium telemetry.
   - **Admin Hub ("Root Governance / Infrastructure Ledger"):** High-authority Steel Ink / Sovereign Brass broadsheet hierarchy highlighting Postgres `app_internal` vs `range_isolated`, container isolation, seat ledger, and live audit trails, reusing `1.5s KineticTypeCurtain`.
   - **`FORGE-01` Rail-Bound Ink-Line Companion:** `36x44px` `1.5px` SVG agent gliding strictly along top/card `1px` borders (zero overlap with code/editors), muted in 1 click, tying into `M4` (`Pillar 3`) Socratic RAG Mentor drawer — preceded by real-world UX benchmark (`Driver.js`/Linear/Figma) targeting `<20%` mute rate.

---

## 4. Security Rings, Pitfalls & Hard-Won Gotchas Reference

Keep these concrete lessons top of mind in every future session:

1. **Docker `internal: true` Kills Host `ports:` Publishing:**
   - Do NOT put `dvwa` or `modern_range` with `ports:` directly on an `internal: true` network alone expecting host access to work — Docker strips host port publishing on internal-only networks. CyberForge solves this via secret-free `range_proxy` (`127.0.0.1:8081`) and `modern_range_proxy` (`127.0.0.1:8082`) bridging `edge_dmz` <-> `range_isolated` / `modern_range_isolated`, keeping `cyberforge-gateway` (`CYBERFORGE_*_PLANE_SIG`) OFF internal range networks.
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
   - All error handlers (`422` `RequestValidationError`, `ValueError`, `500` global exception handler) and `security_middleware` early returns (`403`, `404`, `405`, `429`, `500`) must pass through `finalize_response()` so strict CSP/frame/CORP/COOP, `/api/*` `Cache-Control: no-store`, and plane CORS headers are never dropped on failures.

---

## 5. Exact Copy-Paste Command & Verification Playbook (PowerShell 5.1)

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

### Live Container & Backend Startup (All 9 Containers)
```powershell
docker compose up -d --remove-orphans
docker compose ps
# Zero-egress check on DVWA (expect non-zero exit / timeout):
docker exec cyberforge-dvwa curl -sI -m 3 https://1.1.1.1
# Host proxy reachability checks (expect 200):
(Invoke-WebRequest -Uri "http://127.0.0.1:8081/login.php" -TimeoutSec 5).StatusCode
(Invoke-WebRequest -Uri "http://127.0.0.1:8082/health" -TimeoutSec 5).Content
(Invoke-WebRequest -Uri "http://127.0.0.1:8083/health" -TimeoutSec 5).Content
# Start backend ASGI server:
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --host 0.0.0.0 --port 8000
```

### Safe Commit & Push Workflow (Only After Live Gate 7 Passes & User Explicitly Authorizes)
```powershell
git status --short
# Verify .env and scratch files are NOT included, and backend/models.py is NOT modified
git diff --name-only backend/models.py
# Stage intentional repo files cleanly (never stage .env), verify diff, then commit & push when authorized:
git add -A
git reset HEAD -- .env 2>$null
git status
```

---

## Historical Milestone Archive (`M1 b8a410b -> M3A e9ac709`)

> *Preserved intact for full historical traceability. For active commands, container counts, and current `HEAD: 076e4a5` instructions, follow Sections 1–5 above.*

### Archive A — Executive Snapshot at Milestone 1 Completion (`b8a410b`)

| Dimension | Historical State at M1 (`2026-12-08`) |
| :--- | :--- |
| **Database Schema (`backend/models.py`)** | **Strictly Frozen at 8 Tables** (`git diff --name-only backend/models.py` = empty `''`, `126` LOC): `admin`, `moderator`, `attacker`, `defender`, `challenges`, `attempts`, `defenses`, `alerts` |
| **Milestone 1 Progress** | **100% Complete** — Slices 1A–1D, E2E post-fix patches (`seed.py` canonical `moderator_id=None`, `CommandDeckShell.jsx` `grid` mobile nav, `App.jsx` `.dev` placeholder), `#179` Bar-Raiser P1s (cross-moderator alert PII filter + shared-NAT `/health/*` isolation), `#178` CTO Ponytail trims, live Docker zero-egress Gate 7, and dual-origin Playwright E2E (`:8080` `1440x900` & `390x844` + `:8443`) all verified GREEN. |
| **Docker & Live Stack (At M1)** | 5 containers `Up` (`app_db` healthy, `dvwa_db`, `dvwa` zero host ports on `cyberforge_range_isolated` `Internal=true`, `range_proxy` read-only `cap_drop:[ALL]` `:8081`, `gateway` `:8080`/`:8443` with split `cf_pub_auth`/`cf_ops_auth`/`cf_pub_health`/`cf_ops_health`) + FastAPI `:8000` live. *(Expanded to 7 containers in M3A `e9ac709`.)* |
| **Restored Concept Docs** | `docs/FORGE_01_COMPANION_CONCEPT.md` (`91` LOC) recovered verbatim; `docs/phases.md` (`25` LOC) restored verbatim from git `HEAD`. |
| **Swarm Sign-Off (`#177`–`#182`)** | Unanimous approval: `@psych-questioner` `[psych-pass]` (`#177`), `@cto-architect` `[cto-ship-approved]` / `'Lean already. Ship.'` (`#181`), `@bar-raiser` `[bar-raised-pass]` (`#182`). |

### Archive B — Historical M1 Resume Playbook & Swarm Roster (`#174`)
- **Historical M1 Resume Steps (Superseded by Section 1 above):**
  - Load `AGENTS.md` (`38` LOC at M1), `CLAUDE.md` (`16` LOC), `docs/PROJECT_MEMORY_HANDOFF.md`, check `git status --short`; engage `@psych-questioner`, `@bar-raiser`, `@cto-architect`, `@edtech-architect`.
  - Bring up 5-container M1 Docker stack (`app_db`, `dvwa_db`, `dvwa`, `range_proxy`, `gateway`), check `docker exec cyberforge-dvwa curl -sI -m 3 https://1.1.1.1` & `http://127.0.0.1:8081/login.php`, verify `16/16 OK` unittest, `ZERO_LEAKS_OK`, empty `models.py` diff, run Uvicorn `:8000`, run dual-origin Playwright E2E (`1440x900` & `390x844` on `:8080` + `:8443`), update `MANUAL_QA_CHECKLIST.md`, commit & push M1 (`b8a410b`).
- **Historical M1 Swarm Roster & Conversation IDs (`#174`):**
  - Swarm Title: `"CyberForge CTO Architecture, Curriculum & Landing Strategy"` (Board Head at that pause: `#174`)
    - `cto-architect` (`d884e459-a0f7-4d55-af20-df776cb4f45d`) — Read-only CTO Architecture & Ponytail Audits (`#163`, `#165`, `#169`)
    - `edtech-architect` (`dc7d7aa1-3c0d-4ff3-9933-dd3cc2c994eb`) — Curriculum, Multi-Target & Landing Blueprint (`#162`)
    - `psych-questioner` (`0ada1e2a-5ede-410f-9cd6-e0eeac311726`) — Behavioral Psych, 3rd-Person UX Critic & M1 Conditions (`#161`, `#170`)
    - `bar-raiser` (`599f5de6-e3cd-41f3-b53d-e7ee907d8202`) — Adversarial Ethical Hacker, Security Guard & Plan Gate (`#164`, `#168`)
    - `monitor` (`b369242e-ae38-4727-bef9-ce4870c79468`) — Deadlock watchdog (`#171`)
  - *(Historical Note on Quota at M1 Pause: `gemini-4-hydrogen-high` hit ~1% remaining and `gemini-4-neon-*` / third-party swarm worker models hit `429 RESOURCE_EXHAUSTED` during `#173`/`#174`, so the planning model directly executed the `@bar-raiser` code/security review in-session and caught 2 real P1 cross-plane NAT bugs before pausing.)*

### Archive C — Chronological Engineering Ledger (Waves A–D, `549b912 -> b8a410b`)

Between commit `549b912` and `b8a410b`, **four foundational engineering waves** were built and verified:

#### Wave A — Enterprise Dual-Origin Zero-Trust Routing & Policy Engine
1. **Separate Build Artifacts & Ports:**
   - **Public Plane (`:8080` Nginx / `:5173` Vite dev):** Built by `vite.config.js` from `index.html` + `src/main.jsx` -> `dist/public`. Exposes landing/redirect, `/login`, `/signup`, `/home` (Three.js 3D Mission Hub), `/attacker/*`, `/defender/*`, and account/settings views.
   - **Ops Governance Plane (`:8443` Nginx / `:5174` Vite dev):** Built by `vite.config.ops.js` from `ops.html` -> `dist/ops` (`closeBundle()` renames `ops.html` -> `index.html`). Exposes `OpsApp.jsx` (`src/ops/main.jsx`), `ModeratorConsole`, and `AdminConsole` exclusively.
   - Nginx (`infra/nginx/gateway.conf.template`) and Vite (`vite.config.js`) both block Ops API prefixes `^/api/(admin|moderators?|attackers|defenders|activity|reports)(/|$)` directly on the Public plane (`404`/`403`).
2. **BFF Edge Gateway Plane Assertion (`CYBERFORGE_PUBLIC_PLANE_SIG` / `CYBERFORGE_OPS_PLANE_SIG`):**
   - Nginx injects `X-CyberForge-Plane: public|ops` + HMAC gateway signature headers; FastAPI checks `resolve_request_plane(request)` (`backend/security.py`) with trusted gateway IP verification so spoofed headers from untrusted clients cannot forge Ops plane access.
3. **Plane-Namespaced Auth, Cookies & Open-Redirect Defense:**
   - Separate cookies per plane: `cyberforge_pub_session`, `cyberforge_pub_refresh`, `cyberforge_pub_csrf` vs `cyberforge_ops_session`, `cyberforge_ops_refresh`, `cyberforge_ops_csrf`.
   - JWT tokens carry `plane` (`"public"` | `"ops"`) and `pwd_fp` (password hash fingerprint so password changes invalidate existing tokens).
   - Refresh token rotation tracks `family_id` and revokes entire token families on reuse.
   - `src/utils/publicRoutes.js` & `src/utils/opsRoutes.js` validate `next` redirect paths (`sanitizePublicNextPath`, `sanitizeOpsNextPath`) to block open redirects and cross-plane route leaks; `src/components/ui/RouteFeedback.jsx` renders crisp non-spoiler plane-blocked feedback.
4. **Centralized Policy Engine (`backend/policy.py`, `268` LOC at M1):**
   - `policy.authorize(principal, action, request, resource=...)` enforces **RBAC + ABAC + ReBAC + plane isolation** across all `/api/*` endpoints (actions include `ADMIN_STATS_READ`, `MODERATOR_*`, `ATTACKER_*`, `DEFENDER_*`, `CHALLENGE_*`, `ATTEMPT_*`, `DEFENSE_*`, `ACTIVITY_*`, `ALERT_READ`, `MASTERY_*`), plus `record_governance_audit(...)` writing persistent `GOVERNANCE_AUDIT` alerts for Ops actions.

#### Wave B — Option B Interactive Pedagogy Engine Across All 14 DVWA Modules
Replaced shallow form-matching with deep source-grounded security mastery across all 14 DVWA vulnerability modules (`sqli`, `sqli_blind`, `xss_r`, `xss_s`, `xss_d`, `fi`, `exec`, `upload`, `weak_id`, `csrf`, `brute`, `csp`, `captcha`, `javascript`):
1. **Rich Module Guides & Tracks (`backend/lab_guides.py`, `1,297` LOC at M1, modularized in M2A into `backend/curriculum/`):**
   - Organized into 4 OWASP-aligned Tracks (`/api/tracks`): Track I Injection Mastery, Track II Client-Side & XSS, Track III Identity & Workflow Abuse, Track IV Server Boundaries & Hardening.
   - Each module defines `incident_brief`, `owasp_category`, `cwe_id`, `cwe_label`, `sink_pattern`, 3-tier non-spoiler Socratic hints (`unlocked_hint_tier` `1..3`), `stage_guides` (`low`/`medium`/`high`/`impossible`), `patch_quiz`, and post-solve `debrief` + `ai_copilot_note` / `ai_copilot_trap`.
2. **Backend Pedagogy & Spacing Engine (`backend/tutor_engine.py`, `410` LOC at M1):**
   - **Blind Sink Locate (`POST /api/challenges/{id}/locate-sink`):** Learners must click the vulnerable PHP sink line in `view_source.php` before full sink metadata unlocks (or solve directly).
   - **HTTP Sandbox Probe (`POST /api/challenges/{id}/probe`):** Interactive request workbench with CRLF header/cookie guards and real DVWA execution (`dvwa.py` `_build_wire_trace`).
   - **Mystery Mode CWE Classification (`POST /api/challenges/{id}/classify-mystery`):** Hides module name, hints, and stage guides until the learner identifies the CWE class from source/behavior.
   - **Tier Diffs (`compute_tier_diffs`):** Exact line-level unified diffs comparing `low -> medium -> high -> impossible` PHP handlers (`impossible` redacted until learner proves a solve/verified defense).
   - **Diagnostic Tutor (`diagnose_attempt` / `diagnose_defense`):** Explains *why* a payload/patch failed at the active DVWA tier without handing over final exploit strings.
   - **Spaced Mastery Profile & Recall Check (`GET /api/mastery`, `POST /api/mastery/recall-check`):** Computes module coverage, mystery accuracy, defense depth, and serves safe-vs-vulnerable code identification drills.
   - **Multi-Tier Defense Replay (`backend/dvwa.py`, `1,645` LOC at M1):** Replays both `reference_payload` AND cohort attacker payloads across DVWA `low`/`medium`/`high`/`impossible` tiers so weak `medium` blacklists reliably fail and force learners toward root-cause `impossible` fixes.
3. **Frontend Studio Components:**
   - `HttpWorkbench.jsx`, `OnboardingDojoModal.jsx`, `RecallDrillModal.jsx`, and `ModeratorConsole.jsx` Cohort Readiness Matrix (`/api/moderator/cohort-readiness`).

#### Wave C — Multi-Agent Deep Architecture, EdTech, Psych & Security Audits (`#158`–`#172`)
- **6 High/Medium Security Loopholes Discovered (`@bar-raiser` `#164`):** Open DVWA outbound egress on `range_isolated`, cross-plane `login_cred` lockout DoS + weight-2 admin oracle, uncached/unthrottled `/health/dvwa` blocking amplification DoS, DVWA semaphore double-dip (`probe:id` vs `attacker:id`) + `xss_s` table race + unbounded upload filenames, unbounded in-memory dict growth (`_rate_buckets`, `_ip_strikes`, `_jailed_ips`, `_revoked_jtis`, `_refresh_families`, `_USER_DVWA_SEMS`, `_LOCATED_SINKS`/`_MYSTERY_CLASSIFIED`), and public-plane cohort ReBAC asymmetry + sterile alert exposure.
- **Plus Logout CSRF Deadlock:** Found when cookie cleanup or missing CSRF token caused `POST /api/auth/logout` `403`, leaving `HttpOnly` sessions alive on shared lab PCs.
- **Psych Conditions (`@psych-questioner` `#170`):** Split non-accusatory `429` busy copy + preserve textarea payloads + amber warning banner (instead of red blame error), Admin `/health/dvwa` `?force=1` + cached age badge, remove dead `RECON` filter chip in `DefenderConsole.jsx`, realistic SOC phrasing for anonymized Defender alerts (no broken `[REDACTED]`), `logoutUser()` CSRF resync retry + shared-PC warning banner, and keep `/home` 3D Hub (`lenis`, `AttackerParticles`, `DefenderParticles`, `spells.jsx`) untouched in M1.
- **Ponytail Audit Calibration (`#168`, `#169`):** Caught critical false positives where automated unused-export detection flagged active internal security helpers (`ACTIVE_PLANE`, `purgeLegacyStorage`, `PUBLIC_ROLE_MANIFEST`, `OPS_ROLE_MANIFEST`, `*TabFromPath`) — strictly un-exported ONLY without deleting function bodies!

#### Wave D — Milestone 1 Implementation (Slices 1A–1D) & Direct Bar-Raiser Review
1. **Slice 1A — Deterministic Security Gates:** `backend/tests/helpers.py`, `backend/tests/test_route_auth_audit.py` (**Gate 1**), `scripts/check_bundle_isolation.mjs` & `package.json` (**Gate 2**).
2. **Slice 1B — All 7 Security Fixes, 5 Psych Conditions & Initial Ponytail Cuts:** `docker-compose.yml`, `infra/nginx/range-proxy.conf`, `infra/nginx/gateway.conf.template` (`cf_pub_auth`/`cf_ops_auth` + health zones), `backend/dvwa.py` (`8s` singleflight `check_dvwa_health`, split `429` copy + `Retry-After: 3`, `_XSS_S_LOCK`, `_bound_upload_storage_name`), `backend/security.py` (`_MAX_IN_MEMORY_ENTRIES = 10_000`), `backend/tutor_engine.py` (`_MAX_PEDAGOGY_ENTRIES = 10_000`, purge on delete), `backend/schemas.py` (`_DVWA_PAGE_REF_RE` tightened), `backend/services.py` (`scope_challenges_for_actor`, `assert_cohort_challenge_access`, `format_defender_alert_message`, deleted `"1'='1"` / `"<script>"` wildcard catch-all), `test_policy_gateway.py`, and frontend Psych/Ponytail hardening.
3. **Slice 1C — Backend Strangler-Fig Extraction + Frontend Plane Firewall:** Slimmed `backend/main.py` from `2,686` code LOC (`2,981` raw) to **`58` LOC**; extracted `middleware.py`, `seed.py`, `services.py`, `targets/base.py`, `routers/{auth,learner,ops}.py` preserving `resolve_main_callable`; replaced `src/utils/api.js` with `src/shared/api/client.js`, `src/public/api/learnerApi.js`, `src/ops/api/opsApi.js`, `src/shared/utils/formatters.js`, `.oxlintrc.json` + `checkStaticPlaneImports()`.
4. **Slice 1D — Governance & Documentation Hygiene:** `AGENTS.md`, `CLAUDE.md`, `docs/architecture.md`, `docs/adr/ADR-001-dual-plane-and-schema-freeze.md`, `backend/targets/CONTRACT.md`, `src/ops/CONTRACT.md`, `docs/qa/MANUAL_QA_CHECKLIST.md`, restored `FORGE_01_COMPANION_CONCEPT.md` & `phases.md`.
5. **Direct Bar-Raiser Final Review & 2 Shared-NAT Cross-Plane Fixes:** Fixed `backend/routers/auth.py` `login_ip` -> `f"{plane}:{ip}"` and split Nginx `cf_pub_auth` / `cf_ops_auth` zones (verified with 12x shared-NAT Probe B1: public `429`, Ops Admin `200`).

#### Baseline (A) vs. Post-M1 (B) Measured A/B Comparison (`b8a410b`)

| Metric | Baseline (A) | Post-M1 (B) — Verified | Improvement / Status |
| :--- | :--- | :--- | :--- |
| `backend/main.py` size | `2,686` code LOC (`2,981` raw) | **`58` LOC** (`main.py` shell only) | **-98.0% LOC**, clean 3-router Strangler-Fig |
| Backend Unit & Security Suite | `11` tests (`18.99s`) | **`16/16 OK`** (`25.82s` at M1) | **+5** permanent gate/fix tests, 0 failures |
| Shared-NAT Cross-Plane Lockout DoS | `BASELINE_A1_CROSS_PLANE_ADMIN_STATUS=429` | **`POST_M1_B1_12X_CROSS_PLANE_ADMIN_STATUS=200`** (even after **12** failed public hits -> `429` public / `200` Ops) | **Fixed** (both `login_cred` & `login_ip` + Nginx `cf_pub_auth`/`cf_ops_auth`) |
| 40-Concurrent `/health/dvwa` Burst | `40` upstream hits (`wall=375.1ms`, `p95=176.5ms`) | **`1` upstream hit**, `39` cached (`statuses={200}`, `wall=655.1ms`, `p95=368.5ms` w/ 30ms mock) | **-97.5% upstream DVWA load** (pool starvation eliminated) |
| Frontend Build & Bundle Isolation | `dist/public` `17` files `1651.0 KB` / `dist/ops` `8` files `615.7 KB` / `oxlint` `0/0` (no bundle/import firewall) | **`ZERO_LEAKS_OK`** (`dist/public` `17` files `1651.9 KB`, `dist/ops` `8` files `616.3 KB`, `oxlint` `0/0` on `38` files / `105` rules) | Static import firewall + post-build token/size gate active |
| Impeccable Slop Detector | Not automated in M1 gate | **`detect.mjs --json src` = `[]`** (`EXIT=0`) | Zero banned slop patterns |
| Dead Code & Import Hygiene | Unused imports/exports + `"1'='1"` fallback | **0 unused backend imports/non-route defs, 0 unused JS exports (`[]`)** | Clean AST & regex scan |
| Schema Freeze (`backend/models.py`) | `8` core tables | **`MODELS_DIFF=''`** (`126` LOC, zero edits) | 100% preserved |
| Live Container E2E & Zero-Egress | Stopped Docker Desktop at pause | **PASS at M1 Gate 7** | Committed at `b8a410b` |

### Archive D — Historical Route Catalog (42 FastAPI Endpoints at M1) & `2026-12-06` LOC Snapshot

- **Health & Auth Router (`backend/routers/auth.py` — 10 endpoints at M1; `/health/ranges` added in M3A making 11):**
  `GET /health`, `GET /health/db`, `GET /health/dvwa` (`?force=1` Admin Ops-only cache bypass; 8s singleflight TTL), *(plus `GET /health/ranges` added in M3A)*, `POST /api/auth/login`, `POST /api/auth/register`, `GET /api/auth/me`, `POST /api/auth/refresh`, `POST /api/auth/logout`, `PUT /api/auth/password`, `DELETE /api/auth/account`.
- **Learner Pedagogy & Range Router (`backend/routers/learner.py` — 13 endpoints at M1; `/api/curriculum/roadmap` added in M2A):**
  `GET /api/tracks`, `GET /api/challenges`, `GET /api/challenges/{challenge_id}/source`, `POST /api/challenges/{challenge_id}/locate-sink`, `POST /api/challenges/{challenge_id}/probe`, `POST /api/challenges/{challenge_id}/classify-mystery`, `GET /api/attempts`, `POST /api/attempts`, `GET /api/defenses`, `POST /api/defenses`, `GET /api/alerts`, `GET /api/mastery`, `POST /api/mastery/recall-check`.
- **Ops Governance Router (`backend/routers/ops.py` — 19 endpoints, Ops plane required):**
  Moderators CRUD (`GET/POST /api/moderators`, `PUT/DELETE /api/moderators/{moderator_id}`), Attackers CRUD (`GET/POST /api/attackers`, `PUT/DELETE /api/attackers/{attacker_id}`), Defenders CRUD (`GET/POST /api/defenders`, `PUT/DELETE /api/defenders/{defender_id}`), Challenges CRUD (`POST /api/challenges`, `PUT/DELETE /api/challenges/{challenge_id}`), Audit & Telemetry (`GET /api/activity`, `GET /api/reports/export`, `GET /api/admin/stats`, `GET /api/moderator/cohort-readiness`).
- **Historical Line-Count Snapshot (`2026-12-06` M1 Baseline):**
  - **Backend (`backend/`):** `auth.py` (`34`), `database.py` (`33`), `dvwa.py` (`1645`), `lab_guides.py` (`1297`), `main.py` (`58`), `middleware.py` (`347`), `models.py` (`126`), `policy.py` (`268`), `routers/auth.py` (`467`), `routers/learner.py` (`983`), `routers/ops.py` (`920`), `schemas.py` (`691`), `security.py` (`926`), `seed.py` (`164`), `services.py` (`284`), `targets/base.py` (`130`), `targets/CONTRACT.md` (`18`), `tutor_engine.py` (`410`), `tests/helpers.py` (`87`), `tests/test_pedagogy_engine.py` (`596`), `tests/test_policy_gateway.py` (`751`), `tests/test_route_auth_audit.py` (`196`).
  - **Frontend (`src/`):** `App.jsx` (`919`), `main.jsx` (`13`), `index.css` (`245`), `ops/OpsApp.jsx` (`588`), `ops/main.jsx` (`13`), `ops/api/opsApi.js` (`75`), `ops/CONTRACT.md` (`9`), `public/api/learnerApi.js` (`37`), `shared/api/client.js` (`260`), `shared/utils/formatters.js` (`52`), `utils/authStorage.js` (`276`), `utils/opsRoutes.js` (`165`), `utils/publicRoutes.js` (`201`), `components/RoleLandingPage.jsx` (`856`), `components/RolePosterBackdrop.jsx` (`252`), `components/FallingPhysics.jsx` (`443`), `components/AttackerParticles.jsx` (`392`), `components/DefenderParticles.jsx` (`419`), `components/StickyGridScroll.css` (`204`), `components/console/AccountViews.jsx` (`566`), `components/console/AdminConsole.jsx` (`1845`), `components/console/AttackerConsole.jsx` (`2502`), `components/console/CommandDeckShell.jsx` (`633`), `components/console/DefenderConsole.jsx` (`2551`), `components/console/HttpWorkbench.jsx` (`352`), `components/console/LabVisualizer.jsx` (`949`), `components/console/LearningPathMap.jsx` (`430`), `components/console/ModeratorConsole.jsx` (`2460`), `components/console/OnboardingDojoModal.jsx` (`146`), `components/console/RecallDrillModal.jsx` (`172`), `components/ui/kinetic.jsx` (`606`), `components/ui/primitives.jsx` (`433`), `components/ui/RouteFeedback.jsx` (`95`), `components/ui/spells.jsx` (`808`).
  - **Infra, Scripts & Docs (At M1):** `infra/nginx/gateway.conf.template` (`218`), `infra/nginx/range-proxy.conf` (`18`), `scripts/check_bundle_isolation.mjs` (`155`), `docs/adr/ADR-001-dual-plane-and-schema-freeze.md` (`23`), `docs/architecture.md` (`23`), `docs/FORGE_01_COMPANION_CONCEPT.md` (`91`), `docs/phases.md` (`25`), `docs/qa/MANUAL_QA_CHECKLIST.md` (`24`).

### Archive E — Milestone 1 Slice Completion Matrix & 7 Permanent Gates (`b8a410b`)

| Slice | Deliverable | Status | Evidence & Exact Paths |
| :--- | :--- | :--- | :--- |
| **1A** | Test harness extraction + Gate 1 route-auth reflection + Gate 2 bundle leak & regex parity checker | **DONE & VERIFIED** | `backend/tests/helpers.py`, `backend/tests/test_route_auth_audit.py` (`4/4`), `scripts/check_bundle_isolation.mjs` (`ZERO_LEAKS_OK`), `package.json` (`check:bundles`, `verify`) |
| **1B** | All 7 Bar-Raiser Security Fixes + 5 Psych Conditions + Verified Safe Ponytail Cuts + 2 Direct Bar-Raiser P1 NAT Fixes | **DONE & VERIFIED** | `docker-compose.yml`, `infra/nginx/range-proxy.conf`, `infra/nginx/gateway.conf.template`, `backend/security.py`, `backend/dvwa.py`, `backend/tutor_engine.py`, `backend/schemas.py`, `backend/routers/auth.py`, `backend/services.py`, `vite.config.ops.js`, `authStorage.js`, `App.jsx`, `OpsApp.jsx`, `AdminConsole.jsx`, `AttackerConsole.jsx`, `DefenderConsole.jsx`, `HttpWorkbench.jsx`, `test_policy_gateway.py` |
| **1C** | Strangler-Fig Backend Split (`main.py` 58 LOC + 3 routers + `TargetAdapter`) + Frontend API Plane Split + Utility Consolidation + Import Firewall | **DONE & VERIFIED** | `backend/main.py` (`58` LOC), `backend/middleware.py`, `backend/seed.py`, `backend/services.py`, `backend/targets/base.py`, `backend/routers/{auth,learner,ops}.py`; `src/shared/api/client.js`, `src/public/api/learnerApi.js`, `src/ops/api/opsApi.js`, `src/shared/utils/formatters.js`; `src/utils/api.js` deleted; `.oxlintrc.json` + `check_bundle_isolation.mjs` |
| **1D** | Governance Docs, ADRs, Boundaries, QA Checklist & Concept Preservation | **DONE & VERIFIED** | `AGENTS.md`, `CLAUDE.md`, `docs/architecture.md`, `docs/adr/ADR-001-dual-plane-and-schema-freeze.md`, `backend/targets/CONTRACT.md`, `src/ops/CONTRACT.md`, `docs/qa/MANUAL_QA_CHECKLIST.md`, restored `docs/FORGE_01_COMPANION_CONCEPT.md` & `docs/phases.md`, plus `docs/PROJECT_MEMORY_HANDOFF.md` |
| **Gate 7** | Live Docker `range_isolated: internal: true` zero-egress + live 14-module DVWA + Dual-Origin Playwright E2E | **DONE & VERIFIED** | `cyberforge_range_isolated` `Internal=true`, `cyberforge-dvwa` zero host ports + `Network is unreachable`, `14/14` live DVWA sources + `exec`/`sqli`, Playwright E2E (`73549942`) PASS on `:8080` (`1440x900` & `390x844` all 4 nav tabs visible `384.8px<=390px`) & `:8443` |

| Gate # | Guard Name | Enforcement Mechanism | M1 Status (Permanent & Active at `076e4a5`) |
| :--- | :--- | :--- | :--- |
| **Gate 1** | Route Auth & Policy Reflection | `backend/tests/test_route_auth_audit.py` inspects `app.routes` | **PASS** (`38/38 OK` total suite at `076e4a5`) |
| **Gate 2** | Dual-Bundle Secret, Spoiler & Size Gate | `npm run verify` -> `scripts/check_bundle_isolation.mjs` (`<500 KB`, zero Ops/3D/spoiler leaks) | **PASS (`ZERO_LEAKS_OK`)** |
| **Gate 3** | Edge Ops-Block Regex Parity | `test_route_auth_audit.py` + `check_bundle_isolation.mjs` compare `gateway.conf.template` vs `vite.config.js` | **PASS** |
| **Gate 4** | 8-Table Relational Schema Freeze | `git diff --name-only backend/models.py` + `test_frozen_8_table_schema_contract` | **PASS (`MODELS_DIFF=''`)** |
| **Gate 5** | Static Plane Import Firewall | `.oxlintrc.json` `no-restricted-imports` + `checkStaticPlaneImports()` | **PASS (`oxlint` 0 errors across 42 files)** |
| **Gate 6** | Compile & Dead-Symbol Hygiene | `py_compile`, Python AST scan (`0` unused imports / `0` non-route dead defs), JS export scan (`[]`), `detect.mjs` (`[]`) | **PASS** |
| **Gate 7** | Live Container Isolation & Dual-Origin E2E | `docker compose up -d`, range egress unreachable, `:8081` + `:8082` proxies pass, `:8080` (`1440x900` & `390x844`) + `:8443` Playwright E2E + `@bar-raiser` | **PASS (`[bar-raised-pass]`)** |

### Archive F — Already-Resolved Milestone 2 & 3 `/grill-me` Founder Decisions

1. **Primary Conversion Audience for New `/` Landing Page (`M2B` — Resolved & Parked):** Selected **70/30 Student-First / `#educators` Section Split** (`M2B` design preserved in [2026-12-09-ux-flow-and-m2b-showcase-concept.md](plans/2026-12-09-ux-flow-and-m2b-showcase-concept.md) as `PARKED_CONCEPT`).
2. **Multi-Target Roadmap Commitment (`M3A` & `M3B` — Resolved):** Selected **Phased Multi-Target via `TargetAdapter` with Frozen 8-Table Schema (`backend/models.py`)** — delivered `M3A` (`:8082`, 5 REST/GraphQL modules, `e9ac709`), queued `M3B` (`:8083`, 5 AI/LLM/RAG/MCP modules) as `NEXT_ACTIVE_CANDIDATE`, and deferred `ssti_jinja` / `ssrf_meta` + optional V2 tables to post-Project-I **`M4`**.

---

## 12. Structured Topic-Wise Learning App & De-Clumped Flow Revamp (`REV-1..REV-5` — Local on `33e04a2`)

- **Delivered Scope (Committed Pending Explicit User Authorization; `backend/models.py` Strictly Frozen at 8 Tables):**
  1. **Role-Native Topic Syllabus (`REV-1`):** Created [role_courses.json](backend/curriculum/role_courses.json) with **25 bite-sized single-topic courses** — **13 Attacker (`A00..A12`)** and **12 Defender (`D00..D11`)** — covering all `4` Path 0 foundations, `14` `:8081` Classic Web labs, `5` `:8082` Modern API labs, honest `M3B :8083` upcoming previews, and cross-engine Blind Capstones (`A12`/`D11`). Validated with Pydantic `_StrictModel` (`extra="forbid"`) in [schema.py](backend/curriculum/schema.py) and anti-spoiler loader functions in [loader.py](backend/curriculum/loader.py).
  2. **Role Course & Rate-Limited Mini-Exam APIs (`REV-2`):** Registered `/dashboard`, `/courses`, `/courses/:courseId` in [policy.py](backend/policy.py); added `RoleCourseExamSubmitRequest` in [schemas.py](backend/schemas.py), bounded `_COURSE_EXAM_PASSES` RAM tracking (`<=10_000` users, cleaned via `purge_user_pedagogy()`) in [tutor_engine.py](backend/tutor_engine.py), and `GET /api/curriculum/courses`, `GET /api/curriculum/courses/{course_id}` (cross-role `403`, Mystery redaction, zero answer keys/explanations), and `POST /api/curriculum/courses/{course_id}/exam` (`15/60s` rate limit) in [learner.py](backend/routers/learner.py).
  3. **Modular Archival Learning UI & Focus Studios (`REV-3` + `REV-4`):** Built [BrandMark.jsx](src/components/ui/BrandMark.jsx) (`132` LOC, `Split Aperture Hex`), user-scoped course progress helpers in [sessionSync.js](src/shared/api/sessionSync.js), and [src/public/learning/*](src/public/learning/RoleDashboardView.jsx) (`RoleDashboardView`, `CourseCatalogView`, `TopicCourseRoom`, `CourseMiniExam`, `FocusBreadcrumbBar`, default-collapsed `CourseFocusSidebar`, `useCourseData`). Wired `/dashboard` default landing cleanly in [publicRoutes.js](src/utils/publicRoutes.js), [App.jsx](src/App.jsx), [CommandDeckShell.jsx](src/components/console/CommandDeckShell.jsx), [AccountViews.jsx](src/components/console/AccountViews.jsx), [AttackerConsole.jsx](src/components/console/AttackerConsole.jsx) (`2,653` LOC), and [DefenderConsole.jsx](src/components/console/DefenderConsole.jsx) (`2,669` LOC), while preserving 100% of existing workbench/remediation engines and keeping `:8443` Ops untouched. Registered `src/public/learning/**` inside `.oxlintrc.json` and [check_bundle_isolation.mjs](scripts/check_bundle_isolation.mjs).
- **Verified Evidence (`REV-5`):** `git diff --name-only backend/models.py` empty; `py_compile` clean; `unittest` **`43/43 OK`**; `npm run verify` (`oxlint` **`0/0`** across `52` files, `dist/public` max `344.3 KB`, `dist/ops` max `251.2 KB`, **`ZERO_LEAKS_OK`**); `detect.mjs --json src` **`[]`**; `cyberforge_range_isolated` & `cyberforge_modern_range_isolated` **`Internal=true`**; live Playwright verification on `:8080` (`1440x900` & `390x844`, `0px` horizontal overflow, cross-role `403`) & `:8443` (`BROWSER_HOST_FACTS` visited origins verified, `rev_%` rows purged -> `0` remaining); unanimous swarm sign-off (`[cto-ship-approved]` `#287`, `[edtech-pass]` `#288`, `[psych-pass]` `#289`, `[bar-raised-pass]` `#290`).
- **Next Active Candidate:** `M3B` (`cf-ai-range :8083`) OWASP LLM 2025 / Agentic / MCP 4-tier modules (and optional retirement of unused `LearningPathMap.jsx` / `CodeWalkthroughPane` extraction in `M3B`).

---

## 13. Headerless App Rail, Resizable Dual-Screen Split & Design Spells (`UX-1..UX-5` — Local Post-REV-5)

- **Delivered Scope (Zero Backend / Zero `models.py` / Zero New Dependencies; Ops `:8443` `CommandDeckShell` Untouched):**
  1. **Zero-Dependency Micro-Interaction Spells & Expanded Safe Preferences (`UX-1`):** Built [microSpells.jsx](src/components/ui/microSpells.jsx) (`ToggleSquash`, `HoldToConfirmButton`, `TabPillGlide`, `SkeletonHandoff`, `ButtonToProgress`, `OriginAwareMenu`, `ArchivalArtBackdrop`) using pure React 19 + GPU transforms (`transform`/`opacity`, ref-only pointer vars without `useState`), honoring both OS `prefers-reduced-motion` and user `Calm Motion` (`data-calm-motion`). Extended allowlisted/clamped `cf_prefs` in [sessionSync.js](src/shared/api/sessionSync.js) (`railCollapsed`, `splitRatio` `[32..68]`, `codeFontSize` `{13,14,15}`, `codeLineWrap`, `calmMotion`, `keyboardShortcuts`, `rememberDrafts` with automatic `purgeUserDrafts`) and GPU utilities in [index.css](src/index.css).
  2. **Pointer + Keyboard Resizable Split & Wrapped Gutter Integrity (`UX-2`):** Built [ResizableSplitPane.jsx](src/public/learning/ResizableSplitPane.jsx) (`setPointerCapture` `32%–68%` split, Amie/Linear `1px` seam with centered `3px×28px` pill, `role="separator"` `ArrowLeft`/`ArrowRight`/`Home`/`End`, double-click `50/50` reset, `<lg` vertical stack, `lg:h-full` scroll containment) and shared [StudioDarkroomPane.jsx](src/public/learning/StudioDarkroomPane.jsx) maintaining strict `1:1` `w-10` line gutters when `codeLineWrap` is enabled.
  3. **Headerless Collapsible Learner App Rail (`UX-3`):** Built [LearnerSidebarShell.jsx](src/public/layout/LearnerSidebarShell.jsx) replacing the desktop top header (`lg+` starts flush at `y: 0`, `240px <-> 64px` collapse + `[` shortcut + `autoCollapse` in Focus Labs/CourseSidebar, `OriginAwareMenu` Range Telemetry & Avatar Dock popovers, mobile bottom bar).
  4. **Unified Account & Workspace Hub + Bespoke Archival Plates (`UX-4`):** Added tabbed [AccountHubView](src/components/console/AccountViews.jsx) (`Profile & Security` + `ButtonToProgress` password rotation + 2-click `Sign Out`; `Workspace Settings` with 8 wired settings; `Account Lifecycle` with `1.5s` `HoldToConfirmButton` -> Final Password Confirmation Modal -> `DELETE /api/auth/account` + `purgeUserDrafts` + cross-tab `LOGOUT`). Compressed two bespoke Nano Banana 3 plates into `public/assets/art/archival-header-plate.jpg` (`40,087 B`) and `darkroom-blueprint-plate.jpg` (`39,491 B`), used strictly outside Focus Labs & Mini-Exams.
  5. **Wiring & Plane Isolation (`UX-5`):** Wired across [AttackerConsole.jsx](src/components/console/AttackerConsole.jsx) (`2,597` LOC), [DefenderConsole.jsx](src/components/console/DefenderConsole.jsx) (`2,608` LOC), [HttpWorkbench.jsx](src/components/console/HttpWorkbench.jsx), [CourseHub.jsx](src/public/learning/CourseHub.jsx), [TopicCourseRoom.jsx](src/public/learning/TopicCourseRoom.jsx), [CourseMiniExam.jsx](src/public/learning/CourseMiniExam.jsx), [RoleDashboardView.jsx](src/public/learning/RoleDashboardView.jsx), and [CourseCatalogView.jsx](src/public/learning/CourseCatalogView.jsx); fenced `src/public/layout/**` & `AccountHubView`/`ResizableSplitPane`/`LearnerSidebarShell` inside [.oxlintrc.json](.oxlintrc.json) and [check_bundle_isolation.mjs](scripts/check_bundle_isolation.mjs).
- **Verified Evidence (`UX-5`):** `git diff --name-only backend/models.py` empty; `43/43` unittest OK; `npm run verify` (`oxlint` **`0/0` across `56` files**, `dist/public` max `344.3 KB`, `dist/ops` max `251.2 KB`, **`ZERO_LEAKS_OK`**); `detect.mjs --json src` **`[]`**; Round 1 + Round 2 live Playwright verification on `:8080` (`1440x900`, `1280x800`, `390x844` `0px` overflow) & `:8443` (`asideCount: 0`, `BROWSER_HOST_FACTS` origins verified, `remaining_synthetic: 0` in Postgres); unanimous swarm sign-off (`[cto-ship-approved]` `#309`, `[psych-pass]` `#310`, `[edtech-pass]` `#311`, `[bar-raised-pass]` `#312`).
- **Tier A + Tier B Whole-Repo `/ponytail-audit` Cleanup Completed Before Push:** Removed `~1,840` dead/write-only LOC (`LearningPathMap.jsx`, `RecallDrillModal.jsx`, `ArchivalShutterCard`, `MissionRibbon`, `fetchMasteryProfile`/`checkRecallDrill`, `handleSelectLens`/unused dojo state, public branches in `CommandDeckShell`), split public [AccountHubView.jsx](src/public/account/AccountHubView.jsx) (`712` LOC) from Ops [AccountViews.jsx](src/components/console/AccountViews.jsx) (`563` LOC) sharing [accountActions.js](src/shared/api/accountActions.js), unexported internal helpers in `publicRoutes.js`, shrank `AttackerConsole.jsx` (`2,575` LOC) & `DefenderConsole.jsx` (`2,586` LOC), and re-verified all 7 Permanent Gates (`43/43` OK, `npm run verify` `0/0` `56` files `ZERO_LEAKS_OK`, `detect.mjs []`, dual-origin smoke `0` errors, `models.py` diff empty).

---

## 14. `M2B` Public Site, Signup Terms Guard & Priority 1 Release Readiness (`2026-12-26`)

- **Delivered Scope (Zero `backend/models.py` Edits; Strictly Frozen 8-Table Schema):**
  1. **Multi-Page Public Site (`M2B`, `src/public/site/*`):** Built public unauthenticated `/`, `/curriculum`, `/ranges`, `/terms`, `/privacy`, and `/acceptable-use` pages (`PublicHomePage`, `CurriculumPage`, `RangesPage`, `LegalPage`, `PublicSiteLayout`, `RetroWorkbench`, `OrbitalCompass`) with bespoke retro archival plates (`bg-plum-blueprint.jpg`, `bg-topographic-cream.jpg`, `retro-capstone-horizon.jpg`, `retro-containment-portal.jpg`, `retro-hero-ai-breach.jpg`).
  2. **Signup Terms-Acceptance Guard:** Server-enforced terms acceptance (`backend/schemas.py`, `backend/routers/auth.py`, `test_register_accepts_terms_and_logs_governance_audit`, `test_register_rejects_missing_or_false_terms`) paired with disabled-until-checked client guard on `/signup`.
  3. **Priority 1 Submission Docs, `.env.example`, Live Demo Runbook & P2 Session Nits:**
     - Added missing `CYBERFORGE_PUBLIC_PLANE_SIG`, `CYBERFORGE_OPS_PLANE_SIG`, `MODERN_RANGE_BASE_URL`, `AI_RANGE_BASE_URL`, shared concurrency caps, and updated `CORS_ORIGINS` in [.env.example](../.env.example).
     - Reconciled [README.md](../README.md), [PRODUCT.md](../PRODUCT.md), [PRODUCT_CHARTER.md](../PRODUCT_CHARTER.md), [DESIGN.md](../DESIGN.md), [BRAND_AND_DESIGN_SYSTEM.md](BRAND_AND_DESIGN_SYSTEM.md), [MANUAL_QA_CHECKLIST.md](qa/MANUAL_QA_CHECKLIST.md), and [task.md](plans/task.md) to the 9-container / 24-lab / 27-course live baseline.
     - Created 5-minute viva walkthrough [DEMO_RUNBOOK.md](qa/DEMO_RUNBOOK.md).
     - Closed both deferred session P2 nits: cleared `family["last_tokens"] = None` in `_revoke_family_locked` (`backend/security.py`, covered by `test_refresh_concurrency_leeway_and_reuse_revocation`) and reset `lastSiblingRefreshAt = 0` on `LOGOUT`/`LOGIN` in `dispatchSyncPayload` (`src/shared/api/sessionSync.js`).
- **Verified Evidence (Gates 1–7):**
  - **Backend:** `compileall -q backend targets` exit `0`; `unittest` **`63/63 OK`** (`63.502s`); `git diff --name-only backend/models.py` empty.
  - **Frontend:** `npm run verify` (`oxlint` **`0/0`** across `83` files, `dist/public` `1961.4 KB` / max `344.3 KB` / `PublicHomePage` `3.59 KB` gzip, `dist/ops` `1164.5 KB` / max `454.5 KB`, **`ZERO_LEAKS_OK`**).
  - **Live Stack & Isolation:** All `9` containers `Up` (`app_db` healthy); `cyberforge_range_isolated`, `cyberforge_modern_range_isolated`, and `cyberforge_ai_range_isolated` all `Internal=true`; live egress probes blocked (`DVWA_EGRESS_BLOCKED:101`, `modern_range` `BLOCKED`, `ai_range` `BLOCKED`); proxies `:8081`/`:8082`/`:8083` all `200`; `/health/ranges` `overall_status: "ok"`; Nginx edge `:8080/api/admin/stats` blocked with **`404`**.
  - **Gate 7 Dual-Origin Browser E2E (`BROWSER_HOST_FACTS`: `http://127.0.0.1:8080`, `http://127.0.0.1:8443`):** `/`, `/curriculum`, `/ranges`, `/terms`, `/privacy`, `/acceptable-use` all HTTP `200` at `1440x900` & `390x844` (`0` console/page errors, `0` HTTP `>=500`, `0` unexpected `401`s, `0px` H-scroll); `/signup` terms block verified; synthetic Attacker registered -> `/dashboard` (`14` Red Team courses `A00..A13`) -> `/studio/1?course=a01_sqli` -> 2-click Sign Out -> `:8443/login` clean; synthetic rows purged (`remaining_synthetic: 0`).


---

## 15. `M2B v3` Approved 8-Table Schema v2 Re-Freeze, Responsive `/` Fixes & Retro Auth Redesign (`2026-12-26`)

- **Approved One-Time `backend/models.py` Unlock -> Permanently Re-Frozen at Strictly 8 Tables:**
  - `attacker` & `defender`: added `age` (`Integer`, nullable for legacy seeds, `CHECK (age IS NULL OR (age >= 13 AND age <= 120))`), `accepted_terms_version` (`String(40)`, nullable), `accepted_terms_at` (`DateTime`, nullable).
  - `attempts`: added `target_security_level` (`String(20)`, default `'low'`, `NOT NULL`), backfilled idempotently from `[tier:...]` prefixes.
  - Replaced all 7 deprecated `datetime.datetime.utcnow` defaults with `_utc_now_naive()` and added FK/query indexes across `moderator`, `attacker`, `defender`, `challenges`, `attempts`, `defenses`, and `alerts`.
  - Added `ensure_schema_upgrades(engine)` in `backend/seed.py` (invoked from `backend/main.py` lifespan startup) for zero-data-loss upgrades on existing Postgres `app_db`.
  - **Privacy Contract:** Raw `age` returned strictly on `/api/auth/me` (learner's own `/profile`). Admin `/api/admin/stats` returns aggregated `age_brackets` counts (`13-17`, `18-24`, `25-34`, `35+`, `unspecified`) only. Moderator endpoints, dossiers, and `Alert.message` (`policy_version=2026-12-demo-v2`) never expose raw `age`.
  - Locked permanently via `test_frozen_8_table_schema_contract` (table names + exact column sets).
- **Responsive `/` Breakage Fixes (`360px -> 2560px`):** True 12-col CSS grid Hero with `clamp()` H1 & soft cream feather (`PublicHomePage.jsx`), removed `.cf-defer-section` + debounced `ResizeObserver` refreshing Lenis/ScrollTrigger, scrollable tab strips & safe dial padding in `OrbitalCompass.jsx`, wrapped code pane & scrollable tabs in `RetroWorkbench.jsx`, and increased vertical clearance on monumental `CYBERFORGE` footer band (`PublicSiteLayout.jsx`).
- **Flagship `/login` & `/signup` Redesign:** Extracted lazy `src/public/site/PublicAuthView.jsx` (fenced in `FORBIDDEN_OPS_TOKENS`, `Operator Name + Age` row, unified `Sign In | Create Account` toggle, `CyberSprites` role cards, unchecked clickwrap) paired with declarative React JSX light-mode retro-futuristic `src/components/FallingPhysics.jsx` (zero `innerHTML` sinks, `Mouse.clearSourceEvents(mouse)`, `ResizeObserver` clamping, static spread under `prefers-reduced-motion: reduce`).
- **Verified Evidence (Gates 1-7):** `py_compile` clean; `unittest` **`70/70 OK`** (`71.066s`, `test_frozen_8_table_schema_contract` + `test_register_age_validation_matrix_and_admin_brackets` green); `npm run verify` (`oxlint` **`0/0`** on `85` files, `dist/public` max `344.3 KB`, `dist/ops` max `454.5 KB`, `PublicAuthView` `14.82 kB`, `FallingPhysics` `13.17 kB`, **`ZERO_LEAKS_OK`**); `EM_DASH_HITS=0`, `INNER_HTML_HITS=0`, `motion_check.mjs` exit `0` (`0` hard errors on `/` and `/signup`); live FastAPI `:8000` `/health`, `/health/db`, `/health/ranges` `200 ok`; `ensure_schema_upgrades` upgraded live Postgres `app_db` with zero data loss (`8` tables, `2` CHECK constraints, `13` FK/query indexes); `3/3` Docker range networks `Internal=true`; edge `:8080/api/admin/stats` `404`; 7-viewport live browser E2E (`1440/1200/1024/820/600/390/1280` on `http://127.0.0.1:8080` & `http://127.0.0.1:8443`) `0px` H-scroll, `0` hero overlap, `0` console/page errors, `age=12` blocked, `age=22` registered `201` -> `/profile` shows `Age 22`, 2-click Sign Out clean, synthetic E2E user purged (`remaining_synthetic=0`). Pre-existing `detect.mjs` warnings (`3x overused-font`) remain only in untouched `src/index.css` lines 51/58/63 from OPS-V2.1.

---

## 16. `M3C-V2` AI-First Simplification & Hardened Hybrid RAG Socratic Tutor (`2026-12-26` — `DONE · 8e08538`)

- **Scope (`backend/models.py` 100% Untouched — Permanently Re-Frozen 8-Table Schema v2):**
  1. **Cut Blind Mystery Mode + `assessmentMode` + `OnboardingDojoModal.jsx`:** Deleted `A13`/`D12`, `path_4_capstones`, `track_9_mystery_capstone`, `POST /api/challenges/{id}/classify-mystery`, redaction shims (`sanitize_mystery_evidence`, `sanitize_ai_trace_for_mystery`, `grade_mystery_cwe`), and `src/components/console/OnboardingDojoModal.jsx`. Active curriculum is now **`25` role-native courses (`A00..A12`, `D00..D11`) across `4` paths** (`24` live range labs + `4` Path 0 micro-labs).
  2. **Hardened Hybrid RAG Socratic AI Tutor (`backend/rag_*.py`, `backend/policy.py`, `backend/routers/ops.py`):** Switched default embedding model to **`gemini-embedding-001`** (`768`-dim, ~2x faster; `gemini-embedding-2` still configurable), added pooled thread-safe `get_genai_client` with explicit HTTP timeouts (`2500ms` query / `15000ms` index / `10000ms` generation), `_REINDEX_LOCK` (`409 Conflict`), `Action.ADMIN_RAG_REINDEX`, `GET /api/admin/rag/status`, `MENTOR_PROMPT_VERSION = "v2.0"`, injection scanning across `question` + `last_diagnostic` + `history`, PII/XML scrubbing, cache-key isolation (`challenge_id`, `last_wire_status`, `diag_hash`, `sink_located`, `probed`), no caching for `grounded_local`/guardrail/multi-turn replies, and capped affinity boost (`<= 0.016`) + `>= 0.25 * max_sc` cutoff.
  3. **AI-First Learner & Admin UX:** Added 1-click **"Ask AI Tutor why this failed"** button on failed lab diagnostics (`AttackerConsole.jsx`, `DefenderConsole.jsx`), hardened `SocraticMentorDrawer.jsx` (progressive loading + skeleton, `role="alert"` Retry/Dismiss, humanized labels, `0` em-dashes), converted Landing Page Beat 3 to **Grounded AI Socratic Tutor Showcase** + **4-point Cardinal Compass** (`0°/90°/180°/270°`), and added Admin **RAG Tutor Knowledge Index** card (`AdminInfrastructureTab.jsx`).
  4. **Option A Cuts Preserved Out:** No `Leaderboard`, `OAuth`, `2FA`, `Email Notifications`, or `Dark Theme Switch`.
  5. **Historical Note:** Prior `M2A`–`M2B` archive sections above preserve historical `27`-course / Mystery Mode milestones verbatim; they are superseded at `HEAD` by `M3C-V2`.
- **Verified Evidence (Gates 1–7 + 4/4 `/swarm` Sign-Off):**
  - **Backend & Schema Freeze:** `py_compile` clean; **`70/70` unittest OK** (`59.776s`, incl. `test_route_auth_audit`, `test_frozen_8_table_schema_contract`, `test_rag_mentor`, `test_curriculum_integrity`, `test_policy_gateway`); `backend/models.py` untouched by M3C-V2.
  - **Frontend & Hygiene:** `npm run verify` (`oxlint` **`0/0`** on `84` files, `dist/public` max `344.3 KB` / `SocraticMentorDrawer` `15.22 kB` raw / `4.73 kB` gz, `dist/ops` max `454.5 KB`, **`ZERO_LEAKS_OK`**); `detect.mjs` **`[]`** on all 10 touched UI files; `0` stray mystery/dojo/A13/D12 hits; `0` em-dashes in `SocraticMentorDrawer.jsx`/`PublicHomePage.jsx`; `motion_check.mjs` exit `0` (`0` hard `✗`).
  - **Live RAG Index & API Probes:** `backend.rag_indexer` indexed **`349/349` chunks** (`gemini-embedding-001`, `768d`), 2nd pass **`indexed_new: 0, reused_cached: 349`**; `/health`, `/health/db`, `/health/ranges` all `200 ok`; edge `:8080/api/admin/rag/status` **`404`**; `:8443/api/admin/rag/status` `200` (`complete: true, space_matches: true`); live `:8080/api/mentor/ask` Docs Q&A & DVWA `challenge_id=1` returned **`hybrid_rag_llm`** (`gemini-3.5-flash-lite`, `hybrid_rrf`, citing `dvwa/sqli/low.php:L1-L12`, `leaked_payload: false`); `history` & `last_diagnostic` injection probes both `guardrail_triggered: true, leaked_payload: false`.
  - **Gate 7 Live Dual-Origin Browser E2E (`BROWSER_HOST_FACTS`: `http://127.0.0.1:8080`, `http://127.0.0.1:8443`):** `9/9` containers `Up`, `3/3` range networks `Internal=true`; `/` Beat 3 AI Tutor Showcase + 4-point Compass PASS; `/signup` -> `/dashboard` (`13` Red courses `A00..A12`) -> `/studio/1?course=a01_sqli` benign Probe -> 1-click **"Ask AI Tutor why this failed"** -> **`AI Tutor · Grounded`** + 4 citations + **`Jump to L9`** line highlight PASS; `:8443/admin/infrastructure` **RAG Tutor Knowledge Index** (`INDEX READY`, `gemini-embedding-001 (768d)`, `349 / 349 chunks`) PASS; `0` console/page errors, `0` HTTP `>=500`, `0px` H-scroll, synthetic DB rows purged (`remaining_synthetic=0`).
  - **Unanimous `/swarm` Sign-Off:** `@psych-questioner` `[psych-pass]` (`#471`), `@cto-architect` `[cto-ship-approved]` (`#472`), `@edtech-architect` `[edtech-pass]` (`#473`), `@bar-raiser` `[bar-raised-pass]` (`#474`).

---

## 17. `FLOW-V1` Website Flow & Progression Upgrade (`2026-12-26` — `DONE · 874e439`, Base `8e08538`)

- **Founder A1–A4 Decisions Implemented (Zero `backend/*`, `models.py`, `gateway.conf.template`, `index.html`, or `package.json` Changes):**
  1. **Smart Routing & `?next=` Auto-Bridge (`src/utils/publicRoutes.js`, `src/App.jsx`, `src/components/RoleLandingPage.jsx`):** Course prefix guards (`a\d+` vs `d\d+`), `resolvePostAuthPublicNext()` auto-bridging `/studio/:id <-> /remediate/:id` and falling back opposite-role courses to `/courses`, all **25 course labels** in `DESTINATION_LABELS`, single canonical `/dashboard` home, dead `/` branch deleted, `/tracks` redirected to `/courses`.
  2. **1-Click Sign Out & Global Nav Polish (`src/public/layout/LearnerSidebarShell.jsx`):** 1-click immediate desktop popover `Sign Out`, bare mobile icon retains 2-click `Confirm?`, clickable `<BrandMark />` -> `/dashboard`, `'3D Range'` renamed `'3D Map'`, and `Session -> Sign Out` added to `Ctrl+K` Command Palette.
  3. **Focused `/dashboard` (`src/public/learning/RoleDashboardView.jsx`, `CourseHub.jsx`, `AccountHubView.jsx`):** Removed duplicated embedded course grid & `Default Post-Login Landing` toggle; added **First 10 Minutes · Quickstart Path** 3-step strip for fresh learners (hiding AI Spotlight distraction until active) and compact **Curriculum Directory** (`4` path pills + `Browse All {N} Courses`).
  4. **Closed-Loop Post-Solve Momentum Bar (`src/public/learning/learningUtils.js`, `AttackerConsole.jsx`, `DefenderConsole.jsx`, `TopicCourseRoom.jsx`):** Added `inferCourseIdForChallenge` (direct `/studio/:id` URLs keep course context) and pure `computePostSolveNext` (`Next in {CODE}: {Title}` -> `Take {CODE} Mini-Exam` -> `Next Course: {CODE}` -> fallback), plus **`Cross-Stack Fix & AI Debrief`** pill on verified solves/patches and `Back to Dashboard` final-exam fallback.
- **Verified Evidence (7/7 Gates + 4/4 `/swarm` Sign-Off):** `70/70` unittest OK (`63.686s`); `npm run verify` (`oxlint 0/0` `84` files, `ZERO_LEAKS_OK`); `detect.mjs []`; `motion_check.mjs 0` hard `✗`; Gate 7 dual-origin E2E 5/5 PASS (`0` console/page errors, `0` HTTP `>=500`, `0px` H-scroll, `remaining_synthetic=0`); unanimous `/swarm` (`[cto-ship-approved]` `#483`, `[bar-raised-pass]` `#484`, `[psych-pass]` `#485`, `[edtech-pass]` `#486`).

---

## 18. `FLOW-V2 · Waves 1–5` Beginner-First Learning, Zero Infra Leaks & Closed-Loop Flows (`2026-12-30` — `DONE · 69ff73a -> 1d522ad`)

- **Wave 1 (`69ff73a`) — Beginner-First Curriculum & Interactive Concept Engine:** Humanized all `25` courses (`plain_english_analogy`, `story_compare`, `key_terms`, `real_world_example`, `code_translation`), added `A00`/`D00` Day-0 concepts + `4` hydrated `foundation_labs` (`L0.1`–`L0.4`), `LessonConceptView` + `FoundationSandboxUnit` (`?unit=` sync, `Explain this simpler`), `378/378` RAG chunks w/ `:plain` companions.
- **Wave 2 (`2d73458`) — Guided Onboarding & `:8080` Infra Leak Removal:** Option A `LabStepRail.jsx`, `lessonPrimitives.jsx`, full removal of `:8080` Docker/egress/health polling (`LearnerSidebarShell` `-162` LOC, masked `http://web-lab.local`), `SocraticMentorDrawer` `AbortController` + Tab trap, `rag_indexer.py` `WinError 5` retry + `space_changed` guard.
- **Wave 3 (`48c0203`) — Replay/Alert Loops, Ops Deep Links & SPA Remount Fix:** `AttackerConsole`/`DefenderConsole` replay & alert return strips, `:8443` Moderator URL deep links (`?challenge=`/`?type=` + drawer sync), final `:8080` scrub (`formatLabRoute()`, `CyberForge-LabClient/1.0`, wire `/web/sqli`), and root-cause `App.jsx`/`OpsApp.jsx` `navigateRef` fix eliminating route-change remounts.
- **Wave 4 + Wave 5 (`1d522ad`) — Launchpads, Cross-Tab Ops Deep Links & 4 Rough-Edge Fixes:** Learner `Replay · {Tier}`, `Re-Verify · {Tier}` (`clampDefenderReplayTier`), `Investigate & Harden`, inferred `?course=`, filter-preserving `returnSearch`, `App.jsx` `formatLabRoute` curtain; Admin RAG advisor (`bm25_only` copy) + dynamic 1/2/3-card grid + clickable Governance Events -> `/admin/audit?filter=`; Moderator side-by-side `Coach Red (N)`/`Coach Blue (N)` + clickable telemetry -> `/moderator/activity?challenge=&type=` + `?triage=` sync; `AttackerConsole` unified `!loading && !refreshing && !loadError` guard + fallback `<option>`; `OpsSidebarShell` isolated mobile/desktop `OriginAwareMenu` refs + `lg` resize reset; legacy synthetic Postgres purge (`remaining_synthetic=0`).
- **Final Verified Evidence (`HEAD 1d522ad`):** `71/71` unittest OK (`98.748s`), `npm run verify` (`oxlint 0/0` `88` files, `dist/public` max `344.3 KB`, `dist/ops` max `454.5 KB`, `ZERO_LEAKS_OK`), `detect.mjs` exit `0`, CodeRabbit CLI `0` major, frozen files untouched, live `:8080`/`:8443` E2E PASS (`8c22c91d` + `f5e03d3f`).
