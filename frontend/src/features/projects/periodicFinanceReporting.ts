import type { PeriodicProjectFinanceResult } from '../steel/periodicFinancialEngine'

/** Only a valid periodic result aligned to the complete project calendar can feed final report KPIs. */
export function selectFinalPeriodicFinance(result: PeriodicProjectFinanceResult | null, expectedPeriodCount: number): PeriodicProjectFinanceResult | null {
  if (!result || result.valid !== true || !Number.isInteger(expectedPeriodCount) ||
      expectedPeriodCount <= 0 || !Array.isArray(result.rows) || result.rows.length !== expectedPeriodCount) return null
  if (result.rows.some(row => !row || !Number.isFinite(row.projectFreeCashFlow) || !Number.isFinite(row.equityFreeCashFlow))) return null
  return result
}
