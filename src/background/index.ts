import { analyzeAdvText } from '../shared/analysis/analyzer';
import { historyToCsv } from '../shared/export/format';
import { extractPdfText } from '../shared/parsing/pdf';
import { loadHistory, saveResult } from '../shared/storage/history';
import { SourcePayload } from '../shared/types';

chrome.runtime.onInstalled.addListener(() => {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
});

const isPdfUrl = (url: string): boolean => /\.pdf($|\?)/i.test(url);
const isLikelySecBrochureUrl = (url: string): boolean =>
  /files\.adviserinfo\.sec\.gov/i.test(url) && /crd_iapd_brochure\.aspx/i.test(url);

const shouldTreatAsPdf = (url: string): boolean => isPdfUrl(url) || isLikelySecBrochureUrl(url);

const fetchTextFromUrl = async (url: string): Promise<string> => {
  const response = await fetch(url);
  return response.text();
};

const getActiveTab = async (): Promise<chrome.tabs.Tab> => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || !tab.id || !tab.url) throw new Error('No active tab found.');
  return tab;
};

const extractFromTab = async (tab: chrome.tabs.Tab) => {
  try {
    return await chrome.tabs.sendMessage(tab.id!, { type: 'EXTRACT_PAGE_CONTEXT' });
  } catch {
    return { url: tab.url, title: tab.title, isPdf: isPdfUrl(tab.url || ''), text: '', brochureLinks: [] };
  }
};

const buildPayload = async (context: any): Promise<SourcePayload> => {
  if ((context.isPdf || shouldTreatAsPdf(context.url || '')) && context.url) {
    return {
      url: context.url,
      title: context.title,
      text: await extractPdfText(context.url),
      status: 'direct-pdf'
    };
  }

  if (context.text && context.text.length > 2000) {
    return {
      url: context.url,
      title: context.title,
      text: context.text,
      status: 'manual-text'
    };
  }

  const brochureLink = (context.brochureLinks || []).find((u: string) => shouldTreatAsPdf(u)) ?? context.brochureLinks?.[0];
  if (brochureLink) {
    const text = shouldTreatAsPdf(brochureLink) ? await extractPdfText(brochureLink) : await fetchTextFromUrl(brochureLink);
    return { url: brochureLink, title: context.title, text, status: 'brochure-link' };
  }

  return {
    url: context.url,
    title: context.title,
    text: context.text || '',
    status: 'unknown'
  };
};

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  (async () => {
    if (message?.type === 'RUN_ANALYSIS') {
      const tab = await getActiveTab();
      const context = await extractFromTab(tab);
      const payload = await buildPayload(context);
      if (!payload.text || payload.text.length < 500) {
        sendResponse({ ok: false, error: 'Not enough source text. Paste/upload brochure manually.' });
        return;
      }
      const result = analyzeAdvText(payload);
      await saveResult(result);
      sendResponse({ ok: true, result });
      return;
    }

    if (message?.type === 'RUN_ANALYSIS_FROM_INPUT') {
      const payload: SourcePayload = message.payload;
      const text = shouldTreatAsPdf(payload.url) ? await extractPdfText(payload.url) : payload.text;
      const result = analyzeAdvText({ ...payload, text });
      await saveResult(result);
      sendResponse({ ok: true, result });
      return;
    }

    if (message?.type === 'GET_HISTORY') {
      sendResponse({ ok: true, history: await loadHistory() });
      return;
    }

    if (message?.type === 'EXPORT_CSV') {
      const csv = historyToCsv(await loadHistory());
      sendResponse({ ok: true, csv });
      return;
    }
  })().catch((err) => {
    sendResponse({ ok: false, error: err instanceof Error ? err.message : String(err) });
  });

  return true;
});
