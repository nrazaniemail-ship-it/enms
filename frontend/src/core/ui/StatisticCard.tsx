import type { ReactNode } from 'react'
import { ArrowDownRight, ArrowUpRight } from 'lucide-react'

/** Ant Design Pro dashboard "introduce row" card: label, big number, trend and a footer line. */
export type Trend = { label: string; value: string; direction: 'up' | 'down' | 'flat' }

type Props = {
  title: string
  value: ReactNode
  suffix?: string
  icon?: ReactNode
  trend?: Trend
  footer?: ReactNode
  tone?: 'blue' | 'green' | 'orange' | 'purple'
  loading?: boolean
}

export default function StatisticCard({ title, value, suffix, icon, trend, footer, tone = 'blue', loading }: Props) {
  return <article className={`sc-card sc-${tone}`} aria-busy={loading || undefined}>
    <div className="sc-top">
      <span className="sc-title">{title}</span>
      {icon && <span className="sc-icon" aria-hidden="true">{icon}</span>}
    </div>
    <div className="sc-value">{loading ? <span className="sc-skeleton"/> : <>{value}{suffix && <small>{suffix}</small>}</>}</div>
    {trend && <div className={`sc-trend sc-trend-${trend.direction}`}>
      <span>{trend.label}</span>
      <b>{trend.direction === 'up' && <ArrowUpRight size={13} aria-hidden="true"/>}{trend.direction === 'down' && <ArrowDownRight size={13} aria-hidden="true"/>}{trend.value}</b>
    </div>}
    {footer && <div className="sc-footer">{footer}</div>}
  </article>
}

/** A titled white card used for chart and table blocks (Ant Design Pro `Card`). */
export function ProCard({ title, extra, children, className, padded = true }: { title?: ReactNode; extra?: ReactNode; children: ReactNode; className?: string; padded?: boolean }) {
  return <section className={`pcard${className ? ' ' + className : ''}`}>
    {(title || extra) && <header className="pcard-head"><h2>{title}</h2>{extra && <div className="pcard-extra">{extra}</div>}</header>}
    <div className={padded ? 'pcard-body' : 'pcard-body is-flush'}>{children}</div>
  </section>
}
