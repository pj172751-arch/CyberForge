# CyberForge System Architecture

## 1. Dual-Origin Edge & Container Topology
CyberForge enforces strict build, session, cookie, and network plane isolation across public learners (`Attacker` / `Defender`) and internal operators (`Moderator` / `Admin`), while keeping DVWA zero-egress isolated:

- **Public Plane (`:8080` via Nginx BFF / Vite dev `:5173`)**: Serves `dist/public` (3D Mission Hub, Landing, Auth, Attacker & Defender consoles). Sets `X-CyberForge-Plane: public`. Nginx and Vite reject `/ops/*`, `/api/admin*`, `/api/moderators*`, `/api/moderator*`, and `/api/reports*` at the edge.
- **Ops Plane (`:8443` via Nginx BFF / Vite dev `:5174`)**: Serves `dist/ops` (Moderator & Admin consoles). Sets `X-CyberForge-Plane: ops`. Uses dedicated `cyberforge_ops_access` / `cyberforge_ops_refresh` / `cyberforge_ops_csrf` cookies isolated from public-plane `cyberforge_pub_*` cookies.
- **FastAPI Backend (`:8000` internal)**: Modular Strangler-Fig layout:
  - `backend/main.py` — Slim app factory mounting middleware and routers (`<=200` LOC).
  - `backend/middleware.py` — Trusted gateway IP verification (`X-CyberForge-Plane`), CORS, response security headers, method-override block (`405`), and canary recon traps (`404` + strike).
  - `backend/policy.py` — Centralized `policy.authorize(principal, action, resource, context)` engine combining RBAC + ABAC + ReBAC + plane enforcement.
  - `backend/routers/auth.py`, `backend/routers/learner.py`, `backend/routers/ops.py` — Domain routers cleanly split by plane and responsibility.
  - `backend/targets/base.py` — `TargetAdapter` protocol and `DvwaAdapter` range driver.
  - `backend/security.py`, `backend/dvwa.py`, `backend/tutor_engine.py`, `backend/services.py`, `backend/seed.py`.
- **PostgreSQL 16 (`app_db`, host `:5433` -> internal `:5432`)**: Connected only on `app_internal`; holds the 8 frozen relational tables.
- **Range Network (`range_isolated`, `internal: true`)**:
  - `dvwa_db` (MariaDB 10.4) on `range_isolated`.
  - `dvwa` (`vulnerables/web-dvwa`) runs strictly on `range_isolated` (`internal: true`, zero internet egress, `cap_drop: [ALL]` + minimal web capabilities), reached by FastAPI over `range_isolated` and by host browsers via secret-free `range_proxy` (`127.0.0.1:8081:8081`, bridging `edge_dmz` -> `range_isolated`).

## 2. Verification & Pedagogy Flow
1. **Attacker Workflow**: Sink location -> live HTTP sandbox probing (capped & sanitized) -> CWE classification (Mystery Mode) -> live payload execution via `TargetAdapter.verify_attack` -> spaced-repetition mastery update & Socratic non-spoiler hints.
2. **Defender Workflow**: Threat triage -> multi-tier DVWA hardening (`low` -> `medium` -> `high` -> `impossible`) -> `TargetAdapter.verify_defense` replay battery (reference vector + cohort attack payloads) -> remediation alert logging.
3. **Ops Workflow**: Moderators manage cohorts, author/tune challenges, and export sanitized CSV telemetry via `src/ops/api/opsApi.js`; Admins audit platform health (`8s` singleflight `/health/dvwa`) and manage moderators.
