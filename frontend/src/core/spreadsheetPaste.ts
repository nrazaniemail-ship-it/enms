/**
 * Excel / Google-Sheets style data entry for every form of the app.
 *
 *  - Paste a cell, a row, a column or a block copied from a spreadsheet into any input: the values are spread over the
 *    neighbouring inputs (rows = successive `.fw-grid` / `.fw-row` / `<tr>` rows, columns = the inputs of a row).
 *  - Persian / Arabic-Indic digits, thousands separators (",", "٬", "،", space), the Arabic decimal mark "٫",
 *    accounting negatives "(1,234)", unicode minus and a trailing "%" are understood.
 *  - When more rows are pasted than the form has, the "add row" button that follows the grid is pressed automatically.
 *  - Enter / Shift+Enter move down / up in the same column like a spreadsheet.
 */

const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹'
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩'

export function toLatinDigits(text: string): string {
  return text.replace(/[۰-۹]/g, c => String(PERSIAN_DIGITS.indexOf(c))).replace(/[٠-٩]/g, c => String(ARABIC_DIGITS.indexOf(c)))
}

/** Parses a number typed or copied in any common notation. Returns null when the text is not a number. */
export function parseSpreadsheetNumber(raw: string): number | null {
  let s = toLatinDigits(raw).replace(/[‎‏‪-‮ ‌]/g, '').trim()
  if (s === '' || s === '-' || s === '—') return null
  let negative = false
  if (/^\(.*\)$/.test(s)) { negative = true; s = s.slice(1, -1).trim() }
  s = s.replace(/[−–—]/g, '-')
  if (s.startsWith('-')) { negative = !negative; s = s.slice(1).trim() }
  s = s.replace(/%$/, '').replace(/^[$€£]/, '').trim()
  s = s.replace(/٫/g, '.').replace(/[٬،\s']/g, '')
  // "1.234.567,5" (European) -> "1234567.5"; "1,234,567.5" -> "1234567.5"
  const lastDot = s.lastIndexOf('.'), lastComma = s.lastIndexOf(',')
  if (lastDot >= 0 && lastComma >= 0) {
    s = lastComma > lastDot ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '')
  } else if (lastComma >= 0) {
    // a single comma followed by exactly 3 digits is a thousands separator, otherwise a decimal comma
    s = /^\d{1,3}(,\d{3})+$/.test(s) ? s.replace(/,/g, '') : s.replace(',', '.')
  }
  if (!/^\d*\.?\d+$|^\d+\.$/.test(s)) return null
  const value = Number(s)
  return Number.isFinite(value) ? (negative ? -value : value) : null
}

const div = (a: number, b: number) => Math.trunc(a / b)
const mod = (a: number, b: number) => a - Math.trunc(a / b) * b

/** Jalali -> Gregorian (33-year arithmetic cycle, same algorithm as jalaali-js). */
export function jalaliToGregorian(jy: number, jm: number, jd: number): { gy: number; gm: number; gd: number } {
  const breaks = [-61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060, 2097, 2192, 2262, 2324, 2394, 2456, 3178]
  const gy0 = jy + 621
  let leapJ = -14, jp = breaks[0], jump = 0, n: number
  for (let i = 1; i < breaks.length; i++) {
    const jmBreak = breaks[i]; jump = jmBreak - jp
    if (jy < jmBreak) break
    leapJ += div(jump, 33) * 8 + div(mod(jump, 33), 4); jp = jmBreak
  }
  n = jy - jp
  leapJ += div(n, 33) * 8 + div(mod(n, 33) + 3, 4)
  if (mod(jump, 33) === 4 && jump - n === 4) leapJ += 1
  const leapG = div(gy0, 4) - div((div(gy0, 100) + 1) * 3, 4) - 150
  const march = 20 + leapJ - leapG
  const g2d = (gy: number, gm: number, gd: number) => {
    let d = div((gy + div(gm - 8, 6) + 100100) * 1461, 4) + div(153 * mod(gm + 9, 12) + 2, 5) + gd - 34840408
    return d - div(div(gy + 100100 + div(gm - 8, 6), 100) * 3, 4) + 752
  }
  const jdn = g2d(gy0, 3, march) + (jm - 1) * 31 - div(jm, 7) * (jm - 7) + jd - 1
  let j = 4 * jdn + 139361631
  j = j + div(div(4 * jdn + 183187720, 146097) * 3, 4) * 4 - 3908
  const i = div(mod(j, 1461), 4) * 5 + 308
  const gd = div(mod(i, 153), 5) + 1
  const gm = mod(div(i, 153), 12) + 1
  const gy = div(j, 1461) - 100100 + div(8 - gm, 6)
  return { gy, gm, gd }
}

/**
 * Normalises a date copied from a sheet to the ISO yyyy-mm-dd that date inputs use (Latin digits, "/" -> "-").
 * A year between 1200 and 1600 is read as a Jalali (Solar Hijri) date and converted to Gregorian.
 */
export function parseSpreadsheetDate(raw: string): string | null {
  const s = toLatinDigits(raw).trim().replace(/\//g, '-')
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s)
  if (!m) return null
  let [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null
  if (y >= 1200 && y <= 1600) { const g = jalaliToGregorian(y, mo, d); y = g.gy; mo = g.gm; d = g.gd }
  return `${String(y).padStart(4, '0')}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

/** Splits clipboard text (tab separated, Excel quoting rules) into a grid of strings. */
export function parseClipboardGrid(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = [], cell = '', inQuotes = false
  const src = text.replace(/\r\n?/g, '\n')
  for (let i = 0; i < src.length; i++) {
    const c = src[i]
    if (inQuotes) {
      if (c === '"') { if (src[i + 1] === '"') { cell += '"'; i++ } else inQuotes = false } else cell += c
    } else if (c === '"' && cell === '') inQuotes = true
    else if (c === '\t') { row.push(cell); cell = '' }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = '' }
    else cell += c
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row) }
  // Excel puts a trailing newline after the last row
  while (rows.length > 1 && rows[rows.length - 1].every(x => x === '')) rows.pop()
  return rows
}

export type PasteSummary = { filled: number; skipped: number; addedRows: number; truncatedRows: number; headerMatched?: number; headerUnmatched?: string[] }

type CellInput = HTMLInputElement
const EDITABLE = (el: Element | null): el is CellInput =>
  !!el && el instanceof HTMLInputElement && !el.disabled && !el.readOnly && ['number', 'text', 'date'].includes(el.type)

function rowInputs(row: Element): CellInput[] {
  return Array.from(row.querySelectorAll('input')).filter(EDITABLE)
}

const inputLabel = (i: CellInput) => `${i.type}:${i.closest('label')?.textContent?.trim() ?? i.getAttribute('aria-label') ?? ''}`

/** Rows of one grid are recognised by their first three inputs; later columns may differ (e.g. extra fields in period 1). */
function signature(row: Element): string {
  return rowInputs(row).slice(0, 3).map(inputLabel).join('|')
}

/** The row element of an input and the sibling rows that form the same grid. */
export function locateGrid(input: CellInput): { rows: Element[]; rowIndex: number; colIndex: number } | null {
  const row = input.closest('tr, .fw-grid, .fw-row')
  if (!row || !row.parentElement) return null
  const sig = signature(row)
  const siblings = Array.from(row.parentElement.children).filter(el => el.matches(row.matches('tr') ? 'tr' : '.fw-grid, .fw-row') && signature(el) === sig)
  const rowIndex = siblings.indexOf(row)
  const colIndex = rowInputs(row).indexOf(input)
  return rowIndex < 0 || colIndex < 0 ? null : { rows: siblings, rowIndex, colIndex }
}

function setInputValue(input: CellInput, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
  setter ? setter.call(input, value) : (input.value = value)
  input.dispatchEvent(new Event('input', { bubbles: true }))
  input.classList.add('fw-pasted')
  window.setTimeout(() => input.classList.remove('fw-pasted'), 1200)
}

function coerce(input: CellInput, raw: string): string | null {
  if (raw.trim() === '') return null
  if (input.type === 'number') { const n = parseSpreadsheetNumber(raw); return n === null ? null : String(n) }
  if (input.type === 'date') return parseSpreadsheetDate(raw)
  // text fields holding a pure number (e.g. a period index typed as text) get Latin digits; real text stays untouched
  const t = raw.trim()
  return /^[\d۰-۹٠-٩.,٫٬\s-]+$/.test(t) ? toLatinDigits(t).replace(/[٬\s]/g, '').replace(/٫/g, '.') : t
}

const nextFrame = () => new Promise<void>(resolve => requestAnimationFrame(() => window.setTimeout(resolve, 0)))
const ADD_ROW_BUTTON = /افزودن|Add\b/i

/** The "add row" button that belongs to a grid: the first matching button after its last row, before the next heading. */
function findAddRowButton(lastRow: Element | undefined): HTMLButtonElement | null {
  let el = lastRow?.nextElementSibling ?? null
  for (let hops = 0; el && hops < 6 && !/^H[1-6]$/.test(el.tagName); hops++, el = el.nextElementSibling) {
    if (el instanceof HTMLButtonElement && ADD_ROW_BUTTON.test(el.textContent ?? '') && !el.disabled) return el
  }
  return null
}

/** Header text -> comparable key: Latin digits, Persian letters unified, units "(…)", "%", spaces and punctuation removed. */
export function normalizeHeader(text: string): string {
  return toLatinDigits(text).toLowerCase().replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/[\u200c\u200d\u200e\u200f]/g, '')
    .replace(/\([^)]*\)|\[[^\]]*\]/g, '').replace(/[%\s_\-./،:؛*]/g, '')
}

/** Picks the input label (key "type:label") a pasted header cell refers to: exact match first, then a unique containment. */
export function matchHeader(header: string, keys: string[]): string | null {
  const h = normalizeHeader(header)
  if (h.length < 2) return null
  const labelOf = (k: string) => normalizeHeader(k.slice(k.indexOf(':') + 1))
  const exact = keys.find(k => labelOf(k) === h)
  if (exact) return exact
  const partial = keys.filter(k => { const l = labelOf(k); return l.length >= 3 && h.length >= 3 && (l.includes(h) || h.includes(l)) })
  return partial.length === 1 ? partial[0] : null
}

/** First pasted row looks like column titles: at least two non-empty cells and none of them is a number or a date. */
export function looksLikeHeaderRow(grid: string[][]): boolean {
  if (grid.length < 2) return false
  const cells = grid[0].filter(x => x.trim() !== '')
  return cells.length >= 2 && cells.every(x => parseSpreadsheetNumber(x) === null && parseSpreadsheetDate(x) === null)
}

/** Spreads a pasted grid over the form starting at `start`. Pure DOM, used by the paste handler and by tests. */
export async function pasteGridIntoForm(start: CellInput, grid: string[][], maxRows = 600): Promise<PasteSummary> {
  const summary: PasteSummary = { filled: 0, skipped: 0, addedRows: 0, truncatedRows: 0 }
  const located = locateGrid(start)
  if (!located) return summary
  const firstRow = located.rows[located.rowIndex]
  const firstSig = signature(firstRow)
  const startLabels = rowInputs(firstRow).map(inputLabel)
  const parent = firstRow.parentElement!
  // header-aware mode: the first pasted row holds column titles that are matched with the field labels of the grid
  let columnKeys: (string | null)[] | null = null
  if (looksLikeHeaderRow(grid)) {
    const keys = grid[0].map(h => matchHeader(h, startLabels))
    const matched = keys.filter(Boolean).length
    if (matched > 0) {
      columnKeys = keys
      summary.headerMatched = matched
      summary.headerUnmatched = grid[0].filter((h, i) => h.trim() !== '' && !keys[i])
      grid = grid.slice(1)
    }
  }
  for (let r = 0; r < Math.min(grid.length, maxRows); r++) {
    let rows = Array.from(parent.children).filter(el => el.matches(firstRow.matches('tr') ? 'tr' : '.fw-grid, .fw-row') && signature(el) === firstSig)
    let rowEl = rows[located.rowIndex + r]
    if (!rowEl) {
      const last = rows[rows.length - 1]
      const button = findAddRowButton(last)
      if (button) {
        button.click(); await nextFrame()
        rows = Array.from(parent.children).filter(el => el.matches(firstRow.matches('tr') ? 'tr' : '.fw-grid, .fw-row') && signature(el) === firstSig)
        rowEl = rows[located.rowIndex + r]
        if (rowEl) summary.addedRows++
      }
    }
    if (!rowEl) { summary.truncatedRows = grid.length - r; break }
    const inputs = rowInputs(rowEl)
    const byLabel = new Map<string, CellInput>()
    inputs.forEach(i => { const k = inputLabel(i); if (!byLabel.has(k)) byLabel.set(k, i) })
    grid[r].forEach((raw, c) => {
      // the column is matched by its label first (rows may carry different extra fields), then by position
      if (columnKeys && !columnKeys[c]) return // an unrecognised header column is ignored (reported in the summary)
      const target = columnKeys ? byLabel.get(columnKeys[c]!) : byLabel.get(startLabels[located.colIndex + c] ?? '') ?? inputs[located.colIndex + c]
      if (!target) { if (raw.trim() !== '') summary.skipped++; return }
      const value = coerce(target, raw)
      if (value === null) { if (raw.trim() !== '') summary.skipped++; return }
      setInputValue(target, value); summary.filled++
    })
    // React re-renders on each row; give it a frame so that the next row's inputs are the committed ones
    await nextFrame()
  }
  return summary
}

/**
 * A single pasted row (a time series laid out across the years, as in COMFAR reports) is turned into a column when the
 * target grid is vertical per period: the row of inputs is wide (>= 8 inputs) or the pasted series is longer than the
 * inputs left in the row. Short rows that fit (e.g. date, quantity, price, total) keep their horizontal orientation.
 */
export function shouldTransposeSeries(input: CellInput, grid: string[][]): boolean {
  if (grid.length !== 1 || grid[0].length < 3) return false
  const located = locateGrid(input)
  if (!located) return false
  const inputs = rowInputs(located.rows[located.rowIndex])
  const remaining = inputs.length - located.colIndex
  const numeric = grid[0].filter(x => x.trim() !== '').every(x => parseSpreadsheetNumber(x) !== null)
  return numeric && (inputs.length >= 8 || grid[0].length > remaining)
}

export type FillSummary = { filled: number; rows: number }

/**
 * Repeats the value of `source` into the same column (matched by label) of the rows below it in its grid - the
 * spreadsheet "fill down". `count` limits how many rows are filled (default: to the last existing row).
 * Rows are written one per frame because the forms re-render from state after every edit.
 */
export async function fillDownFrom(source: CellInput, count = Infinity): Promise<FillSummary> {
  const summary: FillSummary = { filled: 0, rows: 0 }
  const located = locateGrid(source)
  if (!located || source.value === '') return summary
  const key = inputLabel(source)
  const value = source.value
  const parent = located.rows[located.rowIndex].parentElement!
  const sig = signature(located.rows[located.rowIndex])
  const rowMatcher = located.rows[located.rowIndex].matches('tr') ? 'tr' : '.fw-grid, .fw-row'
  const below = () => Array.from(parent.children).filter(el => el.matches(rowMatcher) && signature(el) === sig).slice(located.rowIndex + 1)
  const total = Math.min(below().length, count)
  for (let r = 0; r < total; r++) {
    const row = below()[r]
    const target = rowInputs(row).find(i => inputLabel(i) === key)
    if (target && target.value !== value) { setInputValue(target, value); summary.filled++ }
    summary.rows++
    await nextFrame()
  }
  return summary
}

/** The value directly above `input` in the same column (matched by label), or null. */
export function valueAbove(input: CellInput): string | null {
  const located = locateGrid(input)
  if (!located || located.rowIndex === 0) return null
  const key = inputLabel(input)
  const above = rowInputs(located.rows[located.rowIndex - 1]).find(i => inputLabel(i) === key)
  return above && above.value !== '' ? above.value : null
}

function toast(message: string, tone: 'ok' | 'warn') {
  let host = document.getElementById('fw-paste-toast')
  if (!host) { host = document.createElement('div'); host.id = 'fw-paste-toast'; host.setAttribute('role', 'status'); host.setAttribute('aria-live', 'polite'); document.body.appendChild(host) }
  host.textContent = message
  host.className = tone === 'warn' ? 'warn' : ''
  host.style.display = 'block'
  window.clearTimeout((host as unknown as { _t?: number })._t)
  ;(host as unknown as { _t?: number })._t = window.setTimeout(() => { host!.style.display = 'none' }, 5000)
}

export function describeSummary(summary: PasteSummary): { message: string; tone: 'ok' | 'warn' } {
  const parts = [`${summary.filled.toLocaleString('fa-IR')} خانه از کلیپ‌بورد پر شد`]
  if (summary.addedRows) parts.push(`${summary.addedRows.toLocaleString('fa-IR')} ردیف جدید اضافه شد`)
  if (summary.skipped) parts.push(`${summary.skipped.toLocaleString('fa-IR')} خانه نامعتبر یا بدون جا نادیده ماند`)
  if (summary.headerMatched) parts.push(`ستون‌ها از روی عنوان تطبیق داده شد (${summary.headerMatched.toLocaleString('fa-IR')} ستون)`)
  if (summary.headerUnmatched?.length) parts.push(`عنوان ناشناخته نادیده ماند: ${summary.headerUnmatched.join('، ')}`)
  if (summary.truncatedRows) parts.push(`${summary.truncatedRows.toLocaleString('fa-IR')} ردیف جا نشد (دکمه افزودن ردیف ندارد)`)
  return { message: parts.join('؛ '), tone: summary.skipped || summary.truncatedRows || summary.headerUnmatched?.length ? 'warn' : 'ok' }
}

let installed = false
/** Installs the global paste + Enter-navigation behaviour once. Returns an uninstall function. */
export function installSpreadsheetEntry(): () => void {
  if (installed || typeof document === 'undefined') return () => {}
  installed = true
  const onPaste = (event: ClipboardEvent) => {
    const target = event.target
    if (!EDITABLE(target as Element)) return
    const input = target as CellInput
    if (input.closest('[data-no-spreadsheet-paste]')) return
    const text = event.clipboardData?.getData('text/plain') ?? ''
    if (text === '') return
    const grid = parseClipboardGrid(text)
    const single = grid.length === 1 && grid[0].length === 1
    if (single) {
      // a single formatted number: normalise (Persian digits, separators) instead of letting type=number reject it
      if (input.type !== 'number' && input.type !== 'date') return
      const value = coerce(input, grid[0][0])
      if (value === null) return
      event.preventDefault(); setInputValue(input, value); return
    }
    if (!locateGrid(input)) return
    event.preventDefault()
    const series = shouldTransposeSeries(input, grid)
    void pasteGridIntoForm(input, series ? grid[0].map(cell => [cell]) : grid).then(summary => { const d = describeSummary(summary); toast(series ? d.message + '؛ ردیف افقی به‌صورت ستونی (دوره‌های متوالی) چسبانده شد' : d.message, d.tone) })
  }
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Enter' || event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return
    const target = event.target
    if (!EDITABLE(target as Element)) return
    const input = target as CellInput
    const located = locateGrid(input)
    if (!located) return
    const nextRow = located.rows[located.rowIndex + (event.shiftKey ? -1 : 1)]
    const next = nextRow ? rowInputs(nextRow)[located.colIndex] : undefined
    if (next) { event.preventDefault(); next.focus(); next.select?.() }
  }
  // --- fill-down: Ctrl+D copies the cell above, Ctrl+Enter repeats the value to the end of the column, and a small bar offers both
  const fillKeys = (event: KeyboardEvent) => {
    const target = event.target
    if (!EDITABLE(target as Element)) return
    const input = target as CellInput
    const mod = event.ctrlKey || event.metaKey
    if (!mod || event.altKey) return
    if (event.key.toLowerCase() === 'd' && !event.shiftKey) {
      const above = valueAbove(input)
      if (above === null) return
      event.preventDefault(); setInputValue(input, above)
    } else if (event.key === 'Enter') {
      if (!locateGrid(input) || input.value === '') return
      event.preventDefault()
      void fillDownFrom(input).then(sum => toast(`مقدار «${input.value}» در ${sum.rows.toLocaleString('fa-IR')} ردیف پایین تکرار شد`, 'ok'))
    }
  }
  let bar: HTMLDivElement | null = null
  const ensureBar = () => {
    if (bar) return bar
    bar = document.createElement('div'); bar.id = 'fw-fill-bar'; bar.setAttribute('role', 'toolbar'); bar.style.display = 'none'
    const make = (label: string, title: string, action: () => void) => {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.title = title
      b.addEventListener('mousedown', e => e.preventDefault()) // keep the focus (and the value being edited) in the input
      b.addEventListener('click', action); bar!.appendChild(b)
    }
    make('⬇ تکرار تا آخر', 'مقدار این خانه را در همین ستون برای همه ردیف‌های پایین تکرار کن (Ctrl+Enter)', () => {
      const el = document.activeElement
      if (EDITABLE(el) && locateGrid(el)) void fillDownFrom(el).then(sum => toast(`مقدار «${el.value}» در ${sum.rows.toLocaleString('fa-IR')} ردیف پایین تکرار شد`, 'ok'))
    })
    make('⬆ از بالا', 'مقدار خانه بالا را در این خانه بگذار (Ctrl+D)', () => {
      const el = document.activeElement
      if (EDITABLE(el)) { const above = valueAbove(el); if (above !== null) setInputValue(el, above) }
    })
    document.body.appendChild(bar); return bar
  }
  const placeBar = () => {
    const el = document.activeElement
    const b = ensureBar()
    if (!EDITABLE(el) || el.closest('[data-no-spreadsheet-paste]')) { b.style.display = 'none'; return }
    const located = locateGrid(el)
    if (!located || located.rows.length < 2) { b.style.display = 'none'; return }
    const hasBelow = located.rowIndex < located.rows.length - 1, hasAbove = located.rowIndex > 0
    if (!hasBelow && !hasAbove) { b.style.display = 'none'; return }
    const [down, up] = Array.from(b.children) as HTMLElement[]
    down.style.display = hasBelow && el.value !== '' ? '' : 'none'
    up.style.display = hasAbove ? '' : 'none'
    const rect = el.getBoundingClientRect()
    b.style.display = 'flex'
    b.style.top = `${Math.min(window.innerHeight - 40, rect.bottom + 4)}px`
    b.style.left = `${Math.max(8, Math.min(window.innerWidth - b.offsetWidth - 8, rect.left))}px`
  }
  let raf = 0
  const schedulePlace = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(placeBar) }
  const hideBar = () => { window.setTimeout(() => { if (!EDITABLE(document.activeElement) && bar) bar.style.display = 'none' }, 120) }
  // Persian / Arabic-Indic digits typed on a Persian keyboard are rejected by <input type="number">: type their Latin equivalent instead
  const onBeforeInput = (event: InputEvent) => {
    const target = event.target
    if (!(target instanceof HTMLInputElement) || target.type !== 'number' || event.inputType !== 'insertText' || !event.data) return
    if (!/[۰-۹٠-٩٫٬،]/.test(event.data)) return
    const latin = toLatinDigits(event.data).replace(/[٫،]/g, '.').replace(/٬/g, '')
    event.preventDefault()
    document.execCommand('insertText', false, latin)
  }
  document.addEventListener('beforeinput', onBeforeInput, true)
  // spreadsheet behaviour: entering a number cell selects its content so that typing overwrites it
  const onFocusSelect = (event: FocusEvent) => {
    const t = event.target
    if (t instanceof HTMLInputElement && t.type === 'number' && !t.readOnly && !t.disabled) window.setTimeout(() => { try { t.select() } catch { /* ignore */ } }, 0)
  }
  // scrolling the page with the wheel over a focused number cell must not silently change its value
  const onWheel = (event: WheelEvent) => {
    const t = event.target
    if (t instanceof HTMLInputElement && t.type === 'number' && document.activeElement === t) t.blur()
  }
  document.addEventListener('focusin', onFocusSelect, true)
  document.addEventListener('wheel', onWheel, { capture: true, passive: true })
  document.addEventListener('focusin', schedulePlace, true)
  document.addEventListener('focusout', hideBar, true)
  document.addEventListener('input', schedulePlace, true)
  window.addEventListener('scroll', schedulePlace, true)
  window.addEventListener('resize', schedulePlace)
  document.addEventListener('keydown', fillKeys, true)
  document.addEventListener('paste', onPaste, true)
  document.addEventListener('keydown', onKeyDown, true)
  return () => {
    document.removeEventListener('paste', onPaste, true); document.removeEventListener('keydown', onKeyDown, true); document.removeEventListener('keydown', fillKeys, true)
    document.removeEventListener('beforeinput', onBeforeInput, true); document.removeEventListener('focusin', onFocusSelect, true); document.removeEventListener('wheel', onWheel, true); document.removeEventListener('focusin', schedulePlace, true); document.removeEventListener('focusout', hideBar, true); document.removeEventListener('input', schedulePlace, true)
    window.removeEventListener('scroll', schedulePlace, true); window.removeEventListener('resize', schedulePlace)
    bar?.remove(); bar = null; installed = false
  }
}
