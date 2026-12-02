import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { toast } from 'react-toastify'
import { normalizeRole, type Role } from '@renderer/lib/rbac'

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

  const refreshSession = useCallback(async () => {
    try {
      const res = await window.api.getAuthSession()
      setSession({
        authenticated: Boolean(res?.authenticated),
        mode: res?.mode,
        hasToken: res?.hasToken,
        lastSyncedAt: res?.lastSyncedAt ?? null,
        user: res?.user ? { ...res.user, role: normalizeRole(res.user.role) } : undefined
      })
      await checkConnection()
    } catch (err) {
      console.error('Failed to read auth session:', err)
    } finally {
      setLoading(false)
    }
  }, [checkConnection])

  useEffect(() => {
    refreshSession()
  }, [refreshSession])

  const syncNow = useCallback(
    async (silent = false) => {
      if (syncingRef.current) return { success: false, skipped: true }
      syncingRef.current = true
      setSyncing(true)
      try {
        const res = await window.api.syncNow()
        if (res?.success) {
          setIsOnline(true)
          await refreshSession()
          setSyncVersion((v) => v + 1)
          if (!silent) {
            toast.success(`Cloud synced (${res.pulled ?? 0} pulled, ${res.pushed ?? 0} pushed)`)
          }
          return res
        } else {
          if (!silent) {
            toast.error(res?.error || 'Cloud sync failed')
          }
          return res
        }
      } catch (err) {
        console.error('Sync error:', err)
        if (!silent) toast.error('Cloud sync failed')
        return { success: false, error: 'Cloud sync failed' }
      } finally {
        syncingRef.current = false
        setSyncing(false)
      }
    },
    [refreshSession]
  )

  useEffect(() => {
    const handleOnline = async () => {
      const ok = await checkConnection()
      if (ok && session.authenticated && session.hasToken) {
        syncNow(true)
      }
    }
    const handleFocus = async () => {
      if (!session.authenticated || !session.hasToken) return
      const ok = await checkConnection()
      if (ok) syncNow(true)
    }
    const handleOffline = () => setIsOnline(false)

    window.addEventListener('online', handleOnline)
    window.addEventListener('focus', handleFocus)
    window.addEventListener('offline', handleOffline)

    // Initial silent sync + periodic background sync so Dashboard & roles stay up-to-date
    if (session.authenticated && session.hasToken) {
      checkConnection().then((ok) => {
        if (ok) syncNow(true)
      })
    }

    const interval = setInterval(async () => {
      if (document.visibilityState !== 'visible') return
      const ok = await checkConnection()
      if (ok && session.authenticated && session.hasToken) {
        syncNow(true)
      }
    }, 25_000)

    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('focus', handleFocus)
      window.removeEventListener('offline', handleOffline)
      clearInterval(interval)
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
