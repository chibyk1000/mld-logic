import * as React from 'react'
import {
  Activity,
  Calculator,
  Cog,
  DollarSign,
  Inbox,
  LayoutDashboard,
  Mail,
  Package,
  PackageOpen,
  ShieldCheck,
  StoreIcon,
  UserCheck,
  Users,
  UserSquare,
  type LucideIcon
} from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '@renderer/context/auth-context'
import { hasPermission, ROLE_META, type Permission } from '@renderer/lib/rbac'

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail
} from '@renderer/components/ui/sidebar'
import { cn } from '@renderer/lib/utils'
import Logo from '../assets/logo-no-bg.png'

interface NavItem {
  title: string
  url: string
  icon: LucideIcon
  matchPrefix?: string
  permission: Permission
}

interface NavGroup {
  label: string
  items: NavItem[]
}

const navGroups: NavGroup[] = [
  {
    label: 'Overview',
    items: [
      {
        title: 'Dashboard',
        url: '/',
        icon: LayoutDashboard,
        permission: 'dashboard:view'
      }
    ]
  },
  {
    label: 'Website',
    items: [
      { title: 'Shipments', url: '/shipments', icon: Package, permission: 'operations:view' },
      { title: 'Inquiries', url: '/inquiries', icon: Inbox, permission: 'operations:view' },
      { title: 'Subscribers', url: '/subscribers', icon: Mail, permission: 'subscribers:view' }
    ]
  },
  {
    label: 'Operations',
    items: [
      { title: 'Warehouses', url: '/warehouses', icon: StoreIcon, permission: 'operations:view' },
      { title: 'Agents', url: '/agents', icon: UserCheck, permission: 'operations:view' },
      { title: 'Inventory', url: '/inventory', icon: Package, permission: 'operations:view' },
      { title: 'Orders', url: '/orders', icon: PackageOpen, permission: 'operations:view' },
      {
        title: 'VIP Clients',
        url: '/vip-clients',
        icon: Users,
        matchPrefix: '/vendor/',
        permission: 'operations:view'
      },
      {
        title: 'Regular Clients',
        url: '/regular-clients',
        icon: UserSquare,
        permission: 'operations:view'
      }
    ]
  },
  {
    label: 'Finance & System',
    items: [
      { title: 'Remittance', url: '/remittance', icon: DollarSign, permission: 'finance:view' },
      { title: 'Accounting', url: '/accounting', icon: Calculator, permission: 'finance:view' },
      { title: 'Users', url: '/users', icon: ShieldCheck, permission: 'users:view' },
      { title: 'Activity Logs', url: '/activity', icon: Activity, permission: 'activity:view' },
      { title: 'Settings', url: '/settings', icon: Cog, permission: 'settings:view' }
    ]
  }
]

function NavSection({ group }: { group: NavGroup }) {
  const { pathname } = useLocation()

  return (
    <SidebarGroup className="py-1.5">
      <SidebarGroupLabel className="px-3 text-[10px] font-semibold uppercase tracking-[0.12em] text-white/40">
        {group.label}
      </SidebarGroupLabel>
      <SidebarMenu className="gap-1">
        {group.items.map((item) => {
          const isActive =
            item.url === '/'
              ? pathname === '/'
              : pathname === item.url ||
                pathname.startsWith(item.url + '/') ||
                (item.matchPrefix ? pathname.startsWith(item.matchPrefix) : false)

          return (
            <SidebarMenuItem key={item.title}>
              <SidebarMenuButton
                asChild
                isActive={isActive}
                tooltip={item.title}
                className={cn(
                  'h-10 rounded-xl px-3 text-[13.5px] font-medium transition-all duration-150',
                  isActive
                    ? 'bg-accent text-[#032C4C] font-semibold shadow-sm hover:bg-accent/95 hover:text-[#032C4C]'
                    : 'text-white/75 hover:bg-white/[0.08] hover:text-white'
                )}
              >
                <Link to={item.url} className="flex items-center gap-3">
                  <item.icon
                    className={cn(
                      'size-[18px] shrink-0 transition-colors',
                      isActive ? 'text-[#032C4C]' : 'text-white/65'
                    )}
                  />
                  <span className="truncate">{item.title}</span>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          )
        })}
      </SidebarMenu>
    </SidebarGroup>
  )
}

export function AppSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  const { session, role, isOnline } = useAuth()
  const roleMeta = ROLE_META[role]
  const visibleGroups = navGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => hasPermission(role, item.permission))
    }))
    .filter((group) => group.items.length > 0)

  return (
    <Sidebar
      collapsible="icon"
      className="border-r border-white/[0.08]"
      {...props}
    >
      <SidebarHeader className="border-b border-white/[0.08] px-3 py-4">
        <Link to="/" className="flex items-center gap-3 px-1">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white p-1.5 shadow-sm ring-1 ring-white/20 sidebar-logo transition-all">
            <img
              src={Logo}
              alt="MLD Logistics"
              className="h-full w-full object-contain"
            />
          </div>
          <div className="sidebar-brand-text flex flex-col overflow-hidden">
            <span className="truncate text-sm font-bold tracking-tight text-white">
              MLD Logistics
            </span>
            <span className="truncate text-[11px] font-medium text-accent/90">
              Operations Suite
            </span>
          </div>
        </Link>
      </SidebarHeader>

      <SidebarContent className="px-1.5 py-2">
        {visibleGroups.map((group) => (
          <NavSection key={group.label} group={group} />
        ))}
      </SidebarContent>

      <SidebarFooter className="border-t border-white/[0.08] p-3">
        <div className="sidebar-brand-text space-y-1.5 rounded-xl bg-white/[0.06] px-3 py-2.5 text-[11px] text-white/75">
          {session.user && (
            <div className="flex items-center justify-between gap-2">
              <div className="truncate font-semibold text-white">
                {session.user.name || session.user.email}
              </div>
              <span
                className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${roleMeta.sidebarBadgeClass}`}
              >
                {roleMeta.label}
              </span>
            </div>
          )}
          <div className="flex items-center justify-between text-white/60">
            <span className="flex items-center gap-1.5">
              <span
                className={`h-2 w-2 rounded-full ${
                  isOnline
                    ? 'bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.7)]'
                    : 'bg-amber-400 shadow-[0_0_6px_rgba(251,191,36,0.7)]'
                }`}
              />
              {isOnline ? 'Online · Cloud' : 'Offline Mode'}
            </span>
            <span className="font-mono text-white/45">v1.0.0</span>
          </div>
        </div>
      </SidebarFooter>

      <SidebarRail />
    </Sidebar>
  )
}
