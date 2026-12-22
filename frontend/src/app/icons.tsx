import { BookOpen, Factory, FolderKanban, LayoutDashboard, Settings, ShieldCheck, UserCog, UserRound } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

const ICONS: Record<string, LucideIcon> = {
  dashboard: LayoutDashboard,
  projects: FolderKanban,
  steel: Factory,
  ranking: ShieldCheck,
  users: UserCog,
  account: UserRound,
  settings: Settings,
  guide: BookOpen,
}

export function resourceIcon(name: string, size = 18): ReactNode {
  const Icon = ICONS[name] ?? LayoutDashboard
  return <Icon size={size} strokeWidth={1.9}/>
}
