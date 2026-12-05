'use client';

import React, { useRef, useState } from 'react';
import {
  Camera,
  ShieldCheck,
  Upload,
  Volume2,
  Sparkles,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import {
  applyClientSidePrivacyBlur,
  generateJudgeSampleDataUrl,
  type SurveyInput,
} from '@/lib/privacy';
import { speakText, type CopyBundle, type Lang } from '@/lib/i18n';

interface Step1Props {
  lang: Lang;
  t: CopyBundle;
  survey: SurveyInput;
  setSurvey: React.Dispatch<React.SetStateAction<SurveyInput>>;
  blurredPreview: string | null;
  onImageReady: (blurredDataUrl: string, blob: Blob, blurScore: number, brightness: number) => void;
  qualityMeta: { blurScore: number; brightness: number } | null;
  onNext: () => void;
}

const ORAL_SITES = [
  { id: 'Left Buccal Mucosa (Inner Cheek)', label: 'Left Cheek', cx: 52, cy: 100 },
  { id: 'Right Buccal Mucosa (Inner Cheek)', label: 'Right Cheek', cx: 188, cy: 100 },
  { id: 'Lateral / Dorsal Tongue', label: 'Tongue', cx: 120, cy: 112 },
  { id: 'Hard / Soft Palate (Roof)', label: 'Palate', cx: 120, cy: 52 },
  { id: 'Floor of Mouth (Under Tongue)', label: 'Floor', cx: 120, cy: 152 },
  { id: 'Upper / Lower Lip', label: 'Lip', cx: 120, cy: 182 },
];

export default function Step1Capture({
  lang,
  t,
  survey,
  setSurvey,
  blurredPreview,
  onImageReady,
  qualityMeta,
  onNext,
}: Step1Props) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [processing, setProcessing] = useState(false);
  const [blurOuterFace, setBlurOuterFace] = useState(false);
  const [rawSourceUrl, setRawSourceUrl] = useState<string | null>(null);
  const [ageInput, setAgeInput] = useState<string>(String(survey.age));
  const [tobaccoInput, setTobaccoInput] = useState<string>(String(survey.tobaccoYrs));

  React.useEffect(() => {
    setAgeInput(String(survey.age));
  }, [survey.age]);

  React.useEffect(() => {
    setTobaccoInput(String(survey.tobaccoYrs));
  }, [survey.tobaccoYrs]);

  async function handleFileDataUrl(dataUrl: string, blurOverride?: boolean) {
    setRawSourceUrl(dataUrl);
    setProcessing(true);
    try {
      const useBlur = blurOverride !== undefined ? blurOverride : blurOuterFace;
      const res = await applyClientSidePrivacyBlur(dataUrl, useBlur);
      onImageReady(res.blurredDataUrl, res.blob, res.blurScore, res.brightness);
    } finally {
      setProcessing(false);
    }
  }

  function handleToggleFaceBlur() {
    const next = !blurOuterFace;
    setBlurOuterFace(next);
    if (rawSourceUrl) {
      void handleFileDataUrl(rawSourceUrl, next);
    }
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        void handleFileDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = ''; // Allow re-selecting the same file after a reset
  }

  function handleJudgeSample(kind: 'normal' | 'opmd' | 'high_risk') {
    const sampleUrl = generateJudgeSampleDataUrl(kind);
    if (kind === 'normal') {
      setSurvey((s) => ({
        ...s,
        age: 26,
        tobaccoYrs: 0,
        ulcer14d: false,
        spicyBurn: false,
        mouthOpenDifficulty: false,
        oralSite: 'Right Buccal Mucosa (Inner Cheek)',
      }));
    } else if (kind === 'opmd') {
      setSurvey((s) => ({
        ...s,
        age: 41,
        tobaccoYrs: 8,
        ulcer14d: false,
        spicyBurn: true,
        mouthOpenDifficulty: true,
        oralSite: 'Left Buccal Mucosa (Inner Cheek)',
      }));
    } else {
      setSurvey((s) => ({
        ...s,
        age: 52,
        tobaccoYrs: 16,
        ulcer14d: true,
        spicyBurn: true,
        mouthOpenDifficulty: true,
        oralSite: 'Lateral / Dorsal Tongue',
      }));
    }
    void handleFileDataUrl(sampleUrl);
  }

  function speakSurveyPrompt() {
    const text = `${t.surveyTitle}. ${t.qAge}. ${t.qTobaccoYrs}. ${t.qUlcer14d} ${t.qSpicyBurn} ${t.qMouthDiff}`;
    speakText(text, lang);
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left Column: 5-Question Survey + Oral Cavity Location Picker */}
      <div className="clinical-card p-5 sm:p-6 lg:col-span-6">
        <div className="mb-4 flex items-center justify-between gap-2">
          <h2 className="text-xl font-semibold text-[#142126]">{t.surveyTitle}</h2>
          <button
            type="button"
            onClick={speakSurveyPrompt}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#0F4C5C]/25 bg-[#E6F2F4] px-3 py-1.5 text-xs font-semibold text-[#0F4C5C] transition hover:bg-[#0F4C5C] hover:text-white"
          >
            <Volume2 className="h-3.5 w-3.5" />
            {t.speakLabel}
          </button>
        </div>

        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#52626A]">
                1. {t.qAge}
              </span>
              <input
                type="text"
                inputMode="numeric"
                value={ageInput}
                placeholder="e.g. 42"
                onChange={(e) => {
                  const raw = e.target.value.replace(/[^0-9]/g, '').slice(0, 2);
                  setAgeInput(raw);
                  if (raw !== '') {
                    const n = parseInt(raw, 10);
                    if (!Number.isNaN(n)) {
                      setSurvey((s) => ({ ...s, age: n }));
                    }
                  }
                }}
                onBlur={() => {
                  const parsed = parseInt(ageInput, 10);
                  const clamped = Number.isNaN(parsed) ? 30 : Math.min(95, Math.max(14, parsed));
                  setAgeInput(String(clamped));
                  setSurvey((s) => ({ ...s, age: clamped }));
                }}
                className="font-mono-data w-full rounded-lg border border-[#E2DCD0] bg-[#FAF9F5] px-3 py-2 text-sm font-medium text-[#142126] focus:border-[#0F4C5C] focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#52626A]">
                2. {t.qTobaccoYrs}
              </span>
              <input
                type="text"
                inputMode="numeric"
                value={tobaccoInput}
                placeholder="e.g. 8"
                onChange={(e) => {
                  const raw = e.target.value.replace(/[^0-9]/g, '').slice(0, 2);
                  setTobaccoInput(raw);
                  if (raw !== '') {
                    const n = parseInt(raw, 10);
                    if (!Number.isNaN(n)) {
                      setSurvey((s) => ({ ...s, tobaccoYrs: n }));
                    }
                  } else {
                    setSurvey((s) => ({ ...s, tobaccoYrs: 0 }));
                  }
                }}
                onBlur={() => {
                  const parsed = parseInt(tobaccoInput, 10);
                  const clamped = Number.isNaN(parsed) ? 0 : Math.min(60, Math.max(0, parsed));
                  setTobaccoInput(String(clamped));
                  setSurvey((s) => ({ ...s, tobaccoYrs: clamped }));
                }}
                className="font-mono-data w-full rounded-lg border border-[#E2DCD0] bg-[#FAF9F5] px-3 py-2 text-sm font-medium text-[#142126] focus:border-[#0F4C5C] focus:outline-none"
              />
            </label>
          </div>

          {[
            { key: 'ulcer14d' as const, num: 3, label: t.qUlcer14d },
            { key: 'spicyBurn' as const, num: 4, label: t.qSpicyBurn },
            { key: 'mouthOpenDifficulty' as const, num: 5, label: t.qMouthDiff },
          ].map((item) => (
            <div
              key={item.key}
              className="flex flex-col justify-between gap-2 rounded-xl border border-[#E2DCD0] bg-[#FAF9F5] p-3.5 sm:flex-row sm:items-center"
            >
              <span className="text-sm font-medium text-[#142126]">
                {item.num}. {item.label}
              </span>
              <div className="flex shrink-0 gap-2">
                <button
                  type="button"
                  onClick={() => setSurvey((s) => ({ ...s, [item.key]: true }))}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                    survey[item.key]
                      ? 'bg-[#991B1B] text-white'
                      : 'border border-[#E2DCD0] bg-white text-[#52626A] hover:border-[#0F4C5C]'
                  }`}
                >
                  {t.yes}
                </button>
                <button
                  type="button"
                  onClick={() => setSurvey((s) => ({ ...s, [item.key]: false }))}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                    !survey[item.key]
                      ? 'bg-[#0F4C5C] text-white'
                      : 'border border-[#E2DCD0] bg-white text-[#52626A] hover:border-[#0F4C5C]'
                  }`}
                >
                  {t.no}
                </button>
              </div>
            </div>
          ))}

          {/* Interactive Oral Cavity Location Picker */}
          <div className="rounded-xl border border-[#E2DCD0] bg-[#FAF9F5] p-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-[#52626A]">
                {t.oralSiteLabel}
              </span>
              <span className="font-mono-data rounded-full bg-[#E6F2F4] px-2.5 py-0.5 text-[11px] font-semibold text-[#0F4C5C]">
                {survey.oralSite}
              </span>
            </div>
            <div className="flex flex-col items-center gap-3 sm:flex-row">
              <svg
                viewBox="0 0 240 205"
                className="h-40 w-44 shrink-0"
                role="img"
                aria-label="Interactive Oral Cavity Diagram"
              >
                {/* Outer mouth arch */}
                <ellipse
                  cx="120"
                  cy="102"
                  rx="92"
                  ry="82"
                  fill="#F3DCE0"
                  stroke="#B86B77"
                  strokeWidth="3"
                />
                {/* Palate arch */}
                <path
                  d="M 55 82 Q 120 26 185 82"
                  fill="#E8BCC4"
                  stroke="#B86B77"
                  strokeWidth="1.5"
                />
                {/* Tongue */}
                <ellipse
                  cx="120"
                  cy="118"
                  rx="48"
                  ry="32"
                  fill="#D98A95"
                  stroke="#A85563"
                  strokeWidth="2"
                />
                {ORAL_SITES.map((site) => {
                  const active = survey.oralSite === site.id;
                  return (
                    <g
                      key={site.id}
                      onClick={() => setSurvey((s) => ({ ...s, oralSite: site.id }))}
                      className="cursor-pointer"
                    >
                      <circle
                        cx={site.cx}
                        cy={site.cy}
                        r={active ? 15 : 11}
                        fill={active ? '#0F4C5C' : '#FFFFFF'}
                        stroke="#0F4C5C"
                        strokeWidth={active ? 3 : 1.5}
                      />
                      <text
                        x={site.cx}
                        y={site.cy + 3.5}
                        textAnchor="middle"
                        fontSize="8.5"
                        fontWeight="700"
                        fill={active ? '#FFFFFF' : '#0F4C5C'}
                      >
                        {site.label.split(' ')[0]}
                      </text>
                    </g>
                  );
                })}
              </svg>

              <div className="grid w-full grid-cols-2 gap-1.5">
                {ORAL_SITES.map((site) => {
                  const active = survey.oralSite === site.id;
                  return (
                    <button
                      key={site.id}
                      type="button"
                      onClick={() => setSurvey((s) => ({ ...s, oralSite: site.id }))}
                      className={`rounded-lg px-2.5 py-2 text-left text-xs font-medium transition ${
                        active
                          ? 'bg-[#0F4C5C] text-white'
                          : 'border border-[#E2DCD0] bg-white text-[#142126] hover:border-[#0F4C5C]'
                      }`}
                    >
                      {site.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Right Column: Guided Photo Capture + Client-Side Privacy Blur + Judge Samples */}
      <div className="clinical-card flex flex-col justify-between p-5 sm:p-6 lg:col-span-6">
        <div>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-semibold text-[#142126]">
              Guided Oral Capture & Privacy Shield
            </h2>
            <button
              type="button"
              onClick={handleToggleFaceBlur}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition ${
                blurOuterFace
                  ? 'border-[#166534] bg-[#ECFDF3] text-[#166534]'
                  : 'border-[#0F4C5C]/30 bg-[#E6F2F4] text-[#0F4C5C]'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              {blurOuterFace ? 'Outer Face Blur: ON' : 'Full Oral Crop (EXIF Stripped)'}
            </button>
          </div>

          <p className="mb-4 text-sm text-[#52626A]">
            Close-up oral photos stay 100% full-frame for maximum AI accuracy (with EXIF metadata
            stripped). Tap <strong>Outer Face Blur</strong> above if the photo includes the
            patient’s eyes/face.
          </p>

          {/* Preview Frame */}
          <div className="relative mb-4 flex aspect-square max-h-72 w-full items-center justify-center overflow-hidden rounded-xl border-2 border-dashed border-[#CBD5D0] bg-[#FAF9F5]">
            {blurredPreview ? (
              <>
                <img
                  src={blurredPreview}
                  alt="Privacy-protected oral capture preview"
                  className="h-full w-full object-contain"
                />
                <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between rounded-lg bg-[#142126]/85 px-3 py-1.5 text-[11px] text-white backdrop-blur-sm">
                  <span className="inline-flex items-center gap-1 font-semibold text-emerald-300">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    {blurOuterFace ? 'Face Blurred & EXIF Stripped' : 'Full Oral ROI & EXIF Stripped'}
                  </span>
                  {qualityMeta && (
                    <span className="font-mono-data">
                      Sharp: {qualityMeta.blurScore} | Light: {qualityMeta.brightness}
                    </span>
                  )}
                </div>
              </>
            ) : (
              <div className="flex flex-col items-center p-6 text-center">
                <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-[#E6F2F4] text-[#0F4C5C]">
                  <Camera className="h-7 w-7" />
                </div>
                <p className="text-sm font-semibold text-[#142126]">
                  {processing ? 'Applying Privacy Shield...' : 'Capture or Upload Oral Photo'}
                </p>
                <p className="mt-1 text-xs text-[#52626A]">
                  Zero server disk storage — processed in browser RAM
                </p>
              </div>
            )}
          </div>

          {/* Upload / Camera Controls */}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleFileChange}
            className="hidden"
          />
          <div className="mb-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F4C5C] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#0B3A47]"
            >
              <Camera className="h-4 w-4" />
              Take / Upload Oral Photo
            </button>
            <button
              type="button"
              onClick={() => {
                if (fileInputRef.current) {
                  fileInputRef.current.removeAttribute('capture');
                  fileInputRef.current.click();
                  fileInputRef.current.setAttribute('capture', 'environment');
                }
              }}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#0F4C5C] bg-white px-4 py-3 text-sm font-semibold text-[#0F4C5C] transition hover:bg-[#E6F2F4]"
            >
              <Upload className="h-4 w-4" />
              Choose From Gallery
            </button>
          </div>

          {/* Built-In Judge Demo Sample Drawer */}
          <div className="rounded-xl border border-[#E2DCD0] bg-[#FAF9F5] p-3.5">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#0F4C5C]">
              <Sparkles className="h-3.5 w-3.5" />
              Quick Judge Demo Cases (Anonymized Test Samples)
            </div>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => handleJudgeSample('normal')}
                className="rounded-lg border border-[#166534]/30 bg-[#ECFDF3] px-2.5 py-2 text-xs font-semibold text-[#166534] transition hover:bg-[#166534] hover:text-white"
              >
                Sample 1: Normal
              </button>
              <button
                type="button"
                onClick={() => handleJudgeSample('opmd')}
                className="rounded-lg border border-[#B45309]/30 bg-[#FFFBEB] px-2.5 py-2 text-xs font-semibold text-[#B45309] transition hover:bg-[#B45309] hover:text-white"
              >
                Sample 2: OPMD
              </button>
              <button
                type="button"
                onClick={() => handleJudgeSample('high_risk')}
                className="rounded-lg border border-[#991B1B]/30 bg-[#FEF2F2] px-2.5 py-2 text-xs font-semibold text-[#991B1B] transition hover:bg-[#991B1B] hover:text-white"
              >
                Sample 3: High Risk
              </button>
            </div>
          </div>
        </div>

        {/* Live Quality Status + Next Button */}
        <div className="mt-5 flex flex-col gap-3 border-t border-[#E2DCD0] pt-4 sm:flex-row sm:items-center sm:justify-between">
          {qualityMeta ? (
            <div className="flex items-center gap-2 text-xs font-medium text-[#166534]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>Privacy Shield applied & ready for Step 2</span>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-xs text-[#52626A]">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>Upload a photo or pick a sample case to proceed</span>
            </div>
          )}

          <button
            type="button"
            disabled={!blurredPreview}
            onClick={onNext}
            className="rounded-xl bg-[#0F4C5C] px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0B3A47] disabled:cursor-not-allowed disabled:opacity-40"
          >
            {t.nextStep} →
          </button>
        </div>
      </div>
    </div>
  );
}
