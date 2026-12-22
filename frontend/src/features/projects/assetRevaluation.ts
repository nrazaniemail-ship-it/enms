import { calculateComfarCalendarAssetLifecycle, type ComfarAssetSaleInput, type ComfarDepreciationAssetInput } from '../steel/financialModel'
import { cumulativePriceFactors } from './periodicAdjustmentsIntegration'

/**
 * COMFAR VII.F "revaluation of fixed assets": each asset can be revalued by its own inflation index.
 * Per-asset depreciation is computed on the project calendar, scaled by that asset's cumulative index factor
 * (the first fiscal year is not inflated) and re-aggregated as a per-period weighted multiplier
 * m_i = sum(dep_a,i x f_a,i) / sum(dep_a,i) that the periodic engine applies to total depreciation.
 */
export type AssetRevaluationPlan = { assetId: string; ratesPercent: number[] }[]
export function buildAssetRevaluationFactors(args: {
  assets: ComfarDepreciationAssetInput[]
  sales: ComfarAssetSaleInput[]
  periods: { index: number; startDate: string; endDate: string; days: number; partial: boolean }[]
  fiscalYearStartMonth: number
  plan: AssetRevaluationPlan
  defaultRatesPercent?: number[] | null
  fiscalYearIndexOfPeriod: number[]
}): { factors: number[] | null; issues: string[] } {
  const { assets, sales, periods, plan, fiscalYearIndexOfPeriod } = args
  const issues: string[] = []
  if (!plan.length) return { factors: null, issues }
  if (fiscalYearIndexOfPeriod.length !== periods.length || fiscalYearIndexOfPeriod.some(y => y < 0)) return { factors: null, issues: ['A valid fiscal-year mapping is required for per-asset revaluation.'] }
  const yearCount = Math.max(...fiscalYearIndexOfPeriod) + 1
  const factorsOf = (rates: number[] | null | undefined, assetName: string): number[] | null => {
    if (!rates) return Array(yearCount).fill(1)
    const f = cumulativePriceFactors(rates, 0, yearCount, 0)
    if (!f) { issues.push('Asset ' + assetName + ': inflation rates are missing or invalid for every fiscal year.'); return null }
    return f
  }
  const weighted = Array(periods.length).fill(0), base = Array(periods.length).fill(0)
  for (const asset of assets) {
    const own = plan.find(item => item.assetId === asset.id)?.ratesPercent
    const f = factorsOf(own ?? args.defaultRatesPercent, asset.name || asset.id)
    if (!f) continue
    const life = calculateComfarCalendarAssetLifecycle([asset], sales.filter(sale => sale.assetId === asset.id), periods, args.fiscalYearStartMonth)
    life.depreciation.periods.forEach((row, i) => {
      weighted[i] += row.depreciation * f[fiscalYearIndexOfPeriod[i]]
      base[i] += row.depreciation
    })
  }
  if (issues.length) return { factors: null, issues }
  return { factors: weighted.map((w, i) => (base[i] > 0 ? w / base[i] : 1)), issues }
}
