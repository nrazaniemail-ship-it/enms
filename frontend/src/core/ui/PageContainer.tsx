import type { ReactNode } from 'react'

/** Ant Design Pro `PageContainer`: title block, extra actions, optional tab bar, then content. */
export type PageTab = { key: string; label: string; badge?: string | number }

type Props = {
  title: ReactNode
  subTitle?: ReactNode
  extra?: ReactNode
  tabs?: PageTab[]
  activeTab?: string
  onTabChange?: (key: string) => void
  children: ReactNode
  className?: string
}

export default function PageContainer({ title, subTitle, extra, tabs, activeTab, onTabChange, children, className }: Props) {
  return <section className={`pc-page${className ? ' ' + className : ''}`}>
    <div className="pc-head">
      <div className="pc-titles">
        <h1 className="pc-title">{title}</h1>
        {subTitle && <p className="pc-sub">{subTitle}</p>}
      </div>
      {extra && <div className="pc-extra">{extra}</div>}
    </div>
    {tabs && tabs.length > 0 && <div className="pc-tabs" role="tablist">
      {tabs.map(tab => <button key={tab.key} type="button" role="tab" aria-selected={tab.key === activeTab} className={tab.key === activeTab ? 'is-active' : ''} onClick={() => onTabChange?.(tab.key)}>
        {tab.label}{tab.badge !== undefined && <span className="pc-tab-badge">{tab.badge}</span>}
      </button>)}
    </div>}
    <div className="pc-body">{children}</div>
  </section>
}
