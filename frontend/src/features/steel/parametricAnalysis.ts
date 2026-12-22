import type { PeriodicFinancialStatement, PeriodicProjectFinanceResult } from './periodicFinancialEngine'

/**
 * COMFAR III Expert "Parametric analysis" (Expert Manual XIII.B, tables 24 and 25).
 *
 * One parameter is varied by ±x % of its original value and one result chart is recomputed.
 * Only the income-tax effect is carried through; working capital, funding deficits/surpluses and
 * interest payable are NOT re-derived (use the multivariable sensitivity module for that).
 *
 * Tax is recomputed with a simple loss carry-forward replica of the base case and the *difference*
 * to the replica's base is added to the engine's own base tax, so the base chart is reproduced exactly.
 */
export type ParametricVariable =
  | 'financialCosts' | 'fixedCosts' | 'fixedAssetIncrease' | 'operatingCosts'
  | 'personnelCosts' | 'salesRevenues' | 'variableCosts'

export type ParametricChart =
  | 'npvProject' | 'npvEquity' | 'netProfitToSales' | 'netProfitToEquity' | 'netProfitToNetWorth'
  | 'netProfitPlusInterestToInvestment' | 'breakEvenSales' | 'breakEvenLevel'
  | 'breakEvenSalesInclFinance' | 'breakEvenLevelInclFinance'
  | 'cashFlowToLtDebt' | 'ltDebtServiceCoverage' | 'outputToCapital' | 'investmentToPersonnel'
  | 'inventoryTurnover' | 'netCashFlowToSales'

export const PARAMETRIC_VARIABLE_LABELS: Record<ParametricVariable, string> = {
  financialCosts: 'هزینه‌های مالی', fixedCosts: 'هزینه‌های ثابت', fixedAssetIncrease: 'افزایش دارایی‌های ثابت (هزینه سرمایه‌گذاری)',
  operatingCosts: 'هزینه‌های عملیاتی', personnelCosts: 'هزینه‌های پرسنلی', salesRevenues: 'درآمد فروش', variableCosts: 'هزینه‌های متغیر',
}
export const PARAMETRIC_CHART_LABELS: Record<ParametricChart, string> = {
  npvProject: 'ارزش فعلی خالص سرمایه کل (تجمعی)', npvEquity: 'ارزش فعلی خالص سهام (تجمعی)',
  netProfitToSales: 'سود خالص به فروش', netProfitToEquity: 'سود خالص به سرمایه سهامداران', netProfitToNetWorth: 'سود خالص به ثروت خالص',
  netProfitPlusInterestToInvestment: '(سود خالص + بهره) به سرمایه‌گذاری', breakEvenSales: 'نقطه سربه‌سر (فروش)', breakEvenLevel: 'نقطه سربه‌سر (درصد ظرفیت فروش)',
  breakEvenSalesInclFinance: 'نقطه سربه‌سر با هزینه مالی (فروش)', breakEvenLevelInclFinance: 'نقطه سربه‌سر با هزینه مالی (درصد)',
  cashFlowToLtDebt: 'جریان نقدی به بدهی بلندمدت', ltDebtServiceCoverage: 'پوشش خدمت بدهی بلندمدت', outputToCapital: 'ستانده به سرمایه',
  investmentToPersonnel: 'سرمایه‌گذاری به هزینه پرسنلی', inventoryTurnover: 'گردش موجودی', netCashFlowToSales: 'جریان نقدی خالص به فروش',
}
/** Table 25 of the manual: which variables may be varied for which chart. */
export const PARAMETRIC_APPLICABILITY: Record<ParametricChart, ParametricVariable[]> = {
  npvProject: ['fixedAssetIncrease', 'operatingCosts', 'salesRevenues'],
  npvEquity: ['financialCosts', 'fixedAssetIncrease', 'operatingCosts', 'salesRevenues'],
  netProfitToSales: ['financialCosts', 'fixedCosts', 'salesRevenues', 'variableCosts'],
  netProfitToEquity: ['financialCosts', 'fixedCosts', 'salesRevenues', 'variableCosts'],
  netProfitToNetWorth: ['financialCosts', 'fixedCosts', 'salesRevenues', 'variableCosts'],
  netProfitPlusInterestToInvestment: ['financialCosts', 'fixedCosts', 'fixedAssetIncrease', 'salesRevenues', 'variableCosts'],
  breakEvenSales: ['fixedCosts', 'salesRevenues', 'variableCosts'],
  breakEvenLevel: ['fixedCosts', 'salesRevenues', 'variableCosts'],
  breakEvenSalesInclFinance: ['financialCosts', 'fixedCosts', 'salesRevenues', 'variableCosts'],
  breakEvenLevelInclFinance: ['financialCosts', 'fixedCosts', 'salesRevenues', 'variableCosts'],
  cashFlowToLtDebt: ['fixedAssetIncrease', 'operatingCosts', 'salesRevenues'],
  ltDebtServiceCoverage: ['financialCosts', 'fixedAssetIncrease', 'operatingCosts', 'salesRevenues'],
  outputToCapital: ['fixedAssetIncrease', 'salesRevenues'],
  investmentToPersonnel: ['fixedAssetIncrease', 'personnelCosts'],
  inventoryTurnover: ['salesRevenues'],
  netCashFlowToSales: ['operatingCosts', 'salesRevenues'],
}

export type ParametricInput = {
  result: PeriodicProjectFinanceResult
  statements: PeriodicFinancialStatement[]
  /** period discount factors for project and equity cash flows (same convention as the engine NPV). */
  projectDiscountFactors: number[] | null
  equityDiscountFactors: number[] | null
  /** personnel cost per period (subset of operating costs). */
  personnelCosts?: number[]
}
export type ParametricSeries = { label: string; variationPercent: number; values: (number | null)[] }
export type ParametricResult = {
  valid: boolean
  chart: ParametricChart
  variable: ParametricVariable
  variationPercent: number
  periods: number[]
  base: (number | null)[]
  up: (number | null)[]
  down: (number | null)[]
  issues: string[]
}

type Scenario = {
  revenue: number[]; variableCost: number[]; fixedCost: number[]; operatingCost: number[]; depreciation: number[]; financialCost: number[]
  investment: number[]; personnel: number[]
}
const div = (a: number, b: number) => (Number.isFinite(a) && Number.isFinite(b) && b !== 0 ? a / b : null)

export function isParametricApplicable(chart: ParametricChart, variable: ParametricVariable): boolean {
  return PARAMETRIC_APPLICABILITY[chart].includes(variable)
}

function multipliers(variable: ParametricVariable, factor: number) {
  const m = { revenue: 1, variable: 1, fixed: 1, operating: 1, financial: 1, investment: 1, personnel: 1 }
  if (variable === 'salesRevenues') m.revenue = factor
  if (variable === 'variableCosts') m.variable = factor
  if (variable === 'fixedCosts') m.fixed = factor
  if (variable === 'operatingCosts') { m.variable = factor; m.fixed = factor }
  if (variable === 'financialCosts') m.financial = factor
  if (variable === 'fixedAssetIncrease') m.investment = factor
  if (variable === 'personnelCosts') m.personnel = factor
  return m
}

function tax(pretax: number[], rates: (number | null)[]): number[] {
  let carry = 0
  return pretax.map((p, i) => {
    const rate = (rates[i] ?? 0) / 100
    if (p < 0) { carry += -p; return 0 }
    const used = Math.min(carry, p)
    carry -= used
    return Math.max(0, p - used) * rate
  })
}

function evaluate(input: ParametricInput, chart: ParametricChart, variable: ParametricVariable, factor: number): (number | null)[] {
  const { result, statements } = input
  const rows = result.rows
  const personnelBase = input.personnelCosts ?? rows.map(() => 0)
  const base: Scenario = {
    revenue: rows.map(r => r.revenue), variableCost: rows.map(r => r.variableCost), fixedCost: rows.map(r => r.fixedCost),
    operatingCost: rows.map(r => r.variableCost + r.fixedCost), depreciation: rows.map(r => r.depreciation),
    financialCost: rows.map(r => r.interestExpense), investment: rows.map(r => r.fixedInvestment + r.preOperatingCost), personnel: personnelBase,
  }
  const m = multipliers(variable, factor)
  const sc: Scenario = {
    revenue: base.revenue.map(v => v * m.revenue), variableCost: base.variableCost.map(v => v * m.variable), fixedCost: base.fixedCost.map(v => v * m.fixed),
    operatingCost: [], depreciation: base.depreciation, financialCost: base.financialCost.map(v => v * m.financial),
    investment: base.investment.map(v => v * m.investment), personnel: base.personnel.map(v => v * m.personnel),
  }
  sc.operatingCost = sc.variableCost.map((v, i) => v + sc.fixedCost[i])
  const rates = rows.map(r => r.taxRatePercent)
  const basePretax = statements.map(st => st.incomeStatement.profitBeforeTax)
  const baseTaxReplica = tax(basePretax, rates)
  const dRevenue = sc.revenue.map((v, i) => v - base.revenue[i])
  const dOperating = sc.operatingCost.map((v, i) => v - base.operatingCost[i])
  const dFinancial = sc.financialCost.map((v, i) => v - base.financialCost[i])
  const dInvestment = sc.investment.map((v, i) => v - base.investment[i])
  const scenarioPretax = basePretax.map((v, i) => v + dRevenue[i] - dOperating[i] - dFinancial[i])
  const dTax = tax(scenarioPretax, rates).map((t, i) => t - baseTaxReplica[i])
  const dNetProfit = rows.map((_, i) => dRevenue[i] - dOperating[i] - dFinancial[i] - dTax[i])
  const netProfit = statements.map((st, i) => st.incomeStatement.profitBeforeTax - st.incomeStatement.tax + dNetProfit[i])
  // after-tax change of the cash flow before financing costs; equity flow additionally bears the financial-cost change
  const dProjectCf = rows.map((_, i) => dRevenue[i] - dOperating[i] - dInvestment[i] - dTax[i])
  const dEquityCf = rows.map((_, i) => dProjectCf[i] - dFinancial[i])
  const projectCf = rows.map((r, i) => r.projectFreeCashFlow + dProjectCf[i])
  const equityCf = rows.map((r, i) => r.equityFreeCashFlow + dEquityCf[i])
  const cumulative = (values: number[]) => { let c = 0; return values.map(v => (c += v)) }
  const cumInvestment = cumulative(sc.investment)
  const cumDNetProfit = cumulative(dNetProfit)
  const prevDebt = (i: number) => (i === 0 ? statements[i].openingBalances.debt : statements[i - 1].balanceSheet.debt)
  const cfbds = rows.map((r, i) => statements[i].cashFlowStatement.netChangeInCash + r.principal + r.cashInterestExpense + r.financingFeeExpense + dProjectCf[i])
  const debtService = rows.map((r) => r.principal + r.cashInterestExpense * (variable === 'financialCosts' ? factor : 1) + r.financingFeeExpense * (variable === 'financialCosts' ? factor : 1))
  const inventory = rows.map(r => r.rawMaterialsInventory + r.workInProgressInventory + r.finishedGoodsInventory)

  switch (chart) {
    case 'npvProject': {
      const f = input.projectDiscountFactors; if (!f) return rows.map(() => null)
      return cumulative(projectCf.map((v, i) => v * f[i]))
    }
    case 'npvEquity': {
      const f = input.equityDiscountFactors; if (!f) return rows.map(() => null)
      return cumulative(equityCf.map((v, i) => v * f[i]))
    }
    case 'netProfitToSales': return netProfit.map((v, i) => div(v, sc.revenue[i]))
    case 'netProfitToEquity': return netProfit.map((v, i) => div(v, statements[i].balanceSheet.paidInCapital))
    case 'netProfitToNetWorth': return netProfit.map((v, i) => div(v, statements[i].balanceSheet.totalEquity + cumDNetProfit[i]))
    case 'netProfitPlusInterestToInvestment': return netProfit.map((v, i) => div(v + sc.financialCost[i], cumInvestment[i]))
    case 'breakEvenSales': case 'breakEvenLevel': case 'breakEvenSalesInclFinance': case 'breakEvenLevelInclFinance': {
      const incl = chart.endsWith('InclFinance')
      return rows.map((_, i) => {
        const fixed = sc.fixedCost[i] + sc.depreciation[i] + (incl ? sc.financialCost[i] : 0)
        const margin = sc.revenue[i] - sc.variableCost[i]
        if (sc.revenue[i] <= 0 || margin <= 0) return null
        const sales = fixed / (margin / sc.revenue[i])
        return chart.startsWith('breakEvenSales') ? sales : (fixed / margin) * 100
      })
    }
    case 'cashFlowToLtDebt': return rows.map((_, i) => div(cfbds[i], prevDebt(i)))
    case 'ltDebtServiceCoverage': return rows.map((_, i) => div(cfbds[i], debtService[i]))
    case 'outputToCapital': return sc.revenue.map((v, i) => div(v, cumInvestment[i]))
    case 'investmentToPersonnel': return rows.map((_, i) => div(cumInvestment[i], sc.personnel[i]))
    case 'inventoryTurnover': return rows.map((_, i) => div(sc.revenue[i], inventory[i]))
    case 'netCashFlowToSales': return projectCf.map((v, i) => div(v, sc.revenue[i]))
  }
  return []
}

/** Evaluates the base chart and the chart with the variable raised and lowered by `variationPercent`. */
export function runParametricAnalysis(input: ParametricInput, chart: ParametricChart, variable: ParametricVariable, variationPercent: number): ParametricResult {
  const issues: string[] = []
  const empty = (): ParametricResult => ({ valid: false, chart, variable, variationPercent, periods: [], base: [], up: [], down: [], issues })
  if (!input.result.valid || input.statements.length !== input.result.rows.length || !input.result.rows.length) { issues.push('نتایج دوره‌ای معتبر نیست.'); return empty() }
  if (!Number.isFinite(variationPercent) || variationPercent <= 0 || variationPercent >= 100) { issues.push('درصد تغییر باید بین ۰ و ۱۰۰ باشد.'); return empty() }
  if (!isParametricApplicable(chart, variable)) { issues.push('این متغیر برای نمودار انتخابی در جدول ۲۵ COMFAR مجاز نیست.'); return empty() }
  if ((chart === 'npvProject' && !input.projectDiscountFactors) || (chart === 'npvEquity' && !input.equityDiscountFactors)) { issues.push('نرخ تنزیل تعریف نشده است.'); return empty() }
  if (chart === 'investmentToPersonnel' && !input.personnelCosts) { issues.push('هزینه پرسنلی دوره‌ها در دسترس نیست.'); return empty() }
  const f = variationPercent / 100
  return {
    valid: true, chart, variable, variationPercent, periods: input.result.rows.map(r => r.period),
    base: evaluate(input, chart, variable, 1), up: evaluate(input, chart, variable, 1 + f), down: evaluate(input, chart, variable, 1 - f), issues,
  }
}
