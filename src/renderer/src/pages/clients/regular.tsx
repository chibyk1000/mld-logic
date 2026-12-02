import { useEffect, useState } from 'react'
import { DollarSign, Pencil, Plus, Search, Trash2, TrendingUp, Users } from 'lucide-react'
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
import { MetricCard } from '@renderer/components/MetricCard'
import { OrderForm } from '@renderer/components/OrderForm'
import { ClientPerformanceAnalytics } from '@renderer/components/ClientPerformanceAnalytics'
import { RegularClientForm } from '@renderer/pages/clients/regularClientForm'
import { RegularClientEditForm } from '@renderer/components/ClientEditForm'
import { ClientWithOrders, DeliveryOrderWithRelations } from '@renderer/types/models'

export type Clients = ClientWithOrders
type Orders = DeliveryOrderWithRelations

export default function RegularClients() {
  const [isClientDialogOpen, setIsClientDialogOpen] = useState(false)
  const [isOrderDialogOpen, setIsOrderDialogOpen] = useState(false)
  const [isEditOpen, setIsEditOpen] = useState(false)
  const [selectedClient, setSelectedClient] = useState<any>(null)
  const [clients, setClients] = useState<Clients[]>([])
  const [orders, setOrders] = useState<Orders[]>([])
  const [searchQuery, setSearchQuery] = useState('')
  const [clientOrderFilter, setClientOrderFilter] = useState<'all' | 'with-orders'>('all')
  const [orderStatusFilter, setOrderStatusFilter] = useState<'all' | 'COMPLETED' | 'PENDING'>('all')
  const [clientsPage, setClientsPage] = useState(1)
  const [ordersPage, setOrdersPage] = useState(1)
  const pageSize = 10

  const [totals, setTotals] = useState<{
    successRate: number
    totalDelivered: number
    totalFailed: number
    totalRequested: number
    totalRevenue: number
  }>({
    successRate: 0,
    totalDelivered: 0,
    totalFailed: 0,
    totalRequested: 0,
    totalRevenue: 0
  })

  const [stats, setStats] = useState<{
    weekly: { period: string; requested: number; delivered: number; failed: number }[]
    monthly: { period: string; requested: number; delivered: number; failed: number }[]
  }>({ weekly: [], monthly: [] })

  const loadStats = async () => {
    try {
      const list = await window.api.getClientStats()
      setStats({
        monthly: list.data?.monthly || [],
        weekly: list.data?.weekly || []
      })
      if (list.data?.totals) setTotals(list.data.totals)
    } catch (err) {
      console.error(err)
      toast.error('Failed to load client stats.')
    }
  }

  const loadClients = async () => {
    try {
      const list = await window.api.listClients()
      setClients(list.data || [])
    } catch (err) {
      console.error(err)
      toast.error('Failed to load clients.')
    }
  }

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
    loadClients()
    loadStats()
    loadOrders()
  }, [])

  const handleEditClient = async (data: any) => {
    if (!selectedClient) return
    try {
      const { deliveryOrders: _d, ...rest } = data
      const res = await window.api.updateClient(selectedClient.id, rest)
      if (res.error) {
        toast.error(res.error)
        return
      }
      toast.success('Client updated')
      setIsEditOpen(false)
      setSelectedClient(null)
      loadClients()
    } catch (err) {
      console.error(err)
      toast.error('Failed to update client')
    }
  }

  const handleDeleteClient = async (id: string) => {
    if (!confirm('Are you sure you want to delete this client?')) return
    try {
      await window.api.deleteClient(id)
      toast.warn('Client removed')
      loadClients()
    } catch {
      toast.error('Failed to delete client')
    }
  }

  useEffect(() => {
    setClientsPage(1)
  }, [searchQuery, clientOrderFilter])

  useEffect(() => {
    setOrdersPage(1)
  }, [orderStatusFilter])

  const openEditModal = (client: any) => {
    setSelectedClient(client)
    setIsEditOpen(true)
  }

  const filteredOrders = orders.filter((order) => {
    if (!order.client) return false
    return orderStatusFilter === 'all' ? true : order.status === orderStatusFilter
  })

  const filteredClients = clients.filter((client) => {
    const query = searchQuery.toLowerCase()
    const matchesSearch =
      client.fullName?.toLowerCase().includes(query) ||
      client.phone?.toLowerCase().includes(query) ||
      client.email?.toLowerCase().includes(query) ||
      client.address?.toLowerCase().includes(query)
    const matchesOrders =
      clientOrderFilter === 'all' ? true : (client.deliveryOrders?.length ?? 0) > 0
    return matchesSearch && matchesOrders
  })

  const totalOrderPages = Math.max(1, Math.ceil(filteredOrders.length / pageSize))
  const totalClientPages = Math.max(1, Math.ceil(filteredClients.length / pageSize))
  const paginatedClients = filteredClients.slice(
    (clientsPage - 1) * pageSize,
    clientsPage * pageSize
  )
  const paginatedOrders = filteredOrders.slice((ordersPage - 1) * pageSize, ordersPage * pageSize)

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-primary">Regular Clients</h2>
          <p className="text-sm text-muted-foreground mt-0.5">
            On-demand pick & drop customers and direct delivery requests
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
            <DialogContent className="max-w-lg rounded-2xl">
              <DialogHeader>
                <DialogTitle className="text-primary">Create Regular Client</DialogTitle>
              </DialogHeader>
              <RegularClientForm
                onClose={() => setIsClientDialogOpen(false)}
                onSubmit={async (data) => {
                  const res = await window.api.createClient(data)
                  if (res.error) {
                    toast.error(res.error)
                    return
                  }
                  toast.success('Client added')
                  setIsClientDialogOpen(false)
                  loadClients()
                }}
              />
            </DialogContent>
          </Dialog>

          <Dialog open={isOrderDialogOpen} onOpenChange={setIsOrderDialogOpen}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="size-4" />
                New Order Request
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl rounded-2xl">
              <DialogHeader>
                <DialogTitle className="text-primary">Create Order Request</DialogTitle>
              </DialogHeader>
              <OrderForm
                onClose={() => setIsOrderDialogOpen(false)}
                clients={clients}
                onSubmit={async (data) => {
                  try {
                    if (!data.client) {
                      toast.error('Please select a client')
                      return
                    }
                    const payload = {
                      clientId: data.client,
                      pickupName: data.pickupContactName,
                      pickupPhone: data.pickupContactPhone,
                      pickupAddress: data.pickupAddress,
                      quantity: data.quantity,
                      serviceCharge: Number(data.serviceCharge),
                      deliveryName: data.deliveryContactName,
                      deliveryPhone: data.deliveryContactPhone,
                      deliveryAddress: data.deliveryAddress,
                      deliveryInstructions: data.deliveryInstructions,
                      amountReceived: Number(data.amountReceived),
                      additionalCost: Number(data.additionalCharge)
                    } as any

                    const res = await window.api.createClientDeliveryOrder(payload)
                    loadOrders()
                    if (res.error) {
                      toast.error(res.error)
                      return
                    }
                    toast.success('Order created')
                    setIsOrderDialogOpen(false)
                    await loadClients()
                    await loadStats()
                  } catch {
                    toast.error('Failed to create order')
                  }
                }}
                clientType="regular"
              />
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* Edit Client Modal */}
      <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-primary">Edit Client</DialogTitle>
          </DialogHeader>
          {selectedClient && (
            <RegularClientEditForm
              defaultValues={selectedClient}
              onClose={() => setIsEditOpen(false)}
              onSubmit={handleEditClient}
            />
          )}
        </DialogContent>
      </Dialog>

      {/* KPIs */}
      <div className="grid gap-4 sm:grid-cols-3">
        <MetricCard title="Total Customers" value={clients.length} icon={Users} />
        <MetricCard
          title="Completed Orders"
          value={totals?.totalDelivered ?? 0}
          icon={TrendingUp}
          variant="success"
        />
        <MetricCard
          title="Total Revenue"
          value={`₦${Number(totals?.totalRevenue || 0).toLocaleString()}`}
          icon={DollarSign}
          variant="warning"
        />
      </div>

      <ClientPerformanceAnalytics setStats={setStats} stats={stats} />

      {/* Recent Service Requests */}
      <Card>
        <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-base">Recent Service Requests</CardTitle>
            <CardDescription>{filteredOrders.length} direct client orders</CardDescription>
          </div>
          <Select value={orderStatusFilter} onValueChange={(v) => setOrderStatusFilter(v as any)}>
            <SelectTrigger className="sm:w-44 bg-slate-50/70">
              <SelectValue placeholder="Filter by status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Orders</SelectItem>
              <SelectItem value="COMPLETED">Completed</SelectItem>
              <SelectItem value="PENDING">Pending</SelectItem>
            </SelectContent>
          </Select>
        </CardHeader>

        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Order #</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Phone</TableHead>
                <TableHead className="text-right">Cost</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginatedOrders.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="py-10 text-center text-muted-foreground">
                    No orders found
                  </TableCell>
                </TableRow>
              ) : (
                paginatedOrders.map((order) => (
                  <TableRow key={order.id}>
                    <TableCell>
                      <span className="rounded-md bg-primary/[0.06] px-2.5 py-1 font-mono text-xs font-semibold text-primary">
                        ORD-{order.id.slice(0, 6).toUpperCase()}
                      </span>
                    </TableCell>
                    <TableCell className="font-semibold text-slate-800">
                      {order?.client?.fullName}
                    </TableCell>
                    <TableCell className="tabular-nums text-slate-600">
                      {order?.client?.phone}
                    </TableCell>
                    <TableCell className="text-right font-semibold text-primary tabular-nums">
                      ₦
                      {(
                        Number(order.additionalCharge || 0) + Number(order.serviceCharge || 0)
                      ).toLocaleString()}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          ['COMPLETED', 'DELIVERED'].includes(order.status) ? 'success' : 'warning'
                        }
                      >
                        {order.status}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>

          <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4 text-xs text-muted-foreground">
            <span>
              Page <strong className="text-primary">{ordersPage}</strong> of{' '}
              <strong className="text-primary">{totalOrderPages}</strong>
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={ordersPage === 1}
                onClick={() => setOrdersPage((prev) => prev - 1)}
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={ordersPage >= totalOrderPages}
                onClick={() => setOrdersPage((prev) => prev + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Regular Clients Directory */}
      <Card>
        <CardHeader className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <CardTitle className="text-base">Customer Directory</CardTitle>
            <CardDescription>{filteredClients.length} regular clients</CardDescription>
          </div>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-4 text-slate-400" />
              <Input
                placeholder="Search name, phone, email, address..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 sm:w-64 bg-slate-50/70"
              />
            </div>

            <Select value={clientOrderFilter} onValueChange={(v) => setClientOrderFilter(v as any)}>
              <SelectTrigger className="sm:w-44 bg-slate-50/70">
                <SelectValue placeholder="Orders" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Clients</SelectItem>
                <SelectItem value="with-orders">With Orders</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>

        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Customer</TableHead>
                <TableHead>Phone</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Address</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginatedClients.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="py-10 text-center text-muted-foreground">
                    No clients found
                  </TableCell>
                </TableRow>
              ) : (
                paginatedClients.map((client) => (
                  <TableRow key={client.id}>
                    <TableCell>
                      <div>
                        <p className="font-semibold text-primary">{client.fullName}</p>
                        <p className="font-mono text-[11px] text-slate-400">
                          {client.id.slice(0, 8).toUpperCase()}
                        </p>
                      </div>
                    </TableCell>
                    <TableCell className="tabular-nums text-slate-600">{client.phone}</TableCell>
                    <TableCell className="text-slate-600">{client.email || '—'}</TableCell>
                    <TableCell className="max-w-xs truncate text-slate-600">
                      {client.address || '—'}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          onClick={() => openEditModal(client)}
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
                ))
              )}
            </TableBody>
          </Table>

          <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4 text-xs text-muted-foreground">
            <span>
              Page <strong className="text-primary">{clientsPage}</strong> of{' '}
              <strong className="text-primary">{totalClientPages}</strong>
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={clientsPage === 1}
                onClick={() => setClientsPage((prev) => prev - 1)}
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={clientsPage >= totalClientPages}
                onClick={() => setClientsPage((prev) => prev + 1)}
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
