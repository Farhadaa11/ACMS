# ACMS Document Recognition Service

Independent CPU-only Python service used by the ACMS backend (Next.js) for
server-side document-type classification, OCR, image-quality assessment and
passport MRZ validation. Web and Android both talk to the **same** backend
endpoint (`POST /api/documents`); the backend — never the client — decides
the expected document type and calls this service.

## Endpoints

| Endpoint | Auth | Description |
|---|---|---|
| `GET /health` | none (internal only) | Engine/version/pipeline status. |
| `POST /v1/recognize` | `Authorization: Bearer $DOCREC_SECRET` | Multipart `file` + `expectedType` → `{state, detectedType, confidence, reasons, quality, ocr{lineCount,meanConfidence}, mrz{present,valid}, processingMs}`. **Never returns raw OCR text.** |
| `POST /ocr` | Bearer | Legacy ACMS contract (`lib/identity/ocr.ts`): raw bytes + `x-document-type` header → `{fields:{...}}` (MRZ-derived document number, dates, receipt amount/trace/bank heuristics). |

States: `MATCH`, `WRONG_DOCUMENT`, `NEEDS_REVIEW`, `IMAGE_QUALITY_FAILED`,
`PROCESSING_FAILED`. A low-confidence result is `NEEDS_REVIEW`, never a match.

## Classification approach (honest limits)

- OCR-first classification: PP-OCR text is scored against keyword evidence
  per canonical type (PASSPORT, TAZKIRA, BIRTH_CERT, MARRIAGE_CERT,
  RESIDENCE_DOC, ID_CARD, PAYMENT_RECEIPT, PHOTO) in Latin and Perso-Arabic
  scripts. There is **no off-the-shelf ML classifier** that distinguishes
  Afghan passport vs tazkira vs marriage certificate; training one would
  require a labelled set of real specimen images, which we do not fabricate.
- MRZ: ICAO TD3 two-line detection + 7-3-1 check digits. A valid MRZ is the
  strongest passport signal (0.97); an invalid-looking MRZ still indicates a
  passport booklet but caps confidence.
- Quality: Laplacian blur, brightness, minimum dimension, rotation retry
  (90° steps) when too little text is found.
- Languages: `en` (Latin) and `arabic` (Arabic script) PP-OCR models.
  Dari (Persian script) is covered by the arabic-script model for most
  letters. **Pashto is only partially supported** (ځ ړ ږ ښ ټ ډ characters
  may be misread) — Pashto documents fall back to `NEEDS_REVIEW` unless the
  Latin keywords/MRZ identify them. Do not claim full Pashto OCR.

## Models (downloaded at image build by the warm-up step)

Recorded during the local Docker build; re-verify with `pip freeze` in the
image if you rebuild.

| Component | Source | License |
|---|---|---|
| PaddlePaddle (CPU) | PyPI `paddlepaddle` wheel (official Paddle project) | Apache-2.0 |
| PaddleOCR / PaddleX pipelines | PyPI `paddleocr` (official PaddlePaddle project) | Apache-2.0 |
| PP-OCRv4/v5 detection+recognition models (en, arabic) | Downloaded by PaddleX from official Paddle model hosts (`paddlex` official_models cache under `$HOME/.paddlex`) | Apache-2.0 (PaddlePaddle project models) |
| FastAPI / Uvicorn / Pillow / OpenCV / PyMuPDF | PyPI | respective OSS licenses (MIT/BSD/Apache-2.0; PyMuPDF AGPL-3.0 — check before commercial redistribution) |

No model binaries are committed to this repository; they are baked into the
Docker image by `warmup.py` (`$HOME/.paddlex/official_models`).

Note: PyMuPDF is AGPL — if that is unacceptable for your deployment, replace
PDF rasterisation with Poppler (`pdftoppm`) via `pdf2image`.

## Privacy / safety

- No document contents, filenames or OCR text in logs (uvicorn access log off;
  app logs only method/state/ms).
- Uploads are processed in memory; no temp files written.
- 5 MB request cap, concurrency 1 (RAM protection), 30 s backend timeout.
- Bind only to internal Docker network (`compose.recognition.yaml` publishes
  no ports). For a local test run use `-p 127.0.0.1:18080:8000`.
- `DOCREC_SECRET` must be set or the service refuses recognition calls (503).

## Run (Docker)

```powershell
$env:DOCREC_SECRET = "<32+ random chars>"
docker compose -f compose.recognition.yaml up -d --build
# backend env:
# ACMS_DOCREC_URL=http://acms-docrec:8000
# ACMS_DOCREC_SECRET=<same secret>
# optional legacy receipt/identity OCR:
# ACMS_OCR_URL=http://acms-docrec:8000/ocr
# ACMS_OCR_TOKEN=<same secret>
```

Local loopback test:

```powershell
docker run -d --name acms-docrec-test -p 127.0.0.1:18080:8000 -e DOCREC_SECRET=<secret> acms-document-recognition:local
$env:DOCREC_SECRET_TEST = "<secret>"
python tests/run_service_tests.py http://127.0.0.1:18080
```
