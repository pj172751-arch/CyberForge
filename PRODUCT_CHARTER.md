# CyberForge Product, Craft & 4-Persona Quality Charter

This charter is CyberForge's permanent product and engineering standard. Every new feature, UI refactor, curriculum module, and AI capability must pass this gate before being considered complete. See [PRODUCT.md](PRODUCT.md), [DESIGN.md](DESIGN.md), and [docs/BRAND_AND_DESIGN_SYSTEM.md](docs/BRAND_AND_DESIGN_SYSTEM.md) for full product, visual, and brand specifications.

> **Visual Upgrade Status:** Core brand and UI components — **`Split Aperture Hex` `<BrandMark />`**, archival plates (`public/assets/art/`), `LearnerSidebarShell`, `OpsSidebarShell`, `GlassBoxTraceView`, and **OPS-V2.1** Hairline UI + Recharts — are **live**. The **M2B Public `/` Editorial Landing Page** is currently in progress.

---

## 1. Visual Identity — Archival War-Room, Darkroom Terminal & Live 3D Hub

CyberForge rejects generic dark SaaS / AI-generated dashboard tropes. Operational consoles and authentication live on a precision-calibrated **Archival War-Room** paper system with embedded **Darkroom Terminal** wells, paired with a high-contrast **Three.js 3D Mission Hub** (`RoleLandingPage.jsx`) on a `#070709` WebGL stage.

### Core Tokens
- **Typography:**
  - Editorial Kinetic Serif: `Newsreader` (`400`, `600`, italic `400`/`500`, optical sizing) via `.font-editorial` for kinetic curtains, course atlas titles, and archival shutter accents
  - Display & KPI Metrics: `Big Shoulders Display` (`700`, `800`) via `.font-display` (`34px–44px` figures)
  - UI & Body: `Bricolage Grotesque` (`500`, `600`, `700`, `800`) (`15px–16px` body, `22px–30px` headers)
  - Code, Payloads, Terminal, Telemetry & Timestamps: `JetBrains Mono` (`400`, `500`, `600`, `700`) with `tabular-nums`
  - **Minimum Size Floor:** `12px` (`text-xs`) minimum across all badges, metadata, table headers, and timestamps. Never use `text-[9px]`, `text-[10px]`, or `text-[11px]`.
- **Surface Hierarchy (Archival War-Room + Darkroom):**
  - Drafting Ground: Warm Archival Vellum `#F3EFE6`
  - Elevated Folio Sheet: Crisp Paper Stock `#FAF8F3`
  - Recessed Tray / Well: Archival Buff `#EAE4D7`
  - Darkroom Terminal Well (`.cf-darkroom` for PHP/Python source, HTTP wires, reference payloads, and Admin endpoint sheets): `#0E1014` surface with `#ECEFF4` ink
  - Structural Hairline Borders: `1px solid rgba(17, 19, 23, 0.15)` (interactive `0.25–0.30`, active `#111317`)
- **Signal Palette (Restrained & Functional Only):**
  - Offensive / Red Team / Exploit: Risograph Vermilion `#D92D20` (`#B42318` deep ink on light paper)
  - Defensive / Blue Team / Harden: Klein Cobalt `#1E40AF` (`#1E3A8A` deep ink on light paper)
  - Verified / Healthy / Remediation: Emerald `#047857`
  - Ops / Governance / Alert: Ochre Brass `#B45309`
- **Typography Contrast:** Primary ink `#111317` / `#1C1F26`; secondary ink `#4B5260` (`>= 4.5:1` contrast). Never use `text-zinc-500` or dark-gray SaaS cards on light paper.
- **Single-Frame (`100dvh`) Layout & Pagination:** Desktop (`1440x900`) operational consoles use `lg:h-[100dvh] lg:overflow-hidden` inside `CommandDeckShell` with clean `8`-row `PaginationBar` pagination and zero vertical page scroll.

### Explicitly Banned UI Tropes
- No `Space Grotesk`, `Plus Jakarta Sans`, `Alex Brush`, or generic gradient text headings.
- No repeating radial dot-grid background canvases (`.cf-dot-canvas`) or soft purple/teal SaaS ambient glows.
- No spinning conic-gradient neon perimeter beams on static status panels.
- No uppercase kickers/eyebrows stacked above `<h1>`/`<h2>`/`<h3>`.
- No `>1px` thick colored left/top/right card accent stripes and no gratuitous nested ghost cards (border + heavy shadow stacked).
- No `lucide-react` (`@phosphor-icons/react` only) and zero emojis in UI copy.
- Never trap authenticated learners on a static marketing splash screen; the 3D Mission Hub provides direct one-click mission launch (`Continue Mission ->` or click any 3D module card).

---

## 2. The 4-Persona Utility Rubric

Before shipping any milestone, critique the change from the perspective of each persona:

1. **Attacker (Red Team Learner):** Does this feel like a real white-box offensive workbench (Path 0 micro-labs, Blind Sink Locate, tier line diffs, **HTTP Request Workbench** with headers/cookies/multipart upload & non-scoring `Probe`, JWT decoder on `jwt_auth`, **Glass-Box AI X-Ray** on `:8083`, grounded **Hybrid RAG Socratic AI Tutor** with 1-click "Ask AI Tutor why this failed", Socratic diagnostics, `Low -> Medium Bypass -> High Evasion` / `v1 -> v4` escalation against live `:8081`, `:8082`, & `:8083` ranges) with zero literal payload spoilers?
2. **Defender (Blue Team / SOC / Developer Learner):** Does this enforce authentic **3-Gate Remediation** (Blind Sink Locate -> mandatory Root-Cause Patch Audit flagging AI-Copilot blacklist traps without answer spoilers -> Multi-Tier + Live Cohort Exploit Replay proving why `medium` / `v2` blocklists shatter before `impossible` / `v4` holds, including benign-traffic regression checks on AI labs), plus Cross-Stack Transfer (`PHP`/`Python`/`Node`), grounded **Hybrid RAG Socratic AI Tutor**, and no 1-click shortcut buttons?
3. **Moderator (Instructor / Range Operator on `:8443`):** Can an instructor inspect Cohort Readiness & Medium-Blacklist Trap failures (`/api/moderator/cohort-readiness`), see Red-vs-Blue completion gaps across DVWA, Modern API, and AI/MCP cohorts, author/calibrate challenges across all 3 `TargetAdapter` engines, and manage cohorts cleanly inside the isolated `:8443` ops bundle?
4. **Admin (Platform Owner on `:8443`):** Can an admin monitor real measured 3-engine infrastructure health/telemetry (`/health/ranges` covering `:8081`, `:8082`, & `:8083`), enforce centralized RBAC/ABAC/ReBAC governance, manage Moderators cleanly on `:8443`, and export DDE-safe academic/audit CSVs?

---

## 3. Curriculum & Hybrid Socratic AI Mentor Rules

- **Extensible Multi-Engine Academy (`Paths -> Courses -> Modules`):** Powered by `backend/curriculum/` and `backend/targets/types.py` (`TargetAdapter`). Live baseline covers **24 range labs** (**14 Classic Web PHP** on DVWA `:8081` + **5 Modern REST & GraphQL API** on `cf-modern-range :8082` + **5 deterministic AI/RAG/MCP/SOC** on `cf-ai-range :8083`) organized across **25 role-native courses** (`A00..A12`, `D00..D11`), **4 paths**, and **4 Path 0 client micro-labs** across `low`/`medium`/`high`/`impossible` (`v1`–`v4` display for Modern API & AI).
- **Zero Mock Data in Consoles:** Every table, chart, incident, source snippet, and metric must trace directly to PostgreSQL or live Docker range HTTP/source state.
- **Socratic Non-Spoiler Pedagogy ("Locate -> Predict -> Probe -> Patch"):** Hints, Blind Sink Locate feedback, HTTP Workbench diagnostics, Patch Audit Quizzes, and the post-Project-I Hybrid RAG AI Mentor must diagnose the learner's exact attempt + cite real handler lines while guiding reasoning — never dumping copy-paste winning payloads, weak digests, `"Load into Execute"` buttons, or `"Better approach:"` answer keys unprompted.
- **Dual-Origin Bundle & Edge Separation:** Public (`:8080`, `dist/public/`) and Operations (`:8443`, `dist/ops/`) are built separately via `vite.config.js` / `vite.config.ops.js` and edge-enforced by Nginx + `backend/policy.py` (`RBAC + ABAC + ReBAC`) so public bundles never leak Admin/Moderator routes, UI views, or endpoint paths.

---

## 4. Non-Negotiable Technical & Pre-Ship Gate

- **`backend/models.py` Stays Permanently Re-Frozen (8 Tables v2):** The 8 canonical Project-I PostgreSQL tables (`admin`, `moderator`, `attacker`, `defender`, `challenges`, `attempts`, `defenses`, `alerts`) were upgraded once in M2B v3 (`age` `CHECK 13..120`, `accepted_terms_version`/`accepted_terms_at`, `attempts.target_security_level`, `_utc_now_naive`, FK/query indexes) and permanently re-frozen. Raw `age` is private to the learner's own `/profile`; Admin sees aggregated `age_brackets` only; Moderator & `Alert.message` never expose raw `age`.
- **Mandatory Verification Before Completion:**
  1. `git diff --name-only backend/models.py` is empty.
  2. `.\.venv\Scripts\python.exe -m unittest discover -s backend/tests -v` passes (`61+` tests across `8` test files: `test_route_auth_audit.py`, `test_policy_gateway.py`, `test_pedagogy_engine.py`, `test_curriculum_integrity.py`, `test_target_sandbox_safety.py`, `test_modern_range.py`, `test_ai_range.py`, `test_ai_sandbox_safety.py`).
  3. `npm run verify` exits `0` (`oxlint` `0` warnings / `0` errors, dual Vite builds `<500KB` max chunk, `ZERO_LEAKS_OK`, Nginx `no-store` & storage token guard).
  4. Impeccable craft check (`detect.mjs --json src`) returns `[]` and motion check (`motion_check.mjs`) reports `0` hard errors (`✗`).
  5. Live Docker range containment (`range_isolated`, `modern_range_isolated`, & `ai_range_isolated` `internal: true`, zero egress) + `:8081`, `:8082`, & `:8083` proxy checks pass.
  6. Headless browser E2E verifies `0` console errors, `0` page errors, `0` horizontal overflow and zero desktop page scroll (`1440x900`) across `:8080` and `:8443`, clean mobile collapse (`390x844`), and clean test-account teardown.

---

## 5. Persona #5 — Adversarial Hacker Self-Audit (7 Security Rings)

Every backend, frontend, and infrastructure change must survive an adversarial self-audit across all **7 Security Rings** before shipping:

1. **Ring 1 — Transport, Edge & Security Headers:** Register HTTP security middleware before `CORSMiddleware` (outermost) so 401/403/405/429 responses carry CORS headers; enforce `nosniff`, `DENY`, `strict-origin-when-cross-origin`, `Permissions-Policy`, `COOP`, `CORP`, strict `CSP`, `Cache-Control: no-store` on **all `/api/*` responses** (via `apply_security_headers`) and **Public & Ops SPA HTML fallbacks** (via Nginx `gateway.conf.template`); disable `/docs`, `/redoc`, and `/openapi.json` unless `DEBUG_OPENAPI=true`; reject HTTP method-override headers (`405`).
2. **Ring 2 — Session, JWT & Cookie Hardening:** HS256-only JWTs (`alg=HS256`, `typ=JWT` strict check blocking `alg:none`), `iss`/`aud`/`exp`/`iat`/`jti`/`plane`/`pwd_fp` binding, ephemeral dev secret fallback (`>=32` chars), `HttpOnly` + `SameSite=Lax` + path-scoped plane-isolated cookies (`remember_me` 7d vs session on Public; `12h` cap on Ops), single-use refresh rotation with 5s RFC 9700 concurrency grace & family reuse revocation, `pwd_fp` invalidation on password rotation, timing-safe `dummy_verify_password`, `BoundedSemaphore(8)` around 12-round bcrypt, and `10–72` byte strong password validation.
3. **Ring 3 — Triple-Layer CSRF Defense:** On non-Bearer mutations, reject `Sec-Fetch-Site: cross-site`, enforce `Origin` / `Referer` allowlist against `CORS_ORIGINS`, and verify double-submit `X-CyberForge-CSRF` header vs plane CSRF cookie with `hmac.compare_digest`.
4. **Ring 4 — Strict RBAC, Anti-IDOR & Anti-Spoiler:** Gate every `/api/*` route with `policy.authorize` (`RBAC + ABAC + ReBAC + plane`), reject cross-user `attacker_id` / `defender_id` / `user_id` / `role` probes with `403` + security strike, redact `reference_payload=None` for learner callers, and gate `POST /api/admin/rag/reindex` strictly to Admin `ADMIN_RAG_REINDEX` on Ops `:8443`.
5. **Ring 5 — Input Validation, Mass-Assignment & Injection Guards:** Enforce `ConfigDict(extra="forbid")` on all request schemas (striking on `extra_forbidden`), SSRF-safe `validate_dvwa_page_ref` (`(?:vulnerabilities|modern|ai)/...`), `4000`-char payload cap + NUL stripping, CR/LF/NUL header/cookie rejection (`422`), and `sanitize_csv_cell` DDE formula neutralization (`=`, `+`, `-`, `@`, `\t`, `\r`) on CSV exports.
6. **Ring 6 — Rate Limits, IP Jail, Canary Traps & Anti-Score-Farming:** Enforce plane-isolated IP + credential login/register rate limits (`login_ip` / `login_cred` / Nginx `cf_pub_auth` & `cf_ops_auth`), rolling `600s` IP strike jail (`20/40/70` thresholds -> `429` + `Retry-After`), canary recon traps (`/.env`, `/.git*`, `/wp-admin`, `/wp-login.php`, `/phpinfo.php`, `/actuator`, `/graphql`, `/api/debug`, `/admin.php`, `/server-status`) logging `RECON_BLOCKED` alerts + quiet `404`, unified target concurrency semaphores (`acquire_range_slot`), `8s` singleflight health cache, and `score_earned=0` on repeat solves/verifications.
7. **Ring 7 — Network & Container Isolation + Error Hygiene:** Separate `app_internal` (`app_db`), `range_isolated` (`dvwa_db` + `dvwa`), `modern_range_isolated` (`modern_range`), and `ai_range_isolated` (`ai_range`) Docker networks (`internal: true` on all 3 target networks), secret-free read-only `range_proxy` (`127.0.0.1:8081`), `modern_range_proxy` (`127.0.0.1:8082`), & `ai_range_proxy` (`127.0.0.1:8083`), `no-new-privileges:true`, `cap_drop: [ALL]`, resource caps, response size caps, `follow_redirects=False`, and opaque `error_id` `500` responses without leaked stack traces.
