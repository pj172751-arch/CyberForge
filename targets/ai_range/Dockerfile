FROM python:3.12-slim

RUN groupadd -g 10001 appgroup \
    && useradd -u 10001 -g 10001 -M -s /sbin/nologin appuser

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY --chown=10001:10001 app.py fixtures.py pipeline.py ./
COPY --chown=10001:10001 handlers/ ./handlers/

USER 10001:10001

EXPOSE 8083

CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "8083"]
