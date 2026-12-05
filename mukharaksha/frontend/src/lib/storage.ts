/**
 * LocalStorage-only persistence (Zero Server PII!)
 * 1. 14-Day Watchful-Waiting Ulcer Persistence Tracker
 * 2. ASHA / Health-Camp Batch Mode Session Queue (ephemeral CAMP-001, CAMP-002 tokens)
 */

export interface BaselineCheckRecord {
  id: string;
  savedAtIso: string;
  oralSite: string;
  riskTier: string;
  fusedScore: number;
  thumbnailB64: string;
}

export interface AshaCaseRecord {
  caseId: string;
  timestamp: string;
  age: number;
  tobaccoYrs: number;
  oralSite: string;
  trismusFlag: string;
  trismusFlagged: boolean;
  riskTier: 'LOW' | 'MODERATE' | 'HIGH' | 'UNCERTAIN';
  fusedScore: number;
}

export interface CampTally {
  total: number;
  low: number;
  moderate: number;
  high: number;
  uncertain: number;
  trismusFlagged: number;
}

const BASELINE_KEY = 'mukharaksha_14d_baselines_v1';
const ASHA_KEY = 'mukharaksha_asha_camp_v1';

export function getBaselines(): BaselineCheckRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    return JSON.parse(localStorage.getItem(BASELINE_KEY) || '[]');
  } catch {
    return [];
  }
}

export function saveBaseline(record: BaselineCheckRecord): BaselineCheckRecord[] {
  const existing = getBaselines();
  const next = [record, ...existing].slice(0, 6);
  localStorage.setItem(BASELINE_KEY, JSON.stringify(next));
  return next;
}

export function clearBaselines(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(BASELINE_KEY);
}

export function getAshaCases(): AshaCaseRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    return JSON.parse(localStorage.getItem(ASHA_KEY) || '[]');
  } catch {
    return [];
  }
}

export function addAshaCase(
  item: Omit<AshaCaseRecord, 'caseId' | 'timestamp' | 'trismusFlagged'>
): AshaCaseRecord[] {
  const existing = getAshaCases();
  const num = String(existing.length + 1).padStart(3, '0');
  const flagged =
    item.trismusFlag.toLowerCase().includes('restricted') ||
    item.trismusFlag.toLowerCase().includes('borderline') ||
    item.trismusFlag.toLowerCase().includes('osmf');
  const record: AshaCaseRecord = {
    ...item,
    caseId: `CAMP-${num}`,
    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    trismusFlagged: flagged,
  };
  const next = [record, ...existing];
  localStorage.setItem(ASHA_KEY, JSON.stringify(next));
  return next;
}

export function computeCampTally(cases: AshaCaseRecord[]): CampTally {
  return cases.reduce<CampTally>(
    (acc, c) => {
      acc.total += 1;
      if (c.riskTier === 'LOW') acc.low += 1;
      else if (c.riskTier === 'MODERATE') acc.moderate += 1;
      else if (c.riskTier === 'HIGH') acc.high += 1;
      else acc.uncertain += 1;
      if (c.trismusFlagged) acc.trismusFlagged += 1;
      return acc;
    },
    { total: 0, low: 0, moderate: 0, high: 0, uncertain: 0, trismusFlagged: 0 }
  );
}

export function clearAshaCases(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(ASHA_KEY);
}
