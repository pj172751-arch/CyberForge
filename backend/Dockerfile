# CyberForge Control-Plane API (FastAPI + Python 3.12, non-root, single-worker for frozen 8-table schema)
# Build: docker build -f backend/Dockerfile -t cyberforge-backend:local .
FROM python:3.12-slim AS builder

ENV PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /build
COPY backend/requirements.txt ./requirements.txt
RUN pip install --prefix=/install -r requirements.txt

FROM python:3.12-slim AS runtime

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PATH="/usr/local/bin:${PATH}"

RUN groupadd --gid 10001 cyberforge \
    && useradd --uid 10001 --gid 10001 --home-dir /app --no-create-home --shell /usr/sbin/nologin cyberforge

WORKDIR /app
COPY --from=builder /install /usr/local
COPY --chown=10001:10001 backend ./backend
RUN mkdir -p /app/storage/rag_index && chown -R 10001:10001 /app/storage

USER 10001:10001
EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
    CMD ["python", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health', timeout=3).read()"]

# ponytail: pinned to --workers 1 while refresh families, JTI revocations, rate limits, and
# pedagogy state stay in single-process RAM under frozen 8-table models.py (Wave B moves to Redis/Alembic).
CMD ["uvicorn", "backend.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "1"]
