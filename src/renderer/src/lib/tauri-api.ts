import { invoke } from '@tauri-apps/api/core'
import { check, type Update } from '@tauri-apps/plugin-updater'
import { relaunch } from '@tauri-apps/plugin-process'
import type { UpdateInfo } from '@renderer/types/models'

type Listener<T = void> = (payload: T) => void

let pendingUpdate: Update | null = null
const statusListeners = new Set<Listener<string>>()
const availableListeners = new Set<Listener<UpdateInfo>>()
const progressListeners = new Set<Listener<number>>()
const downloadedListeners = new Set<Listener<void>>()
const errorListeners = new Set<Listener<string>>()
const mutationListeners = new Set<Listener<void>>()

export function subscribeLocalMutations(callback: Listener<void>) {
  mutationListeners.add(callback)
  return () => {
    mutationListeners.delete(callback)
  }
}

function emitLocalMutation() {
  mutationListeners.forEach((cb) => {
    try {
      cb()
    } catch {
      // ignore listener errors
    }
  })
}

function withAutoSync<T>(promise: Promise<T>): Promise<T> {
  return promise.then((res: any) => {
    if (res?.success !== false && !res?.error) {
      emitLocalMutation()
    }
    return res
  })
}

export const tauriApi = {
  // -----------------------------
  // USER AUTH
  // -----------------------------
  createUser: (email: string, password: string) =>
    invoke<any>('users_create', { email, password }),

  loginUser: (email: string, password: string) =>
    invoke<any>('users_login', { email, password }),

  getUsers: () => invoke<any>('users_list'),

  // -----------------------------
  // ONLINE / OFFLINE AUTH & CLOUD SYNC
  // -----------------------------
  getAuthSession: () => invoke<any>('auth_get_session'),
  checkServerConnection: () => invoke<any>('auth_check_connection'),
  authLogin: (email: string, password: string) =>
    invoke<any>('auth_login', { email, password }),
  authLogout: () => invoke<any>('auth_logout'),
  updateProfile: (data: {
    name?: string
    email?: string
    currentPassword?: string
    newPassword?: string
  }) => invoke<any>('auth_update_profile', { data }),
  syncNow: () => invoke<any>('sync_now'),

  // -----------------------------
  // REMOTE USER MANAGEMENT & ACTIVITY LOGS
  // -----------------------------
  listRemoteUsers: () => invoke<any>('remote_users_list'),
  createRemoteUser: (data: {
    name: string
    email: string
    password: string
    role: 'admin' | 'manager' | 'staff'
  }) => invoke<any>('remote_users_create', { data }),
  updateRemoteUser: (
    id: string,
    data: {
      name?: string
      role?: 'admin' | 'manager' | 'staff'
      status?: 'active' | 'disabled'
      password?: string
    }
  ) => invoke<any>('remote_users_update', { id, data }),
  deleteRemoteUser: (id: string) => invoke<any>('remote_users_delete', { id }),
  listWebData: (dataType: 'shipments' | 'inquiries' | 'subscribers') =>
    invoke<any>('web_data_list', { dataType }),
  listActivityLogs: (params?: {
    source?: string
    query?: string
    limit?: number
  }) =>
    invoke<any>('activity_list', {
      source: params?.source ?? null,
      query: params?.query ?? null,
      limit: params?.limit ?? 100
    }),
  recordActivityLog: (data: {
    action: string
    entityType: string
    entityId?: string | null
    details?: string | null
  }) =>
    withAutoSync(
      invoke<any>('activity_record', {
        action: data.action,
        entityType: data.entityType,
        entityId: data.entityId ?? null,
        details: data.details ?? null
      })
    ),

  // -----------------------------
  // WAREHOUSE
  // -----------------------------
  listWarehouses: () => invoke<any>('warehouses_list'),
  listWarehouseProducts: (warehouseId: string) =>
    invoke<any>('warehouse_list_products', { warehouseId }),
  createWarehouse: (data: {
    name: string
    location: string
    capacity: string | number
    description?: string
  }) => withAutoSync(invoke<any>('warehouses_create', { data })),
  updateWarehouse: (id: string, data: any) =>
    withAutoSync(invoke<any>('warehouses_update', { id, data })),
  deleteWarehouse: (id: string) => withAutoSync(invoke<any>('warehouses_delete', { id })),
  getWarehouse: (id: string) => invoke<any>('warehouses_get', { id }),
  transferStock: (payload: any) =>
    withAutoSync(invoke<any>('warehouse_transfer_stock', { payload })),

  // -----------------------------
  // AGENTS
  // -----------------------------
  listAgents: () => invoke<any>('agents_list'),
  createAgent: (data: {
    fullName: string
    email: string
    phone: string
    warehouseId: string
    status?: string
  }) => withAutoSync(invoke<any>('agents_create', { data })),
  updateAgent: (id: string, data: any) =>
    withAutoSync(invoke<any>('agents_update', { id, data })),
  deleteAgent: (id: string) => withAutoSync(invoke<any>('agents_delete', { id })),
  getAgent: (id: string) => invoke<any>('agents_get', { id }),

  // -----------------------------
  // CLIENTS (FINAL CUSTOMERS)
  // -----------------------------
  listClients: () => invoke<any>('clients_list'),
  getClientStats: () => invoke<any>('clients_stats'),
  createClient: (data: {
    fullName: string
    phone: string
    email?: string
    address?: string
  }) => withAutoSync(invoke<any>('clients_create', { data })),
  updateClient: (id: string, data: any) =>
    withAutoSync(invoke<any>('clients_update', { id, data })),
  deleteClient: (id: string) => withAutoSync(invoke<any>('clients_delete', { id })),
  getClient: (id: string) => invoke<any>('clients_get', { id }),

  // -----------------------------
  // VENDORS
  // -----------------------------
  listVendors: () => invoke<any>('vendors_list'),
  getVendorSummary: (vendorId: string) =>
    invoke<any>('vendors_summary', { vendorId }),
  getVendorStats: () => invoke<any>('stats_vendor_performance'),
  createVendor: (data: {
    companyName: string
    contactName?: string
    phone?: string
    email?: string
    address?: string
  }) => withAutoSync(invoke<any>('vendors_create', { data })),
  updateVendor: (id: string, data: any) =>
    withAutoSync(invoke<any>('vendors_update', { id, data })),
  deleteVendor: (id: string) => withAutoSync(invoke<any>('vendors_delete', { id })),
  getVendor: (id: string) => invoke<any>('vendors_get', { id }),
  addVendorToWarehouse: (vendorId: string, warehouseId: string) =>
    withAutoSync(invoke<any>('vendor_warehouse_add', { vendorId, warehouseId })),
  removeVendorFromWarehouse: (vendorId: string, warehouseId: string) =>
    withAutoSync(invoke<any>('vendor_warehouse_remove', { vendorId, warehouseId })),

  // -----------------------------
  // PRODUCTS
  // -----------------------------
  listProducts: () => invoke<any>('products_list'),
  createProduct: (data: {
    vendorId: string
    name: string
    price: number
    sku?: string
    description?: string
  }) => withAutoSync(invoke<any>('products_create', { data })),
  updateProduct: (id: string, data: any) =>
    withAutoSync(invoke<any>('products_update', { id, data })),
  deleteProduct: (id: string) => withAutoSync(invoke<any>('products_delete', { id })),
  getProduct: (id: string) => invoke<any>('products_get', { id }),

  // -----------------------------
  // DATABASE IMPORT / EXPORT
  // -----------------------------
  importDatabase: (name: string, buffer: number[] | Uint8Array) =>
    withAutoSync(
      invoke<any>('db_import', {
        name,
        buffer: Array.isArray(buffer) ? buffer : Array.from(buffer)
      })
    ),
  exportCSV: (tableName: string) => invoke<any>('export_csv', { tableName }),
  exportExcel: (tableName: string) => invoke<any>('export_excel', { tableName }),
  exportSQL: () => invoke<any>('export_sql'),

  // -----------------------------
  // INVENTORY
  // -----------------------------
  listInventory: (filters?: any) =>
    invoke<any>('inventory_list', { filters: filters ?? null }),
  createInventory: (data: {
    vendorId: string
    warehouseId: string
    productId: string
    quantity: number
  }) =>
    withAutoSync(
      invoke<any>('inventory_set', {
        vendorId: data.vendorId,
        warehouseId: data.warehouseId,
        productId: data.productId,
        quantity: Number(data.quantity)
      })
    ),
  updateInventoryQuanity: (data: { inventoryId: string; quantity: number }) =>
    withAutoSync(
      invoke<any>('inventory_update_quantity', {
        inventoryId: data.inventoryId,
        quantity: Number(data.quantity)
      })
    ),
  updateInventory: (id: string, quantity: number) =>
    withAutoSync(
      invoke<any>('inventory_update_quantity', {
        inventoryId: id,
        quantity: Number(quantity)
      })
    ),
  deleteInventory: (id: string) => withAutoSync(invoke<any>('inventory_delete', { id })),
  getInventory: (id: string) => invoke<any>('inventory_get', { id }),

  // -----------------------------
  // DELIVERY ORDERS
  // -----------------------------
  listDeliveryOrders: () => invoke<any>('orders_list'),
  createDeliveryOrder: (data: any) =>
    withAutoSync(invoke<any>('orders_create', { data })),
  createClientDeliveryOrder: (data: any) =>
    withAutoSync(invoke<any>('orders_client_create', { data })),
  updateDeliveryOrder: (id: string, data: any) =>
    withAutoSync(invoke<any>('orders_update', { id, data })),
  assignAgent: (orderId: string, agentId: string | null) =>
    withAutoSync(invoke<any>('orders_assign_agent', { orderId, agentId })),
  updateDeliveryStatus: (orderId: string, status: string) =>
    withAutoSync(invoke<any>('orders_update_status', { orderId, status })),
  deleteDeliveryOrder: (id: string) => withAutoSync(invoke<any>('orders_delete', { id })),
  getDeliveryOrder: (id: string) => invoke<any>('orders_get', { id }),

  // -----------------------------
  // REMITTANCES
  // -----------------------------
  listRemittances: () => invoke<any>('remittances_list'),
  createRemittance: (payload: any) =>
    withAutoSync(invoke<any>('remittances_create', { payload })),
  addRemittancePayment: (payload: {
    remittanceId: string
    vendorId?: string
    amount: number
    method?: string
    reference?: string
    notes?: string
  }) => withAutoSync(invoke<any>('remittances_add_payment', { payload })),
  getRemittance: (id: string) => invoke<any>('remittances_get', { id }),
  getRemittanceMetrics: () => invoke<any>('remittances_metrics'),

  // -----------------------------
  // ACCOUNTING
  // -----------------------------
  getIncomeRecords: (_period?: 'daily' | 'weekly' | 'monthly') =>
    invoke<any>('accounting_income'),
  getExpenseRecords: (_period?: 'daily' | 'weekly' | 'monthly') =>
    invoke<any>('accounting_expenses'),
  getAccountingSummary: (_period?: 'daily' | 'weekly' | 'monthly') =>
    invoke<any>('accounting_summary'),
  createExpense: (data: {
    type: string
    description?: string
    amount: number
  }) => withAutoSync(invoke<any>('accounting_create_expense', { data })),

  // -----------------------------
  // DASHBOARD
  // -----------------------------
  getDashboardMetrics: () => invoke<any>('dashboard_metrics'),
  getDashboardShipmentAnalytics: () =>
    invoke<any>('dashboard_shipments_analytics'),
  getDashboardOrdersByLocation: () =>
    invoke<any>('dashboard_orders_by_location'),
  getDashboardRecentEntities: (limit?: number) =>
    invoke<any>('dashboard_recent_entities', { limit: limit ?? 5 }),

  // -----------------------------
  // TAURI UPDATER
  // -----------------------------
  checkForUpdate: async () => {
    try {
      statusListeners.forEach((cb) => cb('Checking for update...'))
      const update = await check()
      if (update) {
        pendingUpdate = update
        availableListeners.forEach((cb) =>
          cb({
            version: update.version,
            date: update.date,
            body: update.body
          })
        )
      } else {
        statusListeners.forEach((cb) => cb('App is up to date.'))
      }
    } catch (err: any) {
      errorListeners.forEach((cb) =>
        cb(err?.message || String(err || 'Failed to check for updates'))
      )
    }
  },

  startDownload: async () => {
    if (!pendingUpdate) return
    try {
      let downloaded = 0
      let contentLength = 0
      await pendingUpdate.downloadAndInstall((event) => {
        if (event.event === 'Started') {
          contentLength = event.data.contentLength ?? 0
        } else if (event.event === 'Progress') {
          downloaded += event.data.chunkLength
          if (contentLength > 0) {
            progressListeners.forEach((cb) =>
              cb((downloaded / contentLength) * 100)
            )
          }
        } else if (event.event === 'Finished') {
          progressListeners.forEach((cb) => cb(100))
        }
      })
      downloadedListeners.forEach((cb) => cb())
    } catch (err: any) {
      errorListeners.forEach((cb) =>
        cb(err?.message || String(err || 'Download failed'))
      )
    }
  },

  quitAndInstall: async () => {
    await relaunch()
  },

  onUpdateStatus: (callback: Listener<string>) => {
    statusListeners.add(callback)
  },
  onUpdateAvailable: (callback: Listener<UpdateInfo>) => {
    availableListeners.add(callback)
  },
  onUpdateProgress: (callback: Listener<number>) => {
    progressListeners.add(callback)
  },
  onUpdateDownloaded: (callback: Listener<void>) => {
    downloadedListeners.add(callback)
  },
  onUpdateError: (callback: Listener<string>) => {
    errorListeners.add(callback)
  }
}

if (typeof window !== 'undefined') {
  window.api = tauriApi
}
