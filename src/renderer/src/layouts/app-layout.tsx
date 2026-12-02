import { Outlet, useLocation } from 'react-router-dom'
import dayjs from 'dayjs'
import { Calendar, Cloud, CloudOff, LogOut, RefreshCw } from 'lucide-react'

import { AppSidebar } from '@renderer/components/app-sidebar'
import { SidebarInset, SidebarProvider, SidebarTrigger } from '@renderer/components/ui/sidebar'
import { UpdateManager } from '@renderer/components/update-manager'
import { Button } from '@renderer/components/ui/button'
import { useAuth } from '@renderer/context/auth-context'

const routeMeta: Record<string, { title: string; subtitle: string }> = {
  '/': {
    title: 'Dashboard',
    subtitle: 'Overview of shipments, agents & warehouses'
  },
  '/shipments': {
    title: 'Website Shipments',
    subtitle: 'Public tracking shipments synced from the web portal'
  },
  '/inquiries': {
    title: 'Website Inquiries',
    subtitle: 'Quote requests, pickup bookings & contact messages'
  },
  '/subscribers': {
    title: 'Subscribers',
    subtitle: 'Newsletter subscribers from the website'
  },
  '/warehouses': {
    title: 'Warehouses',
    subtitle: 'Manage facilities, capacity & stock transfers'
  },
  '/agents': {
    title: 'Agents',
    subtitle: 'Delivery personnel & performance tracking'
  },
  '/inventory': {
    title: 'Inventory',
    subtitle: 'Real-time stock levels across warehouses'
  },
  '/orders': {
    title: 'Orders',
    subtitle: 'Track, assign & manage delivery requests'
  },
  '/remittance': {
    title: 'Remittance',
    subtitle: 'Vendor payouts & collection ledger'
  },
  '/vip-clients': {
    title: 'VIP Clients',
    subtitle: 'E-commerce vendor partners & storefronts'
  },
  '/regular-clients': {
    title: 'Regular Clients',
    subtitle: 'Direct customers & delivery history'
  },
  '/accounting': {
    title: 'Accounting',
    subtitle: 'Revenue, expenses & cash-basis profit'
  },
  '/users': {
    title: 'User Management',
    subtitle: 'Staff accounts, roles & access control'
  },
  '/activity': {
    title: 'Activity Logs',
    subtitle: 'Audit trail across Web, Desktop & Mobile'
  },
  '/settings': {
    title: 'Settings',
    subtitle: 'Cloud sync, database exports & system preferences'
  }
}

export default function AppLayout() {
  const { pathname } = useLocation()
  const { session, isOnline, syncing, syncNow, logout } = useAuth()

  const meta = pathname.startsWith('/vendor/')
    ? { title: 'Vendor Profile', subtitle: 'Products, orders & remittance breakdown' }
    : routeMeta[pathname] ?? { title: 'MLD Logistics', subtitle: 'Operations Suite' }

  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset className="bg-background min-h-screen">
        <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-slate-200/80 bg-white/85 px-6 backdrop-blur-md">
          <div className="flex items-center gap-3 min-w-0">
            <SidebarTrigger className="text-slate-600 hover:bg-primary/[0.06] hover:text-primary" />
            <div className="h-5 w-px bg-slate-200" />
            <div className="min-w-0">
              <h1 className="truncate text-[15px] font-semibold tracking-tight text-primary leading-tight">
                {meta.title}
              </h1>
              <p className="hidden sm:block truncate text-[11.5px] text-muted-foreground leading-tight mt-0.5">
                {meta.subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Cloud Sync Status & Manual Sync Button */}
            <Button
              variant="outline"
              size="sm"
              onClick={() => syncNow(false)}
              disabled={syncing}
              title={
                session.lastSyncedAt
                  ? `Last synced: ${dayjs(session.lastSyncedAt).format('MMM D, h:mm A')}`
                  : 'Click to sync with MLD Logistics cloud'
              }
              className={`h-8 gap-1.5 rounded-lg text-xs font-medium ${
                isOnline
                  ? 'border-emerald-200 bg-emerald-50/70 text-emerald-700 hover:bg-emerald-100/70 hover:text-emerald-800'
                  : 'border-amber-200 bg-amber-50/70 text-amber-800 hover:bg-amber-100/70'
              }`}
            >
              {syncing ? (
                <RefreshCw className="size-3.5 animate-spin" />
              ) : isOnline ? (
                <Cloud className="size-3.5" />
              ) : (
                <CloudOff className="size-3.5" />
              )}
              <span className="hidden sm:inline">
                {syncing ? 'Syncing…' : isOnline ? 'Cloud Sync' : 'Offline'}
              </span>
            </Button>

            <div className="hidden xl:flex items-center gap-1.5 rounded-lg border border-slate-200/80 bg-slate-50/80 px-3 py-1.5 text-xs font-medium text-slate-600">
              <Calendar className="size-3.5 text-primary/70" />
              <span>{dayjs().format('ddd, MMM D, YYYY')}</span>
            </div>

            <UpdateManager />

            <Button
              variant="ghost"
              size="icon-sm"
              onClick={logout}
              title={`Sign out (${session.user?.email || 'Admin'})`}
              className="text-slate-500 hover:bg-rose-50 hover:text-rose-600"
            >
              <LogOut className="size-4" />
            </Button>
          </div>
        </header>

        <main className="flex flex-1 flex-col p-6 lg:p-8 max-w-[1600px] w-full mx-auto">
          <Outlet />
        </main>
      </SidebarInset>
    </SidebarProvider>
  )
}
