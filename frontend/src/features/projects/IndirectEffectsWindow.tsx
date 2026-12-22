import { buildIndirectEffects, createBlankIndirectEffect, INDIRECT_EFFECT_CATEGORIES, type IndirectEffectCategory, type IndirectEffectDraft } from './indirectEffects'

/** COMFAR VIII.K INDIRECT EFFECTS window: monetary costs/benefits, demerits and merits, one value per planning-horizon period. */
export default function IndirectEffectsWindow({ items, periodCount, periodsPerYear = 1, onChange, language }: {
  items: IndirectEffectDraft[]; periodCount: number; periodsPerYear?: 1 | 2 | 4 | 12
  onChange: (items: IndirectEffectDraft[]) => void; language: 'fa' | 'en'
}) {
  const t = (fa: string, en: string) => language === 'en' ? en : fa
  const labels: Record<IndirectEffectCategory, string> = {
    'benefit-monetary': t('منافع پولی', 'Benefits, monetary'), 'cost-monetary': t('هزینه‌های پولی', 'Costs, monetary'),
    merit: t('مزایا (منافع غیرپولی)', 'Merits (non-monetary benefits)'), demerit: t('معایب (هزینه‌های غیرپولی)', 'Demerits (non-monetary costs)'),
  }
  const result = buildIndirectEffects(items, periodCount, periodsPerYear)
  const patch = (id: string, p: Partial<IndirectEffectDraft>) => onChange(items.map(x => x.id === id ? { ...x, ...p } : x))
  const setValue = (id: string, index: number, raw: string) => {
    const it = items.find(x => x.id === id); if (!it) return
    const values = Array.from({ length: Math.max(periodCount, it.values.length) }, (_, i) => it.values[i] ?? null)
    values[index] = raw === '' ? null : Number(raw)
    patch(id, { values })
  }
  const fmt = (v: number) => v.toLocaleString(undefined, { maximumFractionDigits: 2 })
  const cols = Array.from({ length: periodCount }, (_, i) => i)
  return <div className="fw-validation" style={{ padding: 10, marginTop: 8 }} data-testid="indirect-effects-window">
    <strong>{t('اثرات غیرمستقیم (COMFAR VIII.K)', 'Indirect effects (COMFAR VIII.K)')}</strong>
    <p className="fw-hint">{t('منافع و هزینه‌های پولی به‌صورت پنجرهٔ مجزا به «ارزش اقتصادی با اثرات غیرمستقیم» افزوده می‌شوند و جریان نقدی اقتصادی مستقیم تغییر نمی‌کند. معایب و مزایای غیرپولی فقط گزارش می‌شوند. مبالغ را مثبت وارد کنید؛ علامت را دسته‌بندی تعیین می‌کند.', 'Monetary benefits and costs enter a separate "economic value including indirect effects" window; the direct economic cash flow is unchanged. Merits and demerits are reported only. Enter positive amounts; the category sets the sign.')}</p>
    {periodCount === 0 && <p className="fw-hint" role="alert">{t('ابتدا تقویم پروژه را در فونداسیون تعریف کنید.', 'Define the project calendar in the foundation first.')}</p>}
    {INDIRECT_EFFECT_CATEGORIES.map(cat => {
      const monetary = cat === 'benefit-monetary' || cat === 'cost-monetary'
      return <div key={cat} style={{ marginTop: 8 }}><em>{labels[cat]}</em>
        {items.filter(x => x.category === cat).map(it => <div key={it.id} className="fw-validation" style={{ padding: 8, marginTop: 6 }}>
          <div className="fw-grid">
            <label className="fw-field"><span>{t('شرح', 'Description')}</span><input value={it.name} onChange={e => patch(it.id, { name: e.target.value })} /></label>
            {monetary ? <>
              <label className="fw-field"><span>{t('کد ارز', 'Currency')}</span><input value={it.currencyCode} onChange={e => patch(it.id, { currencyCode: e.target.value.toUpperCase() })} /></label>
              <label className="fw-field"><span>{t('بازار', 'Market')}</span><select value={it.market} onChange={e => patch(it.id, { market: e.target.value as 'local' | 'foreign', exchangeRate: e.target.value === 'local' ? 1 : it.exchangeRate })}><option value="local">{t('داخلی', 'Local')}</option><option value="foreign">{t('خارجی', 'Foreign')}</option></select></label>
              <label className="fw-field"><span>{t('نرخ تبدیل به ارز محلی', 'Exchange rate to local')}</span><input type="number" step="any" value={it.exchangeRate ?? ''} onChange={e => patch(it.id, { exchangeRate: e.target.value === '' ? null : Number(e.target.value) })} /></label>
              <label className="fw-field"><span>{t('تعدیل سالانه (%)', 'Escalation (% p.a.)')}</span><input type="number" step="any" value={it.escalationPercent ?? ''} onChange={e => patch(it.id, { escalationPercent: e.target.value === '' ? null : Number(e.target.value) })} /></label>
            </> : <label className="fw-field"><span>{t('واحد', 'Unit')}</span><input value={it.unit ?? ''} onChange={e => patch(it.id, { unit: e.target.value })} /></label>}
          </div>
          <div style={{ overflowX: 'auto' }}><table className="fw-table"><thead><tr>{cols.map(i => <th key={i}>{i + 1}</th>)}</tr></thead>
            <tbody><tr>{cols.map(i => <td key={i}><input type="number" step="any" style={{ width: 90 }} aria-label={t('دوره', 'Period') + ' ' + (i + 1)} value={it.values[i] ?? ''} onChange={e => setValue(it.id, i, e.target.value)} /></td>)}</tr></tbody></table></div>
          <button type="button" className="secondary-button" onClick={() => onChange(items.filter(x => x.id !== it.id))}>{t('حذف', 'Remove')}</button>
        </div>)}
        <button type="button" className="secondary-button" onClick={() => onChange([...items, createBlankIndirectEffect(cat, 'ie-' + Date.now().toString(36) + '-' + items.length)])}>{t('افزودن به', 'Add to')} {labels[cat]}</button>
      </div>
    })}
    {items.length > 0 && !result.valid && <div className="fw-validation" role="alert">{result.issues.map(x => <div key={x}>{x}</div>)}</div>}
    {result.valid && result.items.length > 0 && <div style={{ overflowX: 'auto', marginTop: 8 }}><table className="fw-table"><thead><tr><th>{t('دوره', 'Period')}</th>{cols.map(i => <th key={i}>{i + 1}</th>)}<th>{t('جمع', 'Total')}</th></tr></thead><tbody>
      <tr><td>{t('منافع پولی', 'Benefits')}</td>{result.benefitsByPeriod.map((v, i) => <td key={i}>{fmt(v)}</td>)}<td>{fmt(result.totalBenefits)}</td></tr>
      <tr><td>{t('هزینه‌های پولی', 'Costs')}</td>{result.costsByPeriod.map((v, i) => <td key={i}>{fmt(v)}</td>)}<td>{fmt(result.totalCosts)}</td></tr>
      <tr><td><strong>{t('خالص اثرات غیرمستقیم', 'Net indirect effects')}</strong></td>{result.netByPeriod.map((v, i) => <td key={i}><strong>{fmt(v)}</strong></td>)}<td><strong>{fmt(result.totalNet)}</strong></td></tr>
    </tbody></table></div>}
    {result.valid && result.nonMonetary.length > 0 && <div style={{ overflowX: 'auto', marginTop: 8 }}><table className="fw-table"><thead><tr><th>{t('اثر غیرپولی', 'Non-monetary effect')}</th><th>{t('نوع', 'Type')}</th><th>{t('واحد', 'Unit')}</th><th>{t('جمع', 'Total')}</th></tr></thead><tbody>
      {result.nonMonetary.map(n => <tr key={n.id}><td>{n.name}</td><td>{n.category === 'merit' ? t('مزیت', 'Merit') : t('عیب', 'Demerit')}</td><td>{n.unit || '—'}</td><td>{fmt(n.total)}</td></tr>)}</tbody></table></div>}
  </div>
}
