'use client'

import { useEffect, useState } from 'react'
import dayjs from 'dayjs'
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Cloud,
  CloudOff,
  Database,
  DollarSign,
  Download,
  FileSpreadsheet,
  FileText,
  Globe,
  KeyRound,
  Package,
  RefreshCw,
  Shield,
  Upload,
  User
} from 'lucide-react'
import { toast } from 'react-toastify'

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@renderer/components/ui/card'
import { Button } from '@renderer/components/ui/button'
import { Checkbox } from '@renderer/components/ui/checkbox'
import { Input } from '@renderer/components/ui/input'
import { Label } from '@renderer/components/ui/label'
import { MetricCard } from '@renderer/components/MetricCard'
import { useAuth } from '@renderer/context/auth-context'
import { ROLE_META } from '@renderer/lib/rbac'

type ExportFormat = 'json' | 'csv' | 'excel' | 'sql'

const EXPORT_FORMATS: {
  id: ExportFormat
  label: string
  description: string
  icon: typeof FileText
}[] = [
  { id: 'json', label: 'JSON', description: 'Structured raw data', icon: FileText },
  { id: 'csv', label: 'CSV', description: 'Spreadsheet-friendly', icon: FileText },
  { id: 'excel', label: 'Excel (.xlsx)', description: 'Formatted workbook', icon: FileSpreadsheet },
  { id: 'sql', label: 'SQL Backup', description: 'Full database dump', icon: Database }
]

const EXPORT_OPTIONS = [
  { id: 'orders', label: 'Orders Data', description: 'All delivery order records' },
  { id: 'summary', label: 'Orders Summary', description: 'Order count, status breakdown & revenue' },
  { id: 'agents', label: 'Agent Assignments', description: 'Agent names and assigned orders' }
]

export function SettingsPage() {
  const { session, role, isOnline, syncing, syncNow, refreshSession } = useAuth()
  const roleMeta = ROLE_META[role]
  const [profileName, setProfileName] = useState(session.user?.name || '')
  const [profileEmail, setProfileEmail] = useState(session.user?.email || '')
  const [savingProfile, setSavingProfile] = useState(false)

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [savingPassword, setSavingPassword] = useState(false)

  useEffect(() => {
    setProfileName(session.user?.name || '')
    setProfileEmail(session.user?.email || '')
  }, [session.user?.name, session.user?.email])

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setSavingProfile(true)
    try {
      const res = await window.api.updateProfile({
        name: profileName.trim(),
        email: profileEmail.trim().toLowerCase()
      })
      if (res?.success) {
        await refreshSession()
        toast.success(res.message || 'Profile updated')
      } else {
        toast.error(res?.error || 'Failed to update profile')
      }
    } finally {
      setSavingProfile(false)
    }
  }

  const handlePasswordSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (newPassword.length < 8) {
      toast.error('New password must be at least 8 characters')
      return
    }
    if (newPassword !== confirmPassword) {
      toast.error("Passwords don't match")
      return
    }
    setSavingPassword(true)
    try {
      const res = await window.api.updateProfile({
        currentPassword,
        newPassword
      })
      if (res?.success) {
        setCurrentPassword('')
        setNewPassword('')
        setConfirmPassword('')
        await refreshSession()
        toast.success(res.message || 'Password updated')
      } else {
        toast.error(res?.error || 'Failed to update password')
      }
    } finally {
      setSavingPassword(false)
    }
  }

  const [isImporting, setIsImporting] = useState(false)
  const [selectedItems, setSelectedItems] = useState<Set<string>>(new Set(['orders']))
  const [exportFormat, setExportFormat] = useState<ExportFormat>('json')
  const [isExporting, setIsExporting] = useState(false)
  const [orders, setOrders] = useState<any[]>([])

  const loadOrders = async () => {
    try {
      const list = await window.api.listDeliveryOrders()
      setOrders(list.data || [])
    } catch (err) {
      console.error(err)
      toast.error('Failed to load orders')
    }
  }

  useEffect(() => {
    loadOrders()
  }, [])

  const toggleItem = (id: string) => {
    const newSelected = new Set(selectedItems)
    if (newSelected.has(id)) {
      newSelected.delete(id)
    } else {
      newSelected.add(id)
    }
    setSelectedItems(newSelected)
  }

  const handleExport = async () => {
    if (selectedItems.size === 0) {
      toast.error('Select at least one item to export')
      return
    }

    setIsExporting(true)
    try {
      if (exportFormat === 'json') {
        exportAsJSON()
        toast.success('JSON export completed')
        return
      }
      if (exportFormat === 'csv') {
        exportAsCSV()
        toast.success('CSV export completed')
        return
      }
      if (exportFormat === 'excel') {
        const res = await window.api.exportExcel('DeliveryOrder')
        if (res?.path) toast.success(`Excel exported to ${res.path}`)
        else toast.error(res?.error || 'Export failed')
        return
      }
      if (exportFormat === 'sql') {
        const res = await window.api.exportSQL()
        if (res?.path) toast.success(`SQL backup saved to ${res.path}`)
        else toast.error(res?.error || 'Export failed')
        return
      }
    } catch (err) {
      console.error(err)
      toast.error('Export failed')
    } finally {
      setIsExporting(false)
    }
  }

  const handleDatabaseImport = async (file: File) => {
    if (!file) return
    if (!file.name.endsWith('.sql') && !file.name.endsWith('.db')) {
      toast.error('Only .sql or .db files are allowed')
      return
    }

    setIsImporting(true)
    try {
      const arrayBuffer = await file.arrayBuffer()
      const res = await window.api.importDatabase(
        file.name,
        Array.from(new Uint8Array(arrayBuffer))
      )
      if (res?.success) {
        toast.success('Database imported successfully. Reloading...')
        setTimeout(() => window.location.reload(), 1500)
      } else {
        toast.error(res?.error || 'Import failed')
      }
    } catch (err) {
      console.error(err)
      toast.error('Failed to import database')
    } finally {
      setIsImporting(false)
    }
  }

  const generateSummary = () => {
    const statuses = {
      pending: orders.filter((o) => o.status?.toLowerCase() === 'pending').length,
      'in-progress': orders.filter((o) => o.status?.toLowerCase() === 'in-progress').length,
      completed: orders.filter((o) =>
        ['completed', 'delivered'].includes(o.status?.toLowerCase())
      ).length,
      cancelled: orders.filter((o) => o.status?.toLowerCase() === 'cancelled').length
    }
    const totalRevenue = orders.reduce(
      (sum, o) => sum + Number(o.serviceCharge || 0) + Number(o.additionalCharge || 0),
      0
    )
    return {
      totalOrders: orders.length,
      statuses,
      totalRevenue,
      exportedAt: new Date().toISOString()
    }
  }

  const generateAgentAssignments = () => {
    const agents: Record<string, any> = {}
    orders.forEach((order) => {
      const agent = order.agent?.fullName || 'Unassigned'
      if (!agents[agent]) {
        agents[agent] = { name: agent, orderCount: 0, orders: [] }
      }
      agents[agent].orderCount++
      agents[agent].orders.push(`ORD-${order.id.slice(0, 6).toUpperCase()}`)
    })
    return agents
  }

  const prepareExportData = () => {
    const data: Record<string, any> = {}
    if (selectedItems.has('orders')) data.orders = orders
    if (selectedItems.has('summary')) data.summary = generateSummary()
    if (selectedItems.has('agents')) data.agentAssignments = generateAgentAssignments()
    return data
  }

  const exportAsJSON = () => {
    const data = prepareExportData()
    downloadFile(
      JSON.stringify(data, null, 2),
      `orders-export-${Date.now()}.json`,
      'application/json'
    )
  }

  const exportAsCSV = () => {
    const data = prepareExportData()
    let csv = ''

    if (selectedItems.has('orders')) {
      csv += 'Order Data\n'
      csv += 'Order #,Client,Type,Status,Agent,Delivery Address,Total Charge,Created\n'
      data.orders.forEach((order: any) => {
        const orderNum = `ORD-${order.id.slice(0, 6).toUpperCase()}`
        const clientName = order.client?.fullName || order.vendor?.companyName || 'Unknown'
        const clientType = order.client ? 'regular' : 'vip'
        const total = Number(order.serviceCharge || 0) + Number(order.additionalCharge || 0)
        csv += `"${orderNum}","${clientName}","${clientType}","${order.status}","${order.agent?.fullName || 'Unassigned'}","${order.deliveryAddress || ''}",${total},"${order.createdAt}"\n`
      })
      csv += '\n\n'
    }

    if (selectedItems.has('summary')) {
      csv += 'Summary Data\nMetric,Value\n'
      csv += `Total Orders,${data.summary.totalOrders}\n`
      csv += `Pending,${data.summary.statuses.pending}\n`
      csv += `In Progress,${data.summary.statuses['in-progress']}\n`
      csv += `Completed,${data.summary.statuses.completed}\n`
      csv += `Cancelled,${data.summary.statuses.cancelled}\n`
      csv += `Total Revenue,${data.summary.totalRevenue}\n\n\n`
    }

    if (selectedItems.has('agents')) {
      csv += 'Agent Assignments\nAgent,Order Count,Orders\n'
      Object.values(data.agentAssignments).forEach((agent: any) => {
        csv += `"${agent.name}",${agent.orderCount},"${agent.orders.join(', ')}"\n`
      })
    }

    downloadFile(csv, `orders-export-${Date.now()}.csv`, 'text/csv')
  }

  const downloadFile = (content: string, filename: string, type: string) => {
    const element = document.createElement('a')
    element.setAttribute('href', `data:${type};charset=utf-8,${encodeURIComponent(content)}`)
    element.setAttribute('download', filename)
    element.style.display = 'none'
    document.body.appendChild(element)
    element.click()
    document.body.removeChild(element)
  }

  useEffect(() => {
    if (exportFormat === 'sql') {
      setSelectedItems(new Set(['orders']))
    }
  }, [exportFormat])

  const completedCount = orders.filter((o) =>
    ['completed', 'delivered'].includes(o.status?.toLowerCase())
  ).length
  const inProgressCount = orders.filter((o) => o.status?.toLowerCase() === 'in-progress').length
  const totalRevenue = orders.reduce(
    (sum, o) => sum + Number(o.serviceCharge || 0) + Number(o.additionalCharge || 0),
    0
  )

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-primary">Profile & Settings</h2>
        <p className="text-sm text-muted-foreground mt-0.5">
          Update your profile, change your password, and manage cloud sync & local backups
        </p>
      </div>

      {/* Profile & Security */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="border-slate-200/80 shadow-xs">
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <User className="size-4 text-primary" />
                Profile Details
              </CardTitle>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${roleMeta.badgeClass}`}
              >
                <Shield className="size-3" />
                {roleMeta.label}
              </span>
            </div>
            <CardDescription>{roleMeta.description}</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleProfileSave} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="profile-name">Full Name</Label>
                <Input
                  id="profile-name"
                  required
                  minLength={2}
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  placeholder="Your full name"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="profile-email">Email Address</Label>
                <Input
                  id="profile-email"
                  type="email"
                  required
                  value={profileEmail}
                  onChange={(e) => setProfileEmail(e.target.value)}
                  placeholder="you@mldlogistics.com"
                />
              </div>
              <Button type="submit" disabled={savingProfile || !isOnline}>
                {savingProfile ? 'Saving…' : 'Save Profile'}
              </Button>
              {!isOnline && (
                <p className="text-xs text-amber-700">Connect online to save profile changes.</p>
              )}
            </form>
          </CardContent>
        </Card>

        <Card className="border-slate-200/80 shadow-xs">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <KeyRound className="size-4 text-primary" />
              Change Password
            </CardTitle>
            <CardDescription>
              Use at least 8 characters. Other active sessions will be signed out.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handlePasswordSave} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="current-password">Current Password</Label>
                <Input
                  id="current-password"
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="••••••••"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="new-password">New Password</Label>
                <Input
                  id="new-password"
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="At least 8 characters"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="confirm-password">Confirm New Password</Label>
                <Input
                  id="confirm-password"
                  type="password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repeat new password"
                />
              </div>
              <Button type="submit" disabled={savingPassword || !isOnline}>
                {savingPassword ? 'Updating…' : 'Update Password'}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      {/* Database Statistics */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard title="Total Orders" value={orders.length.toLocaleString()} icon={Package} />
        <MetricCard
          title="Completed"
          value={completedCount.toLocaleString()}
          icon={CheckCircle2}
          variant="success"
        />
        <MetricCard
          title="In Progress"
          value={inProgressCount.toLocaleString()}
          icon={Clock}
          variant="warning"
        />
        <MetricCard
          title="Total Revenue"
          value={`₦${totalRevenue.toLocaleString()}`}
          icon={DollarSign}
        />
      </div>

      {/* Cloud Sync & Connection */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-base">MLD Logistics Cloud Sync</CardTitle>
            <CardDescription>
              Automatically syncs your local data with the MLD Logistics cloud across devices
            </CardDescription>
          </div>
          <div className="flex items-center gap-2.5">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                isOnline
                  ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                  : 'bg-amber-50 text-amber-800 ring-1 ring-amber-200'
              }`}
            >
              {isOnline ? <Cloud className="size-3.5" /> : <CloudOff className="size-3.5" />}
              {isOnline ? 'Connected' : 'Offline Mode'}
            </span>
            <Button size="sm" onClick={() => syncNow(false)} disabled={syncing}>
              <RefreshCw className={`size-4 ${syncing ? 'animate-spin' : ''}`} />
              {syncing ? 'Syncing…' : 'Sync Now'}
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50/90 px-4 py-3 text-xs text-muted-foreground">
            <span>
              Signed in as <strong className="text-primary">{session.user?.email}</strong>
            </span>
            <span>
              Last synced:{' '}
              <strong className="text-primary">
                {session.lastSyncedAt
                  ? dayjs(session.lastSyncedAt).format('MMM D, YYYY · h:mm A')
                  : 'Not synced yet'}
              </strong>
            </span>
          </div>
        </CardContent>
      </Card>

      {/* Export Section */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Database Export</CardTitle>
          <CardDescription>Choose datasets and format to export locally</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-primary">Select Datasets</h3>
            <div className="grid gap-3 md:grid-cols-3">
              {EXPORT_OPTIONS.map((option) => {
                const checked = selectedItems.has(option.id)
                return (
                  <label
                    key={option.id}
                    htmlFor={option.id}
                    className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-all ${
                      checked
                        ? 'border-primary bg-primary/[0.04]'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <Checkbox
                      id={option.id}
                      checked={checked}
                      onCheckedChange={() => toggleItem(option.id)}
                      className="mt-0.5"
                    />
                    <div>
                      <p className="text-sm font-medium text-primary">{option.label}</p>
                      <p className="text-xs text-muted-foreground">{option.description}</p>
                    </div>
                  </label>
                )
              })}
            </div>
          </div>

          <div className="space-y-3 border-t border-slate-100 pt-5">
            <h3 className="text-sm font-semibold text-primary">Export Format</h3>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {EXPORT_FORMATS.map((format) => {
                const Icon = format.icon
                const active = exportFormat === format.id
                return (
                  <label
                    key={format.id}
                    className={`flex cursor-pointer flex-col gap-1 rounded-xl border p-4 transition-all ${
                      active
                        ? 'border-[#032C4C] bg-[#032C4C] text-white shadow-sm'
                        : 'border-slate-200 bg-white hover:border-primary/30 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="radio"
                      name="format"
                      value={format.id}
                      checked={active}
                      onChange={() => setExportFormat(format.id)}
                      className="hidden"
                    />
                    <Icon className={`size-4 ${active ? 'text-accent' : 'text-primary'}`} />
                    <span className="mt-1 text-sm font-semibold">{format.label}</span>
                    <span className={`text-xs ${active ? 'text-white/75' : 'text-muted-foreground'}`}>
                      {format.description}
                    </span>
                  </label>
                )
              })}
            </div>
          </div>

          <div className="flex justify-end border-t border-slate-100 pt-5">
            <Button
              onClick={handleExport}
              disabled={isExporting || selectedItems.size === 0}
              className="gap-2"
            >
              <Download className="size-4" />
              {isExporting ? 'Exporting...' : 'Export Data'}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Import Section */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Database Restore / Import</CardTitle>
          <CardDescription>Restore a previously exported SQLite database (.sql or .db)</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50/70 p-4">
            <AlertTriangle className="size-5 shrink-0 text-rose-600 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-rose-800">Destructive Action</p>
              <p className="text-xs text-rose-700/90 mt-0.5">
                Importing a database file will overwrite your current local data. Create a backup
                first if you want to preserve existing records.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <input
              type="file"
              accept=".sql,.db"
              className="hidden"
              id="db-import"
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) handleDatabaseImport(file)
              }}
            />
            <Label
              htmlFor="db-import"
              className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-primary/25 bg-primary/[0.04] px-4 py-2.5 text-sm font-medium text-primary transition-colors hover:bg-primary/[0.08]"
            >
              <Upload className="size-4 text-primary" />
              Choose Database File (.sql / .db)
            </Label>

            {isImporting && (
              <span className="text-sm font-medium text-muted-foreground">
                Importing database…
              </span>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
