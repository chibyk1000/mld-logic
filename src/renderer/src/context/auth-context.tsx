import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { toast } from 'react-toastify'
import { normalizeRole, type Role } from '@renderer/lib/rbac'
import { subscribeLocalMutations } from '@renderer/lib/tauri-api'

const AUTO_SYNC_INTERVAL_MS = 15_000
const MUTATION_SYNC_DEBOUNCE_MS = 1_500

export interface AuthUser {
  id: string
  email: string
  name: string
  role?: Role
  status?: string
}

export interface AuthSession {
  authenticated: boolean
  mode?: 'online' | 'offline'
  hasToken?: boolean
  lastSyncedAt?: string | null
  user?: AuthUser
}

interface AuthContextValue {
  session: AuthSession
  role: Role
  loading: boolean
  isOnline: boolean
  syncing: boolean
  syncVersion: number
  refreshSession: () => Promise<void>
  checkConnection: () => Promise<boolean>
  login: (email: string, password: string) => Promise<any>
  logout: () => Promise<void>
  syncNow: (silent?: boolean) => Promise<any>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<AuthSession>({ authenticated: false })
  const [loading, setLoading] = useState(true)
  const [isOnline, setIsOnline] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [syncVersion, setSyncVersion] = useState(0)
  const syncingRef = useRef(false)
  const pendingSyncRef = useRef(false)
  const mutationTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const checkConnection = useCallback(async () => {
    try {
      const res = await window.api.checkServerConnection()
      const online = Boolean(res?.online)
      setIsOnline(online)
      return online
    } catch {
      setIsOnline(false)
      return false
    }
  }, [])

  const readSessionOnly = useCallback(async () => {
    const res = await window.api.getAuthSession()
    setSession({
      authenticated: Boolean(res?.authenticated),
      mode: res?.mode,
      hasToken: res?.hasToken,
      lastSyncedAt: res?.lastSyncedAt ?? null,
      user: res?.user ? { ...res.user, role: normalizeRole(res.user.role) } : undefined
    })
  }, [])

  const refreshSession = useCallback(async () => {
    try {
      await readSessionOnly()
      await checkConnection()
    } catch (err) {
      console.error('Failed to read auth session:', err)
    } finally {
      setLoading(false)
    }
  }, [readSessionOnly, checkConnection])

  useEffect(() => {
    refreshSession()
  }, [refreshSession])

  const syncNow = useCallback(
    async (silent = false) => {
      if (syncingRef.current) {
        // Queue a follow-up sync so local changes made during an active sync are never missed
        pendingSyncRef.current = true
        return { success: false, skipped: true }
      }
      syncingRef.current = true
      setSyncing(true)
      try {
        const res = await window.api.syncNow()
        if (res?.success) {
          setIsOnline(true)
          await readSessionOnly()
          if (!silent || (res.pulled ?? 0) > 0) {
            setSyncVersion((v) => v + 1)
          }
          if (!silent) {
            toast.success(`Cloud synced (${res.pulled ?? 0} pulled, ${res.pushed ?? 0} pushed)`)
          }
          return res
        } else {
          await checkConnection()
          if (!silent) {
            toast.error(res?.error || 'Cloud sync failed')
          }
          return res
        }
      } catch (err) {
        console.error('Sync error:', err)
        await checkConnection()
        if (!silent) toast.error('Cloud sync failed')
        return { success: false, error: 'Cloud sync failed' }
      } finally {
        syncingRef.current = false
        setSyncing(false)
        if (pendingSyncRef.current) {
          pendingSyncRef.current = false
          setTimeout(() => {
            syncNow(true)
          }, 300)
        }
      }
    },
    [readSessionOnly, checkConnection]
  )

  useEffect(() => {
    const canSync = session.authenticated && session.hasToken

    const triggerAutoSync = async () => {
      if (!canSync) {
        await checkConnection()
        return
      }
      const ok = await checkConnection()
      if (ok) {
        await syncNow(true)
      }
    }

    const handleOnline = () => {
      triggerAutoSync()
    }
    const handleFocus = () => {
      if (canSync) triggerAutoSync()
    }
    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && canSync) {
        triggerAutoSync()
      }
    }
    const handleOffline = () => setIsOnline(false)

    window.addEventListener('online', handleOnline)
    window.addEventListener('focus', handleFocus)
    window.addEventListener('offline', handleOffline)
    document.addEventListener('visibilitychange', handleVisibility)

    // Immediate automatic sync on startup / login when online
    if (canSync) {
      triggerAutoSync()
    }

    // Automatic sync immediately after any local create/update/delete (debounced)
    const unsubscribeMutations = subscribeLocalMutations(() => {
      if (!canSync) return
      if (mutationTimerRef.current) clearTimeout(mutationTimerRef.current)
      mutationTimerRef.current = setTimeout(() => {
        triggerAutoSync()
      }, MUTATION_SYNC_DEBOUNCE_MS)
    })

    // Continuous background connectivity check + automatic sync while online
    const interval = setInterval(() => {
      triggerAutoSync()
    }, AUTO_SYNC_INTERVAL_MS)

    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('focus', handleFocus)
      window.removeEventListener('offline', handleOffline)
      document.removeEventListener('visibilitychange', handleVisibility)
      unsubscribeMutations()
      clearInterval(interval)
      if (mutationTimerRef.current) {
        clearTimeout(mutationTimerRef.current)
        mutationTimerRef.current = null
      }
    }
  }, [checkConnection, session.authenticated, session.hasToken, syncNow])

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await window.api.authLogin(email, password)
      if (res?.success) {
        await refreshSession()
      }
      return res
    },
    [refreshSession]
  )

  const logout = useCallback(async () => {
    await window.api.authLogout()
    setSession((prev) => ({
      authenticated: false,
      lastSyncedAt: prev.lastSyncedAt
    }))
    toast.info('Signed out')
  }, [])

  const role: Role = normalizeRole(session.user?.role)

  return (
    <AuthContext.Provider
      value={{
        session,
        role,
        loading,
        isOnline,
        syncing,
        syncVersion,
        refreshSession,
        checkConnection,
        login,
        logout,
        syncNow
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
