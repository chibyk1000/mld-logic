import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  DollarSign,
  Eye,
  Package,
  Pencil,
  Plus,
  Search,
  Trash2,
  TrendingUp
} from 'lucide-react'
import { toast } from 'react-toastify'

import { Button } from '@renderer/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@renderer/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from '@renderer/components/ui/dialog'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@renderer/components/ui/table'
import { Badge } from '@renderer/components/ui/badge'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@renderer/components/ui/select'
import { Input } from '@renderer/components/ui/input'
import { VIPClientForm } from '@renderer/components/VipClientForm'
import { VIPClientEditForm } from '@renderer/components/VipEditForm'
import { OrderForm } from '@renderer/components/OrderForm'
import { MetricCard } from '@renderer/components/MetricCard'
import { ClientPerformanceAnalytics } from '@renderer/components/ClientPerformanceAnalytics'
import { VendorWithRelations } from '@renderer/types/models'

export type Vendor = VendorWithRelations

export default function VIPClients() {
  const [clients, setClients] = useState<Vendor[]>([])
  const [warehouses, setWarehouses] = useState([])
  const [products, setProducts] = useState([])
  const [searchQuery, setSearchQuery] = useState('')
  const [stockFilter, setStockFilter] = useState<'all' | 'with-stock' | 'no-stock'>('all')
  const [ordersFilter, setOrdersFilter] = useState<'all' | 'with-orders'>('all')
  const [currentPage, setCurrentPage] = useState(1)
  const pageSize = 10

  const [isClientDialogOpen, setIsClientDialogOpen] = useState(false)
  const [isOrderDialogOpen, setIsOrderDialogOpen] = useState(false)
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false)
  const navigate = useNavigate()

  const [selectedClient, setSelectedClient] = useState<Vendor | null>(null)
  const [stats, setStats] = useState<{
    weekly: { period: string; requested: number; delivered: number; failed: number }[]
    monthly: { period: string; requested: number; delivered: number; failed: number }[]
  }>({ weekly: [], monthly: [] })

  const loadStats = async () => {
    try {
      const list = await window.api.getVendorStats()
      setStats(list.data || { weekly: [], monthly: [] })
    } catch (err) {
      console.error(err)
      toast.error('Failed to load vendor stats.')
    }
  }

  const loadClients = async () => {
    try {
      const list = await window.api.listVendors()
      setClients(list.data || [])
    } catch (err) {
      console.error(err)
      toast.error('Failed to load VIP clients.')
    }
  }

  const loadWarehouses = async () => {
    try {
      const list = await window.api.listWarehouses()
      setWarehouses(list.data || [])
    } catch (err) {
      console.error(err)
    }
  }

  const loadProducts = async () => {
    try {
      const list = await window.api.listProducts()
      setProducts(list.data || [])
    } catch (err) {
      console.error(err)
    }
  }

  useEffect(() => {
    loadClients()
    loadStats()
    loadWarehouses()
    loadProducts()
  }, [])

  const handleAddClient = async (data: any) => {
    try {
      const res = await window.api.createVendor(data)
      if (res?.error) {
        toast.error(res.error)
        return
      }
      toast.success('VIP client added')
      setIsClientDialogOpen(false)
      await loadClients()
    } catch {
      toast.error('Error adding client')
    }
  }

  useEffect(() => {
    setCurrentPage(1)
  }, [searchQuery, stockFilter, ordersFilter])

  const handleEditClient = async (data: any) => {
    if (!selectedClient) return
    try {
      const { products: _p, warehouses: _w, inventory: _i, orders: _o, deliveryOrders: _d, ...rest } =
        data
      await window.api.updateVendor(selectedClient.id, rest)
      toast.success('Client updated')
      setIsEditDialogOpen(false)
      setSelectedClient(null)
      await loadClients()
    } catch {
      toast.error('Update failed.')
    }
  }

  const handleDeleteClient = async (id: string) => {
    if (!confirm('Are you sure you want to delete this VIP client?')) return
    try {
      await window.api.deleteVendor(id)
      toast.warn('Client removed')
      await loadClients()
    } catch {
      toast.error('Delete failed')
    }
  }

  const openEditDialog = (client: Vendor) => {
    setSelectedClient(client)
    setIsEditDialogOpen(true)
  }

  const filteredClients = clients.filter((client) => {
    const query = searchQuery.toLowerCase()
    const matchesSearch =
      client.companyName?.toLowerCase().includes(query) ||
      client.contactName?.toLowerCase().includes(query) ||
      client.phone?.toLowerCase().includes(query) ||
      client.email?.toLowerCase().includes(query)

    const matchesStock =
      stockFilter === 'all'
        ? true
        : stockFilter === 'with-stock'
          ? (client.products?.length ?? 0) > 0
          : (client.products?.length ?? 0) === 0

    const orderCount = client.orders?.length ?? client.deliveryOrders?.length ?? 0
    const matchesOrders = ordersFilter === 'all' ? true : orderCount > 0

    return matchesSearch && matchesStock && matchesOrders
  })

  const totalPages = Math.max(1, Math.ceil(filteredClients.length / pageSize))
  const paginatedClients = filteredClients.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  )

  return (
    <div className="space-y-6">
      {/* HEADER */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-primary">VIP Clients (Vendors)</h2>
          <p className="text-sm text-muted-foreground mt-0.5">
            Manage e-commerce vendor partners, product catalogs, and fulfillment orders
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <Dialog open={isClientDialogOpen} onOpenChange={setIsClientDialogOpen}>
            <DialogTrigger asChild>
              <Button
                variant="outline"
                className="border-accent/50 bg-accent/10 text-[#032C4C] hover:bg-accent/20 font-medium"
              >
                <Plus className="size-4" />
                Add Client
              </Button>
            </DialogTrigger>
            <DialogContent className="rounded-2xl">
              <DialogHeader>
                <DialogTitle className="text-primary">Add VIP Client</DialogTitle>
                <DialogDescription>Register a new vendor partner account.</DialogDescription>
              </DialogHeader>
              <VIPClientForm
                onClose={() => setIsClientDialogOpen(false)}
                onSubmit={handleAddClient}
              />
            </DialogContent>
          </Dialog>

          <Dialog open={isOrderDialogOpen} onOpenChange={setIsOrderDialogOpen}>
            <DialogTrigger asChild>
              <Button>
                <Package className="size-4" />
                New Order
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl rounded-2xl">
              <DialogHeader>
                <DialogTitle className="text-primary">Create VIP Order</DialogTitle>
              </DialogHeader>
              <OrderForm
                onClose={() => setIsOrderDialogOpen(false)}
                clients={clients}
                warehouses={warehouses}
                products={products}
                onSubmit={async (orderData) => {
                  try {
                    const payload = {
                      vendorId: orderData.client,
                      warehouseId: orderData.warehouse,
                      productIds: orderData.products,
                      quantity: orderData.quantity,
                      serviceCharge: Number(orderData.serviceCharge),
                      additionalCharge: Number(orderData.additionalCharge),
                      collectPayment: orderData.collectPayment,
                      amountReceived: Number(orderData.amountReceived),
                      pickupContactName: orderData.pickupContactName,
                      pickupContactPhone: orderData.pickupContactPhone,
                      pickupInstructions: orderData.pickupInstructions,
                      deliveryContactName: orderData.deliveryContactName,
                      deliveryContactPhone: orderData.deliveryContactPhone,
                      deliveryInstructions: orderData.deliveryInstructions,
                      deliveryAddress: orderData.deliveryAddress
                    } as any

                    const res = await window.api.createDeliveryOrder(payload)
                    if (res.error) {
                      toast.error(res.error)
                      return
                    }
                    toast.success('Order created')
                    setIsOrderDialogOpen(false)
                    await loadClients()
                  } catch {
                    toast.error('Failed to create order')
                  }
                }}
                clientType="vip"
              />
            </DialogContent>
          </Dialog>

          <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
            <DialogContent className="rounded-2xl">
              <DialogHeader>
                <DialogTitle className="text-primary">Edit VIP Client</DialogTitle>
              </DialogHeader>
              {selectedClient && (
                <VIPClientEditForm
                  defaultValues={selectedClient}
                  onClose={() => setIsEditDialogOpen(false)}
                  onSubmit={handleEditClient}
                />
              )}
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* KPI */}
      <div className="grid gap-4 sm:grid-cols-3">
        <MetricCard title="Total VIP Clients" value={clients.length} icon={Package} />
        <MetricCard
          title="Total Orders"
          value={clients.reduce(
            (a, c) => a + (c.orders?.length ?? c.deliveryOrders?.length ?? 0),
            0
          )}
          icon={TrendingUp}
          variant="success"
        />
        <MetricCard
          title="Catalog Products"
          value={clients.reduce((a, c) => a + (c.products?.length ?? 0), 0)}
          icon={DollarSign}
          variant="warning"
        />
      </div>

      <ClientPerformanceAnalytics setStats={setStats} stats={stats} />

      {/* TABLE */}
      <Card>
        <CardHeader className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <CardTitle className="text-base">Vendor Directory</CardTitle>
            <CardDescription>{filteredClients.length} VIP accounts</CardDescription>
          </div>

          <div className="flex flex-col sm:flex-row flex-wrap gap-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-4 text-slate-400" />
              <Input
                placeholder="Search company, contact, phone..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 sm:w-64 bg-slate-50/70"
              />
            </div>

            <Select value={stockFilter} onValueChange={(v) => setStockFilter(v as any)}>
              <SelectTrigger className="sm:w-36 bg-slate-50/70">
                <SelectValue placeholder="Stock" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Stock</SelectItem>
                <SelectItem value="with-stock">With Products</SelectItem>
                <SelectItem value="no-stock">No Products</SelectItem>
              </SelectContent>
            </Select>

            <Select value={ordersFilter} onValueChange={(v) => setOrdersFilter(v as any)}>
              <SelectTrigger className="sm:w-36 bg-slate-50/70">
                <SelectValue placeholder="Orders" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Orders</SelectItem>
                <SelectItem value="with-orders">Has Orders</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>

        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Company</TableHead>
                <TableHead>Contact</TableHead>
                <TableHead>Phone</TableHead>
                <TableHead>Email</TableHead>
                <TableHead className="text-center">Orders</TableHead>
                <TableHead className="text-center">Products</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginatedClients.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="py-10 text-center text-muted-foreground">
                    No VIP clients found
                  </TableCell>
                </TableRow>
              ) : (
                paginatedClients.map((client) => {
                  const orderCount = client.orders?.length ?? client.deliveryOrders?.length ?? 0
                  return (
                    <TableRow key={client.id}>
                      <TableCell className="font-semibold text-primary">
                        {client.companyName}
                      </TableCell>
                      <TableCell>{client.contactName || '—'}</TableCell>
                      <TableCell className="tabular-nums text-slate-600">
                        {client.phone || '—'}
                      </TableCell>
                      <TableCell className="text-slate-600">{client.email || '—'}</TableCell>
                      <TableCell className="text-center">
                        <Badge variant="secondary" className="tabular-nums">
                          {orderCount}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge variant="default" className="tabular-nums">
                          {client.products?.length ?? 0}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            onClick={() => navigate('/vendor/' + client.id)}
                            title="View Vendor Summary"
                          >
                            <Eye className="size-4 text-primary" />
                          </Button>
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            onClick={() => openEditDialog(client)}
                            title="Edit Client"
                          >
                            <Pencil className="size-4 text-slate-600" />
                          </Button>
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            onClick={() => handleDeleteClient(client.id)}
                            title="Delete Client"
                            className="hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="size-4 text-rose-500" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>

          <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4 text-xs text-muted-foreground">
            <span>
              Page <strong className="text-primary">{currentPage}</strong> of{' '}
              <strong className="text-primary">{totalPages}</strong>
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={currentPage === 1}
                onClick={() => setCurrentPage((prev) => prev - 1)}
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={currentPage >= totalPages}
                onClick={() => setCurrentPage((prev) => prev + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
