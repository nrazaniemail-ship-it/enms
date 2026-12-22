/**
 * Admin core contracts — modelled on Refine's provider architecture
 * (authProvider / accessControlProvider / dataProvider / resources).
 *
 * Pishran is local-first: the providers below are implemented on top of the
 * device's own IndexedDB store, but every screen talks to the *interfaces*
 * only, so a server-backed implementation (the FastAPI backend) can replace
 * them without touching the UI.
 */

export type RoleId = 'admin' | 'analyst' | 'viewer'

/** Refine action vocabulary. `field` is used for field-level checks. */
export type Action = 'list' | 'show' | 'create' | 'edit' | 'delete' | 'field'

export type ProviderError = { name: string; message: string }

/* ----------------------------- auth provider ----------------------------- */

export type Identity = {
  id: string
  username: string
  name: string
  role: RoleId
  /** true when no accounts exist yet and the app is running in open mode */
  implicit?: boolean
}

export type AuthActionResponse = { success: boolean; redirectTo?: string; error?: ProviderError }
export type CheckResponse = { authenticated: boolean; redirectTo?: string; logout?: boolean; error?: ProviderError }
export type OnErrorResponse = { logout?: boolean; redirectTo?: string; error?: Error }

export interface AuthProvider {
  login(params: { username: string; password: string }): Promise<AuthActionResponse>
  logout(): Promise<AuthActionResponse>
  check(): Promise<CheckResponse>
  onError(error: unknown): Promise<OnErrorResponse>
  getPermissions(): Promise<RoleId[] | null>
  getIdentity(): Promise<Identity | null>
  updatePassword(params: { currentPassword: string; password: string }): Promise<AuthActionResponse>
}

/* -------------------------- access control provider ----------------------- */

export type CanParams = { resource?: string; action: Action; params?: { id?: string; field?: string; [key: string]: unknown } }
export type CanResult = { can: boolean; reason?: string }

export interface AccessControlProvider {
  can(params: CanParams): Promise<CanResult>
}

/* ------------------------------- data provider ---------------------------- */

export type FilterOperator = 'eq' | 'ne' | 'contains' | 'in' | 'gte' | 'lte'
export type Filter = { field: string; operator: FilterOperator; value: unknown }
export type Sorter = { field: string; order: 'asc' | 'desc' }
export type Pagination = { current: number; pageSize: number }

export type GetListParams = { resource: string; pagination?: Pagination; filters?: Filter[]; sorters?: Sorter[] }
export type GetListResult<T> = { data: T[]; total: number }

export interface DataProvider {
  getList<T = Record<string, unknown>>(params: GetListParams): Promise<GetListResult<T>>
  getOne<T = Record<string, unknown>>(params: { resource: string; id: string }): Promise<{ data: T }>
  getMany<T = Record<string, unknown>>(params: { resource: string; ids: string[] }): Promise<{ data: T[] }>
  create<T = Record<string, unknown>>(params: { resource: string; variables: Record<string, unknown> }): Promise<{ data: T }>
  update<T = Record<string, unknown>>(params: { resource: string; id: string; variables: Record<string, unknown> }): Promise<{ data: T }>
  deleteOne(params: { resource: string; id: string }): Promise<{ data: { id: string } }>
}

/* -------------------------------- resources ------------------------------- */

/** A Refine-style resource: a named thing that has pages, a menu entry and permissions. */
export type ResourceDef = {
  name: string
  /** page key rendered by the shell */
  page: string
  label: { fa: string; en: string }
  /** menu group: 'feasibility' | 'modules' | 'admin' | 'system' */
  group: 'overview' | 'feasibility' | 'modules' | 'admin' | 'system'
  icon: string
  hideInMenu?: boolean
}

/* --------------------------------- accounts -------------------------------- */

export type UserRecord = {
  id: string
  username: string
  displayName: string
  role: RoleId
  active: boolean
  passwordHash: string
  salt: string
  iterations: number
  createdAt: string
  updatedAt: string
  lastLoginAt?: string
}

/** What the UI is allowed to see — never the hash. */
export type PublicUser = Omit<UserRecord, 'passwordHash' | 'salt' | 'iterations'>

export type AccessMode = 'open' | 'protected'

export type Session = { userId: string; issuedAt: number; expiresAt: number }
