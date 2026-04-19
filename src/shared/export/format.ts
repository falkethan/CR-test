import { AnalysisResult } from '../types';

export const toShortSummary = (r: AnalysisResult): string =>
  `${r.firmName} | Fit=${r.fitDecision} | Fee=${r.feeModel} | AUM=${r.aum} | Custodians=${r.custodians.join(', ')}`;

export const toFitNotes = (r: AnalysisResult): string => [r.oneLineConclusion, ...r.fitBullets.map((b) => `- ${b}`)].join('\n');

export const toRedFlags = (r: AnalysisResult): string => (r.redFlags.length ? r.redFlags.map((f) => `- ${f}`).join('\n') : 'No explicit red flags extracted.');

const esc = (v: string): string => `"${v.replaceAll('"', '""')}"`;

export const historyToCsv = (items: AnalysisResult[]): string => {
  const header = ['analyzedAt', 'firmName', 'fitDecision', 'feeModel', 'aum', 'custodians', 'confidence', 'sourceUrl'];
  const rows = items.map((r) =>
    [r.analyzedAt, r.firmName, r.fitDecision, r.feeModel, r.aum, r.custodians.join('; '), r.confidence.toFixed(2), r.sourceUrl]
      .map(esc)
      .join(',')
  );
  return [header.join(','), ...rows].join('\n');
};
