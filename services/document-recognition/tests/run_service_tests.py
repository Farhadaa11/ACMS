"""Real-service test runner (synthetic documents only).

Usage:
  DOCREC_SECRET_TEST=... python tests/run_service_tests.py [base_url]
Prints detected type / confidence / state / processing time per case.
No OCR text is printed (privacy by design).
"""
import json
import os
import sys
import time
import urllib.request
import uuid

BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:18080").rstrip("/")
SECRET = os.environ.get("DOCREC_SECRET_TEST", "")
GEN = os.path.join(os.path.dirname(os.path.abspath(__file__)), "generated")


def post_multipart(path, filename, data, fields, headers_extra=None, auth=True):
    boundary = "----acms" + uuid.uuid4().hex
    body = bytearray()
    for name, value in fields.items():
        body += f"--{boundary}\r\nContent-Disposition: form-data; name=\"{name}\"\r\n\r\n{value}\r\n".encode()
    body += f"--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"{filename}\"\r\nContent-Type: application/octet-stream\r\n\r\n".encode()
    body += data + f"\r\n--{boundary}--\r\n".encode()
    req = urllib.request.Request(BASE + path, data=bytes(body), method="POST")
    req.add_header("Content-Type", f"multipart/form-data; boundary={boundary}")
    if auth and SECRET:
        req.add_header("Authorization", f"Bearer {SECRET}")
    for k, v in (headers_extra or {}).items():
        req.add_header(k, v)
    try:
        with urllib.request.urlopen(req, timeout=180) as resp:
            return resp.status, json.loads(resp.read().decode())
    except urllib.error.HTTPError as e:
        try:
            return e.code, json.loads(e.read().decode())
        except Exception:
            return e.code, {}


def post_raw(path, data, ctype, headers_extra=None, auth=True):
    req = urllib.request.Request(BASE + path, data=data, method="POST")
    req.add_header("Content-Type", ctype)
    if auth and SECRET:
        req.add_header("Authorization", f"Bearer {SECRET}")
    for k, v in (headers_extra or {}).items():
        req.add_header(k, v)
    try:
        with urllib.request.urlopen(req, timeout=180) as resp:
            return resp.status, json.loads(resp.read().decode())
    except urllib.error.HTTPError as e:
        try:
            return e.code, json.loads(e.read().decode())
        except Exception:
            return e.code, {}


def read(name):
    with open(os.path.join(GEN, name), "rb") as fh:
        return fh.read()


CASES = [
    # (label, file, expectedType, acceptable_states, expected_detected_or_None)
    ("passport->PASSPORT field", "passport_en.png", "PASSPORT", {"MATCH"}, "PASSPORT"),
    ("passport->TAZKIRA field", "passport_en.png", "TAZKIRA", {"WRONG_DOCUMENT"}, "PASSPORT"),
    ("tazkira->PASSPORT field", "tazkira.png", "PASSPORT", {"WRONG_DOCUMENT"}, None),
    ("tazkira->TAZKIRA field", "tazkira.png", "TAZKIRA", {"MATCH", "NEEDS_REVIEW"}, None),
    ("marriage->PASSPORT field", "marriage_en.png", "PASSPORT", {"WRONG_DOCUMENT"}, "MARRIAGE_CERT"),
    ("blurry passport->PASSPORT", "passport_blur.png", "PASSPORT", {"IMAGE_QUALITY_FAILED", "NEEDS_REVIEW"}, None),
    ("photo->PHOTO field", "photo_like.png", "PHOTO", {"MATCH", "NEEDS_REVIEW"}, None),
    ("photo->PASSPORT field", "photo_like.png", "PASSPORT", {"NEEDS_REVIEW", "WRONG_DOCUMENT"}, None),
    ("non-document->PASSPORT", "notdoc.png", "PASSPORT", {"NEEDS_REVIEW", "WRONG_DOCUMENT"}, None),
    ("corrupted->PASSPORT", "corrupted.jpg", "PASSPORT", {"PROCESSING_FAILED"}, None),
    ("pashto passport->PASSPORT (informational)", "pashto_passport.png", "PASSPORT", {"MATCH", "NEEDS_REVIEW", "WRONG_DOCUMENT"}, None),
]


def main():
    results = []
    t0 = time.time()
    try:
        with urllib.request.urlopen(BASE + "/health", timeout=15) as resp:
            health = json.loads(resp.read().decode())
        print(f"HEALTH {resp.status} engine={health.get('engine')} loaded={health.get('pipelinesLoaded')}")
    except Exception as e:
        print(f"HEALTH FAILED: {e}")
        return 1

    for label, fname, expected, ok_states, want_detected in CASES:
        status, payload = post_multipart("/v1/recognize", fname, read(fname), {"expectedType": expected})
        state = payload.get("state")
        detected = payload.get("detectedType")
        conf = payload.get("confidence")
        ms = payload.get("processingMs")
        ok = status == 200 and state in ok_states and (want_detected is None or detected == want_detected)
        if label.startswith("blurry") and state == "MATCH":
            ok = False
        if label.startswith("non-document") and state == "MATCH":
            ok = False
        results.append((label, ok))
        print(f"{'PASS' if ok else 'FAIL'} | {label} | http={status} state={state} detected={detected} conf={conf} ms={ms}")

    # Auth bypass attempts
    status, _ = post_multipart("/v1/recognize", "passport_en.png", read("passport_en.png"), {"expectedType": "PASSPORT"}, auth=False)
    ok = status == 401
    results.append(("no-auth rejected", ok))
    print(f"{'PASS' if ok else 'FAIL'} | no-auth rejected | http={status}")

    # Legacy /ocr contract (ACMS_OCR_URL)
    status, payload = post_raw("/ocr", read("passport_en.png"), "image/png", {"x-document-type": "PASSPORT"})
    fields = payload.get("fields", {}) if isinstance(payload, dict) else {}
    ok = status == 200 and bool(fields.get("mrz")) and fields.get("documentNumber") == "A1234567"
    results.append(("legacy /ocr MRZ fields", ok))
    print(f"{'PASS' if ok else 'FAIL'} | legacy /ocr MRZ fields | http={status} fieldKeys={sorted(fields.keys())}")

    passed = sum(1 for _, ok in results if ok)
    print(f"\nSUMMARY {passed}/{len(results)} passed in {time.time() - t0:.1f}s (SYNTHETIC documents only — not production accuracy)")
    return 0 if passed == len(results) else 1


if __name__ == "__main__":
    sys.exit(main())
