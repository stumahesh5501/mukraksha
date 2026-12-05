'use client';

import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookmarkCheck,
  CheckCircle2,
  Cpu,
  Eye,
  Info,
  SlidersHorizontal,
  Volume2,
  WifiOff,
} from 'lucide-react';
import type { CopyBundle, Lang } from '@/lib/i18n';
import { speakText } from '@/lib/i18n';
import type { TriageResult } from '@/lib/privacy';
import { getBaselines, saveBaseline, type BaselineCheckRecord } from '@/lib/storage';

interface Step3Props {
  lang: Lang;
  voiceEnabled: boolean;
  t: CopyBundle;
  loading: boolean;
  result: TriageResult | null;
  hasImage: boolean;
  onRetry: () => void;
  onGoToStep1: () => void;
  onBack: () => void;
  onNext: () => void;
  onLogAshaCase?: () => void;
  ashaMode: boolean;
  ashaLogged: boolean;
}

export default function Step3Analysis({
  lang,
  voiceEnabled,
  t,
  loading,
  result,
  hasImage,
  onRetry,
  onGoToStep1,
  onBack,
  onNext,
  onLogAshaCase,
  ashaMode,
  ashaLogged,
}: Step3Props) {
  const [sliderPos, setSliderPos] = useState(55);
  const [baselines, setBaselines] = useState<BaselineCheckRecord[]>([]);
  const [savedNow, setSavedNow] = useState(false);

  useEffect(() => {
    setBaselines(getBaselines());
  }, []);

  useEffect(() => {
    if (!loading && result && voiceEnabled) {
      speakText(
        `${result.risk_tier} risk. ${result.clinical_note} ${t.disclaimerBanner}`,
        lang,
        false,
        voiceEnabled
      );
    }
  }, [loading, result, voiceEnabled, lang, t.disclaimerBanner]);

  if (loading) {
    return (
      <div className="clinical-card flex flex-col items-center justify-center p-12 text-center">
        <div className="h-12 w-12 animate-spin rounded-full border-4 border-[#E6F2F4] border-t-[#0F4C5C]" />
        <h3 className="mt-4 text-lg font-semibold text-[#142126]">
          Running 4-Step Clinical Filter & Multimodal Risk Fusion...
        </h3>
        <p className="mt-1 text-sm text-[#52626A]">
          Checking blur/OOD gate → Gray-World WB → Saliva-Glare Suppression → Grad-CAM Heatmap
        </p>
      </div>
    );
  }

  if (!result) {
    return (
      <div className="clinical-card p-8 text-center">
        <h3 className="text-lg font-semibold text-[#142126]">
          Upload an Oral Photo or Pick a Sample Case First
        </h3>
        <p className="mt-1.5 text-sm text-[#52626A]">
          Go to Step 1 to capture a photo (or tap one of the 3 Judge Demo Samples), then run the
          clinical glare filter and AI risk triage.
        </p>
        <div className="mt-4 flex justify-center gap-3">
          <button
            type="button"
            onClick={onGoToStep1}
            className="rounded-xl bg-[#0F4C5C] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0B3A47]"
          >
            ← Go to Step 1 (Capture / Sample)
          </button>
          {hasImage && (
            <button
              type="button"
              onClick={onRetry}
              className="rounded-xl border border-[#0F4C5C] bg-white px-5 py-2.5 text-sm font-semibold text-[#0F4C5C] hover:bg-[#E6F2F4]"
            >
              Run Analysis
            </button>
          )}
        </div>
      </div>
    );
  }

  // HARD REJECTION SCREEN for Non-Mouth / Non-Oral Photos (e.g., wallpaper, object, meme)
  if (result.risk_tier === 'INVALID_IMAGE' || !result.filter_report.ood_passed) {
    return (
      <div className="clinical-card border-2 border-amber-400 bg-amber-50/70 p-6 sm:p-8">
        <div className="flex flex-col items-center text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-amber-100 text-amber-700">
            <AlertTriangle className="h-8 w-8" />
          </div>
          <span className="mt-3 rounded-full bg-amber-700 px-3 py-1 text-xs font-bold uppercase tracking-wide text-white">
            Not a Mouth Photo — Prediction Blocked
          </span>
          <h2 className="mt-3 text-2xl font-bold text-[#142126]">
            Please Upload a Clear Mouth / Oral Cavity Photo
          </h2>
          <p className="mt-2 max-w-xl text-sm text-[#52626A]">
            {result.filter_report.rejection_reason || result.clinical_note}
          </p>

          <div className="mt-5 flex flex-col items-center gap-4 sm:flex-row">
            <img
              src={result.before_b64}
              alt="Rejected non-oral image"
              className="h-36 w-36 rounded-xl border border-amber-300 object-cover opacity-80"
            />
            <div className="max-w-sm rounded-xl border border-amber-300 bg-white p-4 text-left text-xs text-[#142126]">
              <div className="font-bold text-amber-900">Why this was rejected (OOD Safety Gate):</div>
              <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[#52626A]">
                <li>
                  Detected Oral Mucosa Coverage:{' '}
                  <strong className="font-mono-data text-[#991B1B]">
                    {Math.round(result.filter_report.mucosa_ratio * 100)}%
                  </strong>{' '}
                  (minimum 28% required)
                </li>
                <li>
                  No disease or cancer probability is generated for non-mouth images to prevent
                  false alarms.
                </li>
              </ul>
            </div>
          </div>

          <button
            type="button"
            onClick={onGoToStep1}
            className="mt-6 rounded-xl bg-[#0F4C5C] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#0B3A47]"
          >
            ← Upload Mouth Photo (Step 1)
          </button>
        </div>
      </div>
    );
  }

  const tierStyles: Record<
    Exclude<TriageResult['risk_tier'], 'INVALID_IMAGE'>,
    { bg: string; border: string; text: string; badge: string; title: string }
  > = {
    LOW: {
      bg: 'bg-[#ECFDF3]',
      border: 'border-[#166534]/30',
      text: 'text-[#166534]',
      badge: 'bg-[#166534] text-white',
      title: 'HEALTHY / LOW RISK — No Urgent Checkup Needed',
    },
    MODERATE: {
      bg: 'bg-[#FFFBEB]',
      border: 'border-[#B45309]/30',
      text: 'text-[#B45309]',
      badge: 'bg-[#B45309] text-white',
      title: 'MODERATE RISK — OPMD Watch',
    },
    HIGH: {
      bg: 'bg-[#FEF2F2]',
      border: 'border-[#991B1B]/35',
      text: 'text-[#991B1B]',
      badge: 'bg-[#991B1B] text-white',
      title: 'HIGH RISK — Urgent ENT / Dental Referral',
    },
    UNCERTAIN: {
      bg: 'bg-slate-100',
      border: 'border-slate-300',
      text: 'text-slate-800',
      badge: 'bg-slate-700 text-white',
      title: 'UNCERTAIN (<65% Confidence) — Retake or Consult Doctor',
    },
  };

  const style = tierStyles[result.risk_tier];

  function handleSave14DayBaseline() {
    if (!result) return;
    const rec: BaselineCheckRecord = {
      id: `BL-${Date.now().toString().slice(-4)}`,
      savedAtIso: new Date().toISOString(),
      oralSite: result.oral_site,
      riskTier: result.risk_tier,
      fusedScore: result.fused_score,
      thumbnailB64: result.after_clinical_b64,
    };
    const next = saveBaseline(rec);
    setBaselines(next);
    setSavedNow(true);
  }

  return (
    <div className="space-y-6">
      {/* Top Risk Tier Banner */}
      <div className={`rounded-2xl border p-5 sm:p-6 ${style.bg} ${style.border}`}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`rounded-full px-3 py-1 text-xs font-bold tracking-wide ${style.badge}`}>
                {style.title}
              </span>
              <span className="font-mono-data inline-flex items-center gap-1 rounded-full bg-white/80 px-2.5 py-1 text-xs font-semibold text-[#142126]">
                {result.ran_offline_edge ? (
                  <>
                    <WifiOff className="h-3.5 w-3.5 text-[#0F4C5C]" />
                    On-Device Edge Mode
                  </>
                ) : (
                  <>
                    <Cpu className="h-3.5 w-3.5 text-[#0F4C5C]" />
                    {result.model_mode}
                  </>
                )}
              </span>
            </div>

            <p className={`mt-3 text-sm font-medium leading-relaxed ${style.text}`}>
              {result.clinical_note}
            </p>
            <p className="mt-2 text-xs font-semibold opacity-80">{result.disclaimer}</p>
          </div>

          <div className="flex flex-col items-end gap-2">
            <div className="rounded-xl bg-white/90 px-4 py-2.5 text-right shadow-xs">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-[#52626A]">
                Multimodal Risk Score
              </div>
              <div className={`font-mono-data text-3xl font-bold ${style.text}`}>
                {Math.round(result.fused_score * 100)}%
              </div>
              <div className="font-mono-data text-[11px] text-[#52626A]">
                Confidence: {Math.round(result.confidence * 100)}%
              </div>
            </div>
            <button
              type="button"
              onClick={() => speakText(`${style.title}. ${result.clinical_note}`, lang)}
              className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-semibold text-[#0F4C5C] shadow-xs hover:bg-[#0F4C5C] hover:text-white"
            >
              <Volume2 className="h-3.5 w-3.5" />
              {t.speakLabel}
            </button>
          </div>
        </div>

        {/* OOD / Quality Gate Warning if triggered */}
        {result.filter_report.rejection_reason && (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-amber-400 bg-white/90 p-3 text-xs text-amber-950">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <span>
              <strong>Quality / OOD Gate Alert:</strong> {result.filter_report.rejection_reason}
            </span>
          </div>
        )}
      </div>

      {/* Visual Explainability Grid: Interactive Before/After Filter Slider + Grad-CAM */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Interactive Before / After Clinical Standardization Slider */}
        <div className="clinical-card p-5 lg:col-span-6">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-base font-semibold text-[#142126]">
              <SlidersHorizontal className="h-4 w-4 text-[#0F4C5C]" />
              Clinical Glare Filter: Before vs. After
            </h3>
            <span className="font-mono-data rounded-full bg-[#E6F2F4] px-2.5 py-0.5 text-[11px] font-semibold text-[#0F4C5C]">
              Glare Suppressed: {result.filter_report.glare_pct_removed}%
            </span>
          </div>

          <div className="relative mx-auto aspect-square max-h-72 w-full overflow-hidden rounded-xl border border-[#E2DCD0] bg-black">
            <img
              src={result.after_clinical_b64}
              alt="After 4-step clinical filter"
              className="h-full w-full object-contain"
            />
            <div
              className="absolute inset-0 overflow-hidden"
              style={{ clipPath: `inset(0 ${100 - sliderPos}% 0 0)` }}
            >
              <img
                src={result.before_b64}
                alt="Before clinical filter"
                className="h-full w-full object-contain"
              />
            </div>
            <div
              className="pointer-events-none absolute bottom-0 top-0 w-0.5 bg-white shadow"
              style={{ left: `${sliderPos}%` }}
            />
            <span className="absolute left-2 top-2 rounded bg-black/70 px-2 py-0.5 text-[10px] font-semibold text-white">
              Raw Phone (Blurred ROI)
            </span>
            <span className="absolute right-2 top-2 rounded bg-[#0F4C5C]/90 px-2 py-0.5 text-[10px] font-semibold text-white">
              4-Step Clinical Filter
            </span>
          </div>

          <input
            type="range"
            min={5}
            max={95}
            value={sliderPos}
            onChange={(e) => setSliderPos(Number(e.target.value))}
            aria-label="Compare raw photo and clinical filtered photo"
            className="mt-3 w-full accent-[#0F4C5C]"
          />

          <div className="font-mono-data mt-2 grid grid-cols-3 gap-2 text-center text-[11px]">
            <div className="rounded-lg bg-[#FAF9F5] p-2">
              <div className="text-[#52626A]">Sharpness</div>
              <div className="font-semibold text-[#142126]">{result.filter_report.blur_score}</div>
            </div>
            <div className="rounded-lg bg-[#FAF9F5] p-2">
              <div className="text-[#52626A]">Mucosa OOD</div>
              <div className="font-semibold text-[#166534]">
                {result.filter_report.ood_passed ? 'PASS' : 'WARN'} ({Math.round(result.filter_report.mucosa_ratio * 100)}%)
              </div>
            </div>
            <div className="rounded-lg bg-[#FAF9F5] p-2">
              <div className="text-[#52626A]">Brightness</div>
              <div className="font-semibold text-[#142126]">{result.filter_report.brightness}</div>
            </div>
          </div>
        </div>

        {/* Grad-CAM Explainable Overlay + Multimodal Fusion Breakdown */}
        <div className="clinical-card flex flex-col justify-between p-5 lg:col-span-6">
          <div>
            <div className="mb-3 flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-base font-semibold text-[#142126]">
                <Eye className="h-4 w-4 text-[#0F4C5C]" />
                Explainable Grad-CAM Lesion Heatmap
              </h3>
              <span className="font-mono-data text-xs font-semibold text-[#52626A]">
                Site: {result.oral_site.split(' ')[0]}
              </span>
            </div>

            <div className="relative mx-auto aspect-square max-h-72 w-full overflow-hidden rounded-xl border border-[#E2DCD0] bg-black">
              <img
                src={result.gradcam_b64}
                alt="Grad-CAM saliency overlay highlighting lesion pixels"
                className="h-full w-full object-contain"
              />
              <span className="absolute bottom-2 left-2 rounded bg-black/75 px-2.5 py-1 text-[10px] font-medium text-white">
                Warmer pixels = highest attention driving visual risk score
              </span>
            </div>

            {/* Multimodal Fusion Bars */}
            <div className="mt-4 space-y-2.5">
              {[
                { label: 'Visual Lesion Model (55% wt)', val: result.cnn_prob },
                { label: 'Tabular Habit & Symptom Risk (28% wt)', val: result.survey_prob },
                { label: `Trismus / OSMF Signal (17% wt — ${result.trismus_flag})`, val: result.trismus_risk },
              ].map((bar) => (
                <div key={bar.label}>
                  <div className="mb-1 flex justify-between text-xs">
                    <span className="font-medium text-[#142126]">{bar.label}</span>
                    <span className="font-mono-data font-semibold text-[#0F4C5C]">
                      {Math.round(bar.val * 100)}%
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-[#EFECE3]">
                    <div
                      className="h-full rounded-full bg-[#0F4C5C]"
                      style={{ width: `${Math.round(bar.val * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Healthy Reassurance Card when LOW risk (never scare a healthy patient with disease percentages!) */}
      {result.risk_tier === 'LOW' ? (
        <div className="clinical-card border border-[#166534]/30 bg-[#ECFDF3]/70 p-5">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-[#166534]" />
            <div>
              <h3 className="text-base font-semibold text-[#166534]">
                Patient Appears Healthy — No Urgent Doctor Checkup Needed Today
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[#142126]">
                No high-risk oral precancer, OSMF, or cancer patterns were flagged. Maintain good
                oral hygiene, avoid gutkha/khaini/tobacco, and only visit a dentist if a new sore
                does not heal within 14 days.
              </p>
            </div>
          </div>
        </div>
      ) : (
        /* Differential Pre-Screening Probability Breakdown (Shown for MODERATE / HIGH / UNCERTAIN) */
        result.disease_probabilities && result.disease_probabilities.length > 0 && (
        <div className="clinical-card p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-[#142126]">
                Differential Condition Probabilities & Suggested Doctor Tests
              </h3>
              <p className="text-xs text-[#52626A]">
                Helps supervising PHC / camp doctors decide which confirmatory clinical test to
                prioritize for tobacco-consuming villagers.
              </p>
            </div>
            <span className="font-mono-data rounded-full bg-[#E6F2F4] px-3 py-1 text-[11px] font-semibold text-[#0F4C5C]">
              Pre-Screening Guidance Only
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {result.disease_probabilities.map((d, idx) => {
              const barColor =
                d.severity === 'high'
                  ? 'bg-[#991B1B]'
                  : d.severity === 'moderate'
                    ? 'bg-[#B45309]'
                    : 'bg-[#166534]';
              const badgeColor =
                d.severity === 'high'
                  ? 'bg-[#FEF2F2] text-[#991B1B]'
                  : d.severity === 'moderate'
                    ? 'bg-[#FFFBEB] text-[#B45309]'
                    : 'bg-[#ECFDF3] text-[#166534]';
              return (
                <div
                  key={d.condition}
                  className={`rounded-xl border p-3.5 ${
                    idx === 0 ? 'border-[#0F4C5C]/40 bg-[#FAF9F5]' : 'border-[#E2DCD0] bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#142126]">
                      {idx === 0 ? '★ ' : ''}
                      {d.condition}
                    </span>
                    <span className={`font-mono-data rounded-full px-2 py-0.5 text-xs font-bold ${badgeColor}`}>
                      {Math.round(d.probability * 100)}%
                    </span>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#EFECE3]">
                    <div
                      className={`h-full rounded-full ${barColor}`}
                      style={{ width: `${Math.round(d.probability * 100)}%` }}
                    />
                  </div>
                  <p className="mt-2 text-[11px] leading-snug text-[#52626A]">
                    <strong className="text-[#142126]">Suggested Doctor Test:</strong>{' '}
                    {d.suggestedDoctorTest}
                  </p>
                </div>
              );
            })}
          </div>

          {/* Explainable "Why the Model Predicted This" Reasoning Box */}
          {result.prediction_reasoning && result.prediction_reasoning.length > 0 && (
            <div className="mt-4 rounded-xl border border-[#0F4C5C]/25 bg-[#E6F2F4]/60 p-4">
              <div className="mb-1.5 text-xs font-bold uppercase tracking-wide text-[#0F4C5C]">
                Why MukhaRaksha Predicted This (Explainable Report for Camp Doctor)
              </div>
              <ul className="space-y-1.5 text-xs leading-relaxed text-[#142126]">
                {result.prediction_reasoning.map((reason, rIdx) => (
                  <li key={rIdx} className="flex items-start gap-2">
                    <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[#0F4C5C]" />
                    <span>{reason}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
        )
      )}

      {/* 14-Day Watchful-Waiting Persistence Tracker (Device-Only LocalStorage) */}
      <div className="clinical-card p-5">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h3 className="flex items-center gap-2 text-base font-semibold text-[#142126]">
              <BookmarkCheck className="h-4 w-4 text-[#0F4C5C]" />
              14-Day &ldquo;Watchful Waiting&rdquo; Local Persistence Tracker
            </h3>
            <p className="mt-0.5 text-xs text-[#52626A]">
              Benign mouth ulcers heal within 7–14 days; precancerous patches persist. Save an
              anonymized Day-1 baseline on <strong>this device only</strong> to compare side-by-side
              in 14 days.
            </p>
          </div>
          <button
            type="button"
            onClick={handleSave14DayBaseline}
            disabled={savedNow}
            className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-[#0F4C5C] bg-[#E6F2F4] px-4 py-2 text-xs font-semibold text-[#0F4C5C] transition hover:bg-[#0F4C5C] hover:text-white disabled:opacity-60"
          >
            <CheckCircle2 className="h-4 w-4" />
            {savedNow ? 'Saved Locally on Device' : 'Save Day-1 Local Baseline'}
          </button>
        </div>

        {baselines.length > 0 && (
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            {baselines.slice(0, 3).map((b) => (
              <div
                key={b.id}
                className="flex items-center gap-3 rounded-xl border border-[#E2DCD0] bg-[#FAF9F5] p-2.5"
              >
                <img
                  src={b.thumbnailB64}
                  alt="Saved baseline crop"
                  className="h-12 w-12 rounded-lg object-cover"
                />
                <div className="min-w-0">
                  <div className="font-mono-data text-xs font-semibold text-[#142126]">
                    {b.id} • {b.riskTier} ({Math.round(b.fusedScore * 100)}%)
                  </div>
                  <div className="truncate text-[11px] text-[#52626A]">{b.oralSite}</div>
                  <div className="text-[10px] text-[#52626A]">
                    Saved {new Date(b.savedAtIso).toLocaleDateString()}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Footer Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="rounded-xl border border-[#E2DCD0] bg-white px-5 py-2.5 text-sm font-semibold text-[#52626A] hover:bg-[#FAF9F5]"
        >
          ← {t.prevStep}
        </button>

        <div className="flex flex-wrap items-center gap-2.5">
          {ashaMode && onLogAshaCase && (
            <button
              type="button"
              disabled={ashaLogged}
              onClick={onLogAshaCase}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#0F4C5C] bg-white px-4 py-2.5 text-sm font-semibold text-[#0F4C5C] hover:bg-[#E6F2F4] disabled:opacity-50"
            >
              <Info className="h-4 w-4" />
              {ashaLogged ? 'Logged to ASHA Camp Queue' : 'Save to ASHA Camp Queue'}
            </button>
          )}
          <button
            type="button"
            onClick={onNext}
            className="rounded-xl bg-[#0F4C5C] px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0B3A47]"
          >
            Find Free PHC & Export Referral Card →
          </button>
        </div>
      </div>
    </div>
  );
}
