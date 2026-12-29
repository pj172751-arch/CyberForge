# CyberForge `FLOW-V2 · Wave 3` Plan (Approved `2026-12-30`)

> **Status:** Approved & In Execution (Q1 = Recommended, Q2 = Recommended)  
> **Previous Wave:** `FLOW-V2 · Wave 2` committed & pushed to `origin/main` at `2d73458`  
> **Swarm Brainstorm:** `#530`–`#534` (`@psych-questioner`, `@cto-architect`, `@bar-raiser`, `@edtech-architect`, all `medium`, read-only)  
> **Frozen Invariants (0 Edits):** `backend/models.py`, `infra/nginx/gateway.conf.template`, `index.html`, `package.json` · **Zero backend Python/DB edits, zero new deps** (`ponytail full`).

## 1. Approved Founder Decisions
- **Q1 (History Replay `/attempts` → Studio):** Pre-fill the learner's previous payload into the input box on the exact difficulty tier it ran on (`low | medium | high`, never `impossible`, clamped `<= 4000` chars, **never auto-submitted**), with a quiet `"Draft loaded from Attempt #N"` cue.
- **Q2 (Return Context Strip `/alerts`, `/attempts`, `/defenses` → Studio):** Show a compact 1-line context strip (`<=34px`) with the incident/attempt/defense label, short summary, 1-click **`← Back to Alerts / Attempts / Defenses`** button (strictly allowlisted `returnFrom`), and dismiss `×`.

## 2. Scope
1. **Learner Replay & Alert Loop Closure (`:8080`):**
   - `AttackerConsole.jsx`: honor `item.target_security_level` on Replay, pass ephemeral Router/in-memory `replayContext` (never `?payload=` in URLs), render 1-line return strip + `"Draft loaded from Attempt #N"` cue, clear stale `auditedLine` on `Locate Sink` tier switch (`line 1340`), track `transferViewed` for `LabStepRail` Step 4, and replace raw `dvwa_page_ref` displays with `formatLabRoute()`.
   - `DefenderConsole.jsx`: pass incident/defense origin context from `/alerts` & `/defenses` (strictly allowlisted `returnFrom`), render 1-line return strip, clear stale line selection on `Locate Sink` tier switch, track `transferViewed` for `LabStepRail` Step 4, and replace raw `dvwa_page_ref` displays with `formatLabRoute()`.
2. **Final `:8080` Leak Scrub & Wave 2 Craft Polish:**
   - `learningUtils.js`: pure `formatLabRoute(rawRef)` (`vulnerabilities/sqli/` → `/web/sqli`, `modern/idor_bola` → `/api/idor-bola`, `ai/prompt_inject` → `/ai/prompt-inject`) + use in `normalizeProgressiveHints`.
   - `LabVisualizer.jsx`: mask `python-httpx/...` → `CyberForge-LabClient/1.0` in `Outbound Request Wire` `user-agent` header display.
   - `LabStepRail.jsx`: accept `transferViewed` prop so Step 4 (`Transfer`) marks done only after opening the `Transfer` debrief tab post-solve/verify.
   - `SocraticMentorDrawer.jsx`: replace `60ms` `setTimeout` focus on open with `window.requestAnimationFrame`.
3. **Ops Governance `:8443` URL Deep Links (Strictly Isolated in `src/ops/**`):**
   - `opsUtils.js`: pure validators `parsePositiveIntParam` & `parseActivityTypeParam`.
   - `ModeratorWorkspace.jsx`: derive `/moderator/activity` `challenge` & `type` filters from URL search params, fail-closed on out-of-cohort IDs, wire `onOpenLabActivity` → `?challenge=<id>`, and add `onInspectLab` → `/moderator/challenges?challenge=<id>`.
   - `ModeratorChallengesTab.jsx`: auto-open/sync Inspect/Edit drawer via `?challenge=<id>`, fail closed & strip param if invalid/out-of-cohort, clear param on drawer close.
   - `ModeratorReadinessTab.jsx` & `ModeratorActivityTab.jsx`: add `Inspect Lab` action pointing to `/moderator/challenges?challenge=<id>`.

## 3. Verification Protocol (Single Unified Final `/swarm` Sign-Off)
- Gate 1: Full `backend/tests` unittest suite (`71/71 OK`).
- Gates 2, 3, 5: `npm run verify` (`oxlint 0/0`, `<500 KB` max chunk, **`ZERO_LEAKS_OK`**).
- Gate 4: Frozen files diff (`backend/models.py`, `gateway.conf.template`, `index.html`, `package.json`) empty.
- Gate 6: `detect.mjs` clean, static grep confirming zero raw `dvwa_page_ref` / `python-httpx` renders in `:8080` UI, fresh-context second-opinion review + CodeRabbit CLI `--agent --uncommitted --include-untracked`.
- Gate 7: Dual-origin live browser E2E (`:8080` Attacker + Defender + `:8443` Moderator deep links, `remaining_synthetic=0`) **before** 1 unified final 4-way `/swarm` sign-off.
- Uncommitted at completion awaiting founder approval to commit/push.
