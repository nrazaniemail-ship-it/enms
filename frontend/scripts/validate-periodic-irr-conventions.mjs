import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import ts from 'typescript'

const source = await readFile(
  new URL('../src/features/steel/periodicFinancialEngine.ts', import.meta.url),
  'utf8'
)
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.ESNext,
    target: ts.ScriptTarget.ES2022
  }
}).outputText
const engine = await import(
  'data:text/javascript;base64,' + Buffer.from(compiled).toString('base64')
)
const { calculatePeriodicNpv, calculatePeriodicIrr } = engine

const dates = [
  ['2025-01-01', '2025-03-31'],
  ['2025-04-01', '2025-06-30'],
  ['2025-07-01', '2025-09-30'],
  ['2025-10-01', '2025-12-31'],
  ['2026-01-01', '2026-03-31'],
  ['2026-04-01', '2026-06-30'],
  ['2026-07-01', '2026-09-30'],
  ['2026-10-01', '2026-12-31'],
]
const periods = dates.map(([startDate, endDate], index) => ({
  index: index + 1,
  startDate,
  endDate,
  days: Math.round(
    (new Date(`${endDate}T00:00:00Z`) - new Date(`${startDate}T00:00:00Z`)) / 86400000
  ) + 1,
  partial: false
}))
const cashFlows = [-1000, 400, 400, 400, 400, 400, 400, 400]

// Independent reference calculation for this fixed complete-quarter fixture.
// It intentionally does not call calculatePeriodicNpv, so the solver and its
// residual check cannot validate themselves through the same implementation.
function referenceNpv(ratePercent, valuationDate, convention, periodsPerYear, timing = 'period-end') {
  const valuationTimestamp = Date.parse(`${valuationDate}T00:00:00Z`)
  let valuationPeriodPosition = 0
  if (convention === 'period-count') {
    for (const period of periods) {
      const start = Date.parse(`${period.startDate}T00:00:00Z`)
      const end = Date.parse(`${period.endDate}T00:00:00Z`)
      if (valuationTimestamp < start) {
        valuationPeriodPosition += (valuationTimestamp - start) / 86400000 / (365 / periodsPerYear)
        break
      }
      if (valuationTimestamp <= end) {
        const elapsedDays = (valuationTimestamp - start) / 86400000
        const dateSpanDays = Math.max(1, period.days - 1)
        const withinPeriodFraction = period.days === 1 ? 1 : elapsedDays / dateSpanDays
        valuationPeriodPosition += Math.min(1, Math.max(0, withinPeriodFraction))
        break
      }
      valuationPeriodPosition += 1
    }
  }
  return cashFlows.reduce((sum, cashFlow, index) => {
    const period = periods[index]
    const startTimestamp = Date.parse(`${period.startDate}T00:00:00Z`)
    const endTimestamp = Date.parse(`${period.endDate}T00:00:00Z`)
    const cashFlowTimestamp = timing === 'mid-period'
      ? startTimestamp + (endTimestamp - startTimestamp) / 2
      : endTimestamp
    const exponent = convention === 'actual-days'
      ? (cashFlowTimestamp - valuationTimestamp) / 86400000 / 365
      : (index + (timing === 'mid-period' ? 0.5 : 1) - valuationPeriodPosition) / periodsPerYear
    return sum + cashFlow / Math.pow(1 + ratePercent / 100, exponent)
  }, 0)
}

function verifyScenario(name, valuationDate, convention, periodsPerYear, timing = 'period-end') {
  const irr = calculatePeriodicIrr(
    cashFlows, periods, 365, timing,
    valuationDate, convention, periodsPerYear
  )
  assert.ok(Number.isFinite(irr), `${name}: IRR must be finite; received ${irr}`)
  const npv = calculatePeriodicNpv(
    cashFlows, periods, irr, 365, timing,
    valuationDate, convention, periodsPerYear
  )
  const tolerance = 1e-6 * Math.max(
    1, cashFlows.reduce((sum, value) => sum + Math.abs(value), 0)
  )
  const independentNpv = referenceNpv(irr, valuationDate, convention, periodsPerYear, timing)
  assert.ok(
    Number.isFinite(independentNpv) && Math.abs(independentNpv) < tolerance,
    `${name}: independently calculated NPV at IRR must be approximately zero; NPV=${independentNpv}`
  )
  assert.ok(
    Number.isFinite(npv) && Math.abs(npv) < tolerance,
    `${name}: NPV at IRR must be approximately zero; NPV=${npv}`
  )
  console.log(`PASS: ${name}; IRR=${irr.toFixed(8)}%; NPV=${npv.toExponential(3)}`)
  return irr
}

const actualJan = verifyScenario(
  'actual-days / valuation 2025-01-01', '2025-01-01', 'actual-days', 4
)
const actualFeb = verifyScenario(
  'actual-days / valuation 2025-02-01', '2025-02-01', 'actual-days', 4
)
const actualMidJan = verifyScenario(
  'actual-days / mid-period timing', '2025-01-01', 'actual-days', 4, 'mid-period'
)
const actualNoValuationDate = calculatePeriodicIrr(
  cashFlows, periods, 365, 'period-end'
)
const actualMidNoValuationDate = calculatePeriodicIrr(
  cashFlows, periods, 365, 'mid-period'
)
assert.ok(Math.abs(actualNoValuationDate - actualJan) < 1e-6,
  'Actual-days IRR without an explicit valuation date must use the first period start')
assert.ok(Math.abs(actualMidNoValuationDate - actualMidJan) < 1e-6,
  'Actual-days mid-period IRR must use calendar midpoints consistently with or without a valuation date')

const actualPpy1 = verifyScenario(
  'actual-days / periodsPerYear=1', '2025-01-01', 'actual-days', 1
)
const periodCountJan = verifyScenario(
  'period-count / valuation 2025-01-01 / 4 periods', '2025-01-01', 'period-count', 4
)
const periodCountFeb = verifyScenario(
  'period-count / valuation 2025-02-01 / 4 periods', '2025-02-01', 'period-count', 4
)
// This same-calendar comparison is a parameter-propagation sentinel, not a recommended
// financial setup: production must pair periodsPerYear with the project's real frequency.
const periodCountPpy2 = verifyScenario(
  'period-count / periodsPerYear=2 propagation sentinel', '2025-01-01', 'period-count', 2
)

assert.ok(Math.abs(actualJan - 233.06806993) < 1e-6,
  'Actual-days IRR must match the independent dated-cash-flow benchmark')
assert.ok(Math.abs(periodCountJan - 233.53998046) < 1e-6,
  'Period-count IRR must match the independent period-position benchmark')

assert.ok(Math.abs(actualJan - actualFeb) < 1e-6,
  'Actual-days IRR must be invariant to a common valuation-date shift')
assert.ok(Math.abs(periodCountJan - periodCountFeb) < 1e-6,
  'Period-count IRR must be invariant to a common valuation-date shift')
assert.ok(Math.abs(actualJan - actualPpy1) < 1e-9,
  'periodsPerYear must not affect actual-days IRR')
assert.ok(Math.abs(periodCountJan - periodCountPpy2) > 1e-6,
  'periodsPerYear must affect period-count IRR')

const noRoot = calculatePeriodicIrr(
  [-100, -50, -25, -10, -5, -2, -1, -0.5],
  periods, 365, 'period-end', '2025-01-01', 'actual-days', 4
)
assert.equal(noRoot, null, 'IRR must be null when cash flows have no positive amount')
console.log('PASS: valuation-date and discount-convention propagation checks')
console.log('PASS: periodic IRR convention validation completed')


// Edge-case audit: partial boundary periods, leap years, invalid dates and
// nonconventional cash flows. These references calculate exponents independently
// from the engine's NPV implementation.
function independentNpvFor(flows, scenarioPeriods, ratePercent, valuationDate, convention, periodsPerYear, dayCountBasis = 365, timing = 'period-end') {
  const valuationTimestamp = Date.parse(`${valuationDate}T00:00:00Z`)
  let valuationPosition = 0
  if (convention === 'period-count') {
    for (const period of scenarioPeriods) {
      const start = Date.parse(`${period.startDate}T00:00:00Z`)
      const end = Date.parse(`${period.endDate}T00:00:00Z`)
      const fraction = period.partial ? period.days / (dayCountBasis / periodsPerYear) : 1
      if (valuationTimestamp < start) {
        valuationPosition += (valuationTimestamp - start) / 86400000 / (dayCountBasis / periodsPerYear)
        break
      }
      if (valuationTimestamp <= end) {
        const elapsedDays = (valuationTimestamp - start) / 86400000
        const dateSpanDays = Math.max(1, period.days - 1)
        const withinPeriodFraction = period.days === 1 ? 1 : elapsedDays / dateSpanDays
        valuationPosition += fraction * Math.min(1, Math.max(0, withinPeriodFraction))
        break
      }
      valuationPosition += fraction
    }
  }
  let elapsedPeriods = 0
  return flows.reduce((sum, flow, index) => {
    const period = scenarioPeriods[index]
    const start = Date.parse(`${period.startDate}T00:00:00Z`)
    const end = Date.parse(`${period.endDate}T00:00:00Z`)
    const fraction = period.partial ? period.days / (dayCountBasis / periodsPerYear) : 1
    let exponent
    if (convention === 'actual-days') {
      const cashFlowTimestamp = timing === 'mid-period' ? start + (end - start) / 2 : end
      exponent = (cashFlowTimestamp - valuationTimestamp) / 86400000 / dayCountBasis
    } else {
      const position = elapsedPeriods + (timing === 'mid-period' ? fraction / 2 : fraction)
      exponent = (position - valuationPosition) / periodsPerYear
    }
    elapsedPeriods += fraction
    return sum + flow / Math.pow(1 + ratePercent / 100, exponent)
  }, 0)
}

function makePeriod(startDate, endDate, partial = false) {
  const days = Math.round((Date.parse(`${endDate}T00:00:00Z`) - Date.parse(`${startDate}T00:00:00Z`)) / 86400000) + 1
  return { startDate, endDate, days, partial }
}

const leapPeriods = [
  makePeriod('2024-01-01', '2024-12-31'),
  makePeriod('2025-01-01', '2025-12-31'),
]
const leapFlows = [-100, 130]
const leapIrr = calculatePeriodicIrr(leapFlows, leapPeriods, 365, 'period-end', '2024-01-01', 'actual-days', 1)
assert.ok(Number.isFinite(leapIrr), `Leap-year actual-days IRR must be finite; received ${leapIrr}`)
assert.ok(Math.abs(leapIrr - 30) < 1e-6, `Leap-year actual-days IRR must use elapsed dates; received ${leapIrr}`)
assert.ok(Math.abs(independentNpvFor(leapFlows, leapPeriods, leapIrr, '2024-01-01', 'actual-days', 1)) < 1e-6,
  'Leap-year actual-days IRR must reconcile to an independent dated-cash-flow NPV')
const leapMidIrr = calculatePeriodicIrr(leapFlows, leapPeriods, 365, 'mid-period', '2024-01-01', 'actual-days', 1)
// Calendar midpoints are 365.5 elapsed days apart across the leap-year boundary.
const leapMidReference = (Math.pow(1.3, 365 / 365.5) - 1) * 100
assert.ok(Math.abs(leapMidIrr - leapMidReference) < 1e-6,
  'Leap-year mid-period IRR must use exact calendar midpoints')
assert.ok(Math.abs(independentNpvFor(leapFlows, leapPeriods, leapMidIrr, '2024-01-01', 'actual-days', 1, 365, 'mid-period')) < 1e-6,
  'Leap-year mid-period IRR must reconcile to independent NPV')
const leapPeriodCountIrr = calculatePeriodicIrr(leapFlows, leapPeriods, 365, 'period-end', '2024-01-01', 'period-count', 1)
assert.ok(Math.abs(leapPeriodCountIrr - 30) < 1e-6,
  'period-count must treat each complete annual period as one period, including the 366-day leap year')
assert.ok(Math.abs(independentNpvFor(leapFlows, leapPeriods, leapPeriodCountIrr, '2024-01-01', 'period-count', 1)) < 1e-6,
  'Leap-year period-count IRR must reconcile to independent period-position NPV')
const leapPeriodCountNpv = calculatePeriodicNpv(leapFlows, leapPeriods, 10, 365,
  'period-end', '2024-01-01', 'period-count', 1)
const leapPeriodCountExpectedNpv = independentNpvFor(leapFlows, leapPeriods, 10,
  '2024-01-01', 'period-count', 1)
assert.ok(Math.abs(leapPeriodCountNpv - leapPeriodCountExpectedNpv) < 1e-10,
  'A valuation date at the first period opening must have zero elapsed period-count position')
const withinLeapPeriodNpv = calculatePeriodicNpv(leapFlows, leapPeriods, 10, 365,
  'period-end', '2024-07-01', 'period-count', 1)
const withinLeapPeriodExpectedNpv = independentNpvFor(leapFlows, leapPeriods, 10,
  '2024-07-01', 'period-count', 1)
assert.ok(Math.abs(withinLeapPeriodNpv - withinLeapPeriodExpectedNpv) < 1e-10,
  'An interior period-count valuation date must use elapsed dates from the period opening')
console.log('PASS: leap-year actual-days, mid-period and period-count conventions')

const partialPeriods = [
  makePeriod('2024-12-15', '2024-12-31', true),
  makePeriod('2025-01-01', '2025-12-31', false),
  makePeriod('2026-01-01', '2026-01-10', true),
]
const partialFlows = [-100, 80, 40]
for (const convention of ['actual-days', 'period-count']) {
  const partialIrr = calculatePeriodicIrr(partialFlows, partialPeriods, 365, 'period-end',
    '2024-12-15', convention, 1)
  assert.ok(Number.isFinite(partialIrr), `${convention} partial-period IRR must be finite; received ${partialIrr}`)
  const partialReferenceNpv = independentNpvFor(partialFlows, partialPeriods, partialIrr,
    '2024-12-15', convention, 1)
  assert.ok(Math.abs(partialReferenceNpv) < 1e-6,
    `${convention} partial-period IRR must reconcile to independent NPV; received ${partialReferenceNpv}`)
  if (convention === 'period-count') {
    const interiorValuationNpv = calculatePeriodicNpv(partialFlows, partialPeriods, 10, 365,
      'period-end', '2024-12-20', 'period-count', 1)
    const interiorExpectedNpv = independentNpvFor(partialFlows, partialPeriods, 10,
      '2024-12-20', 'period-count', 1)
    assert.ok(Math.abs(interiorValuationNpv - interiorExpectedNpv) < 1e-10,
      'Partial-period valuation must use the exact elapsed date within the boundary period')
  }
}
console.log('PASS: incomplete first/last periods under actual-days and period-count')

const invalidDatePeriods = [
  makePeriod('2025-02-30', '2025-03-31'),
  makePeriod('2025-04-01', '2025-06-30'),
]
assert.ok(Number.isNaN(calculatePeriodicNpv([ -1, 2 ], invalidDatePeriods, 10, 365)),
  'Impossible calendar dates must be rejected by actual-days NPV')
assert.ok(Number.isNaN(calculatePeriodicNpv([ -1, 2 ], periods, 10, 365,
  'period-end', '2025-02-30', 'period-count', 4)),
  'Impossible valuation dates must be rejected by period-count NPV')
assert.equal(calculatePeriodicIrr([-1, 2], invalidDatePeriods, 365), null,
  'IRR must not be produced from impossible calendar dates')
console.log('PASS: impossible calendar and valuation dates are rejected')

// This polynomial has three admissible roots: x = 0.2, 0.5 and 0.8,
// corresponding to IRRs of 400%, 100% and 25%. A scalar API must not
// silently select one root and imply uniqueness.
const multipleRootPeriods = [
  makePeriod('2025-01-01', '2025-12-31'),
  makePeriod('2026-01-01', '2026-12-31'),
  makePeriod('2027-01-01', '2027-12-31'),
  makePeriod('2028-01-01', '2028-12-31'),
]
const multipleRootFlows = [-0.08, 0.66, -1.5, 1]
for (const knownRoot of [25, 100, 400]) {
  const residual = independentNpvFor(multipleRootFlows, multipleRootPeriods, knownRoot,
    '2025-01-01', 'period-count', 1)
  assert.ok(Math.abs(residual) < 1e-10,
    `Independent multiple-root fixture must verify its ${knownRoot}% root; residual=${residual}`)
}
assert.equal(calculatePeriodicIrr(multipleRootFlows, multipleRootPeriods, 365,
  'period-end', '2025-01-01', 'period-count', 1), null,
  'Scalar IRR must reject a cash-flow stream with multiple sign changes instead of silently returning one of several roots')
console.log('PASS: multiple-root cash flows are rejected as ambiguous by the scalar IRR API')
