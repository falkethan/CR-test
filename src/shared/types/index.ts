export type FeeModel = 'fee-only' | 'fee-based' | 'hybrid' | 'unclear';
export type FitDecision = 'Yes' | 'Maybe' | 'No';

export interface EvidenceItem {
  label: string;
  snippet: string;
  source: string;
}

export interface FlagSummary {
  brokerDealer: boolean | 'unclear';
  insurance: boolean | 'unclear';
  commissions: boolean | 'unclear';
  referralComp: boolean | 'unclear';
}

export interface AnalysisResult {
  id: string;
  analyzedAt: string;
  firmName: string;
  sourceUrl: string;
  advSourceStatus: 'direct-pdf' | 'brochure-link' | 'manual-text' | 'unknown';
  aum: string;
  feeModel: FeeModel;
  custodians: string[];
  retirementPlan: 'yes' | 'no' | 'unclear';
  flags: FlagSummary;
  oneLineConclusion: string;
  fitBullets: string[];
  fitDecision: FitDecision;
  redFlags: string[];
  confidence: number;
  missingInfo: string[];
  bankerNotes: string;
  advisorySummary: string;
  evidence: Record<string, EvidenceItem[]>;
  rawTextLength: number;
}

export interface SourcePayload {
  url: string;
  title?: string;
  text: string;
  status: AnalysisResult['advSourceStatus'];
}
