import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { analyzeAdvText } from '../src/shared/analysis/analyzer';

const fixture = (name: string) =>
  readFileSync(resolve('test/fixtures', name), 'utf8');

describe('analyzeAdvText', () => {
  it('classifies fee-only brochure and positive fit signals', () => {
    const result = analyzeAdvText({
      url: 'https://example.com/fee-only.pdf',
      text: fixture('fee_only_adv.txt'),
      status: 'direct-pdf',
      title: 'Clear Harbor Advisors'
    });

    expect(result.feeModel).toBe('fee-only');
    expect(result.custodians).toEqual(expect.arrayContaining(['Schwab', 'Fidelity']));
    expect(result.retirementPlan).toBe('yes');
    expect(result.fitDecision).toBe('Yes');
  });

  it('classifies commission-heavy language as weak fit', () => {
    const result = analyzeAdvText({
      url: 'https://example.com/hybrid.pdf',
      text: fixture('hybrid_adv.txt'),
      status: 'direct-pdf',
      title: 'Hybrid Wealth'
    });

    expect(result.flags.commissions).toBe(true);
    expect(result.flags.insurance).toBe(true);
    expect(['fee-based', 'hybrid']).toContain(result.feeModel);
    expect(result.fitDecision).toBe('No');
  });

  it('marks insufficient evidence as unclear', () => {
    const result = analyzeAdvText({
      url: 'manual://test',
      text: fixture('unclear_adv.txt'),
      status: 'manual-text',
      title: 'Unknown'
    });

    expect(result.feeModel).toBe('unclear');
    expect(result.aum).toBe('unclear');
    expect(result.missingInfo.length).toBeGreaterThan(0);
  });

  it('extracts AUM when amount appears before the phrase', () => {
    const text = 'As of December 31, 2025, F2 Wealth has $20,308,289 in discretionary assets under management.';
    const result = analyzeAdvText({
      url: 'https://files.adviserinfo.sec.gov/IAPD/Content/Common/crd_iapd_Brochure.aspx?BRCHR_VRSN_ID=1016258',
      text,
      status: 'direct-pdf',
      title: 'F2 Wealth'
    });

    expect(result.aum).toBe('$20,308,289');
  });
});
