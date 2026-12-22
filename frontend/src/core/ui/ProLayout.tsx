import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronDown, Menu as MenuIcon, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react'
import './pro.css'

/**
 * Ant Design Pro `ProLayout` pattern: a side menu generated from a route/menu tree,
 * a fixed header (breadcrumb on one side, global actions on the other),
 * a content area and a footer. On narrow screens the sider becomes a drawer.
 */

export type MenuEntry = {
  key: string
  label: string
  icon?: ReactNode
  badge?: string | number
  children?: MenuEntry[]
}

export type MenuGroup = { key: string; label: string; items: MenuEntry[] }

export type Crumb = { label: string; key?: string }

type Props = {
  groups: MenuGroup[]
  activeKey: string
  onNavigate: (key: string) => void
  brand: ReactNode
  headerRight?: ReactNode
  breadcrumb?: Crumb[]
  footer?: ReactNode
  language: 'fa' | 'en'
  children: ReactNode
  /** extra class on the shell, used by pages to set an accent */
  className?: string
}

const COLLAPSE_KEY = 'pishran_sider_collapsed'

function readCollapsed(): boolean {
  try { return window.localStorage.getItem(COLLAPSE_KEY) === '1' } catch { return false }
}
function writeCollapsed(value: boolean) {
  try { window.localStorage.setItem(COLLAPSE_KEY, value ? '1' : '0') } catch { /* storage may be blocked */ }
}

function containsKey(entry: MenuEntry, key: string): boolean {
  return entry.key === key || !!entry.children?.some(child => containsKey(child, key))
}

export default function ProLayout({ groups, activeKey, onNavigate, brand, headerRight, breadcrumb = [], footer, language, children, className }: Props) {
  const isEn = language === 'en'
  const [collapsed, setCollapsed] = useState(readCollapsed)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [openKeys, setOpenKeys] = useState<string[]>([])
  const siderRef = useRef<HTMLElement>(null)

  useEffect(() => {
    // Keep the branch that contains the active page expanded.
    const parents = groups.flatMap(group => group.items).filter(item => item.children && containsKey(item, activeKey)).map(item => item.key)
    setOpenKeys(current => Array.from(new Set([...current, ...parents])))
    setDrawerOpen(false)
  }, [activeKey, groups])

  useEffect(() => {
    if (!drawerOpen) return
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setDrawerOpen(false) }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [drawerOpen])

  const toggleCollapsed = () => setCollapsed(current => { writeCollapsed(!current); return !current })
  const toggleOpen = (key: string) => setOpenKeys(current => current.includes(key) ? current.filter(item => item !== key) : [...current, key])

  const renderItem = (item: MenuEntry, depth = 0): ReactNode => {
    const active = containsKey(item, activeKey)
    if (item.children?.length) {
      const open = openKeys.includes(item.key)
      return <li key={item.key} className={`pl-menu-sub${active ? ' is-active' : ''}`}>
        <button type="button" className="pl-menu-item" aria-expanded={open} onClick={() => toggleOpen(item.key)} title={collapsed ? item.label : undefined}>
          <span className="pl-menu-icon" aria-hidden="true">{item.icon}</span>
          <span className="pl-menu-label">{item.label}</span>
          <ChevronDown size={14} className={`pl-menu-caret${open ? ' is-open' : ''}`} aria-hidden="true"/>
        </button>
        {open && <ul className="pl-menu-list pl-menu-nested">{item.children.map(child => renderItem(child, depth + 1))}</ul>}
      </li>
    }
    return <li key={item.key}>
      <button type="button" className={`pl-menu-item${active ? ' is-active' : ''}`} aria-current={active ? 'page' : undefined} title={collapsed ? item.label : undefined}
        onClick={() => { onNavigate(item.key); setDrawerOpen(false) }}>
        <span className="pl-menu-icon" aria-hidden="true">{item.icon}</span>
        <span className="pl-menu-label">{item.label}</span>
        {item.badge !== undefined && <span className="pl-menu-badge">{item.badge}</span>}
      </button>
    </li>
  }

  return <div className={`pl-shell${collapsed ? ' is-collapsed' : ''}${drawerOpen ? ' is-drawer-open' : ''}${className ? ' ' + className : ''}`} dir={isEn ? 'ltr' : 'rtl'}>
    <aside ref={siderRef} className="pl-sider" aria-label={isEn ? 'Primary navigation' : 'ناوبری اصلی'}>
      <div className="pl-brand">{brand}</div>
      <nav className="pl-menu">
        {groups.filter(group => group.items.length > 0).map(group => <div className="pl-menu-group" key={group.key}>
          <div className="pl-menu-group-title">{group.label}</div>
          <ul className="pl-menu-list">{group.items.map(item => renderItem(item))}</ul>
        </div>)}
      </nav>
      <button type="button" className="pl-collapse" onClick={toggleCollapsed} aria-label={collapsed ? (isEn ? 'Expand menu' : 'باز کردن منو') : (isEn ? 'Collapse menu' : 'جمع کردن منو')}>
        {(collapsed !== isEn) ? <PanelLeftOpen size={18}/> : <PanelLeftClose size={18}/>}
      </button>
    </aside>
    {drawerOpen && <button type="button" className="pl-scrim" aria-label={isEn ? 'Close menu' : 'بستن منو'} onClick={() => setDrawerOpen(false)}/>}
    <div className="pl-main">
      <header className="pl-header">
        <button type="button" className="pl-burger" onClick={() => setDrawerOpen(open => !open)} aria-label={drawerOpen ? (isEn ? 'Close menu' : 'بستن منو') : (isEn ? 'Open menu' : 'باز کردن منو')} aria-expanded={drawerOpen}>
          {drawerOpen ? <X size={20}/> : <MenuIcon size={20}/>}
        </button>
        <nav className="pl-breadcrumb" aria-label={isEn ? 'Breadcrumb' : 'مسیر صفحه'}>
          <ol>
            {breadcrumb.map((crumb, index) => {
              const last = index === breadcrumb.length - 1
              return <li key={crumb.label + index} aria-current={last ? 'page' : undefined}>
                {crumb.key && !last ? <button type="button" onClick={() => onNavigate(crumb.key!)}>{crumb.label}</button> : <span>{crumb.label}</span>}
              </li>
            })}
          </ol>
        </nav>
        <div className="pl-header-right">{headerRight}</div>
      </header>
      <main className="pl-content" id="pl-content" tabIndex={-1}>{children}</main>
      {footer && <footer className="pl-footer">{footer}</footer>}
    </div>
  </div>
}
