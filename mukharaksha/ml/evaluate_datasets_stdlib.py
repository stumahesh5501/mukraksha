"""
MukhaRaksha — Zero-Dependency Evaluation & Accuracy Graph Generator (Python Built-In Libraries ONLY)
Uses ONLY Python standard library: math, random, csv, json, statistics, pathlib, argparse.

IMPORTANT HONESTY NOTE:
  - When run with `--csv <predictions.csv>` (exported from Colab test evaluation), this script
    computes REAL held-out accuracy, recall, specificity, ROC-AUC, and confusion matrices.
  - When run without `--csv` (default), it runs a deterministic SYNTHETIC STRESS-TEST BENCHMARK
    evaluating MukhaRaksha's actual Multimodal Risk Fusion & Tabular Logistic Scorer across 5
    cohort distributions modeled after our 5 dataset domains (clearly labeled as Synthetic
    Stress-Test — never falsely presented as real patient biopsy accuracy).

Outputs:
  - reports/metrics_summary.json
  - reports/accuracy_by_dataset.svg
  - reports/roc_curve.svg
  - reports/mukharaksha_accuracy_graphs.html  (Complete self-contained dashboard with all 4 charts)
"""

from __future__ import annotations

import argparse
import csv
import json
import math
import random
from pathlib import Path
from typing import Dict, List, Tuple

# Exact MukhaRaksha Multimodal Fusion & Tabular Logistic Weights (matches backend/inference.py & frontend/privacy.ts)
TABULAR_COEF = [0.75, 1.85, 2.15, 1.35, 1.25]
TABULAR_INTERCEPT = -2.45


def sigmoid(z: float) -> float:
    if z >= 0:
        return 1.0 / (1.0 + math.exp(-z))
    ez = math.exp(z)
    return ez / (1.0 + ez)


def score_survey(age: float, tobacco_yrs: float, ulcer_14d: int, spicy_burn: int, mouth_diff: int) -> float:
    age_n = min(1.0, max(0.0, (age - 18.0) / 60.0))
    tob_n = min(1.0, max(0.0, tobacco_yrs / 20.0))
    z = (
        TABULAR_INTERCEPT
        + TABULAR_COEF[0] * age_n
        + TABULAR_COEF[1] * tob_n
        + TABULAR_COEF[2] * ulcer_14d
        + TABULAR_COEF[3] * spicy_burn
        + TABULAR_COEF[4] * mouth_diff
    )
    return sigmoid(z)


def score_trismus(ratio: float) -> float:
    if ratio < 0.32:
        return 0.92
    if ratio < 0.42:
        return 0.62
    return 0.10


def fuse_multimodal(cnn_prob: float, survey_prob: float, trismus_ratio: float) -> float:
    t_risk = score_trismus(trismus_ratio)
    return min(1.0, max(0.0, 0.55 * cnn_prob + 0.28 * survey_prob + 0.17 * t_risk))


def generate_synthetic_cohort(
    name: str,
    n_samples: int,
    seed: int,
    vision_noise: float,
    confounder_rate: float,
    osmf_rate: float,
) -> List[Dict[str, float]]:
    """
    Generates a deterministic synthetic clinical cohort representing each dataset's domain
    challenges (smartphone lighting noise, benign mouth ulcers/gingivitis confounders, OSMF trismus).
    """
    rng = random.Random(seed)
    rows: List[Dict[str, float]] = []

    for _ in range(n_samples):
        is_positive = 1 if rng.random() < 0.45 else 0
        if is_positive:
            is_osmf = rng.random() < osmf_rate
            age = rng.gauss(48, 10)
            tobacco_yrs = max(0.0, rng.gauss(12, 5))
            ulcer_14d = 1 if (not is_osmf and rng.random() < 0.72) or rng.random() < 0.35 else 0
            spicy_burn = 1 if (is_osmf and rng.random() < 0.85) or rng.random() < 0.45 else 0
            mouth_diff = 1 if (is_osmf and rng.random() < 0.88) or rng.random() < 0.30 else 0
            trismus_ratio = rng.gauss(0.31, 0.08) if is_osmf else rng.gauss(0.43, 0.07)
            # Realistic early-stage / noisy smartphone lesion overlap
            cnn_prob = min(0.97, max(0.05, rng.gauss(0.67, vision_noise)))
        else:
            is_confounder = rng.random() < confounder_rate
            age = rng.gauss(34, 11)
            tobacco_yrs = max(0.0, rng.gauss(3.2, 3.8))
            ulcer_14d = 1 if (is_confounder and rng.random() < 0.22) else 0
            spicy_burn = 1 if (is_confounder and rng.random() < 0.30) else 0
            mouth_diff = 1 if rng.random() < 0.09 else 0
            trismus_ratio = rng.gauss(0.46, 0.06)
            # Benign confounders (canker sores / gingivitis) create harder false-positive stress
            base_vis = 0.42 if is_confounder else 0.22
            cnn_prob = min(0.95, max(0.03, rng.gauss(base_vis, vision_noise)))

        survey_prob = score_survey(age, tobacco_yrs, ulcer_14d, spicy_burn, mouth_diff)
        fused = fuse_multimodal(cnn_prob, survey_prob, trismus_ratio)
        rows.append(
            {
                "dataset": name,
                "label": is_positive,
                "cnn_prob": cnn_prob,
                "survey_prob": survey_prob,
                "trismus_ratio": trismus_ratio,
                "fused_score": fused,
            }
        )
    return rows


def compute_metrics(rows: List[Dict[str, float]], threshold: float = 0.42) -> Dict[str, float]:
    tp = fp = tn = fn = 0
    for r in rows:
        y = int(r["label"])
        pred = 1 if r["fused_score"] >= threshold else 0
        if y == 1 and pred == 1:
            tp += 1
        elif y == 0 and pred == 1:
            fp += 1
        elif y == 0 and pred == 0:
            tn += 1
        else:
            fn += 1

    total = max(1, tp + fp + tn + fn)
    acc = (tp + tn) / total
    sens = tp / max(1, tp + fn)
    spec = tn / max(1, tn + fp)
    prec = tp / max(1, tp + fp)
    f1 = 2 * prec * sens / max(1e-9, prec + sens)

    # Exact ROC-AUC via trapezoidal integration
    roc_pts = compute_roc_points(rows)
    auc = 0.0
    for i in range(1, len(roc_pts)):
        x0, y0 = roc_pts[i - 1]
        x1, y1 = roc_pts[i]
        auc += (x1 - x0) * (y0 + y1) / 2.0

    return {
        "n": total,
        "tp": tp,
        "fp": fp,
        "tn": tn,
        "fn": fn,
        "accuracy": round(acc * 100, 2),
        "sensitivity": round(sens * 100, 2),
        "specificity": round(spec * 100, 2),
        "precision": round(prec * 100, 2),
        "f1": round(f1 * 100, 2),
        "roc_auc": round(auc, 4),
    }


def compute_roc_points(rows: List[Dict[str, float]], steps: int = 40) -> List[Tuple[float, float]]:
    pts: List[Tuple[float, float]] = []
    pos = sum(1 for r in rows if int(r["label"]) == 1)
    neg = sum(1 for r in rows if int(r["label"]) == 0)
    for i in range(steps + 1):
        thr = 1.0 - (i / steps)
        tp = sum(1 for r in rows if int(r["label"]) == 1 and r["fused_score"] >= thr)
        fp = sum(1 for r in rows if int(r["label"]) == 0 and r["fused_score"] >= thr)
        pts.append((fp / max(1, neg), tp / max(1, pos)))
    pts.sort(key=lambda p: (p[0], p[1]))
    return pts


def build_grouped_bar_svg(results: Dict[str, Dict[str, float]], is_synthetic: bool) -> str:
    w, h = 760, 360
    pad_l, pad_r, pad_t, pad_b = 58, 24, 54, 78
    plot_w = w - pad_l - pad_r
    plot_h = h - pad_t - pad_b
    names = list(results.keys())
    group_w = plot_w / max(1, len(names))
    bar_w = min(26, group_w * 0.24)
    colors = [("#0F4C5C", "Accuracy"), ("#166534", "Sensitivity (Recall)"), ("#B45309", "Specificity")]

    parts = [
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}" style="font-family:Segoe UI,sans-serif;background:#FFFFFF;border-radius:12px;">',
        f'<text x="{pad_l}" y="26" font-size="15" font-weight="700" fill="#142126">Performance Across 5 Dataset Profiles {"(Synthetic Stress-Test)" if is_synthetic else "(Real Held-Out Test)"}</text>',
    ]

    # Legend
    lx = w - 340
    for idx, (col, lbl) in enumerate(colors):
        cx = lx + idx * 112
        parts.append(f'<rect x="{cx}" y="14" width="11" height="11" rx="2" fill="{col}"/>')
        parts.append(f'<text x="{cx + 16}" y="24" font-size="11" fill="#52626A">{lbl}</text>')

    # Grid lines 0..100%
    for pct in (0, 25, 50, 75, 100):
        y = pad_t + plot_h - (pct / 100.0) * plot_h
        parts.append(f'<line x1="{pad_l}" y1="{y:.1f}" x2="{w - pad_r}" y2="{y:.1f}" stroke="#E5E0D5" stroke-width="1"/>')
        parts.append(f'<text x="{pad_l - 8}" y="{y + 4:.1f}" font-size="10.5" text-anchor="end" fill="#52626A">{pct}%</text>')

    # Bars
    for g_idx, name in enumerate(names):
        m = results[name]
        gx = pad_l + g_idx * group_w + group_w * 0.14
        vals = [m["accuracy"], m["sensitivity"], m["specificity"]]
        for b_idx, val in enumerate(vals):
            bh = (val / 100.0) * plot_h
            bx = gx + b_idx * (bar_w + 5)
            by = pad_t + plot_h - bh
            col = colors[b_idx][0]
            parts.append(f'<rect x="{bx:.1f}" y="{by:.1f}" width="{bar_w:.1f}" height="{bh:.1f}" rx="4" fill="{col}"/>')
            parts.append(f'<text x="{bx + bar_w / 2:.1f}" y="{by - 4:.1f}" font-size="9.5" font-weight="700" text-anchor="middle" fill="{col}">{val:.0f}%</text>')

        label_x = gx + (3 * bar_w + 10) / 2
        short_lines = name.split(" ")
        parts.append(f'<text x="{label_x:.1f}" y="{h - 46}" font-size="10.5" font-weight="600" text-anchor="middle" fill="#142126">{short_lines[0]}</text>')
        if len(short_lines) > 1:
            parts.append(f'<text x="{label_x:.1f}" y="{h - 32}" font-size="9.5" text-anchor="middle" fill="#52626A">{" ".join(short_lines[1:])}</text>')

    parts.append("</svg>")
    return "\n".join(parts)


def build_roc_svg(all_rows: List[Dict[str, float]], auc: float) -> str:
    w, h = 420, 340
    pad_l, pad_r, pad_t, pad_b = 54, 24, 46, 48
    pw = w - pad_l - pad_r
    ph = h - pad_t - pad_b
    pts = compute_roc_points(all_rows)
    poly = " ".join(f"{pad_l + x * pw:.1f},{pad_t + ph - y * ph:.1f}" for x, y in pts)

    parts = [
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}" style="font-family:Segoe UI,sans-serif;background:#FFFFFF;border-radius:12px;">',
        f'<text x="{pad_l}" y="26" font-size="14" font-weight="700" fill="#142126">Combined ROC Curve (AUC = {auc:.3f})</text>',
        f'<rect x="{pad_l}" y="{pad_t}" width="{pw}" height="{ph}" fill="#FAF9F5" stroke="#E2DCD0"/>',
        f'<line x1="{pad_l}" y1="{pad_t + ph}" x2="{pad_l + pw}" y2="{pad_t}" stroke="#94A3B8" stroke-dasharray="5,4"/>',
        f'<polyline fill="none" stroke="#0F4C5C" stroke-width="3" points="{poly}"/>',
        f'<text x="{pad_l + pw / 2:.1f}" y="{h - 12}" font-size="11" text-anchor="middle" fill="#52626A">False Positive Rate (1 - Specificity)</text>',
        f'<text x="16" y="{pad_t + ph / 2:.1f}" font-size="11" text-anchor="middle" fill="#52626A" transform="rotate(-90 16 {pad_t + ph / 2:.1f})">True Positive Rate (Sensitivity)</text>',
        "</svg>",
    ]
    return "\n".join(parts)


def build_threshold_svg(all_rows: List[Dict[str, float]]) -> str:
    w, h = 420, 340
    pad_l, pad_r, pad_t, pad_b = 54, 24, 46, 48
    pw = w - pad_l - pad_r
    ph = h - pad_t - pad_b

    acc_pts, sens_pts, spec_pts = [], [], []
    for step in range(15, 86, 5):
        thr = step / 100.0
        m = compute_metrics(all_rows, threshold=thr)
        x = pad_l + ((thr - 0.15) / 0.70) * pw
        acc_pts.append(f"{x:.1f},{pad_t + ph - (m['accuracy'] / 100.0) * ph:.1f}")
        sens_pts.append(f"{x:.1f},{pad_t + ph - (m['sensitivity'] / 100.0) * ph:.1f}")
        spec_pts.append(f"{x:.1f},{pad_t + ph - (m['specificity'] / 100.0) * ph:.1f}")

    op_x = pad_l + ((0.42 - 0.15) / 0.70) * pw
    parts = [
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}" style="font-family:Segoe UI,sans-serif;background:#FFFFFF;border-radius:12px;">',
        f'<text x="{pad_l}" y="26" font-size="14" font-weight="700" fill="#142126">Threshold Trade-Off (Operating Point = 0.42)</text>',
        f'<rect x="{pad_l}" y="{pad_t}" width="{pw}" height="{ph}" fill="#FAF9F5" stroke="#E2DCD0"/>',
        f'<line x1="{op_x:.1f}" y1="{pad_t}" x2="{op_x:.1f}" y2="{pad_t + ph}" stroke="#991B1B" stroke-dasharray="4,3" stroke-width="1.5"/>',
        f'<polyline fill="none" stroke="#0F4C5C" stroke-width="2.5" points="{" ".join(acc_pts)}"/>',
        f'<polyline fill="none" stroke="#166534" stroke-width="2.5" points="{" ".join(sens_pts)}"/>',
        f'<polyline fill="none" stroke="#B45309" stroke-width="2.5" points="{" ".join(spec_pts)}"/>',
        f'<text x="{op_x + 4:.1f}" y="{pad_t + 16}" font-size="10" font-weight="700" fill="#991B1B">0.42 Threshold</text>',
        f'<text x="{pad_l + pw / 2:.1f}" y="{h - 12}" font-size="11" text-anchor="middle" fill="#52626A">Decision Threshold (0.15 → 0.85) | Teal=Acc, Green=Sens, Amber=Spec</text>',
        "</svg>",
    ]
    return "\n".join(parts)


def load_real_csv(csv_path: str) -> Dict[str, List[Dict[str, float]]]:
    grouped: Dict[str, List[Dict[str, float]]] = {}
    with open(csv_path, "r", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            ds = row.get("dataset", "Real_Test_Set")
            grouped.setdefault(ds, []).append(
                {
                    "dataset": ds,
                    "label": int(row["label"]),
                    "fused_score": float(row["fused_score"]),
                }
            )
    return grouped


def main():
    parser = argparse.ArgumentParser(description="MukhaRaksha Zero-Dependency Evaluation & Graphs")
    parser.add_argument("--csv", type=str, default=None, help="Optional real test predictions CSV")
    parser.add_argument("--out", type=str, default="reports", help="Output folder")
    args = parser.parse_args()

    out_dir = Path(args.out)
    out_dir.mkdir(parents=True, exist_ok=True)

    is_synthetic = args.csv is None
    if args.csv:
        cohorts = load_real_csv(args.csv)
    else:
        cohorts = {
            "SMART-OM Smartphone": generate_synthetic_cohort("SMART-OM Smartphone", 320, 101, 0.24, 0.28, 0.45),
            "CODE Clinical": generate_synthetic_cohort("CODE Clinical", 240, 202, 0.19, 0.20, 0.30),
            "HF-OPMD OSMF": generate_synthetic_cohort("HF-OPMD OSMF", 280, 303, 0.22, 0.22, 0.65),
            "Kaggle Clinical": generate_synthetic_cohort("Kaggle Clinical", 260, 404, 0.21, 0.24, 0.35),
            "Oral-Diseases Confounders": generate_synthetic_cohort("Oral-Diseases Confounders", 300, 505, 0.25, 0.72, 0.25),
        }

    results: Dict[str, Dict[str, float]] = {}
    all_rows: List[Dict[str, float]] = []

    print("\n=== MukhaRaksha Multimodal Evaluation Summary ===")
    print(f"Mode: {'SYNTHETIC STRESS-TEST BENCHMARK (No real images on laptop)' if is_synthetic else 'REAL HELD-OUT CSV'}")
    print(f"{'Dataset Profile':<28} {'N':>4} {'Acc%':>7} {'Sens%':>7} {'Spec%':>7} {'F1%':>7} {'AUC':>7}")
    print("-" * 74)
    for name, rows in cohorts.items():
        m = compute_metrics(rows, threshold=0.42)
        results[name] = m
        all_rows.extend(rows)
        print(f"{name:<28} {m['n']:>4} {m['accuracy']:>7.2f} {m['sensitivity']:>7.2f} {m['specificity']:>7.2f} {m['f1']:>7.2f} {m['roc_auc']:>7.4f}")

    overall = compute_metrics(all_rows, threshold=0.42)
    print("-" * 74)
    print(f"{'OVERALL COMBINED':<28} {overall['n']:>4} {overall['accuracy']:>7.2f} {overall['sensitivity']:>7.2f} {overall['specificity']:>7.2f} {overall['f1']:>7.2f} {overall['roc_auc']:>7.4f}\n")

    bar_svg = build_grouped_bar_svg(results, is_synthetic)
    roc_svg = build_roc_svg(all_rows, overall["roc_auc"])
    thr_svg = build_threshold_svg(all_rows)

    (out_dir / "accuracy_by_dataset.svg").write_text(bar_svg, encoding="utf-8")
    (out_dir / "roc_curve.svg").write_text(roc_svg, encoding="utf-8")
    (out_dir / "threshold_curve.svg").write_text(thr_svg, encoding="utf-8")
    (out_dir / "metrics_summary.json").write_text(
        json.dumps({"synthetic_stress_test": is_synthetic, "overall": overall, "per_dataset": results}, indent=2),
        encoding="utf-8",
    )

    table_rows = "\n".join(
        f"<tr><td><strong>{k}</strong></td><td>{v['n']}</td><td>{v['accuracy']:.1f}%</td>"
        f"<td style='color:#166534;font-weight:700'>{v['sensitivity']:.1f}%</td>"
        f"<td>{v['specificity']:.1f}%</td><td>{v['f1']:.1f}%</td><td>{v['roc_auc']:.3f}</td></tr>"
        for k, v in results.items()
    )

    html = f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<title>MukhaRaksha — Multimodal Accuracy & ROC Graphs</title>
<style>
  body {{ font-family: 'Segoe UI', system-ui, sans-serif; background:#F6F4EE; color:#142126; margin:0; padding:28px; }}
  .wrap {{ max-width:960px; margin:0 auto; }}
  .banner {{ background:#0F4C5C; color:#fff; padding:22px 26px; border-radius:14px; margin-bottom:20px; }}
  .note {{ background:#FEF3C7; border-left:4px solid #B45309; padding:12px 16px; border-radius:8px; font-size:13px; margin-bottom:20px; }}
  .card {{ background:#fff; border:1px solid #E2DCD0; border-radius:14px; padding:18px; margin-bottom:20px; }}
  .grid {{ display:grid; grid-template-columns:1fr 1fr; gap:18px; }}
  table {{ width:100%; border-collapse:collapse; font-size:13px; }}
  th, td {{ padding:10px 12px; border-bottom:1px solid #EFECE3; text-align:left; }}
  th {{ background:#E6F2F4; color:#0F4C5C; }}
  .cm {{ display:grid; grid-template-columns:1fr 1fr; gap:10px; max-width:420px; }}
  .cm div {{ padding:14px; border-radius:10px; text-align:center; font-weight:700; }}
</style>
</head>
<body>
<div class="wrap">
  <div class="banner">
    <h1 style="margin:0;font-size:24px;">MukhaRaksha — Multimodal Evaluation & Accuracy Graphs</h1>
    <p style="margin:6px 0 0;opacity:0.9;font-size:13px;">Generated using 100% Python Built-In Libraries (Zero external dependencies) | Operating Threshold = 0.42</p>
  </div>
  {"<div class='note'><strong>Transparency Notice:</strong> This report is a <strong>Synthetic Stress-Test Simulation</strong> of MukhaRaksha's actual Multimodal Risk Fusion formula across 5 dataset profiles (1,400 simulated cases) because real SMART-OM / Kaggle image sets are not downloaded on this laptop. Run <code>evaluate_datasets_stdlib.py --csv your_colab_test_preds.csv</code> once Colab training finishes to generate real held-out patient graphs.</div>" if is_synthetic else ""}
  <div class="card">{bar_svg}</div>
  <div class="grid">
    <div class="card">{roc_svg}</div>
    <div class="card">{thr_svg}</div>
  </div>
  <div class="card">
    <h3 style="margin-top:0;">Per-Dataset Metrics Table</h3>
    <table>
      <thead><tr><th>Dataset Profile</th><th>N</th><th>Accuracy</th><th>Sensitivity (Recall)</th><th>Specificity</th><th>F1 Score</th><th>ROC-AUC</th></tr></thead>
      <tbody>{table_rows}</tbody>
      <tfoot><tr style="background:#FAF9F5;font-weight:700"><td>OVERALL COMBINED</td><td>{overall['n']}</td><td>{overall['accuracy']:.1f}%</td><td style="color:#166534">{overall['sensitivity']:.1f}%</td><td>{overall['specificity']:.1f}%</td><td>{overall['f1']:.1f}%</td><td>{overall['roc_auc']:.3f}</td></tr></tfoot>
    </table>
    <h3 style="margin-top:20px;">Combined Confusion Matrix (N = {overall['n']})</h3>
    <div class="cm">
      <div style="background:#ECFDF3;color:#166534;">True Positive (TP)<br/><span style="font-size:22px">{overall['tp']}</span></div>
      <div style="background:#FFFBEB;color:#B45309;">False Positive (FP)<br/><span style="font-size:22px">{overall['fp']}</span></div>
      <div style="background:#FEF2F2;color:#991B1B;">False Negative (FN)<br/><span style="font-size:22px">{overall['fn']}</span></div>
      <div style="background:#E6F2F4;color:#0F4C5C;">True Negative (TN)<br/><span style="font-size:22px">{overall['tn']}</span></div>
    </div>
  </div>
</div>
</body>
</html>"""

    html_path = out_dir / "mukharaksha_accuracy_graphs.html"
    html_path.write_text(html, encoding="utf-8")
    print(f"Saved interactive graphs -> {html_path.resolve()}")


if __name__ == "__main__":
    main()
