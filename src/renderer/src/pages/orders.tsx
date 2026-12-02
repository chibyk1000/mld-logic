'use client'

import { useEffect, useState } from 'react'
import { toast } from 'react-toastify'
import {
  CheckCircle2,
  Clock,
  MoreHorizontal,
  PackageOpen,
  Search,
  Trash2,
  Truck
} from 'lucide-react'

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@renderer/components/ui/card'
import { Badge } from '@renderer/components/ui/badge'
import { Button } from '@renderer/components/ui/button'
import { Input } from '@renderer/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@renderer/components/ui/select'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@renderer/components/ui/dropdown-menu'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@renderer/components/ui/table'
import { MetricCard } from '@renderer/components/MetricCard'
import { EditOrderModal } from '@renderer/components/edit-order-modal'

const ORDER_STATUSES = ['pending', 'in-progress', 'delivered', 'cancelled'] as const

const statusBadgeVariant: Record<string, 'warning' | 'default' | 'success' | 'destructive'> = {
  pending: 'warning',
  'in-progress': 'default',
  delivered: 'success',
  completed: 'success',
  cancelled: 'destructive'
}

export function OrdersList() {
  const [orders, setOrders] = useState<any[]>([])
  const [agents, setAgents] = useState<any[]>([])
  const [selectedOrder] = useState<any>(null)
  const [isEditModalOpen, setIsEditModalOpen] = useState(false)
  const [filterStatus, setFilterStatus] = useState<string>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [agentFilter, setAgentFilter] = useState<'all' | 'unassigned' | string>('all')
  const [currentPage, setCurrentPage] = useState(1)
  const pageSize = 10

  const handleUpdateStatus = async (orderId: string, status: string) => {
    try {
      const res = await window.api.updateDeliveryStatus(orderId, status)
      if (res?.error) {
        toast.error(res.error)
        return
      }
      toast.success('Order status updated')
      loadOrders()
    } catch {
      toast.error('Failed to update order status')
    }
  }

  const loadOrders = async () => {
    try {
      const [list, agentList] = await Promise.all([
        window.api.listDeliveryOrders(),
        window.api.listAgents()
      ])
      setAgents(agentList.data || [])
      setOrders(list.data || [])
    } catch (err) {
      console.error(err)
      toast.error('Failed to load orders.')
    }
  }

  useEffect(() => {
    loadOrders()
  }, [])

  useEffect(() => {
    setCurrentPage(1)
  }, [searchQuery, filterStatus, agentFilter])

  const handleDeleteClick = async (id: string) => {
    if (!confirm('Are you sure you want to delete this order?')) return
    try {
      await window.api.deleteDeliveryOrder(id)
      toast.success('Order deleted')
      loadOrders()
    } catch {
      toast.error('Failed to delete order')
    }
  }

  const handleAssignAgent = async (orderId: string, agentId: string) => {
    try {
      await window.api.assignAgent(orderId, agentId === 'Unassigned' ? null : agentId)
      toast.success('Agent assigned successfully')
      loadOrders()
    } catch {
      toast.error('Failed to assign agent')
    }
  }

  const filteredOrders =
    orders?.filter((order) => {
      const query = searchQuery.toLowerCase()
      const orderNumber = `ord-${order.id.slice(0, 6)}`.toLowerCase()
      const clientName =
        order.client?.fullName?.toLowerCase() || order.vendor?.companyName?.toLowerCase() || ''
      const agentName = agents.find((a) => a.id === order.agentId)?.fullName?.toLowerCase() || ''

      const matchesSearch =
        orderNumber.includes(query) || clientName.includes(query) || agentName.includes(query)
      const matchesStatus =
        filterStatus === 'all' ? true : order.status?.toLowerCase() === filterStatus.toLowerCase()
      const matchesAgent =
        agentFilter === 'all'
          ? true
          : agentFilter === 'unassigned'
            ? !order.agentId
            : order.agentId === agentFilter

      return matchesSearch && matchesStatus && matchesAgent
    }) ?? []

  const totalPages = Math.max(1, Math.ceil(filteredOrders.length / pageSize))
  const paginatedOrders = filteredOrders.slice((currentPage - 1) * pageSize, currentPage * pageSize)

  const pendingCount = orders.filter((o) => o.status?.toLowerCase() === 'pending').length
  const inProgressCount = orders.filter((o) => o.status?.toLowerCase() === 'in-progress').length
  const deliveredCount = orders.filter((o) =>
    ['delivered', 'completed'].includes(o.status?.toLowerCase())
  ).length

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-primary">Orders Management</h2>
        <p className="text-sm text-muted-foreground mt-0.5">
          Track, assign delivery agents, and update shipment statuses in real time
        </p>
      </div>

      {/* KPI Metrics */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard title="Total Orders" value={orders.length.toLocaleString()} icon={PackageOpen} />
        <MetricCard
          title="Pending"
          value={pendingCount.toLocaleString()}
          icon={Clock}
          variant="warning"
        />
        <MetricCard title="In Progress" value={inProgressCount.toLocaleString()} icon={Truck} />
        <MetricCard
          title="Delivered"
          value={deliveredCount.toLocaleString()}
          icon={CheckCircle2}
          variant="success"
        />
      </div>

      {/* Orders Table Card */}
      <Card>
        <CardHeader className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <CardTitle className="text-base">Delivery Orders</CardTitle>
            <CardDescription>{filteredOrders.length} orders matching filters</CardDescription>
          </div>

          <div className="flex flex-col sm:flex-row flex-wrap gap-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-4 text-slate-400" />
              <Input
                placeholder="Search order #, client, agent..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 sm:w-64 bg-slate-50/70"
              />
            </div>

            <Select value={filterStatus} onValueChange={setFilterStatus}>
              <SelectTrigger className="sm:w-40 bg-slate-50/70">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Statuses</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="in-progress">In Progress</SelectItem>
                <SelectItem value="delivered">Delivered</SelectItem>
                <SelectItem value="cancelled">Cancelled</SelectItem>
              </SelectContent>
            </Select>

            <Select value={agentFilter} onValueChange={setAgentFilter}>
              <SelectTrigger className="sm:w-44 bg-slate-50/70">
                <SelectValue placeholder="Agent" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Agents</SelectItem>
                <SelectItem value="unassigned">Unassigned</SelectItem>
                {agents.map((agent) => (
                  <SelectItem key={agent.id} value={agent.id}>
                    {agent.fullName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardHeader>

        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Order #</TableHead>
                <TableHead>Client</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Assigned Agent</TableHead>
                <TableHead className="text-right">Received</TableHead>
                <TableHead className="text-right">Total Charge</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginatedOrders.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="py-10 text-center text-muted-foreground">
                    No orders found with the selected filters
                  </TableCell>
                </TableRow>
              ) : (
                paginatedOrders.map((order) => {
                  const orderNumber = `ORD-${order.id.slice(0, 6).toUpperCase()}`
                  const clientName =
                    order.client?.fullName || order.vendor?.companyName || 'Unknown'
                  const totalCharge =
                    Number(order.serviceCharge || 0) + Number(order.additionalCharge || 0)

                  return (
                    <TableRow key={order.id}>
                      <TableCell>
                        <span className="rounded-md bg-primary/[0.06] px-2.5 py-1 font-mono text-xs font-semibold text-primary">
                          {orderNumber}
                        </span>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-800">{clientName}</span>
                          <Badge
                            variant={order.client ? 'secondary' : 'warning'}
                            className="text-[10px] uppercase"
                          >
                            {order.client ? 'Regular' : 'VIP'}
                          </Badge>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Select
                          value={(order.status || 'pending').toLowerCase()}
                          onValueChange={(val) => handleUpdateStatus(order.id, val)}
                        >
                          <SelectTrigger className="h-8 w-36 bg-white">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {ORDER_STATUSES.map((status) => (
                              <SelectItem key={status} value={status}>
                                <Badge
                                  variant={statusBadgeVariant[status] || 'secondary'}
                                  className="capitalize"
                                >
                                  {status.replace('-', ' ')}
                                </Badge>
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </TableCell>
                      <TableCell>
                        <Select
                          value={order.agentId || 'Unassigned'}
                          onValueChange={(val) => handleAssignAgent(order.id, val)}
                        >
                          <SelectTrigger className="h-8 w-40 bg-white">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {agents.map((agent) => (
                              <SelectItem key={agent.id} value={agent.id}>
                                {agent.fullName}
                              </SelectItem>
                            ))}
                            <SelectItem value="Unassigned">Unassigned</SelectItem>
                          </SelectContent>
                        </Select>
                      </TableCell>
                      <TableCell className="text-right font-medium text-slate-700 tabular-nums">
                        ₦{Number(order.amountReceived || 0).toLocaleString()}
                      </TableCell>
                      <TableCell className="text-right font-semibold text-primary tabular-nums">
                        ₦{totalCharge.toLocaleString()}
                      </TableCell>
                      <TableCell className="text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon-sm">
                              <MoreHorizontal className="size-4 text-slate-600" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem
                              onClick={() => handleDeleteClick(order.id)}
                              className="text-destructive focus:text-destructive"
                            >
                              <Trash2 className="mr-2 size-4" />
                              Delete Order
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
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

      {selectedOrder && (
        <EditOrderModal
          order={selectedOrder}
          isOpen={isEditModalOpen}
          onClose={() => setIsEditModalOpen(false)}
          onSave={() => {
            toast.success('Order updated')
            loadOrders()
            setIsEditModalOpen(false)
          }}
        />
      )}
    </div>
  )
}
