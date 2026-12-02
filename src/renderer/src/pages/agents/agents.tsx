'use client'

import { useEffect, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { yupResolver } from '@hookform/resolvers/yup'
import * as yup from 'yup'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts'
import { Pencil, Plus, Search, Trash2, TrendingUp, UserCheck, Users } from 'lucide-react'
import { toast } from 'react-toastify'

import { AgentWithRelations } from '@renderer/types/models'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@renderer/components/ui/card'
import { Button } from '@renderer/components/ui/button'
import { Badge } from '@renderer/components/ui/badge'
import { MetricCard } from '@renderer/components/MetricCard'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@renderer/components/ui/table'
import { Avatar, AvatarFallback } from '@renderer/components/ui/avatar'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@renderer/components/ui/dialog'
import { Input } from '@renderer/components/ui/input'
import { Label } from '@renderer/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@renderer/components/ui/select'
import EditAgentModal from './editagents'

const agentSchema = yup.object({
  name: yup.string().required('Agent name is required'),
  email: yup.string().email('Invalid email').required('Email is required'),
  phone: yup.string().required('Phone is required'),
  warehouse: yup.string().required('Select a warehouse'),
  status: yup.string().oneOf(['active', 'inactive']).required('Status is required')
})

type AgentFormValues = {
  name: string
  email: string
  phone: string
  warehouse: string
  status: 'active' | 'inactive'
}

type AgentTypes = AgentWithRelations

export default function AgentList() {
  const [agents, setAgents] = useState<AgentTypes[]>([])
  const [openAdd, setOpenAdd] = useState(false)
  const [openEdit, setOpenEdit] = useState(false)
  const [selectedAgent, setSelectedAgent] = useState<any>(null)
  const [warehouses, setWarehouses] = useState<any[]>([])
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all')
  const [warehouseFilter, setWarehouseFilter] = useState<'all' | string>('all')
  const [reportPeriod, setReportPeriod] = useState<'weekly' | 'monthly'>('weekly')
  const [currentPage, setCurrentPage] = useState(1)
  const pageSize = 10

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors }
  } = useForm<AgentFormValues>({
    // @ts-ignore
    resolver: yupResolver(agentSchema),
    defaultValues: {
      email: '',
      name: '',
      phone: '',
      status: 'active',
      warehouse: ''
    }
  })

  const refreshAgents = async () => {
    const d = await window.api.listAgents()
    setAgents(d.data || [])
  }

  const submitHandler = async (data: AgentFormValues) => {
    try {
      const { name, warehouse, ...rest } = data
      const result = await window.api.createAgent({
        ...rest,
        fullName: name,
        warehouseId: warehouse
      })

      if (result.error) {
        toast.error(result.error)
        return
      }

      toast.success('Agent added successfully')
      await refreshAgents()
      reset()
      setOpenAdd(false)
    } catch (error) {
      console.error(error)
    }
  }

  const handleEdit = (agent: AgentTypes) => {
    setSelectedAgent(agent)
    setOpenEdit(true)
  }

  useEffect(() => {
    window.api
      .listWarehouses()
      .then((data) => setWarehouses(data.data || []))
      .catch((err) => console.error('Failed to fetch warehouses:', err))
    refreshAgents().catch((err) => console.error('Failed to fetch agents:', err))
  }, [])

  const submitEditHandler = async (data: AgentFormValues) => {
    if (!selectedAgent) return
    try {
      const { name, warehouse, ...rest } = data
      const updated = await window.api.updateAgent(selectedAgent.id, {
        ...rest,
        fullName: name,
        warehouseId: warehouse
      })
      if (updated.error) {
        toast.error(updated.error)
        return
      }
      await refreshAgents()
      setOpenEdit(false)
      toast.success('Agent updated')
    } catch (err) {
      console.error(err)
    }
  }

  const handleDelete = async (id: string) => {
    try {
      await window.api.deleteAgent(id)
      await refreshAgents()
      setOpenEdit(false)
      toast.success('Agent deleted')
    } catch (err) {
      console.error(err)
      toast.error('Failed to delete agent')
    }
  }

  const filterOrdersByPeriod = (orders: any[]) => {
    const now = new Date()
    if (reportPeriod === 'weekly') {
      const weekStart = new Date(now)
      weekStart.setDate(now.getDate() - now.getDay())
      return orders.filter((o) => new Date(o.createdAt) >= weekStart)
    }
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)
    return orders.filter((o) => new Date(o.createdAt) >= monthStart)
  }

  const chartData = agents.map((agent) => {
    const filteredOrders = filterOrdersByPeriod(agent?.deliveryOrders || [])
    const assigned = filteredOrders.length
    const completed = filteredOrders.filter((o) =>
      ['COMPLETED', 'DELIVERED'].includes((o.status || '').toUpperCase())
    ).length
    const failed = filteredOrders.filter((o) =>
      ['CANCELLED', 'FAILED'].includes((o.status || '').toUpperCase())
    ).length
    return { name: agent.fullName, assigned, completed, failed }
  })

  useEffect(() => {
    setCurrentPage(1)
  }, [searchQuery, statusFilter, warehouseFilter])

  const filteredAgents = agents.filter((agent) => {
    const query = searchQuery.toLowerCase()
    const matchesSearch =
      agent.fullName?.toLowerCase().includes(query) ||
      agent.email?.toLowerCase().includes(query) ||
      agent.phone?.toLowerCase().includes(query) ||
      agent.warehouse?.name?.toLowerCase().includes(query)
    const matchesStatus = statusFilter === 'all' ? true : agent.status === statusFilter
    const matchesWarehouse =
      warehouseFilter === 'all' ? true : agent.warehouse?.id === warehouseFilter
    return matchesSearch && matchesStatus && matchesWarehouse
  })

  const totalPages = Math.max(1, Math.ceil(filteredAgents.length / pageSize))
  const paginatedAgents = filteredAgents.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  )

  const activeCount = agents.filter((ag) => ag.status === 'active').length
  const totalAssigned = chartData.reduce((s, a) => s + a.assigned, 0)
  const totalCompleted = chartData.reduce((s, a) => s + a.completed, 0)
  const completionRate =
    totalAssigned > 0 ? Math.round((totalCompleted / totalAssigned) * 100) : 0

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-primary">Delivery Agents</h2>
          <p className="text-sm text-muted-foreground mt-0.5">
            Manage field agents, warehouse assignments, and delivery performance
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Select
            value={reportPeriod}
            onValueChange={(value) => setReportPeriod(value as 'weekly' | 'monthly')}
          >
            <SelectTrigger className="w-36 bg-white">
              <SelectValue placeholder="Period" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="weekly">This Week</SelectItem>
              <SelectItem value="monthly">This Month</SelectItem>
            </SelectContent>
          </Select>

          <Button onClick={() => setOpenAdd(true)}>
            <Plus className="size-4" />
            Add Agent
          </Button>
        </div>
      </div>

      {/* Stat Cards */}
      <div className="grid gap-4 sm:grid-cols-3">
        <MetricCard title="Total Agents" value={agents.length} icon={Users} />
        <MetricCard title="Active Agents" value={activeCount} icon={UserCheck} variant="success" />
        <MetricCard
          title="Completion Rate"
          value={`${completionRate}%`}
          icon={TrendingUp}
          variant="warning"
        />
      </div>

      {/* Performance Chart */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-base">Agent Performance</CardTitle>
            <CardDescription>
              Assigned vs. completed vs. failed deliveries ({reportPeriod})
            </CardDescription>
          </div>
          <div className="hidden sm:flex items-center gap-4 text-xs font-medium text-slate-600">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#032C4C]" />
              Assigned
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-accent" />
              Completed
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
              Failed
            </span>
          </div>
        </CardHeader>
        <CardContent>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                <XAxis
                  dataKey="name"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#64748B', fontSize: 12 }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#64748B', fontSize: 12 }}
                  allowDecimals={false}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(3, 44, 76, 0.04)' }}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #E2E8F0',
                    borderRadius: '12px',
                    boxShadow: '0 8px 24px rgba(3, 44, 76, 0.08)',
                    fontSize: '12.5px'
                  }}
                />
                <Legend wrapperStyle={{ display: 'none' }} />
                <Bar dataKey="assigned" fill="#032C4C" name="Assigned" radius={[6, 6, 0, 0]} barSize={16} />
                <Bar
                  dataKey="completed"
                  fill="oklch(0.73 0.13 70)"
                  name="Completed"
                  radius={[6, 6, 0, 0]}
                  barSize={16}
                />
                <Bar dataKey="failed" fill="#E11D48" name="Failed" radius={[6, 6, 0, 0]} barSize={16} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      {/* Agents Directory Table */}
      <Card>
        <CardHeader className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <CardTitle className="text-base">All Agents</CardTitle>
            <CardDescription>{filteredAgents.length} agents matching filters</CardDescription>
          </div>

          <div className="flex flex-col sm:flex-row flex-wrap gap-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-4 text-slate-400" />
              <Input
                placeholder="Search name, email, phone..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 sm:w-64 bg-slate-50/70"
              />
            </div>

            <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as any)}>
              <SelectTrigger className="sm:w-36 bg-slate-50/70">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="inactive">Inactive</SelectItem>
              </SelectContent>
            </Select>

            <Select value={warehouseFilter} onValueChange={(v) => setWarehouseFilter(v)}>
              <SelectTrigger className="sm:w-44 bg-slate-50/70">
                <SelectValue placeholder="Warehouse" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Warehouses</SelectItem>
                {warehouses.map((w) => (
                  <SelectItem key={w.id} value={w.id}>
                    {w.name}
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
                <TableHead>Agent</TableHead>
                <TableHead>Contact</TableHead>
                <TableHead>Warehouse</TableHead>
                <TableHead>Completion</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginatedAgents.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-10 text-center text-muted-foreground">
                    No agents found
                  </TableCell>
                </TableRow>
              ) : (
                paginatedAgents.map((agent) => {
                  const periodOrders = filterOrdersByPeriod(agent.deliveryOrders || [])
                  const assigned = periodOrders.length
                  const completed = periodOrders.filter((o) =>
                    ['COMPLETED', 'DELIVERED'].includes((o.status || '').toUpperCase())
                  ).length
                  const pct = assigned > 0 ? Math.round((completed / assigned) * 100) : 0
                  const initials = (agent.fullName || 'AG')
                    .split(' ')
                    .map((n) => n[0])
                    .join('')
                    .slice(0, 2)
                    .toUpperCase()

                  return (
                    <TableRow key={agent.id}>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <Avatar className="h-9 w-9 border border-primary/10">
                            <AvatarFallback className="bg-primary/[0.08] text-xs font-semibold text-primary">
                              {initials}
                            </AvatarFallback>
                          </Avatar>
                          <div>
                            <p className="font-semibold text-primary">{agent.fullName}</p>
                            <p className="text-xs text-muted-foreground">{agent.email}</p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="tabular-nums text-slate-600">{agent.phone}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className="font-medium text-primary">
                          {agent.warehouse?.name || 'Unassigned'}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2.5">
                          <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full rounded-full bg-accent"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="text-xs font-medium text-slate-600 tabular-nums">
                            {completed}/{assigned} ({pct}%)
                          </span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={agent.status === 'active' ? 'success' : 'destructive'}
                          className="capitalize"
                        >
                          {agent.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            onClick={() => handleEdit(agent)}
                            title="Edit agent"
                          >
                            <Pencil className="size-4 text-slate-600" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            onClick={() => handleDelete(agent.id)}
                            title="Delete agent"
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

      {/* Add Agent Modal */}
      <Dialog open={openAdd} onOpenChange={setOpenAdd}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-primary">Add Delivery Agent</DialogTitle>
            <DialogDescription>Assign a new agent to a warehouse hub.</DialogDescription>
          </DialogHeader>
          {/* @ts-ignore */}
          <form className="space-y-4 mt-2" onSubmit={handleSubmit(submitHandler)}>
            <div className="space-y-1.5">
              <Label>Full Name</Label>
              <Input placeholder="Agent full name" {...register('name')} />
              {errors.name && <p className="text-rose-600 text-xs">{errors.name.message}</p>}
            </div>

            <div className="space-y-1.5">
              <Label>Email</Label>
              <Input placeholder="agent@company.com" {...register('email')} />
              {errors.email && <p className="text-rose-600 text-xs">{errors.email.message}</p>}
            </div>

            <div className="space-y-1.5">
              <Label>Phone</Label>
              <Input placeholder="+234..." {...register('phone')} />
              {errors.phone && <p className="text-rose-600 text-xs">{errors.phone.message}</p>}
            </div>

            <div className="space-y-1.5">
              <Label>Assigned Warehouse</Label>
              <Select
                value={watch().warehouse}
                onValueChange={(value) => {
                  setValue('warehouse', value, {
                    shouldDirty: true,
                    shouldTouch: true,
                    shouldValidate: true
                  })
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select Warehouse" />
                </SelectTrigger>
                <SelectContent>
                  {warehouses.map((w) => (
                    <SelectItem key={w.id} value={w.id}>
                      {w.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.warehouse && (
                <p className="text-rose-600 text-xs">{errors.warehouse.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label>Status</Label>
              <Select value={watch().status} onValueChange={(v) => setValue('status', v as any)}>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="inactive">Inactive</SelectItem>
                </SelectContent>
              </Select>
              {errors.status && <p className="text-rose-600 text-xs">{errors.status.message}</p>}
            </div>

            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" onClick={() => setOpenAdd(false)}>
                Cancel
              </Button>
              <Button type="submit">Add Agent</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <EditAgentModal
        agent={selectedAgent}
        onDelete={handleDelete}
        onOpenChange={setOpenEdit}
        open={openEdit}
        onSave={(data) => {
          submitEditHandler(data)
        }}
        warehouses={warehouses}
      />
    </div>
  )
}
