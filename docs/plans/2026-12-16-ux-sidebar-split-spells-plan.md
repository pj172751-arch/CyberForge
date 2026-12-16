# CyberForge Headerless App Rail, Resizable Split & Micro-Interactions Plan (`UX-1`..`UX-5`)

> **Baseline:** Verified `REV-1..REV-5` on top of `origin/main` (`33e04a2`)  
> **Schema & Backend Impact:** Zero backend edits — `backend/models.py` stays frozen at `8` relational tables, and `DELETE /api/auth/account` stays unchanged.  
> **Ops Governance Plane (`:8443`):** Completely untouched ([CommandDeckShell.jsx](../src/components/console/CommandDeckShell.jsx) remains Ops-only; public learners use fenced `src/public/layout/LearnerSidebarShell.jsx`).

---

## Vertical Slices & Contracts

1. **`UX-1` (`src/components/ui/microSpells.jsx`, `src/shared/api/sessionSync.js`, `src/index.css`):**
   - 7 zero-dependency GPU-composited micro-interaction primitives (`ToggleSquash`, `HoldToConfirmButton`, `TabPillGlide`, `SkeletonHandoff`, `ButtonToProgress`, `OriginAwareMenu`, `ArchivalArtBackdrop`), all respecting `prefers-reduced-motion` and user `data-calm-motion="true"`.
   - Zero `useState` on pointer move (`ArchivalArtBackdrop` writes CSS `--px`/`--py`/`--mx`/`--my` via ref).
   - `sessionSync.js` strictly allowlists & clamps extended `cf_prefs` (`railCollapsed`, `splitRatio ∈ [32,68]`, `codeFontSize ∈ {13,14,15}`, `codeLineWrap`, `calmMotion`, `keyboardShortcuts`, `rememberDrafts`) and adds `purgeUserDrafts(user)` + `applyCalmMotionPreference(calm)`.
2. **`UX-2` (`src/public/learning/ResizableSplitPane.jsx` + `.cf-darkroom` typography):**
   - Zero-dep `onPointerDown` + `setPointerCapture` percentage `flexBasis` split (`32%–68%` clamped), Amie/Linear `1px` resting hairline + `12px` hit target + centered `3px × 28px` vertical ink pill on hover/drag, full keyboard `role="separator"` (`ArrowLeft`/`ArrowRight`, `Home`/`End`, double-click `50%` reset), `<lg` vertical stack, and `1:1` locked line-number gutter when `codeLineWrap` is enabled.
3. **`UX-3` (`src/public/layout/LearnerSidebarShell.jsx`):**
   - Eliminates desktop top header (`lg+` starts flush at `y: 0`); `240px <-> 64px` collapsible left App Rail (auto-collapses to `64px` inside Focus Labs & when `CourseFocusSidebar` opens; toggleable via `[`), `<BrandMark />`, `Search... Ctrl+K`, primary nav (`Learn`, `Courses`, `Progress`, Defender `Alerts`, `3D Range`), and pinned footer (`Range Status` & `Avatar Dock` each opening upward-right `OriginAwareMenu`).
4. **`UX-4` (`AccountHubView` + `public/assets/art/*.webp` + `RoleDashboardView` / `CourseCatalogView` / `TopicCourseRoom` / `CourseMiniExam`):**
   - Compressed same-origin `<40 KB` WebP archival plates (`archival-header-plate.webp`, `darkroom-blueprint-plate.webp`).
   - Tabbed **`AccountHubView`** in `AccountViews.jsx` uniting `Profile & Security` (`ButtonToProgress` password rotation, prominent 2-click Sign Out), `Workspace Settings` (`ToggleSquash` + `TabPillGlide` across 8 wired settings), and `Account Lifecycle` (`HoldToConfirmButton` `1.5s` hold -> Final Password Confirmation Modal -> `DELETE /api/auth/account` + `purgeUserDrafts` + cross-tab logout broadcast).
5. **`UX-5` (Console Wiring, CI Firewall, Multi-Round E2E & `/swarm` Sign-Off):**
   - Wire `LearnerSidebarShell`, `ResizableSplitPane`, `AccountHubView`, and all 6 spells cleanly into `AttackerConsole.jsx`, `DefenderConsole.jsx`, `HttpWorkbench.jsx`, `publicRoutes.js`, `App.jsx` (consoles `< 2,750` LOC). Register `src/public/layout/**` in `.oxlintrc.json` and `scripts/check_bundle_isolation.mjs`. Pass all 7 gates, live multi-round E2E + visual audit, and unanimous `/swarm` P0/P1 sign-off.
