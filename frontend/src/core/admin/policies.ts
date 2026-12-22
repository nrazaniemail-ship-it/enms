import type { AccessControlProvider, Action, CanParams, CanResult, ResourceDef, RoleId } from './types'

/**
 * Resource registry — the single source of truth for menus, routes and permissions
 * (Refine `resources`, Ant Design Pro `routes`).
 */
export const RESOURCES: ResourceDef[] = [
  { name: 'dashboard', page: 'dashboard', label: { fa: 'پیشخوان', en: 'Dashboard' }, group: 'overview', icon: 'dashboard' },
  { name: 'projects', page: 'projects', label: { fa: 'پروژه‌های امکان‌سنجی', en: 'Feasibility projects' }, group: 'feasibility', icon: 'projects' },
  { name: 'steel-group', page: 'steel-group', label: { fa: 'گروه فولاد', en: 'Steel group' }, group: 'feasibility', icon: 'steel' },
  { name: 'project-wizard', page: 'project-wizard', label: { fa: 'ویرایشگر پروژه', en: 'Project editor' }, group: 'feasibility', icon: 'projects', hideInMenu: true },
  { name: 'ranking', page: 'ranking', label: { fa: 'رتبه‌بندی و هوشمندی تصمیم', en: 'Ranking & decision intelligence' }, group: 'modules', icon: 'ranking' },
  { name: 'users', page: 'users', label: { fa: 'کاربران و نقش‌ها', en: 'Users & roles' }, group: 'admin', icon: 'users' },
  { name: 'account', page: 'account', label: { fa: 'حساب من', en: 'My account' }, group: 'admin', icon: 'account', hideInMenu: true },
  { name: 'settings', page: 'settings', label: { fa: 'تنظیمات', en: 'Settings' }, group: 'system', icon: 'settings' },
  { name: 'guide', page: 'guide', label: { fa: 'راهنما', en: 'Guide' }, group: 'system', icon: 'guide' },
]

export const GROUP_LABEL: Record<ResourceDef['group'], { fa: string; en: string }> = {
  overview: { fa: 'نمای کلی', en: 'Overview' },
  feasibility: { fa: 'امکان‌سنجی', en: 'Feasibility' },
  modules: { fa: 'ماژول', en: 'Module' },
  admin: { fa: 'مدیریت', en: 'Administration' },
  system: { fa: 'سامانه', en: 'System' },
}

export const ROLE_LABEL: Record<RoleId, { fa: string; en: string; description: { fa: string; en: string } }> = {
  admin: {
    fa: 'مدیر', en: 'Administrator',
    description: { fa: 'دسترسی کامل از جمله مدیریت کاربران، تنظیمات و پشتیبان‌گیری', en: 'Full access including user management, settings and backups' },
  },
  analyst: {
    fa: 'تحلیلگر', en: 'Analyst',
    description: { fa: 'ایجاد و ویرایش پروژه‌های امکان‌سنجی و رتبه‌بندی؛ بدون مدیریت کاربران', en: 'Create and edit feasibility and ranking projects; no user management' },
  },
  viewer: {
    fa: 'مشاهده‌گر', en: 'Viewer',
    description: { fa: 'مشاهده پیشخوان و راهنما؛ بدون ایجاد یا ویرایش', en: 'View the dashboard and guide; no create or edit' },
  },
}

const ALL: Action[] = ['list', 'show', 'create', 'edit', 'delete']
const READ: Action[] = ['list', 'show']

/** role → resource → allowed actions. `'*'` matches every resource. */
export const POLICIES: Record<RoleId, Record<string, Action[]>> = {
  admin: { '*': ALL },
  analyst: {
    dashboard: READ,
    projects: ALL,
    'steel-group': ALL,
    'project-wizard': ALL,
    ranking: ALL,
    settings: ['list', 'show', 'edit'],
    guide: READ,
    account: ['show', 'edit'],
  },
  viewer: {
    dashboard: READ,
    guide: READ,
    account: ['show', 'edit'],
  },
}

export function actionsFor(role: RoleId, resource: string): Action[] {
  const table = POLICIES[role]
  if (!table) return []
  return table[resource] ?? table['*'] ?? []
}

export function roleCan(role: RoleId, resource: string, action: Action): boolean {
  return actionsFor(role, resource).includes(action)
}

export function visibleResources(role: RoleId): ResourceDef[] {
  return RESOURCES.filter(resource => !resource.hideInMenu && roleCan(role, resource.name, 'list'))
}

export const DEFAULT_ROLE: RoleId = 'analyst'

export function isRoleId(value: unknown): value is RoleId {
  return value === 'admin' || value === 'analyst' || value === 'viewer'
}

/**
 * Build a Refine-style accessControlProvider from a role getter.
 * `reason` is shown as a tooltip when a control is disabled.
 */
export function createAccessControlProvider(getRole: () => Promise<RoleId | null>): AccessControlProvider {
  return {
    async can({ resource, action }: CanParams): Promise<CanResult> {
      const role = await getRole()
      if (!role) return { can: false, reason: 'ورود لازم است / Sign-in required' }
      if (!resource) return { can: true }
      const allowed = roleCan(role, resource, action)
      return allowed ? { can: true } : { can: false, reason: `نقش «${ROLE_LABEL[role].fa}» اجازه این کار را ندارد / ${ROLE_LABEL[role].en} role is not allowed` }
    },
  }
}
