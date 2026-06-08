'use client';

import { useEffect, useMemo, useState } from 'react';
import { calculateTax, defaultInput, type TaxInput, type CustomLine, type DividendLine, type SblLine, computeDividendAmount, computeSblExpense, computeSblWithholding, computeSblNet, TAX_CONSTANTS_114 } from '@/lib/tax';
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
  disabled?: boolean;
}

function NumberField({ label, value, onChange, hint, step = 1000, disabled }: NumberFieldProps) {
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
        disabled={disabled}
        className="rounded-lg bg-gray-800 border border-gray-700 px-3 py-2 text-white focus:border-blue-500 focus:outline-none disabled:opacity-50"
        placeholder="0"
      />
      {hint && <span className="text-xs text-gray-500">{hint}</span>}
    </div>
  );
}

function DividendLines({
  lines,
  onChange,
}: {
  lines: DividendLine[];
  onChange: (v: DividendLine[]) => void;
}) {
  function update(i: number, patch: Partial<DividendLine>) {
    const next = lines.slice();
    next[i] = { ...next[i], ...patch };
    onChange(next);
  }
  function add() {
    onChange([...lines, { label: '', perShare: 0, lots: 0 }]);
  }
  function remove(i: number) {
    onChange(lines.filter((_, idx) => idx !== i));
  }
  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-sm font-semibold text-yellow-300">💵 股息（每檔股票一筆）</h3>
        <button onClick={add} className="text-xs px-2 py-1 bg-gray-700 hover:bg-gray-600 rounded">
          + 新增股票
        </button>
      </div>
      <p className="text-xs text-gray-500 mb-2">填配息 元/股 跟 張數，系統自動算金額（× 1000 股/張）</p>
      {lines.length === 0 && <p className="text-xs text-gray-600 italic">(空)</p>}
      <div className="space-y-2">
        {lines.map((line, i) => {
          const amt = computeDividendAmount(line);
          return (
            <div key={i} className="grid grid-cols-[1fr_90px_70px_120px_28px] gap-2 items-center">
              <input
                type="text"
                value={line.label}
                onChange={(e) => update(i, { label: e.target.value })}
                placeholder="股票名稱 (例: 強茂)"
                className="rounded-lg bg-gray-800 border border-gray-700 px-3 py-1.5 text-sm text-white"
              />
              <input
                type="number"
                step={0.01}
                value={line.perShare === 0 ? '' : line.perShare}
                onChange={(e) => update(i, { perShare: parseFloat(e.target.value || '0') || 0 })}
                placeholder="元/股"
                className="rounded-lg bg-gray-800 border border-gray-700 px-2 py-1.5 text-sm text-white text-right"
              />
              <input
                type="number"
                step={1}
                value={line.lots === 0 ? '' : line.lots}
                onChange={(e) => update(i, { lots: parseInt(e.target.value || '0', 10) || 0 })}
                placeholder="張數"
                className="rounded-lg bg-gray-800 border border-gray-700 px-2 py-1.5 text-sm text-white text-right"
              />
              <div className="text-sm text-yellow-200 text-right pr-1">
                NT$ {amt.toLocaleString()}
              </div>
              <button
                onClick={() => remove(i)}
                className="px-2 py-1 bg-red-800 hover:bg-red-700 rounded text-xs"
              >
                ✕
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function SblLines({
  lines,
  onChange,
}: {
  lines: SblLine[];
  onChange: (v: SblLine[]) => void;
}) {
  function update(i: number, patch: Partial<SblLine>) {
    const next = lines.slice();
    next[i] = { ...next[i], ...patch };
    onChange(next);
  }
  function add() {
    onChange([...lines, { label: '', grossAmount: 0 }]);
  }
  function remove(i: number) {
    onChange(lines.filter((_, idx) => idx !== i));
  }
  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-sm font-semibold text-yellow-300">🔗 借券收入（每檔股票一筆）</h3>
        <button onClick={add} className="text-xs px-2 py-1 bg-gray-700 hover:bg-gray-600 rounded">
          + 新增股票
        </button>
      </div>
      <p className="text-xs text-gray-500 mb-2">
        填毛收入：自動算 20% 券商手續費當必要費用；單筆 ≥ 20,000 自動算 10% 預扣稅 (加進已預扣)
      </p>
      {lines.length === 0 && <p className="text-xs text-gray-600 italic">(空)</p>}
      <div className="space-y-2">
        {lines.map((line, i) => {
          const exp = computeSblExpense(line);
          const net = computeSblNet(line);
          const wh = computeSblWithholding(line);
          return (
            <div key={i} className="space-y-1">
              <div className="grid grid-cols-[1fr_140px_28px] gap-2 items-center">
                <input
                  type="text"
                  value={line.label}
                  onChange={(e) => update(i, { label: e.target.value })}
                  placeholder="股票名稱 (例: 強茂)"
                  className="rounded-lg bg-gray-800 border border-gray-700 px-3 py-1.5 text-sm text-white"
                />
                <input
                  type="number"
                  step={100}
                  value={line.grossAmount === 0 ? '' : line.grossAmount}
                  onChange={(e) => update(i, { grossAmount: parseInt(e.target.value || '0', 10) || 0 })}
                  placeholder="毛收入"
                  className="rounded-lg bg-gray-800 border border-gray-700 px-2 py-1.5 text-sm text-white text-right"
                />
                <button
                  onClick={() => remove(i)}
                  className="px-2 py-1 bg-red-800 hover:bg-red-700 rounded text-xs"
                >
                  ✕
                </button>
              </div>
              {line.grossAmount > 0 && (
                <div className="pl-2 text-xs text-gray-500 grid grid-cols-3 gap-2">
                  <div>手續費 20%：−NT$ {exp.toLocaleString()}</div>
                  <div className="text-yellow-200">淨所得：NT$ {net.toLocaleString()}</div>
                  <div>預扣 10%：{wh > 0 ? `NT$ ${wh.toLocaleString()}` : '— (< 20,000)'}</div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function CustomLines({
  title,
  lines,
  onChange,
  hint,
  color,
}: {
  title: string;
  lines: CustomLine[];
  onChange: (v: CustomLine[]) => void;
  hint?: string;
  color?: string;
}) {
  function update(i: number, patch: Partial<CustomLine>) {
    const next = lines.slice();
    next[i] = { ...next[i], ...patch };
    onChange(next);
  }
  function add() {
    onChange([...lines, { label: '', amount: 0 }]);
  }
  function remove(i: number) {
    onChange(lines.filter((_, idx) => idx !== i));
  }
  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <h3 className={`text-sm font-semibold ${color ?? 'text-gray-300'}`}>{title}</h3>
        <button onClick={add} className="text-xs px-2 py-1 bg-gray-700 hover:bg-gray-600 rounded">
          + 新增
        </button>
      </div>
      {hint && <p className="text-xs text-gray-500 mb-2">{hint}</p>}
      {lines.length === 0 && <p className="text-xs text-gray-600 italic">(空)</p>}
      <div className="space-y-2">
        {lines.map((line, i) => (
          <div key={i} className="flex gap-2">
            <input
              type="text"
              value={line.label}
              onChange={(e) => update(i, { label: e.target.value })}
              placeholder="項目名稱"
              className="flex-1 rounded-lg bg-gray-800 border border-gray-700 px-3 py-1.5 text-sm text-white"
            />
            <input
              type="number"
              value={line.amount === 0 ? '' : line.amount}
              onChange={(e) => update(i, { amount: parseInt(e.target.value || '0', 10) || 0 })}
              placeholder="金額"
              className="w-32 rounded-lg bg-gray-800 border border-gray-700 px-3 py-1.5 text-sm text-white"
            />
            <button
              onClick={() => remove(i)}
              className="px-2 py-1 bg-red-800 hover:bg-red-700 rounded text-xs"
            >
              ✕
            </button>
          </div>
        ))}
      </div>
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
      // Merge with default to handle records saved with older schema
      setInput({ ...defaultInput(year), ...r.input });
      setNote(r.note ?? '');
    }
  }

  function handleSave() {
    saveRecord({ taxYear: input.taxYear, input, result, note: note || undefined });
    setSavedList(loadAllRecords());
  }

  function handleDelete(year: number) {
    if (!confirm(`確定刪除 ${year} 年度的紀錄？`)) return;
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

  const taxAmount = Math.abs(result.finalTax);
  const isRefund = result.finalTax < 0;

  return (
    <div className="min-h-screen bg-gray-950 text-white">
      <div className="max-w-6xl mx-auto px-4 py-8">
        <header className="mb-8">
          <h1 className="text-3xl font-bold">所得稅試算 ・ 台灣綜合所得稅</h1>
          <p className="text-gray-400 mt-1">{TAX_CONSTANTS_114.yearLabel}・依年份儲存於本機瀏覽器 localStorage</p>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* === 輸入區 === */}
          <section className="space-y-6">
            {/* 基本資訊 */}
            <div className="bg-gray-900 rounded-2xl p-5 border border-gray-800">
              <h2 className="text-lg font-semibold mb-4 text-blue-400">📅 基本資訊</h2>
              <div className="grid grid-cols-2 gap-4">
                <NumberField label="稅務年度（民國）" value={input.taxYear} onChange={(v) => update('taxYear', v)} step={1} />
                <NumberField
                  label="一般受扶養人數"
                  value={input.dependentsCount}
                  onChange={(v) => update('dependentsCount', v)}
                  hint="子女、70 歲以下親屬"
                  step={1}
                />
                <NumberField
                  label="70+ 受扶養直系尊親屬"
                  value={input.dependentsOver70}
                  onChange={(v) => update('dependentsOver70', v)}
                  hint="每人免稅額 138,000"
                  step={1}
                />
              </div>
              <div className="mt-3 flex flex-col gap-2">
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={input.isMarried}
                    onChange={(e) => update('isMarried', e.target.checked)}
                    className="w-4 h-4"
                  />
                  已婚（夫妻合併申報）
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={input.selfOver70}
                    onChange={(e) => update('selfOver70', e.target.checked)}
                    className="w-4 h-4"
                  />
                  本人 70 歲以上（免稅額 138,000）
                </label>
              </div>
            </div>

            {/* 薪資所得 */}
            <div className="bg-gray-900 rounded-2xl p-5 border border-gray-800">
              <h2 className="text-lg font-semibold mb-4 text-green-400">💰 薪資所得</h2>
              <div className="grid grid-cols-2 gap-4">
                <NumberField label="月底薪" value={input.baseSalaryMonthly} onChange={(v) => update('baseSalaryMonthly', v)} hint="每月底薪（年薪 = ×12）" />
                <NumberField
                  label="公司認股補助／月"
                  value={input.stockSubsidyMonthly}
                  onChange={(v) => update('stockSubsidyMonthly', v)}
                  hint="員工購股、公司每月補貼金額（×12 計入薪資所得）"
                />
                <NumberField
                  label="自提退休金 %"
                  value={input.voluntaryPensionRate}
                  onChange={(v) => update('voluntaryPensionRate', v)}
                  hint="0-6 (上限 6%、免稅)"
                  step={1}
                />
              </div>

              {/* 三節獎金 */}
              <div className="mt-5">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-sm font-semibold text-green-300">🎁 三節獎金</h3>
                  <label className="text-xs flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={input.festivalBonusAuto}
                      onChange={(e) => update('festivalBonusAuto', e.target.checked)}
                      className="w-3.5 h-3.5"
                    />
                    自動：春節 1 月 + 端午 0.5 月 + 中秋 0.5 月
                  </label>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <NumberField
                    label="春節 (1 月底薪)"
                    value={input.festivalBonusAuto ? input.baseSalaryMonthly * 1 : input.springBonus}
                    onChange={(v) => update('springBonus', v)}
                    disabled={input.festivalBonusAuto}
                  />
                  <NumberField
                    label="端午 (0.5 月底薪)"
                    value={input.festivalBonusAuto ? Math.round(input.baseSalaryMonthly * 0.5) : input.dragonBoatBonus}
                    onChange={(v) => update('dragonBoatBonus', v)}
                    disabled={input.festivalBonusAuto}
                  />
                  <NumberField
                    label="中秋 (0.5 月底薪)"
                    value={input.festivalBonusAuto ? Math.round(input.baseSalaryMonthly * 0.5) : input.midAutumnBonus}
                    onChange={(v) => update('midAutumnBonus', v)}
                    disabled={input.festivalBonusAuto}
                  />
                </div>
              </div>

              {/* 分紅（多筆） */}
              <div className="mt-5">
                <CustomLines
                  title="🎉 分紅（年度，可分多筆）"
                  lines={input.dividendBonusLines}
                  onChange={(v) => update('dividendBonusLines', v)}
                  hint="公司分好幾包發、逐筆填入，會自動加總"
                  color="text-green-300"
                />
              </div>

              {/* 績效（多筆） */}
              <div className="mt-5">
                <CustomLines
                  title="⭐ 績效獎金（可分多筆）"
                  lines={input.performanceBonusLines}
                  onChange={(v) => update('performanceBonusLines', v)}
                  hint="季 / 半年 / 專案績效獎，逐筆填入"
                  color="text-green-300"
                />
              </div>
            </div>

            {/* 投資/利息 */}
            <div className="bg-gray-900 rounded-2xl p-5 border border-gray-800">
              <h2 className="text-lg font-semibold mb-4 text-yellow-400">📈 投資 / 利息 / 借券</h2>
              <NumberField label="利息收入（全年）" value={input.interestIncome} onChange={(v) => update('interestIncome', v)} hint="銀行存款、債券利息" />

              {/* 股息（多筆） */}
              <div className="mt-5">
                <DividendLines
                  lines={input.dividendIncomeLines}
                  onChange={(v) => update('dividendIncomeLines', v)}
                />
              </div>

              {/* 借券收入（多筆） */}
              <div className="mt-5">
                <SblLines
                  lines={input.sblIncomeLines}
                  onChange={(v) => update('sblIncomeLines', v)}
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

            {/* 預扣 */}
            <div className="bg-gray-900 rounded-2xl p-5 border border-gray-800">
              <h2 className="text-lg font-semibold mb-4 text-orange-400">🧾 已預扣 / 已繳稅</h2>
              <NumberField
                label="預扣所得稅（手填、不含借券）"
                value={input.withholdingTax}
                onChange={(v) => update('withholdingTax', v)}
                hint="其他扣繳憑單上的扣繳稅額；借券 10% 預扣會自動加總"
              />
              {result.sblWithholdingComputed > 0 && (
                <div className="mt-2 text-xs text-orange-300">
                  + 借券自動預扣（≥ 20,000 部分）：NT$ {fmt(result.sblWithholdingComputed)}
                  <br />
                  <span className="text-gray-400">→ 總已預扣 NT$ {fmt(input.withholdingTax + result.sblWithholdingComputed)}</span>
                </div>
              )}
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
                <NumberField label="人身保險費（不含健保）" value={input.insurancePremiums} onChange={(v) => update('insurancePremiums', v)} hint="每人上限 24,000" />
                <NumberField
                  label="全民健保費（每月）"
                  value={input.nhiPremiumAuto ? Math.round(input.baseSalaryMonthly * 0.01551) : input.nhiPremiumMonthly}
                  onChange={(v) => update('nhiPremiumMonthly', v)}
                  hint="看投保級距、不一定是底薪 (自動年化 ×12)"
                  disabled={input.nhiPremiumAuto}
                />
                <NumberField label="醫療費" value={input.medicalExpenses} onChange={(v) => update('medicalExpenses', v)} hint="實際支出、無上限" />
                <NumberField label="房貸利息（自用住宅）" value={input.mortgageInterestPaid} onChange={(v) => update('mortgageInterestPaid', v)} hint="上限 30 萬、扣 27 萬儲蓄投資後" />
                <NumberField label="房屋租金支出" value={input.rentPayment} onChange={(v) => update('rentPayment', v)} hint="上限 18 萬、與房貸擇高" />
                <NumberField label="災害損失" value={input.disasterLoss} onChange={(v) => update('disasterLoss', v)} />
              </div>
              <label className="flex items-center gap-2 mt-3 text-sm">
                <input
                  type="checkbox"
                  checked={input.nhiPremiumAuto}
                  onChange={(e) => update('nhiPremiumAuto', e.target.checked)}
                  className="w-4 h-4"
                />
                自動用月薪 × 1.551% 估算月健保費（114 年費率、粗估）— 取消改自己填月費（× 12 年化）
              </label>
              <div className="mt-4">
                <CustomLines
                  title="自訂列舉扣除項目"
                  lines={input.customDeductions}
                  onChange={(v) => update('customDeductions', v)}
                  hint="可加：捐贈、學費（私校）、其他證明文件支出"
                  color="text-purple-300"
                />
              </div>
            </div>

            {/* 特別扣除 */}
            <div className="bg-gray-900 rounded-2xl p-5 border border-gray-800">
              <h2 className="text-lg font-semibold mb-4 text-pink-400">⭐ 特別扣除額</h2>
              <div className="grid grid-cols-2 gap-4">
                <NumberField label="大專以上在學人數" value={input.studentsCount} onChange={(v) => update('studentsCount', v)} hint="每人 25,000" step={1} />
                <NumberField label="6 歲以下幼兒人數" value={input.preschoolersCount} onChange={(v) => update('preschoolersCount', v)} hint="首位 15 萬、第 2 位起 22.5 萬 (113 起擴大為 6 歲)" step={1} />
                <NumberField label="長照需求人數" value={input.longTermCareCount} onChange={(v) => update('longTermCareCount', v)} hint="每人 18 萬 (113 年起調高)" step={1} />
              </div>
              <label className="flex items-center gap-2 mt-3 text-sm">
                <input
                  type="checkbox"
                  checked={input.hasDisability}
                  onChange={(e) => update('hasDisability', e.target.checked)}
                  className="w-4 h-4"
                />
                身心障礙（自己/扶養親屬，218,000）
              </label>
            </div>

            {/* 自訂其他所得 */}
            <div className="bg-gray-900 rounded-2xl p-5 border border-gray-800">
              <h2 className="text-lg font-semibold mb-4 text-cyan-400">➕ 其他所得（自訂）</h2>
              <CustomLines
                title="自訂其他收入項目"
                lines={input.customIncomes}
                onChange={(v) => update('customIncomes', v)}
                hint="可加：稿費、版稅、租金、業外收入等"
                color="text-cyan-300"
              />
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
                <button onClick={handleSave} className="px-4 py-2 bg-blue-600 hover:bg-blue-500 rounded-lg font-medium">
                  💾 儲存 / 覆蓋本年度
                </button>
              </div>
            </div>
          </section>

          {/* === 結果區 === */}
          <section className="space-y-6 lg:sticky lg:top-4 lg:self-start lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto">
            {/* 應繳稅額 */}
            <div className={`bg-gradient-to-br ${isRefund ? 'from-emerald-900 to-green-900 border-emerald-700' : 'from-blue-900 to-indigo-900 border-blue-700'} rounded-2xl p-6 border`}>
              <div className="text-sm opacity-80">
                {input.taxYear} 年度 {isRefund ? '應退稅' : '應補繳'}
              </div>
              <div className="text-5xl font-bold mt-1">
                {isRefund ? '退 NT$ ' : 'NT$ '}{fmt(taxAmount)}
              </div>
              <div className="text-sm opacity-80 mt-2">
                有效稅率 {pct(result.effectiveTaxRate)} · 採 <strong>{result.chosenMethod}</strong> 計稅
              </div>
              <div className="mt-3 text-xs opacity-80 grid grid-cols-2 gap-1">
                <div>應納稅額：NT$ {fmt(Math.max(0, result.taxBeforeWithholding))}</div>
                <div>
                  已預扣：−NT$ {fmt(result.withholdingApplied)}
                  {result.sblWithholdingComputed > 0 && (
                    <span className="text-xs opacity-70"> (含借券 {fmt(result.sblWithholdingComputed)})</span>
                  )}
                </div>
              </div>
            </div>

            {/* 計算明細 */}
            <div className="bg-gray-900 rounded-2xl p-5 border border-gray-800 text-sm">
              <h3 className="text-base font-semibold mb-3 text-gray-200">📋 計算明細</h3>
              <table className="w-full">
                <tbody className="divide-y divide-gray-800">
                  {/* 薪資毛額分項 */}
                  <Row label="月底薪 × 12" value={result.baseSalaryAnnual} indent />
                  {result.stockSubsidyAnnual > 0 && (
                    <Row label={`公司認股補助 ${fmt(input.stockSubsidyMonthly)} × 12`} value={result.stockSubsidyAnnual} indent />
                  )}
                  {result.bonusesTotal > 0 && (
                    <Row label="分紅（年度合計）" value={result.bonusesTotal} indent />
                  )}
                  {result.performanceBonusTotal > 0 && (
                    <Row label="績效獎金（合計）" value={result.performanceBonusTotal} indent />
                  )}
                  {result.festivalBonusComputed > 0 && (
                    <Row
                      label={`三節獎金（春 ${fmt(result.springBonusComputed)} + 端 ${fmt(result.dragonBoatBonusComputed)} + 中 ${fmt(result.midAutumnBonusComputed)}）`}
                      value={result.festivalBonusComputed}
                      indent
                    />
                  )}
                  <Row label="薪資毛額（小計）" value={result.grossSalary} highlight />

                  <Row
                    label={`自提退休金 ${input.voluntaryPensionRate}%（免稅、雇主已先扣）`}
                    value={-result.voluntaryPensionDeduction}
                  />
                  <Row label="應稅薪資" value={result.taxableSalary} highlight />

                  {/* 其他所得 */}
                  <Row label="股利收入合計" value={result.dividendIncomeTotal} />
                  {result.supplementaryNhiOnDividend > 0 && (
                    <Row label="↳ 含代扣股利二代健保 2.11% (已自動加入健保費列舉)" value={-result.supplementaryNhiOnDividend} indent />
                  )}
                  <Row label="利息收入" value={input.interestIncome} />
                  <Row
                    label={`借券毛收入合計 ${fmt(result.sblIncomeTotal)}、扣必要費用 ${fmt(result.sblExpensesComputed)}`}
                    value={result.sblNetIncome}
                  />
                  {result.otherIncomesTotal > 0 && (
                    <Row label="自訂其他所得" value={result.otherIncomesTotal} />
                  )}
                  <Row label="總所得" value={result.totalIncome} highlight />
                  <Row label="免稅額合計" value={-result.exemptionTotal} />
                  <Row label={`扣除額（${result.deductionMethod}）`} value={-result.effectiveDeduction} />
                  <Row label="特別扣除額合計" value={-result.specialDeductionsTotal} />
                </tbody>
              </table>
              {/* 多筆股息明細 */}
              {input.dividendIncomeLines.filter((l) => computeDividendAmount(l) > 0).length > 0 && (
                <div className="mt-2 pl-4 text-xs text-gray-500 space-y-0.5">
                  <div className="font-semibold text-gray-400">股息明細：</div>
                  {input.dividendIncomeLines.filter((l) => computeDividendAmount(l) > 0).map((l, i) => (
                    <div key={`div-${i}`}>
                      · {l.label || `第 ${i + 1} 檔`}：{l.perShare} 元/股 × {l.lots} 張 = NT$ {fmt(computeDividendAmount(l))}
                    </div>
                  ))}
                </div>
              )}
              {/* 多筆借券明細 */}
              {input.sblIncomeLines.filter((l) => (l.grossAmount || 0) > 0).length > 0 && (
                <div className="mt-2 pl-4 text-xs text-gray-500 space-y-0.5">
                  <div className="font-semibold text-gray-400">借券明細：</div>
                  {input.sblIncomeLines.filter((l) => (l.grossAmount || 0) > 0).map((l, i) => {
                    const exp = computeSblExpense(l);
                    const net = computeSblNet(l);
                    const wh = computeSblWithholding(l);
                    return (
                      <div key={`sbl-${i}`}>
                        · {l.label || `第 ${i + 1} 檔`}：毛 NT$ {fmt(l.grossAmount)} − 手續費 {fmt(exp)} = NT$ {fmt(net)}
                        {wh > 0 && ` (預扣 ${fmt(wh)})`}
                      </div>
                    );
                  })}
                </div>
              )}
              {/* 多筆分紅明細 */}
              {input.dividendBonusLines.filter((l) => l.amount > 0).length > 0 && (
                <div className="mt-2 pl-4 text-xs text-gray-500 space-y-0.5">
                  <div className="font-semibold text-gray-400">分紅明細：</div>
                  {input.dividendBonusLines.filter((l) => l.amount > 0).map((l, i) => (
                    <div key={`bonus-${i}`}>· {l.label || `第 ${i + 1} 筆`}：NT$ {fmt(l.amount)}</div>
                  ))}
                </div>
              )}
              {/* 多筆績效明細 */}
              {input.performanceBonusLines.filter((l) => l.amount > 0).length > 0 && (
                <div className="mt-2 pl-4 text-xs text-gray-500 space-y-0.5">
                  <div className="font-semibold text-gray-400">績效明細：</div>
                  {input.performanceBonusLines.filter((l) => l.amount > 0).map((l, i) => (
                    <div key={`perf-${i}`}>· {l.label || `第 ${i + 1} 筆`}：NT$ {fmt(l.amount)}</div>
                  ))}
                </div>
              )}
              {result.deductionMethod === '列舉扣除' && result.itemizedBreakdown.length > 0 && (
                <div className="mt-2 pl-4 text-xs text-gray-500 space-y-0.5">
                  {result.itemizedBreakdown.map((d) => (
                    <div key={d.label}>· {d.label}：NT$ {fmt(d.amount)}</div>
                  ))}
                </div>
              )}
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
                    <td className="py-1.5">股利抵減/額外稅</td>
                    <td className="text-right text-green-400">−{fmt(result.dividendCredit)}</td>
                    <td className="text-right text-red-400">+{fmt(Math.round(result.dividendIncomeTotal * 0.28))}</td>
                  </tr>
                  <tr className="font-bold">
                    <td className="py-1.5">總稅額</td>
                    <td className={`text-right ${result.chosenMethod === '合併' ? 'text-blue-400' : ''}`}>{fmt(result.combinedTaxAfterCredit)}</td>
                    <td className={`text-right ${result.chosenMethod === '分離' ? 'text-blue-400' : ''}`}>{fmt(result.separateTax)}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* 歷年紀錄 */}
            <div className="bg-gray-900 rounded-2xl p-5 border border-gray-800">
              <div className="flex justify-between items-center mb-3">
                <h3 className="text-base font-semibold text-gray-200">📂 歷年紀錄</h3>
                <div className="flex gap-2">
                  <button onClick={handleExport} className="text-xs px-3 py-1.5 bg-gray-700 hover:bg-gray-600 rounded-lg">匯出 JSON</button>
                  <button onClick={() => setShowImport((x) => !x)} className="text-xs px-3 py-1.5 bg-gray-700 hover:bg-gray-600 rounded-lg">匯入 JSON</button>
                </div>
              </div>
              {showImport && (
                <div className="mb-3">
                  <textarea value={importText} onChange={(e) => setImportText(e.target.value)} rows={3} placeholder="貼上 JSON 內容..." className="w-full rounded-lg bg-gray-800 border border-gray-700 px-3 py-2 text-xs" />
                  <button onClick={handleImport} className="mt-2 px-3 py-1.5 bg-emerald-700 hover:bg-emerald-600 rounded-lg text-xs">執行匯入（會覆蓋現有資料）</button>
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
                        <button onClick={() => handleLoad(r.taxYear)} className="text-xs px-2 py-1 bg-blue-700 hover:bg-blue-600 rounded">載入</button>
                        <button onClick={() => handleDelete(r.taxYear)} className="text-xs px-2 py-1 bg-red-800 hover:bg-red-700 rounded">刪除</button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        </div>

        <footer className="mt-12 text-center text-xs text-gray-600">
          稅率依 114 年度（2025）。實際申報請以財政部公告為準。資料儲存於本機瀏覽器、未上傳任何伺服器。
        </footer>
      </div>
    </div>
  );
}

function Row({ label, value, highlight = false, indent = false }: { label: string; value: number; highlight?: boolean; indent?: boolean }) {
  return (
    <tr className={highlight ? 'font-semibold' : ''}>
      <td className={`py-1.5 ${indent ? 'pl-4 text-gray-400 text-xs' : 'text-gray-300'}`}>{label}</td>
      <td className={`py-1.5 text-right ${value < 0 ? 'text-red-300' : 'text-gray-100'} ${indent ? 'text-xs' : ''}`}>{value < 0 ? '−' : ''}NT$ {fmt(Math.abs(value))}</td>
    </tr>
  );
}
