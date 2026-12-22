import type { ProjectModelFinancialFormDrafts } from './projectModelFormDrafts'

/**
 * COMFAR III Sensitivity module, "Global change of input data" (Expert Manual XIII.A.1).
 * For each item of Fixed investment costs, Production costs, Sales programme and Economic analysis (indirect effects)
 * the quantity and the price can be changed by a percentage that is constant over the whole planning horizon.
 * For economic items only the value (Q × p) change is entered. Totals follow the product (1+dQ)(1+dP) so that the
 * stated total and the quantity × price stay consistent; missing numbers stay missing (never replaced by zero).
 */
export type GlobalChangeGroup = 'fixedInvestment' | 'productionCosts' | 'sales' | 'economic'
export type GlobalChangeRow = { group: GlobalChangeGroup; id: string; quantityPercent: number; pricePercent: number }
export type GlobalChangeResult = { valid: boolean; issues: string[]; forms: ProjectModelFinancialFormDrafts; changedEntries: number; changedItems: number }

const factor = (percent: number) => 1 + percent / 100
const scale = (value: number | null | undefined, f: number): number | null | undefined => (value === null || value === undefined ? value : value * f)

export function applyGlobalInputChanges(forms: ProjectModelFinancialFormDrafts, changes: GlobalChangeRow[]): GlobalChangeResult {
  const issues: string[] = []
  const seen = new Set<string>()
  for (const c of changes) {
    const k = c.group + ':' + c.id
    if (seen.has(k)) issues.push('Duplicate change for ' + k + '.')
    seen.add(k)
    if (!Number.isFinite(c.quantityPercent) || !Number.isFinite(c.pricePercent) || c.quantityPercent <= -100 || c.pricePercent <= -100) issues.push('Percent changes for ' + k + ' must be finite and greater than -100%.')
  }
  const exists = (group: GlobalChangeGroup, id: string) =>
    group === 'fixedInvestment' ? forms.assets.some(a => a.id === id)
      : group === 'productionCosts' ? forms.productionCosts.some(a => a.id === id)
        : group === 'sales' ? forms.sales.some(a => a.productId === id)
          : (forms.economic.adjustments ?? []).some(a => a.id === id)
  for (const c of changes) if (!exists(c.group, c.id)) issues.push('Unknown item ' + c.group + ':' + c.id + '.')
  if (issues.length) return { valid: false, issues, forms, changedEntries: 0, changedItems: 0 }

  const out = JSON.parse(JSON.stringify(forms)) as ProjectModelFinancialFormDrafts
  let entries = 0, items = 0
  const pick = (group: GlobalChangeGroup, id: string) => changes.find(c => c.group === group && c.id === id && (c.quantityPercent !== 0 || c.pricePercent !== 0))
  for (const asset of out.assets) {
    const c = pick('fixedInvestment', asset.id); if (!c) continue
    const q = factor(c.quantityPercent), p = factor(c.pricePercent); items++
    for (const row of asset.acquisitionPeriods) { row.quantity = scale(row.quantity, q) as number | null; row.unitPrice = scale(row.unitPrice, p) as number | null; row.total = scale(row.total, q * p) as number | null; entries++ }
  }
  for (const cost of out.productionCosts) {
    const c = pick('productionCosts', cost.id); if (!c) continue
    const q = factor(c.quantityPercent), p = factor(c.pricePercent); items++
    cost.standardQuantity = scale(cost.standardQuantity, q) as number | null
    cost.standardUnitPrice = scale(cost.standardUnitPrice, p) as number | null
    cost.standardTotal = scale(cost.standardTotal, q * p) as number | null
    entries++
    for (const adj of cost.adjustments) { adj.quantity = scale(adj.quantity, q) as number | null; adj.unitPrice = scale(adj.unitPrice, p) as number | null; adj.total = scale(adj.total, q * p) as number | null; entries++ }
  }
  for (const sale of out.sales) {
    const c = pick('sales', sale.productId); if (!c) continue
    const q = factor(c.quantityPercent), p = factor(c.pricePercent); items++
    for (const row of sale.periods) { row.salesQuantity = scale(row.salesQuantity, q) as number | null; row.netUnitPrice = scale(row.netUnitPrice, p) as number | null; entries++ }
  }
  for (const adj of out.economic.adjustments ?? []) {
    const c = pick('economic', adj.id); if (!c) continue
    // only the value change (Q × p) is entered for economic items; quantity percent is the value percent
    const v = factor(c.quantityPercent) * factor(c.pricePercent); items++
    adj.financialAmount = scale(adj.financialAmount, v) as number | null; adj.economicAmount = scale(adj.economicAmount, v) as number | null
    if (adj.unitPrice !== undefined) adj.unitPrice = scale(adj.unitPrice, factor(c.pricePercent)) as number | null
    entries++
  }
  return { valid: true, issues: [], forms: out, changedEntries: entries, changedItems: items }
}
