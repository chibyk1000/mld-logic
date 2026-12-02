import { relations, sql } from 'drizzle-orm'
import {
  integer,
  real,
  sqliteTable,
  text,
  uniqueIndex
} from 'drizzle-orm/sqlite-core'

// =============================================================
// USERS
// =============================================================
export const users = sqliteTable('User', {
  id: text('id').primaryKey().notNull(),
  email: text('email').notNull().unique(),
  password: text('password').notNull(),
  createdAt: text('createdAt')
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text('updatedAt')
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`)
})

// =============================================================
// WAREHOUSES
// =============================================================
export const warehouses = sqliteTable('Warehouse', {
  id: text('id').primaryKey().notNull(),
  name: text('name').notNull(),
  location: text('location').notNull(),
  capacity: integer('capacity').notNull(),
  description: text('description'),
  items: integer('items').notNull().default(0),
  status: text('status').notNull().default('active'),
  createdAt: text('createdAt')
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text('updatedAt')
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`)
})

// =============================================================
// AGENTS
// =============================================================
export const agents = sqliteTable('Agent', {
  id: text('id').primaryKey().notNull(),
  fullName: text('fullName').notNull(),
  email: text('email').notNull().unique(),
  phone: text('phone').notNull(),
  status: text('status').notNull().default('active'),
  warehouseId: text('warehouseId')
    .notNull()
    .references(() => warehouses.id, {
      onDelete: 'cascade',
      onUpdate: 'cascade'
    }),
  createdAt: text('createdAt')
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text('updatedAt')
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`)
})

// =============================================================
// CLIENTS
// =============================================================
export const clients = sqliteTable('Client', {
  id: text('id').primaryKey().notNull(),
  fullName: text('fullName').notNull(),
  phone: text('phone').notNull(),
  email: text('email'),
  address: text('address'),
  createdAt: text('createdAt')
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text('updatedAt')
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`)
})

// =============================================================
// VENDORS
// =============================================================
export const vendors = sqliteTable('Vendor', {
  id: text('id').primaryKey().notNull(),
  companyName: text('companyName').notNull(),
  contactName: text('contactName'),
  phone: text('phone'),
  email: text('email').unique(),
  address: text('address'),
  status: text('status').notNull().default('active'),
  createdAt: text('createdAt')
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text('updatedAt')
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`)
})

export const vendorOnWarehouse = sqliteTable(
  'VendorOnWarehouse',
  {
    id: text('id').primaryKey().notNull(),
    vendorId: text('vendorId')
      .notNull()
      .references(() => vendors.id, {
        onDelete: 'cascade',
        onUpdate: 'cascade'
      }),
    warehouseId: text('warehouseId')
      .notNull()
      .references(() => warehouses.id, {
        onDelete: 'cascade',
        onUpdate: 'cascade'
      }),
    contractStart: text('contractStart'),
    contractEnd: text('contractEnd'),
    createdAt: text('createdAt')
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
    updatedAt: text('updatedAt')
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`)
  },
  (table) => [
    uniqueIndex('VendorOnWarehouse_vendorId_warehouseId_unique').on(
      table.vendorId,
      table.warehouseId
    )
  ]
)

// =============================================================
// PRODUCTS
// =============================================================
export const products = sqliteTable('Product', {
  id: text('id').primaryKey().notNull(),
  vendorId: text('vendorId')
    .notNull()
    .references(() => vendors.id, {
      onDelete: 'restrict',
      onUpdate: 'cascade'
    }),
  name: text('name').notNull(),
  description: text('description'),
  price: real('price').notNull(),
  sku: text('sku').unique(),
  createdAt: text('createdAt')
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text('updatedAt')
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`)
})

// =============================================================
// INVENTORY
// =============================================================
export const inventory = sqliteTable(
  'Inventory',
  {
    id: text('id').primaryKey().notNull(),
    vendorId: text('vendorId')
      .notNull()
      .references(() => vendors.id, {
        onDelete: 'restrict',
        onUpdate: 'cascade'
      }),
    warehouseId: text('warehouseId')
      .notNull()
      .references(() => warehouses.id, {
        onDelete: 'restrict',
        onUpdate: 'cascade'
      }),
    productId: text('productId')
      .notNull()
      .references(() => products.id, {
        onDelete: 'restrict',
        onUpdate: 'cascade'
      }),
    quantity: integer('quantity').notNull().default(0),
    createdAt: text('createdAt')
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
    updatedAt: text('updatedAt')
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`)
  },
  (table) => [
    uniqueIndex('Inventory_vendorId_warehouseId_productId_unique').on(
      table.vendorId,
      table.warehouseId,
      table.productId
    )
  ]
)

// =============================================================
// DELIVERY ORDERS
// =============================================================
export const deliveryOrders = sqliteTable('DeliveryOrder', {
  id: text('id').primaryKey().notNull(),
  vendorId: text('vendorId').references(() => vendors.id, {
    onDelete: 'set null',
    onUpdate: 'cascade'
  }),
  clientId: text('clientId').references(() => clients.id, {
    onDelete: 'cascade',
    onUpdate: 'cascade'
  }),
  agentId: text('agentId').references(() => agents.id, {
    onDelete: 'set null',
    onUpdate: 'cascade'
  }),
  warehouseId: text('warehouseId').references(() => warehouses.id, {
    onDelete: 'set null',
    onUpdate: 'cascade'
  }),
  serviceCharge: real('serviceCharge').notNull().default(0),
  amountReceived: real('amountReceived').notNull().default(0),
  pickupContactName: text('pickupContactName'),
  pickupContactPhone: text('pickupContactPhone'),
  pickupInstructions: text('pickupInstructions'),
  deliveryContactName: text('deliveryContactName'),
  deliveryContactPhone: text('deliveryContactPhone'),
  deliveryContactEmail: text('deliveryContactEmail'),
  deliveryInstructions: text('deliveryInstructions'),
  deliveryAddress: text('deliveryAddress'),
  collectPayment: integer('collectPayment').notNull().default(0),
  additionalCharge: real('additionalCharge').default(0),
  status: text('status').notNull().default('PENDING'),
  createdAt: text('createdAt')
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text('updatedAt')
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`)
})

export const deliveryOrderProducts = sqliteTable('DeliveryOrderProduct', {
  id: text('id').primaryKey().notNull(),
  orderId: text('orderId')
    .notNull()
    .references(() => deliveryOrders.id, { onDelete: 'cascade' }),
  productId: text('productId')
    .notNull()
    .references(() => products.id, { onDelete: 'cascade' }),
  quantity: integer('quantity').notNull().default(1)
})

// =============================================================
// REMITTANCE
// =============================================================
export const remittances = sqliteTable('Remittance', {
  id: text('id').primaryKey().notNull(),
  vendorId: text('vendorId').references(() => vendors.id, {
    onDelete: 'cascade',
    onUpdate: 'cascade'
  }),
  status: text('status').notNull().default('PENDING'),
  createdAt: text('createdAt')
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text('updatedAt')
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`)
})

export const remittanceOrders = sqliteTable('RemittanceOrder', {
  id: text('id').primaryKey().notNull(),
  remittanceId: text('remittanceId')
    .notNull()
    .references(() => remittances.id, {
      onDelete: 'cascade',
      onUpdate: 'cascade'
    }),
  orderId: text('orderId')
    .notNull()
    .references(() => deliveryOrders.id, {
      onDelete: 'cascade',
      onUpdate: 'cascade'
    }),
  amountCharged: real('amountCharged').notNull(),
  receivedAmount: real('receivedAmount').notNull().default(0),
  createdAt: text('createdAt')
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`)
})

export const remittancePayments = sqliteTable('RemittancePayment', {
  id: text('id').primaryKey().notNull(),
  vendorId: text('vendorId').references(() => vendors.id, {
    onDelete: 'cascade',
    onUpdate: 'cascade'
  }),
  remittanceId: text('remittanceId')
    .notNull()
    .references(() => remittances.id, {
      onDelete: 'cascade',
      onUpdate: 'cascade'
    }),
  amount: real('amount').notNull(),
  method: text('method'),
  reference: text('reference'),
  notes: text('notes'),
  createdAt: text('createdAt')
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`)
})

// =============================================================
// ACCOUNTING & STOCK LOGS
// =============================================================
export const expenses = sqliteTable('Expense', {
  id: text('id').primaryKey().notNull(),
  type: text('type').notNull(),
  description: text('description'),
  amount: real('amount').notNull(),
  createdAt: text('createdAt').default(sql`(datetime('now'))`)
})

export const stockTransferLogs = sqliteTable('StockTransferLog', {
  id: text('id').primaryKey().notNull(),
  productId: text('productId')
    .notNull()
    .references(() => products.id),
  fromWarehouseId: text('fromWarehouseId')
    .notNull()
    .references(() => warehouses.id),
  toWarehouseId: text('toWarehouseId')
    .notNull()
    .references(() => warehouses.id),
  quantity: integer('quantity').notNull(),
  note: text('note'),
  createdAt: text('createdAt')
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`)
})

// =============================================================
// SYNC & AUTH SESSION STATE (LOCAL)
// =============================================================
export const syncState = sqliteTable('SyncState', {
  key: text('key').primaryKey().notNull(),
  value: text('value').notNull(),
  updatedAt: text('updatedAt')
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`)
})

// =============================================================
// RELATIONS
// =============================================================
export const warehousesRelations = relations(warehouses, ({ many }) => ({
  agents: many(agents),
  inventories: many(inventory),
  vendors: many(vendorOnWarehouse),
  deliveryOrders: many(deliveryOrders)
}))

export const agentsRelations = relations(agents, ({ one, many }) => ({
  warehouse: one(warehouses, {
    fields: [agents.warehouseId],
    references: [warehouses.id]
  }),
  deliveryOrders: many(deliveryOrders)
}))

export const clientsRelations = relations(clients, ({ many }) => ({
  deliveryOrders: many(deliveryOrders)
}))

export const vendorsRelations = relations(vendors, ({ many }) => ({
  warehouses: many(vendorOnWarehouse),
  inventory: many(inventory),
  products: many(products),
  deliveryOrders: many(deliveryOrders),
  remittances: many(remittances)
}))

export const productsRelations = relations(products, ({ one, many }) => ({
  vendor: one(vendors, {
    fields: [products.vendorId],
    references: [vendors.id]
  }),
  inventories: many(inventory),
  orderProducts: many(deliveryOrderProducts)
}))

export const deliveryOrdersRelations = relations(
  deliveryOrders,
  ({ one, many }) => ({
    vendor: one(vendors, {
      fields: [deliveryOrders.vendorId],
      references: [vendors.id]
    }),
    client: one(clients, {
      fields: [deliveryOrders.clientId],
      references: [clients.id]
    }),
    agent: one(agents, {
      fields: [deliveryOrders.agentId],
      references: [agents.id]
    }),
    warehouse: one(warehouses, {
      fields: [deliveryOrders.warehouseId],
      references: [warehouses.id]
    }),
    orderProducts: many(deliveryOrderProducts),
    remittanceOrders: many(remittanceOrders)
  })
)
