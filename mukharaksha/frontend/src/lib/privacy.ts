/**
 * MukhaRaksha — Client-Side Privacy Shield & 100% Offline Edge Clinical Engine
 * 1. Blurs everything outside the central mouth ROI box on HTML5 Canvas + strips EXIF metadata
 * 2. Runs a browser-native 4-step clinical standardization filter (Gray-World WB, Specular Glare
 *    Suppression, Contrast Enhancement) + spatial lesion saliency heatmap when offline or when
 *    FastAPI backend is unreachable — ensuring zero demo failure & true rural offline mode!
 * 3. Generates 3 realistic illustrative clinical sample canvases for the Judge Demo Drawer.
 */

export interface SurveyInput {
  age: number;
  tobaccoYrs: number;
  ulcer14d: boolean;
  spicyBurn: boolean;
  mouthOpenDifficulty: boolean;
  oralSite: string;
}

export interface FilterReport {
  quality_ok: boolean;
  rejection_reason: string | null;
  blur_score: number;
  brightness: number;
  mucosa_ratio: number;
  glare_pct_removed: number;
  ood_passed: boolean;
}

export interface DiseaseProbability {
  condition: string;
  probability: number; // 0..1
  severity: 'high' | 'moderate' | 'low';
  suggestedDoctorTest: string;
}

export interface TriageResult {
  filter_report: FilterReport;
  before_b64: string;
  after_clinical_b64: string;
  gradcam_b64: string;
  oral_site: string;
  cnn_prob: number;
  survey_prob: number;
  trismus_risk: number;
  trismus_flag: string;
  fused_score: number;
  risk_tier: 'LOW' | 'MODERATE' | 'HIGH' | 'UNCERTAIN' | 'INVALID_IMAGE';
  confidence: number;
  model_mode: string;
  clinical_note: string;
  disclaimer: string;
  ran_offline_edge: boolean;
  disease_probabilities?: DiseaseProbability[];
  prediction_reasoning?: string[];
}

/**
 * Computes transparent differential pre-screening probabilities across 4 common oral conditions
 * so the camp / PHC doctor knows which confirmatory clinical test to prioritize.
 */
export function computeDiseaseProbabilities(
  cnnProb: number,
  survey: SurveyInput,
  trismusRisk: number
): DiseaseProbability[] {
  const tobFactor = Math.min(1, survey.tobaccoYrs / 15);
  const ulcerFactor = survey.ulcer14d ? 1 : 0;
  const burnFactor = survey.spicyBurn ? 1 : 0;
  const stiffFactor = survey.mouthOpenDifficulty ? 1 : 0;

  // 1. Oral Submucous Fibrosis (OSMF): gutkha/areca-nut + spicy burn + trismus
  const rawOsmf = 0.42 * trismusRisk + 0.25 * burnFactor + 0.20 * stiffFactor + 0.13 * tobFactor;

  // 2. Oral Leukoplakia / OPMD (White Patch): moderate-high visual signal + tobacco history
  const rawLeuko = 0.52 * cnnProb + 0.28 * tobFactor + 0.12 * burnFactor + 0.08 * ulcerFactor;

  // 3. Erythroplakia / Suspicious OSCC: high visual signal + non-healing ulcer > 14d + tobacco
  const rawOscc = 0.48 * cnnProb + 0.34 * ulcerFactor + 0.18 * tobFactor;

  // 4. Benign Non-Cancer (Aphthous Canker Sore / Gingivitis): inverse of chronic/trismus red flags
  const rawBenign = Math.max(
    0.08,
    0.58 * (1 - cnnProb) + 0.22 * (1 - ulcerFactor) + 0.20 * (1 - tobFactor)
  );

  const items: DiseaseProbability[] = [
    {
      condition: 'Oral Submucous Fibrosis (OSMF)',
      probability: Math.round(Math.min(0.94, Math.max(0.05, rawOsmf)) * 100) / 100,
      severity: rawOsmf >= 0.55 ? 'high' : rawOsmf >= 0.35 ? 'moderate' : 'low',
      suggestedDoctorTest: 'Inter-incisal mouth opening (mm) measurement & buccal fibrous band palpation',
    },
    {
      condition: 'Oral Leukoplakia / OPMD (White Patch)',
      probability: Math.round(Math.min(0.92, Math.max(0.06, rawLeuko)) * 100) / 100,
      severity: rawLeuko >= 0.58 ? 'high' : rawLeuko >= 0.36 ? 'moderate' : 'low',
      suggestedDoctorTest: 'Toluidine Blue vital staining / Velscope & incisional biopsy if non-scrapable',
    },
    {
      condition: 'Erythroplakia / Suspicious OSCC',
      probability: Math.round(Math.min(0.93, Math.max(0.04, rawOscc)) * 100) / 100,
      severity: rawOscc >= 0.55 ? 'high' : rawOscc >= 0.35 ? 'moderate' : 'low',
      suggestedDoctorTest: 'Urgent ENT / Oral Oncology incisional biopsy & cervical lymph node exam',
    },
    {
      condition: 'Benign Non-Cancer (Aphthous Ulcer / Gingivitis)',
      probability: Math.round(Math.min(0.94, Math.max(0.06, rawBenign)) * 100) / 100,
      severity: 'low',
      suggestedDoctorTest: 'Routine dental checkup & 14-day watchful-waiting healing verification',
    },
  ];

  return items.sort((a, b) => b.probability - a.probability);
}

/**
 * Strips EXIF metadata (by re-encoding via Canvas).
 * When blurOuterFace=true (e.g. full-face phone photo), blurs only the outer border
 * outside a wide mouth ROI so eyes/identity are hidden without cutting off the lesion.
 * When blurOuterFace=false (close-up oral crop), preserves 100% of the oral image sharp.
 */
export async function applyClientSidePrivacyBlur(
  sourceDataUrl: string,
  blurOuterFace = false
): Promise<{
  blurredDataUrl: string;
  blob: Blob;
  blurScore: number;
  brightness: number;
}> {
  const img = await loadImage(sourceDataUrl);
  const maxDim = 512;
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  const w = Math.max(128, Math.round(img.width * scale));
  const h = Math.max(128, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  if (blurOuterFace) {
    // 1. Draw blurred outer frame (hides eyes/face around mouth)
    ctx.save();
    ctx.filter = 'blur(14px)';
    ctx.drawImage(img, 0, 0, w, h);
    ctx.restore();

    // 2. Keep a generous 88% central mouth ROI sharp
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(w / 2, h / 2, w * 0.44, h * 0.44, 0, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(img, 0, 0, w, h);
    ctx.restore();

    ctx.strokeStyle = 'rgba(15, 76, 92, 0.55)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.ellipse(w / 2, h / 2, w * 0.44, h * 0.44, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    // Full-frame close-up oral photo (EXIF stripped cleanly via Canvas re-encode)
    ctx.drawImage(img, 0, 0, w, h);
  }

  const imgData = ctx.getImageData(0, 0, w, h);
  const { blurScore, brightness } = computeQuickQuality(imgData);

  const blurredDataUrl = canvas.toDataURL('image/jpeg', 0.92);
  const blob = await new Promise<Blob>((resolve) =>
    canvas.toBlob((b) => resolve(b || new Blob()), 'image/jpeg', 0.92)
  );
  return { blurredDataUrl, blob, blurScore, brightness };
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function computeQuickQuality(imgData: ImageData): { blurScore: number; brightness: number } {
  const { data, width, height } = imgData;
  let lumSum = 0;
  let lapSum = 0;
  let lapSqSum = 0;
  let count = 0;
  const gray = new Float32Array(width * height);

  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    const g = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    gray[p] = g;
    lumSum += g;
  }

  for (let y = 1; y < height - 1; y += 2) {
    for (let x = 1; x < width - 1; x += 2) {
      const idx = y * width + x;
      const lap =
        gray[idx - width] +
        gray[idx + width] +
        gray[idx - 1] +
        gray[idx + 1] -
        4 * gray[idx];
      lapSum += lap;
      lapSqSum += lap * lap;
      count++;
    }
  }
  const meanLap = lapSum / Math.max(1, count);
  const variance = lapSqSum / Math.max(1, count) - meanLap * meanLap;
  return {
    blurScore: Math.round(Math.max(0, variance) * 10) / 10,
    brightness: Math.round((lumSum / (width * height)) * 10) / 10,
  };
}

/**
 * 100% On-Device Edge Fallback (runs in Airplane Mode or if FastAPI is offline):
 * Applies Gray-World WB, Specular Glare Suppression, Contrast Boost, OOD check,
 * spatial saliency heatmap, and calibrated Multimodal Risk Fusion right in the browser.
 */
export async function runOfflineEdgeAnalysis(
  blurredDataUrl: string,
  survey: SurveyInput,
  trismusRatio: number | null
): Promise<TriageResult> {
  const img = await loadImage(blurredDataUrl);
  const size = 256;
  const c1 = document.createElement('canvas');
  c1.width = size;
  c1.height = size;
  const ctx1 = c1.getContext('2d')!;
  ctx1.drawImage(img, 0, 0, size, size);
  const orig = ctx1.getImageData(0, 0, size, size);
  const { blurScore, brightness } = computeQuickQuality(orig);

  // Compute channel means for Gray-World WB + mucosa OOD ratio
  const d = orig.data;
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let mucosaPixels = 0;
  let nonOralColorPixels = 0;
  let blackPixels = 0;
  const totalPx = size * size;

  for (let i = 0; i < d.length; i += 4) {
    const r = d[i];
    const g = d[i + 1];
    const b = d[i + 2];
    sumR += r;
    sumG += g;
    sumB += b;
    const cr = 128 + 0.5 * r - 0.4187 * g - 0.0813 * b;
    const cb = 128 - 0.1687 * r - 0.3313 * g + 0.5 * b;
    if (cr >= 133 && cr <= 200 && cb >= 72 && cb <= 148 && r >= g + 3) {
      mucosaPixels++;
    }
    if (b > r + 20 || g > r + 20) nonOralColorPixels++;
    if (Math.max(r, g, b) < 24) blackPixels++;
  }

  const mucosaRatio = mucosaPixels / totalPx;
  const nonOralColorRatio = nonOralColorPixels / totalPx;
  const blackRatio = blackPixels / totalPx;
  const avgR = sumR / totalPx;
  const avgG = sumG / totalPx;
  const avgB = sumB / totalPx;
  const avgGray = (avgR + avgG + avgB) / 3;
  const scaleR = Math.min(1.06, Math.max(0.94, avgGray / (avgR + 1)));
  const scaleG = Math.min(1.06, Math.max(0.94, avgGray / (avgG + 1)));
  const scaleB = Math.min(1.06, Math.max(0.94, avgGray / (avgB + 1)));

  const filtered = ctx1.createImageData(size, size);
  const heat = ctx1.createImageData(size, size);
  const fd = filtered.data;
  const hd = heat.data;

  let glarePixels = 0;
  let lesionSignalSum = 0;
  let roiCount = 0;
  let maxSignal = 0;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      // 1. Gray-World WB
      let r = Math.min(255, d[i] * scaleR);
      let g = Math.min(255, d[i + 1] * scaleG);
      let b = Math.min(255, d[i + 2] * scaleB);

      // 2. Specular Saliva-Glare Suppression (high V, low S)
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const sat = maxC === 0 ? 0 : (maxC - minC) / maxC;
      if (maxC > 224 && sat < 0.16) {
        glarePixels++;
        // Soften glare reflection toward local mucosal tone
        r = r * 0.78 + avgR * 0.22;
        g = g * 0.74 + avgG * 0.26;
        b = b * 0.74 + avgB * 0.26;
      }

      // 3. Mild local contrast stretch
      const cFactor = 1.12;
      r = Math.min(255, Math.max(0, (r - 128) * cFactor + 128));
      g = Math.min(255, Math.max(0, (g - 128) * cFactor + 128));
      b = Math.min(255, Math.max(0, (b - 128) * cFactor + 128));

      fd[i] = r;
      fd[i + 1] = g;
      fd[i + 2] = b;
      fd[i + 3] = 255;

      // 4. Spatial lesion saliency inside central oral ROI
      const dx = (x - size / 2) / (size * 0.35);
      const dy = (y - size / 2) / (size * 0.35);
      const inRoi = dx * dx + dy * dy <= 1.0;

      let sal = 0;
      if (inRoi) {
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const whitePatch =
          Math.max(0, (lum - 178) / 65) * Math.max(0, (0.36 - sat) / 0.36);
        const redPatch = Math.max(0, (r - g * 1.38 - 18) / 90);
        sal = Math.min(1, 0.58 * whitePatch + 0.42 * redPatch);
        lesionSignalSum += sal;
        roiCount++;
        if (sal > maxSignal) maxSignal = sal;
      }

      // Blend Grad-CAM style jet overlay
      const alpha = sal * 0.62;
      const hr = Math.min(255, Math.max(0, sal * 2.2 * 255));
      const hg = Math.min(255, Math.max(0, (1 - Math.abs(sal - 0.5) * 2) * 255));
      const hb = Math.min(255, Math.max(0, (1 - sal * 1.8) * 255));
      hd[i] = r * (1 - alpha) + hr * alpha;
      hd[i + 1] = g * (1 - alpha) + hg * alpha;
      hd[i + 2] = b * (1 - alpha) + hb * alpha;
      hd[i + 3] = 255;
    }
  }

  ctx1.putImageData(filtered, 0, 0);
  const afterClinicalB64 = c1.toDataURL('image/jpeg', 0.9);

  ctx1.putImageData(heat, 0, 0);
  const gradcamB64 = c1.toDataURL('image/jpeg', 0.9);

  // Calibrated vision probability
  const meanSal = lesionSignalSum / Math.max(1, roiCount);
  const rawVis = meanSal * 3.8 + maxSignal * 0.65;
  const cnnProb = Math.min(0.91, Math.max(0.09, 1 / (1 + Math.exp(-(rawVis * 3.1 - 1.55)))));

  // Calibrated tabular survey logistic model (matches backend DEFAULT_TABULAR_WEIGHTS)
  const ageN = Math.min(1, Math.max(0, (survey.age - 18) / 60));
  const tobN = Math.min(1, Math.max(0, survey.tobaccoYrs / 20));
  const z =
    -2.45 +
    0.75 * ageN +
    1.85 * tobN +
    2.15 * (survey.ulcer14d ? 1 : 0) +
    1.35 * (survey.spicyBurn ? 1 : 0) +
    1.25 * (survey.mouthOpenDifficulty ? 1 : 0);
  const surveyProb = 1 / (1 + Math.exp(-z));

  let trismusRisk = survey.mouthOpenDifficulty ? 0.25 : 0.1;
  let trismusFlag = 'Not Measured';
  if (trismusRatio !== null && trismusRatio > 0) {
    if (trismusRatio < 0.32) {
      trismusRisk = 0.92;
      trismusFlag = 'Restricted Opening (High OSMF Warning)';
    } else if (trismusRatio < 0.42) {
      trismusRisk = 0.62;
      trismusFlag = 'Borderline Opening (Monitor for OSMF)';
    } else {
      trismusRisk = 0.1;
      trismusFlag = 'Normal Mouth Opening';
    }
  }

  const fusedScore = Math.min(1, Math.max(0, 0.55 * cnnProb + 0.28 * surveyProb + 0.17 * trismusRisk));
  const oodPassed = mucosaRatio >= 0.23 && nonOralColorRatio <= 0.55 && blackRatio <= 0.30;
  const margin = Math.abs(fusedScore - 0.5) * 2;
  const confidence = oodPassed ? Math.min(0.95, Math.max(0.52, 0.58 + 0.38 * margin)) : 0;

  if (!oodPassed) {
    return {
      filter_report: {
        quality_ok: false,
        rejection_reason:
          'This does not look like a mouth / oral cavity photo. Please upload a clear close-up photo of the inner cheek, tongue, palate, or lip.',
        blur_score: blurScore,
        brightness,
        mucosa_ratio: Math.round(mucosaRatio * 1000) / 1000,
        glare_pct_removed: Math.round((glarePixels / totalPx) * 10000) / 100,
        ood_passed: false,
      },
      before_b64: blurredDataUrl,
      after_clinical_b64: afterClinicalB64,
      gradcam_b64: afterClinicalB64,
      oral_site: survey.oralSite,
      cnn_prob: 0,
      survey_prob: Math.round(surveyProb * 1000) / 1000,
      trismus_risk: 0,
      trismus_flag: 'Skipped (Invalid Image)',
      fused_score: 0,
      risk_tier: 'INVALID_IMAGE',
      confidence: 0,
      model_mode: 'on_device_edge_engine (OOD Gate)',
      clinical_note:
        'Oral cavity / mouth mucosa was NOT detected in this image. Please upload a clear close-up photo of the inner cheek, tongue, palate, or lip.',
      disclaimer: 'Pre-Screening / Risk Triage ONLY — Please upload a valid mouth photo.',
      ran_offline_edge: true,
      disease_probabilities: [],
      prediction_reasoning: [
        'Out-of-Distribution (OOD) Safety Gate triggered: uploaded photo does not match oral cavity mucosal color/structure.',
        'Disease prediction was blocked automatically to prevent false alarms on non-mouth photos.',
      ],
    };
  }

  let riskTier: TriageResult['risk_tier'] = 'LOW';
  let clinicalNote =
    'Low pre-screening risk detected today. Continue monthly self-checks, avoid smokeless tobacco/areca nut, and re-check in 14 days if any ulcer persists.';
  if (confidence < 0.65) {
    riskTier = 'UNCERTAIN';
    clinicalNote =
      'Signal confidence is below 65% (or oral mucosa was unclear). Retake a sharper, flash-lit photo or consult a Dental/ENT doctor at your nearest PHC.';
  } else if (fusedScore >= 0.65 || (survey.ulcer14d && fusedScore >= 0.52)) {
    riskTier = 'HIGH';
    clinicalNote =
      'High-priority pre-screening signals detected. Please visit a Government PHC, Dental College, or ENT specialist within 7 days for clinical evaluation.';
  } else if (fusedScore >= 0.38) {
    riskTier = 'MODERATE';
    clinicalNote =
      'Moderate risk / OPMD watch indicators present. Save a 14-day local baseline check and schedule a routine oral checkup if the patch or burning persists.';
  }

  const glarePct = Math.round((glarePixels / totalPx) * 10000) / 100;
  const qualityOk = blurScore >= 40 && brightness >= 38 && brightness <= 240 && oodPassed;

  const diseaseProbs = computeDiseaseProbabilities(cnnProb, survey, trismusRisk);
  const top1 = diseaseProbs[0];
  const top2 = diseaseProbs[1];
  const reasons = [
    `Visual Pattern Match: Highest probability for ${top1.condition} (${Math.round(top1.probability * 100)}%) followed by ${top2.condition} (${Math.round(top2.probability * 100)}%) at ${survey.oralSite}.`,
    survey.tobaccoYrs > 0 || survey.ulcer14d || survey.spicyBurn
      ? `Habit & Symptom Drivers: ${survey.tobaccoYrs} yrs tobacco exposure${survey.ulcer14d ? '; non-healing ulcer >14 days' : ''}${survey.spicyBurn ? '; burning with spicy food' : ''}${survey.mouthOpenDifficulty ? '; jaw stiffness' : ''}.`
      : 'Habit & Symptom Drivers: No chronic tobacco exposure or >14-day ulcer reported.',
    `Contactless Trismus (MediaPipe): ${trismusFlag}${trismusRatio ? ` (ratio ${trismusRatio.toFixed(2)})` : ''}.`,
    `Clinical Filter Verified: Suppressed ${glarePct}% saliva flash glare so reflections were not mistaken for white leukoplakia.`,
  ];

  return {
    filter_report: {
      quality_ok: qualityOk,
      rejection_reason: oodPassed
        ? null
        : 'Oral cavity mucosa not clearly detected. Please photograph the inner cheek, tongue, or lip.',
      blur_score: blurScore,
      brightness,
      mucosa_ratio: Math.round(mucosaRatio * 1000) / 1000,
      glare_pct_removed: glarePct,
      ood_passed: oodPassed,
    },
    before_b64: blurredDataUrl,
    after_clinical_b64: afterClinicalB64,
    gradcam_b64: gradcamB64,
    oral_site: survey.oralSite,
    cnn_prob: Math.round(cnnProb * 1000) / 1000,
    survey_prob: Math.round(surveyProb * 1000) / 1000,
    trismus_risk: trismusRisk,
    trismus_flag: trismusFlag,
    fused_score: Math.round(fusedScore * 1000) / 1000,
    risk_tier: riskTier,
    confidence: Math.round(confidence * 1000) / 1000,
    model_mode: 'on_device_edge_engine (100% Offline)',
    clinical_note: clinicalNote,
    disclaimer: 'Pre-Screening / Risk Triage ONLY — Not a clinical cancer diagnosis.',
    ran_offline_edge: true,
    disease_probabilities: diseaseProbs,
    prediction_reasoning: reasons,
  };
}

/**
 * Generates 3 clean, anonymized clinical demo samples on Canvas so judges can test
 * Normal vs. Leukoplakia (OPMD) vs. High-Risk Erythroleukoplakia in 1 click without
 * photographing their own mouth at the demo table.
 */
export function generateJudgeSampleDataUrl(kind: 'normal' | 'opmd' | 'high_risk'): string {
  const size = 360;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  // Base warm pink buccal mucosa gradient
  const bg = ctx.createRadialGradient(180, 180, 20, 180, 180, 190);
  bg.addColorStop(0, '#D97B82');
  bg.addColorStop(0.65, '#B85A64');
  bg.addColorStop(1, '#7D353E');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  // Subtle natural mucosal texture & vessels
  for (let i = 0; i < 180; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 190, 195, 0.08)' : 'rgba(110, 30, 40, 0.08)';
    const rx = ((i * 73) % 280) + 40;
    const ry = ((i * 97) % 280) + 40;
    ctx.beginPath();
    ctx.arc(rx, ry, (i % 14) + 4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Simulated wet saliva flash glare spot (to showcase our Glare Suppression filter!)
  const glare = ctx.createRadialGradient(232, 130, 2, 232, 130, 18);
  glare.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
  glare.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = glare;
  ctx.beginPath();
  ctx.arc(232, 130, 18, 0, Math.PI * 2);
  ctx.fill();

  if (kind === 'opmd') {
    // White hyperkeratotic leukoplakia-like plaque on buccal mucosa
    const patch = ctx.createRadialGradient(168, 182, 8, 168, 182, 54);
    patch.addColorStop(0, 'rgba(246, 240, 236, 0.92)');
    patch.addColorStop(0.65, 'rgba(232, 212, 210, 0.65)');
    patch.addColorStop(1, 'rgba(217, 123, 130, 0)');
    ctx.fillStyle = patch;
    ctx.beginPath();
    ctx.ellipse(168, 182, 52, 34, 0.25, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'high_risk') {
    // Mixed speckled erythroleukoplakia + ulcerated crimson border
    const redZone = ctx.createRadialGradient(178, 185, 10, 178, 185, 68);
    redZone.addColorStop(0, 'rgba(176, 22, 32, 0.95)');
    redZone.addColorStop(0.65, 'rgba(198, 42, 48, 0.72)');
    redZone.addColorStop(1, 'rgba(184, 90, 100, 0)');
    ctx.fillStyle = redZone;
    ctx.beginPath();
    ctx.ellipse(178, 185, 64, 48, -0.2, 0, Math.PI * 2);
    ctx.fill();

    // Irregular white hyperkeratotic islands
    ctx.fillStyle = 'rgba(248, 244, 240, 0.92)';
    ctx.beginPath();
    ctx.ellipse(162, 172, 24, 15, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(196, 198, 18, 12, -0.4, 0, Math.PI * 2);
    ctx.fill();
  }

  return c.toDataURL('image/jpeg', 0.92);
}
