'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  CalendarPlus,
  ExternalLink,
  FileDown,
  MapPin,
  Navigation,
  QrCode,
  Share2,
} from 'lucide-react';
import type { CopyBundle } from '@/lib/i18n';
import type { SurveyInput, TriageResult } from '@/lib/privacy';
import {
  buildTriageQrPayload,
  downloadAnonymizedReferralPdf,
  downloadFollowUpIcs,
  generateTriageQrDataUrl,
} from '@/lib/referral';

interface ClinicItem {
  id: string;
  name: string;
  type: string;
  lat: number;
  lng: number;
  address: string;
  free_or_govt: boolean;
  distance_km: number;
}

interface Step4Props {
  t: CopyBundle;
  apiBase: string;
  result: TriageResult | null;
  survey: SurveyInput;
  trismusRatio: number | null;
  caseId: string;
  onBack: () => void;
  onNext: () => void;
  onGoToCapture?: () => void;
}

const FALLBACK_CLINICS: ClinicItem[] = [
  {
    id: 'fb-1',
    name: 'BBMP Primary Health Centre (PHC) — Rajarajeshwari Nagar',
    type: 'Government PHC',
    lat: 12.9225,
    lng: 77.5174,
    address: 'Ideal Homes Township, RR Nagar, Bengaluru',
    free_or_govt: true,
    distance_km: 0.9,
  },
  {
    id: 'fb-2',
    name: 'Rajarajeshwari Dental College & Hospital (Oral Medicine)',
    type: 'Dental College',
    lat: 12.9056,
    lng: 77.4987,
    address: 'Ramohalli Cross, Mysore Rd, Bengaluru',
    free_or_govt: true,
    distance_km: 2.8,
  },
  {
    id: 'fb-3',
    name: 'Government Dental College & Research Institute (GDCRI)',
    type: 'Govt Dental College',
    lat: 12.9635,
    lng: 77.5738,
    address: 'Victoria Hospital Campus, Fort, Bengaluru',
    free_or_govt: true,
    distance_km: 7.4,
  },
  {
    id: 'fb-4',
    name: 'Kidwai Memorial Institute of Oncology (Regional Cancer Centre)',
    type: 'Govt Oncology / ENT',
    lat: 12.9372,
    lng: 77.5962,
    address: 'Dr. M.H. Marigowda Rd, Bengaluru',
    free_or_govt: true,
    distance_km: 8.6,
  },
];

export default function Step4Referral({
  t,
  apiBase,
  result,
  survey,
  trismusRatio,
  caseId,
  onBack,
  onNext,
  onGoToCapture,
}: Step4Props) {
  const [coords, setCoords] = useState<{ lat: number; lng: number }>({
    lat: 12.9225,
    lng: 77.5174,
  });
  const [clinics, setClinics] = useState<ClinicItem[]>(FALLBACK_CLINICS);
  const [sourceLabel, setSourceLabel] = useState('Verified Public Health Directory');
  const [loadingMap, setLoadingMap] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const qrPayload = useMemo(
    () => (result ? buildTriageQrPayload(result, survey, caseId, trismusRatio) : null),
    [result, survey, caseId, trismusRatio]
  );

  useEffect(() => {
    if (!qrPayload) {
      setQrDataUrl(null);
      return;
    }
    void generateTriageQrDataUrl(qrPayload).then(setQrDataUrl);
  }, [qrPayload]);

  async function loadClinics(lat: number, lng: number) {
    setLoadingMap(true);
    try {
      const resp = await fetch(
        `${apiBase}/api/nearby-clinics?lat=${lat}&lng=${lng}&radius_m=9000`
      );
      if (resp.ok) {
        const data = await resp.json();
        if (Array.isArray(data.clinics) && data.clinics.length > 0) {
          setClinics(data.clinics);
          setSourceLabel(
            data.source === 'openstreetmap_overpass'
              ? 'Live OpenStreetMap Overpass API'
              : 'Verified Public Health Directory'
          );
          return;
        }
      }
    } catch {
      // Offline / fallback cleanly handled
    } finally {
      setLoadingMap(false);
    }
  }

  useEffect(() => {
    void loadClinics(coords.lat, coords.lng);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function locateUser() {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setCoords({ lat, lng });
        void loadClinics(lat, lng);
      },
      () => {
        // Keep Bengaluru default gracefully
      }
    );
  }

  async function handleDownloadPdf() {
    if (!result) return;
    setDownloadingPdf(true);
    try {
      await downloadAnonymizedReferralPdf(result, survey, caseId, trismusRatio);
    } finally {
      setDownloadingPdf(false);
    }
  }

  const bbox = `${(coords.lng - 0.045).toFixed(4)},${(coords.lat - 0.035).toFixed(4)},${(
    coords.lng + 0.045
  ).toFixed(4)},${(coords.lat + 0.035).toFixed(4)}`;

  const whatsappText = encodeURIComponent(
    result
      ? `MukhaRaksha Anonymized Triage Summary (${caseId})\nRisk Tier: ${result.risk_tier} (${Math.round(
          result.fused_score * 100
        )}%)\nSite: ${survey.oralSite}\nTrismus: ${result.trismus_flag}\nReminder: Please visit a Dental / ENT doctor or Government PHC for confirmatory checkup. Free Quitline: 1800-11-2356.`
      : `MukhaRaksha Oral Pre-Screening Reminder: Visit your nearest Government PHC or Dental College for a free oral checkup. National Tobacco Quitline: 1800-11-2356.`
  );

  const doctorScanHref = qrPayload
    ? `/doctor-scan?payload=${encodeURIComponent(JSON.stringify(qrPayload))}`
    : '/doctor-scan';

  return (
    <div className="space-y-6">
      {/* 1-Click Anonymized Referral + Live eSanjeevani / PHC Doctor QR Card */}
      <div className="clinical-card p-5 sm:p-6">
        <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12">
          <div className="lg:col-span-8">
            <span className="font-mono-data rounded-full bg-[#E6F2F4] px-3 py-1 text-xs font-semibold text-[#0F4C5C]">
              Zero-PII Token: {caseId} • eSanjeevani / NP-NCD QR Ready
            </span>
            <h2 className="mt-2 text-xl font-semibold text-[#142126]">
              Smart Referral Card & Doctor Hand-Off QR Code
            </h2>
            <p className="mt-1 text-sm text-[#52626A]">
              {result
                ? 'Download a 1-page Anonymized Referral PDF containing your standardized lesion crop, Grad-CAM heatmap, trismus ratio, and a scannable zero-PII JSON QR code for instant PHC / eSanjeevani intake.'
                : 'Browse nearby free Government PHCs and Dental Colleges below right away, or complete Step 1 & Step 3 to generate your personalized Anonymized Referral PDF and scannable Doctor QR code.'}
            </p>

            <div className="mt-4 flex flex-wrap gap-2.5">
              {result ? (
                <>
                  <button
                    type="button"
                    disabled={downloadingPdf}
                    onClick={() => void handleDownloadPdf()}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#0F4C5C] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0B3A47] disabled:opacity-50"
                  >
                    <FileDown className="h-4 w-4" />
                    {downloadingPdf ? 'Generating PDF + QR...' : 'Download Referral PDF (with QR)'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadFollowUpIcs(
                        result.risk_tier === 'HIGH' ? 7 : 14,
                        caseId,
                        result.risk_tier
                      )
                    }
                    className="inline-flex items-center gap-2 rounded-xl border border-[#0F4C5C] bg-white px-4 py-2.5 text-sm font-semibold text-[#0F4C5C] transition hover:bg-[#E6F2F4]"
                  >
                    <CalendarPlus className="h-4 w-4" />
                    {result.risk_tier === 'HIGH' ? '7-Day' : '14-Day'} Reminder (.ics)
                  </button>
                </>
              ) : (
                onGoToCapture && (
                  <button
                    type="button"
                    onClick={onGoToCapture}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#0F4C5C] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0B3A47]"
                  >
                    Complete Step 1 Capture to Generate PDF & QR →
                  </button>
                )
              )}
              <a
                href={`https://wa.me/?text=${whatsappText}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-xl border border-[#166534]/40 bg-[#ECFDF3] px-4 py-2.5 text-sm font-semibold text-[#166534] transition hover:bg-[#166534] hover:text-white"
              >
                <Share2 className="h-4 w-4" />
                WhatsApp Self-Share
              </a>
            </div>
          </div>

          {/* Scannable Structured Triage QR Box */}
          <div className="flex flex-col items-center rounded-xl border border-[#0F4C5C]/25 bg-[#FAF9F5] p-4 text-center lg:col-span-4">
            <div className="mb-1.5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F4C5C]">
              <QrCode className="h-4 w-4" />
              Doctor / eSanjeevani QR Hand-Off
            </div>
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt="Structured Zero-PII Triage QR Code for Doctor Hand-Off"
                className="h-36 w-36 rounded-lg border border-[#E2DCD0] bg-white p-1"
              />
            ) : (
              <div className="flex h-36 w-36 items-center justify-center rounded-lg border border-dashed border-[#CBD5D0] bg-white p-3 text-xs text-[#52626A]">
                Run Step 3 Triage to generate scannable QR
              </div>
            )}
            <p className="mt-2 text-[11px] text-[#52626A]">
              Encodes structured zero-PII clinical JSON (age group, tobacco yrs, trismus, risk tier).
            </p>
            <div className="mt-2 flex flex-wrap justify-center gap-1.5">
              {qrDataUrl && (
                <a
                  href={qrDataUrl}
                  download={`MukhaRaksha_QR_${caseId}.png`}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#0F4C5C] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0F4C5C] transition hover:bg-[#E6F2F4]"
                >
                  <FileDown className="h-3 w-3" />
                  Save QR (.png)
                </a>
              )}
              <Link
                href={doctorScanHref}
                className="inline-flex items-center gap-1 rounded-lg bg-[#E6F2F4] px-2.5 py-1.5 text-xs font-semibold text-[#0F4C5C] transition hover:bg-[#0F4C5C] hover:text-white"
              >
                Doctor QR Upload / Scan <ExternalLink className="h-3 w-3" />
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Real Nearest PHC / Dental / ENT Map + Directory */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="clinical-card overflow-hidden lg:col-span-6">
          <div className="flex items-center justify-between border-b border-[#E2DCD0] px-4 py-3">
            <div>
              <h3 className="text-sm font-semibold text-[#142126]">
                OpenStreetMap Free Clinic Locator
              </h3>
              <p className="text-[11px] text-[#52626A]">{sourceLabel}</p>
            </div>
            <button
              type="button"
              onClick={locateUser}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#0F4C5C]/30 bg-[#E6F2F4] px-3 py-1.5 text-xs font-semibold text-[#0F4C5C] hover:bg-[#0F4C5C] hover:text-white"
            >
              <Navigation className="h-3.5 w-3.5" />
              Use My GPS
            </button>
          </div>
          <iframe
            title="Nearest PHC and Dental Clinics OpenStreetMap"
            src={`https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${coords.lat},${coords.lng}`}
            className="h-80 w-full border-0"
            loading="lazy"
          />
        </div>

        <div className="clinical-card p-5 lg:col-span-6">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-base font-semibold text-[#142126]">
              Nearest Government PHCs, Dental Colleges & ENT Centers
            </h3>
            {loadingMap && <span className="text-xs text-[#52626A]">Updating...</span>}
          </div>

          <div className="max-h-72 space-y-2.5 overflow-y-auto pr-1">
            {clinics.map((c) => (
              <div
                key={c.id}
                className="flex items-start justify-between gap-3 rounded-xl border border-[#E2DCD0] bg-[#FAF9F5] p-3.5"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-sm font-semibold text-[#142126]">{c.name}</span>
                    {c.free_or_govt && (
                      <span className="rounded-full bg-[#ECFDF3] px-2 py-0.5 text-[10px] font-bold text-[#166534]">
                        FREE / GOVT
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-[#52626A]">
                    {c.type} • {c.address}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <span className="font-mono-data inline-flex items-center gap-1 text-xs font-semibold text-[#0F4C5C]">
                    <MapPin className="h-3.5 w-3.5" />
                    {c.distance_km} km
                  </span>
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${c.lat},${c.lng}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0F4C5C] underline"
                  >
                    Directions <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Footer Nav */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="rounded-xl border border-[#E2DCD0] bg-white px-5 py-2.5 text-sm font-semibold text-[#52626A] hover:bg-[#FAF9F5]"
        >
          ← {t.prevStep}
        </button>
        <button
          type="button"
          onClick={onNext}
          className="rounded-xl bg-[#0F4C5C] px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0B3A47]"
        >
          Step 5: Smokeless Tobacco Quit Coach →
        </button>
      </div>
    </div>
  );
}
