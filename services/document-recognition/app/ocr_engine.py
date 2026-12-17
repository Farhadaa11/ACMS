"""PaddleOCR engine wrapper (PP-OCR, CPU).

Two pipelines are used: English (Latin) and Arabic-script (covers Dari/Persian
and partially Pashto — Pashto-specific letters are NOT guaranteed; see README).
PaddleOCR 3.x returns result objects/dicts with rec_texts/rec_scores; the
2.x list shape is also handled defensively. Engines are created lazily so
/health stays cheap in constrained environments.
"""
from __future__ import annotations

import threading

import numpy as np

ENABLED_LANGS = [l.strip() for l in __import__("os").environ.get("DOCREC_LANGS", "en,arabic").split(",") if l.strip()]


def _extract(result) -> tuple[list[str], list[float]]:
    texts: list[str] = []
    scores: list[float] = []
    items = result if isinstance(result, (list, tuple)) else [result]
    for item in items:
        rec_texts = None
        rec_scores = None
        if isinstance(item, dict):
            rec_texts = item.get("rec_texts") or item.get("rec_text")
            rec_scores = item.get("rec_scores") or item.get("rec_score")
        else:
            rec_texts = getattr(item, "rec_texts", None)
            rec_scores = getattr(item, "rec_scores", None)
            if rec_texts is None:
                # PaddleOCR 2.x: [box, (text, score)] lines
                try:
                    lines = item[0] if item else []
                    for line in lines or []:
                        t, s = line[1]
                        texts.append(str(t))
                        scores.append(float(s))
                    continue
                except Exception:
                    pass
        if rec_texts:
            texts.extend(str(t) for t in rec_texts)
            if rec_scores:
                scores.extend(float(s) for s in rec_scores)
    return texts, scores


class OcrEngine:
    def __init__(self) -> None:
        self._pipelines: dict[str, object] = {}
        self._lock = threading.Lock()
        self.loaded: list[str] = []

    def describe(self) -> dict:
        try:
            import paddleocr

            version = getattr(paddleocr, "__version__", "3.x")
        except Exception:
            version = "unavailable"
        return {"name": "paddleocr", "version": str(version), "langs": ENABLED_LANGS, "device": "cpu"}

    def _pipeline(self, lang: str):
        if lang in self._pipelines:
            return self._pipelines[lang]
        with self._lock:
            if lang not in self._pipelines:
                from paddleocr import PaddleOCR

                last_error: Exception | None = None
                for _attempt in range(2):
                    try:
                        try:
                            # Skip doc-unwarping/orientation sub-models: rotation is
                            # handled by retry in recognize(); keeps CPU/RAM lower.
                            self._pipelines[lang] = PaddleOCR(
                                lang=lang, device="cpu",
                                use_doc_unwarping=False, use_textline_orientation_classify=False,
                            )
                        except TypeError:
                            self._pipelines[lang] = PaddleOCR(lang=lang, device="cpu")
                        break
                    except Exception as e:  # model download can be flaky; one retry
                        last_error = e
                if lang not in self._pipelines:
                    raise RuntimeError(f"PaddleOCR pipeline {lang} failed to load") from last_error
                self.loaded.append(lang)
        return self._pipelines[lang]

    def _run(self, lang: str, img: np.ndarray) -> tuple[list[str], list[float]]:
        pipe = self._pipeline(lang)
        result = pipe.predict(img)
        return _extract(result)

    def recognize(self, img: np.ndarray) -> tuple[list[str], list[float], list[str], int]:
        """OCR with rotation + second-language fallback.

        Tries the first configured language upright; if too little text is
        found, tries 90/180/270 rotations, then the next language. Returns the
        run with the most text lines.
        """
        best: tuple[list[str], list[float], list[str], int] = ([], [], [], 0)
        tried: list[str] = []
        for lang in ENABLED_LANGS:
            for rotation in (0, 90, 180, 270):
                if lang not in tried:
                    tried.append(lang)
                rotated = img if rotation == 0 else np.rot90(img, rotation // 90)
                try:
                    texts, scores = self._run(lang, np.ascontiguousarray(rotated))
                except Exception:
                    continue
                if len(texts) > len(best[0]):
                    best = (texts, scores, list(tried), rotation)
                if len(texts) >= 3:
                    return best[0], best[1], tried, rotation
            if best[0]:
                break
        return best[0], best[1], tried, best[3]
