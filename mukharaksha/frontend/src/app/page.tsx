'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ShieldCheck,
  Users,
  User,
  Download,
  FileDown,
  Trash2,
  AlertCircle,
  Wifi,
  WifiOff,
  CheckCircle2,
  Volume2,
  VolumeX,
  QrCode,
} from 'lucide-react';
import { speakText, stopSpeech, TRANSLATIONS, type Lang } from '@/lib/i18n';
import {
  computeDiseaseProbabilities,
  runOfflineEdgeAnalysis,
  type SurveyInput,
  type TriageResult,
} from '@/lib/privacy';
import {
  addAshaCase,
  clearAshaCases,
  computeCampTally,
  getAshaCases,
  type AshaCaseRecord,
} from '@/lib/storage';
import { exportAshaCampCsv, exportAshaCampPdf } from '@/lib/referral';
import Step1Capture from '@/components/Step1Capture';
import Step2Trismus from '@/components/Step2Trismus';
import Step3Analysis from '@/components/Step3Analysis';
import Step4Referral from '@/components/Step4Referral';
import Step5QuitCoach from '@/components/Step5QuitCoach';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000';

const INITIAL_SURVEY: SurveyInput = {
  age: 34,
  tobaccoYrs: 4,
  ulcer14d: false,
  spicyBurn: false,
  mouthOpenDifficulty: false,
  oralSite: 'Right Buccal Mucosa (Inner Cheek)',
};

export default function HomePage() {
  const [lang, setLang] = useState<Lang>('en');
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [ashaMode, setAshaMode] = useState(true); // Primary mode: ASHA Workers & Medical Students Village Camp
  const [consented, setConsented] = useState(false);
  const [consentChecked, setConsentChecked] = useState(false);
  const [step, setStep] = useState<number>(0);

  const [survey, setSurvey] = useState<SurveyInput>(INITIAL_SURVEY);
  const [blurredPreview, setBlurredPreview] = useState<string | null>(null);
  const [blurredBlob, setBlurredBlob] = useState<Blob | null>(null);
  const [qualityMeta, setQualityMeta] = useState<{ blurScore: number; brightness: number } | null>(
    null
  );
  const [trismusRatio, setTrismusRatio] = useState<number | null>(null);

  const [analyzing, setAnalyzing] = useState(false);
  const [result, setResult] = useState<TriageResult | null>(null);
  const [backendOnline, setBackendOnline] = useState<boolean>(false);

  const [ashaCases, setAshaCases] = useState<AshaCaseRecord[]>([]);
  const [ashaLogged, setAshaLogged] = useState(false);
  const [caseId, setCaseId] = useState<string>('CAMP-001');

  const t = TRANSLATIONS[lang];
  const campTally = computeCampTally(ashaCases);

  useEffect(() => {
    setAshaCases(getAshaCases());
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
    fetch(`${API_BASE}/api/health`)
      .then((r) => setBackendOnline(r.ok))
      .catch(() => setBackendOnline(false));
  }, []);

  // Full Hands-Free Voice Guidance triggered automatically on step transitions
  useEffect(() => {
    if (!consented || !voiceEnabled) return;
    if (step === 0) {
      speakText(t.voice.step1Camera, lang, false, voiceEnabled);
    } else if (step === 1) {
      speakText(t.voice.step2Trismus, lang, false, voiceEnabled);
    } else if (step === 3) {
      speakText(t.voice.step4Referral, lang, false, voiceEnabled);
    }
  }, [step, consented, voiceEnabled, lang, t.voice]);

  function toggleVoice() {
    setVoiceEnabled((prev) => {
      if (prev) stopSpeech();
      return !prev;
    });
  }

  async function runTriageAnalysis() {
    if (!blurredPreview) return;
    setStep(2);
    setAnalyzing(true);
    setAshaLogged(false);
    const nextNum = String(ashaCases.length + 1).padStart(3, '0');
    setCaseId(ashaMode ? `CAMP-${nextNum}` : `MR-2026-${nextNum}`);

    try {
      if (blurredBlob) {
        const form = new FormData();
        form.append('image', blurredBlob, 'oral_roi_blurred.jpg');
        form.append('age', String(survey.age));
        form.append('tobacco_yrs', String(survey.tobaccoYrs));
        form.append('ulcer_14d', String(survey.ulcer14d));
        form.append('spicy_burn', String(survey.spicyBurn));
        form.append('mouth_open_difficulty', String(survey.mouthOpenDifficulty));
        form.append('oral_site', survey.oralSite);
        if (trismusRatio !== null) {
          form.append('trismus_ratio', String(trismusRatio));
        }

        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 5000);
        const resp = await fetch(`${API_BASE}/api/predict-oral-risk`, {
          method: 'POST',
          body: form,
          signal: controller.signal,
        });
        clearTimeout(timeout);

        if (resp.ok) {
          const data = await resp.json();
          setBackendOnline(true);
          setResult({
            ...data,
            ran_offline_edge: false,
            disease_probabilities:
              data.disease_probabilities ||
              computeDiseaseProbabilities(data.cnn_prob, survey, data.trismus_risk),
          });
          setAnalyzing(false);
          return;
        }
      }
    } catch {
      setBackendOnline(false);
    }

    const edgeResult = await runOfflineEdgeAnalysis(blurredPreview, survey, trismusRatio);
    setResult(edgeResult);
    setAnalyzing(false);
  }

  function handleLogAshaCase() {
    if (!result || result.risk_tier === 'INVALID_IMAGE') return;
    const updated = addAshaCase({
      age: survey.age,
      tobaccoYrs: survey.tobaccoYrs,
      oralSite: survey.oralSite,
      trismusFlag: result.trismus_flag,
      riskTier: result.risk_tier,
      fusedScore: result.fused_score,
    });
    setAshaCases(updated);
    setAshaLogged(true);
  }

  function handleRestart() {
    setSurvey(INITIAL_SURVEY);
    setBlurredPreview(null);
    setBlurredBlob(null);
    setQualityMeta(null);
    setTrismusRatio(null);
    setResult(null);
    setAshaLogged(false);
    setStep(0);
  }

  return (
    <div className="min-h-screen pb-14">
      {/* Persistent Clinical Disclaimer Strip */}
      <div className="bg-[#142126] px-4 py-2 text-center text-xs font-medium text-[#E6F2F4]">
        <span className="inline-flex items-center gap-1.5">
          <AlertCircle className="h-3.5 w-3.5 shrink-0 text-amber-400" />
          {t.disclaimerBanner}
        </span>
      </div>

      {/* Main Header */}
      <header className="sticky top-0 z-30 border-b border-[#E2DCD0] bg-[#F6F4EE]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F4C5C] text-white shadow-xs">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold leading-tight text-[#142126]">{t.appName}</h1>
              <p className="text-xs text-[#52626A]">{t.tagline}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Engine Status Pill */}
            <span
              className={`font-mono-data inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold ${
                backendOnline
                  ? 'bg-[#ECFDF3] text-[#166534]'
                  : 'bg-[#E6F2F4] text-[#0F4C5C]'
              }`}
            >
              {backendOnline ? (
                <>
                  <Wifi className="h-3.5 w-3.5" /> FastAPI + OpenCV Live
                </>
              ) : (
                <>
                  <WifiOff className="h-3.5 w-3.5" /> {t.offlineReady}
                </>
              )}
            </span>

            {/* Persistent Hands-Free Voice Toggle */}
            <button
              type="button"
              onClick={toggleVoice}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                voiceEnabled
                  ? 'border-[#166534]/35 bg-[#ECFDF3] text-[#166534]'
                  : 'border-[#E2DCD0] bg-white text-[#52626A]'
              }`}
            >
              {voiceEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
              {voiceEnabled ? t.voiceOn : t.voiceMuted}
            </button>

            {/* ASHA / Camp Mode Toggle */}
            <button
              type="button"
              onClick={() => setAshaMode((m) => !m)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                ashaMode
                  ? 'border-[#0F4C5C] bg-[#0F4C5C] text-white'
                  : 'border-[#E2DCD0] bg-white text-[#142126] hover:border-[#0F4C5C]'
              }`}
            >
              {ashaMode ? <Users className="h-3.5 w-3.5" /> : <User className="h-3.5 w-3.5" />}
              {ashaMode ? t.ashaMode : t.selfMode}
            </button>

            {/* Doctor QR Scan Route Shortcut */}
            <Link
              href="/doctor-scan"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E2DCD0] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F4C5C] transition hover:border-[#0F4C5C] hover:bg-[#E6F2F4]"
            >
              <QrCode className="h-3.5 w-3.5" />
              Doctor QR View
            </Link>

            {/* Vernacular Language Switcher */}
            <div className="flex overflow-hidden rounded-full border border-[#E2DCD0] bg-white text-xs font-semibold">
              {(
                [
                  { id: 'en', label: 'EN' },
                  { id: 'kn', label: 'ಕನ್ನಡ' },
                  { id: 'hi', label: 'हिन्दी' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setLang(item.id)}
                  className={`px-2.5 py-1.5 transition ${
                    lang === item.id
                      ? 'bg-[#0F4C5C] text-white'
                      : 'text-[#52626A] hover:bg-[#FAF9F5]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pt-6 sm:px-6">
        {/* Privacy Shield Status Pill */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#166534]/25 bg-[#ECFDF3] px-4 py-2.5 text-xs font-semibold text-[#166534]">
          <span className="inline-flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            {t.privacyBadge}
          </span>
          <span className="font-mono-data text-[11px] opacity-85">
            HackBites 4.0 • Health Theme (I-SHC)
          </span>
        </div>

        {/* Live Anonymized ASHA / Health-Camp Dashboard Tally (Visible whenever ASHA Mode is active) */}
        {ashaMode && (
          <section className="clinical-card mb-6 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-base font-semibold text-[#142126]">
                  <Users className="h-4 w-4 text-[#0F4C5C]" />
                  ASHA / Health-Camp Live Dashboard Tally (Zero-PII Local State)
                </h2>
                <p className="text-xs text-[#52626A]">
                  Ephemeral session tokens (CAMP-001, CAMP-002…) — export aggregated summary for
                  the supervising PHC Medical Officer.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={ashaCases.length === 0}
                  onClick={() => exportAshaCampCsv(ashaCases)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F4C5C] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export CSV
                </button>
                <button
                  type="button"
                  disabled={ashaCases.length === 0}
                  onClick={() => exportAshaCampPdf(ashaCases)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#0F4C5C] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F4C5C] hover:bg-[#E6F2F4] disabled:opacity-40"
                >
                  <FileDown className="h-3.5 w-3.5" />
                  Export Camp PDF
                </button>
                <button
                  type="button"
                  disabled={ashaCases.length === 0}
                  onClick={() => {
                    clearAshaCases();
                    setAshaCases([]);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E2DCD0] bg-white px-3 py-1.5 text-xs font-semibold text-[#991B1B] hover:bg-[#FEF2F2] disabled:opacity-40"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Clear Camp Data
                </button>
              </div>
            </div>

            <div className="mt-3.5 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
              {[
                { label: 'Total Screened', val: campTally.total, cls: 'bg-[#E6F2F4] text-[#0F4C5C]' },
                { label: 'High Risk', val: campTally.high, cls: 'bg-[#FEF2F2] text-[#991B1B]' },
                { label: 'Moderate / OPMD', val: campTally.moderate, cls: 'bg-[#FFFBEB] text-[#B45309]' },
                { label: 'Low Risk', val: campTally.low, cls: 'bg-[#ECFDF3] text-[#166534]' },
                { label: 'Trismus Flagged', val: campTally.trismusFlagged, cls: 'bg-orange-50 text-orange-900' },
              ].map((stat) => (
                <div key={stat.label} className={`rounded-xl p-3 text-center ${stat.cls}`}>
                  <div className="font-mono-data text-2xl font-bold">{stat.val}</div>
                  <div className="text-[11px] font-semibold">{stat.label}</div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Informed Consent Gate */}
        {!consented ? (
          <div className="clinical-card mx-auto max-w-2xl p-6 sm:p-8">
            <div className="mb-4 inline-flex items-center gap-2 rounded-full bg-[#E6F2F4] px-3 py-1 text-xs font-semibold text-[#0F4C5C]">
              <ShieldCheck className="h-4 w-4" />
              Zero-PII Informed Consent
            </div>
            <h2 className="text-2xl font-bold text-[#142126]">{t.consentTitle}</h2>
            <p className="mt-3 text-sm leading-relaxed text-[#52626A]">{t.consentBody}</p>

            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-[#E2DCD0] bg-[#FAF9F5] p-3">
                <div className="font-mono-data text-lg font-bold text-[#0F4C5C]">260M+</div>
                <div className="text-xs text-[#52626A]">Indian tobacco users (MoHFW / GATS)</div>
              </div>
              <div className="rounded-xl border border-[#E2DCD0] bg-[#FAF9F5] p-3">
                <div className="font-mono-data text-lg font-bold text-[#991B1B]">70%–80%</div>
                <div className="text-xs text-[#52626A]">Oral cancers diagnosed late at Stage III/IV</div>
              </div>
              <div className="rounded-xl border border-[#E2DCD0] bg-[#FAF9F5] p-3">
                <div className="font-mono-data text-lg font-bold text-[#166534]">100% Free</div>
                <div className="text-xs text-[#52626A]">Gov PHC routing & 1800-11-2356 Quitline</div>
              </div>
            </div>

            <label className="mt-6 flex cursor-pointer items-start gap-3 rounded-xl border border-[#E2DCD0] bg-[#FAF9F5] p-4">
              <input
                type="checkbox"
                checked={consentChecked}
                onChange={(e) => setConsentChecked(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#0F4C5C]"
              />
              <span className="text-xs font-medium leading-relaxed text-[#142126]">
                {t.consentCheck}
              </span>
            </label>

            <button
              type="button"
              disabled={!consentChecked}
              onClick={() => setConsented(true)}
              className="mt-5 w-full rounded-xl bg-[#0F4C5C] px-6 py-3.5 text-sm font-semibold text-white transition hover:bg-[#0B3A47] disabled:cursor-not-allowed disabled:opacity-40"
            >
              {t.consentStart} →
            </button>
          </div>
        ) : (
          <>
            {/* 5-Step Progress Stepper — All tabs directly clickable for smooth demo navigation */}
            <nav aria-label="Screening steps" className="mb-6">
              <ol className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                {t.steps.map((label, idx) => {
                  const active = step === idx;
                  const done = step > idx;
                  return (
                    <li key={label}>
                      <button
                        type="button"
                        onClick={() => {
                          if (idx === 2 && blurredPreview && !result && !analyzing) {
                            void runTriageAnalysis();
                          } else {
                            setStep(idx);
                          }
                        }}
                        className={`flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${
                          active
                            ? 'border-[#0F4C5C] bg-[#0F4C5C] text-white shadow-xs'
                            : done
                              ? 'border-[#166534]/30 bg-[#ECFDF3] text-[#166534] hover:border-[#166534]'
                              : 'border-[#E2DCD0] bg-white text-[#52626A] hover:border-[#0F4C5C] hover:bg-[#E6F2F4]/50 hover:text-[#0F4C5C]'
                        }`}
                      >
                        {done && <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />}
                        <span className="truncate">{label}</span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </nav>

            {/* Active Step View */}
            {step === 0 && (
              <Step1Capture
                lang={lang}
                t={t}
                survey={survey}
                setSurvey={setSurvey}
                blurredPreview={blurredPreview}
                qualityMeta={qualityMeta}
                onImageReady={(url, blob, blurScore, brightness) => {
                  setBlurredPreview(url);
                  setBlurredBlob(blob);
                  setQualityMeta({ blurScore, brightness });
                  setResult(null); // Clear previous patient's result when a new photo is loaded
                  setAshaLogged(false);
                }}
                onNext={() => setStep(1)}
              />
            )}

            {step === 1 && (
              <Step2Trismus
                lang={lang}
                voiceEnabled={voiceEnabled}
                t={t}
                trismusRatio={trismusRatio}
                setTrismusRatio={setTrismusRatio}
                onBack={() => setStep(0)}
                onNext={() => void runTriageAnalysis()}
              />
            )}

            {step === 2 && (
              <Step3Analysis
                lang={lang}
                voiceEnabled={voiceEnabled}
                t={t}
                loading={analyzing}
                result={result}
                hasImage={Boolean(blurredPreview)}
                onRetry={() => void runTriageAnalysis()}
                onGoToStep1={() => setStep(0)}
                onBack={() => setStep(1)}
                onNext={() => setStep(3)}
                ashaMode={ashaMode}
                ashaLogged={ashaLogged}
                onLogAshaCase={handleLogAshaCase}
              />
            )}

            {step === 3 && (
              <Step4Referral
                t={t}
                apiBase={API_BASE}
                result={result}
                survey={survey}
                trismusRatio={trismusRatio}
                caseId={caseId}
                onBack={() => setStep(2)}
                onNext={() => setStep(4)}
                onGoToCapture={() => setStep(0)}
              />
            )}

            {step === 4 && (
              <Step5QuitCoach
                lang={lang}
                voiceEnabled={voiceEnabled}
                t={t}
                onBack={() => setStep(result ? 3 : 0)}
                onRestart={handleRestart}
              />
            )}

            {/* ASHA Worker Session Table */}
            {ashaMode && ashaCases.length > 0 && (
              <section className="clinical-card mt-8 p-5">
                <h3 className="mb-3 text-sm font-semibold text-[#142126]">
                  Anonymized Camp Screening Log ({ashaCases.length} recorded)
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#E2DCD0] text-[#52626A]">
                      <tr>
                        <th className="py-2 pr-3">Camp Token</th>
                        <th className="py-2 pr-3">Time</th>
                        <th className="py-2 pr-3">Age / Tobacco</th>
                        <th className="py-2 pr-3">Oral Site</th>
                        <th className="py-2 pr-3">Trismus</th>
                        <th className="py-2">Risk Tier</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFECE3]">
                      {ashaCases.map((c) => (
                        <tr key={c.caseId}>
                          <td className="font-mono-data py-2 pr-3 font-semibold text-[#0F4C5C]">
                            {c.caseId}
                          </td>
                          <td className="py-2 pr-3 text-[#52626A]">{c.timestamp}</td>
                          <td className="py-2 pr-3">
                            {c.age}y / {c.tobaccoYrs}y
                          </td>
                          <td className="py-2 pr-3">{c.oralSite}</td>
                          <td className="py-2 pr-3">
                            {c.trismusFlagged ? (
                              <span className="rounded bg-orange-100 px-1.5 py-0.5 font-semibold text-orange-900">
                                Flagged
                              </span>
                            ) : (
                              'Normal'
                            )}
                          </td>
                          <td className="py-2 font-semibold">{c.riskTier}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
