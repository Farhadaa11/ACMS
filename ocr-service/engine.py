"""PaddleOCR engine wrapper (CPU). Lazy per-language engines; results are
normalized to plain dicts so the HTTP layer stays framework-free.
Supports both the PaddleX 3.x predict() API and the legacy ocr() API.
"""
import threading

try:
    import paddleocr as _paddleocr_pkg

    ENGINE_VERSION = getattr(_paddleocr_pkg, "__version__", "unknown")
except Exception:  # pragma: no cover - import failure surfaces in healthz
    ENGINE_VERSION = "unavailable"

_ENGINES = {}
_LOCK = threading.Lock()


def _new_engine(lang: str):
    from paddleocr import PaddleOCR

    kwargs = dict(lang="en" if lang == "arabic" else lang, device="cpu")
    if lang == "arabic":
        # PaddleOCR 3.8 has no lang='arabic' entry under any ocr_version;
        # the official Arabic-script recognizer is arabic_PP-OCRv5_mobile_rec.
        kwargs["text_recognition_model_name"] = "arabic_PP-OCRv5_mobile_rec"
    # Avoid extra orientation/unwarping model downloads; geometry is handled
    # by the enhancement step. Older/newer kwargs are tolerated via TypeError.
    for extra in (
        dict(use_doc_orientation_classify=False, use_doc_unwarping=False,
             use_textline_orientation=False),
        dict(use_doc_orientation_classify=False, use_doc_unwarping=False),
        dict(),
    ):
        try:
            return PaddleOCR(**{**kwargs, **extra})
        except TypeError:
            continue
    return PaddleOCR(**kwargs)


def get_engine(lang: str):
    with _LOCK:
        if lang not in _ENGINES:
            _ENGINES[lang] = _new_engine(lang)
        return _ENGINES[lang]


def loaded_langs():
    with _LOCK:
        return sorted(_ENGINES.keys())


def _poly_bbox(poly):
    try:
        xs = [float(p[0]) for p in poly]
        ys = [float(p[1]) for p in poly]
        return {"x": round(min(xs)), "y": round(min(ys)),
                "w": round(max(xs) - min(xs)), "h": round(max(ys) - min(ys))}
    except Exception:
        return None


def _normalize_predict_result(result):
    """PaddleX 3.x: result object with rec_texts/rec_scores/rec_polys."""
    texts = getattr(result, "rec_texts", None)
    scores = getattr(result, "rec_scores", None)
    polys = getattr(result, "rec_polys", None)
    if texts is None and isinstance(result, dict):
        texts = result.get("rec_texts") or result.get("texts") or []
        scores = result.get("rec_scores") or result.get("scores") or []
        polys = result.get("rec_polys") or result.get("polys") or []
    lines = []
    if texts:
        for i, text in enumerate(texts):
            conf = 0.0
            if scores is not None and i < len(scores):
                try:
                    conf = float(scores[i])
                except Exception:
                    conf = 0.0
            bbox = _poly_bbox(polys[i]) if polys is not None and i < len(polys) else None
            lines.append({"text": str(text), "confidence": round(conf, 4), "bbox": bbox})
    return lines


def _normalize_legacy_result(result):
    """Legacy ocr(): [[ [poly, (text, conf)], ... ], ...] per page."""
    lines = []
    if not result:
        return lines
    for page in result:
        if not page:
            continue
        for item in page:
            try:
                poly, (text, conf) = item[0], item[1]
                lines.append({"text": str(text), "confidence": round(float(conf), 4),
                              "bbox": _poly_bbox(poly)})
            except Exception:
                continue
    return lines


def run_ocr(image_bgr, lang: str):
    """Run OCR on a BGR numpy image. Returns list of normalized lines."""
    engine = get_engine(lang)
    result = None
    predict = getattr(engine, "predict", None)
    if callable(predict):
        try:
            out = predict(image_bgr)
            result = out[0] if isinstance(out, (list, tuple)) and out else out
        except Exception:
            result = None
    if result is not None:
        lines = _normalize_predict_result(result)
        if lines:
            return lines
    legacy = getattr(engine, "ocr", None)
    if callable(legacy):
        try:
            return _normalize_legacy_result(legacy(image_bgr, cls=False))
        except TypeError:
            return _normalize_legacy_result(legacy(image_bgr))
    return []


def mean_confidence(lines):
    vals = [l["confidence"] for l in lines if l.get("text", "").strip()]
    return round(sum(vals) / len(vals), 4) if vals else 0.0


def warmup(langs):
    """Instantiate engines (downloads official models on first run)."""
    for lang in langs:
        get_engine(lang)
    return loaded_langs()
