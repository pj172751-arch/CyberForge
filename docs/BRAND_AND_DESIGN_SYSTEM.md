# CyberForge Brand Identity, Wordmark System & Visual Site Map

**Status:** North Star Brand & Visual System Specification *(Frontend React UI & brand vector components remain queued for visual upgrade — see [Section 6](#6-upcoming-nano-banana-visual-upgrade-queue)).*  
**Companion Contracts:** [DESIGN.md](../DESIGN.md) · [PRODUCT.md](../PRODUCT.md) · [PRODUCT_CHARTER.md](../PRODUCT_CHARTER.md) · [docs/architecture.md](./architecture.md)

---

## 1. Brand Philosophy & Anti-Cliché Charter

CyberForge is engineered as a **Swiss-Braun technical instrument and editorial war-room**, never a dark-mode gamer dashboard. Its visual identity pairs archival drafting restraint with high-contrast lab telemetry so learners and operators experience security engineering with clarity, rigor, and zero visual noise.

### Non-Negotiable Anti-Cliché Prohibitions
- **Zero cybersecurity clichés:** No glowing skulls, hooded silhouettes, circuit-board brains, neon purple shields, binary-rain backdrops, or generic padlocks.
- **Zero SaaS decorative slop:** No radial dot-grid canvases, spinning conic neon perimeter beams, gradient display headlines, `>1px` colored card accent stripes, `lucide-react` icons (`@phosphor-icons/react` only), or emojis.
- **85 / 15 Ink Discipline:** At least `85%` of every viewport stays neutral paper (`#F3EFE6`, `#FAF8F3`, `#EAE4D7`) and Carbon Ink (`#111317`) — or `#0E1014` Darkroom / `#ECEFF4` ink inside code & wire wells. Semantic signal color is strictly functional (`<= 15%`), reserved for Red/Blue/Verified/Ops state and active indicators.
- **Zero-Squint Floor:** `12px` (`text-xs`) minimum across every badge, table header, chip, and timestamp.

### Bound Surface & Signal Tokens (`src/index.css` & `DESIGN.md`)

| Token / Role | Hex | CSS / Usage Binding |
| :--- | :--- | :--- |
| **Warm Archival Vellum** | `#F3EFE6` | `--cf-paper`, `.cf-archival-canvas` primary drafting ground |
| **Crisp Paper Stock** | `#FAF8F3` | `--cf-folio`, elevated folio cards, drawers, & light badges |
| **Archival Buff** | `#EAE4D7` | `--cf-buff`, recessed trays, pagination & secondary wells |
| **Carbon Ink** | `#111317` | `--cf-ink`, primary brand mark & ink (`#1C1F26` body, `#4B5260` secondary, `>= 4.5:1`) |
| **Darkroom Terminal** | `#0E1014` | `.cf-darkroom` (`#161922` / `#07080B` nested wells, `#ECEFF4` ink) |
| **Obsidian 3D Hub** | `#070709` | `RoleLandingPage.jsx` Three.js Mission Hub stage |
| **Attacker Vermilion** | `#D92D20` | `--cf-vermilion` (`#B42318` `--cf-vermilion-deep` ink on light paper) |
| **Defender Cobalt** | `#1E40AF` | `--cf-cobalt` (`#1E3A8A` `--cf-cobalt-deep` ink on light paper) |
| **Verified Emerald** | `#047857` | Verified exploits, passing patches, & healthy range telemetry |
| **Ops Ochre Brass** | `#B45309` | Isolated `:8443` Ops plane, Moderator/Admin governance, & warnings (`#92400E` ink) |

---

## 2. Primary Emblem — `Split Aperture Hex`

The founder-locked **`Split Aperture Hex`** replaces transitional nested-hex placeholders (`CyberForgeAuthMark`, `CyberForgeOpsMark`, `CyberForgeDeckMark`) as CyberForge's canonical geometric emblem.

### Exact Geometric Construction
- **Outer Silhouette:** A heavy, flat-topped or point-topped precision chamfered hexagon rendered in solid **Carbon Ink (`#111317`)** with sharp architectural facets (zero soft glow or bevel gradients).
- **Diagonal Fault Seam:** A single clean diagonal negative-space shear seam (`45°`–`60°` optical cut) slices cleanly across the hexagonal mass, dividing two complementary structural halves:
  - **Left Wedge (Offensive Probe / Aperture):** Represents source-to-sink reconnaissance and boundary testing.
  - **Right Boundary (Sealed Hardening Plate):** Represents invariant containment and verified remediation.
- **Precision Semantic Role Dot:** One calibrated circular aperture dot (`diameter ≈ 0.16R`) seated along the fault axis or lower-right chamfer vertex:
  - `#D92D20` (**Attacker Vermilion**) in Red Team contexts
  - `#1E40AF` (**Defender Cobalt**) in Blue Team contexts
  - `#B45309` (**Ops Ochre Brass**) on the isolated `:8443` Ops plane
  - `#047857` (**Verified Emerald**) on pass/certification seals
  - **Solid Carbon Ink (`#111317`)** or **Darkroom Chalk (`#ECEFF4`)** in strict 1-ink monochrome

### Clearspace, Optical Scaling & Inversion Rules
- **Clearspace Rule (`0.5x` Outer Radius):** Maintain an unobstructed margin of at least **`0.5R`** (`25%` of total mark width) around all six outer vertices. Hairline dividers, wordmark glyphs, and badge borders must never enter this zone.
- **Optical Scaling Grid:**

| Size | Surface / Context | Geometric Adjustment |
| :--- | :--- | :--- |
| **`16px`** | Browser favicon & compact inline chips | Heavy silhouette; widen diagonal fault seam (`>= 2px` viewBox equivalent) and omit micro-chamfers so sub-pixel rendering stays crisp |
| **`24px`** | `CommandDeckShell` `60px` top instrument bar | Standard vector geometry with `1px`-clean optical edge alignment |
| **`64px`** | Auth dossier stamp (`App.jsx` / `OpsApp.jsx`) & empty-state colophon | Full chamfered precision + semantic role dot |
| **`512px`** | Documentation hero, print poster, & `RoleLandingPage` press backdrop | Exact mathematical grid with crisp `45°` fault seam and calibrated `0.16R` role aperture |

- **Darkroom & Obsidian Inversion (`#0E1014` / `#070709`):** Invert the hexagonal body from Carbon Ink (`#111317`) to **Darkroom Ink (`#ECEFF4`)** (or Crisp Paper `#FAF8F3`), letting the diagonal fault seam cut transparently through to `#0E1014` / `#070709`. Keep the semantic role dot in full chroma (or `#ECEFF4` in monochrome).

![Split Aperture Hex Construction & Grid](./assets/brand-system/01-brand-mark-and-grid.jpg)

---

## 3. Wordmark & Plane Lockup System

### Primary Wordmark
- **Typeface:** `Big Shoulders Display` (`.font-display`), weight `800` (ExtraBold), uppercase **`CYBERFORGE`**.
- **Tracking & Ink:** `+0.08em` letter-spacing, `#111317` on Warm Archival Vellum / Crisp Paper (`#F3EFE6` / `#FAF8F3`), and `#FAF8F3` / `#ECEFF4` on Darkroom (`#0E1014`) or Obsidian (`#070709`). Never apply gradient fills, text shadows, or outline strokes.
- **Editorial Contrast Pairing:** Secondary conceptual subtitles and curriculum headers pair `Newsreader` (`.font-editorial`, italic `400`/`500`) against the condensed display wordmark; operational copy uses `Bricolage Grotesque` (`.font-sans`) and technical tags use `JetBrains Mono` (`.font-mono`).

### Canonical Lockups & Isolated Plane Extensions

| Lockup | Construction | Plane / Usage |
| :--- | :--- | :--- |
| **Horizontal Primary** | `Split Aperture Hex` (`24px`–`28px`) + `0.5R` gap + `CYBERFORGE` (`24px` `Big Shoulders Display 800`) | Public Learner Header (`:8080`), Auth Dossier |
| **Stacked Dossier** | Centered `Split Aperture Hex` (`64px`) + `0.5R` vertical gap + `CYBERFORGE` | Auth splash, print colophon, certification cards |
| **`CYBERFORGE \| OPS`** | Primary lockup + `1px` vertical Carbon Ink hairline (`h-4`, `opacity-25`) + `JetBrains Mono` `12px` `700` **`OPS`** badge (`#B45309` dot, `#92400E` text on `#B45309/10` tint) | Isolated Operations Governance Plane (`:8443`, `OpsApp.jsx`, `ModeratorConsole`, `AdminConsole`) |
| **`CYBERFORGE \| RANGE`** | Inverted Darkroom lockup (`#ECEFF4` mark + wordmark on `#0E1014`) + `1px` `#ECEFF4/25` hairline + `JetBrains Mono` `12px` **`RANGE`** tag (`#CBD5E1`) | `.cf-darkroom` source viewers, HTTP Wire Workbench, & isolated target architecture diagrams |

---

## 4. Semantic Role Badges & `VerdictStamp` Seals

All badges and seals enforce the **`>= 12px` (`text-xs`) floor**, **`1px` structural hairline borders** (never `>1px` left/top/right accent stripes on list rows), and **85/15 neutral-to-signal ink discipline**.

### Semantic Role Badges (`CommandDeckShell.jsx` & Roster Tables)
- Typography: `JetBrains Mono`, `12px` (`text-xs`), `font-semibold` / `font-bold`, uppercase, `tabular-nums`, `px-2.5 py-1`, `rounded`, `1px` border.

| Role Badge | Plane | Surface & Border | Ink |
| :--- | :--- | :--- | :--- |
| **`ATTACKER`** *(Red Team Ops)* | Public `:8080` | `bg-[#D92D20]/10` · `border-[#D92D20]/35` (`1px`) | `#B42318` (dot `#D92D20`) |
| **`DEFENDER`** *(Blue Team Defense)* | Public `:8080` | `bg-[#1E40AF]/10` · `border-[#1E40AF]/35` (`1px`) | `#1E3A8A` (dot `#1E40AF`) |
| **`MODERATOR`** *(Range Operations)* | Ops `:8443` | `bg-[#B45309]/10` · `border-[#B45309]/35` (`1px`) | `#92400E` (dot `#B45309`) |
| **`ADMIN`** *(Root Governance)* | Ops `:8443` | `bg-[#B45309]/10` · `border-[#B45309]/35` (`1px`) | `#92400E` (dot `#B45309`) |

### Octagonal `VerdictStamp` Seals (`src/components/ui/spells.jsx`)
Each live verification event renders a spring-snapping (`.cf-stamp-snap`, `-rotate-3`, `border-2`, `bg-[#FAF8F3]`) octagonal seal pairing a `20x20` octagonal SVG emblem with `Big Shoulders Display` (`text-lg font-extrabold tracking-wider uppercase`) and an optional `JetBrains Mono` `text-xs` sublabel:

| Stamp Label | `status` Prop | Ink & Border | Meaning |
| :--- | :--- | :--- | :--- |
| **`EXPLOIT VERIFIED`** | `verified` / `breach` | `#D92D20` border & SVG (`#B42318` text) | Live range target exploit confirmed by `TargetAdapter.verify_attack` |
| **`PATCH VERIFIED`** | `patched` / `patch` / `defended` | `#047857` border, SVG, & text | Multi-tier defense & cohort payload replay passed `TargetAdapter.verify_defense` |
| **`BLOCKED`** | `blocked` | `#B45309` border & SVG (`#92400E` text) | Policy, rate-limit, CSRF, or security-ring block enforced |
| **`FAILED`** | `failed` | `#111317` border, SVG, & text | Payload or patch replay failed verification criteria |

![Wordmark Lockups & Semantic Badges](./assets/brand-system/02-wordmark-lockups-and-badges.jpg)

---

## 5. Full Application Visual Site Map & Dual-Origin Topology

CyberForge enforces strict **build, origin, cookie, and network isolation** across three disjoint planes, powering an extensible **`Paths -> Courses -> Modules`** academy (`backend/curriculum/` + pluggable `TargetAdapter`).

> **Extensible Curriculum Scope:** Today CyberForge ships **`19` live verified range labs** across two isolated engines (**`14` Classic Web PHP modules** on DVWA `:8081` + **`5` Modern REST & GraphQL API modules** on `cf-modern-range :8082`), plus **`4` interactive Path 0 Foundations micro-labs** and **Blind Mystery Capstones**. New domains — starting with **Milestone 3B: AI, RAG & MCP Agent Security (`:8083`)** and future structured courses — plug into the same `Paths -> Courses -> Modules` engine without altering the core schema or plane boundaries.

```mermaid
flowchart TD
    subgraph PUB["Public Academy Plane (:8080 Nginx / :5173 Vite · dist/public · cyberforge_pub_* cookies)"]
        direction TB
        PUB_AUTH["Auth & Entry\n/ -> /signup or /login\n(FallingPhysics + Ethics Modal)"]
        PUB_HUB["3D Mission Hub\n/home (Obsidian #070709 WebGL)\n1.5s KineticTypeCurtain"]
        PUB_TRACKS["Curriculum Atlas\n/tracks (Paths -> Courses -> Modules:\nPath 0 · Path 1 · Path 2 · Path 3 · Path 4)"]

        subgraph PUB_ATK["Attacker Persona Routes"]
            ATK_STUDIO["Lab Studio\n/studio & /studio/:id\n(Sink Locate · HTTP Workbench · Execute)"]
            ATK_ATTEMPTS["Attempt History\n/attempts"]
        end

        subgraph PUB_DEF["Defender Persona Routes"]
            DEF_REM["Defense Studio\n/remediate & /remediate/:id\n(Sink Locate · Patch Audit · Replay · Recall)"]
            DEF_LEDGER["Defense Ledger & Alerts\n/defenses · /alerts"]
        end

        PUB_ACCT["Shared Learner Account\n/profile · /settings"]

        PUB_AUTH --> PUB_HUB
        PUB_HUB --> PUB_TRACKS
        PUB_TRACKS --> ATK_STUDIO
        PUB_TRACKS --> DEF_REM
        ATK_STUDIO --> ATK_ATTEMPTS
        DEF_REM --> DEF_LEDGER
        PUB_TRACKS --> PUB_ACCT
    end

    subgraph OPS["Ops Governance Plane (:8443 Nginx / :5174 Vite · dist/ops · cyberforge_ops_* cookies · Blocked on :8080)"]
        direction TB
        OPS_AUTH["Ops Gate\n/login (Provisioned Only;\n/signup -> /login)"]

        subgraph OPS_MOD["Moderator Persona Routes"]
            MOD_OV["/moderator/overview\nCohort Readiness & Trap Gaps"]
            MOD_MGT["/moderator/challenges · /attackers\n/defenders · /activity (CSV Export)"]
            MOD_ACCT["/moderator/profile · /settings"]
        end

        subgraph OPS_ADM["Admin Persona Routes"]
            ADM_OV["/admin/overview\nPlatform & Identity Overview"]
            ADM_MGT["/admin/moderators\n/admin/infrastructure"]
            ADM_ACCT["/admin/profile · /settings"]
        end

        OPS_AUTH --> MOD_OV
        OPS_AUTH --> ADM_OV
        MOD_OV --> MOD_MGT --> MOD_ACCT
        ADM_OV --> ADM_MGT --> ADM_ACCT
    end

    subgraph API["Control Plane & Data (:8000 FastAPI · app_internal)"]
        FASTAPI["FastAPI BFF & Policy Engine\nauth / learner / ops routers\n7 Security Rings + TargetAdapter"]
        PG["PostgreSQL 16 (app_db :5433->5432)\nFrozen 8-Table Schema"]
        FASTAPI --- PG
    end

    subgraph RANGES["Zero-Egress Target Ranges (internal: true Docker Networks · Host Browsers via Proxy Only)"]
        R_DVWA["Classic Web Range (DVWA)\n127.0.0.1:8081 range_proxy -> dvwa + dvwa_db\n14 Live PHP Modules (range_isolated)"]
        R_MOD["Modern API Range\n127.0.0.1:8082 modern_range_proxy -> modern_range\n5 Live REST & GraphQL Modules (modern_range_isolated)"]
        R_AI["Planned M3B AI / MCP Range\n127.0.0.1:8083 cf-ai-range\nPath 3 LLM, RAG & MCP Modules (Upcoming)"]
    end

    PUB -- "X-CyberForge-Plane: public\nSigned Gateway HMAC" --> FASTAPI
    OPS -- "X-CyberForge-Plane: ops\nSigned Gateway HMAC" --> FASTAPI
    FASTAPI -- "TargetAdapter.verify_attack / verify_defense" --> R_DVWA
    FASTAPI -- "TargetAdapter.verify_attack / verify_defense" --> R_MOD
    FASTAPI -. "Planned M3B Adapter" .-> R_AI
```

![Full Application Visual Site Map](./assets/brand-system/03-visual-sitemap-and-surfaces.jpg)

---

## 6. Upcoming Nano Banana Visual Upgrade Queue

> **Implementation Status:** This document defines CyberForge's **target North Star brand & visual direction**. **Frontend React UI components and brand vector marks are yet to be visually upgraded** to this specification. Existing transitional SVG marks (`CyberForgeAuthMark` in `src/App.jsx`, `CyberForgeOpsMark` in `src/ops/OpsApp.jsx`, `CyberForgeDeckMark` in `src/components/console/CommandDeckShell.jsx`) and surface polish remain active until the dedicated Nano Banana visual upgrade wave.

### Queued Visual Upgrade Deliverables
1. **Shared `<BrandMark />` & `<WordmarkLockup />` Primitives (`src/components/ui/`):** Replace the three transitional inline nested-hex SVGs with one parameterized `Split Aperture Hex` component supporting `16px`/`24px`/`64px` optical weights, role-dot accents (`attacker`, `defender`, `ops`, `verified`, `mono`), and `.cf-darkroom` inversion.
2. **Public Front-Door & Auth Dossier Polish:** Align anonymous `/`, `/login`, and `/signup` headers with the `CYBERFORGE` horizontal/stacked lockup, `0.5R` clearspace, and `85/15` Warm Archival Vellum contrast.
3. **Ops `:8443` & `.cf-darkroom` Plane Tags:** Apply `CYBERFORGE | OPS` (`#B45309` Ochre Brass) across `OpsApp.jsx`, `ModeratorConsole.jsx`, and `AdminConsole.jsx`, and `CYBERFORGE | RANGE` (`#0E1014` Darkroom) across `HttpWorkbench.jsx` and target architecture inspectors.
4. **Badge & `VerdictStamp` Normalization:** Unify role badges and verification seals to exact `12px+` `JetBrains Mono` / `Big Shoulders Display` specs while preserving `detect.mjs` and `npm run verify` (`ZERO_LEAKS_OK`) compliance.

![Refined Multi-Surface UI Art Direction](./assets/brand-system/04-refined-ui-art-direction.jpg)
