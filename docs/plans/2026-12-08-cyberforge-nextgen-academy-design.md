# CyberForge Next-Gen Academy — Master Architecture & Curriculum Blueprint (`M2A -> M3A -> M3B -> M2B -> M4`)

> **Status:** **APPROVED (M2A Active)** · **Created:** `2026-12-08` · **Database Freeze:** `backend/models.py` stays strictly frozen at `8` relational tables (`admin`, `moderator`, `attacker`, `defender`, `challenges`, `attempts`, `defenses`, `alerts`) across `M2A`, `M3A`, `M3B`, and `M2B`.  
> **Companion Continuity Docs:** [PROJECT_MEMORY_HANDOFF.md](../PROJECT_MEMORY_HANDOFF.md) · [FORGE_01_COMPANION_CONCEPT.md](../FORGE_01_COMPANION_CONCEPT.md) · [phases.md](../phases.md)

---

## 1. Strategic Critique & Why CyberForge Needed This Upgrade

An honest 3rd-person critique across beginner students, CS/engineering students, and university instructors identified three concrete flaws with leaving CyberForge as "14 flat DVWA cards":

1. **Zero-Context Cold Drop + Catch-22 Friction:** Beginners hit a 5-button header bar, 3 passive slides in `OnboardingDojoModal`, and an immediate drop into raw `low.php` + multi-header `HttpWorkbench`. Worse, locking Hint Tier 2 behind a forced failed attempt while penalizing `failed_attempts` in `trust_score` punished scientific curiosity.
2. **Perceived as "Just 2012 PHP DVWA":** Without Path 0 interactive fundamentals, multi-language transfer (`PHP` -> `Python/FastAPI` -> `Node/Express`), modern API/GraphQL targets, or AI/Agentic/MCP security labs, modern engineering learners dismissed CyberForge's deeper strength.
3. **Hidden Unfair Moat:** CyberForge's actual moat over shallow quiz/CTF platforms is **real 4-tier white-box source diffs (`low -> medium -> high -> impossible`)**, **Blind Sink Locate**, **AI-Copilot trap inoculation**, and **live Red↔Blue multi-tier replay**. The platform simply lacked a progression system and modern targets built around that moat.

---

## 2. Live Benchmark Research & Open-Source Target Evaluation

### 2.1 Live TryHackMe Structural Benchmark
Inspected live at `https://tryhackme.com` and `https://tryhackme.com/aisecurity` (`2026-12-08`):
- **3-Lens Experience Guidance (Advisory Entry, Never Hard-Lock):**
  - *Starting from scratch* (Foundations -> Core Web)
  - *Already know the basics* (Core Web -> Modern REST/GraphQL)
  - *Upskilling for experts* (AI/Agentic/MCP + Blind Capstones)
- **Catalog Scale & Modules We Adapted (Without Room Bloat):**
  - TryHackMe exposes `22` Learning Paths, `103` AI walkthroughs, `41` LLM rooms (`AI Security [AI1]`, `Agentic AI Security [ASI01–ASI10]`, `AI-Assisted SOC Investigation`), and `237` API rooms organized cleanly as `Path -> Modules (ending in a Topic Rewind Recap) -> Hands-on Labs`.
  - **Ponytail Calibration:** Rather than cloning `380+` shallow markdown rooms or copying TryHackMe's 5-dropdown filter wall, CyberForge enforces a **2-level hierarchy (`Path -> Course -> Module`)** capped at **28 deep, white-box 4-tier interactive labs** across 5 Paths, plus calm Topic Rewind Recaps built into `RecallDrillModal`.

### 2.2 Open-Source Target Fork-vs-Adapt Decision Matrix
Researched and evaluated live open-source security projects against CyberForge's multi-student classroom isolation, laptop RAM (`<= 8 GB`), and 4-tier diff requirements:

| Open-Source Reference | License & Stack | Raw-Container Verdict | CyberForge Pattern Adaptation |
| :--- | :--- | :--- | :--- |
| **`erev0s/VAmPI`** | MIT · Flask + SQLite REST API | **DO NOT MOUNT RAW:** Shared SQLite + `/createdb` lets one student break peers; binary `vulnerable=1/0` lacks 4-tier diffs. | Adapt REST BOLA/IDOR, weak JWT, and mass-assignment scenarios into stateless 4-tier Python handlers in **`cf-modern-range` (`:8082`)**. |
| **`dolevf/DVGA` (v2.2.0)** | MIT · Flask + Graphene + SQLite | **DO NOT MOUNT RAW:** Shared SQLite state and unthrottled batch DoS stall single-process Flask for a whole class. | Adapt GraphQL introspection + nested IDOR and alias/depth auth bypass labs into **`cf-modern-range` (`:8082`)** with hard safety caps (`aliases <= 25`, `depth <= 10`). |
| **`anpa1200/AI-PT-Lab`** | MIT · FastAPI RAG & Agent Lab | **ADAPT ARCHITECTURE:** Raw app assumes paid cloud LLM keys or `2–8 GB` local model weights and lacks 4-tier guardrail diffs. | Adapt its RAG & agent orchestration flows into **`cf-ai-range` (`:8083`)** using a **100% deterministic local Glass-Box Prompt/RAG/MCP pipeline by default** (`0` API keys, `<15ms`) + optional `--profile ollama`. |
| **`harishsg993010/damn-vulnerable-MCP-server` (`DVMCP`)** | OSS · Python MCP Servers | **DO NOT MOUNT RAW:** Spawns `10` stateful servers across multiple ports with no Defender multi-tier replay. | Adapt real JSON-RPC 2.0 MCP tool-description poisoning, rug-pull schema drift, and excessive-agency labs into **`cf-ai-range` (`:8083`)** with pure in-memory mock tools. |

*Notice Requirement:* Include explicit MIT & open-source attribution credits in project `NOTICE`/documentation when `M3A`/`M3B` target modules land.

---

## 3. All 6 Locked `/grill-me` Design Decisions

1. **Delivery Order (Frozen 8-Table Schema):**
   `M2A` (Core Learning Engine + 5-Path TryHackMe-style Roadmap + Path 0 Interactive Foundations + 4-Beat Studio Arc + Cross-Stack & Cross-Role Transfer + Unprimed 2-Step Recall) -> `M3A` (`cf-modern-range :8082`) -> `M3B` (`cf-ai-range :8083`) -> `M2B` (Public `/` Editorial Landing Page) -> `M4` (Sandboxed `ssrf_meta` + subprocess-jailed `ssti_jinja`, optional post-Project-I V2 Alembic schema, and bespoke Moderator/Admin hubs per `FORGE_01_COMPANION_CONCEPT.md`).
2. **Cross-Role Fluency:** Keep `attacker` and `defender` accounts strictly separated under the frozen 8-table schema for clean classroom grading, while unlocking **server-gated post-solve Cross-Role Act III Debriefs** (`GET /api/challenges/{id}/source` returns `for_attacker` root-cause `impossible` diff notes after Attacker solves, and `for_defender` Medium-tier bypass anatomy after Defender verifies).
3. **Learning Ergonomics:** Advisory prerequisites only (never hard-locking experienced users), optional 2-minute Diagnostic Placement Check, **curiosity-driven Hint Tier 2 unlock** via `Sink Locate + Probe` (or 1 failed attempt), non-punitive `trust_score` (no `failed_attempts` deduction), and a UI-only `Guided | Assessment` focus toggle with **zero client-trusted score bonus**.
4. **M3/M4 Containment & M2B Split:** Dedicated `32m` read-only, secret-free Nginx proxies bound strictly to `127.0.0.1` on **three physically disjoint `internal: true` networks** (`range_proxy :8081` <-> `range_isolated`, `modern_range_proxy :8082` <-> `modern_range_isolated`, `ai_range_proxy :8083` <-> `ai_range_isolated`). Zero `/__meta/source` HTTP endpoint—Python range handlers are read directly from read-only disk inside backend `TargetAdapter`s. M2B `/` landing uses a 70/30 Student/Developer-first hero with dedicated `#educators` cohort governance section.
5. **Adapt vs. Fork Raw:** Adapt `VAmPI`, `DVGA`, `AI-PT-Lab`, and `DVMCP` patterns into two stateless 4-tier Python engines (`cf-modern-range` + `cf-ai-range`, `~320 MB` added compose RAM ceiling) so every lab preserves white-box 4-tier source diffs, deterministic Defender replay, and zero cross-student state corruption.
6. **AI Range Runtime Default:** Default `cf-ai-range` to a deterministic local Glass-Box Prompt/BM25-RAG/JSON-RPC-2.0-MCP pipeline (`0` API keys, `<15ms`, CI-reproducible Defender replay) with optional `docker compose --profile ollama` opt-in bound strictly to `ai_range_isolated`.

---

## 4. 5-Path · 28-Unit Catalog & 4-Beat Lesson Arc

### 4.1 5-Path Curriculum Architecture (`Path -> Course -> Module`)
1. **Path 0 · Web & HTTP Foundations** *(Starting from scratch · `Info -> Easy` · Client-Side `foundations.json`)*:
   - **Course 0.1:** `L0.1` HTTP Wire Anatomy · `L0.2` Source->Guard->Sink Taint Trace · `L0.3` Why Naive Blocklists Break (`str_replace` bypass sandbox) · `L0.4` Reading 4-Tier Server Diffs + Optional 2-Minute Diagnostic Placement Check.
2. **Path 1 · Classic Web Exploitation & Hardening** *(Starting from scratch -> Practitioner · `Easy -> Medium` · `DVWA :8081` · `14` modules / `42` tiered missions)*:
   - **Course 1.1 — Injection Mastery:** `sqli`, `sqli_blind`, `exec`
   - **Course 1.2 — Client-Side & Browser Trust:** `xss_r`, `xss_s`, `xss_d`, `csp`, `javascript`
   - **Course 1.3 — Auth, Sessions & Workflows:** `brute`, `weak_id`, `csrf`, `captcha`
   - **Course 1.4 — Server File Boundaries:** `fi`, `upload`
3. **Path 2 · Modern REST API & GraphQL Security** *(Know Web Basics · `Medium -> Hard` · `cf-modern-range :8082` · `M3A`)*:
   - **Course 2.1 — OWASP API Top 10 (REST/JSON):** `modern/idor_bola/`, `modern/jwt_auth/`, `modern/mass_assign/`
   - **Course 2.2 — GraphQL Security (`DVGA` patterns):** `modern/gql_introspect_idor/`, `modern/gql_batch_auth/` *(Phase 2B `modern/ssrf_meta/` & `modern/ssti_jinja/` arrive in M4 behind strict isolation gates)*
4. **Path 3 · AI & Agentic Security (`OWASP LLM 2025 + ASI01–ASI10`)** *(Know Basics -> Specialist · `Medium -> Hard` · `cf-ai-range :8083` · `M3B`)*:
   - **Course 3.1 — LLM/RAG Guardrails:** `ai/prompt_inject/`, `ai/rag_poison/`
   - **Course 3.2 — Agentic MCP & AI-Assisted SOC:** `ai/mcp_tool_poison/`, `ai/agent_excessive_agency/`, `ai/ai_triage_evasion/`
5. **Path 4 · Purple-Team Blind Capstones** *(Upskilling for experts · `Hard -> Insane`)*:
   - **Course 4.1 — Blind Mystery Assessments:** Cross-domain Mystery Mode classification & remediation across all active engines.

### 4.2 Uniform 4-Beat Lesson Arc Inside the Studio (`100dvh` Tabbed Disclosure)
Instead of cramming 4 panels vertically into one crowded view, every hands-on lab unfolds across 4 clean progressive tabs in the Studio left pane alongside `.cf-darkroom` source/wire inspection on the right:
1. **Beat 1 · `Brief` (~90s):** Incident Brief, 3-node clickable/visual **Taint Pipeline** (`Source -> Broken Guard -> Sink`), zero-penalty **Predict Check** before editing, and 1-sentence **AI-Era Attack Note**.
2. **Beat 2 · `Execute` / `Remediate` (~3m):** Blind Sink Locate in `.cf-darkroom` -> non-scoring HTTP Workbench `Probe` (unlocks Hint Tier 2 cleanly for Attackers!) -> live execution / 3-gate Defender verification.
3. **Beat 3 · `Hints` / `Patch Audit` (~4m):** Focused diff exploration (`low -> medium -> high`) explaining why naive/AI-Copilot blocklists collapse; `Hints` cleanly locks in `Assessment` focus mode.
4. **Beat 4 · `Transfer` (~2m, Post-Solve / Post-Verify Gated):** Unlocks `CrossStackTransferCard` (`PHP`, `Python/FastAPI`, `Node/Express` side-by-side + 3-point PR review checklist) and Cross-Role *"Other Side of the Wire"* debrief, feeding into decay-ordered unprimed 2-step Recall Drills & Course Topic Rewinds.

---

## 5. Mandatory Security, Anti-Spoiler & Craft Invariants (`@bar-raiser` + `/frontend-design`)

1. **`GET /api/tracks` & `GET /api/curriculum/roadmap` MUST Stay 100% Spoiler-Free:** Never return `cross_stack_fixes`, `cross_role_debrief`, `debrief`, `hints`, `sink_pattern`, `patch_quiz`, or `is_vulnerable` on catalog endpoints. Gate `cross_stack_fixes` and `cross_role_debrief` strictly on `GET /api/challenges/{id}/source` when server-verified (`solved_any` / `verified_flag`) AND not in active Mystery Mode.
2. **Zero-Spoiler Unprimed Recall Drills:** Strip `module_key` and `is_vulnerable` pre-submit, use neutral snippet prompts without vulnerability names, send opaque `drill_id` + 4 CWE choices for 2-step retrieval, and order queues by Postgres timestamp decay (`review_due > 21d`, `fading 7–21d`, `fresh < 7d`).
3. **Bounded Memory & Unified Range Concurrency:** `_PROBED_CHALLENGES`, `_LOCATED_SINKS`, and `_MYSTERY_CLASSIFIED` share `_MAX_PEDAGOGY_ENTRIES = 10_000` + `purge_user_pedagogy` / `purge_challenge_pedagogy`. Shared `acquire_range_slot` covers all 3 engines in M3/M4.
4. **Ref Grammar & XSS Hygiene:** `_DVWA_PAGE_REF_RE` stays strictly closed to `^(?:vulnerabilities|modern|ai)/[a-z0-9_]+/(?:\?[a-z0-9_=&%-]*)?$`; all target outputs/snippets render as escaped text / `<pre>`, zero `dangerouslySetInnerHTML`.
5. **Anti-Cramping Spatial Discipline:** Generous padding (`p-4`/`p-5`), crisp `1px` hairlines, 1 state-driven primary CTA in the Roadmap header, calm 3-Lens selector without multi-dropdown walls, max 2–3 badges per card, `>=12px` type, `@phosphor-icons/react` only.

---

## 6. Phased Execution Milestones

- **M2A (Active Now — 0 New Containers, 0 DB Schema Changes):**
  `backend/curriculum/` JSON engine (`schema.py`, `loader.py`, `paths.json`, `foundations.json`, `dvwa_*.json`, `lab_guides.py` shim) -> `tutor_engine.py` bounded probes + timestamp decay + dynamic non-punitive `trust_score` -> spoiler-free `/api/tracks` + `/api/curriculum/roadmap` + gated `cross_stack_fixes`/`cross_role_debrief` + decay-ordered 2-step `/api/mastery` -> spacious 5-Path Roadmap, interactive Path 0 modal, tabbed 4-Beat Studios, `CrossStackTransferCard`, unprimed 2-step `RecallDrillModal`, stale `"Set Live"` copy fix, `check_bundle_isolation.mjs` token guards, `test_curriculum_integrity.py`, live dual-origin E2E, and looping swarm reviews.
- **M3A (`cf-modern-range :8082`):** Dedicated `modern_range` (`128m`, `read_only`, `cap_drop:[ALL]`, zero secrets) + `modern_range_proxy` (`32m`) + `ModernRangeAdapter` (disk-read handlers, no `/__meta/source`) + 5 REST/GraphQL 4-tier Python modules + AST sandbox gate.
- **M3B (`cf-ai-range :8083`):** Dedicated `ai_range` + `ai_range_proxy` + `AiRangeAdapter` + 5 AI/RAG/MCP/Agentic/SOC-triage 4-tier Python modules (deterministic default + optional `--profile ollama` + Glass-Box Trace tab).
- **M2B (Public `/` Editorial Landing Page):** Lazy `<100 KB` gzip `/` funnel showcasing the multi-engine Web + API/GraphQL + AI/MCP academy (`RoleLandingPage` preserved behind login at `/home`) + `AttackerParticles`/`DefenderParticles` cleanup.
- **M4 (High-Risk Sandboxed Targets, Post-Project-I V2 Schema & Bespoke Ops Hubs):** `ssrf_meta` (loopback-only mock metadata), `ssti_jinja` (per-request CPU/RAM-capped subprocess sandbox), optional V2 Alembic persistence (`learner_progress`, `recall_reviews`, `post_mortems`), and bespoke Moderator/Admin hubs + `FORGE-01` per [FORGE_01_COMPANION_CONCEPT.md](../FORGE_01_COMPANION_CONCEPT.md).
