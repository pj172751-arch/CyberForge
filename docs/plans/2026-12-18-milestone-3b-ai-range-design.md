# Milestone 3B Design & Verification Record: `cf-ai-range (:8083)` + V2 Interactive AI X-Ray

> **Status:** `VERIFIED (READY FOR FOUNDER COMMIT)` · **Base:** `9d86b77` · **Schema Freeze (`Gate 4`):** `backend/models.py` unchanged (`8` tables) · **Next Step:** `M2B` Public `/` Editorial Landing Page.

---

## 1. Strategic Overview & Competitor Differentiation

Milestone 3B upgrades CyberForge from **19 -> 24 live hands-on labs** across **3 zero-egress container engines** (`DVWA :8081`, `Modern REST/GraphQL :8082`, and `cf-ai-range :8083`) and splits `Paths -> Courses -> Modules` into **27 role-native courses** (`A00..A13` Attacker, `D00..D12` Defender).

| Competitor Reference (Live Browser Research `2026-12-18`) | Strength | Gap Closed by CyberForge M3B |
| :--- | :--- | :--- |
| **Lakera Agent Breaker** (`play.lakera.ai`) | Zero-API-key browser UI, MCP/PDF themes | Black-box `0–100` guessing, attack-only → Closed by **4-Step Glass-Box X-Ray View** + Defender Python patch replay |
| **PortSwigger Web LLM** (`portswigger.net`) | Intuitive SSRF mental model for non-ML devs | No RAG/MCP labs, static defense checklist → Closed by live **RAG + MCP + Agent + SOC Triage** 4-tier code labs |
| **DVMCP** (`damn-vulnerable-mcp-server`) | Rich JSON-RPC MCP attack taxonomy | High install/API-key friction, attack-only → Closed by `<15ms` zero-key embedded range + SHA-256 lockfile defense replay |
| **TryHackMe AI / Agentic** (`tryhackme.com`) | Paired Attack + Defense rooms, no ML prereq | Paywalled & VM-bound → Closed by unified `low -> impossible` source diffs + automated benign-traffic regression proof |

---

## 2. Locked Design Decisions

1. **Deterministic Glass-Box Engine Only (Zero API Keys / Zero Ollama Downloads):** `cf-ai-range` runs `PromptAssembler`, pure-Python `BM25Retriever`, `MCPRegistry` + `MockToolDispatcher` (JSON-RPC 2.0 + canonical SHA-256 lockfiles), and `TriageEngine` strictly in memory (`<15ms`, zero host secrets, zero external egress). Optional `--profile ollama` stays deferred to `M4+`.
2. **All 5 AI & Agent Modules Live (`24` Total Live Labs):**
   - `ai/prompt_inject/` — **Trick a Company Chatbot into Leaking Secrets** (`OWASP LLM01/LLM07 · CWE-77`)
   - `ai/rag_poison/` — **Hide Secret Orders Inside an Uploaded Document** (`OWASP LLM01/LLM08 · CWE-284`)
   - `ai/mcp_tool_poison/` — **Trojan-Horse Plugin: Hide Attacks in a Tool's Description** (`OWASP ASI02/ASI04 · CWE-94`)
   - `ai/agent_excessive_agency/` — **Make a Junior AI Assistant Run Admin Actions** (`OWASP LLM06/ASI01 · CWE-862`)
   - `ai/ai_triage_evasion/` — **Fool an AI Security Bot into Marking a Hack as 'Safe'** (`OWASP ASI09/LLM09 · CWE-693`)
3. **Plain-English First + 2 Bite-Sized Courses Per Role (`25 -> 27` Courses):**
   - **Attacker:** `A11` *Breaking AI Chatbots & Document Search* (2 labs) → `A12` *Exploiting AI Assistants, Plugins & Security Bots* (3 labs) → `A13` *Blind Offensive Capstone* (3 engines).
   - **Defender:** `D10` *Locking Down AI Chatbots & Document Search* (2 labs) → `D11` *Securing AI Plugins, Permissions & Security Bots* (3 labs) → `D12` *Blind SOC Capstone* (3 engines).
4. **9-Container Zero-Egress Architecture:**
   - Added `ai_range` (`python:3.12-slim`, UID `10001:10001`, `read_only: true`, `cap_drop: [ALL]`, `128m` RAM, `cpus: 0.5`, `pids_limit: 64`, `environment: []`, `ai_range_isolated` `internal: true`) + secret-free `ai_range_proxy` (`32m`, `127.0.0.1:8083:8083`).
   - Extracted shared `backend/targets/http_utils.py` (`TargetCheckResult`, `SingleflightHealthCache`, ASCII/CRLF header validator, disk handler loader, JSON wire-trace builder) shared across `dvwa.py`, `modern.py`, and `ai_range.py`.
   - `verify_defense` tests `low`, `medium`, `high` + up to `5` live cohort payloads + mandatory HTTP `200` `legitimate_check`.

---

## 3. V2 Interactive AI X-Ray Frontend

- **`src/public/learning/GlassBoxTraceView.jsx`:** Darkroom `#0E1014` interactive inspector over compressed Nano Banana plate `ai-xray-darkroom-plate.jpg` (`36,514 B`) with corner `+` register ticks, Linear-style 4-badge telemetry strip (including Defender `Normal Traffic OK` pill), `0ms` clickable/keyboard `1`–`4` execution rail (`What the AI Saw` → `What the AI Tried to Do` → `What the Safety Code Checked` → `What Happened`), proportional stage duration bars, `X-Ray | Raw JSON` toggle, Cobalt vs. Vermilion/Emerald context trust segments, and Vercel-style tool-call lifecycle cards with SHA-256 badges — strictly escaped React text / `<pre>` (`0` `dangerouslySetInnerHTML`).
- **`HttpWorkbench.jsx` & `TopicCourseRoom.jsx`:** Added segmented `Compose | Context Preview` toggle, 1-click benign preset chips + `Reset Normal Example`, labeled per-module AI inputs (`ticket_note`, `uploaded_note`, `plugin_manifest`, `caller_role`/`steps`, `http_log`/`user_agent`), compressed Nano Banana banner plate `ai-course-vellum-plate.jpg` (`40,129 B`), and geometric tick-and-block progress strip.

---

## 4. Verification Summary

- **Gate 1 (`unittest`):** `60/60` tests passing (`test_ai_sandbox_safety.py` 10/10 + `test_ai_range.py` 7/7 + full backend suite).
- **Gates 2, 3, 5 (`npm run verify`):** `oxlint` `0` warnings / `0` errors across `57` files; `dist/public` `1850.7 KB` (max `344.3 KB`); `dist/ops` `646.2 KB` (max `251.2 KB`); `ZERO_LEAKS_OK` (all 7 `CF-AI-*` canaries + `GlassBoxTraceView` fenced).
- **Gate 4 (`backend/models.py`):** `git diff --name-only backend/models.py` empty.
- **Gate 6 (`compileall` + `detect.mjs`):** Clean; `detect.mjs --json src` returned `[]`.
- **Gate 7 (Live Stack, A/B Matrix & Dual-Origin E2E):** All 3 isolated networks `Internal=true`; `/health/ranges` `overall_status: "ok"` (`:8081`, `:8082`, `:8083`); live A/B `10`-round concurrent matrix `A_WINS=10/10`, `B_CLEAN=10/10`, `LEAKS=0`; Dual-origin E2E (`:8080` desktop `1440x900` + mobile `390x844` + `:8443` Ops) passed with `0` console errors, `0` HTTP `>= 500`, `0px` horizontal overflow, `remaining_synthetic: 0` in Postgres.
