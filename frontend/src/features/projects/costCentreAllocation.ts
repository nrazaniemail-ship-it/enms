/**
 * COMFAR III cost-centre analysis and cost allocation to products (Expert Manual VII.J and VII "Cost centres and cost allocation").
 *
 * - Six cost-centre groups (production, storage, environment, marketing, services, administration).
 * - A product is a profit centre; indirect costs assigned to a cost centre are allocated ONLY to the products
 *   assigned to that centre. Indirect items without a centre are spread over all products.
 * - Standard allocation keys: direct cost, direct factory cost, direct material cost, direct labour cost,
 *   sales revenue, equally among products; plus user-defined keys (percentages must total 100 %).
 * The function works on one period; call it per period for schedules.
 */
export type CostCentreGroup = 'production' | 'storage' | 'environment' | 'marketing' | 'services' | 'administration'
export const COST_CENTRE_GROUPS: CostCentreGroup[] = ['production', 'storage', 'environment', 'marketing', 'services', 'administration']
export type AllocationKey = 'direct-cost' | 'direct-factory-cost' | 'direct-material-cost' | 'direct-labour-cost' | 'sales-revenue' | 'equal-products' | 'user-defined'
export const ALLOCATION_KEYS: AllocationKey[] = ['direct-cost', 'direct-factory-cost', 'direct-material-cost', 'direct-labour-cost', 'sales-revenue', 'equal-products', 'user-defined']

export type AllocationCentre = { id: string; name: string; group?: CostCentreGroup | null; productIds?: string[] }
export type AllocationProduct = {
  productId: string; revenue: number
  /** total direct (factory) cost of the product in the period */
  directCost: number
  /** subsets of the direct cost used by the material/labour keys; missing = 0 */
  materialCost?: number; labourCost?: number
}
export type AllocationDirectItem = { id: string; label: string; productId: string; centreId: string | null; amount: number }
export type AllocationIndirectItem = {
  id: string; label: string; centreId: string | null; amount: number; key: AllocationKey
  /** product id -> percentage, required for the user-defined key (must total 100 over the eligible products) */
  userPercentages?: Record<string, number>
}
export type CostCentreAllocationInput = {
  centres: AllocationCentre[]; products: AllocationProduct[]
  directItems?: AllocationDirectItem[]; indirectItems: AllocationIndirectItem[]
  /** depreciation and interest may be assigned to a centre like any indirect item (they are passed as ordinary items). */
}
export type CostCentreResultRow = { centreId: string; name: string; group: CostCentreGroup | null; direct: number; indirect: number; total: number }
export type ProductAllocationRow = {
  productId: string; revenue: number; directCost: number
  allocatedByItem: Record<string, number>; allocatedIndirect: number
  totalCost: number; margin: number; marginPercent: number | null
}
export type CostCentreAllocationResult = {
  valid: boolean; issues: string[]
  centres: CostCentreResultRow[]
  products: ProductAllocationRow[]
  totalIndirect: number; totalAllocated: number
  /** indirect cost that could not be allocated (centre without products, invalid key) */
  unallocated: number
  unallocatedItemIds: string[]
}

const keyWeight = (key: AllocationKey, p: AllocationProduct): number => {
  switch (key) {
    case 'direct-cost': case 'direct-factory-cost': return p.directCost
    case 'direct-material-cost': return p.materialCost ?? 0
    case 'direct-labour-cost': return p.labourCost ?? 0
    case 'sales-revenue': return p.revenue
    case 'equal-products': return 1
    default: return NaN
  }
}

export function buildCostCentreAllocation(input: CostCentreAllocationInput): CostCentreAllocationResult {
  const issues: string[] = []
  const empty = (): CostCentreAllocationResult => ({ valid: false, issues, centres: [], products: [], totalIndirect: 0, totalAllocated: 0, unallocated: 0, unallocatedItemIds: [] })
  const { centres, products } = input
  if (!products.length) { issues.push('At least one product is required.'); return empty() }
  const productIds = new Set(products.map(p => p.productId))
  if (productIds.size !== products.length) { issues.push('Duplicate product ids.'); return empty() }
  const centreIds = new Set(centres.map(c => c.id))
  if (centreIds.size !== centres.length) { issues.push('Duplicate cost-centre ids.'); return empty() }
  for (const c of centres) for (const id of c.productIds ?? []) if (!productIds.has(id)) issues.push('Cost centre ' + c.id + ' references unknown product ' + id + '.')
  for (const p of products) if (![p.revenue, p.directCost, p.materialCost ?? 0, p.labourCost ?? 0].every(Number.isFinite) || p.directCost < 0) issues.push('Product ' + p.productId + ' has invalid amounts.')
  const direct = input.directItems ?? []
  for (const d of direct) {
    if (!productIds.has(d.productId)) issues.push('Direct item ' + d.id + ' references an unknown product.')
    if (d.centreId && !centreIds.has(d.centreId)) issues.push('Direct item ' + d.id + ' references an unknown cost centre.')
    if (!Number.isFinite(d.amount)) issues.push('Direct item ' + d.id + ' has an invalid amount.')
  }
  const itemIds = new Set<string>()
  for (const it of input.indirectItems) {
    if (itemIds.has(it.id)) issues.push('Duplicate indirect item id ' + it.id + '.')
    itemIds.add(it.id)
    if (!Number.isFinite(it.amount) || it.amount < 0) issues.push('Indirect item ' + it.id + ' must have a non-negative amount.')
    if (it.centreId && !centreIds.has(it.centreId)) issues.push('Indirect item ' + it.id + ' references an unknown cost centre.')
    if (!ALLOCATION_KEYS.includes(it.key)) issues.push('Indirect item ' + it.id + ' has an unknown allocation key.')
  }
  if (issues.length) return empty()

  const rows: ProductAllocationRow[] = products.map(p => ({ productId: p.productId, revenue: p.revenue, directCost: p.directCost, allocatedByItem: {}, allocatedIndirect: 0, totalCost: 0, margin: 0, marginPercent: null }))
  const rowOf = new Map(rows.map(r => [r.productId, r]))
  const centreIndirect: Record<string, number> = {}
  const unallocatedItemIds: string[] = []
  let totalIndirect = 0, totalAllocated = 0

  for (const it of input.indirectItems) {
    totalIndirect += it.amount
    if (it.centreId) centreIndirect[it.centreId] = (centreIndirect[it.centreId] ?? 0) + it.amount
    // eligible products: those assigned to the centre; an item without a centre goes to all products
    const centre = it.centreId ? centres.find(c => c.id === it.centreId)! : null
    const eligible = centre ? products.filter(p => (centre.productIds ?? []).includes(p.productId)) : products
    if (!eligible.length) { issues.push('Cost centre ' + centre!.id + ' has no assigned products; item ' + it.id + ' stays unallocated.'); unallocatedItemIds.push(it.id); continue }
    let weights: number[]
    if (it.key === 'user-defined') {
      weights = eligible.map(p => it.userPercentages?.[p.productId] ?? NaN)
      const sum = weights.reduce((a, b) => a + b, 0)
      if (weights.some(w => !Number.isFinite(w) || w < 0) || Math.abs(sum - 100) > 1e-8) {
        issues.push('User-defined key of item ' + it.id + ' must give non-negative percentages totalling 100 over the eligible products.'); unallocatedItemIds.push(it.id); continue
      }
    } else weights = eligible.map(p => keyWeight(it.key, p))
    const total = weights.reduce((a, b) => a + b, 0)
    if (!(total > 0)) { issues.push('Allocation key of item ' + it.id + ' has a zero total over the eligible products.'); unallocatedItemIds.push(it.id); continue }
    eligible.forEach((p, i) => {
      const part = it.amount * weights[i] / total
      const r = rowOf.get(p.productId)!
      r.allocatedByItem[it.id] = (r.allocatedByItem[it.id] ?? 0) + part
      r.allocatedIndirect += part
      totalAllocated += part
    })
  }
  for (const r of rows) {
    r.totalCost = r.directCost + r.allocatedIndirect
    r.margin = r.revenue - r.totalCost
    r.marginPercent = r.revenue !== 0 ? r.margin / r.revenue * 100 : null
  }
  const centreDirect: Record<string, number> = {}
  for (const d of direct) if (d.centreId) centreDirect[d.centreId] = (centreDirect[d.centreId] ?? 0) + d.amount
  const centreRows: CostCentreResultRow[] = centres.map(c => {
    const d = centreDirect[c.id] ?? 0, i = centreIndirect[c.id] ?? 0
    return { centreId: c.id, name: c.name, group: c.group ?? null, direct: d, indirect: i, total: d + i }
  })
  return { valid: true, issues, centres: centreRows, products: rows, totalIndirect, totalAllocated, unallocated: totalIndirect - totalAllocated, unallocatedItemIds }
}

/**
 * COMFAR IX/X: cost by cost centre over the planning horizon. Runs the one-period allocation for every period and
 * lays the results out as schedules (centre x period, group x period, product margin x period).
 */
export type CostCentreSchedule = {
  valid: boolean; issues: string[]; periodCount: number
  centres: { centreId: string; name: string; group: CostCentreGroup | null; direct: number[]; indirect: number[]; total: number[]; sum: number }[]
  groups: { group: CostCentreGroup | 'none'; total: number[]; sum: number }[]
  totalByPeriod: number[]; grandTotal: number
  products: { productId: string; revenue: number[]; directCost: number[]; allocated: number[]; margin: number[]; allocatedSum: number; marginSum: number }[]
  unallocatedByPeriod: number[]
}

export function buildCostCentreSchedule(periods: CostCentreAllocationInput[]): CostCentreSchedule {
  const n = periods.length
  const issues: string[] = []
  const bad = (): CostCentreSchedule => ({ valid: false, issues, periodCount: n, centres: [], groups: [], totalByPeriod: [], grandTotal: 0, products: [], unallocatedByPeriod: [] })
  if (!n) { issues.push('At least one period is required.'); return bad() }
  const results = periods.map((p, i) => ({ r: buildCostCentreAllocation(p), i }))
  for (const { r, i } of results) if (!r.valid) issues.push('Period ' + (i + 1) + ': ' + r.issues.join(' '))
  if (issues.length) return bad()
  const first = results[0].r
  const sig = (r: CostCentreAllocationResult) => r.centres.map(c => c.centreId).join('|') + '#' + r.products.map(p => p.productId).join('|')
  if (results.some(x => sig(x.r) !== sig(first))) { issues.push('Cost centres and products must be identical in every period.'); return bad() }
  const zero = () => Array.from({ length: n }, () => 0)
  const sum = (a: number[]) => a.reduce((x, y) => x + y, 0)
  for (const { r, i } of results) if (r.unallocated > 0.005) issues.push('Period ' + (i + 1) + ': ' + r.unallocated.toFixed(2) + ' of indirect cost is unallocated.')
  const centres = first.centres.map((c, k) => {
    const direct = results.map(x => x.r.centres[k].direct), indirect = results.map(x => x.r.centres[k].indirect), total = results.map(x => x.r.centres[k].total)
    return { centreId: c.centreId, name: c.name, group: c.group, direct, indirect, total, sum: sum(total) }
  })
  const groupMap = new Map<CostCentreGroup | 'none', number[]>()
  for (const c of centres) { const key = c.group ?? 'none'; const acc = groupMap.get(key) ?? zero(); c.total.forEach((v, i) => { acc[i] += v }); groupMap.set(key, acc) }
  const groups = [...COST_CENTRE_GROUPS, 'none' as const].filter(g => groupMap.has(g)).map(g => ({ group: g, total: groupMap.get(g)!, sum: sum(groupMap.get(g)!) }))
  const totalByPeriod = zero(); centres.forEach(c => c.total.forEach((v, i) => { totalByPeriod[i] += v }))
  const products = first.products.map((p, k) => {
    const revenue = results.map(x => x.r.products[k].revenue), directCost = results.map(x => x.r.products[k].directCost)
    const allocated = results.map(x => x.r.products[k].allocatedIndirect), margin = results.map(x => x.r.products[k].margin)
    return { productId: p.productId, revenue, directCost, allocated, margin, allocatedSum: sum(allocated), marginSum: sum(margin) }
  })
  return { valid: true, issues, periodCount: n, centres, groups, totalByPeriod, grandTotal: sum(totalByPeriod), products, unallocatedByPeriod: results.map(x => x.r.unallocated) }
}
