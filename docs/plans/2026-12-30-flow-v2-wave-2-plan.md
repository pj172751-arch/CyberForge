# CyberForge `FLOW-V2 · Wave 2` Plan (Approved `2026-12-30`)

> **Status:** Approved & In Execution (Option A + Remove Infra/Docker/Egress/DB Exposure Everywhere on `:8080`)  
> **Previous Wave:** `FLOW-V2 · Wave 1` committed & pushed to `origin/main` at `69ff73a`  
> **Frozen Invariants (0 Edits):** `backend/models.py`, `infra/nginx/gateway.conf.template`, `index.html`, `package.json`, `src/ops/**`

## 1. Goals
1. **Remove ALL Infrastructure / Docker / Egress / DB Exposure from `:8080`:**
   - Delete `useRangeHealth()`, `deriveRangeState()`, `getRangeStatusMeta()`, `/health/db` + `/health/ranges` + `/health/dvwa` polling, and the `Practice Environment` status popover from `src/public/layout/LearnerSidebarShell.jsx` (container/DB/egress health belongs strictly on `:8443` `src/ops/**`).
   - Scrub Docker, container, egress, PostgreSQL, FastAPI, MariaDB, iptables, and runtime-telemetry wording from all public marketing, auth, legal, 3D map, error, and learner console surfaces (`AttackerConsole`, `DefenderConsole`, `LabVisualizer`, `GlassBoxTraceView`, `TopicCourseRoom`, `FallingPhysics`, `RolePosterBackdrop`, `App.jsx`, `PublicAuthView`, `PublicSiteLayout`, `PublicHomePage`, `RangesPage`, `siteData.js`, `SocraticMentorDrawer`).
2. **Slim Clickable 4-Step Lab Mission Guide (`Option A`):**
   - `[NEW] src/public/learning/LabStepRail.jsx` (`<=115` LOC, fenced in `FORBIDDEN_OPS_TOKENS`), derived strictly from server-confirmed lab state (`sinkLocated`, `probed`/`patchPassed`, `solved`/`verified`):
     - Attacker: `1. Find Weak Line -> 2. Safe Probe -> 3. Solve Lab -> 4. Transfer`
     - Defender: `1. Find Weak Line -> 2. Patch Audit -> 3. Apply & Verify -> 4. Transfer`
   - **Option A:** auto-opens on a learner's first 2 live labs (`completedLabCount < 2`), then auto-tucks into a compact `Guide (x/4)` pill button (re-openable anytime; manual toggle persisted in allowlisted `sessionSync` `labGuidePref: 'auto' | 'open' | 'hidden'`, zero DB edits).
3. **Close Wave 1 Rough Edges (`ponytail full`, UX, A11y & Reliability):**
   - `[NEW] src/public/learning/lessonPrimitives.jsx` (`renderInlineCode`, `TaintPipelineGrid`, `ExplainSimplerButton`) reused across `LessonConceptView`, `FoundationSandboxUnit`, `TopicCourseRoom` (`WalkthroughPane`), and `CourseMiniExam`.
   - Mobile `390x844` `Syllabus` header deduplication in `TopicCourseRoom.jsx`.
   - `SocraticMentorDrawer.jsx` + `learnerApi.js`: `AbortController` canceling mid-flight requests on `contextKey` switch/unmount (ignoring `AbortError`), `Tab`/`Shift+Tab` dialog focus trap, and clean auto-sent scroll alignment.
   - Soften residual Day-0 jargon in `A00`/`D00` exams and `foundations.json` (`L0.2`–`L0.4`).
   - Pydantic `@model_validator` enforcing unique option IDs + `correct_id`/`correct_option_id` membership on `FoundationStepCheck`, `PredictCheckSpec`, `PatchQuizSpec`, and `filter_sandbox is not None` for `filter_bypass` labs in `backend/curriculum/schema.py` (with negative unit tests).
   - 5-retry exponential backoff around atomic `Path.replace()` in `backend/rag_indexer.py` for transient Windows `WinError 5`.

## 2. Verification Protocol
- Gate 1: `py_compile` + full `backend/tests` unittest suite (including new negative schema validator tests).
- RAG Index: `python -m backend.rag_indexer` x2 (`status: "ok"`, zero `WinError 5`, `indexed_new: 0` on 2nd run).
- Gates 2–5: `npm run verify` (`oxlint 0/0`, `<500 KB` chunks, `ZERO_LEAKS_OK`).
- Gate 6: `detect.mjs []`, non-ops grep sweep confirming zero `docker`/`container`/`egress`/`postgres`/`mariadb`/`fastapi`/`DVWA`/`:8081`/`:8082`/`:8083` leaks, frozen files diff empty.
- Gate 7: Live dual-viewport browser E2E (`1440x900` & `390x844` on `:8080`, verifying `xss_d`/`upload` `HttpWorkbench` flow without `:8081` links, Option A `LabStepRail`, mobile `Syllabus` dedup, inline `<code>`, focus trap, `remaining_synthetic=0`).
- Two-Pass Review: Fresh-context `research` second-opinion audit -> CodeRabbit CLI `--agent --uncommitted --include-untracked` -> Pass 2 fixes -> 1 CodeRabbit re-review -> 4/4 `/swarm` (`medium`) sign-off.
- Uncommitted at completion awaiting founder review.

## 3. Deferred to Wave 3
- `/alerts` & `/attempts` 1-click replay jump-backs.
- `:8443` Ops `?challenge=` URL deep links.
