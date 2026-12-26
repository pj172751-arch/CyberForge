# CyberForge Assistant Guide

Refer to [AGENTS.md](AGENTS.md) for the active architecture snapshot, **Always-On Self-Activating Unified Workflow** (`GSD Core + Tiered /swarm + using-superpowers + ask-matt + prompt-engineer + context7-mcp + ponytail (full) + CodeRabbit + Oil UI / Impeccable / Generative UI` — invoke proactively even without explicit slash commands), 7 Permanent Gates, and progressive-disclosure routing table. On session resume, read [docs/PROJECT_MEMORY_HANDOFF.md](docs/PROJECT_MEMORY_HANDOFF.md) first.

## Key Developer Commands (Windows PowerShell 5.1)
- **Start 9-Container Stack:** `docker compose up -d --remove-orphans`
- **Verify Container Status:** `docker compose ps`
- **Run FastAPI Backend (`:8000`):** `.\.venv\Scripts\python.exe -m uvicorn backend.main:app --host 0.0.0.0 --port 8000`
- **Full Backend Test & Audit Suite:** `.\.venv\Scripts\python.exe -m unittest discover -s backend/tests -v`
- **Frontend Dev — Public (`:5173`) / Ops (`:5174`):** `npm run dev` / `npm run dev:ops`
- **Full Frontend Verify (Lint + Dual Build + Bundle/Nginx/Storage Gate):** `npm run verify`
- **Verify 8-Table Schema Freeze:** `git diff --name-only backend/models.py`

## Safety Rules
- Never commit `.env`, secrets, or scratch artifacts.
- Keep `backend/models.py` permanently re-frozen at the 8 core tables (v2 schema: `attacker`/`defender` include `age` `CHECK 13..120` + `accepted_terms_version`/`accepted_terms_at`; `attempts` includes `target_security_level`; FK/query indexes; `_utc_now_naive`) unless explicitly approved.
- Never run `git add` / `git commit` / `git push` unless the user explicitly authorizes it for that session.
