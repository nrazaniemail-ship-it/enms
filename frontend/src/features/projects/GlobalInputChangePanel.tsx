import { useMemo, useState } from 'react'
import { applyGlobalInputChanges, type GlobalChangeGroup, type GlobalChangeRow } from './globalInputChange'
import type { ProjectModelFinancialFormDrafts } from './projectModelFormDrafts'

type Props = { value: ProjectModelFinancialFormDrafts; onChange: (value: ProjectModelFinancialFormDrafts) => void; language?: 'fa' | 'en' }

/** COMFAR Sensitivity module — Global change of input data (XIII.A.1). */
export default function GlobalInputChangePanel({ value, onChange, language = 'fa' }: Props) {
  const t = (fa: string, en: string) => (language === 'en' ? en : fa)
  const [edits, setEdits] = useState<Record<string, { q: string; p: string }>>({})
  const [done, setDone] = useState<string | null>(null)
  const items = useMemo(() => [
    ...value.assets.map(a => ({ group: 'fixedInvestment' as GlobalChangeGroup, id: a.id, label: a.metadata.description || a.id })),
    ...value.productionCosts.map(a => ({ group: 'productionCosts' as GlobalChangeGroup, id: a.id, label: a.metadata.description || a.id })),
    ...value.sales.map(a => ({ group: 'sales' as GlobalChangeGroup, id: a.productId, label: a.productId })),
    ...(value.economic.adjustments ?? []).map(a => ({ group: 'economic' as GlobalChangeGroup, id: a.id, label: a.name || a.id })),
  ], [value])
  const groupLabel: Record<GlobalChangeGroup, string> = {
    fixedInvestment: t('سرمایه‌گذاری ثابت', 'Fixed investment'), productionCosts: t('هزینه‌های تولید', 'Production costs'),
    sales: t('برنامه فروش', 'Sales programme'), economic: t('تحلیل اقتصادی – اثرات غیرمستقیم', 'Economic analysis – indirect effects'),
  }
  const key = (g: string, id: string) => g + ':' + id
  const rows: GlobalChangeRow[] = items.flatMap(i => {
    const e = edits[key(i.group, i.id)]
    if (!e || (e.q.trim() === '' && e.p.trim() === '')) return []
    return [{ group: i.group, id: i.id, quantityPercent: e.q.trim() === '' ? 0 : Number(e.q), pricePercent: e.p.trim() === '' ? 0 : Number(e.p) }]
  })
  const preview = rows.length ? applyGlobalInputChanges(value, rows) : null
  if (!items.length) return null
  return <section className="fw-card" style={{ marginTop: 12 }}>
    <h4>{t('تغییر کلی داده‌های ورودی (حساسیت — XIII.A.1)', 'Global change of input data (Sensitivity — XIII.A.1)')}</h4>
    <p className="fw-hint">{t('درصد تغییر مقدار و قیمت هر قلم برای کل افق برنامه‌ریزی ثابت است. در تحلیل اقتصادی فقط تغییر ارزش (مقدار × قیمت) وارد می‌شود. «اعمال» داده‌های اصلی را جایگزین می‌کند؛ پیش از آن از پروژه نسخه بگیرید.', 'Quantity and price percent changes are constant over the planning horizon. For economic items only the value change (Q × p) applies. "Apply" replaces the original data; save a copy first.')}</p>
    <table className="fw-table"><thead><tr><th>{t('گروه', 'Group')}</th><th>{t('قلم', 'Item')}</th><th>{t('تغییر مقدار ٪', 'Quantity %')}</th><th>{t('تغییر قیمت ٪', 'Price %')}</th></tr></thead>
      <tbody>{items.map(i => { const e = edits[key(i.group, i.id)] ?? { q: '', p: '' }; const set = (patch: Partial<{ q: string; p: string }>) => { setDone(null); setEdits(s => ({ ...s, [key(i.group, i.id)]: { ...e, ...patch } })) }
        return <tr key={key(i.group, i.id)}><td>{groupLabel[i.group]}</td><td>{i.label}</td>
          <td><input type="number" step="any" value={e.q} onChange={ev => set({ q: ev.target.value })} /></td>
          <td><input type="number" step="any" value={e.p} onChange={ev => set({ p: ev.target.value })} /></td></tr> })}</tbody></table>
    {preview && !preview.valid && <div className="fw-validation" role="alert">{preview.issues.map(x => <div key={x}>{x}</div>)}</div>}
    {preview?.valid && <p className="fw-hint">{t('پیش‌نمایش: ' + preview.changedItems + ' قلم و ' + preview.changedEntries + ' ردیف داده تغییر می‌کند.', 'Preview: ' + preview.changedItems + ' items and ' + preview.changedEntries + ' data rows will change.')}</p>}
    <button type="button" className="secondary-button" disabled={!preview?.valid || preview.changedItems === 0} onClick={() => { if (preview?.valid) { onChange(preview.forms); setEdits({}); setDone(t('تغییرات اعمال شد.', 'Changes applied.')) } }}>{t('اعمال تغییر داده‌ها', 'Change data')}</button>
    {done && <span className="fw-hint" role="status"> {done}</span>}
  </section>
}
