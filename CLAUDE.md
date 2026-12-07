# CyberForge Assistant Guide

Refer to [AGENTS.md](AGENTS.md) for the active architecture, frozen 8-table schema, and operational boundaries.

## Key Developer Commands
- **Start Docker Stack**: `docker compose up -d`
- **Verify Stack**: `docker compose ps`
- **Run Backend**: `.\.venv\Scripts\python.exe -m uvicorn backend.main:app --reload --port 8000`
- **Backend Tests**: `.\.venv\Scripts\python.exe -m unittest discover -s backend/tests -v`
- **Frontend Dev (Public :5173)**: `npm run dev`
- **Frontend Dev (Ops :5174)**: `npm run dev:ops`
- **Full Frontend Verify (Lint + Build Both + Bundle Isolation)**: `npm run verify`

## Safety Rules
- Never commit `.env` or secrets.
- Keep `backend/models.py` frozen at the 8 core tables unless explicitly approved.
- Never run `git add` / `git commit` unless the user explicitly authorizes it for that session.
