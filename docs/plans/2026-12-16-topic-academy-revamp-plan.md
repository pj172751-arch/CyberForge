# CyberForge Structured Topic-Wise Learning App & Flow Revamp (`REV-1..REV-5`)

> **Baseline `origin/main`:** `33e04a2`
> **Frozen DB Constraint (`Gate 4`):** `backend/models.py` stays untouched (`8` relational tables; `git diff --name-only backend/models.py` empty).
> **Locked Founder Decisions (`/grill-me`):**
> - **Q1 Granularity:** Bite-sized single-topic courses (`1–2` labs each).
> - **Q2 Progression:** Guided-but-Flexible (`Concept -> Code Walkthrough -> Focus Lab -> Mini-Exam`, with optional direct jump for experienced users).
> - **Q3 Entry Landing:** Dynamic Role Dashboard (`/dashboard`) for all logged-in learners (`3D Range` `/home` 1 click away).
> - **Q4 Role-Native Syllabi:** Dedicated Attacker Offensive (`A00..A12`) vs. Dedicated Defender SOC Incident-Response & Hardening (`D00..D11`) enforced server-side with `403` cross-role isolation.

---

## 1. Dependency Graph & Execution Waves

```mermaid
flowchart TD
  REV1["REV-1: Curriculum Schema, Role Catalogs & Anti-Spoiler Loader\n(backend/curriculum/*, test_curriculum_integrity.py)"]
  REV3["REV-3: BrandMark & Modular Learning UI\n(src/public/learning/*, BrandMark.jsx, sessionSync.js)"]
  REV2["REV-2: Course & Mini-Exam APIs, Policy & Tests\n(policy.py, schemas.py, tutor_engine.py, routers/learner.py)"]
  REV4["REV-4: Routing, CommandDeck Shell, Sidebar Focus Studios & CI Firewall\n(App.jsx, publicRoutes.js, CommandDeckShell, Attacker/DefenderConsole, .oxlintrc, check_bundle_isolation)"]
  REV5["REV-5: 7 Permanent Gates, Live Dual-Origin E2E, Quality Rating & Swarm Sign-Off"]

  REV1 --> REV2
  REV1 --> REV4
  REV3 --> REV4
  REV2 --> REV4
  REV4 --> REV5
```

- **Wave 1 (Parallel):** `REV-1` (Backend Curriculum Schema & Role-Native Syllabi) + `REV-3` (BrandMark & `src/public/learning/*` Views).
- **Wave 2 (Parallel after Wave 1):** `REV-2` (API Routes, Policy Allowlist, Rate-Limited Exam Grader, Unit Tests) + `REV-4` (De-Clumped Studio Integration, Collapsible Left Course Sidebar, Routing, Static Bundle Firewall).
- **Wave 3 (`REV-5` Checkpoint):** `py_compile`, `unittest` (`42+` tests), `npm run verify` (`oxlint 0/0`, `<500 KB`, `ZERO_LEAKS_OK`), `detect.mjs` (`[]`), live FastAPI `:8000` + Docker `gateway` `:8080`/`:8443` Playwright E2E, `revamp_quality_rating.md` scoring artifact, and unanimous `/swarm` P0/P1 sign-off.

---

## 2. Locked API Contracts

### `GET /api/curriculum/courses`
- Auth: `get_current_user` + `policy.authorize(Action.TRACKS_READ, request)`
- Role-filters `role_courses.json` strictly by `current_user["role"]` (`attacker` -> `A00..A12`, `defender` -> `D00..D11`).
- Computes real Postgres progress from `challenges`, `attempts`, `defenses` and fading state from `tutor_engine._get_user_decay_state()`.

### `GET /api/curriculum/courses/{course_id}`
- Rejects cross-role `course_id` with HTTP `403` and unknown IDs with HTTP `404`.
- Masks `linked_labs` whenever `course.mystery_mode` is true and `!mystery_classified` (`title = "Mystery Target #<id>"`, `module_key = "classified"`).
- **Strictly strips `correct_id` and `explanation`** from every `mini_exam.questions` item on all `GET` responses.

### `POST /api/curriculum/courses/{course_id}/exam`
- Auth & Guardrails: `get_current_user`, `policy.authorize(Action.TRACKS_READ, request)`, `check_rate_limit("course_exam_user", f"{role}:{user_id}", 15, 60)`, Pydantic `ConfigDict(extra="forbid")`, cross-role `403`.
- Grades server-side; returns `{ course_id, passed, score, total, pass_threshold, per_question: [{ id, selected_id, correct, diagnostic }] }` without leaking unchosen `correct_id` when wrong.
- Records bounded exam pass state (`<= 10_000`, cleaned via `purge_user_pedagogy()`) in `tutor_engine.py` RAM; **zero** writes to frozen `backend/models.py`.

---

## 3. Anti-Slop, Security & De-Clumping Checklist
- Zero `lucide-react` (`@phosphor-icons/react` only), zero emojis, `>= 12px` font floor, `1px` hairlines (`#F3EFE6` / `#FAF8F3` / `#0E1014`).
- Zero `dangerouslySetInnerHTML` or `eval`; all code walkthroughs and exam snippets rendered via React `<pre><code>` / `<button>` text nodes.
- Preserve existing `HttpWorkbench`, `StudioBriefPanel`, `CrossStackTransferCard`, `LabVisualizer`, `VerdictStamp`, 3-Gate Defender remediation, `?tier=`/`?mystery=1`, and `sessionStorage` draft recovery.
- Remove floating `Dojo`, `2-Min Placement`, `60s Recall` modal clutter from header; consolidate into `A00/D00`, novice dashboard prompt, and in-course Mini-Exams + `Skills Fading`.
- Replace cramped multi-row `MissionRibbon` inside Lab Focus with a calm **collapsible left course/lab sidebar** and a single quiet `<- Back to <Course>` strip.
