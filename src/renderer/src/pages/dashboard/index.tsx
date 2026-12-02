import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Calculator, Package, PackageOpen, Shield, Truck, Users, Warehouse } from 'lucide-react'
import { toast } from 'react-toastify'

import MetricCard from '@renderer/components/metric-card'
import { Button } from '@renderer/components/ui/button'
import { ShipmentsAnalytics } from '@renderer/components/dashboard/ShipmentsAnalytics'
import { TrafficByLocation } from '@renderer/components/dashboard/TrafficByLocation'
import { RecentAgentsTable } from '@renderer/components/dashboard/ReccentAgentsTable'
import { RecentWarehousesTable } from '@renderer/components/dashboard/RecentWarehouseTable'
import { useAuth } from '@renderer/context/auth-context'
import { hasPermission, ROLE_META } from '@renderer/lib/rbac'

export default function Dashboard() {
  const { session, role, syncVersion } = useAuth()
  const [metrics, setMetrics] = useState<any>()
  const roleMeta = ROLE_META[role]
  const canViewFinance = hasPermission(role, 'finance:view')

  const loadMetrics = useCallback(async () => {
    try {
      const list = await window.api.getDashboardMetrics()
      setMetrics(list.data)
    } catch (err) {
      console.error(err)
      toast.error('Failed to load dashboard metrics.')
    }
  }, [])

  useEffect(() => {
    loadMetrics()
  }, [loadMetrics, syncVersion])

  return (
    <div className="space-y-6">
      {/* Executive Hero Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#032C4C] via-[#063A61] to-[#0A4A78] px-6 py-6 text-white shadow-[0_8px_28px_rgba(3,44,76,0.16)]">
        <div className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full bg-accent/20 blur-3xl" />
        <div className="pointer-events-none absolute bottom-0 right-1/4 h-24 w-56 rounded-full bg-white/5 blur-2xl" />

        <div className="relative flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-accent ring-1 ring-white/15">
                Live Operations Overview
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider ring-1 ring-white/15 ${roleMeta.sidebarBadgeClass}`}
              >
                <Shield className="size-3" />
                {roleMeta.label}
              </span>
            </div>
            <h2 className="mt-2.5 text-2xl font-bold tracking-tight sm:text-3xl">
              Welcome back{session.user?.name ? `, ${session.user.name.split(' ')[0]}` : ' to MLD Logistics'}
            </h2>
            <p className="mt-1 text-sm text-white/75">{roleMeta.description}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              asChild
              className="bg-accent text-[#032C4C] hover:bg-accent/90 font-semibold shadow-sm"
            >
              <Link to="/orders">
                <PackageOpen className="size-4" />
                Manage Orders
              </Link>
            </Button>
            <Button
              asChild
              variant="outline"
              className="border-white/20 bg-white/10 text-white hover:bg-white/18 hover:text-white hover:border-white/30"
            >
              <Link to="/warehouses">
                Warehouses
                <ArrowRight className="size-4" />
              </Link>
            </Button>
            {canViewFinance && (
              <Button
                asChild
                variant="outline"
                className="border-white/20 bg-white/10 text-white hover:bg-white/18 hover:text-white hover:border-white/30"
              >
                <Link to="/accounting">
                  <Calculator className="size-4" />
                  Accounting
                </Link>
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* KPI Stat Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          icon={<Package size={20} />}
          title="Total Shipments"
          value={metrics?.totalShipments ?? 0}
          trend="2.9%"
          trendType="up"
          subtitle="this week"
          highlight
        />
        <MetricCard
          icon={<Truck size={20} />}
          title="Deliveries in Progress"
          value={metrics?.deliveriesInProgress ?? 0}
          trend="4.2%"
          trendType="up"
          subtitle="live tracking"
        />
        <MetricCard
          icon={<Users size={20} />}
          title="Active Agents"
          value={metrics?.activeAgents ?? 0}
          trend="1.1%"
          trendType="up"
          subtitle="working today"
        />
        <MetricCard
          icon={<Warehouse size={20} />}
          title="Warehouses"
          value={metrics?.warehouses ?? 0}
          trend="Stable"
          trendType="up"
          subtitle="across regions"
        />
      </div>

      {/* Analytics Row */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <ShipmentsAnalytics key={`analytics-${syncVersion}`} />
        <TrafficByLocation key={`traffic-${syncVersion}`} />
      </div>

      {/* Recent Activity Row */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <RecentAgentsTable key={`agents-${syncVersion}`} />
        <RecentWarehousesTable key={`warehouses-${syncVersion}`} />
      </div>
    </div>
  )
}
