"""ACMS document recognition service.

Independent CPU-only service: PaddleOCR (en + arabic script) + rule-based
document-type classification, image-quality assessment and ICAO TD3 MRZ
validation. It never logs document contents and never returns raw OCR text
from /v1/recognize (only counts/scores). The legacy /ocr endpoint implements
the pre-existing ACMS_OCR_URL contract used for identity/receipt fields.
"""
from __future__ import annotations

import asyncio
import hmac
import os
import re
import time
from contextlib import asynccontextmanager

import numpy as np
from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import JSONResponse

from .classifier import assess_quality, classify_text, detect_mrz, extract_legacy_fields, load_image
from .ocr_engine import OcrEngine

MAX_BYTES = 5 * 1024 * 1024
EXPECTED_TYPES = {
    "PASSPORT", "TAZKIRA", "TAZKIRA_ELECTRONIC", "ID_CARD", "PHOTO",
    "BIRTH_CERT", "MARRIAGE_CERT", "PAYMENT_RECEIPT", "RESIDENCE_DOC", "OTHER", "UNKNOWN",
}

engine = OcrEngine()
semaphore = asyncio.Semaphore(int(os.environ.get("DOCREC_CONCURRENCY", "1")))


@asynccontextmanager
async def lifespan(_app: FastAPI):
    yield


app = FastAPI(title="ACMS Document Recognition", lifespan=lifespan)


def _secret() -> str:
    return os.environ.get("DOCREC_SECRET", "").strip()


def require_auth(request: Request) -> None:
    secret = _secret()
    if not secret:
        raise HTTPException(status_code=503, detail="recognition service disabled (DOCREC_SECRET unset)")
    provided = request.headers.get("x-docrec-secret", "")
    auth = request.headers.get("authorization", "")
    if auth.lower().startswith("bearer "):
        provided = auth[7:].strip()
    if not provided or not hmac.compare_digest(provided, secret):
        raise HTTPException(status_code=401, detail="unauthorized")


@app.get("/health")
async def health():
    return {
        "status": "ok",
        "service": "acms-document-recognition",
        "engine": engine.describe(),
        "pipelinesLoaded": engine.loaded,
        "authConfigured": bool(_secret()),
    }


def decide(expected: str, detected: str, confidence: float, quality: dict, line_count: int) -> tuple[str, list[str]]:
    issues = quality["issues"]
    severe = any(i in issues for i in ("BLUR_SEVERE", "TOO_DARK", "TOO_BRIGHT", "TOO_SMALL"))
    if severe:
        return "IMAGE_QUALITY_FAILED", [f"quality:{i}" for i in issues]
    if expected in ("UNKNOWN", "OTHER"):
        return "NEEDS_REVIEW", ["expected_type_not_strict"]
    if detected == expected and confidence >= 0.65:
        return "MATCH", [f"detected:{detected}", f"confidence:{confidence:.2f}"]
    if detected != "UNKNOWN" and detected != expected and confidence >= 0.75:
        return "WRONG_DOCUMENT", [f"detected:{detected}", f"confidence:{confidence:.2f}", f"expected:{expected}"]
    if issues:
        return "NEEDS_REVIEW", [f"quality:{i}" for i in issues]
    return "NEEDS_REVIEW", ["low_confidence_or_unknown_type", f"detected:{detected}", f"confidence:{confidence:.2f}"]


def run_recognition(data: bytes, expected: str) -> dict:
    started = time.perf_counter()
    try:
        img = load_image(data)
    except Exception:
        return {"state": "PROCESSING_FAILED", "reasons": ["decode_failed"], "processingMs": int((time.perf_counter() - started) * 1000)}
    quality = assess_quality(img)
    texts, scores, lang_used, rotation = engine.recognize(img)
    mrz = detect_mrz(texts)
    detected, confidence, reasons = classify_text(texts, mrz, img)
    state, decide_reasons = decide(expected, detected, confidence, quality, len(texts))
    reasons = reasons + decide_reasons
    return {
        "state": state,
        "expectedType": expected,
        "detectedType": detected,
        "confidence": round(float(confidence), 3),
        "reasons": reasons,
        "quality": quality,
        "ocr": {
            "lineCount": len(texts),
            "languagesTried": lang_used,
            "meanConfidence": round(float(np.mean(scores)), 3) if scores else 0.0,
            "rotationApplied": rotation,
        },
        "mrz": ({"present": True, "valid": mrz["valid"]} if mrz else {"present": False, "valid": False}),
        "engine": engine.describe(),
        "processingMs": int((time.perf_counter() - started) * 1000),
    }


@app.post("/v1/recognize")
async def recognize(request: Request, file: UploadFile = File(...), expectedType: str = Form("UNKNOWN")):
    require_auth(request)
    expected = expectedType.strip().upper()
    if expected not in EXPECTED_TYPES:
        raise HTTPException(status_code=400, detail="invalid expectedType")
    data = await file.read(MAX_BYTES + 1)
    if len(data) == 0:
        raise HTTPException(status_code=400, detail="empty file")
    if len(data) > MAX_BYTES:
        raise HTTPException(status_code=413, detail="file too large")
    if semaphore.locked():
        return JSONResponse(status_code=503, content={"state": "PROCESSING_FAILED", "reasons": ["service_busy"]})
    async with semaphore:
        result = await asyncio.to_thread(run_recognition, data, expected)
    return result


@app.post("/ocr")
async def legacy_ocr(request: Request):
    """Legacy ACMS_OCR_URL contract (lib/identity/ocr.ts): raw bytes in, {fields:{...}} out."""
    require_auth(request)
    data = await request.body()
    if len(data) == 0:
        raise HTTPException(status_code=400, detail="empty body")
    if len(data) > MAX_BYTES:
        raise HTTPException(status_code=413, detail="file too large")
    doc_type = (request.headers.get("x-document-type") or "UNKNOWN").upper()

    def _run() -> dict:
        try:
            img = load_image(data)
        except Exception:
            return {"fields": {}}
        texts, _scores, _lang, _rot = engine.recognize(img)
        return {"fields": extract_legacy_fields(texts, doc_type)}

    async with semaphore:
        return await asyncio.to_thread(_run)
