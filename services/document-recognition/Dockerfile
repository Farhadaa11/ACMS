# ACMS Document Recognition service — CPU only, internal network only.
FROM python:3.11-slim-bookworm

ENV PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    DOCREC_LANGS=en,arabic

WORKDIR /app

COPY requirements.txt .
# PyPI (the official Paddle CDN timed out from this network during testing;
# switch -i to https://www.paddlepaddle.org.cn/packages/stable/cpu/ if faster).
# libgomp1 is required by the paddlepaddle wheel (OpenMP); libglib2.0-0 + libgl1 by OpenCV (paddlex pulls opencv-contrib).
RUN apt-get update && apt-get install -y --no-install-recommends libgomp1 libglib2.0-0 libgl1 \
 && rm -rf /var/lib/apt/lists/* \
 && pip install --no-cache-dir --timeout 600 --retries 8 -r requirements.txt

COPY app ./app
COPY warmup.py .

RUN useradd --create-home --uid 10001 docrec \
 && mkdir -p /data/models \
 && chown -R docrec:docrec /app /data
USER docrec
ENV HOME=/data

# Pre-download OCR models (PP-OCR en + arabic) into the image so runtime
# needs no network access for models. Comment out on very small builders.
RUN python warmup.py

EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=10s --start-period=60s --retries=3 \
  CMD python -c "import urllib.request,sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:8000/health',timeout=5).status==200 else 1)"

CMD ["python", "-m", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "1", "--no-access-log"]
