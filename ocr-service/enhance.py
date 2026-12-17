"""Document image enhancement with OpenCV.

Geometry/contrast only: boundary crop + perspective correction, small-angle
deskew, illumination normalization, CLAHE contrast, bilateral denoise,
upscale of small images. No inpainting: seals, signatures and details are
never removed or reconstructed.
"""
import cv2
import numpy as np


def _order_points(pts):
    pts = np.asarray(pts, dtype="float32")
    s = pts.sum(axis=1)
    d = np.diff(pts, axis=1).ravel()
    return np.array([pts[np.argmin(s)], pts[np.argmin(d)],
                     pts[np.argmax(s)], pts[np.argmax(d)]], dtype="float32")


def _detect_document_quad(gray):
    h, w = gray.shape[:2]
    blur = cv2.GaussianBlur(gray, (5, 5), 0)
    edges = cv2.Canny(blur, 50, 150)
    edges = cv2.dilate(edges, np.ones((3, 3), np.uint8), iterations=2)
    contours, _ = cv2.findContours(edges, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    if not contours:
        return None
    contours = sorted(contours, key=cv2.contourArea, reverse=True)
    frame_area = w * h
    for c in contours[:5]:
        area = cv2.contourArea(c)
        if area < frame_area * 0.25:
            continue
        peri = cv2.arcLength(c, True)
        approx = cv2.approxPolyDP(c, 0.02 * peri, True)
        if len(approx) == 4:
            return _order_points(approx.reshape(4, 2))
    return None


def _warp(img, quad):
    (tl, tr, br, bl) = quad
    width = max(int(max(np.linalg.norm(br - bl), np.linalg.norm(tr - tl))), 1)
    height = max(int(max(np.linalg.norm(tr - br), np.linalg.norm(tl - bl))), 1)
    dst = np.array([[0, 0], [width - 1, 0], [width - 1, height - 1],
                    [0, height - 1]], dtype="float32")
    m = cv2.getPerspectiveTransform(quad, dst)
    return cv2.warpPerspective(img, m, (width, height))


def _deskew_angle(gray):
    """Estimate small skew angle (degrees) from text-line projection."""
    edges = cv2.Canny(gray, 50, 150)
    coords = np.column_stack(np.where(edges > 0))
    if len(coords) < 200:
        return 0.0
    angle = cv2.minAreaRect(coords[::-1].astype(np.float32))[-1]
    if angle < -45:
        angle = 90 + angle
    # Only trust small corrections; large rotations are handled by OCR retry.
    if abs(angle) > 12:
        return 0.0
    return float(angle)


def _rotate(img, angle_deg):
    """Rotate with expanded canvas so document edges are never cropped."""
    h, w = img.shape[:2]
    m = cv2.getRotationMatrix2D((w / 2, h / 2), angle_deg, 1.0)
    cos = abs(m[0, 0])
    sin = abs(m[0, 1])
    new_w = int(h * sin + w * cos)
    new_h = int(h * cos + w * sin)
    m[0, 2] += (new_w / 2) - (w / 2)
    m[1, 2] += (new_h / 2) - (h / 2)
    return cv2.warpAffine(img, m, (new_w, new_h), flags=cv2.INTER_LINEAR,
                          borderMode=cv2.BORDER_REPLICATE)


def _blur_score(gray):
    return float(cv2.Laplacian(gray, cv2.CV_64F).var())


def enhance(image_bgr):
    """Return (enhanced_bgr, quality dict). Input is never mutated."""
    img = image_bgr.copy()
    quality = {"cropped": False, "deskewDeg": 0.0, "blurScore": 0.0,
               "brightness": 0.0, "width": int(img.shape[1]), "height": int(img.shape[0])}
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)

    quad = _detect_document_quad(gray)
    # Only warp when the quad meaningfully cuts the frame (avoid cropping
    # content on borderless scans that happen to outline a sub-region).
    if quad is not None:
        quad_area = cv2.contourArea(quad.astype(np.float32))
        if quad_area < gray.shape[0] * gray.shape[1] * 0.98:
            img = _warp(img, quad)
            quality["cropped"] = True
            gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)

    angle = _deskew_angle(gray)
    if angle != 0.0:
        img = _rotate(img, angle)
        quality["deskewDeg"] = round(angle, 2)
        gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)

    # Illumination normalization: divide by heavily blurred background.
    bg = cv2.GaussianBlur(gray, (0, 0), sigmaX=25)
    bg = cv2.divide(gray, bg, scale=255)
    # Denoise + local contrast.
    denoised = cv2.bilateralFilter(bg, d=7, sigmaColor=40, sigmaSpace=40)
    clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
    enhanced_gray = clahe.apply(denoised)

    # Keep color where it was, but feed OCR the normalized grayscale.
    out = cv2.cvtColor(enhanced_gray, cv2.COLOR_GRAY2BGR)

    # Upscale small images for the recognizer (cap keeps payloads bounded).
    h, w = out.shape[:2]
    longest = max(h, w)
    if longest < 1200:
        factor = min(2.0, 1600.0 / max(longest, 1))
        out = cv2.resize(out, (int(w * factor), int(h * factor)),
                         interpolation=cv2.INTER_CUBIC)

    quality["blurScore"] = round(_blur_score(cv2.cvtColor(out, cv2.COLOR_BGR2GRAY)), 1)
    quality["brightness"] = round(float(cv2.cvtColor(out, cv2.COLOR_BGR2GRAY).mean()), 1)
    quality["width"] = int(out.shape[1])
    quality["height"] = int(out.shape[0])
    return out, quality
