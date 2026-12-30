# CyberForge Manual QA Checklist (Release Gate — 9-Container Stack)

Run before tagging, demoing, or submitting any milestone:

## 1. Automated Verification Gates
- [ ] Backend unit, pedagogy, sandbox, AI-range, RAG & policy suite passes (`71` tests across `9` test files):
  `$env:TESTING = "1"; .\.venv\Scripts\python.exe -m unittest discover -s backend/tests -v`
- [ ] Python bytecode compile passes cleanly: `.\.venv\Scripts\python.exe -m compileall -q backend targets`
- [ ] Frontend lint, dual builds & bundle isolation pass: `npm run verify` (`oxlint 0/0`, `<500KB` max chunk, `ZERO_LEAKS_OK`, zero chart preload in `dist/ops/index.html`)
- [ ] Slop/UI hygiene check passes cleanly: `node C:\Users\shahj\.gemini\config\skills\impeccable\scripts\detect.mjs --json src` (`[]`)
- [ ] Motion audit passes with `0` hard errors (`✗`): `node --experimental-websocket <motion_check.mjs> --audit`
- [ ] Schema freeze v2 intact (8 tables + exact column sets): `test_frozen_8_table_schema_contract` green (`attacker`/`defender` `age` `13..120` + `accepted_terms_*`, `attempts.target_security_level`, FK/query indexes)

## 2. Live Infrastructure & Container Isolation (9 Containers)
- [ ] `docker compose ps` shows all **9 containers** healthy/up: `app_db`, `dvwa_db`, `dvwa`, `range_proxy`, `modern_range`, `modern_range_proxy`, `ai_range`, `ai_range_proxy`, `gateway`
- [ ] DVWA zero egress verified (`range_isolated` `internal: true`): `docker exec cyberforge-dvwa curl -sI -m 3 https://1.1.1.1` times out / fails
- [ ] DVWA host access works via `http://127.0.0.1:8081/login.php` (`range_proxy`)
- [ ] Modern Range zero egress verified (`modern_range_isolated` `internal: true`): outbound network check from `cyberforge-modern_range` fails (unreachable)
- [ ] Modern Range host proxy health passes: `http://127.0.0.1:8082/health` returns `200` `{"status":"ok"}`
- [ ] AI Range zero egress verified (`ai_range_isolated` `internal: true`): outbound network check from `cyberforge-ai_range` fails (unreachable)
- [ ] AI Range host proxy health passes: `http://127.0.0.1:8083/health` returns `200` `{"status":"ok"}`
- [ ] Combined range health endpoint (`GET /health/ranges`) reports all 3 engines healthy (`dvwa :8081`, `modern :8082`, `ai :8083`), with `8s` singleflight cache and Admin-only `?force=1` bypass

## 3. Dual-Origin Functional QA & Session Cohesion
- [ ] **Public Origin (`http://localhost:8080`, `1440x900` & `390x844`):**
  - [ ] Unauthenticated `M2B` `/` landing page loads cleanly with `0` authenticated `/api/*` `401` churn and `0px` horizontal overflow; clicking `/ops` or `/api/admin/stats` returns edge `404`/blocked feedback on public origin
  - [ ] Auth routes cleanly; `Keep me signed in (7 days)` (`remember_me`) controls persistent vs session cookie lifetime
  - [ ] Multi-tab session sync (`sessionSync.js`): concurrent tab reloads / token refresh succeed without false reuse logout; logging out in one tab logs out sibling tabs cleanly and resets sibling refresh window
  - [ ] Headerless `LearnerSidebarShell` (`240px <-> 64px` collapse + `[` shortcut), `ResizableSplitPane` (`32%–68%`), and unified `AccountHubView` (`Profile`, `Workspace Settings`, `Account Lifecycle` hold-to-confirm) work cleanly
  - [ ] `25` role-native courses (`A00..A12`, `D00..D11`) across `4` paths (`/dashboard`, `/courses/:courseId`) enforce cross-role `403` isolation and rate-limited Mini-Exams
  - [ ] Beginner-first `LessonConceptView` + `FoundationSandboxUnit` (`A00`/`D00`, `?unit=` URL sync, `Explain this simpler (AI Tutor)`) and `LabStepRail` guided onboarding work cleanly
  - [ ] Zero internal Docker/infra/egress wording or `/health/*` polling appears on `:8080`; wire previews use masked learner labels (`Web Lab`, `/web/sqli`, `http://web-lab.local`)
  - [ ] **1-click desktop popover `Sign Out`** (mobile header icon retains 2-click `Sign Out -> Confirm?`) clears cookies and displays clean sign-out confirmation; browser Back after sign-out does not resurrect stale pages (`no-store` + `bfcache` check)
  - [ ] `/home` 3D Hub (`All` / `Classic Web` / `Modern API` / `AI & Agentic` filters, `Resume` CTA) loads cleanly
  - [ ] Attacker: Blind Sink Locate, `HttpWorkbench` probe + draft recovery, **Ask AI Tutor why this failed** (`SocraticMentorDrawer` skeleton -> `AI Tutor · Grounded` / `Local Fallback`, `Jump to L<line>`), exploit execution (`low` -> `high` -> `impossible` / `v1`..`v4`) across DVWA (`:8081`), Modern API (`:8082`), and AI Range (`:8083` with `GlassBoxTraceView` X-Ray), `/attempts` **`Replay · {Tier}`** (preserves exact tier + `?status=`/`?challenge=` `returnSearch` recovery), `429` warning banner preserves payload input, `?tier=` preserved across reload
  - [ ] Defender: 3-Gate remediation (Blind Sink Locate -> Root-Cause Patch Audit Quiz -> Multi-Tier + Cohort Exploit Replay with `Normal Traffic OK` benign regression check on AI labs), **Ask AI Tutor why this failed** on failed defense checks, `/defenses` **`Re-Verify · {Tier}`** + `/alerts` **`Investigate & Harden`** (with `returnSearch` filter recovery), Cross-Stack Transfer (`PHP`/`Python`/`Node`), no dead `RECON` filter chip
- [ ] **Ops Origin (`http://localhost:8443` — Ops Governance V2 / V2.1 + FLOW-V2):**
  - [ ] Split-screen `/login` loads `0` Recharts preload bytes; 12h Ops refresh TTL enforced
  - [ ] `OpsSidebarShell` navigates cleanly across modular Admin (4-page) & Moderator (6-page) workspaces with single `<Select>` carets and `0px` overflow; mobile drawer `Escape` closes the open popover menu first and the drawer second; **1-click mouse-click `Sign Out (:8443)`** works on both desktop and mobile drawer (and resizing across `lg` resets drawer/menu state)
  - [ ] All 6 real-data Recharts visualizations render with `0` console/CSP/Recharts warnings; URL bar drilldowns (`?inspect=` / `?engine=`) work
  - [ ] Admin: dynamic 1/2/3-card Overview advisor grid (Engine Health, RAG Index w/ `bm25_only` copy, Unassigned Students), clickable Governance Events -> `/admin/audit?filter=`, Moderator management, Infrastructure Ledger `/health/ranges` (`:8081` + `:8082` + `:8083`) cached age badge + forced refresh (`?force=1`), **RAG Tutor Knowledge Index** card (`GET /api/admin/rag/status` + `POST /api/admin/rag/reindex` `ADMIN_RAG_REINDEX` with `409` lock handling)
  - [ ] Moderator: side-by-side `Coach Red (N)` / `Coach Blue (N)` -> `?triage=stuck`, clickable Overview telemetry -> `/moderator/activity?challenge=&type=`, Skill Gaps `Edit Lab` -> `/moderator/challenges?inspect=<id>` drawer sync, Challenge CRUD, Cohort Readiness matrix, cohort monitoring, DDE-safe authenticated CSV export (`/api/reports/export`)
- [ ] Zero uncaught browser console errors, zero HTTP `>=500`, zero failed critical assets, and all synthetic test accounts purged from Postgres
