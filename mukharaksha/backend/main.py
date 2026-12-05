"""
MukhaRaksha FastAPI Backend
Endpoints:
  GET  /api/health
  POST /api/preprocess-preview  -> 2-Stage Clinical Filter (Blur/OOD Gate + WB + Saliva-Glare Removal + CLAHE)
  POST /api/predict-oral-risk   -> Clinical Filter + CNN/Grad-CAM + Calibrated Multimodal Risk Fusion
  GET  /api/nearby-clinics      -> Free OpenStreetMap Overpass PHC/Dental/ENT locator

Zero PII / Zero Disk Storage: uploaded images are processed strictly in RAM and discarded immediately.
"""

from __future__ import annotations

import sys
from pathlib import Path
from typing import Optional

import cv2
import numpy as np
from fastapi import FastAPI, File, Form, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

# Make shared ml/clinical_filter.py importable cleanly
ML_DIR = Path(__file__).resolve().parent.parent / "ml"
if str(ML_DIR) not in sys.path:
    sys.path.insert(0, str(ML_DIR))

from clinical_filter import apply_clinical_filter  # noqa: E402
from clinics import fetch_nearby_clinics  # noqa: E402
from inference import OralRiskEngine, bgr_to_data_url  # noqa: E402

app = FastAPI(
    title="MukhaRaksha API",
    description="Privacy-First Oral Pre-Cancer, Trismus & Smokeless Tobacco Triage API",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def disable_browser_cache(request, call_next):
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store, no-cache, must-revalidate, max-age=0"
    response.headers["Pragma"] = "no-cache"
    return response

engine = OralRiskEngine()


async def decode_upload_to_bgr(upload: UploadFile) -> np.ndarray:
    raw = await upload.read()
    if not raw or len(raw) > 12 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Invalid or oversized image (max 12 MB).")
    arr = np.frombuffer(raw, dtype=np.uint8)
    bgr = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if bgr is None:
        raise HTTPException(status_code=400, detail="Could not decode image file.")
    # Resize large phone photos down to fast clinical preview resolution (max side 640px)
    h, w = bgr.shape[:2]
    max_side = max(h, w)
    if max_side > 640:
        scale = 640.0 / max_side
        bgr = cv2.resize(bgr, (int(w * scale), int(h * scale)), interpolation=cv2.INTER_AREA)
    return bgr


@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "service": "MukhaRaksha API",
        "model_mode": engine.model_mode,
        "zero_disk_storage": True,
    }


@app.post("/api/preprocess-preview")
async def preprocess_preview(image: UploadFile = File(...)):
    bgr = await decode_upload_to_bgr(image)
    clinical_bgr, report = apply_clinical_filter(bgr, enforce_gate=True)
    deep_ok, oral_sim = engine.check_deep_oral_ood(bgr)
    rep_dict = report.to_dict()
    if not deep_ok:
        rep_dict["ood_passed"] = False
        rep_dict["quality_ok"] = False
        rep_dict["rejection_reason"] = (
            "This image does not show an open mouth / oral cavity. "
            "Please upload a clear close-up photo of the inner cheek, tongue, gums, palate, or lip."
        )
    rep_dict["oral_similarity"] = oral_sim
    return {
        **rep_dict,
        "before_b64": bgr_to_data_url(bgr),
        "after_clinical_b64": bgr_to_data_url(clinical_bgr),
    }


@app.post("/api/predict-oral-risk")
async def predict_oral_risk(
    image: UploadFile = File(...),
    age: int = Form(32),
    tobacco_yrs: float = Form(0.0),
    ulcer_14d: bool = Form(False),
    spicy_burn: bool = Form(False),
    mouth_open_difficulty: bool = Form(False),
    trismus_ratio: Optional[float] = Form(None),
    oral_site: str = Form("Right Buccal Mucosa (Inner Cheek)"),
):
    bgr = await decode_upload_to_bgr(image)
    clinical_bgr, report = apply_clinical_filter(bgr, enforce_gate=True)
    deep_ok, oral_sim = engine.check_deep_oral_ood(bgr)

    # High-confidence intra-oral visual match (>=0.56) overrides minor background/lighting optical strictness,
    # while ALWAYS enforcing blur (>=14) and exposure (35..244) quality gates.
    effective_ood_ok = deep_ok and (
        report.quality_ok
        or (oral_sim >= 0.56 and report.blur_score >= 14.0 and 35.0 <= report.brightness <= 244.0)
    )

    survey = {
        "age": age,
        "tobacco_yrs": tobacco_yrs,
        "ulcer_14d": ulcer_14d,
        "spicy_burn": spicy_burn,
        "mouth_open_difficulty": mouth_open_difficulty,
    }

    result = engine.predict_multimodal(
        clinical_bgr=clinical_bgr,
        survey=survey,
        trismus_ratio=trismus_ratio,
        ood_passed=effective_ood_ok,
        oral_site=oral_site,
        glare_pct=report.glare_pct_removed,
        raw_bgr=bgr,
        rejection_reason=None if effective_ood_ok else report.rejection_reason,
    )

    rep_dict = report.to_dict()
    rep_dict["ood_passed"] = effective_ood_ok
    if result.get("risk_tier") == "INVALID_IMAGE":
        rep_dict["ood_passed"] = False
        rep_dict["quality_ok"] = False
        rep_dict["rejection_reason"] = result.get("clinical_note")
    else:
        rep_dict["quality_ok"] = True
        rep_dict["rejection_reason"] = None

    return {
        "filter_report": rep_dict,
        "before_b64": bgr_to_data_url(bgr),
        "after_clinical_b64": bgr_to_data_url(clinical_bgr),
        "oral_site": oral_site,
        **result,
    }


@app.get("/api/nearby-clinics")
def nearby_clinics(
    lat: float = Query(12.9225, description="Latitude (defaults to GAT RR Nagar, Bengaluru)"),
    lng: float = Query(77.5174, description="Longitude"),
    radius_m: int = Query(8000, ge=1000, le=25000),
):
    return fetch_nearby_clinics(lat=lat, lng=lng, radius_m=radius_m)


# Serve the clean HTML/CSS/JS frontend directly from the same FastAPI server (1 server, 1 port!)
HTML_FRONTEND_DIR = Path(__file__).resolve().parent.parent / "html_frontend"
if HTML_FRONTEND_DIR.exists():
    app.mount("/", StaticFiles(directory=str(HTML_FRONTEND_DIR), html=True), name="html_frontend")
