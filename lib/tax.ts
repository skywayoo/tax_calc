// Taiwan 個人綜合所得稅 試算引擎 (114 年度 / 2025 年發生、115年5月申報)
//
// 規則參考：財政部 https://www.dot.gov.tw/
// 114 年度數字：因 CPI 上漲未達 3% 門檻，財政部公告維持與 113 年度相同。

export const TAX_CONSTANTS_114 = {
  yearLabel: '114 年度（2025 年發生、115/05 申報）',

  // 免稅額 (114 年度官方公告)
  personalExemption: 97_000,
  personalExemption70plus: 145_500,

  // 標準扣除額
  standardDeductionSingle: 131_000,
  standardDeductionMarried: 262_000,

  // 特別扣除額
  salaryDeductionMax: 218_000,
  savingsInvestmentDeductionMax: 270_000,
  disabilityDeduction: 218_000,
  tuitionDeduction: 25_000,
  preschoolDeductionFirst: 150_000,
  preschoolDeductionExtra: 225_000,
  longTermCareDeduction: 180_000,

  // 列舉扣除額上限
  insurancePremiumPerPerson: 24_000, // 人身保險費上限/每人/年（不含健保）
  // 全民健保費：無上限、可全額列舉
  mortgageInterestMax: 300_000,
  rentPaymentMax: 180_000,

  // 稅率級距 (114 年度同 113)
  brackets: [
    { upper: 590_000, rate: 0.05, deduction: 0 },
    { upper: 1_330_000, rate: 0.12, deduction: 41_300 },
    { upper: 2_660_000, rate: 0.20, deduction: 147_600 },
    { upper: 4_980_000, rate: 0.30, deduction: 413_600 },
    { upper: Infinity, rate: 0.40, deduction: 911_600 },
  ],

  dividendSeparateRate: 0.28,
  dividendCombinedCreditRate: 0.085,
  dividendCombinedCreditCap: 80_000,

  voluntaryPensionMaxRate: 0.06,

  // 健保費 — 113-114 一般受僱者自付率約 1.551%
  // = 5.17% × 30%(勞工負擔比例)；簡化為單一級距 × 月薪
  nhiEmployeeRate: 0.01551,

  // 借券收入 — 屬租賃所得、可扣手續費等必要費用
  sblWithholdingThreshold: 20_010, // 單筆超過此金額、券商代扣 10%
  sblWithholdingRate: 0.10,
  sblDefaultExpenseRate: 0.30, // 實務上常用「30% 必要費用」推算

  // 二代健保補充保費 (股利)
  supplementaryNhiRate: 0.0211, // 2.11%
  supplementaryNhiThreshold: 20_000, // 單次股利 >= 此金額才代扣
} as const;

// Keep old name for backwards-compat (just an alias).
export const TAX_CONSTANTS_2024 = TAX_CONSTANTS_114;

export interface CustomLine {
  label: string;
  amount: number;
}

// 股息 line：用 元/股 × 張數 自動算金額（1 張 = 1000 股）
export interface DividendLine {
  label: string;
  perShare: number; // 每股配息（元）
  lots: number; // 持股張數
}

export function computeDividendAmount(line: DividendLine): number {
  return Math.round((line.perShare || 0) * (line.lots || 0) * 1000);
}

// 借券 line：填毛收入，自動算 20% 券商手續費 + 10% 預扣（≥ 20,000）
export interface SblLine {
  label: string;
  grossAmount: number; // 借券毛收入（券商寄發扣繳憑單金額）
}

export function computeSblExpense(line: SblLine): number {
  // 券商抽 20% 手續費
  return Math.round((line.grossAmount || 0) * 0.20);
}
export function computeSblWithholding(line: SblLine): number {
  // 給付 ≥ 20,000 → 券商代扣 10% 所得稅 (以毛額計算)
  const gross = line.grossAmount || 0;
  return gross >= 20_000 ? Math.round(gross * 0.10) : 0;
}
export function computeSblNet(line: SblLine): number {
  return (line.grossAmount || 0) - computeSblExpense(line);
}

export interface TaxInput {
  taxYear: number;

  // 個人狀態
  isMarried: boolean;
  dependentsCount: number; // 一般受扶養親屬（70 歲以下、含子女）
  dependentsOver70: number; // 70+ 受扶養直系尊親屬
  selfOver70: boolean; // 本人是否 70 歲以上

  // 所得 — 薪資類
  baseSalaryMonthly: number;
  // legacy 單筆 (保留向下相容)
  bonuses: number;
  performanceBonus: number;
  // 多筆輸入（年度分紅、績效獎金分多包發）
  dividendBonusLines: CustomLine[]; // 分紅（年度），公司分好幾包發
  performanceBonusLines: CustomLine[]; // 績效獎金，公司分好幾包發
  // 三節分開：春節 1 月、端午 0.5 月、中秋 0.5 月（auto 模式用月底薪倍數帶入）
  festivalBonus: number; // legacy 三節合計（保留向下相容、auto=false 才看得到）
  springBonus: number; // 春節獎金
  dragonBoatBonus: number; // 端午獎金
  midAutumnBonus: number; // 中秋獎金
  festivalBonusAuto: boolean; // true = 自動：春節 1 月 + 端午 0.5 月 + 中秋 0.5 月
  stockSubsidyMonthly: number; // 公司每月認股補助 (員工購股、雇主補貼那部分)
  voluntaryPensionRate: number;

  // 所得 — 投資/利息
  dividendIncome: number; // legacy 單筆股息合計
  dividendIncomeLines: DividendLine[]; // 多檔股票股息（每檔一筆，元/股 × 張數）
  interestIncome: number;

  // 所得 — 借券（租賃所得）
  sblIncome: number; // legacy 單筆借券合計
  sblIncomeLines: SblLine[]; // 多檔股票借券（每檔一筆，自動算 20% 費用 + 10% 預扣）
  sblExpenses: number; // 必要費用 (手續費等)；空白會用 30% 自動估
  sblExpensesAuto: boolean; // true = 用 30% 自動算

  // 預扣所得稅（borrower/券商代扣等）
  withholdingTax: number;

  // 房貸
  mortgageInterestPaid: number;

  // 列舉扣除（不含捐贈）
  insurancePremiums: number; // 人身保險費（含勞保但不含健保）
  nhiPremium: number; // 全民健保費年額（legacy 直接填）
  nhiPremiumMonthly: number; // 每月健保費（× 12 自動年化、看投保級距）
  nhiPremiumAuto: boolean; // true = 用月薪 × 1.551% × 12 自動估 (粗估)
  medicalExpenses: number;
  rentPayment: number;
  disasterLoss: number;

  // 自訂列舉扣除（其他項目）
  customDeductions: CustomLine[];
  // 自訂其他所得（非薪資、非股利）
  customIncomes: CustomLine[];

  // 特別扣除
  hasDisability: boolean;
  studentsCount: number;
  preschoolersCount: number;
  longTermCareCount: number;

  // 選項
  useItemizedDeduction: boolean;
  dividendTaxMethod: 'combined' | 'separate' | 'auto';
}

export interface TaxBreakdown {
  // 薪資
  grossSalary: number;
  baseSalaryAnnual: number;
  stockSubsidyAnnual: number;
  bonusesTotal: number; // 分紅合計（legacy + lines）
  performanceBonusTotal: number; // 績效合計（legacy + lines）
  festivalBonusComputed: number; // 三節獎金合計（春+端+中）
  springBonusComputed: number;
  dragonBoatBonusComputed: number;
  midAutumnBonusComputed: number;
  voluntaryPensionDeduction: number;
  taxableSalary: number;
  salarySpecialDeduction: number;

  // 健保(自動)
  nhiPremiumComputed: number;

  // 借券
  sblIncomeTotal: number; // 借券收入合計（毛）
  sblNetIncome: number; // 借券收入 - 必要費用
  sblExpensesComputed: number;
  sblWithholdingComputed: number; // 借券自動預扣 10%（單筆 ≥ 20,000）

  // 股息
  dividendIncomeTotal: number;
  // 二代健保補充保費（股利代扣 2.11%，自動加入健保費列舉扣除）
  supplementaryNhiOnDividend: number;

  // 其他所得加總
  otherIncomesTotal: number;

  // 利息
  savingsInvestmentDeduction: number;

  // 扣除額
  exemptionTotal: number;
  standardDeduction: number;
  itemizedDeductionTotal: number;
  effectiveDeduction: number;
  deductionMethod: '標準扣除' | '列舉扣除';
  itemizedBreakdown: { label: string; amount: number }[];

  specialDeductionsTotal: number;
  specialDeductionsBreakdown: { label: string; amount: number }[];

  // 課稅所得
  netTaxableIncomeCombined: number;
  netTaxableIncomeSeparate: number;

  // 稅額
  combinedTaxBeforeCredit: number;
  dividendCredit: number;
  combinedTaxAfterCredit: number;
  separateTax: number;
  taxBeforeWithholding: number; // 採用方案後、扣預扣稅前
  withholdingApplied: number;
  finalTax: number; // 補繳(正) 或 退稅(負)
  chosenMethod: '合併' | '分離';

  // 比例
  totalIncome: number;
  effectiveTaxRate: number;
}

function computeProgressiveTax(taxable: number, brackets: typeof TAX_CONSTANTS_114.brackets): number {
  if (taxable <= 0) return 0;
  for (const b of brackets) {
    if (taxable <= b.upper) {
      return Math.max(0, Math.round(taxable * b.rate - b.deduction));
    }
  }
  return 0;
}

export function calculateTax(input: TaxInput): TaxBreakdown {
  const C = TAX_CONSTANTS_114;

  // 1. 薪資毛額（含公司每月認股補助；三節分春節/端午/中秋；分紅/績效多筆彙總）
  const baseSalaryAnnual = input.baseSalaryMonthly * 12;
  const stockSubsidyAnnual = input.stockSubsidyMonthly * 12;
  const bonusLinesTotal = (input.dividendBonusLines || []).reduce((s, x) => s + (x.amount || 0), 0);
  const bonusesTotal = input.bonuses + bonusLinesTotal;
  const perfLinesTotal = (input.performanceBonusLines || []).reduce((s, x) => s + (x.amount || 0), 0);
  const performanceBonusTotal = input.performanceBonus + perfLinesTotal;
  const springBonusComputed = input.festivalBonusAuto
    ? input.baseSalaryMonthly * 1
    : input.springBonus;
  const dragonBoatBonusComputed = input.festivalBonusAuto
    ? Math.round(input.baseSalaryMonthly * 0.5)
    : input.dragonBoatBonus;
  const midAutumnBonusComputed = input.festivalBonusAuto
    ? Math.round(input.baseSalaryMonthly * 0.5)
    : input.midAutumnBonus;
  const festivalBonusComputed =
    springBonusComputed + dragonBoatBonusComputed + midAutumnBonusComputed;
  const grossSalary =
    baseSalaryAnnual +
    bonusesTotal +
    performanceBonusTotal +
    festivalBonusComputed +
    stockSubsidyAnnual;

  // 2. 自提退休金（基於底薪計算，認股補助不在自提基礎內）
  const pensionRate = Math.max(0, Math.min(input.voluntaryPensionRate, C.voluntaryPensionMaxRate * 100)) / 100;
  const voluntaryPensionDeduction = Math.round(baseSalaryAnnual * pensionRate);

  // 3. 應稅薪資
  const taxableSalary = Math.max(0, grossSalary - voluntaryPensionDeduction);

  // 4. 薪資特別扣除額
  const salarySpecialDeduction = Math.min(taxableSalary, C.salaryDeductionMax);

  // 5. 健保費 (優先順序: 自動估 月薪×1.551%×12 > 月健保費×12 > 直接填年額)
  //    + 自動加上股利代扣的二代健保補充保費 (見下方第 6c 步計算)
  const nhiPremiumBase = input.nhiPremiumAuto
    ? Math.round(input.baseSalaryMonthly * 12 * C.nhiEmployeeRate)
    : input.nhiPremiumMonthly > 0
      ? input.nhiPremiumMonthly * 12
      : input.nhiPremium;

  // 6. 借券所得 (legacy + 多筆，每筆自動算 20% 券商手續費 + 10% 預扣（≥ 20,000）)
  const sblLinesGross = (input.sblIncomeLines || []).reduce((s, x) => s + (x.grossAmount || 0), 0);
  const sblLinesExpense = (input.sblIncomeLines || []).reduce((s, x) => s + computeSblExpense(x), 0);
  const sblLinesWithholding = (input.sblIncomeLines || []).reduce((s, x) => s + computeSblWithholding(x), 0);
  const sblIncomeTotal = input.sblIncome + sblLinesGross;
  // 多筆優先用每筆 20% 自動算；舊單筆走原來的 auto/manual 邏輯
  const sblLegacyExpense = input.sblExpensesAuto
    ? Math.round(input.sblIncome * C.sblDefaultExpenseRate)
    : input.sblExpenses;
  const sblExpensesComputed = sblLinesExpense + sblLegacyExpense;
  const sblNetIncome = Math.max(0, sblIncomeTotal - sblExpensesComputed);
  // 自動預扣 (legacy 單筆超過門檻也自動算 10%)
  const sblLegacyWithholding = input.sblIncome >= C.sblWithholdingThreshold
    ? Math.round(input.sblIncome * C.sblWithholdingRate)
    : 0;
  const sblWithholdingComputed = sblLinesWithholding + sblLegacyWithholding;

  // 6b. 股息合計（legacy + 多筆，多筆是 元/股 × 張數 × 1000）
  const divLinesTotal = (input.dividendIncomeLines || []).reduce((s, x) => s + computeDividendAmount(x), 0);
  const dividendIncomeTotal = input.dividendIncome + divLinesTotal;

  // 6c. 自動算二代健保補充保費 (每筆股利 ≥ 20,000 × 2.11%)
  const supplementaryNhiFromLines = (input.dividendIncomeLines || []).reduce((s, x) => {
    const amt = computeDividendAmount(x);
    return amt >= C.supplementaryNhiThreshold ? s + Math.round(amt * C.supplementaryNhiRate) : s;
  }, 0);
  const supplementaryNhiFromLegacy = input.dividendIncome >= C.supplementaryNhiThreshold
    ? Math.round(input.dividendIncome * C.supplementaryNhiRate)
    : 0;
  const supplementaryNhiOnDividend = supplementaryNhiFromLines + supplementaryNhiFromLegacy;

  // 6d. NHI 列舉扣除總額 = 一般健保 + 股利二代健保
  const nhiPremiumComputed = nhiPremiumBase + supplementaryNhiOnDividend;

  // 7. 自訂其他所得
  const otherIncomesTotal = input.customIncomes.reduce((s, x) => s + (x.amount || 0), 0);

  // 8. 儲蓄投資特別扣除 (利息)
  const savingsInvestmentDeduction = Math.min(input.interestIncome, C.savingsInvestmentDeductionMax);

  // 9. 免稅額
  const generalDependents = input.dependentsCount;
  const over70Dependents = input.dependentsOver70;
  const selfExemption = input.selfOver70 ? C.personalExemption70plus : C.personalExemption;
  const spouseExemption = input.isMarried ? C.personalExemption : 0;
  const exemptionTotal =
    selfExemption +
    spouseExemption +
    generalDependents * C.personalExemption +
    over70Dependents * C.personalExemption70plus;

  // 10. 標準扣除額
  const standardDeduction = input.isMarried ? C.standardDeductionMarried : C.standardDeductionSingle;

  // 11. 列舉扣除額
  const insuranceCap = (1 + (input.isMarried ? 1 : 0)) * C.insurancePremiumPerPerson;
  const itemized = {
    insurance: Math.min(input.insurancePremiums, insuranceCap),
    nhi: nhiPremiumComputed, // 全民健保費無上限
    medical: input.medicalExpenses,
    disaster: input.disasterLoss,
    mortgage: Math.min(
      input.mortgageInterestPaid,
      Math.max(0, C.mortgageInterestMax - savingsInvestmentDeduction)
    ),
    rent: Math.min(input.rentPayment, C.rentPaymentMax),
  };
  const housingDeduction = Math.max(itemized.mortgage, itemized.rent);
  const customDeductionsTotal = input.customDeductions.reduce((s, x) => s + (x.amount || 0), 0);

  const itemizedBreakdown: { label: string; amount: number }[] = [];
  if (itemized.insurance > 0) itemizedBreakdown.push({ label: `人身保險費 (上限 ${insuranceCap.toLocaleString()})`, amount: itemized.insurance });
  if (itemized.nhi > 0) itemizedBreakdown.push({
    label: `全民健保費 (無上限${supplementaryNhiOnDividend > 0 ? `, 含股利二代健保 ${supplementaryNhiOnDividend.toLocaleString()}` : ''})`,
    amount: itemized.nhi,
  });
  if (itemized.medical > 0) itemizedBreakdown.push({ label: '醫療費', amount: itemized.medical });
  if (housingDeduction > 0) itemizedBreakdown.push({
    label: itemized.mortgage >= itemized.rent ? '房貸利息' : '房屋租金',
    amount: housingDeduction,
  });
  if (itemized.disaster > 0) itemizedBreakdown.push({ label: '災害損失', amount: itemized.disaster });
  for (const c of input.customDeductions) {
    if (c.amount > 0 && c.label) itemizedBreakdown.push({ label: c.label, amount: c.amount });
  }

  const itemizedDeductionTotal =
    itemized.insurance + itemized.nhi + itemized.medical + itemized.disaster + housingDeduction + customDeductionsTotal;

  // 12. 比較標準 vs 列舉
  const effectiveDeduction = input.useItemizedDeduction
    ? Math.max(itemizedDeductionTotal, standardDeduction)
    : standardDeduction;
  const deductionMethod: '標準扣除' | '列舉扣除' =
    input.useItemizedDeduction && itemizedDeductionTotal >= standardDeduction
      ? '列舉扣除'
      : '標準扣除';

  // 13. 其他特別扣除
  const specialDeductionsBreakdown: { label: string; amount: number }[] = [
    { label: '薪資特別扣除額', amount: salarySpecialDeduction },
    { label: '儲蓄投資特別扣除額', amount: savingsInvestmentDeduction },
  ];
  if (input.hasDisability) {
    specialDeductionsBreakdown.push({ label: '身心障礙特別扣除額', amount: C.disabilityDeduction });
  }
  if (input.studentsCount > 0) {
    specialDeductionsBreakdown.push({
      label: `教育學費（${input.studentsCount} 人）`,
      amount: input.studentsCount * C.tuitionDeduction,
    });
  }
  if (input.preschoolersCount > 0) {
    const first = input.preschoolersCount >= 1 ? C.preschoolDeductionFirst : 0;
    const extra = Math.max(0, input.preschoolersCount - 1) * C.preschoolDeductionExtra;
    specialDeductionsBreakdown.push({
      label: `幼兒學前特別扣除額（${input.preschoolersCount} 人）`,
      amount: first + extra,
    });
  }
  if (input.longTermCareCount > 0) {
    specialDeductionsBreakdown.push({
      label: `長期照顧特別扣除額（${input.longTermCareCount} 人）`,
      amount: input.longTermCareCount * C.longTermCareDeduction,
    });
  }
  const specialDeductionsTotal = specialDeductionsBreakdown.reduce((s, x) => s + x.amount, 0);

  // 14. 合併方案
  const baseTaxableIncome =
    taxableSalary + input.interestIncome + sblNetIncome + otherIncomesTotal;
  const netCombined = Math.max(
    0,
    baseTaxableIncome +
      input.dividendIncome -
      exemptionTotal -
      effectiveDeduction -
      specialDeductionsTotal
  );
  const combinedTaxBeforeCredit = computeProgressiveTax(netCombined, C.brackets as unknown as typeof C.brackets);
  const dividendCredit = Math.min(input.dividendIncome * C.dividendCombinedCreditRate, C.dividendCombinedCreditCap);
  // 8.5% 股利可扣抵 上限 8 萬、超過應納稅額部分可退稅 (所得稅法 §15 IV)
  const combinedTaxAfterCredit = combinedTaxBeforeCredit - Math.round(dividendCredit);

  // 15. 分離方案
  const netSeparate = Math.max(
    0,
    baseTaxableIncome -
      exemptionTotal -
      effectiveDeduction -
      specialDeductionsTotal
  );
  const baseTaxSeparate = computeProgressiveTax(netSeparate, C.brackets as unknown as typeof C.brackets);
  const dividendSeparateTax = Math.round(dividendIncomeTotal * C.dividendSeparateRate);
  const separateTax = baseTaxSeparate + dividendSeparateTax;

  // 16. 決定方案
  let taxBeforeWithholding: number;
  let chosenMethod: '合併' | '分離';
  if (input.dividendTaxMethod === 'auto') {
    if (combinedTaxAfterCredit <= separateTax) {
      taxBeforeWithholding = combinedTaxAfterCredit;
      chosenMethod = '合併';
    } else {
      taxBeforeWithholding = separateTax;
      chosenMethod = '分離';
    }
  } else if (input.dividendTaxMethod === 'combined') {
    taxBeforeWithholding = combinedTaxAfterCredit;
    chosenMethod = '合併';
  } else {
    taxBeforeWithholding = separateTax;
    chosenMethod = '分離';
  }

  // 17. 扣除預扣稅 (用戶手填 + 借券自動算)
  const withholdingApplied = input.withholdingTax + sblWithholdingComputed;
  const finalTax = taxBeforeWithholding - withholdingApplied; // 可能為負 = 退稅

  const totalIncome =
    grossSalary +
    dividendIncomeTotal +
    input.interestIncome +
    sblNetIncome +
    otherIncomesTotal;
  const effectiveTaxRate = totalIncome > 0 ? Math.max(0, taxBeforeWithholding) / totalIncome : 0;

  return {
    grossSalary,
    baseSalaryAnnual,
    stockSubsidyAnnual,
    bonusesTotal,
    performanceBonusTotal,
    festivalBonusComputed,
    springBonusComputed,
    dragonBoatBonusComputed,
    midAutumnBonusComputed,
    voluntaryPensionDeduction,
    taxableSalary,
    salarySpecialDeduction,
    nhiPremiumComputed,
    sblIncomeTotal,
    sblNetIncome,
    sblExpensesComputed,
    sblWithholdingComputed,
    dividendIncomeTotal,
    supplementaryNhiOnDividend,
    otherIncomesTotal,
    savingsInvestmentDeduction,
    exemptionTotal,
    standardDeduction,
    itemizedDeductionTotal,
    effectiveDeduction,
    deductionMethod,
    itemizedBreakdown,
    specialDeductionsTotal,
    specialDeductionsBreakdown,
    netTaxableIncomeCombined: netCombined,
    netTaxableIncomeSeparate: netSeparate,
    combinedTaxBeforeCredit,
    dividendCredit: Math.round(dividendCredit),
    combinedTaxAfterCredit,
    separateTax,
    taxBeforeWithholding,
    withholdingApplied,
    finalTax,
    chosenMethod,
    totalIncome,
    effectiveTaxRate,
  };
}

export function defaultInput(year = 114): TaxInput {
  return {
    taxYear: year,
    isMarried: false,
    dependentsCount: 0,
    dependentsOver70: 0,
    selfOver70: false,
    baseSalaryMonthly: 0,
    bonuses: 0,
    performanceBonus: 0,
    dividendBonusLines: [],
    performanceBonusLines: [],
    festivalBonus: 0,
    springBonus: 0,
    dragonBoatBonus: 0,
    midAutumnBonus: 0,
    festivalBonusAuto: true,
    stockSubsidyMonthly: 0,
    voluntaryPensionRate: 0,
    dividendIncome: 0,
    dividendIncomeLines: [],
    interestIncome: 0,
    sblIncome: 0,
    sblIncomeLines: [],
    sblExpenses: 0,
    sblExpensesAuto: false,
    withholdingTax: 0,
    mortgageInterestPaid: 0,
    insurancePremiums: 0,
    nhiPremium: 0,
    nhiPremiumMonthly: 0,
    nhiPremiumAuto: false,
    medicalExpenses: 0,
    rentPayment: 0,
    disasterLoss: 0,
    customDeductions: [],
    customIncomes: [],
    hasDisability: false,
    studentsCount: 0,
    preschoolersCount: 0,
    longTermCareCount: 0,
    useItemizedDeduction: false,
    dividendTaxMethod: 'auto',
  };
}
