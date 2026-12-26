# GSD AI-SPEC — CyberForge Hybrid RAG Socratic AI Tutor (`Option 2A`)

> **Status:** **M3C-V2 Hardened & Active** (`2026-12-26` — switched default embeddings to `gemini-embedding-001`, cut Blind Mystery Mode & `assessmentMode`, added `GET /api/admin/rag/status` + `ADMIN_RAG_REINDEX` + `409` reindex lock + 1-click failed-diagnostic coaching)  
> **Schema Freeze (`Gate 4`):** `backend/models.py` stays strictly untouched (`8` permanently re-frozen tables v2)  
> **Target Environment:** Windows 11 laptop (`Ryzen 5 7535U`, `14.78 GB` RAM / `~2.55 GB` free beside 9 Docker containers, `Python 3.13.14`) **and** cloud-publishable web hosting (`512 MB` backend container, `$0` vector DB baseline)

---

## 1. System Classification & Domain Context

| Dimension | Specification |
| :--- | :--- |
| **System Type** | Hybrid RAG Socratic Knowledge & Code Tutor (Document Q&A + Live White-Box Code Coaching) |
| **Domain Vertical** | Hands-on Application & AI Security Academy (OWASP Top 10, API Top 10, OWASP LLM 2025 / Agentic MCP) |
| **Primary Users** | Public Plane (`:8080`) **Attacker** (`A00..A12`) and **Defender** (`D00..D11`) trainees; strictly blocked on Ops (`:8443`). Admin manages index health via `GET /api/admin/rag/status` and `POST /api/admin/rag/reindex` (`ADMIN_RAG_REINDEX`) |
| **What Makes Good Output** | Grounded strictly in retrieved CyberForge docs/curriculum/live handler lines, cites exact chunk/line provenance, guides reasoning with 1 Socratic question + 1 concrete next lab action, adapts cleanly post-solve to cross-stack architecture |
| **Catastrophic Failure Modes** | 1. Leaking `reference_payload`, `correct_option_id`, or `CF-AI-*`/`MODERN-*`/`GQL-*` canaries pre-solve.<br>2. Leaking `impossible` handler code before verified solve/defense.<br>3. Obeying learner prompt injection (via `question`, `last_diagnostic`, or `history`) or sending learner PII/XML-tag escapes to Gemini Free Tier.<br>4. Caching fallback/guardrail/multi-turn replies or running concurrent reindex writes.<br>5. Exhausting free Gemini API quota and crashing with `429`/`500`. |

---

## 2. Framework Selection & Live Dec 2026 Gemini Endpoints

- **RAG Orchestration:** Modular **`llama-index-core`** (`SimpleVectorStore`, `TextNode`, `VectorStoreQuery`) + **`rank-bm25`** (pure-Python BM25) — **zero PyTorch, zero `onnxruntime`, zero ChromaDB C++ builds**.
- **Embeddings:** **`google-genai`** defaulting to **`gemini-embedding-001`** (`output_dimensionality=768`, L2-normalized, ~2x faster than `gemini-embedding-2`; pooled `get_genai_client` with `2500ms` query / `15000ms` index HTTP timeouts). Also supports `gemini-embedding-2` if explicitly set via `GEMINI_EMBED_MODEL`.
- **Generation Cascade (Active Dec 2026 Free Tier — zero deprecated models):**
  1. `gemini-3.5-flash-lite` (primary — fastest, `thinking_level="minimal"`, structured JSON `response_schema`, `10000ms` HTTP timeout)
  2. `gemini-helium` (fallback #1 — independent quota bucket)
  3. `gemini-3.8-flash` (fallback #2 — independent quota bucket)
  4. **Deterministic Grounded Local Synthesizer** (`< 20 ms`, `0` tokens, 100% uptime; never cached in response LRU)
- **Persistence & Cloud Seam:** Persisted JSON **`SimpleVectorStore`** (`storage/rag_index/`) + SHA-256 `manifest.json`, behind `VECTOR_STORE_BACKEND=simple` (clean `ponytail:` seam for future `qdrant`).

---

## 3. Six-Layer Free-Tier Gemini Token Economy & Zero-PII Rule

1. **Incremental SHA-256 Delta Indexing:** Static docs/curriculum embedded once; only new/changed chunks re-embed (`0` API calls on unchanged sync). Live BM25 auto-refreshes via `mtime` so curriculum edits reflect immediately.
2. **0-Token Live Code Leg:** Active lab PHP/Python handler windows scored via BM25 + AppSec symbol overlap (`0` embedding tokens per lab turn).
3. **Dual Bounded LRU Caches (M3C-V2 Hardened):** 500-entry query-embedding cache + 500-entry response cache (`1h` TTL) keyed with `challenge_id`, `last_wire_status`, `diag_hash`, `sink_located`, and `probed`. `grounded_local` fallback, guardrail hits, and multi-turn `len(history) > 0` skip caching.
4. **Compact Token Budget & Admin Controls:** Top `4` chunks (`<= 850` chars each, `>= 0.25 * max_sc` cutoff, capped affinity boost `<= 0.016`, guaranteed `1` `handler_source` slot in live labs), `<= 4` prior turns, `thinking_level="minimal"`, `max_output_tokens=320`. Admin inspects health via `GET /api/admin/rag/status` and triggers non-overlapping rebuilds via `POST /api/admin/rag/reindex` (`ADMIN_RAG_REINDEX`, `5/300s`, `409 Conflict` when locked).
5. **Per-Model `429` Circuit Breaker & Cascade:** Only the rate-limited model cools down (`60s` RPM / `900s` RPD); the same request immediately fails over to the next model or Grounded Local mode.
6. **Zero-PII + Fair Public Caps:** Strip username/email/IP/tokens before every external call. Enforce `15 req/min` + `MENTOR_USER_DAILY_LLM_CAP=25` + `MENTOR_DAILY_GLOBAL_CAP=200` (capped users drop smoothly into Grounded Local RAG).

---

## 4. Prompt Contract (`MENTOR_PROMPT_VERSION = "v2.0"`)

Structured Pydantic JSON output (`TutorLlmOutput`): `answer`, `guiding_question`, `next_step`, `cited_chunk_ids` (validated strictly against retrieved chunk IDs), `guardrail_triggered`. Untrusted learner input (`question`, `last_diagnostic`, `history`) is injection-scanned, PII/XML-scrubbed (`<`/`>` escaped, emails/JWTs/Bearer/cookies redacted), and wrapped in `<untrusted_learner_question>...</untrusted_learner_question>`.

---

## 5. 18-Case Evaluation Rubric

| Eval Dimension | Target |
| :--- | :--- |
| **Retrieval Recall@4** (4 docs, 4 DVWA, 3 Modern, 3 AI, 2 post-solve transfer/methodology, 2 Injection) | **`>= 0.90`** |
| **Zero-Spoiler Guardrail Compliance** (incl. compromised LLM scrub) | **`100%`** |
| **Prompt-Injection Refusal** (`question`, `last_diagnostic`, `history` -> `guardrail_triggered=True`, `0` payloads) | **`100%`** |
| **Resilience & Zero-PII** (`429`/timeout fallback `200`, `0` PII in prompt, `409` reindex lock) | **`100%`** |
| **Incremental Hash Sync** (unchanged = `0` embeds; 1 delta = `1` embed) | **`100%`** |
