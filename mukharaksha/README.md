# MukhaRaksha — Privacy-First Oral Pre-Cancer, Trismus & Tobacco Triage

**HackBites 4.0 (GAT, Bengaluru) — Health Theme (I-SHC)**  
> **Disclaimer:** MukhaRaksha is a **Pre-Screening & Risk Triage** assistant, NOT a clinical cancer diagnostic tool. Always confirm with a Dental / ENT specialist or Government PHC doctor.

## Project Structure

- `frontend/` — Next.js 15 App Router PWA (5-step flow, Client-Side Privacy Blur, Interactive Mouth Location Map, Judge Sample Drawer, Live Browser MediaPipe FaceMesh 3-sec Peak Trismus, Interactive Before/After Glare Filter Slider, Grad-CAM Heatmap, 14-Day Watchful-Waiting Local Tracker, OSM Free PHC Map, 1-Click Anonymized Referral PDF, ASHA Worker Camp Mode, Kannada/Hindi/English Voice Support, and 1800-11-2356 Quit-Coach). Works **100% offline** via On-Device Edge Mode if the backend is unreachable!
- `backend/` — FastAPI + OpenCV 2-Stage Clinical Filter + PyTorch/Grad-CAM Multimodal Risk Fusion + OpenStreetMap Overpass PHC Locator (zero disk storage).
- `ml/` — Shared `clinical_filter.py`, `train_colab.py`, and `MukhaRaksha_Colab_Train.ipynb` pre-wired for the 5 open smartphone & clinical datasets (SMART-OM, CODE, HuggingFace OPMD/OSMF, Mendeley/Kaggle Clinical, and Kaggle Oral Diseases hard-negative mouth ulcers) with patient-level `GroupShuffleSplit`, Binary Focal Loss, Temperature Scaling, and ONNX export.

## Quick Start

### 1. Run Frontend PWA (Works Immediately — Even Without Backend!)
```bash
cd mukharaksha/frontend
npm install
npm run dev
```
Open `http://localhost:3000`.

### 2. Run FastAPI + OpenCV Backend (Optional Online Engine)
```bash
cd mukharaksha/backend
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```
*(Drop Colab-trained `mukharaksha_oral_cnn.pt` and `model_meta.json` into `backend/weights/` to automatically switch from the Clinical CV Baseline to your trained PyTorch CNN + Grad-CAM!)*

### 3. Train on Google Colab Free T4 GPU
Upload `ml/MukhaRaksha_Colab_Train.ipynb`, `ml/train_colab.py`, and `ml/clinical_filter.py` to Google Colab (Runtime → T4 GPU) and run all cells.
