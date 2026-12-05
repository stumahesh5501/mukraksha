"""
MukhaRaksha — 2-Stage Hybrid Clinical Image Filter (Zero Hallucination)
Applies IDENTICALLY to both training datasets and live smartphone uploads to prevent domain shift.

Stage 1 (Smart Rejection Gate):
  1. Graphic poster / screenshot banner rejection (blocks text-banner posters & UI screenshots)
  2. Anatomical oral cavity structure & mucosal pink-crimson check (blocks plain skin, hands, wood, closed-mouth faces, objects, landscapes)
  3. Sharpness (Laplacian Variance) blur gate & Exposure (HSV-V mean) darkness / flash washout gate

Stage 2 (4-Step Clinical Standardization):
  1. Cool-cast-aware mucosa-preserving white balance
  2. Specular saliva-glare suppression (HSV high-V, low-S detection + Telea inpainting)
  3. Light edge-preserving bilateral denoising
  4. LAB-space CLAHE luminance contrast enhancement
"""

from __future__ import annotations

from dataclasses import dataclass, asdict
from typing import Dict, Any, Tuple
import cv2
import numpy as np


@dataclass
class FilterReport:
    quality_ok: bool
    rejection_reason: str | None
    blur_score: float
    brightness: float
    mucosa_ratio: float
    glare_pct_removed: float
    ood_passed: bool

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


def check_quality_and_ood(
    bgr: np.ndarray,
    blur_threshold: float = 14.0,
    min_brightness: float = 35.0,
    max_brightness: float = 244.0,
) -> Tuple[bool, str | None, float, float, float]:
    """
    Stage 1: Reject non-oral photos (skin/hands, closed-mouth faces, wood/furniture, posters,
    objects, sky/grass, screenshots) as well as blurry, pitch-dark, or washed-out photos.
    """
    h, w = bgr.shape[:2]
    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
    blur_score = float(cv2.Laplacian(gray, cv2.CV_64F).var())

    hsv_full = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV)
    v_full = hsv_full[:, :, 2]
    brightness = float(np.mean(v_full))

    # 1. Reject posters / memes / screenshots with solid black or pure white text banners
    top_band = v_full[: max(1, int(h * 0.26)), :]
    bot_band = v_full[min(h - 1, int(h * 0.74)) :, :]
    has_poster_banner = (float(np.mean(top_band < 20)) > 0.58) or (float(np.mean(bot_band < 20)) > 0.58)

    # Central 76% oral ROI
    y0, y1 = int(h * 0.12), int(h * 0.88)
    x0, x1 = int(w * 0.12), int(w * 0.88)
    roi = bgr[y0:y1, x0:x1]

    b_c = roi[:, :, 0].astype(np.int16)
    g_c = roi[:, :, 1].astype(np.int16)
    r_c = roi[:, :, 2].astype(np.int16)

    ycrcb = cv2.cvtColor(roi, cv2.COLOR_BGR2YCrCb)
    cr = ycrcb[:, :, 1]
    cb = ycrcb[:, :, 2]

    lab = cv2.cvtColor(roi, cv2.COLOR_BGR2LAB)
    a_ch = lab[:, :, 1].astype(np.int16)
    b_lab = lab[:, :, 2].astype(np.int16)

    hsv_roi = cv2.cvtColor(roi, cv2.COLOR_BGR2HSV)
    s_roi = hsv_roi[:, :, 1]
    v_roi = hsv_roi[:, :, 2]

    # Warm oral mucosa / gingiva / lip signature
    mucosa_mask = (
        (cr >= 133)
        & (cr <= 205)
        & (cb >= 72)
        & (cb <= 148)
        & (r_c >= g_c + 3)
    )
    mucosa_ratio = float(np.mean(mucosa_mask))

    # True pink/crimson intra-oral check (rejects brown wood, yellow-tan desks, orange walls where b_lab >> a_ch)
    pink_crimson_mask = (a_ch >= 138) & ((a_ch - b_lab) >= -5) & (r_c >= g_c + 7) & (v_roi >= 35)
    pink_crimson_ratio = float(np.mean(pink_crimson_mask))

    # Anatomical contrast inside an open mouth (rejects flat skin patches like hands, arms, cheeks, or solid objects)
    v_range = float(np.percentile(v_roi, 96) - np.percentile(v_roi, 4))
    a_range = float(np.percentile(a_ch, 96) - np.percentile(a_ch, 6))
    teeth_or_glint = float(np.mean((v_roi > 170) & (s_roi < 68)))
    cavity_shadow = float(np.mean(v_roi < 88))

    oral_structure_ok = (
        (v_range >= 62.0)
        and (a_range >= 10.0)
        and ((teeth_or_glint >= 0.008) or (cavity_shadow >= 0.025))
    )

    non_oral_color_ratio = float(np.mean((b_c > r_c + 20) | (g_c > r_c + 20)))
    black_ratio = float(np.mean(v_full < 24))
    white_wall_ratio = float(np.mean(v_full > 235))

    ood_ok = (
        (not has_poster_banner)
        and (mucosa_ratio >= 0.21)
        and (pink_crimson_ratio >= 0.030 or (mucosa_ratio >= 0.21 and teeth_or_glint >= 0.14))
        and oral_structure_ok
        and (non_oral_color_ratio <= 0.50)
        and (black_ratio <= 0.30)
        and (white_wall_ratio <= 0.68)
    )

    if not ood_ok:
        return (
            False,
            "This does not look like an open mouth / oral cavity photo. Please upload a clear close-up photo of the inner cheek, tongue, gums, palate, or lip.",
            blur_score,
            brightness,
            mucosa_ratio,
        )
    if blur_score < blur_threshold:
        return (
            False,
            f"Image is too blurry (sharpness {blur_score:.1f} < {blur_threshold:.0f}). Hold steady and refocus on the mouth.",
            blur_score,
            brightness,
            mucosa_ratio,
        )
    if brightness < min_brightness:
        return (
            False,
            f"Image is too dark (brightness {brightness:.0f}). Turn on phone flash/torch and aim inside the mouth.",
            blur_score,
            brightness,
            mucosa_ratio,
        )
    if brightness > max_brightness:
        return (
            False,
            f"Image is overexposed (brightness {brightness:.0f}). Move phone slightly back from flash.",
            blur_score,
            brightness,
            mucosa_ratio,
        )

    return True, None, blur_score, brightness, mucosa_ratio


def gray_world_white_balance(bgr: np.ndarray) -> np.ndarray:
    """
    Step 2.1: Cool-cast-aware mucosa-preserving white balance.
    Corrects cold bluish/greenish smartphone LED tints (avg_g > avg_r, which otherwise make healthy
    pink mucosa look blanched like OSMF) while preserving natural warm pink/red mucosa.
    """
    img = bgr.astype(np.float32)
    avg_b, avg_g, avg_r = np.mean(img[:, :, 0]), np.mean(img[:, :, 1]), np.mean(img[:, :, 2])
    avg_gray = (avg_b + avg_g + avg_r) / 3.0
    eps = 1e-6

    if avg_r < avg_g * 1.04:
        # Cool LED / fluorescent camera cast: gently restore natural mucosal warmth
        scale_b = np.clip(avg_gray / (avg_b + eps), 0.90, 1.05)
        scale_g = np.clip(avg_gray / (avg_g + eps), 0.90, 1.03)
        scale_r = np.clip(avg_gray / (avg_r + eps), 0.96, 1.14)
    else:
        # Already warm oral mucosa: gentle clamp so pink tissue is never crushed into grey-white
        scale_b = np.clip(avg_gray / (avg_b + eps), 0.94, 1.06)
        scale_g = np.clip(avg_gray / (avg_g + eps), 0.94, 1.06)
        scale_r = np.clip(avg_gray / (avg_r + eps), 0.94, 1.06)

    balanced = np.empty_like(img)
    balanced[:, :, 0] = img[:, :, 0] * scale_b
    balanced[:, :, 1] = img[:, :, 1] * scale_g
    balanced[:, :, 2] = img[:, :, 2] * scale_r
    return np.clip(balanced, 0, 255).astype(np.uint8)


def suppress_specular_glare(bgr: np.ndarray) -> Tuple[np.ndarray, float]:
    """
    Step 2.2: Detect wet saliva flash reflections (high V, very low S) and gently inpaint
    using Telea algorithm (radius=3) so the CNN does not mistake glare for white leukoplakia.
    """
    hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV)
    s = hsv[:, :, 1]
    v = hsv[:, :, 2]
    glare_mask = ((v > 225) & (s < 38)).astype(np.uint8) * 255

    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))
    glare_mask = cv2.dilate(glare_mask, kernel, iterations=1)

    glare_pct = float(np.mean(glare_mask > 0) * 100.0)
    if glare_pct < 0.05:
        return bgr, glare_pct

    inpainted = cv2.inpaint(bgr, glare_mask, inpaintRadius=3, flags=cv2.INPAINT_TELEA)
    blended = cv2.addWeighted(inpainted, 0.85, bgr, 0.15, 0)
    return blended, glare_pct


def apply_clinical_filter(
    bgr: np.ndarray,
    enforce_gate: bool = False,
    target_size: Tuple[int, int] | None = None,
) -> Tuple[np.ndarray, FilterReport]:
    if target_size is not None:
        bgr = cv2.resize(bgr, target_size, interpolation=cv2.INTER_AREA)

    ok, reason, blur_score, brightness, mucosa_ratio = check_quality_and_ood(bgr)

    wb = gray_world_white_balance(bgr)
    deglared, glare_pct = suppress_specular_glare(wb)
    denoised = cv2.bilateralFilter(deglared, d=5, sigmaColor=35, sigmaSpace=35)

    lab = cv2.cvtColor(denoised, cv2.COLOR_BGR2LAB)
    l_ch, a_ch, b_ch = cv2.split(lab)
    clahe = cv2.createCLAHE(clipLimit=1.4, tileGridSize=(8, 8))
    l_eq = clahe.apply(l_ch)
    enhanced = cv2.cvtColor(cv2.merge((l_eq, a_ch, b_ch)), cv2.COLOR_LAB2BGR)

    report = FilterReport(
        quality_ok=ok,
        rejection_reason=reason if enforce_gate else None,
        blur_score=round(blur_score, 2),
        brightness=round(brightness, 1),
        mucosa_ratio=round(mucosa_ratio, 3),
        glare_pct_removed=round(glare_pct, 2),
        ood_passed=(reason is None or "oral cavity" not in reason),
    )
    return enhanced, report
