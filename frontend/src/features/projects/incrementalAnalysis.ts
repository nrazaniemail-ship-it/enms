import { calculatePeriodicIrr, calculatePeriodicNpv, type PeriodCashFlowTiming, type PeriodDiscountConvention, type PeriodicFinancialStatement, type PeriodicProjectFinanceResult } from '../steel/periodicFinancialEngine'
import type { ProjectCalendarPeriod } from './projectFoundation'

/**
 * COMFAR III Incremental analysis (Expert Manual XIV): shows the base project, a 2nd project alternative and the
 * incremental effect (2nd minus base) for the cash flow for financial planning and the discounted cash flows on total
 * capital and on equity. Both alternatives must have the same planning horizon.
 */
export type IncrementalSchedule = 'financial-planning' | 'dcf-total-capital' | 'dcf-equity'
export const INCREMENTAL_SCHEDULES: IncrementalSchedule[] = ['financial-planning', 'dcf-total-capital', 'dcf-equity']

export type PeriodicSnapshot = {
  projectId: string; projectName: string; savedAt: string
  periods: ProjectCalendarPeriod[]
  dayCountBasis: 360 | 365; timing: PeriodCashFlowTiming; valuationDate?: string; convention: PeriodDiscountConvention; periodsPerYear: 1 | 2 | 4 | 12
  projectDiscountRatePercent: number | null; equityDiscountRatePercent: number | null
  flows: Record<IncrementalSchedule, number[]>
}

export function buildPeriodicSnapshot(args: {
  projectId: string; projectName: string; savedAt: string; result: PeriodicProjectFinanceResult; statements: PeriodicFinancialStatement[]
  periods: ProjectCalendarPeriod[]; dayCountBasis: 360 | 365; timing: PeriodCashFlowTiming; valuationDate?: string; convention: PeriodDiscountConvention; periodsPerYear: 1 | 2 | 4 | 12
  projectDiscountRatePercent: number | null; equityDiscountRatePercent: number | null
}): PeriodicSnapshot | null {
  const { result, statements, periods } = args
  if (!result.valid || result.rows.length !== periods.length || statements.length !== periods.length) return null
  return {
    projectId: args.projectId, projectName: args.projectName, savedAt: args.savedAt, periods,
    dayCountBasis: args.dayCountBasis, timing: args.timing, valuationDate: args.valuationDate, convention: args.convention, periodsPerYear: args.periodsPerYear,
    projectDiscountRatePercent: args.projectDiscountRatePercent, equityDiscountRatePercent: args.equityDiscountRatePercent,
    flows: {
      'financial-planning': statements.map(s => s.cashFlowStatement.netChangeInCash),
      'dcf-total-capital': result.rows.map(r => r.projectFreeCashFlow),
      'dcf-equity': result.rows.map(r => r.equityFreeCashFlow),
    },
  }
}

export type IncrementalResult = {
  valid: boolean; issues: string[]; schedule: IncrementalSchedule
  base: number[]; second: number[]; incremental: number[]; cumulativeIncremental: number[]
  npv: number | null; irr: number | null; discountRatePercent: number | null
}

export function buildIncrementalAnalysis(base: PeriodicSnapshot, second: PeriodicSnapshot, schedule: IncrementalSchedule): IncrementalResult {
  const issues: string[] = []
  const fail = (): IncrementalResult => ({ valid: false, issues, schedule, base: [], second: [], incremental: [], cumulativeIncremental: [], npv: null, irr: null, discountRatePercent: null })
  if (base.projectId === second.projectId) issues.push('Select a project alternative different from the base project.')
  if (base.periods.length !== second.periods.length || base.periods.some((p, i) => p.startDate !== second.periods[i].startDate || p.endDate !== second.periods[i].endDate))
    issues.push('Both alternatives must have the same planning horizon (identical period dates).')
  const b = base.flows[schedule], s = second.flows[schedule]
  if (!b || !s || b.length !== base.periods.length || s.length !== second.periods.length || ![...b, ...s].every(Number.isFinite)) issues.push('Cash-flow schedule is unavailable or invalid in one of the projects.')
  if (issues.length) return fail()
  const incremental = s.map((v, i) => v - b[i])
  let c = 0
  const rate = schedule === 'dcf-equity' ? (base.equityDiscountRatePercent ?? base.projectDiscountRatePercent) : base.projectDiscountRatePercent
  const npv = schedule === 'financial-planning' || rate == null ? null : calculatePeriodicNpv(incremental, base.periods, rate, base.dayCountBasis, base.timing, base.valuationDate, base.convention, base.periodsPerYear)
  const irr = schedule === 'financial-planning' ? null : calculatePeriodicIrr(incremental, base.periods, base.dayCountBasis, base.timing, base.valuationDate, base.convention, base.periodsPerYear)
  return { valid: true, issues, schedule, base: b.slice(), second: s.slice(), incremental, cumulativeIncremental: incremental.map(v => (c += v)), npv, irr, discountRatePercent: schedule === 'financial-planning' ? null : rate }
}
