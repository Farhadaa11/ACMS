# ACMS OCR service (private)

PaddleOCR-based document intelligence for ACMS: image enhancement + OCR of
identity documents (passport, e-Tazkira, paper Tazkira) and bank payment
receipts. This service is **private infrastructure**: it listens on the
Docker compose internal network only and must never publish a host port or
be reachable from the internet.

Host target: **Ubuntu 26.04** with Docker. The image is based on
`python:3.11-slim` (Debian) — the host OS only needs Docker.

## API

| Route | Auth | Description |
|---|---|---|
| `GET /healthz` | none | `{ok, engine, engineVersion, modelsLoaded}` |
| `POST /v1/ocr` | `Authorization: Bearer <OCR_SERVICE_TOKEN>` | Raw image bytes in `Content-Type` header; headers `x-document-type`, `x-ocr-lang` (`en`/`arabic`/`auto`). Returns JSON lines with confidences/bboxes, quality metrics, engine info and a base64 enhanced PNG. |

- Request body limit: 8 MiB. Images only (PDF is rejected by the app layer).
- The service never logs document text — only document type, language,
  line count, mean confidence and processing time.

## Configuration (environment)

| Variable | Default | Meaning |
|---|---|---|
| `OCR_SERVICE_TOKEN` | empty (requests rejected) | Shared Bearer token; must match `ACMS_OCR_TOKEN` in the app env. |
| `OCR_BIND` | `127.0.0.1` | Bind address. Compose sets `0.0.0.0` (container-internal network only). |
| `OCR_PORT` | `8808` | Listen port inside the container. |
| `OCR_WARMUP_LANGS` | `en,arabic` | Languages pre-loaded in a background thread at startup. |
| `PADDLE_PDX_ENABLE_MKLDNN_BYDEFAULT` | `false` (set in Dockerfile) | Avoids a paddlepaddle 3.3.1 oneDNN/PIR crash seen on Windows; safe on Linux CPU too. |

## Run with compose (production path)

```bash
# in .env.production:
# ACMS_OCR_URL=http://ocr:8808/v1/ocr
# ACMS_OCR_TOKEN=<random >=32 bytes>
# ACMS_OCR_ALLOW_HTTP=1        # explicit opt-in: private compose-network HTTP
docker compose --profile ocr up -d --build ocr
docker compose --profile ocr ps   # wait until (healthy)
curl -s http://127.0.0.1:3000/api/health   # app health from the host side
```

`ACMS_OCR_URL` with plain HTTP is rejected in production unless
`ACMS_OCR_ALLOW_HTTP=1` is set explicitly; the compose network is
bridge-isolated and the service publishes no ports, so the token never
leaves the host.

## Run locally without Docker (development)

```bash
cd ocr-service
python -m venv .venv
# Windows: .venv\Scripts\activate   |   Linux/macOS: source .venv/bin/activate
pip install -r requirements.txt
set OCR_SERVICE_TOKEN=dev-token        # PowerShell: $env:OCR_SERVICE_TOKEN="dev-token"
set OCR_PORT=8808
python server.py
```

> Windows note: paddlepaddle 3.3.1 wheels need the MSVC runtime
> (`vcomp140.dll`). If `import paddle` fails with `DLL load failed`, install
> the Microsoft Visual C++ Redistributable (x64), or copy a genuine signed
> `vcomp140.dll` into `Lib\site-packages\paddle\base\` inside your venv.
> This is a local-development quirk only; the Linux container is unaffected.

Models (PP-OCRv6 + `arabic_PP-OCRv5_mobile_rec`) download on first use into
`PADDLEX_HOME` and are cached in the container layer afterwards; expect the
first `/healthz` after a cold start to report `modelsLoaded` once warmup
finishes. Warmup runs in a background thread so manylinux hosts answer
health checks during model load.

## Performance (measured, this development machine, CPU)

- Passport (English): ~26–37 s/image including enhancement + OCR.
- Receipt: similar; Arabic Tazkira slightly faster with the mobile rec model.
- Raise `ACMS_OCR_TIMEOUT_MS` (default 60000, max 150000) on slower hosts.
  Uploads never block forever: timeout/unconfigured ⇒ manual review.

## Behaviour contract with the app

- Unconfigured/unreachable OCR ⇒ **manual review**, never a fake success.
- OCR alone never marks a payment verified; best receipt outcome is
  `PENDING_BANK_CONFIRMATION` until FINANCE approval.
- Low-confidence critical fields (document number, dates, amount, trace)
  route to staff review; citizens only see comparison results and Persian
  re-take guidance, never other people's data.
