import { useCallback, useEffect, useState } from 'react'
import { toast } from 'react-toastify'
import {
  Ban,
  CheckCircle2,
  KeyRound,
  RefreshCw,
  Shield,
  Trash2,
  UserPlus,
  Users as UsersIcon
} from 'lucide-react'
import { useAuth } from '@renderer/context/auth-context'

interface RemoteUser {
  id: string
  name: string
  email: string
  role: 'admin' | 'manager' | 'staff' | string
  status: 'active' | 'disabled' | string
  lastLoginAt?: string | null
  createdAt: string
}

export default function UsersPage() {
  const { session, isOnline } = useAuth()
  const isAdmin = (session.user?.role || 'admin') === 'admin'

  const [users, setUsers] = useState<RemoteUser[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const [showCreate, setShowCreate] = useState(false)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState<'admin' | 'manager' | 'staff'>('staff')

  const [resetTarget, setResetTarget] = useState<RemoteUser | null>(null)
  const [newPassword, setNewPassword] = useState('')

  const loadUsers = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await window.api.listRemoteUsers()
      if (res?.success) {
        setUsers(res.users || [])
      } else {
        setError(res?.error || 'Unable to load users.')
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to load users.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadUsers()
  }, [loadUsers])

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      const res = await window.api.createRemoteUser({ name, email, password, role })
      if (res?.success) {
        toast.success(`Created user ${name}`)
        setName('')
        setEmail('')
        setPassword('')
        setRole('staff')
        setShowCreate(false)
        loadUsers()
      } else {
        toast.error(res?.error || 'Failed to create user')
      }
    } finally {
      setSaving(false)
    }
  }

  const handleRoleChange = async (
    user: RemoteUser,
    nextRole: 'admin' | 'manager' | 'staff'
  ) => {
    setSaving(true)
    try {
      const res = await window.api.updateRemoteUser(user.id, { role: nextRole })
      if (res?.success) {
        toast.success(`Updated ${user.name}'s role to ${nextRole}`)
        loadUsers()
      } else {
        toast.error(res?.error || 'Failed to update role')
      }
    } finally {
      setSaving(false)
    }
  }

  const handleToggleStatus = async (user: RemoteUser) => {
    const nextStatus = user.status === 'active' ? 'disabled' : 'active'
    setSaving(true)
    try {
      const res = await window.api.updateRemoteUser(user.id, { status: nextStatus })
      if (res?.success) {
        toast.success(
          nextStatus === 'active' ? `Enabled ${user.name}` : `Disabled ${user.name}`
        )
        loadUsers()
      } else {
        toast.error(res?.error || 'Failed to update status')
      }
    } finally {
      setSaving(false)
    }
  }

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!resetTarget) return
    setSaving(true)
    try {
      const res = await window.api.updateRemoteUser(resetTarget.id, {
        password: newPassword
      })
      if (res?.success) {
        toast.success(`Password updated for ${resetTarget.name}`)
        setResetTarget(null)
        setNewPassword('')
      } else {
        toast.error(res?.error || 'Failed to reset password')
      }
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (user: RemoteUser) => {
    if (!window.confirm(`Delete ${user.name} (${user.email})? This cannot be undone.`))
      return
    setSaving(true)
    try {
      const res = await window.api.deleteRemoteUser(user.id)
      if (res?.success) {
        toast.success(`Deleted ${user.email}`)
        loadUsers()
      } else {
        toast.error(res?.error || 'Failed to delete user')
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2.5 text-2xl font-bold text-[#032C4C]">
            <UsersIcon className="h-6 w-6 text-accent" />
            User Management
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage staff & administrator accounts across Web, Desktop, and Mobile.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadUsers}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          {isAdmin && isOnline && (
            <button
              type="button"
              onClick={() => setShowCreate((v) => !v)}
              className="inline-flex items-center gap-2 rounded-xl bg-[#032C4C] px-4 py-2 text-sm font-semibold text-white hover:bg-[#08416E]"
            >
              <UserPlus className="h-4 w-4" />
              {showCreate ? 'Close' : 'Add User'}
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          {error}
        </div>
      )}

      {showCreate && isAdmin && (
        <form
          onSubmit={handleCreate}
          className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:grid-cols-2"
        >
          <div className="sm:col-span-2">
            <h2 className="font-semibold text-[#032C4C]">Create New Account</h2>
            <p className="text-xs text-slate-500">
              Account will be immediately usable on Web, Desktop, and Mobile.
            </p>
          </div>
          <label className="space-y-1 text-sm">
            <span className="font-medium text-slate-700">Full Name</span>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Jane Doe"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#032C4C]"
            />
          </label>
          <label className="space-y-1 text-sm">
            <span className="font-medium text-slate-700">Email Address</span>
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="jane@mldlogistics.com"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#032C4C]"
            />
          </label>
          <label className="space-y-1 text-sm">
            <span className="font-medium text-slate-700">Password (min 8 chars)</span>
            <input
              required
              type="password"
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#032C4C]"
            />
          </label>
          <label className="space-y-1 text-sm">
            <span className="font-medium text-slate-700">Role</span>
            <select
              value={role}
              onChange={(e) =>
                setRole(e.target.value as 'admin' | 'manager' | 'staff')
              }
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#032C4C]"
            >
              <option value="staff">Staff</option>
              <option value="manager">Manager</option>
              <option value="admin">Admin</option>
            </select>
          </label>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-[#032C4C] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
            >
              {saving ? 'Creating…' : 'Create User'}
            </button>
          </div>
        </form>
      )}

      {resetTarget && (
        <form
          onSubmit={handleResetPassword}
          className="flex flex-wrap items-end gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4"
        >
          <div className="min-w-[240px] flex-1 space-y-1 text-sm">
            <span className="font-semibold text-slate-800">
              Reset password for {resetTarget.name} ({resetTarget.email})
            </span>
            <input
              required
              type="password"
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="New password (min 8 characters)"
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#032C4C]"
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-[#032C4C] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
          >
            Save Password
          </button>
          <button
            type="button"
            onClick={() => {
              setResetTarget(null)
              setNewPassword('')
            }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-600"
          >
            Cancel
          </button>
        </form>
      )}

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full min-w-[700px] text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">User</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Last Login</th>
              {isAdmin && <th className="px-4 py-3 text-right">Actions</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center text-slate-400">
                  Loading users…
                </td>
              </tr>
            ) : users.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center text-slate-400">
                  No users found.
                </td>
              </tr>
            ) : (
              users.map((u) => {
                const isSelf = u.id === session.user?.id
                return (
                  <tr key={u.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3.5">
                      <div className="font-semibold text-slate-900">
                        {u.name}{' '}
                        {isSelf && (
                          <span className="ml-1 rounded-full bg-[#032C4C]/10 px-2 py-0.5 text-[11px] font-semibold text-[#032C4C]">
                            You
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500">{u.email}</div>
                    </td>
                    <td className="px-4 py-3.5">
                      {isAdmin && !isSelf ? (
                        <select
                          disabled={saving}
                          value={u.role}
                          onChange={(e) =>
                            handleRoleChange(
                              u,
                              e.target.value as 'admin' | 'manager' | 'staff'
                            )
                          }
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold capitalize"
                        >
                          <option value="admin">Admin</option>
                          <option value="manager">Manager</option>
                          <option value="staff">Staff</option>
                        </select>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold capitalize text-slate-700">
                          <Shield className="h-3 w-3" />
                          {u.role}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${
                          u.status === 'active'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-rose-50 text-rose-700'
                        }`}
                      >
                        {u.status === 'active' ? (
                          <CheckCircle2 className="h-3 w-3" />
                        ) : (
                          <Ban className="h-3 w-3" />
                        )}
                        {u.status}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-500">
                      {u.lastLoginAt
                        ? new Date(u.lastLoginAt).toLocaleString()
                        : 'Never'}
                    </td>
                    {isAdmin && (
                      <td className="px-4 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={saving}
                            title="Reset password"
                            onClick={() => setResetTarget(u)}
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                          >
                            <KeyRound className="h-3.5 w-3.5" />
                          </button>
                          {!isSelf && (
                            <>
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => handleToggleStatus(u)}
                                className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                              >
                                {u.status === 'active' ? 'Disable' : 'Enable'}
                              </button>
                              <button
                                type="button"
                                disabled={saving}
                                title="Delete user"
                                onClick={() => handleDelete(u)}
                                className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
