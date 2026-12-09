# Design Spec — Side Quest: Industry-Level Session Persistence & Full-Site Navigation Flow Hardening

**Date:** 2026-12-09 · **Status:** Approved & In Execution · **Baseline Commit:** `e9ac709` (Milestone 3A)

## 1. Context & Problem Statement

Following the Milestone 3A (`cf-modern-range :8082`) push (`e9ac709`), a 4-specialist `/swarm` read-only audit (`@cto-architect` `#233`, `@psych-questioner` `#234`, `@edtech-architect` `#235`, `@bar-raiser` `#236`) established what already works and which multi-tab, browser-history, and full-site navigation gaps remain:

- **What works today (single tab):** Plane-isolated `HttpOnly`/`SameSite=Lax` cookies (`cyberforge_pub_*` vs `cyberforge_ops_*`), 15m access + 7d refresh rotation, and authenticated `<Navigate replace />` redirects on `/login` and `/signup`.
- **Root-Cause Session & History Defects Found:**
  1. Multi-tab refresh race kills all open tabs via false token-reuse revocation and security strikes (`client.js:158`, `security.py:505`).
  2. Stale `inMemoryCsrfToken` returned ahead of `document.cookie` causes cross-tab `403` + IP jail after refresh or password rotation (`client.js:50-71`).
  3. Zero cross-tab logout/login sync (`BroadcastChannel` / `storage`), missing `pageshow` (`bfcache`) revalidation, and `Cache-Control: no-cache` (instead of `no-store`) on Public SPA HTML + unprotected `/api/*` endpoints.
  4. Transient offline/`429`/`5xx` refresh failures destroy valid sessions in `performApiFetch` and `downloadAuthenticatedCsv`.
  5. Browser Back traps on `/login <-> /signup` (missing `{ replace: true }`) and delayed `KineticTypeCurtain` (`navigate()` mid-transition not cancelled on `popstate`).
- **Root-Cause Full-Site Flow & Module Defects Found:**
  1. `/home` 3D Hub (`RoleLandingPage.jsx`) still hardcodes 14 DVWA modules (`FALLBACK_TRACKS` / `MODULE_META` / `inferModuleKey`), mislabeling all 5 `modern/*` labs.
  2. Reload (`F5`) / Back loses `?mystery=1`, resets active tier, wipes `HttpWorkbench` drafts, snaps Track V back to Track I, and leaks shared-PC `localStorage` preferences across accounts.
  3. Defender Path 4 Blind Capstone is unwired in `DefenderConsole.jsx`, Red↔Blue `403` deep-links offer no contextual switch, 1-click Sign Out risks misclicks, `SettingsView` has 4 dead toggles, and `RecallDrillModal` spins on API error.

## 2. Locked Founder Decisions (`/grill-me`)

1. **Q1 — Smart Resume:** Brand-new signups land on the upgraded 19-module `/home` 3D Hub; returning logins land directly on `/tracks` (with 1-click `Resume: <Last Lab>` CTA and `3D Hub` 1 click away), configurable via `Default Landing` in `SettingsView`.
2. **Q2 — Plane-Calibrated + Remember-Device Opt-In:** Public (`:8080`) adds a `Keep me signed in (7 days)` toggle (checked by default; unchecked sets browser-session cookies preserved across refresh rotations); Ops (`:8443`) caps refresh lifetime to `12h` (`OPS_REFRESH_TOKEN_TTL = 43200`). `backend/models.py` stays strictly frozen at 8 tables.
3. **Q3 — Full Cohesion Bundle:** Full Defender Blind Mystery Mode (`?mystery=1`), inline 2-click Sign Out confirm (`Sign Out` → `Confirm?`) + green `"Signed out cleanly"` banner on `/login`, user-scoped `sessionStorage` draft recovery for `HttpWorkbench` (zero secrets/tokens stored), Red↔Blue 403 bridge, and 3 real wired `SettingsView` toggles (`Default Landing`, `Compact Table Rows`, `Live Activity Auto-Refresh`).

## 3. Architecture & Partitioned Slices

- **Slice SQ-1 (`sq-backend`):** `OPS_REFRESH_TOKEN_TTL=43200`, `persistent` family tracking + session-cookie preservation, RFC 9700 §4.14.2 5s single-step refresh concurrency leeway (`prev_jti`, `rotated_at`, `grace_uses < 2`), `remember_me` & `access_expires_at` schemas/endpoints, `/api/*` `Cache-Control: no-store`, Nginx/Vite `no-store` parity, and gateway unit tests.
- **Slice SQ-2 (`sq-session`):** Zero-dep `src/shared/api/sessionSync.js` (`BroadcastChannel` + `localStorage` fallback + `navigator.locks` mutex + user-scoped preference/draft helpers, strictly zero secrets/tokens stored), cookie-first `getCsrfToken()`, terminal-only cookie clearing, `fetchSessionUser()` refresh-data reuse, `?next=` hardening + `resolveCrossRoleBridgePath()`, `popstate` `KineticTypeCurtain` cancel, Smart Resume, `pageshow`/`visibilitychange` + proactive silent refresh, and `Keep me signed in` UI.
- **Slice SQ-3 (`sq-flow`):** 19-module roadmap-driven `/home` 3D Hub (`RoleLandingPage.jsx`) with engine filters & `Resume`, `/health/ranges` popover + 2-click Sign Out in `CommandDeckShell.jsx` & `RoleLandingPage.jsx`, URL `?tier=`/`?mystery=1`, Defender Blind Mystery Mode, `HttpWorkbench` draft recovery, Red↔Blue 403 bridge, user-scoped `LearningPathMap`/`OnboardingDojoModal`, `RecallDrillModal` error recovery, and 3 wired `SettingsView` toggles across `AccountViews`/`ModeratorConsole`/`AdminConsole`.
