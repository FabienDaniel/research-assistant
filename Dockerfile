FROM node:22-slim AS ui
WORKDIR /ui
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build


FROM python:3.11-slim AS app
COPY --from=ghcr.io/astral-sh/uv:0.13.9 /uv /usr/local/bin/uv
WORKDIR /app

# uv.lock pins the CUDA 11.8 torch for the host GPU. Containers have no GPU, so the image
# installs the CPU build of the same torch version and every other package at its locked version.
COPY pyproject.toml uv.lock ./
RUN uv export --frozen --no-dev --no-hashes --no-emit-project \
        | grep -vE '^(torch|triton|nvidia-)' > /tmp/requirements.txt \
    && uv pip install --system --no-cache torch==2.7.1 --index-url https://download.pytorch.org/whl/cpu \
    && uv pip install --system --no-cache --no-deps -r /tmp/requirements.txt \
    && rm /tmp/requirements.txt

# UID 1000 matches the usual host user, so files the dev override writes into mounted folders stay theirs.
RUN useradd --uid 1000 --create-home app && mkdir -p /cache/hf && chown app /cache/hf
USER app

COPY --chown=app research_assistant/ research_assistant/
COPY --from=ui --chown=app /ui/dist/ frontend/dist/

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    HF_HOME=/cache/hf \
    WEB_HOST=0.0.0.0 \
    FRONTEND_DIST=/app/frontend/dist
EXPOSE 8000
CMD ["python", "-m", "research_assistant.web"]
