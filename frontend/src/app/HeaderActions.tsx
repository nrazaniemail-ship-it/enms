import { useEffect, useRef, useState } from 'react'
import { LogOut, UserRound } from 'lucide-react'
import { useAdmin } from '../core/admin/AdminContext'
import { ROLE_LABEL } from '../core/admin/policies'

/** Right side of the header (Ant Design Pro `rightRender`): language switch and user menu. */
export default function HeaderActions({ language, onToggleLanguage, onAccount }: { language: 'fa' | 'en'; onToggleLanguage: () => void; onAccount: () => void }) {
  const isEn = language === 'en'
  const { identity, mode, authProvider, refresh } = useAdmin()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onPointer = (event: PointerEvent) => { if (!ref.current?.contains(event.target as Node)) setOpen(false) }
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false) }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('pointerdown', onPointer); document.removeEventListener('keydown', onKey) }
  }, [open])

  const name = identity?.name ?? ''
  const role = identity ? ROLE_LABEL[identity.role][isEn ? 'en' : 'fa'] : ''

  return <>
    <button type="button" className="pl-lang" onClick={onToggleLanguage} aria-label={isEn ? 'Switch to Persian' : 'Switch to English'}>{isEn ? 'FA' : 'EN'}</button>
    {identity && <div className="pl-user" ref={ref}>
      <button type="button" className="pl-user-btn" onClick={() => setOpen(value => !value)} aria-haspopup="menu" aria-expanded={open}>
        <span className="pl-avatar" aria-hidden="true">{(name || '?').trim().charAt(0).toUpperCase()}</span>
        <span className="pl-user-name">{name}</span>
      </button>
      {open && <div className="pl-user-menu" role="menu">
        <div className="pl-user-card"><strong>{name}</strong><small>{role}{identity.implicit ? (isEn ? ' · open mode' : ' · حالت باز') : ''}</small></div>
        {!identity.implicit && <button type="button" role="menuitem" onClick={() => { setOpen(false); onAccount() }}><UserRound size={16}/>{isEn ? 'My account' : 'حساب من'}</button>}
        {mode === 'protected' && <button type="button" role="menuitem" onClick={async () => { setOpen(false); await authProvider.logout(); await refresh() }}><LogOut size={16}/>{isEn ? 'Sign out' : 'خروج'}</button>}
        {identity.implicit && <button type="button" role="menuitem" onClick={() => { setOpen(false); onAccount() }}><UserRound size={16}/>{isEn ? 'Access & accounts' : 'دسترسی و حساب‌ها'}</button>}
      </div>}
    </div>}
  </>
}
