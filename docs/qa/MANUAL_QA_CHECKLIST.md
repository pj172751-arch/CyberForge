# CyberForge Manual QA Checklist (Release Gate)

Run before tagging or releasing any milestone:

## 1. Automated Verification Gates
- [ ] Backend unit & policy suite passes: `.\.venv\Scripts\python.exe -m unittest discover -s backend/tests -v`
- [ ] Frontend lint, dual builds & bundle isolation pass: `npm run verify` (`ZERO_LEAKS_OK`)
- [ ] Slop/UI hygiene check passes cleanly: `node C:\Users\shahj\.gemini\config\skills\impeccable\scripts\detect.mjs --json src` (`[]`)
- [ ] Schema freeze intact: `git diff --name-only backend/models.py` outputs nothing

## 2. Live Infrastructure & Container Isolation
- [ ] `docker compose ps` shows `app_db`, `dvwa_db`, `dvwa`, `range_proxy`, `public_gateway`, `ops_gateway` healthy/up
- [ ] DVWA zero egress verified: `docker exec cyberforge-dvwa curl -sI -m 3 https://1.1.1.1` times out / fails
- [ ] DVWA host access works via `http://localhost:8081` (`range_proxy`)

## 3. Dual-Origin Functional QA
- [ ] Public Origin (`http://localhost:8080`, `1440x900` & `390x844`):
  - [ ] Landing & 3D Hub load cleanly; clicking `/ops` or Moderator/Admin returns blocked feedback on public origin
  - [ ] Attacker: Sink locator, HTTP Workbench probe, Mystery Mode CWE classify, exploit execution (`low` -> `high` -> `impossible`), `429` warning banner preserves payload input
  - [ ] Defender: Source inspection, DVWA security level hardening, verified defense logging, no dead `RECON` filter chip
- [ ] Ops Origin (`http://localhost:8443`):
  - [ ] Admin: Moderator management, Infrastructure Ledger `/health/dvwa` cached age badge + forced refresh (`?force=1`)
  - [ ] Moderator: Challenge CRUD, cohort monitoring, authenticated CSV export (`/api/reports/export`), logout confirms clean cookie clearing
- [ ] Zero uncaught browser console errors or failed critical assets across both origins
