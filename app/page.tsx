'use client';

import { useEffect, useMemo, useState } from 'react';
import { calculateTax, defaultInput, type TaxInput } from '@/lib/tax';
import {
  loadAllRecords,
  loadRecord,
  saveRecord,
  deleteRecord,
  exportJSON,
  importJSON,
  type SavedRecord,
} from '@/lib/storage';

function fmt(n: number) {
  return n.toLocaleString('zh-TW', { maximumFractionDigits: 0 });
}

function pct(n: number) {
  return (n * 100).toFixed(2) + '%';
}

interface NumberFieldProps {
  label: string;
  value: number;
  onChange: (n: number) => void;
  hint?: string;
  step?: number;
}

function NumberField({ label, value, onChange, hint, step = 1000 }: NumberFieldProps) {
  return (
    <div className="flex flex-col gap-1">
      <label className="text-sm font-medium text-gray-300">{label}</label>
      <input
        type="number"
        inputMode="numeric"
        step={step}
        min={0}
        value={value === 0 ? '' : value}
        onChange={(e) => onChange(parseInt(e.target.value || '0', 10) || 0)}
        className="rounded-lg bg-gray-800 border border-gray-700 px-3 py-2 text-white focus:border-blue-500 focus:outline-none"
        placeholder="0"
      />
      {hint && <span className="text-xs text-gray-500">{hint}</span>}
    </div>
  );
}

export default function HomePage() {
  const [input, setInput] = useState<TaxInput>(() => defaultInput());
  const [savedList, setSavedList] = useState<SavedRecord[]>([]);
  const [note, setNote] = useState('');
  const [showImport, setShowImport] = useState(false);
  const [importText, setImportText] = useState('');
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setHydrated(true);
    setSavedList(loadAllRecords());
  }, []);

  const result = useMemo(() => calculateTax(input), [input]);

  function update<K extends keyof TaxInput>(key: K, value: TaxInput[K]) {
    setInput((prev) => ({ ...prev, [key]: value }));
  }

  function handleLoad(year: number) {
    const r = loadRecord(year);
    if (r) {
      setInput(r.input);
      setNote(r.note ?? '');
    }
  }

  function handleSave() {
    saveRecord({ taxYear: input.taxYear, input, result, note: note || undefined });
    setSavedList(loadAllRecords());
  }

  function handleDelete(year: number) {
    if (!confirm(`確定刪除 ${year} 年的紀錄？`)) return;
    deleteRecord(year);
    setSavedList(loadAllRecords());
  }

  function handleExport() {
    const blob = new Blob([exportJSON()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tax_records_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleImport() {
    const res = importJSON(importText);
    alert(res.ok ? `${res.message}（${res.count} 筆）` : res.message);
    if (res.ok) {
      setSavedList(loadAllRecords());
      setShowImport(false);
      setImportText('');
    }
  }

  return (
    <div className="min-h-screen bg-gray-950 text-white">
      <div className="max-w-6xl mx-auto px-4 py-8">
        <header className="mb-8">
          <h1 className="text-3xl font-bold">所得稅試算 ・ 台灣綜合所得稅</h1>
          <p className="text-gray-400 mt-1">輸入收入和扣除項目，自動依照 113 年度稅率試算，依年份儲存於本機瀏覽器。</p>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* === 輸入區 === */}
          <section className="space-y-6">
            {/* 基本資訊 */}
            <div className="bg-gray-900 rounded-2xl p-5 border border-gray-800">
              <h2 className="text-lg font-semibold mb-4 text-blue-400">📅 基本資訊</h2>
              <div className="grid grid-cols-2 gap-4">
                <NumberField
                  label="稅務年度"
                  value={input.taxYear}
                  onChange={(v) => update('taxYear', v)}
                  step={1}
                />
                <NumberField
                  label="受扶養親屬人數"
                  value={input.dependentsCount}
                  onChange={(v) => update('dependentsCount', v)}
                  step={1}
                />
              </div>
              <label className="flex items-center gap-2 mt-3 text-sm">
                <input
                  type="checkbox"
                  checked={input.isMarried}
                  onChange={(e) => update('isMarried', e.target.checked)}
                  className="w-4 h-4"
                />
                已婚（夫妻合併申報）
              </label>
            </div>

            {/* 薪資所得 */}
            <div className="bg-gray-900 rounded-2xl p-5 border border-gray-800">
              <h2 className="text-lg font-semibold mb-4 text-green-400">💰 薪資所得</h2>
              <div className="grid grid-cols-2 gap-4">
                <NumberField
                  label="月底薪"
                  value={input.baseSalaryMonthly}
                  onChange={(v) => update('baseSalaryMonthly', v)}
                  hint="每月底薪（年薪 = ×12）"
                />
                <NumberField
                  label="自提退休金 %"
                  value={input.voluntaryPensionRate}
                  onChange={(v) => update('voluntaryPensionRate', v)}
                  hint="勞工自願提繳 0-6 (上限 6%、免稅)"
                  step={1}
                />
                <NumberField
                  label="獎金（年度）"
                  value={input.bonuses}
                  onChange={(v) => update('bonuses', v)}
                />
                <NumberField
                  label="績效/分紅"
                  value={input.performanceBonus}
                  onChange={(v) => update('performanceBonus', v)}
                />
                <NumberField
                  label="三節獎金"
                  value={input.festivalBonus}
                  onChange={(v) => update('festivalBonus', v)}
                />
              </div>
            </div>

            {/* 投資/利息所得 */}
            <div className="bg-gray-900 rounded-2xl p-5 border border-gray-800">
              <h2 className="text-lg font-semibold mb-4 text-yellow-400">📈 投資 / 利息所得</h2>
              <div className="grid grid-cols-2 gap-4">
                <NumberField
                  label="股息收入（全年）"
                  value={input.dividendIncome}
                  onChange={(v) => update('dividendIncome', v)}
                  hint="現金股利合計"
                />
                <NumberField
                  label="利息收入（全年）"
                  value={input.interestIncome}
                  onChange={(v) => update('interestIncome', v)}
                  hint="銀行存款利息等"
                />
              </div>
              <div className="mt-3">
                <label className="text-sm text-gray-300 block mb-1">股利課稅方式</label>
                <select
                  value={input.dividendTaxMethod}
                  onChange={(e) => update('dividendTaxMethod', e.target.value as TaxInput['dividendTaxMethod'])}
                  className="w-full rounded-lg bg-gray-800 border border-gray-700 px-3 py-2"
                >
                  <option value="auto">自動（取較低稅額）</option>
                  <option value="combined">合併計稅（8.5% 抵減、上限 8 萬）</option>
                  <option value="separate">分離課稅（28% 單一稅率）</option>
                </select>
              </div>
            </div>

            {/* 列舉扣除 */}
            <div className="bg-gray-900 rounded-2xl p-5 border border-gray-800">
              <h2 className="text-lg font-semibold mb-4 text-purple-400">🧾 列舉扣除（不含捐贈）</h2>
              <label className="flex items-center gap-2 mb-3 text-sm">
                <input
                  type="checkbox"
                  checked={input.useItemizedDeduction}
                  onChange={(e) => update('useItemizedDeduction', e.target.checked)}
                  className="w-4 h-4"
                />
                採用列舉扣除（自動跟標準扣除比、取較高）
              </label>
              <div className="grid grid-cols-2 gap-4">
                <NumberField
                  label="人身保險費"
                  value={input.insurancePremiums}
                  onChange={(v) => update('insurancePremiums', v)}
                  hint="每人上限 24,000"
                />
                <NumberField
                  label="醫療費"
                  value={input.medicalExpenses}
                  onChange={(v) => update('medicalExpenses', v)}
                  hint="實際支出、無上限"
                />
                <NumberField
                  label="房貸利息（自用住宅）"
                  value={input.mortgageInterestPaid}
                  onChange={(v) => update('mortgageInterestPaid', v)}
                  hint="上限 30 萬、扣 27 萬儲蓄投資後"
                />
                <NumberField
                  label="房屋租金支出"
                  value={input.rentPayment}
                  onChange={(v) => update('rentPayment', v)}
                  hint="上限 18 萬、與房貸擇高申報"
                />
                <NumberField
                  label="災害損失"
                  value={input.disasterLoss}
                  onChange={(v) => update('disasterLoss', v)}
                />
              </div>
            </div>

            {/* 特別扣除 */}
            <div className="bg-gray-900 rounded-2xl p-5 border border-gray-800">
              <h2 className="text-lg font-semibold mb-4 text-pink-400">⭐ 特別扣除額</h2>
              <div className="grid grid-cols-2 gap-4">
                <NumberField
                  label="大專以上在學人數"
                  value={input.studentsCount}
                  onChange={(v) => update('studentsCount', v)}
                  hint="每人 25,000"
                  step={1}
                />
                <NumberField
                  label="5 歲以下幼兒人數"
                  value={input.preschoolersCount}
                  onChange={(v) => update('preschoolersCount', v)}
                  hint="首位 15 萬、第 2 位起 22.5 萬"
                  step={1}
                />
                <NumberField
                  label="長照需求人數"
                  value={input.longTermCareCount}
                  onChange={(v) => update('longTermCareCount', v)}
                  hint="每人 12 萬"
                  step={1}
                />
              </div>
              <label className="flex items-center gap-2 mt-3 text-sm">
                <input
                  type="checkbox"
                  checked={input.hasDisability}
                  onChange={(e) => update('hasDisability', e.target.checked)}
                  className="w-4 h-4"
                />
                身心障礙（自己/扶養親屬有，218,000）
              </label>
            </div>

            {/* 備註 + 儲存 */}
            <div className="bg-gray-900 rounded-2xl p-5 border border-gray-800">
              <label className="text-sm text-gray-300 block mb-1">備註</label>
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={2}
                className="w-full rounded-lg bg-gray-800 border border-gray-700 px-3 py-2"
                placeholder="這年度的特殊狀況..."
              />
              <div className="flex gap-2 mt-4">
                <button
                  onClick={handleSave}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-500 rounded-lg font-medium"
                >
                  💾 儲存 / 覆蓋本年度
                </button>
              </div>
            </div>
          </section>

          {/* === 結果區 === */}
          <section className="space-y-6 lg:sticky lg:top-4 lg:self-start lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto">
            {/* 應繳稅額 — 大字 */}
            <div className="bg-gradient-to-br from-blue-900 to-indigo-900 rounded-2xl p-6 border border-blue-700">
              <div className="text-sm text-blue-200">{input.taxYear} 年度應繳稅額</div>
              <div className="text-5xl font-bold mt-1">
                NT$ {fmt(result.finalTax)}
              </div>
              <div className="text-sm text-blue-200 mt-2">
                有效稅率 {pct(result.effectiveTaxRate)} · 採 <strong>{result.chosenMethod}</strong> 計稅
              </div>
            </div>

            {/* 計算明細 */}
            <div className="bg-gray-900 rounded-2xl p-5 border border-gray-800 text-sm">
              <h3 className="text-base font-semibold mb-3 text-gray-200">📋 計算明細</h3>
              <table className="w-full">
                <tbody className="divide-y divide-gray-800">
                  <Row label="薪資毛額（含獎金/分紅/三節）" value={result.grossSalary} />
                  <Row label="自提退休金（免稅）" value={-result.voluntaryPensionDeduction} />
                  <Row label="應稅薪資" value={result.taxableSalary} highlight />
                  <Row label="股利收入" value={input.dividendIncome} />
                  <Row label="利息收入" value={input.interestIncome} />
                  <Row label="總所得" value={result.totalIncome} highlight />
                  <Row label={`免稅額 (${result.exemptionTotal / 92000} 人)`} value={-result.exemptionTotal} />
                  <Row label={`扣除額（${result.deductionMethod}）`} value={-result.effectiveDeduction} />
                  <Row label="特別扣除額合計" value={-result.specialDeductionsTotal} />
                </tbody>
              </table>
              <div className="mt-2 pl-4 text-xs text-gray-500 space-y-0.5">
                {result.specialDeductionsBreakdown.filter((d) => d.amount > 0).map((d) => (
                  <div key={d.label}>· {d.label}：NT$ {fmt(d.amount)}</div>
                ))}
              </div>
            </div>

            {/* 雙方案比較 */}
            <div className="bg-gray-900 rounded-2xl p-5 border border-gray-800 text-sm">
              <h3 className="text-base font-semibold mb-3 text-gray-200">⚖️ 股利課稅雙方案比較</h3>
              <table className="w-full">
                <thead>
                  <tr className="text-gray-400 text-xs">
                    <th className="text-left py-1">項目</th>
                    <th className="text-right py-1">合併計稅</th>
                    <th className="text-right py-1">分離 28%</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-800">
                  <tr>
                    <td className="py-1.5">課稅所得</td>
                    <td className="text-right">{fmt(result.netTaxableIncomeCombined)}</td>
                    <td className="text-right">{fmt(result.netTaxableIncomeSeparate)}</td>
                  </tr>
                  <tr>
                    <td className="py-1.5">基本應納</td>
                    <td className="text-right">{fmt(result.combinedTaxBeforeCredit)}</td>
                    <td className="text-right">{fmt(result.separateTax - Math.round(input.dividendIncome * 0.28))}</td>
                  </tr>
                  <tr>
                    <td className="py-1.5">股利抵減 / 額外稅</td>
                    <td className="text-right text-green-400">-{fmt(result.dividendCredit)}</td>
                    <td className="text-right text-red-400">+{fmt(Math.round(input.dividendIncome * 0.28))}</td>
                  </tr>
                  <tr className="font-bold">
                    <td className="py-1.5">總稅額</td>
                    <td className={`text-right ${result.chosenMethod === '合併' ? 'text-blue-400' : ''}`}>
                      {fmt(result.combinedTaxAfterCredit)}
                    </td>
                    <td className={`text-right ${result.chosenMethod === '分離' ? 'text-blue-400' : ''}`}>
                      {fmt(result.separateTax)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* 歷年紀錄 */}
            <div className="bg-gray-900 rounded-2xl p-5 border border-gray-800">
              <div className="flex justify-between items-center mb-3">
                <h3 className="text-base font-semibold text-gray-200">📂 歷年紀錄</h3>
                <div className="flex gap-2">
                  <button
                    onClick={handleExport}
                    className="text-xs px-3 py-1.5 bg-gray-700 hover:bg-gray-600 rounded-lg"
                  >
                    匯出 JSON
                  </button>
                  <button
                    onClick={() => setShowImport((x) => !x)}
                    className="text-xs px-3 py-1.5 bg-gray-700 hover:bg-gray-600 rounded-lg"
                  >
                    匯入 JSON
                  </button>
                </div>
              </div>
              {showImport && (
                <div className="mb-3">
                  <textarea
                    value={importText}
                    onChange={(e) => setImportText(e.target.value)}
                    rows={3}
                    placeholder="貼上 JSON 內容..."
                    className="w-full rounded-lg bg-gray-800 border border-gray-700 px-3 py-2 text-xs"
                  />
                  <button
                    onClick={handleImport}
                    className="mt-2 px-3 py-1.5 bg-emerald-700 hover:bg-emerald-600 rounded-lg text-xs"
                  >
                    執行匯入（會覆蓋現有資料）
                  </button>
                </div>
              )}
              {!hydrated || savedList.length === 0 ? (
                <p className="text-sm text-gray-500">尚無紀錄</p>
              ) : (
                <ul className="divide-y divide-gray-800">
                  {savedList.map((r) => (
                    <li key={r.taxYear} className="py-2 flex items-center justify-between">
                      <div>
                        <div className="font-medium">{r.taxYear} 年度</div>
                        <div className="text-xs text-gray-500">
                          稅額 NT$ {fmt(r.result.finalTax)} · 有效 {pct(r.result.effectiveTaxRate)}
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <button
                          onClick={() => handleLoad(r.taxYear)}
                          className="text-xs px-2 py-1 bg-blue-700 hover:bg-blue-600 rounded"
                        >
                          載入
                        </button>
                        <button
                          onClick={() => handleDelete(r.taxYear)}
                          className="text-xs px-2 py-1 bg-red-800 hover:bg-red-700 rounded"
                        >
                          刪除
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        </div>

        <footer className="mt-12 text-center text-xs text-gray-600">
          稅率依 113 年度（2024）。實際申報請以財政部公告為準。資料儲存於本機瀏覽器、未上傳任何伺服器。
        </footer>
      </div>
    </div>
  );
}

function Row({ label, value, highlight = false }: { label: string; value: number; highlight?: boolean }) {
  return (
    <tr className={highlight ? 'font-semibold' : ''}>
      <td className="py-1.5 text-gray-300">{label}</td>
      <td className={`py-1.5 text-right ${value < 0 ? 'text-red-300' : 'text-gray-100'}`}>
        {value < 0 ? '−' : ''}NT$ {fmt(Math.abs(value))}
      </td>
    </tr>
  );
}
