"""ACMS OCR service (private, authenticated, CPU PaddleOCR).

Binds loopback by default (127.0.0.1) or the container network in compose.
Never logs image bytes or OCR text; logs only document type, timings,
line counts and status codes.

Contract:
  GET  /healthz            -> {ok, engine, engineVersion, modelsLoaded}
  POST /v1/ocr             -> Bearer token required (OCR_SERVICE_TOKEN)
    headers: content-type: image/*, x-document-type, x-ocr-lang (en|arabic|auto)
    body: raw image bytes (<= 8 MiB)
    resp: {status, engine, engineVersion, width, height,
           enhancedPngBase64, quality, lines[], meanConfidence, processingMs}
  All errors are JSON {error: CODE}; a bad token is 401, an undecodable
  image is 400, an unavailable engine is 503.
"""
import base64
import json
import os
import sys
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

# PaddleX must not enable oneDNN/mkldnn by default: paddlepaddle 3.3.1 on
# Windows hits a PIR/oneDNN conversion fault (and native crashes) with
# PP-OCRv6 models. Plain paddle CPU inference is slower but correct.
os.environ.setdefault("PADDLE_PDX_ENABLE_MKLDNN_BYDEFAULT", "false")

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

MAX_BODY_BYTES = 8 * 1024 * 1024
SUPPORTED_LANGS = ("en", "arabic")


def _log(*args):
    print("[ocr]", *args, file=sys.stderr, flush=True)


def _token():
    return os.environ.get("OCR_SERVICE_TOKEN", "").strip()


def _pick_lang(requested, doc_type):
    if requested in SUPPORTED_LANGS:
        return requested
    if doc_type in ("TAZKIRA", "ELECTRONIC_TAZKIRA", "PAPER_TAZKIRA"):
        return "arabic"
    return "en"


class Handler(BaseHTTPRequestHandler):
    server_version = "ACMSOCR/1.0"

    def log_message(self, fmt, *args):  # silence default access log (may contain paths only, keep quiet)
        pass

    def _send_json(self, code, payload):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path != "/healthz":
            return self._send_json(404, {"error": "NOT_FOUND"})
        import engine as eng

        return self._send_json(200, {
            "ok": True,
            "engine": "paddleocr",
            "engineVersion": eng.ENGINE_VERSION,
            "device": "cpu",
            "modelsLoaded": eng.loaded_langs(),
        })

    def do_POST(self):
        if self.path != "/v1/ocr":
            return self._send_json(404, {"error": "NOT_FOUND"})
        started = time.time()
        doc_type = (self.headers.get("x-document-type") or "OTHER")[:40]
        token = _token()
        if not token:
            return self._send_json(503, {"error": "OCR_TOKEN_NOT_CONFIGURED"})
        auth = self.headers.get("Authorization") or ""
        if auth != "Bearer " + token:
            return self._send_json(401, {"error": "UNAUTHORIZED"})

        try:
            length = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            length = 0
        if length <= 0 or length > MAX_BODY_BYTES:
            return self._send_json(400, {"error": "BAD_BODY_SIZE"})
        body = self.rfile.read(length)
        if len(body) != length:
            return self._send_json(400, {"error": "BAD_BODY_SIZE"})

        import cv2
        import numpy as np

        img = cv2.imdecode(np.frombuffer(body, dtype=np.uint8), cv2.IMREAD_COLOR)
        if img is None:
            return self._send_json(400, {"error": "UNDECODABLE_IMAGE"})

        try:
            import enhance as enh
            import engine as eng

            enhanced, quality = enh.enhance(img)
            requested = (self.headers.get("x-ocr-lang") or "auto").strip().lower()
            lang = _pick_lang(requested, doc_type)
            lines = eng.run_ocr(enhanced, lang)
            mean_conf = eng.mean_confidence(lines)
            # Latin-script documents (passport MRZ, receipts) scanned with the
            # Arabic model, or vice versa, retry once with the other model
            # when confidence is very low.
            if requested == "auto" and lines and mean_conf < 0.35:
                other = "arabic" if lang == "en" else "en"
                alt = eng.run_ocr(enhanced, other)
                if eng.mean_confidence(alt) > mean_conf:
                    lines, lang, mean_conf = alt, other, eng.mean_confidence(alt)
            ok_encode, png = cv2.imencode(".png", enhanced)
            enhanced_b64 = base64.b64encode(png.tobytes()).decode("ascii") if ok_encode else ""
            status = "OK" if lines else "LOW_QUALITY"
            _log(doc_type, "lang=" + lang, "lines=", len(lines),
                 "conf=", mean_conf, "ms=", int((time.time() - started) * 1000))
            return self._send_json(200, {
                "status": status,
                "engine": "paddleocr",
                "engineVersion": eng.ENGINE_VERSION,
                "ocrLang": lang,
                "width": quality["width"],
                "height": quality["height"],
                "enhancedPngBase64": enhanced_b64,
                "quality": quality,
                "lines": lines,
                "meanConfidence": mean_conf,
                "processingMs": int((time.time() - started) * 1000),
            })
        except Exception as exc:  # engine/model failure: fail closed, no content leaked
            _log(doc_type, "ERROR", type(exc).__name__)
            return self._send_json(503, {"error": "OCR_ENGINE_UNAVAILABLE"})


def _warmup_async():
    try:
        import engine as eng

        langs = [l.strip() for l in os.environ.get("OCR_WARMUP_LANGS", "en,arabic").split(",") if l.strip()]
        t0 = time.time()
        eng.warmup([l for l in langs if l in SUPPORTED_LANGS])
        _log("warmup done", eng.loaded_langs(), f"{time.time() - t0:.1f}s")
    except Exception as exc:
        _log("warmup failed (non-fatal)", type(exc).__name__)


def main():
    import threading

    bind = os.environ.get("OCR_BIND", "127.0.0.1")
    port = int(os.environ.get("OCR_PORT", "8808"))
    server = ThreadingHTTPServer((bind, port), Handler)
    _log("listening on", bind + ":" + str(port), "tokenConfigured=", bool(_token()))
    # Warm engines in the background so the port is bound immediately;
    # the request path serializes on the same per-language lock.
    threading.Thread(target=_warmup_async, daemon=True).start()
    server.serve_forever()


if __name__ == "__main__":
    main()
