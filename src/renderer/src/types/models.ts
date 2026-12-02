import type {
  agents,
  clients,
  deliveryOrders,
  inventory,
  products,
  vendors,
  warehouses
} from '@db/schema'

export type WarehouseModel = Omit<typeof warehouses.$inferSelect, 'capacity'> & {
  capacity: number | string
}

export type ProductModel = typeof products.$inferSelect

export type InventoryModel = typeof inventory.$inferSelect

export type VendorModel = typeof vendors.$inferSelect

export interface VendorCreateInput {
  companyName: string
  contactName?: string
  phone?: string
  email?: string
  address?: string
  status?: string
  [key: string]: any
}

export interface VendorUpdateInput {
  companyName?: string
  contactName?: string
  phone?: string
  email?: string
  address?: string
  status?: string
  [key: string]: any
}

export type ClientModel = typeof clients.$inferSelect

export type AgentModel = typeof agents.$inferSelect

export type DeliveryOrderModel = Omit<
  typeof deliveryOrders.$inferSelect,
  'collectPayment'
> & {
  productId?: string | null
  quantity?: number
  cost?: number
  collectPayment: number | boolean
  [key: string]: any
}

export interface VendorWithRelations extends VendorModel {
  deliveryOrders?: DeliveryOrderModel[]
  orders?: DeliveryOrderModel[]
  products: ProductModel[]
  inventory: InventoryModel[]
  warehouses: WarehouseModel[]
}

export interface ClientWithOrders extends ClientModel {
  deliveryOrders: DeliveryOrderModel[]
}

export interface DeliveryOrderWithRelations extends DeliveryOrderModel {
  vendor?: VendorModel | null
  client?: ClientModel | null
  product?: ProductModel | null
  agent?: AgentModel | null
  remittance?: any
}

export interface AgentWithRelations extends AgentModel {
  deliveryOrders: DeliveryOrderModel[]
  warehouse?: WarehouseModel | null
}

export interface UpdateInfo {
  version: string
  date?: string
  body?: string
}
