# CyberForge Future UI/UX Concept Dossier — `FORGE-01` Companion & Bespoke Role Hubs

> **Status:** Concept / Future Roadmap — **Not Yet Implemented**  
> **Sequencing:** Deferred until after **Pillar 3 (RAG Socratic Mentor)** and an empirical study of real-world interactive web-application guides.
> **Clarification (`DOCS-SYNC`):** `Pillar 3` and the bespoke Ops hubs / `FORGE-01` scope described below correspond to post-`M3B` **`M4`** in [docs/plans/task.md](plans/task.md).

This document preserves all architectural and visual design thinking for two major post-Pillar-3 upgrades:
1. **`FORGE-01`** — An editorial, rail-bound interactive cyber companion that helps learners understand CyberForge without creating annoyance or UI clutter.
2. **Dedicated Bespoke Mission Hubs for Moderator & Admin** — Distinct visual worlds with tailored color systems and typography for supervisory and root-governance operators.

---

## 1. Concept 1: `FORGE-01` Editorial Ink-Line Range Companion

### 1.1 Aesthetic & Visual Language (Zero Cartoon / Zero AI-Slop)
`FORGE-01` must belong unmistakably to CyberForge's **Swiss Editorial Press / Archival War-Room** design system rather than looking like a bouncy floating cartoon mascot:
- **Geometry:** Custom inline vector SVG (`~36×44px`) rendered with crisp **`1.5px` Carbon Ink (`#111317`)** mechanical joints, articulated limbs, and hairline blueprint registration ticks.
- **Role-Tinted Visor:** Single restrained geometric visor slit colored strictly by active console role:
  - **Attacker:** Risograph Vermilion (`#D92D20`)
  - **Defender:** Klein Cobalt (`#1E40AF`)
  - **Moderator / Admin Ops:** Ochre Brass (`#B45309`)
- **Palette on Dark Surfaces:** When perched atop a `.cf-darkroom` (`#0E1014`) terminal header, the linework flips cleanly to Crisp Paper Ink (`#ECEFF4`) while keeping the semantic visor accent.

### 1.2 Rail-Bound Spatial Choreography
Unlike intrusive free-roaming overlays that cover code or buttons, `FORGE-01` moves strictly along **structural hairlines and safe gutters**:
- **Permitted Rails:**
  1. The `1px` bottom border below the `CommandDeckShell` top bar (`60px` instrument header) and above `MissionRibbon`.
  2. The `1px` header dividers of the left drafting deck and right `.cf-darkroom` terminal.
  3. The corner registration dock when parked.
- **Hard Exclusion Zones:** Never intersects `#cf-payload-editor`, `.cf-darkroom` PHP lines (`SinkCodeViewer`), `VerdictStamp` seals, or active primary action buttons.
- **Motion Constraints:** Driven by cancellable **GSAP** transforms (`translate3d`) with mechanical easing; honors `@media (prefers-reduced-motion: reduce)` by locking statically in its corner dock with instant state swaps.

### 1.3 Three Opt-In Interaction Modes
1. **First-Time Interactive Onboarding Walk (Guided Orientation):**
   - Walks a brand-new trainee through 4 concrete physical affordances in order: `MissionRibbon` (`01..14`) -> active `.php` Sink on the Darkroom terminal -> Request-Anatomy bar & `Ctrl+Enter` execution -> `Hints & Intel` / `Next Target`.
2. **Event-Driven Contextual Lab Reactions (Silent Until Meaningful):**
   - *Consecutive payload rejections (2+ fails on current tier):* Slides briefly along the terminal header rail to nudge **`Inspect Sink`** or **`Inspect Wire`** in one concise sentence.
   - *Tier mismatch detected (`sourceTier !== targetStage`):* Taps beside the amber `Sync` pill once.
   - *Exploit / Patch Verified (`VerdictStamp` fires):* Performs a brief crisp salute / visor pulse alongside the seal, then settles quietly back to its rail perch.
3. **1-Click Park / Mute Toggle (`CommandDeckShell`):**
   - Persistent top-bar toggle (`localStorage` per role/device) allowing experienced operators to dock `FORGE-01` permanently in 1 click.

### 1.4 Pillar 3 Integration Hooks (Socratic RAG Mentor)
When **Pillar 3** is built, `FORGE-01` can act as the unified spatial trigger for the **Socratic AI Mentor** drawer/popover so learners do not face competing assistant icons:
- Clicking `FORGE-01` opens the source-grounded Socratic Mentor drawer scoped cleanly to the active `(challenge_id, targetStage, source_snippet, last_wire_status)`.
- Strict Non-Spoiler rule remains enforced: asks diagnostic questions pointing to line numbers in `low.php`/`medium.php`/`high.php`, never emitting copy-paste final payloads.

### 1.5 Anti-Clippy Guardrails
- Never open unsolicited modal dialogs or intercept keyboard focus while the user is typing in `#cf-payload-editor` or navigating tables.
- Cooldown rate limit: at most 1 non-blocking rail cue per `(challenge_id, tier)` failure streak unless explicitly clicked.
- `Escape` or clicking outside dismisses any expanded speech card immediately.

---

## 2. Real-World Web Application Research & Performance Benchmark Plan

Before writing a single line of `FORGE-01` implementation code, conduct a dedicated structured review covering **how real production web apps implement interactive companions/walkthroughs** and **how they measurably impact user performance**:

### 2.1 Production Case Studies to Audit
- **Spatial / Character Micro-Coach Patterns:** Duolingo web session character reactions (non-blocking post-submission feedback cadence, restraint during input).
- **Non-Intrusive Product Walkthroughs & Rails:** Linear & Figma contextual coach marks, VS Code interactive walkthrough checklists, Postman API learner tours.
- **Web Tour Libraries & Accessibility Patterns:** Driver.js / Shepherd.js / Floating UI focus management, inert/aria-live handling, `100dvh` zero-clipping positioning, mobile (`390×844`) responsive docking.
- **Developer Tooling Copilots:** GitHub Copilot & Cursor contextual inline nudges vs chat sidebar fatigue.

### 2.2 Empirical Learner Performance Questions & Success Metrics
Validate whether an interactive guide measurably improves outcomes rather than adding novelty noise:
1. **Time-to-First-Solve (TTFS):** Does an interactive first-run walk reduce novice time from login to first verified exploit/defense compared to static `Target Ready` hints?
2. **Recovery Latency After Rejection:** After a `failed` submission, how quickly do learners inspect `PHP Source` / `HTTP Wire` when nudged along the rail vs left unguided?
3. **Hint Escalation Efficiency:** Do contextual pointers cut premature spoiler-hunting (jumping straight to Tier 3)?
4. **Mute / Park Rate (Annoyance Signal):** Target `< 20%` immediate mute rate among active trainees; higher rates indicate Clippy-style distraction.
5. **100dvh Viewport & FPS Budget:** Zero horizontal/vertical scroll regressions at `1440×900` and `390×844`, plus `< 1%` idle CPU overhead when parked.

---

## 3. Concept 2: Future Bespoke Mission Hubs for Moderator & Admin

### 3.1 Why Moderator & Admin Should Not Share the Red/Blue 3D Particle Aesthetic
Currently, **Attacker** (`Risograph Vermilion #D92D20`) and **Defender** (`Klein Cobalt #1E40AF`) share the dark `#070709` WebGL `RoleLandingPage.jsx` 3D Mission Hub before entering their Archival War-Room Studios, while **Moderator** and **Admin** bypass the hub and land directly in `CommandDeckShell` consoles (`#B45309` Ochre Brass accent).

When designing dedicated pre-console Hubs for **Moderator** and **Admin**, we must **not** simply re-skin the Red/Blue 3D particle scatter: their mental models are **orchestration, curriculum balance, cohort health, and system governance**, not single-target penetration or patching.

### 3.2 Future Palette & Typography Exploration (High-Level Direction)
Keep these future role hubs distinct in both **color atmosphere** and **typographic voice** while staying coherent with CyberForge's archival craft principles:
- **Moderator Hub — "Range Director / Curriculum Control" (Editorial Press & Architectural Slate):**
  - *Palette Direction:* Deep Charcoal Linen or Warm Parchment ground paired with Sovereign Ochre (`#B45309` / `#92400E`), Sage Slate, and dual Red/Blue telemetry hairlines showing live Red-vs-Blue cohort equilibrium.
  - *Typography Direction:* Editorial condensed headlines (`Big Shoulders Display`) contrasted with refined literary serif (`Newsreader`) index callouts + crisp `JetBrains Mono` live range ratios, framing the 14 DVWA modules as a balanced training matrix rather than a tactical breach grid.
- **Admin Hub — "Root Governance / Infrastructure Ledger" (Broadsheet Authority & Sovereign Ink):**
  - *Palette Direction:* High-authority Archival Ivory / Cold Steel Ink palette (`#111317`, Sovereign Brass/Gold `#92400E`, Architectural Emerald `#047857` health pulses, Deep Graphite containers) reflecting Docker plane isolation (`app_internal` vs `range_isolated`), PostgreSQL 8-table schema integrity, and seat distribution.
  - *Typography Direction:* Broadsheet tabular hierarchy — oversized `tabular-nums` infrastructure counters, crisp technical ledger rules (`1px`), and disciplined monospace system status signatures.

### 3.3 Future Convergence
- Both bespoke hubs will eventually reuse the **1.5s `KineticTypeCurtain`** engine (tailored with Moderator/Admin typographic phrase decks) when transitioning from **`Hub <-> Console`**, and `FORGE-01` can wear an **Ochre Brass** oversight visor inside those hubs to walk instructors/admins through lab publishing, trainee provisioning, and live Docker health checks.
