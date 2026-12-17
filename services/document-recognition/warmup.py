"""Warm-up: download/initialise OCR models at image build time so first
request in production does not download from the network."""
import numpy as np

from app.ocr_engine import OcrEngine

engine = OcrEngine()
for lang in ("en", "arabic"):
    engine._pipeline(lang)
blank = np.full((200, 400, 3), 255, dtype=np.uint8)
texts, _scores, langs, _rot = engine.recognize(blank)
print(f"warmup ok langs={langs} loaded={engine.loaded} lines={len(texts)}")
assert "en" in engine.loaded, f"en pipeline failed to load: {engine.loaded}"
assert "arabic" in engine.loaded, f"arabic pipeline failed to load: {engine.loaded}"
