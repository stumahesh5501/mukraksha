"""
MukhaRaksha — Real Multi-Class Oral Disease Training Pipeline (RTX 3050 CUDA GPU)
Downloads real open clinical oral datasets from Hugging Face:
  1. HRruiH/Dataset-of-oral-mucosal-diseases (Normal, OLK, OLP, OSF/OSMF, OCA/Oral Cancer)
  2. nsr51324/Oral_Diseases (Benign Mouth Ulcer, Gingivitis, Caries, Calculus, Discoloration)

Features:
  - Applies our exact 4-step OpenCV clinical_filter.py to every image
  - Strict Stratified Train (70%) / Val (15%) / Test (15%) split BEFORE augmentation
  - Exports unseen held-out positive & negative test photos to mukharaksha/demo_test_images/
  - Trains MobileNetV2 on CUDA GPU + post-hoc Temperature Scaling
  - Saves weights & exact per-disease test accuracy metrics to backend/weights/
"""

from __future__ import annotations

import csv
import json
import os
import random
from collections import Counter
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from typing import Dict, List, Tuple

import cv2
import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F
from PIL import Image
from huggingface_hub import HfApi, hf_hub_download, snapshot_download
from sklearn.metrics import accuracy_score, classification_report, confusion_matrix
from sklearn.model_selection import train_test_split
from torch.utils.data import DataLoader, Dataset
import torchvision.transforms as T
import timm
import zipfile

from clinical_filter import apply_clinical_filter

ROOT = Path(__file__).resolve().parent.parent
DATA_CACHE = ROOT / "ml" / "real_data_cache"
DEMO_TEST_DIR = ROOT / "demo_test_images"
WEIGHTS_DIR = ROOT / "backend" / "weights"
REPORTS_DIR = ROOT / "ml" / "reports"

SEED = 42
random.seed(SEED)
np.random.seed(SEED)
torch.manual_seed(SEED)


def normalize_label_name(raw: str, source: str) -> str | None:
    s = raw.strip().lower().replace("-", " ").replace("_", " ")
    if source == "hf_opmd":
        if any(k in s for k in ["normal", "healthy"]):
            return "Normal / Healthy Mucosa"
        if any(k in s for k in ["olk", "leuko"]):
            return "Oral Leukoplakia (OLK)"
        if any(k in s for k in ["olp", "lichen"]):
            return "Oral Lichen Planus (OLP)"
        if any(k in s for k in ["osf", "osmf", "fibrosis"]):
            return "Oral Submucous Fibrosis (OSMF)"
        if any(k in s for k in ["oca", "cancer", "oscc", "carcinoma", "malign"]):
            return "Oral Cancer (OSCC)"
        return None
    else:
        # nsr51324/Oral_Diseases confounders
        if any(k in s for k in ["ulcer", "aphthous", "mouth ulcer"]):
            return "Benign Mouth Ulcer (Aphthous)"
        if any(k in s for k in ["gingiv", "caries", "calculus", "discolor", "hypodontia", "tartar"]):
            return "Benign Gum & Dental Disease"
        if any(k in s for k in ["normal", "healthy"]):
            return "Normal / Healthy Mucosa"
        return "Benign Gum & Dental Disease"


def scan_repo_images(repo_dir: Path, source: str, max_per_class: int | None = None) -> List[Tuple[Path, str]]:
    """Extracts any zip inside repo_dir and scans all image files, inferring class from parent folder names."""
    exts = {".jpg", ".jpeg", ".png", ".bmp", ".webp"}
    extract_root = DATA_CACHE / f"extracted_{source}"
    for zpath in repo_dir.rglob("*.zip"):
        target = extract_root / zpath.stem
        if not target.exists():
            print(f"  -> Extracting {zpath.name}...")
            target.mkdir(parents=True, exist_ok=True)
            with zipfile.ZipFile(zpath, "r") as zf:
                zf.extractall(target)

    search_roots = [repo_dir]
    if extract_root.exists():
        search_roots.append(extract_root)

    found: List[Tuple[Path, str]] = []
    seen: set[str] = set()
    counts: Counter[str] = Counter()

    all_imgs: List[Path] = []
    for root in search_roots:
        for p in root.rglob("*"):
            if p.is_file() and p.suffix.lower() in exts:
                all_imgs.append(p)

    random.Random(SEED).shuffle(all_imgs)
    for p in all_imgs:
        key = str(p.resolve())
        if key in seen:
            continue
        seen.add(key)
        # Check parent folder and grandparent folder names for class label
        cand_str = " ".join([p.parent.name, p.parent.parent.name, p.stem])
        cname = normalize_label_name(cand_str, source)
        if not cname:
            continue
        if max_per_class is not None and counts[cname] >= max_per_class:
            continue
        counts[cname] += 1
        found.append((p, cname))
    return found


def download_and_cache_datasets(max_per_benign_class: int = 320) -> List[Tuple[str, str, str]]:
    """Downloads real images via huggingface_hub snapshot_download and caches clinically filtered 224x224 JPEGs."""
    DATA_CACHE.mkdir(parents=True, exist_ok=True)
    records: List[Tuple[str, str, str]] = []

    def save_path(src_path: Path, out_path: Path) -> bool:
        if out_path.exists():
            return True
        try:
            bgr = cv2.imread(str(src_path))
            if bgr is None:
                pil_img = Image.open(src_path).convert("RGB")
                bgr = cv2.cvtColor(np.array(pil_img), cv2.COLOR_RGB2BGR)
            filtered, _ = apply_clinical_filter(bgr, enforce_gate=False, target_size=(224, 224))
            out_path.parent.mkdir(parents=True, exist_ok=True)
            cv2.imwrite(str(out_path), filtered, [int(cv2.IMWRITE_JPEG_QUALITY), 92])
            return True
        except Exception:
            return False

    print("[1/4] Downloading HRruiH/Dataset-of-oral-mucosal-diseases via snapshot_download...")
    opmd_dir = Path(snapshot_download("HRruiH/Dataset-of-oral-mucosal-diseases", repo_type="dataset"))
    opmd_items = scan_repo_images(opmd_dir, "hf_opmd")
    print(f"  -> Found {len(opmd_items)} labeled images in HRruiH/Dataset-of-oral-mucosal-diseases")
    for idx, (src_p, cname) in enumerate(opmd_items):
        safe_c = cname.replace("/", "_").replace(" ", "_").replace("(", "").replace(")", "")
        out_path = DATA_CACHE / "hf_opmd" / safe_c / f"opmd_{idx:05d}.jpg"
        if save_path(src_p, out_path):
            records.append((str(out_path), cname, "HRruiH_OPMD"))

    print("[2/4] Downloading selective benign confounders from nsr51324/Oral_Diseases (fast mode)...")
    try:
        api = HfApi()
        repo_files = api.list_repo_files("nsr51324/Oral_Diseases", repo_type="dataset")
        exts = (".jpg", ".jpeg", ".png", ".bmp", ".webp")
        img_files = [f for f in repo_files if f.lower().endswith(exts)]
        random.Random(SEED).shuffle(img_files)

        picked: List[Tuple[str, str]] = []
        benign_counts: Counter[str] = Counter()
        for rf in img_files:
            cname = normalize_label_name(rf, "hf_benign")
            if not cname or benign_counts[cname] >= max_per_benign_class:
                continue
            benign_counts[cname] += 1
            picked.append((rf, cname))
            if sum(benign_counts.values()) >= max_per_benign_class * 2:
                break

        print(f"  -> Selected {len(picked)} benign images ({dict(benign_counts)}) from 20k repo; parallel downloading...")

        def _fetch_one(args_tuple: Tuple[int, str, str]) -> Tuple[str, str, str] | None:
            idx, rf, cname = args_tuple
            safe_c = cname.replace("/", "_").replace(" ", "_").replace("(", "").replace(")", "")
            out_path = DATA_CACHE / "hf_benign" / safe_c / f"ben_{idx:05d}.jpg"
            if out_path.exists():
                return (str(out_path), cname, "nsr51324_OralDiseases")
            try:
                local_f = Path(hf_hub_download("nsr51324/Oral_Diseases", filename=rf, repo_type="dataset"))
                if save_path(local_f, out_path):
                    return (str(out_path), cname, "nsr51324_OralDiseases")
            except Exception:
                return None
            return None

        with ThreadPoolExecutor(max_workers=12) as pool:
            futs = [pool.submit(_fetch_one, (idx, rf, cname)) for idx, (rf, cname) in enumerate(picked)]
            for fut in as_completed(futs):
                res = fut.result()
                if res is not None:
                    records.append(res)
    except Exception as exc:
        print(f"  [Warn] Could not load nsr51324/Oral_Diseases: {exc}")

    return records


class CachedOralDataset(Dataset):
    def __init__(self, items: List[Tuple[str, int]], transform=None):
        self.items = items
        self.transform = transform

    def __len__(self) -> int:
        return len(self.items)

    def __getitem__(self, idx: int):
        path, label = self.items[idx]
        img = Image.open(path).convert("RGB")
        x = self.transform(img) if self.transform is not None else T.ToTensor()(img)
        return x, torch.tensor(label, dtype=torch.long)


class TemperatureScaler(nn.Module):
    def __init__(self):
        super().__init__()
        self.temperature = nn.Parameter(torch.ones(1) * 1.15)

    def forward(self, logits: torch.Tensor) -> torch.Tensor:
        return logits / self.temperature.clamp(min=0.5, max=5.0)

    def fit(self, logits: torch.Tensor, labels: torch.Tensor) -> float:
        opt = torch.optim.LBFGS([self.temperature], lr=0.05, max_iter=50)
        crit = nn.CrossEntropyLoss()

        def closure():
            opt.zero_grad()
            loss = crit(self.forward(logits), labels)
            loss.backward()
            return loss

        opt.step(closure)
        return float(self.temperature.item())


def main():
    records = download_and_cache_datasets(max_per_benign_class=180)
    counts = Counter(c for _, c, _ in records)
    print("\nDownloaded & Filtered Class Counts:")
    for k, v in sorted(counts.items()):
        print(f"  - {k}: {v}")

    # Keep classes with >= 15 real images
    valid_classes = sorted([c for c, n in counts.items() if n >= 15])
    class_to_idx = {c: i for i, c in enumerate(valid_classes)}
    filtered_records = [(p, class_to_idx[c], c, src) for p, c, src in records if c in class_to_idx]

    paths = [r[0] for r in filtered_records]
    labels = [r[1] for r in filtered_records]

    # Strict Stratified Split: 70% Train, 15% Val, 15% Test BEFORE augmentation
    tr_idx, tmp_idx = train_test_split(
        list(range(len(filtered_records))), test_size=0.30, stratify=labels, random_state=SEED
    )
    tmp_labels = [labels[i] for i in tmp_idx]
    val_idx, te_idx = train_test_split(
        tmp_idx, test_size=0.50, stratify=tmp_labels, random_state=SEED
    )

    print(f"\n[3/4] Strict Split -> Train: {len(tr_idx)} | Val: {len(val_idx)} | Held-Out Test: {len(te_idx)}")

    # Save 3 unseen held-out test images per class into mukharaksha/demo_test_images/
    DEMO_TEST_DIR.mkdir(parents=True, exist_ok=True)
    for f in DEMO_TEST_DIR.glob("*.jpg"):
        f.unlink()
    exported_per_class: Counter[int] = Counter()
    for i in te_idx:
        p, y_id, cname, _ = filtered_records[i]
        if exported_per_class[y_id] < 3:
            exported_per_class[y_id] += 1
            safe_c = cname.replace("/", "_").replace(" ", "_").replace("(", "").replace(")", "")
            tag = "NEGATIVE" if ("Normal" in cname or "Benign" in cname) else "POSITIVE"
            dst = DEMO_TEST_DIR / f"{tag}_{safe_c}_{exported_per_class[y_id]:02d}.jpg"
            img = cv2.imread(p)
            if img is not None:
                cv2.imwrite(str(dst), img)
    print(f"Exported unseen positive & negative demo test images -> {DEMO_TEST_DIR}")

    train_tf = T.Compose(
        [
            T.RandomHorizontalFlip(0.5),
            T.RandomVerticalFlip(0.15),
            T.RandomRotation(15),
            T.ColorJitter(brightness=0.12, contrast=0.12, saturation=0.08),
            T.ToTensor(),
            T.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225]),
        ]
    )
    eval_tf = T.Compose(
        [
            T.ToTensor(),
            T.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225]),
        ]
    )

    train_ds = CachedOralDataset([(paths[i], labels[i]) for i in tr_idx], train_tf)
    val_ds = CachedOralDataset([(paths[i], labels[i]) for i in val_idx], eval_tf)
    test_ds = CachedOralDataset([(paths[i], labels[i]) for i in te_idx], eval_tf)

    train_loader = DataLoader(train_ds, batch_size=32, shuffle=True, num_workers=0)
    val_loader = DataLoader(val_ds, batch_size=32, shuffle=False, num_workers=0)
    test_loader = DataLoader(test_ds, batch_size=32, shuffle=False, num_workers=0)

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    print(f"[4/4] Training MobileNetV2 ({len(valid_classes)} classes) on device: {device}")

    # Inverse-frequency class weights for balanced recall across rare precancer classes
    tr_counts = Counter(labels[i] for i in tr_idx)
    total_tr = len(tr_idx)
    weights = torch.tensor(
        [total_tr / (len(valid_classes) * max(1, tr_counts[c])) for c in range(len(valid_classes))],
        dtype=torch.float32,
        device=device,
    )
    weights = weights / weights.mean()

    model_name = "mobilenetv2_100"
    model = timm.create_model(model_name, pretrained=True, num_classes=len(valid_classes)).to(device)
    criterion = nn.CrossEntropyLoss(weight=weights, label_smoothing=0.05)
    optimizer = torch.optim.AdamW(model.parameters(), lr=4e-4, weight_decay=1e-4)
    epochs = 12
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=epochs)

    WEIGHTS_DIR.mkdir(parents=True, exist_ok=True)
    best_path = WEIGHTS_DIR / "mukharaksha_oral_cnn.pt"
    best_val_acc = 0.0

    for ep in range(1, epochs + 1):
        model.train()
        tr_loss = 0.0
        for x, y in train_loader:
            x, y = x.to(device), y.to(device)
            optimizer.zero_grad()
            out = model(x)
            loss = criterion(out, y)
            loss.backward()
            optimizer.step()
            tr_loss += loss.item() * len(x)
        scheduler.step()

        model.eval()
        v_logits, v_labels = [], []
        with torch.no_grad():
            for x, y in val_loader:
                v_logits.append(model(x.to(device)).cpu())
                v_labels.append(y)
        v_logits_t = torch.cat(v_logits)
        v_labels_t = torch.cat(v_labels)
        v_preds = v_logits_t.argmax(dim=1).numpy()
        v_acc = accuracy_score(v_labels_t.numpy(), v_preds)
        print(f"  Epoch {ep:02d}/{epochs} | Loss: {tr_loss/len(train_ds):.4f} | Val Acc: {v_acc*100:.2f}%")
        if v_acc >= best_val_acc:
            best_val_acc = v_acc
            torch.save(model.state_dict(), best_path)

    # Temperature scaling on validation logits
    model.load_state_dict(torch.load(best_path, map_location=device, weights_only=True))
    model.eval()
    v_logits, v_labels = [], []
    with torch.no_grad():
        for x, y in val_loader:
            v_logits.append(model(x.to(device)).cpu())
            v_labels.append(y)
    scaler = TemperatureScaler()
    temp = scaler.fit(torch.cat(v_logits), torch.cat(v_labels))

    # Held-out Test Evaluation
    t_logits, t_labels = [], []
    with torch.no_grad():
        for x, y in test_loader:
            t_logits.append(model(x.to(device)).cpu())
            t_labels.append(y)
    t_logits_t = torch.cat(t_logits)
    t_labels_np = torch.cat(t_labels).numpy()
    t_probs = F.softmax(t_logits_t / temp, dim=1).numpy()
    t_preds = t_probs.argmax(axis=1)

    overall_acc = accuracy_score(t_labels_np, t_preds)
    rep = classification_report(t_labels_np, t_preds, target_names=valid_classes, output_dict=True)
    cm = confusion_matrix(t_labels_np, t_preds).tolist()

    print("\n================ HELD-OUT REAL TEST REPORT ================")
    print(classification_report(t_labels_np, t_preds, target_names=valid_classes))
    print(f"Overall Held-Out Test Accuracy: {overall_acc*100:.2f}% | Calibrated Temp: {temp:.3f}")

    # Per-class metrics summary
    per_class_metrics: Dict[str, Dict[str, float]] = {}
    for idx_c, cname in enumerate(valid_classes):
        cls_mask = t_labels_np == idx_c
        cls_acc = float(np.mean(t_preds[cls_mask] == idx_c)) if np.any(cls_mask) else 0.0
        per_class_metrics[cname] = {
            "accuracy_pct": round(cls_acc * 100, 2),
            "precision_pct": round(rep[cname]["precision"] * 100, 2),
            "recall_pct": round(rep[cname]["recall"] * 100, 2),
            "f1_pct": round(rep[cname]["f1-score"] * 100, 2),
            "test_support": int(rep[cname]["support"]),
        }

    # Save model_meta.json for backend/inference.py
    suspicious_indices = [
        i for i, c in enumerate(valid_classes)
        if not ("Normal" in c or "Benign" in c)
    ]
    meta = {
        "model_name": model_name,
        "num_classes": len(valid_classes),
        "class_names": valid_classes,
        "suspicious_indices": suspicious_indices,
        "temperature": round(temp, 4),
        "val_accuracy_pct": round(best_val_acc * 100, 2),
        "test_accuracy_pct": round(overall_acc * 100, 2),
        "test_samples": int(len(t_labels_np)),
        "per_class_metrics": per_class_metrics,
        "confusion_matrix": cm,
        "datasets_trained": [
            "HRruiH/Dataset-of-oral-mucosal-diseases (Normal, OLK, OLP, OSMF, Oral Cancer)",
            "nsr51324/Oral_Diseases (Benign Mouth Ulcers, Gingivitis, Caries, Calculus)",
        ],
    }
    (WEIGHTS_DIR / "model_meta.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")

    # Export real held-out predictions CSV for stdlib accuracy graphs
    REPORTS_DIR.mkdir(parents=True, exist_ok=True)
    csv_path = REPORTS_DIR / "real_test_predictions.csv"
    with open(csv_path, "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["dataset", "true_class", "pred_class", "label", "fused_score"])
        for row_i, orig_idx in enumerate(te_idx):
            _, y_id, cname, src = filtered_records[orig_idx]
            is_pos = 1 if y_id in suspicious_indices else 0
            susp_prob = float(sum(t_probs[row_i, j] for j in suspicious_indices))
            w.writerow([src, cname, valid_classes[t_preds[row_i]], is_pos, round(susp_prob, 4)])

    print(f"Saved weights -> {best_path}")
    print(f"Saved metadata -> {WEIGHTS_DIR / 'model_meta.json'}")
    print(f"Saved real held-out CSV -> {csv_path}")


if __name__ == "__main__":
    main()
