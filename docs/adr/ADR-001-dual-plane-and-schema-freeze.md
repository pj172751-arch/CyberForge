# ADR-001: Dual-Plane Separation & 8-Table Schema Freeze

## Status
Accepted (Milestone 1)

## Context
CyberForge serves both students practicing offensive/defensive security labs and privileged operators (`Moderator`, `Admin`) from one FastAPI backend and PostgreSQL database, while needing strict security boundaries aligned with Sem-5 Project-I constraints.

## Decisions
1. **Dual-Plane Edge & Artifact Isolation**:
   - Public learner bundle (`dist/public`, `:8080`) and Ops bundle (`dist/ops`, `:8443`) are compiled separately (`vite.config.js` vs `vite.config.ops.js`).
   - Edge reverse proxies (Nginx & Vite dev proxies) block Ops API prefixes (`/api/admin`, `/api/moderators`, `/api/moderator`, `/api/reports`) on the public origin (`403`/`404`), and FastAPI enforces plane-specific cookies, JWT `plane` claims, and `policy.authorize` rules.
   - Static import gates (`oxlint` + `scripts/check_bundle_isolation.mjs`) forbid public modules and `src/shared/*` from importing `src/ops/*` or `opsApi.js`.
2. **8-Table Relational Schema Freeze (v2 Permanently Re-Frozen — `backend/models.py`)**:
   - The core PostgreSQL schema remains strictly locked at the 8 documented tables (`admin`, `moderator`, `attacker`, `defender`, `challenges`, `attempts`, `defenses`, `alerts`).
   - **M2B v3 One-Time Approved Amendment (`2026-12-26`):** Added `age` (`Integer`, nullable for legacy seeds, `CHECK (age IS NULL OR (age >= 13 AND age <= 120))`), `accepted_terms_version` (`String(40)`), and `accepted_terms_at` (`DateTime`) to `attacker` & `defender`; `target_security_level` (`String(20)`, default `'low'`, `NOT NULL`) to `attempts`; replaced 7 deprecated `datetime.datetime.utcnow` defaults with `_utc_now_naive()`; and added FK/query indexes (`admin_id`, `moderator_id`, `attacker_id`, `defender_id`, `challenge_id`, `alert_type`, `timestamp`). Upgraded idempotently via `ensure_schema_upgrades(engine)` in `backend/seed.py`.
   - **Privacy Rule:** Raw `age` is returned ONLY on `/api/auth/me` (learner's own `/profile`). Admin `/api/admin/stats` exposes aggregated `age_brackets` counts only. Moderator endpoints, dossiers, and `Alert.message` never include raw `age`.
   - Enforce-verified via `backend/tests/test_route_auth_audit.py::test_frozen_8_table_schema_contract` (locks both table names and exact column sets).
3. **Target Engine Abstraction (`TargetAdapter`)**:
   - Router handlers interact with vulnerability ranges only through `backend/targets/base.py` (`resolve_target_adapter`) rather than embedding container/HTTP client assumptions directly in endpoints.

## Consequences
- No Ops UI, routes, or CSV report endpoints ever enter `dist/public`.
- Public brute-force strikes or IP jail events cannot lock out Ops Admin/Moderator logins on `:8443` when trusted gateway IP forwarding (`X-Forwarded-For`) is isolated per plane.
- Adding future targets (e.g., OWASP Juice Shop or API labs) only requires implementing `TargetAdapter` without changing router signatures or the 8-table DB contract.
