// localStorage 工具：依年份儲存試算紀錄、支援匯出/匯入 JSON

import type { TaxInput, TaxBreakdown } from './tax';

const STORAGE_KEY = 'tax_calc_records_v1';

export interface SavedRecord {
  taxYear: number;
  savedAt: string; // ISO timestamp
  input: TaxInput;
  result: TaxBreakdown;
  note?: string;
}

export interface StorageBundle {
  version: 1;
  records: SavedRecord[];
}

function readBundle(): StorageBundle {
  if (typeof window === 'undefined') return { version: 1, records: [] };
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return { version: 1, records: [] };
  try {
    const parsed = JSON.parse(raw);
    if (parsed?.version === 1 && Array.isArray(parsed.records)) return parsed;
    return { version: 1, records: [] };
  } catch {
    return { version: 1, records: [] };
  }
}

function writeBundle(bundle: StorageBundle) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(bundle));
}

export function loadAllRecords(): SavedRecord[] {
  return readBundle().records.sort((a, b) => b.taxYear - a.taxYear);
}

export function loadRecord(year: number): SavedRecord | undefined {
  return readBundle().records.find((r) => r.taxYear === year);
}

export function saveRecord(record: Omit<SavedRecord, 'savedAt'>) {
  const bundle = readBundle();
  const idx = bundle.records.findIndex((r) => r.taxYear === record.taxYear);
  const newRecord: SavedRecord = { ...record, savedAt: new Date().toISOString() };
  if (idx >= 0) bundle.records[idx] = newRecord;
  else bundle.records.push(newRecord);
  writeBundle(bundle);
}

export function deleteRecord(year: number) {
  const bundle = readBundle();
  bundle.records = bundle.records.filter((r) => r.taxYear !== year);
  writeBundle(bundle);
}

export function exportJSON(): string {
  return JSON.stringify(readBundle(), null, 2);
}

export function importJSON(text: string): { ok: boolean; message: string; count?: number } {
  try {
    const parsed = JSON.parse(text);
    if (parsed?.version !== 1 || !Array.isArray(parsed.records)) {
      return { ok: false, message: '格式不正確：缺少 version=1 或 records 陣列' };
    }
    writeBundle(parsed as StorageBundle);
    return { ok: true, message: `匯入成功`, count: parsed.records.length };
  } catch (e) {
    return { ok: false, message: `JSON 解析失敗：${String(e)}` };
  }
}
