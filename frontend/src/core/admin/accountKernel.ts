import { hashPassword, randomHex, safeEqual, checkPasswordStrength, PASSWORD_PROBLEM_TEXT, PBKDF2_ITERATIONS } from './passwords'
import { createAccessControlProvider, isRoleId } from './policies'
import type {
  AccessControlProvider, AccessMode, AuthProvider, DataProvider, Filter, GetListParams, Identity, PublicUser,
  RoleId, Session, Sorter, UserRecord,
} from './types'

/** Minimal key-value contract; the app injects `localStore`, tests inject a Map. */
export interface KeyValueStore {
  get<T>(key: string): Promise<T | undefined>
  set<T>(key: string, value: T): Promise<void>
  remove(key: string): Promise<void>
}

export const USERS_KEY = 'admin:users:v1'
export const MODE_KEY = 'admin:mode:v1'
export const SESSION_KEY = 'admin:session:v1'
export const ATTEMPTS_KEY = 'admin:attempts:v1'

const SESSION_HOURS = 12
const MAX_ATTEMPTS = 5
const LOCK_MINUTES = 5

const IMPLICIT_IDENTITY: Identity = { id: 'local-owner', username: 'local', name: 'کاربر محلی', role: 'admin', implicit: true }

export class AdminError extends Error {
  constructor(public code: string, message: string) {
    super(message)
    this.name = 'AdminError'
  }
}

function newId(): string {
  return 'u-' + Date.now().toString(36) + '-' + randomHex(4)
}

export function normalizeUsername(value: string): string {
  return value.trim().toLowerCase()
}

export function isValidUsername(value: string): boolean {
  return /^[a-z0-9][a-z0-9._-]{2,31}$/.test(value)
}

export function toPublic(user: UserRecord): PublicUser {
  const { passwordHash: _hash, salt: _salt, iterations: _iterations, ...rest } = user
  void _hash; void _salt; void _iterations
  return rest
}

type Attempts = { count: number; lockedUntil?: number }

/**
 * Account kernel: users, sessions and access mode on top of any key-value store.
 * It owns every rule that matters (last-admin protection, lockout, hashing).
 */
export function createAccountKernel(kv: KeyValueStore, now: () => number = () => Date.now()) {
  async function readUsers(): Promise<UserRecord[]> {
    const raw = await kv.get<UserRecord[]>(USERS_KEY)
    return Array.isArray(raw) ? raw : []
  }
  async function writeUsers(users: UserRecord[]): Promise<void> {
    await kv.set(USERS_KEY, users)
  }
  async function getMode(): Promise<AccessMode> {
    const mode = await kv.get<AccessMode>(MODE_KEY)
    if (mode === 'protected') {
      // Protected mode without any active admin would be a lock-out; fall back to open.
      const users = await readUsers()
      return users.some(user => user.active && user.role === 'admin') ? 'protected' : 'open'
    }
    return 'open'
  }
  async function readSession(): Promise<Session | null> {
    const session = await kv.get<Session>(SESSION_KEY)
    if (!session || typeof session.userId !== 'string' || session.expiresAt <= now()) return null
    return session
  }
  async function currentUser(): Promise<UserRecord | null> {
    const session = await readSession()
    if (!session) return null
    const user = (await readUsers()).find(item => item.id === session.userId)
    return user && user.active ? user : null
  }
  function assertLastAdminSafe(users: UserRecord[], next: UserRecord[]) {
    const before = users.some(user => user.active && user.role === 'admin')
    const after = next.some(user => user.active && user.role === 'admin')
    if (before && !after) throw new AdminError('last-admin', 'حداقل یک مدیر فعال باید باقی بماند / At least one active administrator must remain')
  }
  async function makeUser(input: { username: string; displayName: string; role: RoleId; password: string; active?: boolean }, users: UserRecord[]): Promise<UserRecord> {
    const username = normalizeUsername(input.username)
    if (!isValidUsername(username)) throw new AdminError('invalid-username', 'نام کاربری ۳ تا ۳۲ نویسه لاتین، رقم، نقطه، خط تیره یا زیرخط باشد / Username: 3–32 latin letters, digits, dot, dash or underscore')
    if (users.some(user => user.username === username)) throw new AdminError('duplicate-username', 'این نام کاربری قبلاً ثبت شده است / Username already exists')
    if (!isRoleId(input.role)) throw new AdminError('invalid-role', 'نقش نامعتبر است / Invalid role')
    const problem = checkPasswordStrength(input.password, username)
    if (problem) throw new AdminError(problem, PASSWORD_PROBLEM_TEXT[problem].fa + ' / ' + PASSWORD_PROBLEM_TEXT[problem].en)
    const salt = randomHex(16)
    const stamp = new Date(now()).toISOString()
    return {
      id: newId(), username, displayName: input.displayName.trim() || username, role: input.role, active: input.active ?? true,
      passwordHash: await hashPassword(input.password, salt), salt, iterations: PBKDF2_ITERATIONS, createdAt: stamp, updatedAt: stamp,
    }
  }

  const kernel = {
    getMode,
    readUsers,

    async listUsers(): Promise<PublicUser[]> {
      return (await readUsers()).map(toPublic)
    },

    /** Switch from open to protected mode by creating the first administrator. */
    async enableProtection(input: { username: string; displayName: string; password: string }): Promise<PublicUser> {
      const users = await readUsers()
      const admin = await makeUser({ ...input, role: 'admin' }, users)
      await writeUsers([...users, admin])
      await kv.set(MODE_KEY, 'protected')
      await kv.set(SESSION_KEY, { userId: admin.id, issuedAt: now(), expiresAt: now() + SESSION_HOURS * 3600_000 } satisfies Session)
      return toPublic(admin)
    },

    /** Turn sign-in back on using the accounts that already exist (after a temporary switch-off). */
    async resumeProtection(): Promise<void> {
      const users = await readUsers()
      if (!users.some(user => user.active && user.role === 'admin')) throw new AdminError('no-admin', 'مدیر فعالی وجود ندارد؛ نخستین مدیر را بسازید / No active administrator; create the first one')
      await kv.set(MODE_KEY, 'protected')
      await kv.remove(SESSION_KEY)
    },

    async disableProtection(): Promise<void> {
      await kv.set(MODE_KEY, 'open')
      await kv.remove(SESSION_KEY)
    },

    /** Forgotten-password escape hatch for a local-first app: removes accounts only, never project data. */
    async eraseAccounts(): Promise<void> {
      await kv.remove(USERS_KEY)
      await kv.remove(SESSION_KEY)
      await kv.remove(ATTEMPTS_KEY)
      await kv.set(MODE_KEY, 'open')
    },

    async createUser(input: { username: string; displayName: string; role: RoleId; password: string; active?: boolean }): Promise<PublicUser> {
      const users = await readUsers()
      const user = await makeUser(input, users)
      await writeUsers([...users, user])
      return toPublic(user)
    },

    async updateUser(id: string, patch: { displayName?: string; role?: RoleId; active?: boolean; password?: string }): Promise<PublicUser> {
      const users = await readUsers()
      const index = users.findIndex(user => user.id === id)
      if (index < 0) throw new AdminError('not-found', 'کاربر یافت نشد / User not found')
      const current = users[index]
      const next: UserRecord = { ...current, updatedAt: new Date(now()).toISOString() }
      if (patch.displayName !== undefined) next.displayName = patch.displayName.trim() || current.username
      if (patch.role !== undefined) {
        if (!isRoleId(patch.role)) throw new AdminError('invalid-role', 'نقش نامعتبر است / Invalid role')
        next.role = patch.role
      }
      if (patch.active !== undefined) next.active = patch.active
      if (patch.password) {
        const problem = checkPasswordStrength(patch.password, current.username)
        if (problem) throw new AdminError(problem, PASSWORD_PROBLEM_TEXT[problem].fa + ' / ' + PASSWORD_PROBLEM_TEXT[problem].en)
        next.salt = randomHex(16)
        next.iterations = PBKDF2_ITERATIONS
        next.passwordHash = await hashPassword(patch.password, next.salt, next.iterations)
      }
      const updated = users.map((user, position) => position === index ? next : user)
      assertLastAdminSafe(users, updated)
      await writeUsers(updated)
      if (!next.active) {
        const session = await kv.get<Session>(SESSION_KEY)
        if (session?.userId === id) await kv.remove(SESSION_KEY)
      }
      return toPublic(next)
    },

    async deleteUser(id: string): Promise<void> {
      const users = await readUsers()
      if (!users.some(user => user.id === id)) throw new AdminError('not-found', 'کاربر یافت نشد / User not found')
      const next = users.filter(user => user.id !== id)
      assertLastAdminSafe(users, next)
      await writeUsers(next)
      const session = await kv.get<Session>(SESSION_KEY)
      if (session?.userId === id) await kv.remove(SESSION_KEY)
    },

    async authenticate(usernameInput: string, password: string): Promise<PublicUser> {
      const username = normalizeUsername(usernameInput)
      const attempts = (await kv.get<Record<string, Attempts>>(ATTEMPTS_KEY)) ?? {}
      const record = attempts[username]
      if (record?.lockedUntil && record.lockedUntil > now()) {
        const minutes = Math.ceil((record.lockedUntil - now()) / 60_000)
        throw new AdminError('locked', `به‌دلیل تلاش‌های ناموفق، ورود ${minutes} دقیقه قفل است / Too many attempts; locked for ${minutes} min`)
      }
      const users = await readUsers()
      const user = users.find(item => item.username === username)
      // Always hash, so the response time does not reveal whether the user exists.
      const salt = user?.salt ?? '00'.repeat(16)
      const candidate = await hashPassword(password, salt, user?.iterations ?? PBKDF2_ITERATIONS)
      const ok = !!user && user.active && safeEqual(candidate, user.passwordHash)
      if (!ok) {
        const count = (record?.count ?? 0) + 1
        attempts[username] = count >= MAX_ATTEMPTS ? { count: 0, lockedUntil: now() + LOCK_MINUTES * 60_000 } : { count }
        await kv.set(ATTEMPTS_KEY, attempts)
        throw new AdminError('bad-credentials', 'نام کاربری یا رمز عبور درست نیست / Wrong username or password')
      }
      delete attempts[username]
      await kv.set(ATTEMPTS_KEY, attempts)
      const stamp = new Date(now()).toISOString()
      await writeUsers(users.map(item => item.id === user.id ? { ...item, lastLoginAt: stamp } : item))
      await kv.set(SESSION_KEY, { userId: user.id, issuedAt: now(), expiresAt: now() + SESSION_HOURS * 3600_000 } satisfies Session)
      return toPublic({ ...user, lastLoginAt: stamp })
    },

    async signOut(): Promise<void> {
      await kv.remove(SESSION_KEY)
    },

    async changeOwnPassword(currentPassword: string, password: string): Promise<void> {
      const user = await currentUser()
      if (!user) throw new AdminError('unauthenticated', 'ورود لازم است / Sign-in required')
      const check = await hashPassword(currentPassword, user.salt, user.iterations)
      if (!safeEqual(check, user.passwordHash)) throw new AdminError('bad-credentials', 'رمز عبور فعلی درست نیست / Current password is wrong')
      await kernel.updateUser(user.id, { password })
    },

    async identity(): Promise<Identity | null> {
      if ((await getMode()) === 'open') return IMPLICIT_IDENTITY
      const user = await currentUser()
      return user ? { id: user.id, username: user.username, name: user.displayName, role: user.role } : null
    },
  }
  return kernel
}

export type AccountKernel = ReturnType<typeof createAccountKernel>

/** Refine-shaped authProvider over the account kernel. */
export function createAuthProvider(kernel: AccountKernel): AuthProvider {
  const fail = (error: unknown) => {
    const e = error instanceof AdminError ? error : new AdminError('unknown', error instanceof Error ? error.message : String(error))
    return { success: false, error: { name: e.code, message: e.message } }
  }
  return {
    async login({ username, password }) {
      try { await kernel.authenticate(username, password); return { success: true, redirectTo: '/' } } catch (error) { return fail(error) }
    },
    async logout() {
      await kernel.signOut()
      return { success: true, redirectTo: '/login' }
    },
    async check() {
      const identity = await kernel.identity()
      if (identity) return { authenticated: true }
      return { authenticated: false, logout: true, redirectTo: '/login', error: { name: 'unauthenticated', message: 'ورود لازم است / Sign-in required' } }
    },
    async onError(error) {
      if (error instanceof AdminError && error.code === 'unauthenticated') return { logout: true, redirectTo: '/login', error }
      return { error: error instanceof Error ? error : new Error(String(error)) }
    },
    async getPermissions() {
      const identity = await kernel.identity()
      return identity ? [identity.role] : null
    },
    async getIdentity() {
      return kernel.identity()
    },
    async updatePassword({ currentPassword, password }) {
      try { await kernel.changeOwnPassword(currentPassword, password); return { success: true } } catch (error) { return fail(error) }
    },
  }
}

export function createKernelAccessControl(kernel: AccountKernel): AccessControlProvider {
  return createAccessControlProvider(async () => (await kernel.identity())?.role ?? null)
}

/* --------------------------- generic list helpers -------------------------- */

function valueAt(record: Record<string, unknown>, field: string): unknown {
  return field.split('.').reduce<unknown>((current, key) => (current && typeof current === 'object' ? (current as Record<string, unknown>)[key] : undefined), record)
}

export function applyFilters<T extends Record<string, unknown>>(rows: T[], filters: Filter[] = []): T[] {
  return rows.filter(row => filters.every(({ field, operator, value }) => {
    if (value === undefined || value === null || value === '') return true
    const actual = valueAt(row, field)
    switch (operator) {
      case 'eq': return String(actual) === String(value)
      case 'ne': return String(actual) !== String(value)
      case 'contains': return String(actual ?? '').toLowerCase().includes(String(value).toLowerCase())
      case 'in': return Array.isArray(value) ? value.map(String).includes(String(actual)) : false
      case 'gte': return Number(actual) >= Number(value)
      case 'lte': return Number(actual) <= Number(value)
      default: return true
    }
  }))
}

export function applySorters<T extends Record<string, unknown>>(rows: T[], sorters: Sorter[] = []): T[] {
  if (!sorters.length) return rows
  return [...rows].sort((a, b) => {
    for (const { field, order } of sorters) {
      const x = valueAt(a, field)
      const y = valueAt(b, field)
      if (x === y) continue
      const sign = order === 'asc' ? 1 : -1
      if (typeof x === 'number' && typeof y === 'number') return (x - y) * sign
      return String(x ?? '').localeCompare(String(y ?? ''), 'fa') * sign
    }
    return 0
  })
}

export function paginate<T>(rows: T[], pagination?: GetListParams['pagination']): T[] {
  if (!pagination) return rows
  const start = (Math.max(1, pagination.current) - 1) * pagination.pageSize
  return rows.slice(start, start + pagination.pageSize)
}

/**
 * Resource adapters: each resource maps to a repository.
 * `users` goes through the kernel; other resources (projects) are injected by the app.
 */
export type ResourceAdapter = {
  list(): Promise<Record<string, unknown>[]>
  create?(variables: Record<string, unknown>): Promise<Record<string, unknown>>
  update?(id: string, variables: Record<string, unknown>): Promise<Record<string, unknown>>
  remove?(id: string): Promise<void>
}

export function createDataProvider(adapters: Record<string, ResourceAdapter>): DataProvider {
  const adapter = (resource: string) => {
    const found = adapters[resource]
    if (!found) throw new AdminError('unknown-resource', `منبع ناشناخته: ${resource} / Unknown resource: ${resource}`)
    return found
  }
  return {
    async getList<T>({ resource, pagination, filters, sorters }: GetListParams) {
      const filtered = applySorters(applyFilters(await adapter(resource).list(), filters), sorters)
      return { data: paginate(filtered, pagination) as T[], total: filtered.length }
    },
    async getOne<T>({ resource, id }: { resource: string; id: string }) {
      const row = (await adapter(resource).list()).find(item => String(item.id) === id)
      if (!row) throw new AdminError('not-found', 'یافت نشد / Not found')
      return { data: row as T }
    },
    async getMany<T>({ resource, ids }: { resource: string; ids: string[] }) {
      const set = new Set(ids)
      return { data: (await adapter(resource).list()).filter(item => set.has(String(item.id))) as T[] }
    },
    async create<T>({ resource, variables }: { resource: string; variables: Record<string, unknown> }) {
      const create = adapter(resource).create
      if (!create) throw new AdminError('not-supported', 'ایجاد پشتیبانی نمی‌شود / Create not supported')
      return { data: (await create(variables)) as T }
    },
    async update<T>({ resource, id, variables }: { resource: string; id: string; variables: Record<string, unknown> }) {
      const update = adapter(resource).update
      if (!update) throw new AdminError('not-supported', 'ویرایش پشتیبانی نمی‌شود / Update not supported')
      return { data: (await update(id, variables)) as T }
    },
    async deleteOne({ resource, id }: { resource: string; id: string }) {
      const remove = adapter(resource).remove
      if (!remove) throw new AdminError('not-supported', 'حذف پشتیبانی نمی‌شود / Delete not supported')
      await remove(id)
      return { data: { id } }
    },
  }
}

export function usersAdapter(kernel: AccountKernel): ResourceAdapter {
  return {
    async list() { return (await kernel.listUsers()) as unknown as Record<string, unknown>[] },
    async create(variables) {
      return (await kernel.createUser(variables as { username: string; displayName: string; role: RoleId; password: string; active?: boolean })) as unknown as Record<string, unknown>
    },
    async update(id, variables) {
      return (await kernel.updateUser(id, variables as { displayName?: string; role?: RoleId; active?: boolean; password?: string })) as unknown as Record<string, unknown>
    },
    async remove(id) { await kernel.deleteUser(id) },
  }
}

/** Kernel messages are written "فارسی / English"; show only the part for the active language. */
export function localizeMessage(message: string | undefined, language: 'fa' | 'en'): string {
  if (!message) return ''
  const parts = message.split(' / ')
  if (parts.length < 2) return message
  return language === 'en' ? parts[parts.length - 1] : parts[0]
}
