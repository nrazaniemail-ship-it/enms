/**
 * COMFAR III economic analysis - INDIRECT EFFECTS window (Expert Manual VIII.K).
 * Four sub-nodes: monetary costs, monetary benefits, demerits (non-monetary costs) and merits (non-monetary benefits).
 * Each item has a currency, a market (local / foreign), an escalation percentage and one value per period of the planning horizon.
 * Monetary items enter the "economic value including indirect effects"; demerits and merits are reported but never valued.
 */
export type IndirectEffectCategory = 'cost-monetary' | 'benefit-monetary' | 'demerit' | 'merit'
export const INDIRECT_EFFECT_CATEGORIES: IndirectEffectCategory[] = ['benefit-monetary', 'cost-monetary', 'merit', 'demerit']
export type IndirectEffectDraft = {
  id: string; category: IndirectEffectCategory; name: string
  /** ISO-style currency code; the local currency uses an exchange rate of 1. */
  currencyCode: string; market: 'local' | 'foreign'
  /** local currency units per one unit of the item's currency (monetary items only) */
  exchangeRate: number | null
  /** yearly escalation in percent, applied from the first period */
  escalationPercent: number | null
  /** unit of measure for non-monetary items (merits / demerits) */
  unit?: string
  /** one value per project period (index 0 = period 1); null/missing = 0 */
  values: (number | null)[]
}
export type IndirectEffectsResult = {
  valid: boolean; issues: string[]
  benefitsByPeriod: number[]; costsByPeriod: number[]; netByPeriod: number[]
  totalBenefits: number; totalCosts: number; totalNet: number
  /** non-monetary effects: raw quantities per item and period (never valued) */
  nonMonetary: { id: string; name: string; category: 'merit' | 'demerit'; unit: string; values: number[]; total: number }[]
  items: { id: string; name: string; category: IndirectEffectCategory; valuesLocal: number[]; total: number }[]
}

export const createBlankIndirectEffect = (category: IndirectEffectCategory, id: string): IndirectEffectDraft =>
  ({ id, category, name: '', currencyCode: '', market: 'local', exchangeRate: 1, escalationPercent: 0, unit: '', values: [] })

const isMonetary = (c: IndirectEffectCategory) => c === 'cost-monetary' || c === 'benefit-monetary'

/** @param periodsPerYear number of periods per year; escalation compounds once per elapsed year. */
export function buildIndirectEffects(items: IndirectEffectDraft[], periodCount: number, periodsPerYear: 1 | 2 | 4 | 12 = 1): IndirectEffectsResult {
  const issues: string[] = []
  const zero = () => Array.from({ length: periodCount }, () => 0)
  const out: IndirectEffectsResult = { valid: false, issues, benefitsByPeriod: zero(), costsByPeriod: zero(), netByPeriod: zero(), totalBenefits: 0, totalCosts: 0, totalNet: 0, nonMonetary: [], items: [] }
  if (!(periodCount > 0)) { issues.push('At least one project period is required.'); return out }
  const seen = new Set<string>()
  for (const it of items) {
    const label = it.name.trim() || it.id
    if (seen.has(it.id)) { issues.push('Duplicate indirect-effect id ' + it.id + '.'); continue }
    seen.add(it.id)
    if (!INDIRECT_EFFECT_CATEGORIES.includes(it.category)) { issues.push('Indirect effect ' + label + ' has an unknown category.'); continue }
    if (!it.name.trim()) { issues.push('Every indirect effect requires a description.'); continue }
    if (it.values.length > periodCount && it.values.slice(periodCount).some(v => v !== null && v !== 0)) { issues.push('Indirect effect ' + label + ' has values beyond the planning horizon.'); continue }
    if (it.values.some(v => v !== null && !Number.isFinite(v))) { issues.push('Indirect effect ' + label + ' has a non-numeric value.'); continue }
    const raw = zero().map((_, i) => it.values[i] ?? 0)
    if (!isMonetary(it.category)) {
      if (raw.some(v => v < 0)) { issues.push('Non-monetary effect ' + label + ' cannot have negative values.'); continue }
      out.nonMonetary.push({ id: it.id, name: it.name, category: it.category as 'merit' | 'demerit', unit: it.unit ?? '', values: raw, total: raw.reduce((a, b) => a + b, 0) })
      continue
    }
    if (raw.some(v => v < 0)) { issues.push('Monetary effect ' + label + ' must be entered as non-negative amounts; the category sets the sign.'); continue }
    const rate = it.market === 'local' && (it.exchangeRate === null || it.exchangeRate === undefined) ? 1 : it.exchangeRate
    if (rate === null || rate === undefined || !Number.isFinite(rate) || rate <= 0) { issues.push('Indirect effect ' + label + ' requires a positive exchange rate.'); continue }
    const esc = it.escalationPercent ?? 0
    if (!Number.isFinite(esc) || esc <= -100) { issues.push('Indirect effect ' + label + ' has an invalid escalation.'); continue }
    const local = raw.map((v, i) => v * rate * Math.pow(1 + esc / 100, Math.floor(i / periodsPerYear)))
    const target = it.category === 'benefit-monetary' ? out.benefitsByPeriod : out.costsByPeriod
    local.forEach((v, i) => { target[i] += v })
    out.items.push({ id: it.id, name: it.name, category: it.category, valuesLocal: local, total: local.reduce((a, b) => a + b, 0) })
  }
  if (issues.length) return out
  out.netByPeriod = out.benefitsByPeriod.map((b, i) => b - out.costsByPeriod[i])
  out.totalBenefits = out.benefitsByPeriod.reduce((a, b) => a + b, 0)
  out.totalCosts = out.costsByPeriod.reduce((a, b) => a + b, 0)
  out.totalNet = out.totalBenefits - out.totalCosts
  out.valid = true
  return out
}
