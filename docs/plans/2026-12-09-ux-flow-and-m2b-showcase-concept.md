# CyberForge UX Flow Cohesion & `M2B` Editorial Front-Door Showcase — Parked Concept Dossier & Blueprint

> **Status:** **SAVED CONCEPT / PARKED IDEA — Not Yet Implemented (`DO NOT DELETE`)**  
> **Created:** `2026-12-09` · **Baseline Commit:** `076e4a5` (`Side Quest` pushed to `origin/main`)  
> **Schema Freeze:** `backend/models.py` stays strictly frozen at `8` relational tables (`admin`, `moderator`, `attacker`, `defender`, `challenges`, `attempts`, `defenses`, `alerts`)  
> **Companion Permanent Docs:** [PROJECT_MEMORY_HANDOFF.md](../PROJECT_MEMORY_HANDOFF.md) · [FORGE_01_COMPANION_CONCEPT.md](../FORGE_01_COMPANION_CONCEPT.md) · [2026-12-08-cyberforge-nextgen-academy-design.md](./2026-12-08-cyberforge-nextgen-academy-design.md) · [DESIGN.md](../../DESIGN.md)

---

## 1. Executive Summary & Why This Concept Is Parked

After committing and pushing the **Side Quest** (`076e4a5`: industry-level session persistence, cross-tab Web Locks + `BroadcastChannel` sync, RFC 9700 §4.14.2 5s refresh leeway, Blind Defender Mystery Mode, 19-module `/home` 3D Hub, URL `?tier=`/`?mystery=1`, and `HttpWorkbench` draft recovery), we conducted a read-only full-site flow audit across Public (`:8080`) and Ops (`:8443`) planes plus a visual Nano Banana design exploration.

While the proposed **Option B** architecture visually aligns with [DESIGN.md](../../DESIGN.md), **this dossier preserves the entire design, swarm critique, visual concept renders, edge-case brainstorming, and execution blueprint on disk** rather than shipping immediately, for three disciplined reasons:

1. **Protect Existing Craft Until Explicitly Prioritized:** The Side Quest cleanly stabilized navigation and session durability without crowding the existing studios; delaying UI layout additions avoids unnecessary visual churn before deciding between **Milestone 3B (`cf-ai-range :8083` OWASP LLM/RAG/MCP)** and **`M2B` Front-Door Showcase**.
2. **Modular Cherry-Picking:** Concepts `4.1`–`4.4` below are deliberately decoupled. When reactivated, we can either ship all four together or toggle off individual pieces (for instance, keeping **4.1 Editorial `/`** + **4.3 Studio Beat-Sync** while skipping **4.2 `/home` Runway Strip** if a pure obsidian WebGL hub is preferred).
3. **Zero Token Waste Across Resets:** Everything needed to resume — UI art direction, state machines, anti-spoiler invariants, A/B metrics, bundle budget enforcement, and swarm ownership slices — is captured here with exact file paths.

---

## 2. Complete Current-State End-to-End Flow Audit (Baseline `076e4a5`)

```mermaid
flowchart LR
  subgraph Public ["Public Plane (:8080) — dist/public"]
    RootAnon["/ (Unauthenticated)"] -->|"Immediate redirect (App.jsx:1051)"| Signup["/signup · /login (FallingPhysics)"]
    Signup -->|"Brand-new signup (justSignedUp=true)"| Hub["/home (Obsidian #070709 · 3D WebGL 19-Module Hub)"]
    Signup -->|"Returning login (defaultLanding)"| Tracks["/tracks (Path 0 Modal + 5 Paths -> 19 Labs)"]
    Hub -->|"1.5s KineticTypeCurtain"| Tracks
    Tracks -->|"Launch Attacker Lab"| StudioA["/studio/:id (4-Beat Tabs + .cf-darkroom)"]
    Tracks -->|"Launch Defender Lab"| StudioD["/remediate/:id (3-Gate Remediate / ?mystery=1)"]
    StudioA -->|"Top Nav / Ctrl+K"| HistA["Attempts / Alerts / Profile / Settings"]
    StudioD -->|"Top Nav / Ctrl+K"| HistD["Defenses / Alerts / Profile / Settings"]
  end

  subgraph Ops ["Isolated Ops Plane (:8443) — dist/ops"]
    OpsRoot["/ (Unauthenticated)"] --> OpsLogin["/login (Ops Governance Auth)"]
    OpsLogin -->|"moderator"| Mod["/moderator/* (Overview · Cohort Readiness · Challenges · Users · Alerts)"]
    OpsLogin -->|"admin"| Adm["/admin/* (Overview · Moderators · Health · Ranges :8081/:8082)"]
  end
```

### Multi-Perspective Swarm Audit Synthesis (`#250`–`#253`)

| Specialist Lens | Key Findings Observed in Baseline `076e4a5` | Exact Code References |
| :--- | :--- | :--- |
| **`@psych-questioner`** *(3rd-Person UX Critic, `#253`)* | 1. **Cold Credential Ambush at `/`:** Visitors, students, and instructors hitting `/` are bounced immediately to `/signup` without ever seeing real 4-tier source diffs or live Docker target depth.<br>2. **3-World Context Whiplash:** New signups traverse Vellum `/signup` -> `425vh` obsidian `#070709` WebGL `/home` -> `1.5s` `KineticTypeCurtain` -> Vellum `/tracks` -> `OnboardingDojoModal` before seeing Lab 1.<br>3. **Studio Strip Density & Tier Drift:** Novices face 7 simultaneous control strips; switching left `Target Tier` leaves the right `.cf-darkroom` `Source` viewer on a different tier unless synced.<br>4. **Ops `:8443` Read-Only Tables:** Cohort Readiness failures and Admin degraded range indicators lack 1-click drilldown links. | `src/App.jsx:1044-1056`<br>`src/components/RoleLandingPage.jsx`<br>`src/components/console/AttackerConsole.jsx`<br>`src/components/console/DefenderConsole.jsx`<br>`src/components/console/ModeratorConsole.jsx`<br>`src/components/console/AdminConsole.jsx` |
| **`@edtech-architect`** *(Pedagogical Loop, `#250`)* | 1. **Dead-End After `Predict` Check:** Passing `Predict` inside `Brief` leaves learners on a static card without a primary **"Continue to Act I ->"** button.<br>2. **Single-Tier Drop-Off:** Clearing `Low` celebrates completion, letting trainees move straight to Lab 2 without inspecting `Medium`/`High` naive-guard bypass diffs (CyberForge's primary pedagogical moat).<br>3. **Hidden `Transfer` & `Topic Rewind` Cliff:** Defenders passing `Impossible` stay on `Remediate` instead of being cued toward `CrossStackTransferCard`; clearing the last lab in a course fails to surface an inline **Course Rewind (`RecallDrillModal`)** prompt; `OnboardingDojoModal` closes to an idle atlas instead of launching Lab 01 (`sqli`). | `src/components/console/StudioBriefPanel.jsx`<br>`src/components/console/OnboardingDojoModal.jsx`<br>`src/components/console/LearningPathMap.jsx`<br>`src/components/console/RecallDrillModal.jsx` |
| **`@cto-architect`** *(Ponytail Simplicity, `#252`)* | Evaluates 3 scopes (`Option A` vs `Option B` vs `Option C`); warns against pre-`M3B` giant console refactors (`Option C`) until Engine 3 (`cf-ai-range :8083`) settles Studio UI requirements, and recommends **Option B** (1 lazy `< 100 KB` gzip `/` chunk + surgical Studio/Ops polish). | `src/App.jsx`<br>`vite.config.js`<br>`scripts/check_bundle_isolation.mjs` |
| **`@bar-raiser`** *(Security & Integrity, `#251`)* | Locks strict perimeters: anonymous `/` executes **0** authenticated `/api/*` calls (`no 401 churn`), **0** live `:8081`/`:8082` range requests, **0** Ops tokens (`ZERO_LEAKS_OK`), strict CSP/`no-store`, blind masking in `Ctrl+K` when `mystery=1 && !mystery_classified`, user-scoped dismissal keys, and zero client-trusted gate skipping. | `src/components/console/CommandDeckShell.jsx`<br>`src/shared/api/sessionSync.js`<br>`backend/models.py` |

---

## 3. Agent Skills Lifecycle Matrix (`using-agent-skills`)

When reactivating this concept for implementation, apply the exact skill workflow verified via `using-agent-skills`:

| Lifecycle Stage | Skill | Non-Negotiable Enforcement Rule |
| :--- | :--- | :--- |
| **Specify & Refine** | `brainstorming`, `spec-driven-development` | Confirm which modular concepts (`4.1`–`4.4`) are in scope before writing code; surface assumptions first. |
| **Break Down Tasks** | `writing-plans`, `planning-and-task-breakdown` | Split into parallel, non-overlapping file ownership slices (`m2b-landing`, `m2b-studio`, `m2b-ops`) under `/swarm`. |
| **UI & Taste Engineering** | `ui-ux-pro-max`, `design-taste-frontend`, `web-design-guidelines` | Strictly enforce Warm Archival Vellum (`#F3EFE6`), Crisp Paper (`#FAF8F3`), `.cf-darkroom` (`#0E1014`), Obsidian (`#070709`), `1px` hairlines, `>= 12px` floor, `@phosphor-icons/react`, zero emojis, zero neon gradients, `100dvh` desktop framing, and `>= 44px` mobile touch targets. |
| **Security & Integrity** | `security-and-hardening` | Threat-model anonymous `/` & blind `Ctrl+K` boundaries first (`STRIDE`), run `check_bundle_isolation.mjs` (`< 100 KB` gzip landing + `ZERO_LEAKS_OK`), preserve CSRF/session/schema gates. |
| **Verify & Review** | `code-review-and-quality`, `verification-before-completion`, `git-pushing` | Enforce Ponytail (`full`) line-count discipline, run full `unittest`, `npm run verify`, `detect.mjs`, live dual-origin E2E, and require unanimous `@cto-architect`, `@psych-questioner`, and `@bar-raiser` sign-off before authorized commit/push. |

---

## 4. Decision Matrix & Modularity Architecture

### 4.1 Evaluated Approaches

| Dimension | Option A · Surgical Flow Polish Only | Option B · Front-Door `M2B` `/` Showcase + Surgical Flow Polish *(Previously Selected in `/grill-me`)* | Option C · Deep Console & Ops Architecture Overhaul *(Deferred to `M4`)* |
| :--- | :--- | :--- | :--- |
| **Scope** | Concepts `4.3` + `4.4` only (keeps `/` -> `/signup` redirect). | Concepts `4.1` (`M2B /` showcase), optional `4.2` (`/home` runway), `4.3` (Studio 4-Beat & blind `Ctrl+K`), `4.4` (Ops quick-actions). | Splits 4 monolith consoles (`>2,000` LOC each) into ~16 tab sub-modules + bespoke `FORGE-01` Ops Hubs. |
| **Impact** | Smooths post-login Studio & Ops loops (~1–2 days). | Fixes BOTH cold `/` visitor trust AND in-app retention/Ops speed (~3–4 days) under frozen 8-table schema. | Long-term maintainability (~1.5–2 weeks). |
| **Ponytail Verdict** | Minimal churn; misses front-door conversion. | **Highest ROI / complexity ratio**; zero DB or backend range risk; `/` cleanly adds `M3B` AI/MCP card later. | Premature refactor before `M3B` (`cf-ai-range :8083`) settles final Studio UI needs. |

### 4.2 Modularity & Cherry-Pick Switches

Each sub-concept below operates cleanly on its own seam so future implementation can adopt all four or enable any subset:

- **Module 4.1 (`PublicLandingPage`)**: Controlled solely by unauthenticated `<Route path="/" ... />` in `src/App.jsx`. Zero dependency on `4.2`–`4.4`.
- **Module 4.2 (`/home` Onboarding Runway)**: Standalone slim bar inside `RoleLandingPage.jsx`; can be omitted (`false` / removed cleanly) if pure obsidian 3D space is preferred.
- **Module 4.3 (Studio Beat-Sync, Escalation CTAs, Course Rewind & Blind `Ctrl+K`)**: Purely localized to `AttackerConsole.jsx`, `DefenderConsole.jsx`, `OnboardingDojoModal.jsx`, and `CommandDeckShell.jsx`.
- **Module 4.4 (Ops `:8443` Quick-Actions)**: Isolated inside `src/ops` (`ModeratorConsole.jsx`, `AdminConsole.jsx`) — never touches `dist/public`.

---

## 5. Detailed Concept Design Specs & Visual References

---

### Concept 4.1 — Editorial Public `/` Showcase (`M2B`, 70/30 Student/Educator Split)

![Concept 1 — Editorial Public / Showcase (M2B)](./assets/ux-flow-concept/01-public-editorial-landing.jpg)

#### Visual & Editorial Grammar
- **Surface Hierarchy:** Warm Archival Vellum (`#F3EFE6`) primary canvas, Crisp Paper (`#FAF8F3`) `60px` sticky/top navbar and `#educators` cards, `1px` crisp hairlines (`#111317/15` subtle, `#111317/25` active controls), and `.cf-darkroom` (`#0E1014`) terminal frame on the right half of the `55/45` asymmetric hero.
- **Typography Contrast:** Condensed `Big Shoulders Display` (`REAL VULNERABILITIES.`) paired directly with italic `Newsreader` (`.font-editorial`, `White-Box Proof.`), `Bricolage Grotesque` body copy, and `JetBrains Mono` terminal code (`>= 12px` everywhere).
- **Zero Heavy Assets:** Strictly zero imports of `three`, `@react-three/*`, `matter-js`, `gsap`, or `lenis` in `src/public/landing/`. Uses pure React + CSS transitions (`prefers-reduced-motion` honored) so initial `/` first paint stays **`< 100 KB` gzip**.

#### Component Structure & Interactive Preview State Machine (`src/public/landing/PublicLandingPage.jsx`)
1. **Top Bar (`60px`):** Geometric mark + `CYBERFORGE` (`Big Shoulders Display`), quiet jump links (`#curriculum`, `#architecture`, `#educators`), `Sign In` (`/login`), and solid Risograph Vermilion (`#D92D20`) CTA `Start Free Range ->` (`/signup`).
2. **Hero Left Folio (`55%`):** Headline + concise value proposition explicitly naming CyberForge's authentic architecture (`DVWA :8081` + `Modern REST & GraphQL :8082`, 4-tier source diffs `low -> medium -> high -> impossible`, anti-spoiler checks) + primary `Launch Free Range ->` + secondary `For Educators` anchor + 3-column hairline-divided capability strip (`19 Live Labs · Web & APIs`, `4-Tier Source Diffs`, `Isolated :8443 · Ops Governance`).
3. **Hero Right `15-Second White-Box Preview` (`45%`, 100% Client-Side Simulation):**
   - Two local mode toggles inside `.cf-darkroom`:
     - **`Low (Vulnerable)`**: Highlights `$query = "SELECT first_name FROM users WHERE user_id = '$id'";` in muted vermilion; clicking **`' OR 1=1 --`** triggers pure React-state feedback displaying escaped string simulation output and a crisp tilted octagonal `EXPLOIT VERIFIED` stamp.
     - **`Impossible (PDO Patch)`**: Displays parameterized `$stmt = $pdo->prepare('SELECT first_name, last_name FROM users WHERE user_id = :id');` (`Emerald #047857` diff highlight); re-running `' OR 1=1 --` renders `BLOCKED BY PREPARED PARAMETER` (zero XSS sinks, zero `dangerouslySetInnerHTML`, zero network requests).
4. **Below-the-Fold Multi-Engine Curriculum Strip (`#curriculum`):** Compact matrix showing Path 0 (`Web & HTTP Foundations`), Path 1 (`14 Classic DVWA Modules` across 4 Tracks), Path 2 (`5 Modern REST/GraphQL Labs`: `idor_bola`, `jwt_auth`, `mass_assign`, `gql_introspect_idor`, `gql_batch_auth`), and Path 4 (`Blind Mystery Assessment`).
5. **70/30 Educator & Architecture Band (`#educators`, `#architecture`):** Dedicated crisp archival card showcasing isolated `:8443` Ops cohort governance, `medium`-blacklist trap failure analytics (`/api/moderator/cohort-readiness`), DDE-safe CSV audit exports, and `docker compose up` zero-egress container isolation.

#### Auth-Aware Routing Contract (`src/App.jsx`)
- **When `sessionStatus === 'checking'`:** Keep existing minimal `"Verifying active session..."` state untouched (prevents flash of landing page for logged-in users).
- **When `!currentUser` (`sessionStatus === 'unauthenticated'`):** Render `<Suspense fallback={...}><PublicLandingPage /></Suspense>` on `/` instead of `<Navigate to="/signup" replace />`. Unauthenticated visits to deep console paths (`/studio/5`, `/tracks`, etc.) continue redirecting to `/login?next=...` via `sanitizePublicNextPath`.
- **When `currentUser` exists:** Preserve Side Quest Smart Resume behavior untouched (`/` resolves straight to `defaultAuthLanding` — `/tracks` by default or `/home` if configured / `justSignedUp`).

---

### Concept 4.2 — Obsidian `/home` 3D Hub + Optional Slim Onboarding Runway

![Concept 2 — Obsidian /home 3D Hub + Subtle Onboarding Runway](./assets/ux-flow-concept/02-hub-3d-runway.jpg)

#### Intent & Visual Restraint
- Preserves the obsidian `#070709` WebGL particle field (`AttackerParticles` / `DefenderParticles`), `RolePosterBackdrop`, engine filter pills (`All (19)`, `Classic Web (14)`, `Modern API (5)`), and 3-column architectural module grid intact.
- Adds an optional, ultra-quiet floating bottom bar (`height ~54px`, `max-w-4xl`, `#161922` surface with `1px border-white/15`) **ONLY when BOTH conditions hold**:
  1. The learner has `0` cleared labs (`clearedCount === 0`), **and**
  2. The user-scoped dismissal flag `sessionStorage` / `localStorage` key `getUserScopedKey('cf_hub_runway_dismissed', user)` is not set.
- **Controls:**
  - Left prompt: `"New to CyberForge? Start Path 0 Foundations & Lab 01 SQL Injection"` (adapts role label cleanly for Defenders: `Lab 01 Patching & Sink Triage`).
  - Primary CTA: Compact solid `#D92D20` (Attacker) / `#1E40AF` (Defender) button `Start Lab 01 ->` navigating straight to `/tracks?open=path0` or `/studio/1` (`/remediate/1` for Defender).
  - Dismiss control: Quiet `Explore 3D Hub` button setting the user-scoped dismissal flag cleanly.
- **Data Integrity Note:** Concept render #2 displays a placeholder label `"Server-Side Request Forgery"` on card `#18`; live `RoleLandingPage.jsx` **always reads directly from `/api/curriculum/roadmap`**, where live Modules `15..19` are `idor_bola`, `jwt_auth`, `mass_assign`, `gql_introspect_idor`, and `gql_batch_auth` (with SSRF scheduled for `M4`).

---

### Concept 4.3 — Single-Frame Studio 4-Beat Momentum, Right-Pane Tier-Sync & Blind `Ctrl+K`

![Concept 3 — Single-Frame Studio 4-Beat Momentum & Tier-Sync](./assets/ux-flow-concept/03-studio-4beat-tier-sync.jpg)

#### Guided Studio Loop State Machine

```mermaid
stateDiagram-v2
  [*] --> Path0Dojo : New Learner Clicks Start Path 0
  Path0Dojo --> Lab01Brief : "Enter Lab 01 SQL Injection"
  Lab01Brief --> ExecuteOrRemediate : "Predict Answered -> Continue to Act I"
  ExecuteOrRemediate --> VerdictLow : "Low Tier Verified"
  VerdictLow --> ExecuteOrRemediate : "Inspect Medium Diff & Escalate (+1.5x) [Syncs Right Pane]"
  VerdictLow --> NextLabInCourse : "Secondary: Next Lab in Course"
  ExecuteOrRemediate --> TransferTab : "Defender Impossible Verified -> Review Cross-Stack Fix"
  NextLabInCourse --> CourseRewindModal : "Final Course Module Cleared -> Launch Topic Rewind"
```

#### Specific UI & State Contracts
1. **Numbered 4-Beat Step Spine (`Brief` -> `Execute`/`Remediate` -> `Hints`/`Patch Audit` -> `Transfer`):**
   - Visual numbering (`1. Brief`, `2. Execute`, `3. Hints`, `4. Transfer`) inside `AttackerConsole.jsx` and `DefenderConsole.jsx` keeps single-frame height unchanged while clarifying progression order.
   - Completing `Predict` inside `StudioBriefPanel.jsx` reveals an inline primary focus-switch CTA (`Continue to Execute ->` / `Continue to Remediate ->`), eliminating the `Brief` dead-end (UI tab switch only — zero server gate skipping).
2. **Post-Solve Tier Escalation & Right-Pane Sync:**
   - When an Attacker verifies `low` (or `medium`/`high` below max solved/available), the Verdict panel presents:
     - **Primary CTA:** `Inspect Medium Diff & Escalate (+1.5x) ->` (sets `targetStage` to next tier AND auto-syncs right `.cf-darkroom` `sourceTier` unless the learner manually locked a custom diff view, rendering a `Synced: medium.php` chip in the Darkroom header).
     - **Secondary CTA:** `Next Lab in Course ->`.
   - When a Defender verifies `impossible` (`Patched`), the Verdict panel highlights `Review Cross-Stack Fix (Transfer) ->` so `CrossStackTransferCard` (PHP / FastAPI / Express + PR checklist) and *"Other Side of the Wire"* debriefs are actively discovered.
3. **Course-Completion Rewind Bridge (`LearningPathMap.jsx` + Studio Verdict):**
   - Detecting `allCourseModulesCleared && course.rewind_recap` triggers a compact inline card: `"Course Complete · Launch 60s Topic Rewind"` calling `openRecallDrill(course.rewind_recap.drill_modules)`.
   - `OnboardingDojoModal.jsx` completion action upgrades from a silent `Done` close button to primary **`Enter Lab 01: SQL Injection ->`** + secondary **`Browse Track Atlas`**.
4. **Blind-Safe `Ctrl+K` Command Palette (`CommandDeckShell.jsx`):**
   - Pass pre-sanitized quick-jump challenge items from `AttackerConsole` / `DefenderConsole`.
   - Enforce a strict invariant: whenever `(mysteryMode || itemChallengeId === mysteryChallengeId) && !isMysteryClassified`, render **only** `Mystery Target #${idxNum}` across `label`, `hint`, and palette filter keywords — never leaking `vulnerability_type`, `module_key`, or `dvwa_page_ref` into the DOM.

---

### Concept 4.4 — Ops Plane (`:8443`) Quick-Action Triage Cohesion

1. **Moderator Cohort Readiness -> Challenge Matrix Deep-Link (`ModeratorConsole.jsx`):**
   - In Cohort Readiness rows showing high `medium` blocklist trap failures or zero-verify bottlenecks, add a crisp `1px`-bordered `Inspect Challenge ->` action button that switches active tab to `Challenges`, sets `searchQuery` / `selectedChallengeId` to that exact module, and opens its inspector drawer immediately.
   - Add an inline `Export Cohort Alerts CSV` trigger alongside `Cohort Readiness` using the existing DDE-safe authenticated CSV pipeline (`downloadAuthenticatedCsv` in `opsApi.js`).
2. **Admin Overview Range Action Bar (`AdminConsole.jsx`):**
   - When `dvwa (:8081)` or `modern (:8082)` reports `setup_required` or `offline` from `/health/ranges`, render a single restrained Archival Alert Strip at the top of Overview with `Open Range Topology ->` so root admins spot and navigate to broken container wiring in 1 click without crowding existing KPI cards.
3. **Alignment with `docs/FORGE_01_COMPANION_CONCEPT.md`:** These are zero-layout-churn workflow shortcuts inside the existing archival Ops tabs — leaving full visual redesigns (bespoke Ops Mission Hubs + `FORGE-01` SVG rail companion) cleanly in `M4` as planned.

---

## 6. Deep Brainstorming — Edge Cases & A/B Validation Hypotheses

### 6.1 Concrete Edge Cases Addressed Upfront

| Edge Case | Risk Without Guard | Planned Mitigation |
| :--- | :--- | :--- |
| **Anonymous `/` polling `/api/auth/me`** | Wait — App already checks session once via `fetchSessionUser()`! Careless `PublicLandingPage` side-effects or extra API calls could add `401` churn or slow first paint. | `PublicLandingPage` makes **0** `/api/*` or `:8081`/`:8082` network calls; renders purely static + local React preview state only after `sessionStatus === 'unauthenticated'`. |
| **Shared Classroom PC Multi-Account Bleed** | Student B logs in after Student A dismissed `/home` runway or viewed `Brief`. | Store runway dismissal and studio helper hints strictly under `getUserScopedKey('cf_hub_runway_dismissed', user)` in `sessionSync.js`; clear drafts cleanly on logout. |
| **`bfcache` Back From `/signup` to `/`** | Pressing Back from `/signup` after logging in across another tab could flash `/` while stale DOM restores. | Existing `App.jsx` `pageshow` (`event.persisted`) + `BroadcastChannel` (`LOGIN` event) re-hydrates session immediately and navigates authenticated users off `/` cleanly. |
| **Mystery Mode Spoiler via Search (`Ctrl+K`)** | Typing `"sqli"` in `Ctrl+K` while `?mystery=1` is open could match hidden metadata and expose the target class. | Strip real `title`, `vulnerability_type`, `module_key`, and `dvwa_page_ref` **before** building `commandGroups` passed to `CommandDeckShell`. |
| **Right-Pane Tier Sync vs Intentional Compare** | Auto-syncing right pane (`Synced: medium.php`) might fight a learner intentionally reading `low.php` vs `impossible.php` while probing `medium`. | Auto-sync fires **only** on explicit tier change or `"Inspect Medium Diff & Escalate"` click; selecting any manual source tab/tier sets `sourcePinManual = true` until reset. |
| **Mobile `390x844` Tap Targets & Stacking** | Floating `/home` bar or split Verdict CTAs could overflow horizontally or clip behind iOS sticky nav. | Force `flex-wrap`, `min-h-[44px]` controls, `w-full sm:w-auto` buttons, and single-column `p-4` collapse below `lg`, asserting `scrollWidth <= innerWidth`. |

### 6.2 A/B Evaluation Plan (For Future Verification)

| Hypothesis | Baseline (Current `076e4a5`) | Candidate (`Option B` Flows) | Success Metric |
| :--- | :--- | :--- | :--- |
| **`H1` Front-Door Comprehension** | Anon `/` -> `/signup` (`0s` product proof) | Editorial `/` + 15s Darkroom SQLi preview (`<100 KB` gzip) | First-time visitor understands live DVWA+Modern REST 4-tier proof before `/signup`, with `0` anonymous `401`/console errors |
| **`H2` Multi-Tier Escalation (`Low -> Medium`)** | Post-solve `Low` verdict offers no primary diff-escalation CTA | Primary `Inspect Medium Diff & Escalate (+1.5x) ->` synced with right `.cf-darkroom` pane | Reduced click count (`1` click instead of manual tier toggle + manual right-pane switch) and verified `medium` replay pass |
| **`H3` Blind Capstone & Ops Triage Safety** | `Ctrl+K` jumps only across top-level tabs; Cohort Readiness lacks matrix deep-link | Blind-safe module items in `Ctrl+K`; 1-click Moderator Cohort -> Challenge deep-link | Zero Mystery leaks (`Mystery Target #id` only) + 1-click jump from readiness gap to challenge calibration |

---

## 7. Security, Anti-Spoiler & Permanent Gate Contract

Any future PR implementing Concepts `4.1`–`4.4` **MUST** preserve all **7 Security Rings** and pass all **7 Permanent Gates**:

1. **Bundle Size & Token Firewall (`scripts/check_bundle_isolation.mjs`):**
   - Add `'PublicLandingPage'` to `FORBIDDEN_OPS_TOKENS` (never bundled in `dist/ops`).
   - Add an explicit gzip/raw size check ensuring the `PublicLandingPage` split chunk stays **`< 100 KB` gzip** (`500 KB` max across all chunks) with zero `three`/`matter-js`/`gsap` transitive pull.
   - Maintain `ZERO_LEAKS_OK` across `dist/public` and `dist/ops` + Nginx/Vite `/api/admin|moderators|moderator/` regex parity.
2. **Schema Freeze (`Gate 4`):** `git diff --name-only backend/models.py` MUST remain empty (`8` tables frozen).
3. **Zero Client-Side Trusted Progression:** Every Beat CTA, tier-escalation shortcut, and Dojo lab jump modifies React UI navigation/focus state **only** — backend routes (`/locate-sink`, `/verify`, `/defend`, `/mystery/classify`, `policy.authorize`) remain the sole authoritative gates.
4. **CSP, XSS & Header Hygiene:** Zero `dangerouslySetInnerHTML`, zero `eval`, zero external font/script CDNs beyond existing `index.html`, zero `text-[8..11px]` (`detect.mjs` `[]`), and `Cache-Control: no-store` preserved on auth/API responses.

---

## 8. Future Execution Blueprint (`M2B` Parallel Swarm Slices)

When authorized to build, execute strictly in 4 vertical slices under `/swarm` (`@cto-architect`, `@psych-questioner`, `@bar-raiser`, `@edtech-architect`) and Ponytail (`full`) rules:

| Slice ID | Worker Role | Exact Target Files | Verification Gate |
| :--- | :--- | :--- | :--- |
| **`M2B-1`** | `m2b-landing` | `[NEW] src/public/landing/PublicLandingPage.jsx`, `[MODIFY] src/App.jsx`, `[MODIFY] scripts/check_bundle_isolation.mjs` | `npm run verify` (`<100 KB` gz landing, `ZERO_LEAKS_OK`), `detect.mjs []`, `0` unauthenticated API calls on `/` |
| **`M2B-2`** | `m2b-hub-runway` *(optional flag)* | `[MODIFY] src/components/RoleLandingPage.jsx` | `clearedCount === 0` conditional visibility, user-scoped `cf_hub_runway_dismissed`, `390x844` `0px` overflow |
| **`M2B-3`** | `m2b-studio-flow` | `[MODIFY] src/components/console/AttackerConsole.jsx`, `DefenderConsole.jsx`, `StudioBriefPanel.jsx`, `LearningPathMap.jsx`, `OnboardingDojoModal.jsx`, `CommandDeckShell.jsx` | Sequential Beat CTAs, right-pane `Synced:` tier lock, Course Rewind trigger, blind-safe `Ctrl+K` (`Mystery Target #id` only) |
| **`M2B-4`** | `m2b-ops-triage` | `[MODIFY] src/components/console/ModeratorConsole.jsx`, `AdminConsole.jsx` | 1-click Cohort -> Challenge matrix jump, inline CSV export, Overview `/health/ranges` action cue |

### Re-Entry Verification Commands (PowerShell 5.1)
```powershell
git diff --name-only backend/models.py
.\.venv\Scripts\python.exe -m unittest discover -s backend/tests -v
npm run verify
node "C:\Users\shahj\.gemini\config\skills\impeccable\scripts\detect.mjs" --json src
```
Plus live dual-origin `browser` (`Model: "flash"`, `BROWSER_HOST_FACTS`-verified) E2E across `http://127.0.0.1:8080` (`1440x900` + `390x844`) and `http://127.0.0.1:8443`, purging all synthetic E2E accounts from Postgres (`0` remaining) and obtaining `[cto-ship-approved]`, `[psych-pass]`, and `[bar-raised-pass]`.
