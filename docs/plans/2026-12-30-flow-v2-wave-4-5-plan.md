# CyberForge `FLOW-V2 · Wave 4 + Wave 5` Plan (Approved `2026-12-30`)

> **Status:** Approved & In Execution (Q1 = Recommended: side-by-side `"Coach Red (N)"` & `"Coach Blue (N)"` buttons)  
> **Previous Wave:** `FLOW-V2 · Wave 3` committed & pushed to `origin/main` at `48c0203`  
> **Swarm Brainstorm:** `#542`–`#546` (`@bar-raiser`, `@psych-questioner`, `@cto-architect`, `@edtech-architect`, all `medium`, read-only)  
> **Frozen Invariants (0 Edits):** `backend/models.py`, `backend/**`, `infra/nginx/gateway.conf.template`, `index.html`, `package.json` · **Zero new deps** (`ponytail full`).

## 1. Wave 4 Delta — Learner Launchpads & Return-Filter Recovery (`:8080`)
- **`src/App.jsx`:** Format 3D Mission Hub transition curtain `trackLabel` with `formatLabRoute(challenge.dvwa_page_ref)`.
- **`src/components/console/AttackerConsole.jsx`:**
  - Pre-hydrate `useCourseCatalog` on `/attempts` so `inferCourseIdForChallenge` attaches `?course=<courseId>` (omitted when `null`).
  - Dynamic CTA labels: `Replay · Medium` / `Replay · High` (or `Replay` on `low`) in table rows, and `Replay on {Tier}` in the slide-over footer.
  - Sync discrete `/attempts` filters (`?status=all|success|failed`, `?challenge=<id>`) via `useSearchParams` (`replace: true`, never free-text search) and pass sanitized `returnSearch` so **`← Back to Attempts`** drops back into the exact filtered slice.
- **`src/components/console/DefenderConsole.jsx`:**
  - Pre-hydrate `useCourseCatalog` on `/defenses` & `/alerts` so `?course=<courseId>` stays wired.
  - Extend `selectChallenge` with `initialTier` (clamping `'impossible'` to `'high'` unless the row is server-verified!) and `initialSubTab: 'remediate'` (never auto-applies, never bypasses 3-Gate).
  - Upgrade CTAs to **`Re-Verify · {Tier}`** (`/defenses`) and **`Investigate & Harden`** (`/alerts`).
  - Sync discrete `/defenses` (`?verified=`, `?level=`) and `/alerts` (`?type=`) filters via `useSearchParams` (`replace: true`) and preserve allowlisted `returnSearch` on **`← Back to Defenses`** / **`← Back to Alerts`**.

## 2. Wave 5 — Ops Governance `:8443` Cross-Tab Deep Links (`src/ops/**` Only)
- **`src/ops/opsUtils.js`:** Pure allowlist validators `parseAuditFilterParam`, `parseRedTriageParam`, `parseBlueTriageParam`, and `isRagStatusDegraded`.
- **`AdminWorkspace.jsx` + `AdminOverviewTab.jsx` + `AdminAuditTab.jsx`:**
  - Reuse fetched `ragStatus` in `AdminOverviewTab`; render conditional **AI Tutor RAG Index Needs Sync** card only when degraded/incomplete/mismatched linking to `/admin/infrastructure`.
  - Make **Recent Governance Events** rows accessible `<button>` items linking to `/admin/audit?filter=governance` or `?filter=recon`.
  - Sync `AdminAuditTab` `filterId` to `?filter=` (`useSearchParams`, strict allowlist, `replace: true`).
- **`ModeratorWorkspace.jsx` + `ModeratorOverviewTab.jsx` + `ModeratorAttackersTab.jsx` + `ModeratorDefendersTab.jsx`:**
  - Priority Attention Queue renders side-by-side **`Coach Red (N)`** → `/moderator/attackers?triage=stuck` and **`Coach Blue (N)`** → `/moderator/defenders?triage=guidance` (Q1 = Recommended).
  - Make **Recent Class Telemetry** rows accessible `<button>` items linking to `/moderator/activity?challenge=<id>&type=<kind>` (cohort-validated).
  - Sync `ModeratorAttackersTab` (`?triage=all|stuck|idle|top`) and `ModeratorDefendersTab` (`?triage=all|guidance|idle|top`) via `useSearchParams` (`replace: true`).

## 3. Verification Protocol
- Gate 1: Full `backend/tests` unittest suite (`71/71 OK`).
- Gates 2, 3, 5: `npm run verify` (`oxlint 0/0`, `<500 KB`, `ZERO_LEAKS_OK`).
- Gate 4: Frozen files diff (`backend/`, `gateway.conf.template`, `index.html`, `package.json`) empty.
- Gate 6: `detect.mjs` clean + fresh-context second-opinion review + CodeRabbit CLI (`--agent --uncommitted --include-untracked`).
- Gate 7: Live dual-origin E2E (`:8080` Attacker/Defender + `:8443` Admin/Moderator, `remaining_synthetic=0`) **before** 1 unified final 4-way `/swarm` sign-off.
- Uncommitted until explicit founder approval to commit/push.
