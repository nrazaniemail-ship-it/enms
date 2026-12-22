/**
 * COMFAR III "Stock model" (Expert Manual XI.K "Net working capital", and VII.F special features).
 *
 * Material inventories (raw materials, factory supplies, utilities, energy, spare parts) are calculated either from
 * QUANTITY (units × price) or from total VALUE. The starting balance plus the initial stocks procured during the
 * construction phase are consumed at the earliest possible production period, which reduces the working capital the
 * project must finance.
 *
 *  c   = 360·(m/12)/Mdc = 30·m/Mdc              coefficient of turnover (m = period months, Mdc = days coverage)
 *  Quantity:  RS_j = S_j·Q_j / c_j ;  WCQ_0 = IQ = SB + ΣIS ;  X_j = WCQ_{j-1} − S_j·Q_j ;  WCQ_j = max(X_j, RS_j)
 *             δWCV_j = WCQ_j·C_j − WCQ_{j-1}·C_{j-1}
 *  Value:     RV_j = B_j / c_j ;          WCV_0 = IVT = SB + ΣIV ; X_j = WCV_{j-1} − B_j ; WCV_j = max(X_j, RV_j)
 *             δWCV_j = WCV_j − WCV_{j-1}      (WCV_0 = 0 for accounts receivable / payable)
 * Finished products are always calculated by quantity in the sales and production programme and are not handled here.
 */
export type StockCategory = 'material' | 'work-in-progress' | 'cash' | 'receivable' | 'payable'
export type StockMode = 'quantity' | 'value'
export type StockItemInput = {
  id: string; name: string; category: StockCategory; mode: StockMode
  /** days coverage Mdc (> 0) */
  daysCoverage: number
  /** length of each production period in months (> 0) */
  periodMonths: number[]
  /** starting balance (units in quantity mode, amount in value mode); expansion/rehabilitation projects */
  startingBalance?: number
  /** initial stocks procured in the construction-phase periods (material items only) */
  initialStocks?: number[]
  /** quantity mode: consumption of the production period = production quantity × quantity per unit */
  productionQuantity?: number[]; quantityPerUnit?: number[]; price?: number[]
  /** price attached to the opening quantity (defaults to the first production-period price) */
  initialPrice?: number
  /** value mode: basis B_j */
  basis?: number[]
}
export type StockPeriodRow = {
  period: number; turnover: number
  /** quantity mode: consumption; value mode: basis */
  usage: number
  required: number; closingStock: number
  /** value of the closing balance */
  closingValue: number; deltaValue: number
  /** part of the opening inventory consumed in the period */
  initialStockConsumed: number
  /** decrease of an inventory, recognised as other income in COMFAR */
  releasedAsOtherIncome: number
}
export type StockItemResult = { id: string; name: string; category: StockCategory; mode: StockMode; valid: boolean; issues: string[]; initialStock: number; rows: StockPeriodRow[] }
export type StockNetWorkingCapital = {
  valid: boolean; issues: string[]
  currentAssets: number[]; currentLiabilities: number[]; netWorkingCapital: number[]
  deltaCurrentAssets: number[]; deltaCurrentLiabilities: number[]; changeInNetWorkingCapital: number[]
  items: StockItemResult[]
}

export function stockTurnoverCoefficient(periodMonths: number, daysCoverage: number): number | null {
  if (!Number.isFinite(periodMonths) || periodMonths <= 0 || !Number.isFinite(daysCoverage) || daysCoverage <= 0) return null
  return 360 * (periodMonths / 12) / daysCoverage
}

const finiteArray = (a: number[] | undefined, n: number) => !!a && a.length === n && a.every(Number.isFinite)

export function calculateStockItem(item: StockItemInput): StockItemResult {
  const issues: string[] = []
  const n = item.periodMonths.length
  const fail = (): StockItemResult => ({ id: item.id, name: item.name, category: item.category, mode: item.mode, valid: false, issues, initialStock: 0, rows: [] })
  if (!n) issues.push('At least one production period is required.')
  if (item.mode !== 'quantity' && item.mode !== 'value') issues.push('Unknown stock model mode.')
  if (item.mode === 'quantity' && item.category !== 'material') issues.push('The quantity algorithm applies only to material items (finished products are handled in the sales programme).')
  if (item.category === 'receivable' || item.category === 'payable') {
    if (item.mode !== 'value') issues.push('Receivables and payables are calculated by value.')
    if ((item.startingBalance ?? 0) !== 0 || (item.initialStocks ?? []).some(v => v !== 0)) issues.push('Receivables and payables start at zero.')
  }
  if (item.category !== 'material' && (item.initialStocks ?? []).some(v => v !== 0)) issues.push('Initial stocks are defined only for material items.')
  if (item.periodMonths.some(m => !Number.isFinite(m) || m <= 0)) issues.push('Period lengths must be positive.')
  if (!Number.isFinite(item.daysCoverage) || item.daysCoverage <= 0) issues.push('Days coverage must be positive.')
  if ((item.startingBalance ?? 0) < 0 || !Number.isFinite(item.startingBalance ?? 0)) issues.push('Starting balance must be non-negative.')
  if ((item.initialStocks ?? []).some(v => !Number.isFinite(v) || v < 0)) issues.push('Initial stocks must be non-negative.')
  if (item.mode === 'quantity') {
    if (!finiteArray(item.productionQuantity, n) || !finiteArray(item.quantityPerUnit, n) || !finiteArray(item.price, n)) issues.push('Production quantity, quantity per unit and price are required for every production period.')
    else if (item.productionQuantity!.some(v => v < 0) || item.quantityPerUnit!.some(v => v < 0) || item.price!.some(v => v < 0)) issues.push('Quantities and prices must be non-negative.')
  } else if (!finiteArray(item.basis, n) || item.basis!.some(v => v < 0)) issues.push('A non-negative basis is required for every production period.')
  if (item.initialPrice !== undefined && (!Number.isFinite(item.initialPrice) || item.initialPrice < 0)) issues.push('Initial price must be non-negative.')
  if (issues.length) return fail()

  const initial = (item.category === 'receivable' || item.category === 'payable') ? 0 : (item.startingBalance ?? 0) + (item.initialStocks ?? []).reduce((a, b) => a + b, 0)
  const rows: StockPeriodRow[] = []
  let prevQty = initial
  let prevValue = item.mode === 'quantity' ? initial * (item.initialPrice ?? item.price![0]) : initial
  for (let j = 0; j < n; j++) {
    const c = stockTurnoverCoefficient(item.periodMonths[j], item.daysCoverage)!
    if (item.mode === 'quantity') {
      const usage = item.productionQuantity![j] * item.quantityPerUnit![j]
      const required = usage / c
      const x = prevQty - usage
      const qty = x > required ? x : required
      const value = qty * item.price![j]
      const consumed = Math.min(prevQty, usage)
      const delta = value - prevValue
      rows.push({ period: j + 1, turnover: c, usage, required, closingStock: qty, closingValue: value, deltaValue: delta, initialStockConsumed: consumed, releasedAsOtherIncome: Math.max(0, -delta) })
      prevQty = qty; prevValue = value
    } else {
      const usage = item.basis![j]
      const required = usage / c
      const x = prevValue - usage
      const value = x > required ? x : required
      const consumed = Math.min(prevValue, usage)
      const delta = value - prevValue
      rows.push({ period: j + 1, turnover: c, usage, required, closingStock: value, closingValue: value, deltaValue: delta, initialStockConsumed: consumed, releasedAsOtherIncome: Math.max(0, -delta) })
      prevValue = value
    }
  }
  return { id: item.id, name: item.name, category: item.category, mode: item.mode, valid: true, issues: [], initialStock: initial, rows }
}

/** Net working capital from a set of stock-model items: assets (material, WIP, cash, receivables) less liabilities (payables). */
export function calculateStockNetWorkingCapital(items: StockItemInput[]): StockNetWorkingCapital {
  const results = items.map(calculateStockItem)
  const issues = results.flatMap(r => r.issues.map(i => r.name + ': ' + i))
  const n = items[0]?.periodMonths.length ?? 0
  if (items.some(i => i.periodMonths.length !== n)) issues.push('All items must cover the same number of production periods.')
  if (new Set(items.map(i => i.id)).size !== items.length) issues.push('Duplicate item ids.')
  const empty = (): StockNetWorkingCapital => ({ valid: false, issues, currentAssets: [], currentLiabilities: [], netWorkingCapital: [], deltaCurrentAssets: [], deltaCurrentLiabilities: [], changeInNetWorkingCapital: [], items: results })
  if (issues.length || !items.length) return empty()
  const assets = Array(n).fill(0) as number[], liabilities = Array(n).fill(0) as number[]
  results.forEach((r, k) => r.rows.forEach((row, j) => { (items[k].category === 'payable' ? liabilities : assets)[j] += row.closingValue }))
  const openingOf = (kind: 'asset' | 'liability') => results.reduce((a, r, k) => (items[k].category === 'payable') === (kind === 'liability') ? a + (r.mode === 'quantity' ? r.initialStock * (items[k].initialPrice ?? items[k].price![0]) : r.initialStock) : a, 0)
  const open = { a: openingOf('asset'), l: openingOf('liability') }
  const dA = assets.map((v, j) => v - (j === 0 ? open.a : assets[j - 1]))
  const dL = liabilities.map((v, j) => v - (j === 0 ? open.l : liabilities[j - 1]))
  return {
    valid: true, issues, currentAssets: assets, currentLiabilities: liabilities, netWorkingCapital: assets.map((v, j) => v - liabilities[j]),
    deltaCurrentAssets: dA, deltaCurrentLiabilities: dL, changeInNetWorkingCapital: dA.map((v, j) => v - dL[j]), items: results,
  }
}
