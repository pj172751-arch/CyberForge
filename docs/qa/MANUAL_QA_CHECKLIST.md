# CyberForge Manual QA Checklist (Release Gate)

Run before tagging or releasing any milestone:

## 1. Automated Verification Gates
- [ ] Backend unit, pedagogy, sandbox & policy suite passes (`38+` tests across `6` test files):
  `.\.venv\Scripts\python.exe -m unittest discover -s backend/tests -v`
- [ ] Frontend lint, dual builds & bundle isolation pass: `npm run verify` (`ZERO_LEAKS_OK`)
- [ ] Slop/UI hygiene check passes cleanly: `node C:\Users\shahj\.gemini\config\skills\impeccable\scripts\detect.mjs --json src` (`[]`)
- [ ] Schema freeze intact: `git diff --name-only backend/models.py` outputs nothing

## 2. Live Infrastructure & Container Isolation (7 Containers)
- [ ] `docker compose ps` shows all 7 containers healthy/up: `app_db`, `dvwa_db`, `dvwa`, `range_proxy`, `modern_range`, `modern_range_proxy`, `gateway`
- [ ] DVWA zero egress verified (`range_isolated` `internal: true`): `docker exec cyberforge-dvwa curl -sI -m 3 https://1.1.1.1` times out / fails
- [ ] DVWA host access works via `http://127.0.0.1:8081/login.php` (`range_proxy`)
- [ ] Modern Range zero egress verified (`modern_range_isolated` `internal: true`): outbound network call from `cyberforge-modern_range` fails (unreachable)
- [ ] Modern Range host proxy health passes: `http://127.0.0.1:8082/health` returns `200` `{"status":"ok"}`
- [ ] Combined range health endpoint (`GET /health/ranges`) reports both `dvwa` (`:8081`) and `modern` (`:8082`) reachable, with `8s` singleflight cache and Admin-only `?force=1` bypass

## 3. Dual-Origin Functional QA & Session Cohesion
- [ ] **Public Origin (`http://localhost:8080`, `1440x900` & `390x844`):**
  - [ ] Landing/Auth routes cleanly; `Keep me signed in (7 days)` (`remember_me`) controls persistent vs session cookie lifetime; clicking `/ops` or Moderator/Admin returns blocked feedback on public origin
  - [ ] Multi-tab session sync (`sessionSync.js`): concurrent tab reloads / token refresh succeed without false reuse logout; logging out in one tab logs out sibling tabs cleanly
  - [ ] Inline 2-click `Sign Out -> Confirm?` clears cookies and displays clean sign-out confirmation; browser Back after sign-out does not resurrect stale pages (`no-store` + `bfcache` check)
  - [ ] `/home` 19-module 3D Hub (`All` / `Classic Web` / `Modern API` filters, range status popover, `Resume` CTA) & `/tracks` load cleanly
  - [ ] Attacker: Sink locator, `HttpWorkbench` probe + draft recovery, Mystery Mode CWE classify, exploit execution (`low` -> `high` -> `impossible` / `v1`..`v4`) across both DVWA (`:8081`) and Modern API (`:8082`), `429` warning banner preserves payload input, `?tier=` / `?mystery=1` preserved across reload
  - [ ] Defender: Source inspection, hardening (`low` -> `impossible` / `v1`..`v4`), `?mystery=1` Blind Capstone mode, verified defense logging, no dead `RECON` filter chip
- [ ] **Ops Origin (`http://localhost:8443`):**
  - [ ] Admin: Moderator management, Infrastructure Ledger `/health/ranges` (`:8081` + `:8082`) cached age badge + forced refresh (`?force=1`), 12h Ops refresh TTL
  - [ ] Moderator: Challenge CRUD, Cohort Readiness matrix, cohort monitoring, authenticated CSV export (`/api/reports/export`), 2-click Sign Out confirms clean cookie clearing
- [ ] Zero uncaught browser console errors or failed critical assets across both origins
