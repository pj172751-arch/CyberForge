# CyberForge // White-Box AppSec Academy & Range

> **Semester 5 PROJECT-I (Diploma Submission - LJ Polytechnic)**  
> **Team:** Jeet (System & DFD/ER), Pooja (Frontend & UI), Dev (Backend & DB)

CyberForge is an **extensible, self-hosted Red <-> Blue cybersecurity academy** built with React 19, Vite, Tailwind CSS, FastAPI, PostgreSQL 16, and isolated containerized attack-defense ranges inside Docker. Powered by a data-driven **`Paths -> Courses -> Modules`** curriculum engine (`backend/curriculum/`) and a pluggable **`TargetAdapter`** driver layer (`backend/targets/base.py`), CyberForge verifies real offensive exploits and defensive remediations against live source-grounded targets rather than static CTF strings.

**Live Range Baseline & Expansion:** Today's verified baseline ships **24 live range labs** across **3 zero-egress container engines** — **14 Classic Web PHP labs** on DVWA (`127.0.0.1:8081`), **5 Modern REST & GraphQL API labs** on `cf-modern-range` (`127.0.0.1:8082`), and **5 deterministic AI, RAG & MCP/SOC labs** on `cf-ai-range` (`127.0.0.1:8083`, featuring the V2 interactive **Glass-Box AI X-Ray** trace viewer) — organized into **25 role-native courses** (`A00..A12`, `D00..D11`) across **4 paths**, paired with **4 interactive Path 0 Foundations micro-labs** and the hardened **Hybrid RAG Socratic AI Tutor** (`gemini-embedding-001` `768`-dim default + BM25 RRF + 1-click failed-diagnostic coaching).

---

## Architecture & 9-Container Isolated Stack

- **Public Academy Origin (`http://localhost:8080` -> `dist/public/`):** Serves the multi-page retro-futuristic landing showcase (`/` featuring the Grounded AI Socratic Tutor showcase and 4-point Cardinal Compass), headerless learner workspace (`LearnerSidebarShell`), 25 role-native courses (`/dashboard`, `/courses/:courseId`), 3D Mission Hub (`/home`), Attacker & Defender 4-Beat Studios with resizable split panes, HTTP Request Workbench, Blind Sink Locate, Glass-Box AI X-Ray (`GlassBoxTraceView`), lazy **Hybrid RAG Socratic AI Tutor** drawer (`SocraticMentorDrawer` with 1-click "Ask AI Tutor why this failed"), and unified `AccountHubView` (`Profile`, `Workspace Settings`, `Account Lifecycle`). Edge Nginx blocks `/api/admin*`, `/api/moderators*`, `/api/attackers*`, `/api/defenders*`, `/api/activity*`, and `/api/reports*` (`404`), and `npm run verify` guarantees zero Ops bundle leakage.
- **Operations Console Origin (`http://localhost:8443` -> `dist/ops/`):** Serves the isolated **Ops Governance V2 / V2.1** portal (`OpsSidebarShell`) with modular Admin (4-page) and Moderator (6-page) workspaces, 6 real-data Recharts visualizations (lazy-loaded with 0 preload bytes on `/login`), Cohort Readiness & Medium-Blacklist Trap telemetry, challenge authoring, user governance, and DDE-safe CSV exports behind FastAPI's centralized RBAC/ABAC/ReBAC policy engine (`backend/policy.py`).
- **Control & Data Planes:** FastAPI (`backend/main.py` + `middleware.py` + `routers/{auth,learner,ops}.py` on `:8000`) and PostgreSQL 16 (`app_db` on `app_internal`, host `:5433` -> `:5432` when local Postgres occupies `5432`).
- **Exact 9 Docker Containers (`docker-compose.yml`):**
  1. `app_db` (PostgreSQL 16 on `app_internal`)
  2. `dvwa_db` (MariaDB 10.4 on `range_isolated`, `internal: true`)
  3. `dvwa` (`vulnerables/web-dvwa` zero-egress on `range_isolated`)
  4. `range_proxy` (read-only Nginx proxy `127.0.0.1:8081` <-> `range_isolated`)
  5. `modern_range` (non-root read-only Python REST/GraphQL range on `modern_range_isolated`, `internal: true`)
  6. `modern_range_proxy` (read-only Nginx proxy `127.0.0.1:8082` <-> `modern_range_isolated`)
  7. `ai_range` (non-root read-only deterministic Python AI/RAG/MCP/SOC range on `ai_range_isolated`, `internal: true`, zero API keys)
  8. `ai_range_proxy` (read-only Nginx proxy `127.0.0.1:8083` <-> `ai_range_isolated`)
  9. `gateway` (dual-origin BFF Nginx gateway on `127.0.0.1:8080` & `127.0.0.1:8443`)

---

## Core System Actors

1. **Admin (`:8443`):** Platform owner governing Moderator accounts (`moderator` table), multi-range `/health/ranges` telemetry, and audit logs.
2. **Moderator (`:8443`):** Range instructor authoring/calibrating multi-engine challenges, monitoring Cohort Readiness & Medium-Blacklist Failures, managing Attacker/Defender cohorts, and exporting DDE-safe CSV reports.
3. **Attacker (`:8080`):** Red Team learner progressing through `Path 0 -> Classic Web -> Modern API -> AI/Agentic/MCP`: locating tainted sinks blindly (`low`/`medium`/`high` diffs), probing via the **HTTP Workbench**, inspecting **Glass-Box AI X-Ray** traces, using the non-spoiler **Hybrid RAG Socratic AI Tutor**, and escalating exploits against `:8081`, `:8082`, and `:8083`.
4. **Defender (`:8080`):** Blue Team learner completing **3-Gate Remediation** — `(1)` Blind Sink Locate, `(2)` Root-Cause Patch Audit Quiz (exposing AI-Copilot blacklist traps without spoiler leaks), and `(3)` Multi-Tier + Live Cohort Exploit Replay across target tiers (`low`/`medium`/`high`/`impossible` or `v1`–`v4`) plus cross-stack fixes (`PHP`/`Python`/`Node`).

---

## Database Schema (Permanently Re-Frozen 8 Tables v2 — `backend/models.py`)

- `admin` (`admin_id`, `username`, `email`, `password`, `created_at`)
- `moderator` (`moderator_id`, `admin_id` *(indexed FK)*, `username`, `email`, `password`, `created_at`)
- `attacker` (`attacker_id`, `moderator_id` *(indexed FK)*, `username`, `email`, `password`, `age` *(nullable, `CHECK 13..120`)*, `accepted_terms_version`, `accepted_terms_at`, `created_at`)
- `defender` (`defender_id`, `moderator_id` *(indexed FK)*, `username`, `email`, `password`, `age` *(nullable, `CHECK 13..120`)*, `accepted_terms_version`, `accepted_terms_at`, `created_at`)
- `challenges` (`challenge_id`, `moderator_id` *(indexed FK)*, `title`, `vulnerability_type`, `difficulty`, `dvwa_page_ref`, `reference_payload`)
- `attempts` (`attempt_id`, `attacker_id` *(indexed FK)*, `challenge_id` *(indexed FK)*, `payload_used`, `target_security_level` *(default `'low'`)*, `status`, `timestamp` *(indexed)*, `score_earned`)
- `defenses` (`defense_id`, `defender_id` *(indexed FK)*, `challenge_id` *(indexed FK)*, `security_level_applied`, `verified`, `timestamp` *(indexed)*, `score_earned`)
- `alerts` (`alert_id`, `challenge_id` *(indexed FK)*, `alert_type` *(indexed)*, `message`, `timestamp` *(indexed)*)

---

## Quickstart, Testing & Verification (Windows PowerShell 5.1)

Ensure `.env` defines non-empty plane signatures (`CYBERFORGE_PUBLIC_PLANE_SIG` and `CYBERFORGE_OPS_PLANE_SIG`) matching FastAPI before booting `gateway`.

```powershell
# 1. Start the 9-container Docker stack (Postgres, DVWA, Modern Range, AI Range, Proxies, Gateway)
docker compose up -d --remove-orphans
docker compose ps

# 2. Start the FastAPI control plane on :8000
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --host 0.0.0.0 --port 8000

# 3. Run the full backend security, curriculum, sandbox & pedagogy test suite
.\.venv\Scripts\python.exe -m unittest discover -s backend/tests -v

# 4. Run full frontend verify (oxlint + dual Vite builds + bundle/Nginx/storage isolation gate)
npm run verify
```

---

## 3-Tier Documentation Ownership Index

| Tier | Scope | Canonical Files |
| :--- | :--- | :--- |
| **Tier 1 · Agent & Repo Entry** | Agent guardrails, commands, project overview | [AGENTS.md](AGENTS.md), [CLAUDE.md](CLAUDE.md), [README.md](README.md) |
| **Tier 2 · Product, Brand & UI Specs** | Personas, 7 Security Rings, typography, tokens, visual system | [PRODUCT.md](PRODUCT.md), [PRODUCT_CHARTER.md](PRODUCT_CHARTER.md), [DESIGN.md](DESIGN.md), [docs/BRAND_AND_DESIGN_SYSTEM.md](docs/BRAND_AND_DESIGN_SYSTEM.md) |
| **Tier 3 · Architecture, Contracts & Continuity** | System topology, ADRs, range/ops contracts, QA/demo runbooks, active handoff & plans | [docs/architecture.md](docs/architecture.md), [docs/adr/ADR-001-dual-plane-and-schema-freeze.md](docs/adr/ADR-001-dual-plane-and-schema-freeze.md), [backend/targets/CONTRACT.md](backend/targets/CONTRACT.md), [src/ops/CONTRACT.md](src/ops/CONTRACT.md), [docs/qa/MANUAL_QA_CHECKLIST.md](docs/qa/MANUAL_QA_CHECKLIST.md), [docs/qa/DEMO_RUNBOOK.md](docs/qa/DEMO_RUNBOOK.md), [docs/PROJECT_MEMORY_HANDOFF.md](docs/PROJECT_MEMORY_HANDOFF.md), [docs/plans/task.md](docs/plans/task.md) |
