import { useEffect, useState } from 'react'
import { CheckCircle, Clock, DollarSign, Search } from 'lucide-react'
import { toast } from 'react-toastify'
import dayjs from 'dayjs'

import { MetricCard } from '@renderer/components/MetricCard'
import { Badge } from '@renderer/components/ui/badge'
import { Button } from '@renderer/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@renderer/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@renderer/components/ui/table'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@renderer/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@renderer/components/ui/select'
import { Input } from '@renderer/components/ui/input'

export default function Remittance() {
  const [remittances, setRemittance] = useState<any[]>([])
  const [clients, setClients] = useState<any[]>([])
  const [orders, setOrders] = useState<any[]>([])
  const [openModal, setOpenModal] = useState(false)
  const [openCreateModal, setOpenCreateModal] = useState(false)
  const [selectedRemittance, setSelectedRemittance] = useState<any>(null)
  const [summary, setSummary] = useState<any>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'PAID' | 'PENDING'>('all')
  const [balanceFilter, setBalanceFilter] = useState<'all' | 'due'>('all')
  const [currentPage, setCurrentPage] = useState(1)
  const pageSize = 8

  const [newRemittance, setNewRemittance] = useState({
    clientId: '',
    periodStart: dayjs().format('YYYY-MM-DD'),
    periodEnd: dayjs().add(7, 'day').format('YYYY-MM-DD'),
    selectedOrders: [] as any[]
  })

  const loadRemittance = async () => {
    try {
      const [list, metrics] = await Promise.all([
        window.api.listRemittances(),
        window.api.getRemittanceMetrics()
      ])
      setSummary(metrics)
      setRemittance(list.data || [])
    } catch (err) {
      console.error(err)
      toast.error('Failed to load remittances.')
    }
  }

  const loadClientsAndOrders = async () => {
    try {
      const [clientList, orderList] = await Promise.all([
        window.api.listClients(),
        window.api.listDeliveryOrders()
      ])
      setClients(clientList.data || [])
      setOrders(orderList.data || [])
    } catch (err) {
      console.error(err)
    }
  }

  useEffect(() => {
    loadRemittance()
    loadClientsAndOrders()
  }, [])

  const markAsPaid = async () => {
    if (!selectedRemittance) return
    try {
      const dueAmount = Math.max(
        0,
        Number(selectedRemittance.totalCharged || 0) - Number(selectedRemittance.totalReceived || 0)
      )
      await window.api.addRemittancePayment({
        remittanceId: selectedRemittance.id,
        vendorId: selectedRemittance.vendorId,
        amount: dueAmount || parseFloat(selectedRemittance.totalCharged || '0'),
        method: 'CASH',
        reference: 'Manual',
        notes: 'Marked as paid via dashboard'
      })
      toast.success('Remittance marked as paid')
      setOpenModal(false)
      setSelectedRemittance(null)
      loadRemittance()
    } catch (err) {
      console.error(err)
      toast.error('Failed to mark remittance as paid')
    }
  }

  useEffect(() => {
    setCurrentPage(1)
  }, [searchQuery, statusFilter, balanceFilter])

  const createRemittance = async () => {
    if (!newRemittance.clientId || newRemittance.selectedOrders.length === 0) {
      toast.error('Please select a client and at least one order')
      return
    }
    try {
      await window.api.createRemittance({
        clientId: newRemittance.clientId,
        periodStart: newRemittance.periodStart,
        periodEnd: newRemittance.periodEnd,
        orders: newRemittance.selectedOrders
      })
      toast.success('Remittance created successfully')
      setOpenCreateModal(false)
      setNewRemittance({
        clientId: '',
        periodStart: dayjs().format('YYYY-MM-DD'),
        periodEnd: dayjs().add(7, 'day').format('YYYY-MM-DD'),
        selectedOrders: []
      })
      loadRemittance()
    } catch (err) {
      console.error(err)
      toast.error('Failed to create remittance')
    }
  }

  const filteredRemittances = remittances.filter((r) => {
    const query = searchQuery.toLowerCase()
    const name = (r.clientName || r.vendorName || '').toLowerCase()
    const matchesSearch = name.includes(query)
    const matchesStatus = statusFilter === 'all' ? true : r.status === statusFilter
    const matchesBalance = balanceFilter === 'all' ? true : Number(r.amountLeft) > 0
    return matchesSearch && matchesStatus && matchesBalance
  })

  const totalPages = Math.max(1, Math.ceil(filteredRemittances.length / pageSize))
  const paginatedRemittance = filteredRemittances.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  )

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-primary">Remittance Ledger</h2>
        <p className="text-sm text-muted-foreground mt-0.5">
          Track vendor collections, service charges, and payout settlements
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <MetricCard
          title="Total Pending"
          value={`₦${Number(summary?.totalPending || 0).toLocaleString()}`}
          icon={Clock}
          variant="warning"
        />
        <MetricCard
          title="Completed This Month"
          value={`₦${Number(summary?.completedThisMonth || 0).toLocaleString()}`}
          icon={CheckCircle}
          variant="success"
        />
        <MetricCard
          title="Service Fees Earned"
          value={`₦${Number(summary?.serviceFees || 0).toLocaleString()}`}
          icon={DollarSign}
        />
      </div>

      {/* Remittance Table */}
      <Card>
        <CardHeader className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <CardTitle className="text-base">Remittances</CardTitle>
            <CardDescription>{filteredRemittances.length} ledger entries</CardDescription>
          </div>

          <div className="flex flex-col sm:flex-row flex-wrap gap-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-4 text-slate-400" />
              <Input
                placeholder="Search client or vendor..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 sm:w-60 bg-slate-50/70"
              />
            </div>

            <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as any)}>
              <SelectTrigger className="sm:w-36 bg-slate-50/70">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="PENDING">Pending</SelectItem>
                <SelectItem value="PAID">Paid</SelectItem>
              </SelectContent>
            </Select>

            <Select value={balanceFilter} onValueChange={(v) => setBalanceFilter(v as any)}>
              <SelectTrigger className="sm:w-44 bg-slate-50/70">
                <SelectValue placeholder="Balance" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Remittances</SelectItem>
                <SelectItem value="due">Outstanding Only</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>

        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Client / Vendor</TableHead>
                <TableHead className="text-center">Orders</TableHead>
                <TableHead className="text-right">Payment Received</TableHead>
                <TableHead className="text-right">Service Cost</TableHead>
                <TableHead className="text-right">Remittance Due</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginatedRemittance.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="py-10 text-center text-muted-foreground">
                    No remittances found
                  </TableCell>
                </TableRow>
              ) : (
                paginatedRemittance.map((remittance) => (
                  <TableRow key={remittance.id}>
                    <TableCell className="font-semibold text-primary">
                      {remittance.clientName || remittance.vendorName || 'Unassigned'}
                    </TableCell>
                    <TableCell className="text-center">
                      <Badge variant="outline" className="tabular-nums">
                        {remittance.orderCount}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-slate-700">
                      ₦{Number(remittance.totalReceived || 0).toLocaleString()}
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-slate-700">
                      ₦{Number(remittance.totalCharged || 0).toLocaleString()}
                    </TableCell>
                    <TableCell className="text-right font-semibold text-primary tabular-nums">
                      ₦{Number(remittance.amountLeft || 0).toLocaleString()}
                    </TableCell>
                    <TableCell>
                      <Badge variant={remittance.status === 'PAID' ? 'success' : 'warning'}>
                        {remittance.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      {remittance.status?.toLowerCase() === 'pending' ? (
                        <Button
                          size="sm"
                          className="bg-accent text-[#032C4C] hover:bg-accent/90 font-semibold"
                          onClick={() => {
                            setSelectedRemittance(remittance)
                            setOpenModal(true)
                          }}
                        >
                          Mark Paid
                        </Button>
                      ) : (
                        <span className="text-xs text-muted-foreground">Settled</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))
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

      {/* Mark Paid Modal */}
      <Dialog open={openModal} onOpenChange={setOpenModal}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-primary">Mark Remittance as Paid</DialogTitle>
            <DialogDescription>Confirm settlement for this remittance batch.</DialogDescription>
          </DialogHeader>
          <p className="my-2 text-sm text-slate-600">
            Are you sure you want to mark the remittance for{' '}
            <strong className="text-primary">
              {selectedRemittance?.clientName || selectedRemittance?.vendorName}
            </strong>{' '}
            as paid? This will record a payment of{' '}
            <strong className="text-primary tabular-nums">
              ₦{Number(selectedRemittance?.amountLeft || 0).toLocaleString()}
            </strong>
            .
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpenModal(false)}>
              Cancel
            </Button>
            <Button onClick={markAsPaid}>Confirm Settlement</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Create Remittance Modal */}
      <Dialog open={openCreateModal} onOpenChange={setOpenCreateModal}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-primary">Create New Remittance</DialogTitle>
          </DialogHeader>

          <div className="flex flex-col space-y-4">
            <div className="flex flex-col space-y-1.5">
              <label className="text-sm font-medium">Select Client</label>
              <Select
                value={newRemittance.clientId}
                onValueChange={(val) => setNewRemittance({ ...newRemittance, clientId: val })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="-- Select Client --" />
                </SelectTrigger>
                <SelectContent>
                  {clients.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.fullName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex gap-2">
              <div className="flex flex-col space-y-1.5 w-full">
                <label className="text-sm font-medium">Period Start</label>
                <Input
                  type="date"
                  value={newRemittance.periodStart}
                  onChange={(e) =>
                    setNewRemittance({ ...newRemittance, periodStart: e.target.value })
                  }
                />
              </div>

              <div className="flex flex-col space-y-1.5 w-full">
                <label className="text-sm font-medium">Period End</label>
                <Input
                  type="date"
                  value={newRemittance.periodEnd}
                  onChange={(e) =>
                    setNewRemittance({ ...newRemittance, periodEnd: e.target.value })
                  }
                />
              </div>
            </div>

            <div className="flex flex-col space-y-1.5">
              <label className="text-sm font-medium">Select Orders</label>
              <select
                multiple
                className="w-full rounded-xl border border-slate-200 p-2 h-32 bg-white text-sm"
                value={newRemittance.selectedOrders.map((o) => o.orderId)}
                onChange={(e) => {
                  const selectedOptions = Array.from(e.target.selectedOptions).map((o) => {
                    const order = orders.find((ord) => ord.id === o.value)
                    return { orderId: order.id, expectedAmount: order.cost }
                  })
                  setNewRemittance({
                    ...newRemittance,
                    selectedOrders: selectedOptions
                  })
                }}
              >
                {orders.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.id.slice(0, 8)} — ₦{o.serviceCharge}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <DialogFooter className="mt-2">
            <Button variant="outline" onClick={() => setOpenCreateModal(false)}>
              Cancel
            </Button>
            <Button onClick={createRemittance}>Create</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
