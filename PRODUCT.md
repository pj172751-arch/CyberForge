# CyberForge Product Specification

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

CyberForge serves four distinct cybersecurity training and governance personas, strictly separated across authentication and authorization boundaries:

1. **Attacker (Red Team Learner):** Students and self-taught pentesters learning **Locate -> Predict -> Probe -> Patch** AppSec methodology across all 14 live DVWA modules (`sqli`, `sqli_blind`, `exec`, `xss_r`, `xss_s`, `xss_d`, `csp`, `javascript`, `brute`, `weak_id`, `csrf`, `captcha`, `fi`, `upload`). Includes `Module 00` Dojo onboarding, Blind PHP Sink Locate (`low.php` click-to-verify + `medium.php`/`high.php` line diffs), an interactive HTTP Request Workbench (method toggle, Referer/UA/Cookie overrides, multipart upload fields, non-scoring `Probe`, Repeater history), Mystery Mode blind CWE classification, Socratic attempt diagnostics, Mastery Belts (`White -> Black`), and 60-second Active Recall snippet drills.
2. **Defender (Blue Team / SOC / Developer Learner):** Trainees learning root-cause PHP remediation through a strict **3-Gate Mastery Flow** (`1. Blind Sink Locate` -> `2. Root-Cause Patch Audit Quiz` flagging AI-Copilot blacklist traps without answer spoilers -> `3. Multi-Tier + Live Cohort Exploit Replay` proving *why* DVWA's `medium` blocklist shatters before `impossible` holds).
3. **Moderator (Instructor / Range Operator):** Lab instructors operating on the isolated `:8443` Operations Console to author/calibrate DVWA challenges, monitor Cohort Readiness & Medium-Blacklist Trap failures across cohorts (`/api/moderator/cohort-readiness`), triage security alerts, manage Attacker and Defender cohorts, and export DDE-safe CSV audit logs.
4. **Admin (Platform Owner):** Root operators on the isolated `:8443` Operations Console governing Moderator accounts, monitoring PostgreSQL / FastAPI / DVWA infrastructure health, and overseeing identity distribution across the cyber range.

## Product Purpose

CyberForge bridges conceptual OWASP study and real-world vulnerability verification. Every student submission executes (or replays) against a containerized **Damn Vulnerable Web Application (DVWA)** instance (`127.0.0.1:8081`), inspects real HTTP wire traces and server-side PHP sinks, and enforces non-spoiler learning with server-graded remediation checks and anti-farming scoring.

## Positioning

Unlike static CTF platforms with mocked flag strings or unsafe exposed target containers, CyberForge pairs an **anti-AI-hardened 7-ring control plane** (blocking CSRF, IDOR, mass assignment, brute force, spoiler leakage, and recon probing against the platform itself) with **live dual-role Red vs. Blue verification** against real DVWA PHP handlers inside isolated Docker networks.

## Operating Context

- **Runtime & Origin Planes:** Dual split Vite micro-frontend builds served via Nginx edge gateway (`cyberforge-gateway`) — **Public Learner Portal (`http://localhost:8080`, `dist/public/`)** and **Isolated Ops Portal (`http://localhost:8443`, `dist/ops/`)** — backed by FastAPI (`http://localhost:8000` with `backend/policy.py` RBAC/ABAC/ReBAC), PostgreSQL 16 (`cyberforge` on `app_internal`), and isolated DVWA + MariaDB 10.4 (`127.0.0.1:8081` on `range_isolated`).
- **Curriculum Structure:** 14 canonical DVWA modules organized into **4 OWASP Learning Tracks**:
  - **Track I · Injection Mastery:** `sqli`, `sqli_blind`, `exec`
  - **Track II · Client-Side & Browser Exploitation:** `xss_r`, `xss_s`, `xss_d`, `csp`, `javascript`
  - **Track III · Auth, Session & Workflow Abuse:** `brute`, `weak_id`, `csrf`, `captcha`
  - **Track IV · Server & File Takeover:** `fi`, `upload`
- **Scoring & Verification Model:** Base points (`Easy = 50`, `Medium = 100`, `Hard = 250`) scaled by DVWA tier (`low = 1.0x`, `medium = 1.5x`, `high = 2.0x`), with transactional `.with_for_update()` locking (`score_earned = 0` on repeat solves/verifications).

## Capabilities and Constraints

- **Frozen 8-Table Schema (`backend/models.py`):** All relationships point upward (`admin` -> `moderator` -> `attacker` / `defender` / `challenges` -> `attempts` / `defenses` / `alerts`). `backend/models.py` must remain unmodified unless explicitly approved.
- **Anti-Spoiler & Non-Bypassable Mastery Enforcement:** Attacker `/api/challenges` and `/api/tracks` responses redact `reference_payload=None`; `GET /api/challenges/{id}/source` redacts `sink_pattern` and `vulnerable_lines` until `POST /locate-sink` passes, redacts challenge title/category when `mystery=true` until CWE classification succeeds, unlocks hint tiers `2` and `3` only on attempt threshold (with zero literal exploit payloads or pre-computed digests in hints), locks `source_impossible` for Defenders until verified remediation, and strips `correct_option_id` + spoiler rationales from `patch_quiz` choices (requiring all 3 gates with zero 1-click "Harden to Impossible" shortcuts).
- **Zero Public-Bundle Admin/Ops Leakage:** Public Vite bundle (`dist/public/`) excludes all Admin/Moderator views and `/api/moderator*`/`/api/admin*` client references; Nginx `:8080` returns edge `404` on admin/moderator routes.
- **Seven Defense-in-Depth Security Rings:**
  1. Edge headers (`CSP`, `X-Frame-Options: DENY`, `nosniff`, `no-store` on auth/exports), `DEBUG_OPENAPI=false`, `405` on method overrides.
  2. HS256-only JWTs (`pwd_fp` binding), `HttpOnly` + `SameSite=Lax` path-scoped cookies, single-use refresh rotation with family reuse revocation, 12-round bcrypt (`BoundedSemaphore(8)`), `10–72` byte password validation.
  3. Triple-layer CSRF (`Sec-Fetch-Site`, `Origin`/`Referer` allowlist, `hmac.compare_digest` double-submit token).
  4. Strict RBAC (`get_current_user` / `require_roles`) + cross-user IDOR strike enforcement (`403`).
  5. Strict Pydantic schemas (`ConfigDict(extra="forbid")`), SSRF-safe `validate_dvwa_page_ref`, `4000`-char payload cap, DDE-safe CSV cell sanitization.
  6. Rate limiting, rolling `600s` IP strike jail (`429`), canary `RECON_BLOCKED` traps (`404`), DVWA concurrency slots (`acquire_dvwa_slot`), and anti-farming locks.
  7. Isolated Docker networks, localhost-only bindings, `no-new-privileges:true`, resource caps (`pids_limit: 128`, `mem_limit: 512m`, `cpus: 1.0`), response size caps, and opaque `error_id` `500` responses.
- **Confirmed Undecided / Future Scope:** Automated LLM/RAG Socratic mentor (Pillar 3) and V2 editable live-container PHP source patching (Option C with schema expansion) are not yet built and must not be fabricated.

## Brand Commitments

- **Product Name & Identity:** **CyberForge** — authoritative cyber-range training platform balancing tactile physical engagement (`FallingPhysics` auth cards, Three.js 3D mission hub, kinetic typography) with disciplined single-frame study and telemetry consoles.
- **Rules of Engagement:** Strictly local sandboxed target execution (`127.0.0.1:8081`); clear scope & ethics notice at authentication.

## Evidence on Hand

- Verified working FastAPI + PostgreSQL + DVWA + Nginx dual-gateway endpoints (`backend/main.py`, `backend/dvwa.py`, `backend/lab_guides.py`, `backend/tutor_engine.py`, `backend/policy.py`, `backend/security.py`, `backend/auth.py`, `backend/schemas.py`).
- Automated `oxlint`, dual Vite production builds (`dist/public` + `dist/ops`), `test_policy_gateway.py` + `test_pedagogy_engine.py` unit suites, and dual-origin Playwright E2E screenshots across `1440×900` desktop and `390×844` mobile viewports. No synthetic customer quotes, traffic claims, or external benchmarks exist; do not invent them.

## Product Principles

1. **Real Target Depth Over Mock Flag Checking:** Every payload and hardening check validates against actual containerized DVWA behavior and real PHP source sinks.
2. **Guided Understanding Over Brute-Force Trial:** Enforce progressive hints, sink highlighting, and mandatory pre-replay patch quizzes so learners grasp root causes.
3. **Platform Invulnerability Alongside Vulnerable Labs:** Never weaken authentication, CSRF, RBAC, or host isolation while running deliberately vulnerable student targets.
4. **Zero Cognitive Clutter:** Favor single-frame desktop focus, explicit actions over hidden chrome, and honest feedback over decorative widgets.

## Accessibility & Inclusion

- Desktop `1440×900` single-frame layout with keyboard-accessible focus rings, `Ctrl+K` command navigation, `Escape`-dismissible drawers/modals, and `>=4.5:1` foreground contrast; responsive `<lg` (`390×844`) stacking with zero horizontal overflow.
- Minimum `12px` text floor (`text-xs` or larger everywhere) and full `prefers-reduced-motion: reduce` support across motion and kinetic typography primitives.
