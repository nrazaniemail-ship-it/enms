/**
 * COMFAR III "Change of planning horizon" (Expert Manual VII.G).
 * When the structure of the planning horizon changes, existing periodic data are fitted into the new structure:
 *  - construction and production phases are transferred independently;
 *  - data of an old period go to the new period containing the old period's start date relative to the phase start
 *    (the first/latest new period commencing on or before it); new periods that receive nothing hold zero data;
 *  - new construction shorter  -> all data beyond the last corresponding period go to the last new construction period;
 *  - new production shorter    -> data beyond are ignored;
 *  - new construction longer   -> new periods are zero;
 *  - new production longer     -> the last year of the old horizon is duplicated into the new periods.
 */
export type HorizonPeriod = { startDate: string; endDate: string }
export type HorizonSource = { sources: number[]; kind: 'mapped' | 'zero' | 'duplicated' | 'aggregated-into-last-construction' }
export type HorizonTransferMap = { map: HorizonSource[]; warnings: string[]; valid: boolean; issues: string[] }

const DAY = 86400000
const ms = (iso: string) => Date.parse(iso + 'T00:00:00.000Z')
/** calendar-aligned ordinal: whole months and day of month, immune to leap-year drift. */
const key = (iso: string) => { const d = new Date(ms(iso)); return (d.getUTCFullYear() * 12 + d.getUTCMonth()) * 32 + d.getUTCDate() }
const validDate = (iso: string) => /^\d{4}-\d{2}-\d{2}$/.test(iso) && Number.isFinite(ms(iso)) && new Date(ms(iso)).toISOString().slice(0, 10) === iso

/** Number of leading periods that start before the construction end (exclusive boundary date). */
export function countConstructionPeriods(periods: HorizonPeriod[], productionStartDate: string): number {
  const boundary = ms(productionStartDate)
  return periods.filter(p => ms(p.startDate) < boundary).length
}

export function buildHorizonTransferMap(oldPeriods: HorizonPeriod[], newPeriods: HorizonPeriod[], oldConstruction: number, newConstruction: number): HorizonTransferMap {
  const issues: string[] = [], warnings: string[] = []
  const bad = (): HorizonTransferMap => ({ map: [], warnings, valid: false, issues })
  for (const [name, list] of [['old', oldPeriods], ['new', newPeriods]] as const) {
    if (!list.length) issues.push('The ' + name + ' planning horizon has no periods.')
    list.forEach((p, i) => {
      if (!validDate(p.startDate) || !validDate(p.endDate) || ms(p.endDate) < ms(p.startDate)) issues.push('Invalid ' + name + ' period ' + (i + 1) + '.')
      else if (i > 0 && ms(p.startDate) !== ms(list[i - 1].endDate) + DAY) issues.push('The ' + name + ' periods are not contiguous before period ' + (i + 1) + '.')
    })
  }
  for (const [name, c, n] of [['old', oldConstruction, oldPeriods.length], ['new', newConstruction, newPeriods.length]] as const)
    if (!Number.isInteger(c) || c < 0 || c > n) issues.push('The ' + name + ' construction period count must be an integer between 0 and ' + n + '.')
  if (issues.length) return bad()

  const map: HorizonSource[] = newPeriods.map(() => ({ sources: [], kind: 'zero' as const }))
  const oldC = oldPeriods.slice(0, oldConstruction), oldP = oldPeriods.slice(oldConstruction)
  const newC = newPeriods.slice(0, newConstruction), newP = newPeriods.slice(newConstruction)
  let collisions = 0

  const transferPhase = (oldPhase: HorizonPeriod[], oldBase: number, newPhase: HorizonPeriod[], newBase: number, phase: 'construction' | 'production') => {
    if (!oldPhase.length || !newPhase.length) {
      if (phase === 'construction' && oldPhase.length && !newPhase.length) warnings.push('The new horizon has no construction phase; construction data are dropped.')
      return
    }
    const oldStart = key(oldPhase[0].startDate), newStart = key(newPhase[0].startDate)
    const newEndRel = key(newPhase[newPhase.length - 1].endDate) - newStart
    oldPhase.forEach((p, i) => {
      const rel = key(p.startDate) - oldStart
      // the new period commencing on or before the relative start date
      let target = -1
      for (let k = 0; k < newPhase.length; k++) if (key(newPhase[k].startDate) - newStart <= rel) target = k
      const beyond = rel > newEndRel
      if (phase === 'construction' && beyond) {
        const slot = map[newBase + newPhase.length - 1]
        slot.sources.push(oldBase + i); slot.kind = slot.sources.length > 1 || slot.kind === 'mapped' ? 'aggregated-into-last-construction' : 'mapped'
        return
      }
      if (phase === 'production' && beyond) return // ignored
      const slot = map[newBase + target]
      if (slot.kind === 'zero') { slot.sources = [oldBase + i]; slot.kind = 'mapped' }
      else if (slot.kind === 'mapped') collisions++
      else slot.sources.push(oldBase + i)
    })
    if (phase === 'construction') return
    // production phase longer: duplicate the last old year into the new periods beyond the old horizon
    const oldEnd = ms(oldPhase[oldPhase.length - 1].endDate)
    const oldEndKey = key(oldPhase[oldPhase.length - 1].endDate)
    const lastYearStart = oldEnd - 365 * DAY
    newPhase.forEach((p, k) => {
      if (key(p.startDate) - newStart <= oldEndKey - oldStart) return
      // position of the new period in the old frame, shifted back by whole years until inside the old production phase
      let probe = key(p.startDate) - newStart + oldStart
      while (probe > oldEndKey) probe -= 12 * 32
      const lastYearPeriods = oldPhase.map((q, i) => ({ q, i })).filter(({ q }) => ms(q.endDate) >= lastYearStart)
      const pool = lastYearPeriods.length ? lastYearPeriods : [{ q: oldPhase[oldPhase.length - 1], i: oldPhase.length - 1 }]
      const hit = pool.filter(({ q }) => key(q.startDate) <= probe && key(q.endDate) >= probe)
      const src = (hit.length ? hit[0] : pool[pool.length - 1]).i
      map[newBase + k] = { sources: [oldBase + src], kind: 'duplicated' }
    })
  }
  transferPhase(oldC, 0, newC, 0, 'construction')
  transferPhase(oldP, oldConstruction, newP, newConstruction, 'production')
  if (collisions) warnings.push(collisions + ' old period(s) fell into an already filled new period; only the first one was kept. Rearrange the periodic data.')
  return { map, warnings, valid: true, issues }
}

/** Applies a transfer map to a dense numeric series (aggregated slots are summed; zero slots stay 0). */
export function transferSeries(values: number[], transfer: HorizonTransferMap): number[] {
  if (!transfer.valid) return values.slice()
  return transfer.map.map(slot => slot.kind === 'zero' ? 0 : slot.sources.reduce((a, i) => a + (values[i] ?? 0), 0))
}

/** Maps an old 1-based period number (event data) to the new 1-based period number, or null when it is dropped. */
export function transferPeriodNumber(oldPeriod: number, transfer: HorizonTransferMap): number | null {
  if (!transfer.valid) return oldPeriod
  const idx = transfer.map.findIndex(slot => slot.kind !== 'duplicated' && slot.sources.includes(oldPeriod - 1))
  return idx < 0 ? null : idx + 1
}

const isDense = (arr: unknown[]) => arr.length > 0 && arr.every(r => r && typeof r === 'object' && typeof (r as { period?: unknown }).period === 'string' && /^\d+$/.test((r as { period: string }).period))
const zeroed = (row: Record<string, unknown>) => Object.fromEntries(Object.entries(row).map(([k, v]) => [k, typeof v === 'number' ? 0 : v]))

/**
 * Migrates period-keyed data inside a form tree. Dense arrays of `{period:"1".."n"}` rows are rebuilt for the new horizon;
 * `*StartPeriod`/`*EndPeriod` numbers and numeric `period` fields of event rows are renumbered (dropped rows are removed).
 */
export function migratePeriodicFormData<T>(forms: T, transfer: HorizonTransferMap): { value: T; changedArrays: number } {
  let changedArrays = 0
  const walk = (node: unknown): unknown => {
    if (Array.isArray(node)) {
      if (isDense(node)) {
        const byPeriod = new Map((node as Record<string, unknown>[]).map(r => [Number(r.period), r]))
        const template = node[node.length - 1] as Record<string, unknown>
        changedArrays++
        return transfer.map.map((slot, k) => {
          const src = slot.kind === 'zero' ? undefined : byPeriod.get(slot.sources[0] + 1)
          const copy = src ? JSON.parse(JSON.stringify(src)) as Record<string, unknown> : zeroed(JSON.parse(JSON.stringify(template)) as Record<string, unknown>)
          if (src && slot.sources.length > 1) for (const key of Object.keys(copy)) if (typeof copy[key] === 'number') copy[key] = slot.sources.reduce((a, i) => a + Number((byPeriod.get(i + 1) as Record<string, unknown> | undefined)?.[key] ?? 0), 0)
          copy.period = String(k + 1)
          return copy
        })
      }
      const mapped = node.map(walk)
      const evented = mapped.filter(r => !(r && typeof r === 'object' && typeof (r as { period?: unknown }).period === 'number' && (r as { period: number }).period === -1))
      return evented
    }
    if (node && typeof node === 'object') {
      const out: Record<string, unknown> = {}
      for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
        if (typeof value === 'number' && /(^|[a-z])(Start|End)Period$/.test(key)) {
          const next = transferPeriodNumber(value, transfer)
          out[key] = next ?? Math.min(Math.max(1, value), transfer.map.length)
        } else if (key === 'period' && typeof value === 'number') {
          const next = transferPeriodNumber(value, transfer)
          out[key] = next ?? -1
        } else if (key === 'indirectEffects' && Array.isArray(value)) {
          // COMFAR VIII.K: indirect-effect rows carry one value per period; re-map them like any other periodic series.
          changedArrays++
          out[key] = (value as { values?: (number | null)[] }[]).map(item => {
            const old = Array.isArray(item.values) ? item.values : []
            return { ...item, values: transfer.map.map(slot => slot.kind === 'zero' ? null : slot.sources.reduce((a, i) => a + Number(old[i] ?? 0), 0)) }
          })
        } else out[key] = walk(value)
      }
      return out
    }
    return node
  }
  return { value: walk(forms) as T, changedArrays }
}
