import { fiscalYearIndexForPeriod, type PeriodicAdjustments } from '../steel/periodicFinancialEngine'
import type { ProjectFoundation } from './projectFoundation'

export type PeriodicAdjustmentsResult = { active: boolean; valid: boolean; issues: string[]; adjustments: PeriodicAdjustments | null }

/** Cumulative index by fiscal-year index; year 0 is the reference year (factor 1), later years compound (1 + inflation + escalation). */
export function cumulativePriceFactors(ratesPercent: number[], escalationPercent: number, yearCount: number, escalateFirstYear = 0): number[] | null {
  if (!Number.isInteger(yearCount) || yearCount < 1 || !Number.isFinite(escalationPercent)) return null
  if (!Number.isInteger(escalateFirstYear) || escalateFirstYear < 0 || 1 + escalationPercent / 100 <= 0) return null
  const factors = [Math.pow(1 + escalationPercent / 100, escalateFirstYear)]
  for (let year = 1; year < yearCount; year++) {
    const rate = ratesPercent[year - 1]
    if (rate === undefined || !Number.isFinite(rate)) return null
    const step = 1 + rate / 100 + escalationPercent / 100
    if (step <= 0) return null
    factors.push(factors[year - 1] * step)
  }
  return factors
}

export function buildPeriodicAdjustments(foundation: ProjectFoundation, yearCount: number): PeriodicAdjustmentsResult {
  const inflation = foundation.inflation
  const wc = inflation.automaticWorkingCapital
  const escalating = inflation.active || (inflation.salesEscalationPercent ?? 0) !== 0 || (inflation.costEscalationPercent ?? 0) !== 0 || (inflation.escalateFirstYear ?? 0) > 0
  const autoWc = wc?.enabled === true
  if (!escalating && !autoWc) return { active: false, valid: true, issues: [], adjustments: null }
  const issues: string[] = []
  const ratesOf = (id: string | undefined) => {
    const index = inflation.active ? (inflation.indices.find(row => row.id === id) ?? inflation.indices[0]) : undefined
    return index ? [...index.rates].sort((a, b) => a.period.localeCompare(b.period, undefined, { numeric: true })).map(rate => rate.ratePercent) : []
  }
  const firstYear = inflation.escalateFirstYear ?? 0
  const salesFactors = cumulativePriceFactors(ratesOf(inflation.salesIndexId), inflation.salesEscalationPercent ?? 0, yearCount, firstYear)
  const costFactors = cumulativePriceFactors(ratesOf(inflation.costIndexId), inflation.costEscalationPercent ?? 0, yearCount, firstYear)
  const capexFactors = cumulativePriceFactors(ratesOf(inflation.capexIndexId ?? inflation.costIndexId), 0, yearCount)
  if (escalating && (!salesFactors || !costFactors || !capexFactors))
    issues.push('Inflation / escalation requires an annual rate for every model year after the reference year.')
  if (autoWc && [wc!.receivableDays, wc!.inventoryDays, wc!.cashDays, wc!.payableDays].some(day => day == null || day < 0 || day > 365))
    issues.push('Automatic working capital needs coverage days from 0 to 365.')
  if (issues.length) return { active: true, valid: false, issues, adjustments: null }
  const adjustments: PeriodicAdjustments = {}
  if (escalating) {
    adjustments.yearRevenueFactor = salesFactors!
    adjustments.yearCostFactor = costFactors!
    adjustments.yearCapexFactor = capexFactors!
    if (inflation.revalueFixedAssets) adjustments.yearAssetRevaluationFactor = costFactors!
  }
  if (autoWc) adjustments.automaticWorkingCapital = { receivableDays: wc!.receivableDays!, inventoryDays: wc!.inventoryDays!, cashDays: wc!.cashDays!, payableDays: wc!.payableDays! }
  return { active: true, valid: true, issues: [], adjustments }
}

/** Blended equity discount rate from equity classes (share-weighted); returns null when the classes are not complete. */
export function blendedEquityDiscountRate(classes: NonNullable<ProjectFoundation['discounting']['equityClasses']>): number | null {
  if (!classes.length) return null
  const total = classes.reduce((sum, row) => sum + (row.sharePercent ?? NaN), 0)
  if (!Number.isFinite(total) || Math.abs(total - 100) > 1e-6) return null
  return classes.reduce((sum, row) => sum + (row.sharePercent as number) * (row.ratePercent as number), 0) / 100
}

/**
 * ERLIj = ERLI0 x PRj with PRj = prod_{i<j}(1+RLi)/(1+RIi) (COMFAR XI.M, "Analysis with inflation"); the first fiscal
 * year is not inflated. Returns the rate for every project period via its fiscal-year index.
 */
export function buildRelativeInflationExchangeRates(
  foundation: ProjectFoundation,
  currencyId: string,
  periods: { index: number; startDate: string; endDate: string; days: number; partial: boolean }[],
  fiscalYearStartMonth: number,
): { rates: number[] | null; issues: string[] } {
  const currency = foundation.currencies.foreignCurrencies.find(item => item.id === currencyId)
  const issues: string[] = []
  const dev = currency?.devaluation
  if (!currency || !dev?.enabled) return { rates: null, issues }
  const prefix = 'Currency ' + (currency.code || currency.id) + ': '
  if (dev.baseRateToLocal === null || !Number.isFinite(dev.baseRateToLocal) || dev.baseRateToLocal <= 0) issues.push(prefix + 'a positive base exchange rate is required for inflation-driven devaluation.')
  const localIndex = foundation.inflation.indices.find(item => item.id === dev.localIndexId)
  const foreignIndex = foundation.inflation.indices.find(item => item.id === dev.currencyIndexId)
  if (!localIndex) issues.push(prefix + 'select the local-currency inflation index.')
  if (!foreignIndex) issues.push(prefix + 'select the foreign-currency inflation index.')
  if (issues.length || !localIndex || !foreignIndex) return { rates: null, issues }
  const sorted = (index: typeof localIndex) => [...index.rates].sort((a, b) => a.period.localeCompare(b.period, undefined, { numeric: true })).map(rate => rate.ratePercent)
  const local = sorted(localIndex), foreign = sorted(foreignIndex)
  const yearOf = periods.map(period => fiscalYearIndexForPeriod(period, periods, fiscalYearStartMonth))
  if (yearOf.some(year => year < 0)) return { rates: null, issues: [prefix + 'a valid fiscal-year start month is required.'] }
  const maxYear = Math.max(...yearOf)
  const factors = [1]
  for (let year = 1; year <= maxYear; year++) {
    const rl = local[year - 1], ri = foreign[year - 1]
    if (rl === undefined || ri === undefined || !Number.isFinite(rl) || !Number.isFinite(ri) || 1 + ri / 100 <= 0 || 1 + rl / 100 <= 0) {
      issues.push(prefix + 'inflation rates are missing or invalid for fiscal year ' + year + '.')
      return { rates: null, issues }
    }
    factors.push(factors[year - 1] * (1 + rl / 100) / (1 + ri / 100))
  }
  return { rates: yearOf.map(year => (dev.baseRateToLocal as number) * factors[year]), issues }
}
