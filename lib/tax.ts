// Taiwan 個人綜合所得稅 試算引擎 (113 年度 / 2024 稅率)
//
// 規則參考：財政部 https://www.dot.gov.tw/
// 重要：2025、2026 年的免稅額/扣除額/級距會略微調整，使用時請更新 CONSTANTS。

export const TAX_CONSTANTS_2024 = {
  // 免稅額
  personalExemption: 92_000,
  personalExemption70plus: 138_000,

  // 標準扣除額
  standardDeductionSingle: 131_000,
  standardDeductionMarried: 262_000,

  // 特別扣除額
  salaryDeductionMax: 218_000,
  savingsInvestmentDeductionMax: 270_000, // 利息 + 部分股利
  disabilityDeduction: 218_000,
  tuitionDeduction: 25_000,
  preschoolDeductionFirst: 150_000,
  preschoolDeductionExtra: 225_000,
  longTermCareDeduction: 120_000,

  // 列舉扣除額上限
  insurancePremiumPerPerson: 24_000,
  mortgageInterestMax: 300_000, // 扣除 27 萬儲蓄投資後上限 30 萬
  rentPaymentMax: 180_000,

  // 稅率級距 [上限金額, 稅率, 累進差額]
  brackets: [
    { upper: 590_000, rate: 0.05, deduction: 0 },
    { upper: 1_330_000, rate: 0.12, deduction: 41_300 },
    { upper: 2_660_000, rate: 0.20, deduction: 147_600 },
    { upper: 4_980_000, rate: 0.30, deduction: 413_600 },
    { upper: Infinity, rate: 0.40, deduction: 911_600 },
  ],

  // 股利分離課稅率
  dividendSeparateRate: 0.28,
  // 股利合併課稅可抵減比率 & 上限
  dividendCombinedCreditRate: 0.085,
  dividendCombinedCreditCap: 80_000,

  // 勞工自提退休金免稅上限比率
  voluntaryPensionMaxRate: 0.06,
} as const;

export interface TaxInput {
  taxYear: number;

  // 個人狀態
  isMarried: boolean;
  dependentsCount: number; // 受扶養親屬人數

  // 所得 — 薪資類
  baseSalaryMonthly: number; // 月底薪
  bonuses: number; // 預計獎金（年度）
  performanceBonus: number; // 績效或分紅（年度）
  festivalBonus: number; // 三節獎金（年度）
  voluntaryPensionRate: number; // 自提 % (0-6)

  // 所得 — 投資/利息
  dividendIncome: number; // 股息（全年合計）
  interestIncome: number; // 利息收入

  // 房貸
  mortgageInterestPaid: number; // 房貸利息支出（自用住宅）

  // 列舉扣除（不含捐贈）
  insurancePremiums: number; // 人身保險費
  medicalExpenses: number; // 醫療費
  rentPayment: number; // 房屋租金支出
  disasterLoss: number; // 災害損失

  // 特別扣除
  hasDisability: boolean;
  studentsCount: number; // 大專以上在學子女
  preschoolersCount: number; // 5 歲以下幼兒
  longTermCareCount: number; // 長照人數

  // 選項
  useItemizedDeduction: boolean; // true = 列舉、false = 標準
  dividendTaxMethod: 'combined' | 'separate' | 'auto'; // auto = 取較低
}

export interface TaxBreakdown {
  // 薪資計算
  grossSalary: number;
  voluntaryPensionDeduction: number;
  taxableSalary: number;
  salarySpecialDeduction: number;

  // 利息/儲蓄
  savingsInvestmentDeduction: number;

  // 扣除額
  exemptionTotal: number;
  standardDeduction: number;
  itemizedDeductionTotal: number;
  effectiveDeduction: number;
  deductionMethod: '標準扣除' | '列舉扣除';

  specialDeductionsTotal: number;
  specialDeductionsBreakdown: { label: string; amount: number }[];

  // 課稅所得
  netTaxableIncomeCombined: number; // 含股利
  netTaxableIncomeSeparate: number; // 不含股利（股利分離）

  // 稅額
  combinedTaxBeforeCredit: number;
  dividendCredit: number;
  combinedTaxAfterCredit: number; // 股利合併方案
  separateTax: number; // 股利分離方案
  finalTax: number;
  chosenMethod: '合併' | '分離';

  // 有效稅率
  totalIncome: number;
  effectiveTaxRate: number;
}

function computeProgressiveTax(taxable: number, brackets: typeof TAX_CONSTANTS_2024.brackets): number {
  if (taxable <= 0) return 0;
  for (const b of brackets) {
    if (taxable <= b.upper) {
      return Math.max(0, Math.round(taxable * b.rate - b.deduction));
    }
  }
  return 0;
}

export function calculateTax(input: TaxInput): TaxBreakdown {
  const C = TAX_CONSTANTS_2024;

  // 1. 薪資毛額
  const grossSalary =
    input.baseSalaryMonthly * 12 +
    input.bonuses +
    input.performanceBonus +
    input.festivalBonus;

  // 2. 自提退休金（從課稅薪資中扣除，最高 6%）
  const rate = Math.max(0, Math.min(input.voluntaryPensionRate, C.voluntaryPensionMaxRate * 100)) / 100;
  const voluntaryPensionDeduction = Math.round(input.baseSalaryMonthly * 12 * rate);

  // 3. 應稅薪資 = 毛額 - 自提
  const taxableSalary = Math.max(0, grossSalary - voluntaryPensionDeduction);

  // 4. 薪資特別扣除額（取實際與上限的較小值）
  const salarySpecialDeduction = Math.min(taxableSalary, C.salaryDeductionMax);

  // 5. 儲蓄投資特別扣除（利息部分，27 萬上限；股利若選合併，理論也適用，但實務多獨立計算）
  const savingsInvestmentDeduction = Math.min(input.interestIncome, C.savingsInvestmentDeductionMax);

  // 6. 免稅額
  const peopleCount = 1 + (input.isMarried ? 1 : 0) + input.dependentsCount;
  const exemptionTotal = peopleCount * C.personalExemption;

  // 7. 標準扣除額
  const standardDeduction = input.isMarried ? C.standardDeductionMarried : C.standardDeductionSingle;

  // 8. 列舉扣除額（不含捐贈）
  const insuranceCap = (1 + (input.isMarried ? 1 : 0)) * C.insurancePremiumPerPerson;
  const itemized = {
    insurance: Math.min(input.insurancePremiums, insuranceCap),
    medical: input.medicalExpenses,
    disaster: input.disasterLoss,
    // 房貸利息與儲蓄投資扣除互斥：扣除 27 萬儲蓄投資後上限 30 萬
    mortgage: Math.min(
      input.mortgageInterestPaid,
      Math.max(0, C.mortgageInterestMax - savingsInvestmentDeduction)
    ),
    // 租金與房貸利息擇一（這裡簡化為：兩者擇高）
    rent: Math.min(input.rentPayment, C.rentPaymentMax),
  };
  // 房貸利息與租金擇一申報
  const housingDeduction = Math.max(itemized.mortgage, itemized.rent);
  const itemizedDeductionTotal =
    itemized.insurance + itemized.medical + itemized.disaster + housingDeduction;

  // 9. 比較標準 vs 列舉
  const effectiveDeduction = input.useItemizedDeduction
    ? Math.max(itemizedDeductionTotal, standardDeduction) // 列舉模式：取列舉與標準較高者（避免列舉低於標準時誤用）
    : standardDeduction;
  const deductionMethod: '標準扣除' | '列舉扣除' =
    input.useItemizedDeduction && itemizedDeductionTotal >= standardDeduction
      ? '列舉扣除'
      : '標準扣除';

  // 10. 其他特別扣除額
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

  // 11. 計算 — 股利合併計稅 (含股利於綜合所得)
  const netCombined = Math.max(
    0,
    taxableSalary +
      input.dividendIncome +
      input.interestIncome -
      exemptionTotal -
      effectiveDeduction -
      specialDeductionsTotal
  );
  const combinedTaxBeforeCredit = computeProgressiveTax(netCombined, C.brackets as unknown as typeof C.brackets);
  const dividendCredit = Math.min(input.dividendIncome * C.dividendCombinedCreditRate, C.dividendCombinedCreditCap);
  const combinedTaxAfterCredit = Math.max(0, combinedTaxBeforeCredit - Math.round(dividendCredit));

  // 12. 計算 — 股利分離 28% 課稅
  const netSeparate = Math.max(
    0,
    taxableSalary +
      input.interestIncome -
      exemptionTotal -
      effectiveDeduction -
      specialDeductionsTotal
  );
  const baseTaxSeparate = computeProgressiveTax(netSeparate, C.brackets as unknown as typeof C.brackets);
  const dividendSeparateTax = Math.round(input.dividendIncome * C.dividendSeparateRate);
  const separateTax = baseTaxSeparate + dividendSeparateTax;

  // 13. 決定方案
  let finalTax: number;
  let chosenMethod: '合併' | '分離';
  if (input.dividendTaxMethod === 'auto') {
    if (combinedTaxAfterCredit <= separateTax) {
      finalTax = combinedTaxAfterCredit;
      chosenMethod = '合併';
    } else {
      finalTax = separateTax;
      chosenMethod = '分離';
    }
  } else if (input.dividendTaxMethod === 'combined') {
    finalTax = combinedTaxAfterCredit;
    chosenMethod = '合併';
  } else {
    finalTax = separateTax;
    chosenMethod = '分離';
  }

  const totalIncome = grossSalary + input.dividendIncome + input.interestIncome;
  const effectiveTaxRate = totalIncome > 0 ? finalTax / totalIncome : 0;

  return {
    grossSalary,
    voluntaryPensionDeduction,
    taxableSalary,
    salarySpecialDeduction,
    savingsInvestmentDeduction,
    exemptionTotal,
    standardDeduction,
    itemizedDeductionTotal,
    effectiveDeduction,
    deductionMethod,
    specialDeductionsTotal,
    specialDeductionsBreakdown,
    netTaxableIncomeCombined: netCombined,
    netTaxableIncomeSeparate: netSeparate,
    combinedTaxBeforeCredit,
    dividendCredit: Math.round(dividendCredit),
    combinedTaxAfterCredit,
    separateTax,
    finalTax,
    chosenMethod,
    totalIncome,
    effectiveTaxRate,
  };
}

export function defaultInput(year = new Date().getFullYear() - 1): TaxInput {
  return {
    taxYear: year,
    isMarried: false,
    dependentsCount: 0,
    baseSalaryMonthly: 0,
    bonuses: 0,
    performanceBonus: 0,
    festivalBonus: 0,
    voluntaryPensionRate: 0,
    dividendIncome: 0,
    interestIncome: 0,
    mortgageInterestPaid: 0,
    insurancePremiums: 0,
    medicalExpenses: 0,
    rentPayment: 0,
    disasterLoss: 0,
    hasDisability: false,
    studentsCount: 0,
    preschoolersCount: 0,
    longTermCareCount: 0,
    useItemizedDeduction: false,
    dividendTaxMethod: 'auto',
  };
}
