# CyberForge Agent Context & Architecture Guide

## 1. Architecture Snapshot
- **Dual-Origin BFF (`gateway`):** Public Learner plane `:8080` (`dist/public` / Vite `:5173`) and Ops Governance plane `:8443` (`dist/ops` / Vite `:5174`), signed via `CYBERFORGE_PUBLIC_PLANE_SIG` / `CYBERFORGE_OPS_PLANE_SIG` and gated by `backend/policy.py` (RBAC + ABAC + ReBAC + plane).
- **Control & Data Planes:** FastAPI (`:8000`, Strangler-Fig `main.py` + `middleware.py` + `routers/{auth,learner,ops}.py`) + PostgreSQL 16 (`app_db`, host `:5433` -> `:5432`, DB `cyberforge`, permanently re-frozen 8 tables v2: `age` 13..120, `accepted_terms_*`, `target_security_level`, FK/query indexes).
- **9 Docker Containers:** `app_db`, `dvwa_db`, `dvwa` (`vulnerables/web-dvwa` on `range_isolated`), `range_proxy` (`127.0.0.1:8081`), `modern_range` (Python REST/GraphQL on `modern_range_isolated`), `modern_range_proxy` (`127.0.0.1:8082`), `ai_range` (deterministic AI/RAG/MCP on `ai_range_isolated`), `ai_range_proxy` (`127.0.0.1:8083`), `gateway` (`:8080`/`:8443`).
- **Extensible Curriculum & Targets:** `Paths -> Courses -> Modules` engine (`backend/curriculum/`) + `25` role-native courses (`A00..A12`, `D00..D11`) across `4` paths + `TargetAdapter` (`backend/targets/base.py`). **24 live verified range labs** (`14` Classic Web PHP on `:8081` + `5` Modern REST/GraphQL API on `:8082` + `5` AI/RAG/MCP/SOC on `:8083`), `4` Path 0 micro-labs, and the hardened **Hybrid RAG Socratic AI Tutor** (`gemini-embedding-001` `768`-dim default + BM25 RRF + `POST /api/mentor/ask` + Admin `GET /api/admin/rag/status` / `ADMIN_RAG_REINDEX`).

## 2. Mandatory Unified Spec-Driven Workflow (`GSD Core + Custom /swarm`, Always Self-Activating)
Invoke every applicable stage & skill proactively **even when the user does not name them explicitly**:
- **0. Auto Pre-Flight (Before any action/reply):** `using-superpowers` (check & load matching skills first) + `ask-matt` (route onto the right Matt Pocock flow) + `prompt-engineer` (silently sharpen vague/complex user prompts & worker briefs via `RODES`/`RISEN`/`CoT`) + `context7-mcp` (`resolve-library-id` -> `query-docs` with pinned versions before writing code or updating any library/requirement).
- **1. Spec & Design Alignment:** `GSD Core` (`/gsd-spec-phase`, `/gsd-discuss-phase`, `/gsd-ui-phase`) + `brainstorming` + `/grill-with-docs` (`grilling` + `domain-modeling`, `/wait-what` plain-English reset) + `generative_ui` (interactive HTML previews/diagrams alongside Nano Banana renders).
- **2. Tiered `/swarm` Critique:** `@psych-questioner` + `@bar-raiser` + `@cto-architect` + `@edtech-architect` on **`medium`** (`gemini-4-neon-medium`); `@monitor` on **`low`** (`gemini-helium-low`).
- **3. GSD Wave Execution (`ponytail full` ALWAYS ON):** `/gsd-plan-phase` + `/gsd-execute-phase` + **`ponytail` (`full` mode — mandatory YAGNI, minimum clean code, `ponytail:` ceiling notes)** + `context7-mcp` live docs + `tdd` + Frontend Craft Stack (`oil-ui`, `oil-ux`, `oil-motion-effect`, `impeccable`, `generative_ui`, `frontend-design`, `design-taste-frontend`, `shadcn`, `prototype`).
- **4. Paired Review & 7 Permanent Gates:** Run all 7 Gates (`unittest`, `npm run verify`, regex parity, frozen `models.py`, static plane firewall, `py_compile`/`oxlint`/`detect.mjs`/`motion_check.mjs`, live `:8080`/`:8443` E2E) **paired with `ponytail-review`/`ponytail-audit` + CodeRabbit Security Review** (`coderabbit_coderabbit` MCP Deep Scan / PR review + `coderabbit-secure` + local `code-reviewer` CLI) + `/gsd-verify-work` / `/gsd-secure-phase`.
- **5. Final Swarm Sign-Off & Hygiene:** Escalate `@bar-raiser`/`@cto-architect` to **`high`** strictly if needed for final `[cto-ship-approved]` + `[bar-raised-pass]` (`[psych-pass]` on `medium`) -> Authorized Commit/Push -> `improve-codebase-architecture` + `retro` + `handoff`.

## 3. Always-On Skill Routing & Swarm Model Budget (Invoke Proactively Without Waiting to Be Asked)
- **Pre-Flight & Orchestration (Every Task):** `using-superpowers`, `ask-matt`, `prompt-engineer`, `context7-mcp` (mandatory for all coding, APIs & requirement/dependency updates).
- **Spec & Planning:** `open-gsd/gsd-core` (`/gsd-workflow`, `/gsd-spec-phase`, `/gsd-discuss-phase`, `/gsd-ui-phase`, `/gsd-plan-phase`, `/gsd-execute-phase`, `/gsd-verify-work`, `/gsd-secure-phase`) + Matt Pocock (`grilling`, `grill-with-docs`, `domain-modeling`, `to-spec`, `to-tickets`, `wait-what`, `research`, `handoff`).
- **Frontend, Visuals & Motion (Every UI Task):** `oil-ui`, `oil-ux`, `oil-motion-effect` (`motion_check.mjs`), `impeccable` (`detect.mjs`), `generative_ui` (inline/standalone interactive HTML artifacts), `frontend-design`, `design-taste-frontend`, `shadcn`, `prototype`.
- **Lean Code & Security Gate (Every Code Change — Paired):** **`ponytail` (`full` mode ALWAYS ON + `ponytail-review`/`ponytail-audit`)** paired directly with **CodeRabbit** (`coderabbit_coderabbit` MCP security scans / PR review + `coderabbit-secure` + local `code-reviewer` CLI) + `implement`, `tdd`, `diagnosing-bugs`, `codebase-design`, `improve-codebase-architecture`, `retro`, `writing-for-agents`.
- **Swarm Model Budget Rule:** `low` (`gemini-helium-low`) for `@monitor`/watchers; `medium` (`gemini-helium-medium` builders, `gemini-4-neon-medium` critics) by default; `high` (`gemini-4-neon-high`) strictly reserved for final adversarial security/ship sign-offs or P0 audits.

## 4. Always / Ask First / Never Guardrails
- **Always:** Follow the Unified Workflow proactively (even unprompted); run `using-superpowers` + `context7-mcp` before coding/dependency changes and keep **`ponytail (full)`** ON paired with **CodeRabbit**; invoke tiered `/swarm` (`@psych-questioner` + `@bar-raiser` mandatory) on architecture, security, UX, or curriculum work; read `docs/PROJECT_MEMORY_HANDOFF.md` on session resume; hash passwords with `bcrypt`; pass all 7 Permanent Gates before completion.
- **Ask First:** Any edit to `backend/models.py` (Frozen 8-table schema: `admin`, `moderator`, `attacker`, `defender`, `challenges`, `attempts`, `defenses`, `alerts`); any CSP/CORS/cookie/auth relaxation; new external dependencies; `git add`/`commit`/`push`.
- **Never:** Delete planning, roadmap, or concept docs (`docs/FORGE_01_COMPANION_CONCEPT.md`, `docs/phases.md`, `docs/plans/*`, `docs/BRAND_AND_DESIGN_SYSTEM.md` — annotate status instead); publish target container host ports or place host secrets/API keys inside target containers; store tokens/CSRF/PII in `localStorage`/`sessionStorage`; import `src/ops/**` or `opsApi` in public/shared code; emit AI slop (`lucide-react`, emojis, `dangerouslySetInnerHTML`, `eval`, sub-`12px` text, mock console data).

## 5. The 7 Permanent Security Guard Gates
1. **Route Auth & Policy Reflection:** `.\.venv\Scripts\python.exe -m unittest discover -s backend/tests -v` (`test_route_auth_audit.py` + full suite).
2. **Bundle & Storage Gate:** `npm run verify` (`ZERO_LEAKS_OK`, `<500KB` max chunk, Nginx `no-store` & storage token guard).
3. **Edge Ops-Block Regex Parity:** `gateway.conf.template` vs `vite.config.js` verified by Gates 1 & 2.
4. **8-Table Schema Freeze (v2):** `test_frozen_8_table_schema_contract` locks exact table & column sets across all 8 tables (`admin`, `moderator`, `attacker`, `defender`, `challenges`, `attempts`, `defenses`, `alerts`); `git diff --name-only backend/models.py` stays empty after the approved M2B v3 re-freeze.
5. **Static Import Plane Firewall:** `.oxlintrc.json` + `checkStaticPlaneImports()` block `src/ops/**` in public/shared code.
6. **Compile, Hygiene & Security Review:** `py_compile` + `oxlint` (`0` warnings / `0` errors) + `detect.mjs` (`[]`) + `motion_check.mjs` (`node --experimental-websocket ... --audit`, `0` hard motion errors `✗`) + CodeRabbit security review (MCP Deep Scan / CLI when installed).
7. **Live Container Isolation & E2E:** Dual-origin `:8080` / `:8443` Playwright E2E + `internal: true` zero-egress range check.

## 6. Progressive-Disclosure Routing Table
| Task Scope | Read Only |
| :--- | :--- |
| Infra & 7 Security Rings | [docs/architecture.md](docs/architecture.md), [PRODUCT_CHARTER.md](PRODUCT_CHARTER.md) |
| Target Ranges (`TargetAdapter`) | [backend/targets/CONTRACT.md](backend/targets/CONTRACT.md) |
| Ops Plane Isolation (`src/ops`) | [src/ops/CONTRACT.md](src/ops/CONTRACT.md) |
| UI, Brand & Visual Upgrade | [DESIGN.md](DESIGN.md), [docs/BRAND_AND_DESIGN_SYSTEM.md](docs/BRAND_AND_DESIGN_SYSTEM.md) |
| Product Scope & Personas | [PRODUCT.md](PRODUCT.md) |
| Active Continuity & Backlog | [docs/PROJECT_MEMORY_HANDOFF.md](docs/PROJECT_MEMORY_HANDOFF.md), [docs/plans/task.md](docs/plans/task.md) |
