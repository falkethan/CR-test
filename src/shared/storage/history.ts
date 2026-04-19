import { AnalysisResult } from '../types';

const KEY = 'advAnalysisHistory';
const MAX_ITEMS = 20;

export const loadHistory = async (): Promise<AnalysisResult[]> => {
  const data = await chrome.storage.local.get(KEY);
  return (data[KEY] as AnalysisResult[] | undefined) ?? [];
};

export const saveResult = async (result: AnalysisResult): Promise<void> => {
  const current = await loadHistory();
  const next = [result, ...current.filter((item) => item.id !== result.id)].slice(0, MAX_ITEMS);
  await chrome.storage.local.set({ [KEY]: next });
};
