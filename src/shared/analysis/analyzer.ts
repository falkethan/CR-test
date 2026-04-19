import { AnalysisResult, EvidenceItem, FeeModel, SourcePayload } from '../types';

const takeSnippet = (text: string, pattern: RegExp): string | null => {
  const match = pattern.exec(text);
  if (!match) return null;
  const start = Math.max(0, match.index - 80);
  const end = Math.min(text.length, match.index + 220);
  return text.slice(start, end).replace(/\s+/g, ' ').trim();
};

const gatherEvidence = (text: string, rules: { label: string; pattern: RegExp; source: string }[]): EvidenceItem[] => {
  return rules
    .map((rule) => {
      const snippet = takeSnippet(text, rule.pattern);
      return snippet ? { label: rule.label, snippet, source: rule.source } : null;
    })
    .filter((item): item is EvidenceItem => Boolean(item));
};

const inferFeeModel = (text: string): { value: FeeModel; evidence: EvidenceItem[] } => {
  const lower = text.toLowerCase();
  const feeOnly = /fee-?only|only compensation.*advisory fees|does not accept commissions/i;
  const commissions = /commission|trail compensation|12b-1|sales load|broker-dealer/i;
  const insurance = /insurance agent|insurance commission|insurance products/i;

  const evidence = gatherEvidence(text, [
    { label: 'Fee-only phrase', pattern: feeOnly, source: 'Item 5 / Fees' },
    { label: 'Commission phrase', pattern: commissions, source: 'Item 10 / Other Activities' },
    { label: 'Insurance phrase', pattern: insurance, source: 'Item 10 / Other Activities' }
  ]);

  const hasFeeOnly = feeOnly.test(lower);
  const hasComm = commissions.test(lower);
  const hasInsurance = insurance.test(lower);

  if (hasFeeOnly && !hasComm && !hasInsurance) return { value: 'fee-only', evidence };
  if (!hasFeeOnly && (hasComm || hasInsurance)) return { value: 'fee-based', evidence };
  if (hasFeeOnly && (hasComm || hasInsurance)) return { value: 'hybrid', evidence };
  return { value: 'unclear', evidence };
};

const normalizeAumValue = (rawValue: string): string => {
  const cleaned = rawValue.replace(/\s+/g, ' ').trim();
  if (/^\$/.test(cleaned)) return cleaned;
  return `$${cleaned}`;
};

const extractAum = (text: string): { value: string; evidence: EvidenceItem[] } => {
  const patterns = [
    /(?:assets under management|regulatory assets under management|aum)[^$\n]{0,120}(\$\s?[0-9][0-9,\.]*(?:\s?(?:million|billion))?)/i,
    /(\$\s?[0-9][0-9,\.]*(?:\s?(?:million|billion))?)[^.\n]{0,120}(?:assets under management|regulatory assets under management|aum)/i,
    /(?:assets under management|regulatory assets under management|aum)[^0-9\n]{0,120}([0-9][0-9,\.]*\s?(?:million|billion))/i
  ];

  const match = patterns.map((pattern) => pattern.exec(text)).find((m) => Boolean(m));
  const matchedPattern = patterns.find((pattern) => pattern.test(text));

  const evidence = matchedPattern
    ? gatherEvidence(text, [{ label: 'AUM mention', pattern: matchedPattern, source: 'Item 4 / Advisory Business' }])
    : [];

  return { value: match?.[1] ? normalizeAumValue(match[1]) : 'unclear', evidence };
};

const parseCustodians = (text: string): { value: string[]; evidence: EvidenceItem[] } => {
  const names = ['Schwab', 'Fidelity', 'Pershing', 'LPL', 'Raymond James', 'TD Ameritrade'];
  const found = names.filter((n) => new RegExp(n, 'i').test(text));
  const evidence = names.flatMap((n) =>
    gatherEvidence(text, [{ label: `${n} mention`, pattern: new RegExp(n, 'i'), source: 'Item 12 / Brokerage Practices' }])
  );
  return { value: found.length ? found : ['unclear'], evidence };
};

const boolOrUnclear = (hit: boolean, unknown: boolean): boolean | 'unclear' => (unknown ? 'unclear' : hit);

const analyzeFlags = (text: string): { value: AnalysisResult['flags']; evidence: Record<string, EvidenceItem[]> } => {
  const rules = {
    brokerDealer: /broker-dealer|registered representative|finra/i,
    insurance: /insurance (agent|products|license|commission)/i,
    commissions: /commission|sales load|trail compensation|12b-1/i,
    referralComp: /solicitor|referral fee|promoter compensation/i
  };

  const unknownPhrase = /not disclosed|not available|unable to determine/i.test(text);

  return {
    value: {
      brokerDealer: boolOrUnclear(rules.brokerDealer.test(text), unknownPhrase),
      insurance: boolOrUnclear(rules.insurance.test(text), unknownPhrase),
      commissions: boolOrUnclear(rules.commissions.test(text), unknownPhrase),
      referralComp: boolOrUnclear(rules.referralComp.test(text), unknownPhrase)
    },
    evidence: {
      brokerDealer: gatherEvidence(text, [{ label: 'Broker-dealer evidence', pattern: rules.brokerDealer, source: 'Item 10' }]),
      insurance: gatherEvidence(text, [{ label: 'Insurance evidence', pattern: rules.insurance, source: 'Item 10' }]),
      commissions: gatherEvidence(text, [{ label: 'Commission evidence', pattern: rules.commissions, source: 'Item 5/10/12' }]),
      referralComp: gatherEvidence(text, [{ label: 'Referral evidence', pattern: rules.referralComp, source: 'Item 14' }])
    }
  };
};

const retirementPlan = (text: string): { value: 'yes' | 'no' | 'unclear'; evidence: EvidenceItem[] } => {
  const yes = /(401\(k\)|403\(b\)|retirement plan|erisa|plan sponsor)/i;
  if (yes.test(text)) {
    return { value: 'yes', evidence: gatherEvidence(text, [{ label: 'Retirement-plan phrase', pattern: yes, source: 'Client Types / Services' }]) };
  }
  if (text.length < 1500) return { value: 'unclear', evidence: [] };
  return { value: 'no', evidence: [] };
};

const inferFirmName = (source: SourcePayload): string => {
  const fromTitle = source.title?.split('|')[0]?.trim();
  if (fromTitle && fromTitle.length > 3) return fromTitle;
  const m = /brochure\s+for\s+([A-Z][A-Za-z0-9&\s,.\-]{3,80})/i.exec(source.text);
  return m?.[1]?.trim() ?? 'Unknown firm';
};

const scoreFit = (result: Pick<AnalysisResult, 'feeModel' | 'aum' | 'custodians' | 'flags' | 'retirementPlan'>): { decision: 'Yes' | 'Maybe' | 'No'; bullets: string[]; redFlags: string[] } => {
  let score = 0;
  const bullets: string[] = [];
  const redFlags: string[] = [];

  if (result.feeModel === 'fee-only') {
    score += 2;
    bullets.push('Compensation appears fee-only, aligned with SAX preference.');
  } else if (result.feeModel === 'hybrid') {
    bullets.push('Hybrid compensation detected; validate commission channels.');
    redFlags.push('Hybrid fee model introduces potential conflicts.');
  } else if (result.feeModel === 'fee-based') {
    score -= 2;
    bullets.push('Fee-based / commission indicators present.');
    redFlags.push('Commission-linked compensation may reduce fit.');
  } else {
    bullets.push('Fee model remains unclear; needs manual review.');
  }

  const aumMatch = /([0-9][0-9,.]*)/.exec(result.aum.replace(/,/g, ''));
  const aumNum = aumMatch ? Number(aumMatch[1]) : NaN;
  if (!Number.isNaN(aumNum) && aumNum >= 75) {
    score += 1;
    bullets.push('AUM appears above $75M threshold.');
  } else if (!Number.isNaN(aumNum)) {
    bullets.push('AUM appears below preferred $75M threshold.');
  } else {
    bullets.push('AUM was not confidently extracted.');
  }

  if (result.custodians.some((c) => /schwab|fidelity/i.test(c))) {
    score += 1;
    bullets.push('Schwab/Fidelity custodian relationship appears present.');
  }

  if (result.flags.brokerDealer === true || result.flags.insurance === true || result.flags.commissions === true) {
    score -= 2;
    redFlags.push('Broker-dealer / insurance / commission conflicts detected.');
  }

  if (result.retirementPlan === 'yes') {
    bullets.push('Retirement-plan capability (e.g., 401(k)/403(b)) appears relevant.');
  }

  const decision: 'Yes' | 'Maybe' | 'No' = score >= 2 ? 'Yes' : score <= -1 ? 'No' : 'Maybe';
  return { decision, bullets: bullets.slice(0, 5), redFlags };
};

const calcConfidence = (text: string, evidenceCount: number, uncertainFields: number): number => {
  const lengthScore = Math.min(1, text.length / 12000);
  const evScore = Math.min(1, evidenceCount / 10);
  const uncertaintyPenalty = uncertainFields * 0.08;
  return Math.max(0.2, Math.min(0.95, 0.4 + 0.35 * lengthScore + 0.25 * evScore - uncertaintyPenalty));
};

export const analyzeAdvText = (source: SourcePayload): AnalysisResult => {
  const text = source.text.replace(/\s+/g, ' ').trim();
  const fee = inferFeeModel(text);
  const aum = extractAum(text);
  const custodians = parseCustodians(text);
  const flags = analyzeFlags(text);
  const retirement = retirementPlan(text);

  const fit = scoreFit({
    feeModel: fee.value,
    aum: aum.value,
    custodians: custodians.value,
    flags: flags.value,
    retirementPlan: retirement.value
  });

  const missingInfo: string[] = [];
  if (aum.value === 'unclear') missingInfo.push('AUM');
  if (fee.value === 'unclear') missingInfo.push('fee model');
  if (custodians.value.includes('unclear')) missingInfo.push('custodians');
  if (retirement.value === 'unclear') missingInfo.push('retirement-plan focus');

  const evidence = {
    feeModel: fee.evidence,
    aum: aum.evidence,
    custodians: custodians.evidence,
    brokerDealer: flags.evidence.brokerDealer,
    insurance: flags.evidence.insurance,
    commissions: flags.evidence.commissions,
    referralComp: flags.evidence.referralComp,
    retirementPlan: retirement.evidence
  };

  const confidence = calcConfidence(
    text,
    Object.values(evidence).reduce((acc, items) => acc + items.length, 0),
    missingInfo.length
  );

  const oneLineConclusion =
    fit.decision === 'Yes'
      ? 'Likely SAX-fit RIA candidate with manageable conflicts.'
      : fit.decision === 'No'
        ? 'Likely weak SAX fit based on compensation/conflict profile.'
        : 'Potential SAX fit but evidence is mixed; manual review needed.';

  const advisorySummarySnippet = takeSnippet(text, /(advisory business|we offer|our advisory services)/i) ?? 'Advisory summary unclear.';

  const bankerNotes = [
    `Firm: ${inferFirmName(source)}`,
    `Fit: ${fit.decision}`,
    `Fee Model: ${fee.value}`,
    `AUM: ${aum.value}`,
    `Custodians: ${custodians.value.join(', ')}`,
    `Flags: BD=${flags.value.brokerDealer}, Insurance=${flags.value.insurance}, Commissions=${flags.value.commissions}, Referral=${flags.value.referralComp}`,
    `Retirement Plan: ${retirement.value}`,
    `Conclusion: ${oneLineConclusion}`,
    `Needs Review: ${missingInfo.length ? missingInfo.join(', ') : 'none'}`
  ].join('\n');

  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    analyzedAt: new Date().toISOString(),
    firmName: inferFirmName(source),
    sourceUrl: source.url,
    advSourceStatus: source.status,
    aum: aum.value,
    feeModel: fee.value,
    custodians: custodians.value,
    retirementPlan: retirement.value,
    flags: flags.value,
    oneLineConclusion,
    fitBullets: fit.bullets,
    fitDecision: fit.decision,
    redFlags: fit.redFlags,
    confidence,
    missingInfo,
    bankerNotes,
    advisorySummary: advisorySummarySnippet,
    evidence,
    rawTextLength: text.length
  };
};
