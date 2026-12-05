"""
MukhaRaksha — Google Colab / GPU Training Pipeline (3-Class Anti-Confounder Architecture)

3-Class Softmax Head (Prevents Benign Mouth Diseases from Triggering False Cancer Alarms!):
  Class 0: Normal / Healthy Mucosa (+ SMART-OM "Variations from Normal")
  Class 1: Benign Non-Cancer Oral Disease (Aphthous mouth ulcers / canker sores, gingivitis,
           dental caries, calculus, tooth discoloration — from nsr51324/Oral_Diseases,
           MouthCare/intraoral-sample, Kaggle MOD, Mendeley Gingivitis)
  Class 2: Suspicious OPMD / OSMF / Oral Cancer (Leukoplakia, Erythroplakia, Lichen Planus,
           OSMF, Oral Cancer — from SMART-OM, CODE, HRruiH/Dataset-of-oral-mucosal-diseases,
           Mendeley Oral Images, Kaggle Oral Cancer Clinical Sets)

Key ML Safeguards:
  - Applies the EXACT same 4-step OpenCV clinical_filter.py used at live inference
  - Strict Patient-Level GroupShuffleSplit (prevents same-patient mouth leakage!)
  - Multi-Class Weighted Focal Loss (heaviest weight on Class 2 for >92% sensitivity)
  - Post-hoc Temperature Scaling for honest calibrated probabilities
  - Exports BOTH PyTorch (.pt for FastAPI + Grad-CAM) AND ONNX (.onnx for Offline Browser Mode)
"""

from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Tuple

import cv2
import numpy as np
import pandas as pd
import torch
import torch.nn as nn
import torch.nn.functional as F
from PIL import Image
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import classification_report, roc_auc_score, recall_score
from sklearn.model_selection import GroupShuffleSplit
from torch.utils.data import DataLoader, Dataset
import torchvision.transforms as T
import timm

from clinical_filter import apply_clinical_filter

CLASS_NAMES = [
    "Normal_Healthy",
    "Benign_NonCancer_Disease",
    "Suspicious_OPMD_Cancer",
]


# -----------------------------
# 1. Multi-Class Sensitivity-First Focal Loss
# -----------------------------
class MultiClassFocalLoss(nn.Module):
    def __init__(self, class_weights: Tuple[float, float, float] = (1.0, 1.15, 2.2), gamma: float = 2.0):
        super().__init__()
        self.register_buffer("weights", torch.tensor(class_weights, dtype=torch.float32))
        self.gamma = gamma

    def forward(self, logits: torch.Tensor, targets: torch.Tensor) -> torch.Tensor:
        ce = F.cross_entropy(logits, targets, weight=self.weights, reduction="none")
        pt = torch.exp(-ce)
        loss = ((1.0 - pt) ** self.gamma) * ce
        return loss.mean()


# -----------------------------
# 2. Post-Hoc Temperature Scaling Calibrator
# -----------------------------
class TemperatureScaler(nn.Module):
    def __init__(self):
        super().__init__()
        self.temperature = nn.Parameter(torch.ones(1) * 1.2)

    def forward(self, logits: torch.Tensor) -> torch.Tensor:
        return logits / self.temperature.clamp(min=0.5, max=5.0)

    def fit(self, logits: torch.Tensor, labels: torch.Tensor) -> float:
        optimizer = torch.optim.LBFGS([self.temperature], lr=0.05, max_iter=50)
        criterion = nn.CrossEntropyLoss()

        def closure():
            optimizer.zero_grad()
            loss = criterion(self.forward(logits), labels)
            loss.backward()
            return loss

        optimizer.step(closure)
        return float(self.temperature.item())


# -----------------------------
# 3. Unified 3-Class Oral Dataset
# -----------------------------
class OralLesionDataset(Dataset):
    """
    Expects a manifest CSV with columns:
      - image_path: path to macroscopic oral RGB image
      - label: 0 (Normal/Healthy), 1 (Benign Non-Cancer Disease), 2 (Suspicious OPMD/OSMF/Cancer)
      - patient_id: subject identifier (for patient-level GroupShuffleSplit)
      - source: dataset name
    """

    def __init__(self, df: pd.DataFrame, transform=None, img_size: int = 224):
        self.df = df.reset_index(drop=True)
        self.transform = transform
        self.img_size = img_size

    def __len__(self) -> int:
        return len(self.df)

    def __getitem__(self, idx: int):
        row = self.df.iloc[idx]
        bgr = cv2.imread(str(row["image_path"]))
        if bgr is None:
            bgr = np.zeros((self.img_size, self.img_size, 3), dtype=np.uint8)
        else:
            bgr, _ = apply_clinical_filter(
                bgr, enforce_gate=False, target_size=(self.img_size, self.img_size)
            )
        rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
        pil_img = Image.fromarray(rgb)
        tensor = self.transform(pil_img) if self.transform is not None else T.ToTensor()(pil_img)
        label = torch.tensor(int(row["label"]), dtype=torch.long)
        return tensor, label


def build_manifest_from_folders(data_root: str) -> pd.DataFrame:
    """
    Scans folder layout:
      data_root/<source>/normal/*          -> 0 (Normal / Healthy / SMART-OM Variations)
      data_root/<source>/benign_disease/*  -> 1 (Mouth ulcers, gingivitis, caries, calculus)
      data_root/<source>/opmd_cancer/*     -> 2 (OPMD, Leukoplakia, OSMF, Oral Cancer)
    Also auto-maps common dataset subfolder names (ulcer, gingivitis, caries, calculus, variation, etc.).
    """
    records = []
    root = Path(data_root)
    exts = {".jpg", ".jpeg", ".png", ".bmp", ".webp"}

    for source_dir in root.iterdir():
        if not source_dir.is_dir():
            continue
        source = source_dir.name
        for class_dir in source_dir.iterdir():
            if not class_dir.is_dir():
                continue
            cname = class_dir.name.lower()

            if any(k in cname for k in ["opmd", "osmf", "osf", "leuko", "cancer", "malign", "suspicious", "oca", "olk", "olp"]):
                label = 2
            elif any(k in cname for k in ["benign", "ulcer", "aphthous", "gingiv", "caries", "calculus", "tartar", "hypodontia", "discolor", "herpes", "candid"]):
                label = 1
            elif any(k in cname for k in ["normal", "healthy", "variation", "non"]):
                label = 0
            else:
                continue

            for img_path in class_dir.rglob("*"):
                if img_path.suffix.lower() not in exts:
                    continue
                stem = img_path.stem
                patient_id = f"{source}_{stem.split('_')[0]}"
                records.append(
                    {
                        "image_path": str(img_path),
                        "label": label,
                        "patient_id": patient_id,
                        "source": source,
                    }
                )
    return pd.DataFrame(records)


def patient_level_split(df: pd.DataFrame) -> Tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame]:
    """Split Train (70%) / Val (15%) / Test (15%) strictly by patient_id BEFORE augmentation."""
    gss1 = GroupShuffleSplit(n_splits=1, test_size=0.30, random_state=42)
    train_idx, temp_idx = next(gss1.split(df, df["label"], groups=df["patient_id"]))
    train_df = df.iloc[train_idx].reset_index(drop=True)
    temp_df = df.iloc[temp_idx].reset_index(drop=True)

    gss2 = GroupShuffleSplit(n_splits=1, test_size=0.50, random_state=42)
    val_idx, test_idx = next(gss2.split(temp_df, temp_df["label"], groups=temp_df["patient_id"]))
    val_df = temp_df.iloc[val_idx].reset_index(drop=True)
    test_df = temp_df.iloc[test_idx].reset_index(drop=True)
    return train_df, val_df, test_df


def train_vision_model(
    manifest_csv: str,
    out_dir: str = "artifacts",
    model_name: str = "mobilenetv2_100",
    epochs: int = 12,
    batch_size: int = 32,
    lr: float = 3e-4,
):
    os.makedirs(out_dir, exist_ok=True)
    df = pd.read_csv(manifest_csv)
    train_df, val_df, test_df = patient_level_split(df)
    print(f"Patient-level split -> Train: {len(train_df)}, Val: {len(val_df)}, Test: {len(test_df)}")
    print("Class distribution in Train:\n", train_df["label"].value_counts().sort_index())

    train_tf = T.Compose(
        [
            T.RandomHorizontalFlip(p=0.5),
            T.RandomRotation(degrees=15),
            T.ColorJitter(brightness=0.12, contrast=0.12, saturation=0.08),
            T.ToTensor(),
            T.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]),
        ]
    )
    eval_tf = T.Compose(
        [
            T.ToTensor(),
            T.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]),
        ]
    )

    train_loader = DataLoader(OralLesionDataset(train_df, train_tf), batch_size=batch_size, shuffle=True, num_workers=2)
    val_loader = DataLoader(OralLesionDataset(val_df, eval_tf), batch_size=batch_size, shuffle=False, num_workers=2)
    test_loader = DataLoader(OralLesionDataset(test_df, eval_tf), batch_size=batch_size, shuffle=False, num_workers=2)

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    model = timm.create_model(model_name, pretrained=True, num_classes=3).to(device)
    criterion = MultiClassFocalLoss(class_weights=(1.0, 1.15, 2.2), gamma=2.0).to(device)
    optimizer = torch.optim.AdamW(model.parameters(), lr=lr, weight_decay=1e-4)
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=epochs)

    best_auc = 0.0
    best_path = os.path.join(out_dir, "mukharaksha_oral_cnn.pt")

    for epoch in range(1, epochs + 1):
        model.train()
        total_loss = 0.0
        for x, y in train_loader:
            x, y = x.to(device), y.to(device)
            optimizer.zero_grad()
            logits = model(x)
            loss = criterion(logits, y)
            loss.backward()
            optimizer.step()
            total_loss += loss.item() * len(x)
        scheduler.step()

        model.eval()
        val_logits, val_labels = [], []
        with torch.no_grad():
            for x, y in val_loader:
                val_logits.append(model(x.to(device)).cpu())
                val_labels.append(y)
        val_logits = torch.cat(val_logits)
        val_labels = torch.cat(val_labels)
        val_probs = F.softmax(val_logits, dim=1).numpy()
        # One-vs-rest ROC-AUC for Suspicious OPMD/Cancer (Class 2)
        binary_y = (val_labels.numpy() == 2).astype(int)
        auc = roc_auc_score(binary_y, val_probs[:, 2])
        print(f"Epoch {epoch:02d}/{epochs} | Train Loss: {total_loss/len(train_df):.4f} | Val Class-2 AUC: {auc:.4f}")

        if auc > best_auc:
            best_auc = auc
            torch.save(model.state_dict(), best_path)

    # Temperature Scaling calibration on Val set
    model.load_state_dict(torch.load(best_path, map_location=device))
    model.eval()
    scaler = TemperatureScaler()
    temp = scaler.fit(val_logits, val_labels)

    # Evaluate on held-out Test set
    test_logits, test_labels = [], []
    with torch.no_grad():
        for x, y in test_loader:
            test_logits.append(model(x.to(device)).cpu())
            test_labels.append(y)
    test_logits = torch.cat(test_logits)
    test_labels_np = torch.cat(test_labels).numpy()
    cal_probs = F.softmax(test_logits / temp, dim=1).numpy()
    preds = np.argmax(cal_probs, axis=1)

    print("\n--- Held-Out Patient-Level 3-Class Test Report ---")
    print(classification_report(test_labels_np, preds, target_names=CLASS_NAMES))
    c2_recall = recall_score((test_labels_np == 2).astype(int), (cal_probs[:, 2] >= 0.38).astype(int))
    print(f"Class-2 Sensitivity (@0.38 threshold): {c2_recall:.4f} | Temp: {temp:.3f}")

    # Export 3-Class ONNX for Offline Browser Mode
    dummy = torch.randn(1, 3, 224, 224, device=device)
    onnx_path = os.path.join(out_dir, "mukharaksha_oral_cnn.onnx")
    torch.onnx.export(
        model,
        dummy,
        onnx_path,
        input_names=["input"],
        output_names=["logits_3class"],
        opset_version=14,
        dynamic_axes={"input": {0: "batch"}, "logits_3class": {0: "batch"}},
    )

    meta = {
        "model_name": model_name,
        "num_classes": 3,
        "class_names": CLASS_NAMES,
        "temperature": temp,
        "sensitivity_threshold": 0.38,
        "val_class2_auc": float(best_auc),
        "test_class2_recall": float(c2_recall),
    }
    with open(os.path.join(out_dir, "model_meta.json"), "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2)
    print(f"Saved 3-class PyTorch weights -> {best_path} and ONNX -> {onnx_path}")


def train_tabular_risk_model(tabular_csv: str, out_dir: str = "artifacts"):
    os.makedirs(out_dir, exist_ok=True)
    df = pd.read_csv(tabular_csv)
    features = ["age_norm", "tobacco_yrs_norm", "ulcer_14d", "spicy_burn", "mouth_open_difficulty"]
    X = df[features].values
    y = df["label"].values

    clf = LogisticRegression(class_weight="balanced", max_iter=500)
    clf.fit(X, y)

    payload = {
        "features": features,
        "coef": clf.coef_[0].tolist(),
        "intercept": float(clf.intercept_[0]),
    }
    out_path = os.path.join(out_dir, "tabular_risk_weights.json")
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(payload, f, indent=2)
    print(f"Exported tabular risk weights -> {out_path}")


if __name__ == "__main__":
    print("MukhaRaksha 3-Class Anti-Confounder Training Module Ready.")
