import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { localStore } from '../storage/localStore'
import {
  AdminError, createAccountKernel, createAuthProvider, createDataProvider, createKernelAccessControl, usersAdapter,
  type AccountKernel, type ResourceAdapter,
} from './accountKernel'
import { roleCan } from './policies'
import type { AccessControlProvider, AccessMode, Action, AuthProvider, DataProvider, GetListParams, Identity } from './types'

type AdminValue = {
  ready: boolean
  mode: AccessMode
  identity: Identity | null
  authProvider: AuthProvider
  accessControl: AccessControlProvider
  dataProvider: DataProvider
  kernel: AccountKernel
  /** Synchronous permission check for rendering (derived from the loaded identity). */
  can: (resource: string, action: Action) => boolean
  refresh: () => Promise<void>
}

const AdminCtx = createContext<AdminValue | null>(null)

/**
 * Wrap a data provider so every call is checked by the access control provider first
 * (Refine: data hooks + accessControlProvider). The check also guards direct calls.
 */
export function secureDataProvider(inner: DataProvider, accessControl: AccessControlProvider): DataProvider {
  const guard = async (resource: string, action: Action, id?: string) => {
    const { can, reason } = await accessControl.can({ resource, action, params: { id } })
    if (!can) throw new AdminError('forbidden', reason ?? 'دسترسی مجاز نیست / Forbidden')
  }
  return {
    async getList<T>(params: GetListParams) { await guard(params.resource, 'list'); return inner.getList<T>(params) },
    async getOne<T>(params: { resource: string; id: string }) { await guard(params.resource, 'show', params.id); return inner.getOne<T>(params) },
    async getMany<T>(params: { resource: string; ids: string[] }) { await guard(params.resource, 'list'); return inner.getMany<T>(params) },
    async create<T>(params: { resource: string; variables: Record<string, unknown> }) { await guard(params.resource, 'create'); return inner.create<T>(params) },
    async update<T>(params: { resource: string; id: string; variables: Record<string, unknown> }) { await guard(params.resource, 'edit', params.id); return inner.update<T>(params) },
    async deleteOne(params: { resource: string; id: string }) { await guard(params.resource, 'delete', params.id); return inner.deleteOne(params) },
  }
}

export function AdminProvider({ children, adapters = {} }: { children: ReactNode; adapters?: Record<string, ResourceAdapter> }) {
  const kernel = useMemo(() => createAccountKernel(localStore), [])
  const authProvider = useMemo(() => createAuthProvider(kernel), [kernel])
  const accessControl = useMemo(() => createKernelAccessControl(kernel), [kernel])
  const dataProvider = useMemo(
    () => secureDataProvider(createDataProvider({ users: usersAdapter(kernel), ...adapters }), accessControl),
    [kernel, accessControl, adapters],
  )
  const [ready, setReady] = useState(false)
  const [mode, setMode] = useState<AccessMode>('open')
  const [identity, setIdentity] = useState<Identity | null>(null)

  const refresh = useCallback(async () => {
    const [nextMode, nextIdentity] = await Promise.all([kernel.getMode(), authProvider.getIdentity()])
    setMode(nextMode)
    setIdentity(nextIdentity)
    setReady(true)
  }, [kernel, authProvider])

  useEffect(() => { void refresh().catch(() => setReady(true)) }, [refresh])

  // A session that expires while the app stays open must lead back to the sign-in screen.
  useEffect(() => {
    if (mode !== 'protected' || !identity) return
    const timer = window.setInterval(() => { void refresh() }, 60_000)
    return () => window.clearInterval(timer)
  }, [mode, identity, refresh])

  const can = useCallback((resource: string, action: Action) => identity ? roleCan(identity.role, resource, action) : false, [identity])

  const value = useMemo<AdminValue>(
    () => ({ ready, mode, identity, authProvider, accessControl, dataProvider, kernel, can, refresh }),
    [ready, mode, identity, authProvider, accessControl, dataProvider, kernel, can, refresh],
  )
  return <AdminCtx.Provider value={value}>{children}</AdminCtx.Provider>
}

export function useAdmin(): AdminValue {
  const value = useContext(AdminCtx)
  if (!value) throw new Error('useAdmin must be used inside <AdminProvider>')
  return value
}

/** Refine `useCan`, synchronous flavour. */
export function useCan(resource: string, action: Action): { can: boolean; reason?: string } {
  const { can, identity } = useAdmin()
  const allowed = can(resource, action)
  return allowed ? { can: true } : { can: false, reason: identity ? `نقش «${identity.role}» اجازه این کار را ندارد / not allowed for this role` : 'ورود لازم است / Sign-in required' }
}

/** Refine `<CanAccess>`: render children only when the action is allowed, otherwise the fallback. */
export function CanAccess({ resource, action, fallback = null, children }: { resource: string; action: Action; fallback?: ReactNode; children: ReactNode }) {
  const { can } = useCan(resource, action)
  return <>{can ? children : fallback}</>
}
