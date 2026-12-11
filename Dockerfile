# One image: built React app served by FastAPI. Used for EC2 (docker compose) or any container host.
FROM node:22-slim AS web
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*
WORKDIR /app/backend
COPY backend/requirements.txt ./
ARG WITH_WHISPER=1
RUN if [ "$WITH_WHISPER" = "1" ]; then pip install --no-cache-dir -r requirements.txt; \
    else grep -v faster-whisper requirements.txt > r.txt && pip install --no-cache-dir -r r.txt; fi
# Optionally bake the Whisper weights into the image so the demo works without huggingface.co at the venue.
ARG PRELOAD_WHISPER=small
ENV HF_HOME=/models
RUN if [ "$WITH_WHISPER" = "1" ] && [ -n "$PRELOAD_WHISPER" ]; then \
      python -c "from faster_whisper import WhisperModel; WhisperModel('$PRELOAD_WHISPER', device='cpu', compute_type='int8')" \
      || echo 'Whisper preload skipped (no network); it will download on first use'; fi
COPY backend/ ./
COPY --from=web /app/frontend/dist /app/frontend/dist
EXPOSE 8000
CMD ["sh", "-c", "alembic upgrade head && python -m scripts.seed && uvicorn app.main:app --host 0.0.0.0 --port 8000"]
