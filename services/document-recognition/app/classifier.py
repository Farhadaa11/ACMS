"""Image decoding, quality assessment, MRZ (ICAO TD3) checks and
OCR-text based document classification for the ACMS recognition service."""
from __future__ import annotations

import io
import re

import cv2
import numpy as np
from PIL import Image


def load_image(data: bytes) -> np.ndarray:
    """Decode JPEG/PNG (or first page of a PDF) to an RGB numpy array."""
    if data[:5] == b"%PDF-":
        import fitz  # PyMuPDF

        doc = fitz.open(stream=data, filetype="pdf")
        try:
            page = doc.load_page(0)
            pix = page.get_pixmap(dpi=200)
            img = Image.frombytes("RGB", (pix.width, pix.height), pix.samples)
        finally:
            doc.close()
        return np.array(img)
    img = Image.open(io.BytesIO(data))
    img.load()
    return np.array(img.convert("RGB"))


def assess_quality(img: np.ndarray) -> dict:
    h, w = img.shape[:2]
    gray = cv2.cvtColor(img, cv2.COLOR_RGB2GRAY)
    blur = float(cv2.Laplacian(gray, cv2.CV_64F).var())
    brightness = float(gray.mean())
    issues: list[str] = []
    if blur < 20:
        issues.append("BLUR_SEVERE")
    elif blur < 60:
        issues.append("BLURRY")
    if brightness < 25:
        issues.append("TOO_DARK")
    elif brightness > 245:
        issues.append("TOO_BRIGHT")
    if min(h, w) < 200:
        issues.append("TOO_SMALL")
    return {
        "blurScore": round(blur, 1),
        "brightness": round(brightness, 1),
        "width": int(w),
        "height": int(h),
        "aspectRatio": round(w / max(h, 1), 3),
        "issues": issues,
    }


# --- ICAO TD3 MRZ -----------------------------------------------------------
_WEIGHTS = (7, 3, 1)


def _mrz_value(ch: str) -> int:
    if ch == "<":
        return 0
    if ch.isdigit():
        return int(ch)
    if "A" <= ch <= "Z":
        return ord(ch) - 55
    return -1


def _check_digit(s: str) -> int:
    total = 0
    for i, ch in enumerate(s):
        v = _mrz_value(ch)
        if v < 0:
            return -1
        total += v * _WEIGHTS[i % 3]
    return total % 10


def _parse_td3(lines: list[str]) -> dict | None:
    if len(lines) < 2:
        return None
    l1, l2 = lines[-2], lines[-1]
    if len(l1) != 44 or len(l2) != 44 or l1[0] != "P":
        return None
    checks = [
        (l2[0:9], l2[9]),
        (l2[13:19], l2[19]),
        (l2[21:27], l2[27]),
        (l2[0:10] + l2[13:20] + l2[21:28] + l2[28:42] + l2[42], l2[43]),
    ]
    valid = all(cd.isdigit() and _check_digit(field) == int(cd) for field, cd in checks)
    return {"valid": valid, "docNumber": l2[0:9].replace("<", ""), "issuingCountry": l1[2:5].replace("<", "")}


def detect_mrz(texts: list[str]) -> dict | None:
    cleaned = [re.sub(r"\s+", "", t.upper().replace("«", "<").replace("‹", "<")) for t in texts]
    candidates = [c for c in cleaned if re.fullmatch(r"[A-Z0-9<]{30,}", c)]
    parsed = _parse_td3(candidates)
    if parsed:
        return parsed
    if any(len(c) == 44 and c[0] == "P" for c in candidates):
        return {"valid": False, "docNumber": "", "issuingCountry": ""}
    return None


# --- Classification ---------------------------------------------------------
# Keyword evidence per canonical type. Dari/Pashto share the Perso-Arabic
# script with Persian; keywords below cover Dari spellings. Pashto-specific
# characters (ځ ړ ږ ښ ټ ډ) may be misread by the arabic OCR model — support
# for Pashto is therefore only *partial* and is reported as such.
_RULES: dict[str, list[str]] = {
    "PASSPORT": ["passport", "پاسپورت", "پاسپورټ", "پاسپۆرت"],
    "TAZKIRA": ["tazkira", "تذکره", "تذكره", "تذکیره", "e-tazkira", "e tazkira", "تذکره الکترونیکی", "تذکرهٔ الکترونیکی"],
    "BIRTH_CERT": ["birth certificate", "certificate of birth", "شهادت ولادت", "گواهی ولادت", "سند تولد", "گواهی تولد", "د زیږون سند", "شهادت نامه ولادت"],
    "MARRIAGE_CERT": ["marriage certificate", "certificate of marriage", "ازدواج", "نکاح", "نکاحنامه", "سند ازدواج", "گواهی ازدواج", "واده سند"],
    "PAYMENT_RECEIPT": ["payment receipt", "رسید پرداخت", "فیش پرداخت", "رسید بانکی"],
    "RESIDENCE_DOC": ["residence permit", "کارت آمایش", "آمایش", "اقامه", "residence card", "temporary residence"],
    "ID_CARD": ["identity card", "national id", "کارت هویت", "شناسنامه", "كارت هویت"],
}


def _normalize(s: str) -> str:
    s = s.lower()
    # Arabic/Persian letter variants
    s = s.replace("ي", "ی").replace("ك", "ک").replace("ة", "ه").replace("ؤ", "و").replace("إ", "ا").replace("أ", "ا")
    s = re.sub(r"[ً-ٰٟ]", "", s)  # strip harakat
    return s


def classify_text(texts: list[str], mrz: dict | None, img: np.ndarray) -> tuple[str, float, list[str]]:
    joined = _normalize(" ".join(texts))
    scores: dict[str, float] = {}
    reasons: list[str] = []
    for dtype, keywords in _RULES.items():
        hits = [kw for kw in keywords if _normalize(kw) in joined]
        if hits:
            scores[dtype] = min(0.6 + 0.15 * len(hits), 0.95)
            reasons.append(f"keyword:{dtype}")
    if mrz:
        scores["PASSPORT"] = max(scores.get("PASSPORT", 0.0), 0.97 if mrz.get("valid") else 0.85)
        reasons.append("mrz_present" + ("" if mrz.get("valid") else "_invalid"))
    if "afghanistan" in joined or "افغانستان" in joined:
        if "PASSPORT" in scores:
            scores["PASSPORT"] = min(scores["PASSPORT"] + 0.05, 0.98)
    h, w = img.shape[:2]
    aspect = w / max(h, 1)
    if len(texts) <= 2 and 0.55 <= aspect <= 1.05:
        scores["PHOTO"] = max(scores.get("PHOTO", 0.0), 0.7)
        reasons.append("photo_like:few_text_portrait")
    if not scores:
        return "UNKNOWN", 0.1, ["no_keyword_evidence"]
    detected = max(scores, key=lambda k: scores[k])
    return detected, round(scores[detected], 3), reasons


# --- Legacy /ocr field extraction -------------------------------------------
_BANKS = [
    "بانک ملی", "بانک ملت", "بانک صادرات", "بانک تجارت", "بانک سپه", "بانک مسکن",
    "بانک پارسیان", "بانک سامان", "بانک پاسارگاد", "بانک رفاه", "بانک کشاورزی",
    "melli", "mellat", "saderat", "tejarat", "sepah", "parsian",
]


def extract_legacy_fields(texts: list[str], doc_type: str) -> dict[str, str]:
    fields: dict[str, str] = {}
    joined = "\n".join(texts)
    mrz = detect_mrz(texts)
    if doc_type == "PASSPORT" and mrz:
        fields["mrz"] = "\n".join(t for t in texts if re.fullmatch(r"[A-Z0-9<]{30,}", re.sub(r"\s+", "", t.upper())))
        if mrz.get("docNumber"):
            fields["documentNumber"] = mrz["docNumber"]
        if mrz.get("issuingCountry"):
            fields["issuingCountry"] = mrz["issuingCountry"]
    low = joined.lower()
    for bank in _BANKS:
        if bank in low:
            fields["bankName"] = bank
            break
    amount = re.search(r"([\d,]{4,})\s*(ریال|تومان|IRR|IRT)", joined)
    if amount:
        fields["amount"] = amount.group(1).replace(",", "")
        fields["amountCurrency"] = amount.group(2)
    trace = re.search(r"(?:پیگیری|reference|trace)\D{0,12}([\d\-]{6,})", joined, re.IGNORECASE)
    if trace:
        fields["traceNumber"] = trace.group(1)
    date = re.search(r"\b(\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{4})\b", joined)
    if date:
        key = "paymentDate" if doc_type == "PAYMENT_RECEIPT" else "birthDate"
        fields[key] = date.group(1)
    return {k: v[:180] for k, v in fields.items() if v and len(v) <= 180}
