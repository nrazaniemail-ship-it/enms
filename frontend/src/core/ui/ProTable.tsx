import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, ChevronsUpDown, Columns3, RefreshCw, Rows3, Search, X } from 'lucide-react'
import type { Filter, Sorter } from '../admin/types'

/**
 * Ant Design Pro `ProTable` pattern: a table driven by a column schema and a `request`
 * function, with a search form, server-style sorting/filtering/pagination, a toolbar
 * (reload, density, column visibility) and an option column for row actions.
 */

export type ValueType = 'text' | 'number' | 'date' | 'tag' | 'option'

export type ProColumn<T> = {
  key: string
  title: string
  dataIndex?: string
  valueType?: ValueType
  width?: number
  align?: 'start' | 'center' | 'end'
  sorter?: boolean
  /** Adds a field to the search form. `select` uses `options`. */
  search?: 'text' | 'select'
  options?: { label: string; value: string; tone?: 'blue' | 'green' | 'orange' | 'red' | 'gray' | 'purple' }[]
  render?: (row: T, index: number) => ReactNode
  hideInTable?: boolean
  /** Columns hidden by default can be shown from the column setting menu. */
  defaultHidden?: boolean
}

export type RequestParams = { current: number; pageSize: number; filters: Filter[]; sorters: Sorter[] }
export type RequestResult<T> = { data: T[]; total: number }

type Props<T> = {
  columns: ProColumn<T>[]
  request: (params: RequestParams) => Promise<RequestResult<T>>
  rowKey: (row: T) => string
  headerTitle?: ReactNode
  toolBarRender?: () => ReactNode
  pageSize?: number
  pageSizeOptions?: number[]
  language: 'fa' | 'en'
  emptyText?: string
  /** Bump this number to reload from outside (e.g. after a create/delete). */
  reloadToken?: number
  /** Hide the search form + toolbar for compact "recent items" tables. */
  compact?: boolean
  caption?: string
}

function valueAt(row: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((current, key) => (current && typeof current === 'object' ? (current as Record<string, unknown>)[key] : undefined), row)
}

function formatDate(value: unknown, language: 'fa' | 'en'): string {
  if (!value) return '—'
  const date = new Date(String(value))
  if (Number.isNaN(date.getTime())) return String(value)
  return date.toLocaleDateString(language === 'en' ? 'en-US' : 'fa-IR', { year: 'numeric', month: '2-digit', day: '2-digit' })
}

export default function ProTable<T>({ columns, request, rowKey, headerTitle, toolBarRender, pageSize: initialPageSize = 10, pageSizeOptions = [5, 10, 20, 50], language, emptyText, reloadToken = 0, compact, caption }: Props<T>) {
  const isEn = language === 'en'
  const [current, setCurrent] = useState(1)
  const [pageSize, setPageSize] = useState(initialPageSize)
  const [sorter, setSorter] = useState<Sorter | null>(null)
  const [draft, setDraft] = useState<Record<string, string>>({})
  const [applied, setApplied] = useState<Record<string, string>>({})
  const [rows, setRows] = useState<T[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [dense, setDense] = useState(false)
  const [hidden, setHidden] = useState<Record<string, boolean>>(() => Object.fromEntries(columns.filter(column => column.defaultHidden).map(column => [column.key, true])))
  const [menuOpen, setMenuOpen] = useState(false)
  const [manualReload, setManualReload] = useState(0)
  const counter = useRef(0)
  const menuRef = useRef<HTMLDivElement>(null)

  const searchColumns = useMemo(() => columns.filter(column => column.search), [columns])
  const visibleColumns = useMemo(() => columns.filter(column => !column.hideInTable && !hidden[column.key]), [columns, hidden])

  const filters = useMemo<Filter[]>(() => searchColumns
    .filter(column => (applied[column.key] ?? '') !== '')
    .map((column): Filter => ({ field: column.dataIndex ?? column.key, operator: column.search === 'select' ? 'eq' : 'contains', value: applied[column.key] })), [searchColumns, applied])

  const load = useCallback(async () => {
    const ticket = ++counter.current
    setLoading(true)
    setError('')
    try {
      const result = await request({ current, pageSize, filters, sorters: sorter ? [sorter] : [] })
      if (ticket !== counter.current) return
      setRows(result.data)
      setTotal(result.total)
      // The last page may vanish after a delete or a filter change.
      const lastPage = Math.max(1, Math.ceil(result.total / pageSize))
      if (current > lastPage) setCurrent(lastPage)
    } catch (caught) {
      if (ticket !== counter.current) return
      setError(caught instanceof Error ? caught.message : String(caught))
      setRows([])
      setTotal(0)
    } finally {
      if (ticket === counter.current) setLoading(false)
    }
  }, [request, current, pageSize, filters, sorter])

  useEffect(() => { void load() }, [load, reloadToken, manualReload])

  useEffect(() => {
    if (!menuOpen) return
    const onPointer = (event: PointerEvent) => { if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false) }
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setMenuOpen(false) }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('pointerdown', onPointer); document.removeEventListener('keydown', onKey) }
  }, [menuOpen])

  const submitSearch = (event?: FormEvent) => { event?.preventDefault(); setApplied(draft); setCurrent(1) }
  const resetSearch = () => { setDraft({}); setApplied({}); setCurrent(1) }
  const cycleSort = (column: ProColumn<T>) => {
    const field = column.dataIndex ?? column.key
    setCurrent(1)
    setSorter(previous => !previous || previous.field !== field ? { field, order: 'asc' } : previous.order === 'asc' ? { field, order: 'desc' } : null)
  }

  const lastPage = Math.max(1, Math.ceil(total / pageSize))
  const pages = useMemo(() => {
    const list: number[] = []
    for (let page = Math.max(1, current - 2); page <= Math.min(lastPage, current + 2); page += 1) list.push(page)
    return list
  }, [current, lastPage])

  const renderCell = (column: ProColumn<T>, row: T, index: number): ReactNode => {
    if (column.render) return column.render(row, index)
    const raw = valueAt(row, column.dataIndex ?? column.key)
    if (column.valueType === 'date') return formatDate(raw, language)
    if (column.valueType === 'number') return typeof raw === 'number' ? raw.toLocaleString(isEn ? 'en-US' : 'fa-IR') : (raw === undefined || raw === null || raw === '' ? '—' : String(raw))
    if (column.valueType === 'tag') {
      const option = column.options?.find(item => item.value === String(raw))
      return <span className={`pt-tag pt-tag-${option?.tone ?? 'gray'}`}>{option?.label ?? String(raw ?? '—')}</span>
    }
    return raw === undefined || raw === null || raw === '' ? '—' : String(raw)
  }

  const text = {
    search: isEn ? 'Search' : 'جست‌وجو', reset: isEn ? 'Reset' : 'بازنشانی', reload: isEn ? 'Reload' : 'بارگذاری مجدد',
    density: isEn ? 'Toggle row density' : 'تراکم سطرها', columns: isEn ? 'Column settings' : 'تنظیم ستون‌ها',
    all: isEn ? 'All' : 'همه', total: isEn ? 'Total' : 'مجموع', items: isEn ? 'items' : 'مورد', perPage: isEn ? 'per page' : 'در هر صفحه',
    prev: isEn ? 'Previous page' : 'صفحه قبل', next: isEn ? 'Next page' : 'صفحه بعد', loading: isEn ? 'Loading…' : 'در حال بارگذاری…',
    empty: emptyText ?? (isEn ? 'No data' : 'داده‌ای وجود ندارد'), retry: isEn ? 'Try again' : 'تلاش دوباره', page: isEn ? 'Page' : 'صفحه',
  }

  return <div className={`pt-wrap${dense ? ' is-dense' : ''}`}>
    {!compact && searchColumns.length > 0 && <form className="pt-search" onSubmit={submitSearch} role="search">
      {searchColumns.map(column => <label key={column.key} className="pt-search-field">
        <span>{column.title}</span>
        {column.search === 'select'
          ? <select value={draft[column.key] ?? ''} onChange={event => setDraft(value => ({ ...value, [column.key]: event.target.value }))}>
              <option value="">{text.all}</option>
              {column.options?.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          : <input type="search" value={draft[column.key] ?? ''} onChange={event => setDraft(value => ({ ...value, [column.key]: event.target.value }))} placeholder={column.title}/>}
      </label>)}
      <div className="pt-search-actions">
        <button type="submit" className="pt-btn pt-btn-primary"><Search size={15} aria-hidden="true"/>{text.search}</button>
        <button type="button" className="pt-btn" onClick={resetSearch}><X size={15} aria-hidden="true"/>{text.reset}</button>
      </div>
    </form>}

    <div className="pt-card">
      {(headerTitle || toolBarRender || !compact) && <div className="pt-toolbar">
        <div className="pt-toolbar-title">{headerTitle}</div>
        <div className="pt-toolbar-actions">
          {toolBarRender?.()}
          {!compact && <>
            <button type="button" className="pt-icon" onClick={() => setManualReload(value => value + 1)} aria-label={text.reload} title={text.reload}><RefreshCw size={16} className={loading ? 'is-spinning' : ''}/></button>
            <button type="button" className="pt-icon" onClick={() => setDense(value => !value)} aria-pressed={dense} aria-label={text.density} title={text.density}><Rows3 size={16}/></button>
            <div className="pt-menu" ref={menuRef}>
              <button type="button" className="pt-icon" onClick={() => setMenuOpen(open => !open)} aria-expanded={menuOpen} aria-haspopup="true" aria-label={text.columns} title={text.columns}><Columns3 size={16}/></button>
              {menuOpen && <div className="pt-menu-panel" role="group" aria-label={text.columns}>
                {columns.filter(column => !column.hideInTable).map(column => <label key={column.key}>
                  <input type="checkbox" checked={!hidden[column.key]} onChange={event => setHidden(value => ({ ...value, [column.key]: !event.target.checked }))}/>
                  <span>{column.title}</span>
                </label>)}
              </div>}
            </div>
          </>}
        </div>
      </div>}

      <div className="pt-scroll">
        <table className="pt-table">
          {caption && <caption className="pt-visually-hidden">{caption}</caption>}
          <thead>
            <tr>
              {visibleColumns.map(column => {
                const field = column.dataIndex ?? column.key
                const active = sorter?.field === field
                return <th key={column.key} scope="col" style={{ width: column.width, textAlign: column.align ?? 'start' }} aria-sort={active ? (sorter!.order === 'asc' ? 'ascending' : 'descending') : undefined}>
                  {column.sorter
                    ? <button type="button" className="pt-sort" onClick={() => cycleSort(column)}>
                        {column.title}
                        {active ? (sorter!.order === 'asc' ? <ArrowUp size={13} aria-hidden="true"/> : <ArrowDown size={13} aria-hidden="true"/>) : <ChevronsUpDown size={13} aria-hidden="true" className="pt-sort-idle"/>}
                      </button>
                    : column.title}
                </th>
              })}
            </tr>
          </thead>
          <tbody aria-busy={loading}>
            {error && <tr><td colSpan={visibleColumns.length} className="pt-state pt-state-error" role="alert">{error} <button type="button" className="pt-link" onClick={() => setManualReload(value => value + 1)}>{text.retry}</button></td></tr>}
            {!error && loading && rows.length === 0 && <tr><td colSpan={visibleColumns.length} className="pt-state">{text.loading}</td></tr>}
            {!error && !loading && rows.length === 0 && <tr><td colSpan={visibleColumns.length} className="pt-state">{text.empty}</td></tr>}
            {!error && rows.map((row, index) => <tr key={rowKey(row)} className={loading ? 'is-stale' : undefined}>
              {visibleColumns.map(column => <td key={column.key} data-label={column.title} style={{ textAlign: column.align ?? 'start' }}>{renderCell(column, row, index)}</td>)}
            </tr>)}
          </tbody>
        </table>
      </div>

      <div className="pt-footer">
        <span className="pt-total">{text.total}: <b>{total.toLocaleString(isEn ? 'en-US' : 'fa-IR')}</b> {text.items}</span>
        <div className="pt-pager">
          <button type="button" className="pt-page" disabled={current <= 1} onClick={() => setCurrent(page => Math.max(1, page - 1))} aria-label={text.prev}>{isEn ? '‹' : '›'}</button>
          {pages[0] > 1 && <><button type="button" className="pt-page" onClick={() => setCurrent(1)}>{(1).toLocaleString(isEn ? 'en-US' : 'fa-IR')}</button>{pages[0] > 2 && <span className="pt-ellipsis">…</span>}</>}
          {pages.map(page => <button type="button" key={page} className={`pt-page${page === current ? ' is-active' : ''}`} aria-current={page === current ? 'page' : undefined} aria-label={`${text.page} ${page}`} onClick={() => setCurrent(page)}>{page.toLocaleString(isEn ? 'en-US' : 'fa-IR')}</button>)}
          {pages[pages.length - 1] < lastPage && <>{pages[pages.length - 1] < lastPage - 1 && <span className="pt-ellipsis">…</span>}<button type="button" className="pt-page" onClick={() => setCurrent(lastPage)}>{lastPage.toLocaleString(isEn ? 'en-US' : 'fa-IR')}</button></>}
          <button type="button" className="pt-page" disabled={current >= lastPage} onClick={() => setCurrent(page => Math.min(lastPage, page + 1))} aria-label={text.next}>{isEn ? '›' : '‹'}</button>
          <select className="pt-size" value={pageSize} onChange={event => { setPageSize(Number(event.target.value)); setCurrent(1) }} aria-label={text.perPage}>
            {pageSizeOptions.map(size => <option key={size} value={size}>{size} / {text.perPage}</option>)}
          </select>
        </div>
      </div>
    </div>
  </div>
}
