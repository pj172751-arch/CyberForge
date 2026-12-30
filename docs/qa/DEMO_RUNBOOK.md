# CyberForge — Sem-5 Submission & Viva Live Demo Runbook

> **Target:** 5-minute live evaluation covering all **4 personas**, **3 zero-egress container ranges**, **dual-origin isolation (`:8080` vs `:8443`)**, and the **frozen 8-table PostgreSQL schema**.  
> **Shell:** Windows PowerShell 5.1 (avoid bash `&&` / `||`).

---

## 1. 10-Minute Pre-Demo Preflight

### 1.1 Environment Checklist (`.env`)
Verify `.env` exists (never commit it) and defines:
- `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, and `POSTGRES_PORT` (`5433` if local Windows Postgres occupies `5432`, else `5432`)
- `JWT_SECRET` (`>= 32` chars) and `CYBERFORGE_GATEWAY_SECRET` (`>= 32` chars)
- `CYBERFORGE_PUBLIC_PLANE_SIG` and `CYBERFORGE_OPS_PLANE_SIG` (derived from `CYBERFORGE_GATEWAY_SECRET` — see `.env.example` one-liner)
- `DVWA_BASE_URL=http://127.0.0.1:8081`, `MODERN_RANGE_BASE_URL=http://127.0.0.1:8082`, `AI_RANGE_BASE_URL=http://127.0.0.1:8083`
- `SEED_ADMIN_*` and `SEED_MOD_*` for automatic Ops account seeding on FastAPI startup

### 1.2 Start All 9 Docker Containers
```powershell
docker compose up -d --remove-orphans
docker compose ps
```
Confirm all **9 containers** are `Up`: `app_db` (healthy), `dvwa_db`, `dvwa`, `range_proxy`, `modern_range`, `modern_range_proxy`, `ai_range`, `ai_range_proxy`, and `gateway`.

### 1.3 Start FastAPI Control Plane (`:8000`)
In a separate terminal:
```powershell
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --host 0.0.0.0 --port 8000
```

### 1.4 Health & Zero-Egress Proof Checks
```powershell
# Host proxy reachability (all 3 must return 200):
(Invoke-WebRequest -Uri "http://127.0.0.1:8081/login.php" -TimeoutSec 5).StatusCode
(Invoke-WebRequest -Uri "http://127.0.0.1:8082/health" -TimeoutSec 5).Content
(Invoke-WebRequest -Uri "http://127.0.0.1:8083/health" -TimeoutSec 5).Content

# Combined FastAPI range health check (dvwa + modern + ai):
(Invoke-WebRequest -Uri "http://127.0.0.1:8000/health/ranges" -TimeoutSec 5).Content

# Zero-egress containment proof (MUST FAIL / TIME OUT):
docker exec cyberforge-dvwa curl -sI -m 3 https://1.1.1.1

# Offline test & schema freeze proof (run before demo — expect 71/71 across 9 test files; RAG index 378/378 chunks when GEMINI_API_KEY is configured):
$env:TESTING = "1"
.\.venv\Scripts\python.exe -m unittest discover -s backend/tests -v
git diff --name-only backend/models.py
```

---

## 2. Demo Accounts Setup

- **Admin & Moderator (`http://127.0.0.1:8443/login`):** Automatically seeded by `backend/seed.py` from `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` and `SEED_MOD_EMAIL` / `SEED_MOD_PASSWORD` in `.env` (no self-signup on `:8443`).
- **Attacker & Defender (`http://127.0.0.1:8080/signup`):** Register fresh demo accounts (e.g., `demo_attacker`, `demo_defender`) or reuse prepared demo accounts. Use separate browser windows/profiles if keeping Attacker and Defender logged in simultaneously (Ops `:8443` already uses isolated `cyberforge_ops_*` cookies).

---

## 3. 5-Minute Live Viva Script

### `0:00–1:00` · Entry & Dual-Origin Security Boundary
1. Open `http://127.0.0.1:8080` — show the public learner entry and explain the split build (`dist/public` on `:8080` vs `dist/ops` on `:8443`).
2. Prove public-edge isolation by hitting `http://127.0.0.1:8080/api/admin/stats` in a tab or PowerShell:
   ```powershell
   try { Invoke-WebRequest -Uri "http://127.0.0.1:8080/api/admin/stats" -TimeoutSec 5 } catch { $_.Exception.Response.StatusCode.value__ }
   ```
   Expected: **`404`** (blocked at Nginx edge before reaching FastAPI).
3. Sign in as **Attacker** -> land on `/dashboard` showing role-native courses (`A00..A12`, `25` total across both learner roles and `4` paths) inside the headerless `LearnerSidebarShell`.

### `1:00–2:00` · Engine 1 (`:8081` Classic Web DVWA — SQL Injection)
1. Highlight a beginner-first visual concept lesson (`LessonConceptView` / `FoundationSandboxUnit` with `Explain this simpler (AI Tutor)`), then open **Broken Login** (`Web Lab`, masked wire `/web/sqli` + `http://web-lab.local` with zero Docker/infra exposure on `:8080`).
2. Point out the `.cf-darkroom` 4-tier PHP source viewer (`low` / `medium` / `high`) inside `ResizableSplitPane` (`32%–68%`) and the guided **`LabStepRail`** step tracker.
3. Click the vulnerable sink line (**Blind Sink Locate**), send a non-scoring **Probe** in `HttpWorkbench` (unlocking Hint Tier 2 cleanly), click **Ask AI Tutor why this failed** if a probe misses to show grounded Socratic coaching with live line citations, then execute `' OR '1'='1` on `low` -> show the octagonal **`EXPLOIT VERIFIED`** stamp, live HTTP wire trace, and 1-click **`Replay · {Tier}`** from `/attempts`.

### `2:00–3:00` · Engine 2 (`:8082` Modern API) + Engine 3 (`:8083` AI/RAG/MCP X-Ray)
1. Briefly open a Modern REST/GraphQL lab (`modern/idor_bola/` or `modern/jwt_auth/`) to show `v1..v4` Python handlers and JSON/JWT inspection.
2. Jump to an AI lab (`ai/prompt_inject/` or `ai/mcp_tool_poison/`) — note **zero API keys**, **zero egress**, `<15ms` deterministic execution.
3. Submit the starter attack payload and walk through the **4-stage Glass-Box AI X-Ray (`GlassBoxTraceView`)**:
   `1. What the AI Saw` → `2. What the AI Tried to Do` → `3. What the Safety Code Checked` → `4. What Happened`.

### `3:00–4:00` · Defender 3-Gate Remediation (`:8080`)
1. Sign in as **Defender** (`D00..D11`) and open a lab (classic DVWA or AI lab).
2. Walk through all 3 gates:
   - **Gate 1:** Blind Sink Locate in `.cf-darkroom`.
   - **Gate 2:** Root-Cause Patch Audit Quiz (exposes naive blocklist / AI-Copilot traps without leaking answer keys).
   - **Gate 3:** Replay `medium` (naive blocklist **fails**) vs `impossible` / `v4` (**`PATCH VERIFIED`** + `Normal Traffic OK` benign regression check on AI labs).
3. Show **Cross-Stack Transfer** (`PHP` / `Python` / `Node` side-by-side fixes + PR review checklist) plus 1-click **`Re-Verify · {Tier}`** from `/defenses` and **`Investigate & Harden`** from `/alerts`.

### `4:00–5:00` · Isolated Ops Plane (`:8443`) & Frozen Schema Proof
1. Open `http://127.0.0.1:8443` — point out the split-screen Ops login (`12h` TTL, isolated `cyberforge_ops_*` cookies) and zero Recharts preload on `/login`.
2. **Moderator:** Show `OpsSidebarShell`, Cohort Readiness charts, side-by-side **`Coach Red (N)` / `Coach Blue (N)`** triage buttons, clickable telemetry rows -> `/moderator/activity?challenge=&type=`, URL bar drilldowns (`?inspect=` / `?engine=`), and DDE-safe authenticated CSV export.
3. **Admin:** Show Overview dynamic advisor cards + clickable Governance Events -> `/admin/audit?filter=`, open **Infrastructure / Ranges** (`/health/ranges`) showing all 3 zero-egress engines (`:8081`, `:8082`, `:8083`) healthy with `8s` singleflight cache + `?force=1` refresh, plus the **RAG Tutor Knowledge Index** card (`GET /api/admin/rag/status` + **Sync RAG Index**).
4. Close with the permanently re-frozen 8-table schema v2 proof (`backend/models.py`: `admin`, `moderator`, `attacker`, `defender`, `challenges`, `attempts`, `defenses`, `alerts`, including `age` `13..120` cohort privacy & `target_security_level`).

---

## 4. Viva Troubleshooting & Post-Demo Cleanup

| Issue | Fast Fix |
| :--- | :--- |
| **`gateway` exits immediately** | `CYBERFORGE_PUBLIC_PLANE_SIG` or `CYBERFORGE_OPS_PLANE_SIG` is empty in `.env`. Re-derive from `CYBERFORGE_GATEWAY_SECRET` using the command in `.env.example`, then run `docker compose up -d gateway`. |
| **DVWA reports `setup_required`** | Open `http://127.0.0.1:8081/setup.php` once and click **Create / Reset Database**; wait 5s and retry `/health/ranges`. |
| **Postgres port collision on Windows** | Local Postgres service is binding `5432`. Set `POSTGRES_PORT=5433` in `.env` and restart `docker compose up -d app_db`. |
| **Docker Desktop not running** | Start Docker Desktop first, wait until engine is green, then run `docker compose up -d --remove-orphans`. |
| **Port `8000` already in use** | Check running Python/Uvicorn process with `Get-NetTCPConnection -LocalPort 8000` and stop the old instance before restarting. |

### Post-Demo Cleanup
Remove any temporary demo learner accounts (`demo_attacker`, `demo_defender`) from the Ops Console (`:8443`) or Postgres before final submission snapshot, and confirm `git status --short` contains no `.env` or scratch artifacts.
