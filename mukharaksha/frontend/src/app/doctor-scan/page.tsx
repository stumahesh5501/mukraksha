'use client';

import React, { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import jsQR from 'jsqr';
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardCopy,
  Printer,
  QrCode,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import type { TriageQrPayload } from '@/lib/referral';

function DoctorScanContent() {
  const params = useSearchParams();
  const qrFileRef = useRef<HTMLInputElement | null>(null);
  const [rawInput, setRawInput] = useState('');
  const [parsed, setParsed] = useState<TriageQrPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);

  async function handleQrImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setUploadStatus('Scanning uploaded QR code image...');

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(imageData.data, imageData.width, imageData.height);
        if (!code || !code.data) {
          setUploadStatus(null);
          setError(
            'No readable QR code found in this image. Please upload a clear MukhaRaksha QR PNG or screenshot of the Referral PDF QR box.'
          );
          return;
        }
        setRawInput(code.data);
        try {
          const obj = JSON.parse(code.data);
          setParsed(obj);
          setUploadStatus(`QR decoded successfully from "${file.name}"!`);
          setError(null);
        } catch {
          setUploadStatus(null);
          setError('QR code was scanned, but it is not a MukhaRaksha JSON triage payload.');
        }
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
    e.target.value = ''; // Allow re-uploading another QR image immediately
  }

  useEffect(() => {
    const encoded = params.get('payload');
    if (encoded) {
      try {
        const jsonStr = decodeURIComponent(encoded);
        setRawInput(jsonStr);
        setParsed(JSON.parse(jsonStr));
        setError(null);
      } catch {
        setError('Could not decode QR payload from URL.');
      }
    }
  }, [params]);

  function handleDecode() {
    try {
      const obj = JSON.parse(rawInput);
      setParsed(obj);
      setError(null);
    } catch {
      setError('Invalid JSON payload. Paste the exact JSON scanned from a MukhaRaksha QR code.');
      setParsed(null);
    }
  }

  function handleCopyIntake() {
    if (!parsed) return;
    const summary = [
      `[MukhaRaksha NP-NCD / eSanjeevani Pre-Screening Intake]`,
      `Case Token: ${parsed.case_id} | Date: ${parsed.timestamp}`,
      `Risk Tier: ${parsed.risk_tier} (Fused: ${Math.round(parsed.fused_score * 100)}%, Confidence: ${Math.round(parsed.confidence * 100)}%)`,
      `Demographics: Age Group ${parsed.age_group} | Smokeless Tobacco/Bidi: ${parsed.tobacco_years} yrs`,
      `Symptoms: Ulcer >14d=${parsed.ulcer_14d ? 'YES' : 'No'}, Spicy Burn=${parsed.spicy_burn ? 'YES' : 'No'}, Jaw Stiffness=${parsed.trismus_difficulty ? 'YES' : 'No'}`,
      `Trismus: ${parsed.trismus_flag}${parsed.trismus_ratio ? ` (Ratio ${parsed.trismus_ratio})` : ''}`,
      `Marked Site: ${parsed.oral_site} | Visual CNN Prob: ${Math.round(parsed.cnn_prob * 100)}%`,
      `Note: ${parsed.disclaimer}`,
    ].join('\n');
    navigator.clipboard?.writeText(summary);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="min-h-screen bg-[#F6F4EE] px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-xl border border-[#E2DCD0] bg-white px-4 py-2 text-xs font-semibold text-[#0F4C5C] hover:bg-[#E6F2F4]"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to MukhaRaksha Screener
          </Link>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ECFDF3] px-3 py-1 text-xs font-semibold text-[#166534]">
            <ShieldCheck className="h-3.5 w-3.5" />
            Zero-PII NP-NCD / eSanjeevani Doctor Hand-Off View
          </span>
        </div>

        <div className="clinical-card p-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F4C5C] text-white">
              <QrCode className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-[#142126]">
                PHC / eSanjeevani Doctor QR Intake Decoder
              </h1>
              <p className="text-xs text-[#52626A]">
                Scan any MukhaRaksha Referral PDF QR code (or paste its JSON payload below) for
                instant structured clinical intake without cloud patient databases.
              </p>
            </div>
          </div>

          {/* Upload QR Code Image Box */}
          <div className="mt-5 rounded-xl border-2 border-dashed border-[#0F4C5C]/35 bg-[#E6F2F4]/40 p-4">
            <input
              ref={qrFileRef}
              type="file"
              accept="image/*"
              onChange={(e) => void handleQrImageUpload(e)}
              className="hidden"
            />
            <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <div className="text-sm font-semibold text-[#142126]">
                  Upload Generated Referral QR Image (.png / .jpg / Screenshot)
                </div>
                <p className="text-xs text-[#52626A]">
                  Decodes the zero-PII MukhaRaksha QR code 100% locally in the browser and fills
                  the doctor’s structured intake report instantly.
                </p>
              </div>
              <button
                type="button"
                onClick={() => qrFileRef.current?.click()}
                className="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-xl bg-[#0F4C5C] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#0B3A47]"
              >
                <Upload className="h-4 w-4" />
                Upload QR Code Image
              </button>
            </div>
            {uploadStatus && (
              <p className="mt-2 text-xs font-semibold text-[#166534]">{uploadStatus}</p>
            )}
          </div>

          <div className="mt-4">
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#52626A]">
              Or Paste Scanned QR JSON Payload Directly
            </label>
            <textarea
              rows={4}
              value={rawInput}
              onChange={(e) => setRawInput(e.target.value)}
              placeholder='{"version":"1.0","case_id":"CAMP-001","risk_tier":"HIGH",...}'
              className="font-mono-data w-full rounded-xl border border-[#E2DCD0] bg-[#FAF9F5] p-3 text-xs text-[#142126] focus:border-[#0F4C5C] focus:outline-none"
            />
            <div className="mt-2.5 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleDecode}
                className="rounded-xl bg-[#0F4C5C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B3A47]"
              >
                Decode Structured Intake
              </button>
              {parsed && (
                <>
                  <button
                    type="button"
                    onClick={handleCopyIntake}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#0F4C5C] bg-white px-4 py-2 text-xs font-semibold text-[#0F4C5C] hover:bg-[#E6F2F4]"
                  >
                    {copied ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" /> Copied for eSanjeevani
                      </>
                    ) : (
                      <>
                        <ClipboardCopy className="h-3.5 w-3.5" /> Copy for eSanjeevani / NP-NCD
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2DCD0] bg-white px-4 py-2 text-xs font-semibold text-[#52626A] hover:bg-[#FAF9F5]"
                  >
                    <Printer className="h-3.5 w-3.5" /> Print Intake Sheet
                  </button>
                </>
              )}
            </div>
            {error && <p className="mt-2 text-xs font-semibold text-[#991B1B]">{error}</p>}
          </div>
        </div>

        {parsed && (
          <div className="clinical-card p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#E2DCD0] pb-4">
              <div>
                <span className="font-mono-data text-xs font-semibold text-[#0F4C5C]">
                  TOKEN: {parsed.case_id} • DATE: {parsed.timestamp} • v{parsed.version}
                </span>
                <h2 className="mt-1 text-xl font-bold text-[#142126]">
                  Structured Pre-Screening Intake Summary
                </h2>
              </div>
              <span
                className={`rounded-full px-4 py-1.5 text-xs font-bold text-white ${
                  parsed.risk_tier === 'HIGH'
                    ? 'bg-[#991B1B]'
                    : parsed.risk_tier === 'MODERATE'
                      ? 'bg-[#B45309]'
                      : parsed.risk_tier === 'LOW'
                        ? 'bg-[#166534]'
                        : 'bg-slate-700'
                }`}
              >
                {parsed.risk_tier} RISK ({Math.round(parsed.fused_score * 100)}%)
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {[
                { label: 'Age Group', value: `${parsed.age_group} years` },
                { label: 'Smokeless Tobacco / Bidi', value: `${parsed.tobacco_years} years` },
                { label: 'Anatomical Site', value: parsed.oral_site },
                { label: 'Ulcer > 14 Days', value: parsed.ulcer_14d ? 'YES (Red Flag)' : 'No' },
                { label: 'Spicy Food Burning', value: parsed.spicy_burn ? 'YES' : 'No' },
                { label: 'Self-Reported Jaw Stiffness', value: parsed.trismus_difficulty ? 'YES' : 'No' },
                {
                  label: 'MediaPipe Trismus Ratio',
                  value: parsed.trismus_ratio !== null ? String(parsed.trismus_ratio) : 'Not Measured',
                },
                { label: 'Trismus Flag', value: parsed.trismus_flag },
                {
                  label: 'Visual CNN / Confidence',
                  value: `${Math.round(parsed.cnn_prob * 100)}% / ${Math.round(parsed.confidence * 100)}%`,
                },
              ].map((field) => (
                <div
                  key={field.label}
                  className="rounded-xl border border-[#E2DCD0] bg-[#FAF9F5] p-3.5"
                >
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-[#52626A]">
                    {field.label}
                  </div>
                  <div className="mt-1 text-sm font-semibold text-[#142126]">{field.value}</div>
                </div>
              ))}
            </div>

            {parsed.top_conditions && parsed.top_conditions.length > 0 && (
              <div className="mt-4 rounded-xl border border-[#0F4C5C]/25 bg-[#E6F2F4]/60 p-4">
                <div className="text-xs font-bold uppercase tracking-wide text-[#0F4C5C]">
                  Predicted Disease Probabilities & Why Flagged
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {parsed.top_conditions.map((tc) => (
                    <span
                      key={tc.condition}
                      className="font-mono-data rounded-full bg-white px-3 py-1 text-xs font-bold text-[#142126] shadow-xs"
                    >
                      {tc.condition}: {tc.pct}%
                    </span>
                  ))}
                </div>
                {parsed.why_predicted && (
                  <p className="mt-2 text-xs leading-relaxed text-[#142126]">
                    <strong>Reasoning:</strong> {parsed.why_predicted}
                  </p>
                )}
              </div>
            )}

            <div className="mt-5 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs font-medium text-amber-950">
              <strong>Clinical Disclaimer:</strong> {parsed.disclaimer}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function DoctorScanPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#F6F4EE] text-sm text-[#52626A]">
          Loading Doctor Intake View...
        </div>
      }
    >
      <DoctorScanContent />
    </Suspense>
  );
}
