export const ROLES = ['admin', 'manager', 'staff'] as const
export type Role = (typeof ROLES)[number]

export const PERMISSIONS = [
  'dashboard:view',
  'operations:view',
  'subscribers:view',
  'finance:view',
  'activity:view',
  'users:view',
  'users:manage',
  'settings:view'
] as const

export type Permission = (typeof PERMISSIONS)[number]

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  admin: PERMISSIONS,
  manager: [
    'dashboard:view',
    'operations:view',
    'subscribers:view',
    'finance:view',
    'activity:view',
    'settings:view'
  ],
  staff: ['dashboard:view', 'operations:view', 'settings:view']
}

export const ROLE_META: Record<
  Role,
  {
    label: string
    description: string
    badgeClass: string
    sidebarBadgeClass: string
  }
> = {
  admin: {
    label: 'Admin',
    description: 'Full access to operations, finance, audit logs, and user management.',
    badgeClass: 'bg-[#032C4C]/10 text-[#032C4C]',
    sidebarBadgeClass: 'bg-accent/20 text-accent'
  },
  manager: {
    label: 'Manager',
    description: 'Operations oversight, remittance, accounting, and activity logs.',
    badgeClass: 'bg-sky-50 text-sky-800',
    sidebarBadgeClass: 'bg-sky-400/20 text-sky-200'
  },
  staff: {
    label: 'Staff',
    description: 'Day-to-day operations: orders, inventory, warehouses, agents, and clients.',
    badgeClass: 'bg-slate-100 text-slate-700',
    sidebarBadgeClass: 'bg-white/10 text-white/80'
  }
}

export function normalizeRole(role: string | null | undefined): Role {
  if (role === 'admin' || role === 'manager' || role === 'staff') {
    return role
  }
  return 'staff'
}

export function hasPermission(role: string | null | undefined, permission: Permission): boolean {
  return ROLE_PERMISSIONS[normalizeRole(role)].includes(permission)
}
