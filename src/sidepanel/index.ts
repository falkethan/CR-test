import { toFitNotes, toRedFlags, toShortSummary } from '../shared/export/format';
import { AnalysisResult, SourcePayload } from '../shared/types';

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

const statusEl = $('status');
const resultEl = $('result');
const historyEl = $('history');

const setStatus = (msg: string) => {
  statusEl.innerHTML = `<div class="card"><small>${msg}</small></div>`;
};

const copy = async (text: string): Promise<void> => {
  await navigator.clipboard.writeText(text);
  setStatus('Copied to clipboard.');
};

const evidenceBlock = (result: AnalysisResult, key: keyof AnalysisResult['evidence']) => {
  const items = result.evidence[key] ?? [];
  if (!items.length) return '<small>No direct snippet found.</small>';
  return items
    .map((e) => `<details><summary>${e.label} (${e.source})</summary><pre>${e.snippet}</pre></details>`)
    .join('');
};

const renderResult = (result: AnalysisResult) => {
  const fitClass = result.fitDecision === 'Yes' ? 'positive' : result.fitDecision === 'No' ? 'negative' : 'maybe';
  resultEl.innerHTML = `
    <div class="card">
      <div><span class="pill ${fitClass}">SAX Fit: ${result.fitDecision}</span> <span class="pill">Confidence ${(result.confidence * 100).toFixed(0)}%</span></div>
      <h3>${result.firmName}</h3>
      <div class="kv">
        <div>Source URL</div><div><a href="${result.sourceUrl}" target="_blank">${result.sourceUrl}</a></div>
        <div>ADV status</div><div>${result.advSourceStatus}</div>
        <div>AUM</div><div>${result.aum}</div>
        <div>Fee model</div><div>${result.feeModel}</div>
        <div>Custodians</div><div>${result.custodians.join(', ')}</div>
        <div>Flags</div><div>BD=${result.flags.brokerDealer}, Insurance=${result.flags.insurance}, Commissions=${result.flags.commissions}, Referral=${result.flags.referralComp}</div>
        <div>Retirement-plan</div><div>${result.retirementPlan}</div>
      </div>
      <p><strong>${result.oneLineConclusion}</strong></p>
      <ul>${result.fitBullets.map((b) => `<li>${b}</li>`).join('')}</ul>
      <details><summary>Red flags</summary>${result.redFlags.length ? `<ul>${result.redFlags.map((f) => `<li>${f}</li>`).join('')}</ul>` : '<small>None detected.</small>'}</details>
      <details><summary>Confidence + missing info</summary><div><small>Missing: ${result.missingInfo.join(', ') || 'none'}</small></div></details>
      <details><summary>Evidence snippets</summary>
        ${evidenceBlock(result, 'feeModel')}
        ${evidenceBlock(result, 'aum')}
        ${evidenceBlock(result, 'custodians')}
        ${evidenceBlock(result, 'commissions')}
        ${evidenceBlock(result, 'retirementPlan')}
      </details>
      <details><summary>DealCloud / banker notes</summary><pre>${result.bankerNotes}</pre></details>
      <div class="copy-row">
        <button id="copySummary">Copy short summary</button>
        <button id="copyFit">Copy SAX fit notes</button>
        <button id="copyFlags">Copy red flags</button>
        <button id="copyJson">Copy full JSON</button>
      </div>
    </div>
  `;

  $('copySummary').onclick = () => copy(toShortSummary(result));
  $('copyFit').onclick = () => copy(toFitNotes(result));
  $('copyFlags').onclick = () => copy(toRedFlags(result));
  $('copyJson').onclick = () => copy(JSON.stringify(result, null, 2));
};

const renderHistory = async () => {
  const response = await chrome.runtime.sendMessage({ type: 'GET_HISTORY' });
  if (!response?.ok) return;
  const list = response.history as AnalysisResult[];

  historyEl.innerHTML = `
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center">
        <h3>Recent analyses (${list.length})</h3>
        <button id="exportCsv">Export CSV</button>
      </div>
      <ul>
        ${list
          .map((item) => `<li><strong>${item.firmName}</strong> — ${item.fitDecision} — ${new Date(item.analyzedAt).toLocaleString()}</li>`)
          .join('')}
      </ul>
    </div>
  `;

  $('exportCsv').onclick = async () => {
    const csvResp = await chrome.runtime.sendMessage({ type: 'EXPORT_CSV' });
    if (!csvResp?.ok) return;
    const blob = new Blob([csvResp.csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sax-adv-analyses.csv';
    a.click();
    URL.revokeObjectURL(url);
  };
};

const runCurrent = async () => {
  setStatus('Running analysis...');
  const response = await chrome.runtime.sendMessage({ type: 'RUN_ANALYSIS' });
  if (!response?.ok) {
    setStatus(`Analysis failed: ${response?.error ?? 'Unknown error'}`);
    return;
  }
  renderResult(response.result);
  await renderHistory();
  setStatus('Analysis complete.');
};

const runManual = async () => {
  const url = ($('manualUrl') as HTMLInputElement).value.trim();
  const text = ($('manualText') as HTMLTextAreaElement).value.trim();
  if (!url && !text) {
    setStatus('Provide either a URL or pasted ADV text.');
    return;
  }

  setStatus('Running manual analysis...');
  const payload: SourcePayload = {
    url: url || 'manual://pasted-text',
    text,
    title: 'Manual input',
    status: text ? 'manual-text' : 'unknown'
  };
  const response = await chrome.runtime.sendMessage({ type: 'RUN_ANALYSIS_FROM_INPUT', payload });
  if (!response?.ok) {
    setStatus(`Manual analysis failed: ${response?.error ?? 'Unknown error'}`);
    return;
  }

  renderResult(response.result);
  await renderHistory();
  setStatus('Manual analysis complete.');
};

$('analyzeCurrent').onclick = runCurrent;
$('analyzeManual').onclick = runManual;
renderHistory();
