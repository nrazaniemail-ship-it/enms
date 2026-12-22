import { useState } from 'react'
import { REMARK_GROUPS, type ProjectModelFinancialFormDrafts, type RemarkGroup } from './projectModelFormDrafts'

type Props = { value: ProjectModelFinancialFormDrafts; onChange: (value: ProjectModelFinancialFormDrafts) => void; language?: 'fa' | 'en' }

/** COMFAR Remarks (Edit menu): descriptive text for a group of items or results; printed only with the print job. */
export default function RemarksPanel({ value, onChange, language = 'fa' }: Props) {
  const t = (fa: string, en: string) => (language === 'en' ? en : fa)
  const [group, setGroup] = useState<RemarkGroup>('fixed-investment')
  const labels: Record<RemarkGroup, string> = {
    'fixed-investment': t('سرمایه‌گذاری ثابت', 'Fixed investment'), 'production-costs': t('هزینه‌های تولید', 'Production costs'), 'sales-programme': t('برنامه فروش', 'Sales programme'),
    'working-capital': t('سرمایه در گردش', 'Working capital'), 'sources-of-finance': t('منابع مالی', 'Sources of finance'), taxes: t('مالیات', 'Taxes'),
    'economic-analysis': t('تحلیل اقتصادی', 'Economic analysis'), results: t('نتایج', 'Results'),
  }
  const text = value.remarks?.[group] ?? ''
  return <section className="fw-card" style={{ marginTop: 12 }}>
    <h4>{t('یادداشت‌ها (Remarks)', 'Remarks')}</h4>
    <label className="fw-field"><span>{t('یادداشت برای', 'Remarks for')}</span><select value={group} onChange={e => setGroup(e.target.value as RemarkGroup)}>{REMARK_GROUPS.map(g => <option key={g} value={g}>{labels[g]}{value.remarks?.[g] ? ' •' : ''}</option>)}</select></label>
    <label className="fw-field"><span>{t('متن', 'Text')}</span><textarea rows={4} value={text} onChange={e => onChange({ ...value, remarks: { ...(value.remarks ?? {}), [group]: e.target.value } })} /></label>
  </section>
}
