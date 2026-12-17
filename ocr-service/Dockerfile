# syntax=docker/dockerfile:1
# ACMS private PaddleOCR service (ocr-service/).
# Internal compose network only — this image must never publish a host port.
# Host target: Ubuntu 26.04 (runs the container via Docker; base image is pinned below).
FROM python:3.11-slim

ENV PYTHONUNBUFFERED=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    PADDLE_PDX_ENABLE_MKLDNN_BYDEFAULT=false \
    OCR_BIND=0.0.0.0 \
    OCR_PORT=8808 \
    PADDLEX_HOME=/app/.cache/paddlex

RUN apt-get update \
 && apt-get install -y --no-install-recommends libgl1 libglib2.0-0 \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY requirements.txt ./
RUN pip install -r requirements.txt

COPY server.py engine.py enhance.py ./

RUN useradd --create-home --uid 10001 ocruser \
 && mkdir -p /app/.cache/paddlex \
 && chown -R ocruser:ocruser /app
USER ocruser

EXPOSE 8808
HEALTHCHECK --interval=30s --timeout=10s --retries=5 --start-period=120s \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8808/healthz', timeout=5)" || exit 1

CMD ["python", "server.py"]
