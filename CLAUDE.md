# CyberForge Assistant Guide

Refer to [AGENTS.md](AGENTS.md) for the active architecture snapshot, mandatory execution loop, 7 Permanent Gates, and progressive-disclosure routing table. On session resume, read [docs/PROJECT_MEMORY_HANDOFF.md](docs/PROJECT_MEMORY_HANDOFF.md) first.

## Key Developer Commands (Windows PowerShell 5.1)
- **Start 7-Container Stack:** `docker compose up -d --remove-orphans`
- **Verify Container Status:** `docker compose ps`
- **Run FastAPI Backend (`:8000`):** `.\.venv\Scripts\python.exe -m uvicorn backend.main:app --host 0.0.0.0 --port 8000`
- **Full Backend Test & Audit Suite:** `.\.venv\Scripts\python.exe -m unittest discover -s backend/tests -v`
- **Frontend Dev — Public (`:5173`) / Ops (`:5174`):** `npm run dev` / `npm run dev:ops`
- **Full Frontend Verify (Lint + Dual Build + Bundle/Nginx/Storage Gate):** `npm run verify`
- **Verify 8-Table Schema Freeze:** `git diff --name-only backend/models.py`

## Safety Rules
- Never commit `.env`, secrets, or scratch artifacts.
- Keep `backend/models.py` frozen at the 8 core tables unless explicitly approved.
- Never run `git add` / `git commit` / `git push` unless the user explicitly authorizes it for that session.
