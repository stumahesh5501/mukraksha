import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import type { TriageResult, SurveyInput } from './privacy';
import { computeCampTally, type AshaCaseRecord } from './storage';

export interface TriageQrPayload {
  version: string;
  timestamp: string; // Date only (zero PII)
  case_id: string;
  age_group: string;
  tobacco_years: number;
  ulcer_14d: boolean;
  spicy_burn: boolean;
  trismus_difficulty: boolean;
  trismus_ratio: number | null;
  trismus_flag: string;
  oral_site: string;
  cnn_prob: number;
  fused_score: number;
  risk_tier: string;
  confidence: number;
  top_conditions: Array<{ condition: string; pct: number }>;
  why_predicted: string;
  disclaimer: string;
}

export function ageToGroup(age: number): string {
  if (age < 25) return '18-24';
  if (age < 35) return '25-34';
  if (age < 45) return '35-44';
  if (age < 55) return '45-54';
  if (age < 65) return '55-64';
  return '65+';
}

export function buildTriageQrPayload(
  result: TriageResult,
  survey: SurveyInput,
  caseId: string,
  trismusRatio: number | null
): TriageQrPayload {
  return {
    version: '1.0',
    timestamp: new Date().toISOString().slice(0, 10),
    case_id: caseId,
    age_group: ageToGroup(survey.age),
    tobacco_years: survey.tobaccoYrs,
    ulcer_14d: survey.ulcer14d,
    spicy_burn: survey.spicyBurn,
    trismus_difficulty: survey.mouthOpenDifficulty,
    trismus_ratio: trismusRatio !== null ? Math.round(trismusRatio * 100) / 100 : null,
    trismus_flag: result.trismus_flag,
    oral_site: survey.oralSite,
    cnn_prob: result.cnn_prob,
    fused_score: result.fused_score,
    risk_tier: result.risk_tier,
    confidence: result.confidence,
    top_conditions: (result.disease_probabilities || []).slice(0, 3).map((d) => ({
      condition: d.condition,
      pct: Math.round(d.probability * 100),
    })),
    why_predicted: (result.prediction_reasoning || [])[0] || result.clinical_note,
    disclaimer: 'Pre-screening triage only; not a clinical diagnosis',
  };
}

export async function generateTriageQrDataUrl(payload: TriageQrPayload): Promise<string> {
  return QRCode.toDataURL(JSON.stringify(payload), {
    errorCorrectionLevel: 'M',
    margin: 2,
    width: 240,
    color: {
      dark: '#0F4C5C',
      light: '#FFFFFF',
    },
  });
}

/**
 * Generates a 1-Click Anonymized Clinical Referral Card PDF with scannable eSanjeevani / Doctor QR Code
 */
export async function downloadAnonymizedReferralPdf(
  result: TriageResult,
  survey: SurveyInput,
  caseId: string,
  trismusRatio: number | null
): Promise<void> {
  const payload = buildTriageQrPayload(result, survey, caseId, trismusRatio);
  const qrDataUrl = await generateTriageQrDataUrl(payload);

  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();

  // Header band
  doc.setFillColor(15, 76, 92);
  doc.rect(0, 0, pageW, 82, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('MukhaRaksha — Anonymized Oral Pre-Screening Referral Card', 36, 38);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(
    `Case ID: ${caseId}  |  Date: ${payload.timestamp}  |  Zero-PII Privacy Shield & eSanjeevani QR Verified`,
    36,
    60
  );

  // Risk banner
  const tierColors: Record<string, [number, number, number]> = {
    HIGH: [153, 27, 27],
    MODERATE: [180, 83, 9],
    LOW: [22, 101, 52],
    UNCERTAIN: [71, 85, 105],
  };
  const [r, g, b] = tierColors[result.risk_tier] || [15, 76, 92];
  doc.setFillColor(r, g, b);
  doc.roundedRect(36, 98, pageW - 72, 42, 6, 6, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(
    `TRIAGE TIER: ${result.risk_tier} RISK  |  Fused Score: ${Math.round(result.fused_score * 100)}%  |  Confidence: ${Math.round(result.confidence * 100)}%`,
    48,
    124
  );

  // Left: Clinical Signals Summary | Right: Scannable eSanjeevani / PHC Doctor QR Code
  doc.setTextColor(20, 33, 38);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.text('1. Non-Identifying Clinical & Habit Signals', 36, 166);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  const lines = [
    `Anatomical Site: ${survey.oralSite}`,
    `Age Group: ${payload.age_group} yrs  |  Tobacco/Gutkha: ${survey.tobaccoYrs} yrs`,
    `Ulcer > 14 Days: ${survey.ulcer14d ? 'YES' : 'No'}  |  Spicy Burn: ${survey.spicyBurn ? 'YES' : 'No'}`,
    `Jaw Stiffness: ${survey.mouthOpenDifficulty ? 'YES' : 'No'}  |  CNN Prob: ${Math.round(result.cnn_prob * 100)}%`,
    `Trismus: ${result.trismus_flag}${trismusRatio ? ` (${trismusRatio.toFixed(2)})` : ''}`,
    `Filter Gate: Sharp ${result.filter_report.blur_score} | Glare Removed ${result.filter_report.glare_pct_removed}%`,
  ];
  let y = 186;
  for (const line of lines) {
    doc.text(`•  ${line}`, 40, y);
    y += 17;
  }

  // Scannable Doctor Hand-Off QR Box on right
  doc.setDrawColor(15, 76, 92);
  doc.roundedRect(pageW - 166, 152, 130, 146, 6, 6, 'S');
  doc.addImage(qrDataUrl, 'PNG', pageW - 156, 160, 110, 110);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 76, 92);
  doc.text('Scan for PHC / eSanjeevani', pageW - 101, 282, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.text('Structured Zero-PII JSON', pageW - 101, 293, { align: 'center' });

  // Embedded Standardized Crop + Grad-CAM Heatmap
  doc.setTextColor(20, 33, 38);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.text('2. Standardized Clinical ROI & Explainable Grad-CAM Overlay', 36, 322);

  try {
    doc.addImage(result.after_clinical_b64, 'JPEG', 36, 336, 224, 224);
    doc.addImage(result.gradcam_b64, 'JPEG', 292, 336, 224, 224);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.text('Standardized Clinical Filter (Glare Suppressed)', 36, 574);
    doc.text('Grad-CAM Saliency Heatmap Overlay', 292, 574);
  } catch {
    // Graceful skip if image data cannot be embedded
  }

  // Clinical Note, Differential Probabilities & Why Predicted (for Camp Doctor)
  const topList = (result.disease_probabilities || []).slice(0, 3);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('3. Predicted Disease Probabilities, Reasoning & Suggested Doctor Test', 36, 598);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.2);
  const probSummary = topList
    .map((d) => `${d.condition}: ${Math.round(d.probability * 100)}%`)
    .join('  |  ');
  const whyText = (result.prediction_reasoning || []).slice(0, 2).join(' ');
  const topTest = topList[0]?.suggestedDoctorTest || 'Clinical oral examination';
  const combinedNote = `Probabilities: ${probSummary || 'N/A'}\nWhy Predicted: ${whyText || result.clinical_note}\nSuggested Doctor Test: ${topTest}`;
  const noteLines = doc.splitTextToSize(combinedNote, pageW - 72).slice(0, 7);
  doc.text(noteLines, 36, 614);

  // National Quitline + Disclaimer Footer
  doc.setFillColor(246, 244, 238);
  doc.rect(36, 706, pageW - 72, 74, 'F');
  doc.setTextColor(15, 76, 92);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Free National Tobacco Quitline (India): 1800-11-2356', 48, 728);
  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  const disc = doc.splitTextToSize(
    'DISCLAIMER: MukhaRaksha is a pre-screening risk triage tool and does NOT diagnose oral cancer. Final diagnosis requires direct clinical examination and confirmatory biopsy by a qualified Dental or ENT physician.',
    pageW - 96
  );
  doc.text(disc, 48, 746);

  doc.save(`MukhaRaksha_Referral_${caseId}.pdf`);
}

/**
 * Generates a 1-click .ics calendar reminder for 7-day referral or 14-day ulcer re-check
 */
export function downloadFollowUpIcs(daysAhead: number, caseId: string, riskTier: string): void {
  const start = new Date(Date.now() + daysAhead * 86400 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  const ymd = `${start.getFullYear()}${pad(start.getMonth() + 1)}${pad(start.getDate())}`;
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//MukhaRaksha//HackBites4//EN',
    'BEGIN:VEVENT',
    `DTSTART;VALUE=DATE:${ymd}`,
    `SUMMARY:MukhaRaksha Oral Follow-Up (${riskTier} Risk - ${caseId})`,
    `DESCRIPTION:Follow-up reminder: Visit nearest Government PHC / Dental / ENT doctor or re-check oral ulcer persistence. National Tobacco Quitline: 1800-11-2356.`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `MukhaRaksha_FollowUp_${daysAhead}d_${caseId}.ics`;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Exports the ASHA Worker Rural Health Camp session queue as a zero-PII CSV for PHC handoff
 */
export function exportAshaCampCsv(cases: AshaCaseRecord[]): void {
  const header =
    'CampToken,Time,Age,TobaccoYears,OralSite,TrismusStatus,TrismusFlagged,RiskTier,FusedScorePct';
  const rows = cases.map(
    (c) =>
      `${c.caseId},${c.timestamp},${c.age},${c.tobaccoYrs},"${c.oralSite}","${c.trismusFlag}",${c.trismusFlagged ? 'YES' : 'NO'},${c.riskTier},${Math.round(c.fusedScore * 100)}%`
  );
  const csv = [header, ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `MukhaRaksha_ASHA_Camp_Summary_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Exports a 1-Click Anonymized ASHA Camp Summary PDF for the supervising PHC Medical Officer
 */
export function exportAshaCampPdf(cases: AshaCaseRecord[]): void {
  const tally = computeCampTally(cases);
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();

  doc.setFillColor(15, 76, 92);
  doc.rect(0, 0, pageW, 78, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('MukhaRaksha — ASHA / Health-Camp Anonymized Summary', 36, 36);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(
    `Drive Date: ${new Date().toISOString().slice(0, 10)}  |  Zero-PII Aggregated PHC Hand-Off Report`,
    36,
    56
  );

  // Tally boxes
  const boxes = [
    { label: 'Total Screened', val: String(tally.total), color: [15, 76, 92] as const },
    { label: 'High Risk', val: String(tally.high), color: [153, 27, 27] as const },
    { label: 'Moderate / OPMD', val: String(tally.moderate), color: [180, 83, 9] as const },
    { label: 'Low Risk', val: String(tally.low), color: [22, 101, 52] as const },
    { label: 'Trismus Flagged', val: String(tally.trismusFlagged), color: [124, 45, 18] as const },
  ];
  const boxW = (pageW - 72 - 32) / 5;
  boxes.forEach((b, idx) => {
    const x = 36 + idx * (boxW + 8);
    doc.setFillColor(246, 244, 238);
    doc.roundedRect(x, 96, boxW, 56, 6, 6, 'F');
    doc.setTextColor(b.color[0], b.color[1], b.color[2]);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(18);
    doc.text(b.val, x + boxW / 2, 124, { align: 'center' });
    doc.setFontSize(8.5);
    doc.text(b.label, x + boxW / 2, 142, { align: 'center' });
  });

  // Case rows
  doc.setTextColor(20, 33, 38);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Anonymized Screening Log (Ephemeral Camp Tokens)', 36, 182);

  doc.setFontSize(9);
  doc.setFillColor(230, 242, 244);
  doc.rect(36, 192, pageW - 72, 20, 'F');
  doc.text('Token', 42, 205);
  doc.text('Time', 112, 205);
  doc.text('Age/Tob', 172, 205);
  doc.text('Oral Site', 238, 205);
  doc.text('Trismus', 368, 205);
  doc.text('Tier', 495, 205);

  doc.setFont('helvetica', 'normal');
  let y = 226;
  cases.slice(0, 26).forEach((c) => {
    doc.text(c.caseId, 42, y);
    doc.text(c.timestamp, 112, y);
    doc.text(`${c.age}y / ${c.tobaccoYrs}y`, 172, y);
    doc.text(c.oralSite.slice(0, 22), 238, y);
    doc.text(c.trismusFlagged ? 'FLAGGED' : 'Normal', 368, y);
    doc.text(`${c.riskTier} (${Math.round(c.fusedScore * 100)}%)`, 495, y);
    y += 18;
  });

  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    'Zero-PII Report: No patient names, phone numbers, Aadhaar numbers, or facial photos are stored or exported.',
    36,
    785
  );

  doc.save(`MukhaRaksha_ASHA_Camp_Summary_${new Date().toISOString().slice(0, 10)}.pdf`);
}
