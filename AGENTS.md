# CyberForge Agent Context & Architecture Guide

## 1. Architecture Snapshot
- **Dual-Origin BFF (`gateway`):** Public Learner plane `:8080` (`dist/public` / Vite `:5173`) and Ops Governance plane `:8443` (`dist/ops` / Vite `:5174`), signed via `CYBERFORGE_PUBLIC_PLANE_SIG` / `CYBERFORGE_OPS_PLANE_SIG` and gated by `backend/policy.py` (RBAC + ABAC + ReBAC + plane).
- **Control & Data Planes:** FastAPI (`:8000`, Strangler-Fig `main.py` + `middleware.py` + `routers/{auth,learner,ops}.py`) + PostgreSQL 16 (`app_db`, host `:5433` -> `:5432`, DB `cyberforge`, frozen 8 tables).
- **9 Docker Containers:** `app_db`, `dvwa_db`, `dvwa` (`vulnerables/web-dvwa` on `range_isolated`), `range_proxy` (`127.0.0.1:8081`), `modern_range` (Python REST/GraphQL on `modern_range_isolated`), `modern_range_proxy` (`127.0.0.1:8082`), `ai_range` (deterministic AI/RAG/MCP on `ai_range_isolated`), `ai_range_proxy` (`127.0.0.1:8083`), `gateway` (`:8080`/`:8443`).
- **Extensible Curriculum & Targets:** `Paths -> Courses -> Modules` engine (`backend/curriculum/`) + `27` role-native courses (`A00..A13`, `D00..D12`) + `TargetAdapter` (`backend/targets/base.py`). **24 live verified range labs** (`14` Classic Web PHP on `:8081` + `5` Modern REST/GraphQL API on `:8082` + `5` AI/RAG/MCP/SOC on `:8083`), `4` Path 0 micro-labs, and 3-engine Blind Mystery Capstones — ready for `M2B` landing showcase and future courses.

## 2. Mandatory Execution Loop
`Brainstorm -> Design/Spec (oil-ux flow audit) -> /swarm Critique (@psych-questioner + @bar-raiser + @cto-architect + @edtech-architect) -> /grill-me / grill-with-docs Alignment (/wait-what plain-English reset) -> Incremental Implementation (Ponytail + oil-motion-effect) -> 7 Permanent Gates + motion_check.mjs + A/B & Dual-Origin Browser E2E -> Looping Swarm Sign-Off ([cto-ship-approved] + [psych-pass] + [bar-raised-pass]) -> Authorized Commit/Push -> Post-Milestone Hygiene (improve-codebase-architecture / retro)`.

## 3. Always / Ask First / Never Guardrails
- **Always:** Follow the Mandatory Execution Loop; invoke `/swarm` (`@psych-questioner` + `@bar-raiser` mandatory) on architecture, security, UX, or curriculum work; read `docs/PROJECT_MEMORY_HANDOFF.md` on session resume; hash passwords with `bcrypt`; pass all 7 Permanent Gates before completion.
- **Ask First:** Any edit to `backend/models.py` (Frozen 8-table schema: `admin`, `moderator`, `attacker`, `defender`, `challenges`, `attempts`, `defenses`, `alerts`); any CSP/CORS/cookie/auth relaxation; new external dependencies; `git add`/`commit`/`push`.
- **Never:** Delete planning, roadmap, or concept docs (`docs/FORGE_01_COMPANION_CONCEPT.md`, `docs/phases.md`, `docs/plans/*`, `docs/BRAND_AND_DESIGN_SYSTEM.md` — annotate status instead); publish target container host ports or place host secrets/API keys inside target containers; store tokens/CSRF/PII in `localStorage`/`sessionStorage`; import `src/ops/**` or `opsApi` in public/shared code; emit AI slop (`lucide-react`, emojis, `dangerouslySetInnerHTML`, `eval`, sub-`12px` text, mock console data).

## 4. The 7 Permanent Security Guard Gates
1. **Route Auth & Policy Reflection:** `.\.venv\Scripts\python.exe -m unittest discover -s backend/tests -v` (`test_route_auth_audit.py` + full suite).
2. **Bundle & Storage Gate:** `npm run verify` (`ZERO_LEAKS_OK`, `<500KB` max chunk, Nginx `no-store` & storage token guard).
3. **Edge Ops-Block Regex Parity:** `gateway.conf.template` vs `vite.config.js` verified by Gates 1 & 2.
4. **8-Table Schema Freeze:** `git diff --name-only backend/models.py` is empty.
5. **Static Import Plane Firewall:** `.oxlintrc.json` + `checkStaticPlaneImports()` block `src/ops/**` in public/shared code.
6. **Compile & Hygiene:** `py_compile` + `oxlint` (`0` warnings / `0` errors) + `detect.mjs` (`[]`) + `motion_check.mjs` (`node --experimental-websocket ... --audit`, `0` hard motion errors `✗`).
7. **Live Container Isolation & E2E:** Dual-origin `:8080` / `:8443` Playwright E2E + `internal: true` zero-egress range check.

## 5. Progressive-Disclosure Routing Table
| Task Scope | Read Only |
| :--- | :--- |
| Infra & 7 Security Rings | [docs/architecture.md](docs/architecture.md), [PRODUCT_CHARTER.md](PRODUCT_CHARTER.md) |
| Target Ranges (`TargetAdapter`) | [backend/targets/CONTRACT.md](backend/targets/CONTRACT.md) |
| Ops Plane Isolation (`src/ops`) | [src/ops/CONTRACT.md](src/ops/CONTRACT.md) |
| UI, Brand & Visual Upgrade | [DESIGN.md](DESIGN.md), [docs/BRAND_AND_DESIGN_SYSTEM.md](docs/BRAND_AND_DESIGN_SYSTEM.md) |
| Product Scope & Personas | [PRODUCT.md](PRODUCT.md) |
| Active Continuity & Backlog | [docs/PROJECT_MEMORY_HANDOFF.md](docs/PROJECT_MEMORY_HANDOFF.md), [docs/plans/task.md](docs/plans/task.md) |
