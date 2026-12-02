'use client'

import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { yupResolver } from '@hookform/resolvers/yup'
import * as yup from 'yup'
import {
  ArrowLeftRight,
  CheckCircle,
  Eye,
  FileEdit,
  MapPin,
  Package,
  Plus,
  Search,
  Trash2,
  Users,
  Warehouse as WarehouseIcon
} from 'lucide-react'
import { toast } from 'react-toastify'

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@renderer/components/ui/card'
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
import { Textarea } from '@renderer/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@renderer/components/ui/select'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList
} from '@renderer/components/ui/command'
import { Checkbox } from '@renderer/components/ui/checkbox'
import EditWarehouseModal from './editwarehousemodal'

const warehouseSchema = yup.object({
  name: yup.string().required('Warehouse name is required'),
  location: yup.string().required('Location is required'),
  capacity: yup.number().required('Capacity is required'),
  description: yup.string().required('Description is required')
})

type WarehouseFormValues = yup.InferType<typeof warehouseSchema>

export default function WarehouseList() {
  const [warehouses, setWarehouses] = useState<any[]>([])
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'full'>('all')

  const [openView, setOpenView] = useState(false)
  const [selectedWarehouse, setSelectedWarehouse] = useState<any>(null)
  const [openAdd, setOpenAdd] = useState(false)
  const [openEdit, setOpenEdit] = useState(false)

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors }
  } = useForm<WarehouseFormValues>({
    resolver: yupResolver(warehouseSchema)
  })

  const [openTransfer, setOpenTransfer] = useState(false)
  const [transferProducts, setTransferProducts] = useState<any[]>([])
  const [selectedProducts, setSelectedProducts] = useState<any[]>([])
  const [selectedSourceWarehouse, setSelectedSourceWarehouse] = useState<string | null>(null)
  const [selectedDestinationWarehouse, setSelectedDestinationWarehouse] = useState<string | null>(
    null
  )
  const [currentPage, setCurrentPage] = useState(1)
  const itemsPerPage = 10
  const [transferNote, setTransferNote] = useState('')

  useEffect(() => {
    const fetchProducts = async () => {
      if (!selectedSourceWarehouse) return
      try {
        const result = await window.api.listWarehouseProducts(selectedSourceWarehouse)
        setTransferProducts(result.data || [])
      } catch (err) {
        console.error('Failed to fetch products:', err)
      }
    }
    fetchProducts()
  }, [selectedSourceWarehouse])

  const handleStockTransfer = async () => {
    if (!selectedSourceWarehouse || !selectedDestinationWarehouse || selectedProducts.length <= 0) {
      toast.error('Please fill all fields with valid values.')
      return
    }

    try {
      const result = await window.api.transferStock({
        fromWarehouseId: selectedSourceWarehouse,
        toWarehouseId: selectedDestinationWarehouse,
        products: selectedProducts,
        note: transferNote
      })

      if (result.error) {
        toast.error(result.error)
        return
      }

      toast.success('Stock transfer successful!')
      setOpenTransfer(false)
      setSelectedSourceWarehouse(null)
      setSelectedDestinationWarehouse(null)
      setSelectedProducts([])
      setTransferNote('')
    } catch (err) {
      console.error('Failed to transfer stock:', err)
      toast.error('Stock transfer failed')
    }
  }

  const refreshWarehouses = async () => {
    const d = await window.api.listWarehouses()
    setWarehouses(d.data || [])
  }

  const handleAddWarehouse = async (data: WarehouseFormValues) => {
    try {
      const result = await window.api.createWarehouse(data as any)
      if (result.error) {
        toast.error(result.error)
        return
      }
      toast.success('Warehouse added successfully')
      await refreshWarehouses()
      setOpenAdd(false)
      reset()
    } catch (err) {
      console.error('Failed to add warehouse:', err)
    }
  }

  useEffect(() => {
    setCurrentPage(1)
  }, [searchQuery, statusFilter])

  const handleSubmitEdit = async (data: any) => {
    try {
      const result = await window.api.updateWarehouse(selectedWarehouse.id, data)
      if (result.error) {
        toast.error(result.error)
        return
      }
      toast.success('Warehouse updated')
      await refreshWarehouses()
      setOpenEdit(false)
      reset()
    } catch (err) {
      console.error('Failed to update warehouse:', err)
    }
  }

  const handleEdit = (warehouse: any) => {
    setSelectedWarehouse(warehouse)
    setOpenEdit(true)
  }

  const handleDelete = async (id: string) => {
    try {
      const result = await window.api.deleteWarehouse(id)
      if (result.error) {
        toast.error(result.error)
        return
      }
      toast.success('Warehouse deleted')
      await refreshWarehouses()
      setOpenEdit(false)
    } catch (err) {
      console.error('Failed to delete warehouse:', err)
    }
  }

  useEffect(() => {
    refreshWarehouses().catch((err) => console.error('Failed to fetch warehouses:', err))
  }, [])

  const handleView = (warehouse: any) => {
    setSelectedWarehouse(warehouse)
    setOpenView(true)
  }

  const totalCapacity = warehouses.reduce((sum, w) => sum + Number(w.capacity || 0), 0)
  const avgUtilization =
    warehouses.length > 0
      ? (warehouses.reduce((sum, w) => {
          const cap = Number(w.capacity || 0)
          return sum + (cap > 0 ? Number(w.items || 0) / cap : 0)
        }, 0) /
          warehouses.length) *
        100
      : 0

  const filteredWarehouses = warehouses.filter((wh) => {
    const q = searchQuery.toLowerCase()
    const matchesSearch =
      wh.name?.toLowerCase().includes(q) ||
      wh.location?.toLowerCase().includes(q) ||
      wh.status?.toLowerCase().includes(q)
    const matchesStatus = statusFilter === 'all' ? true : wh.status === statusFilter
    return matchesSearch && matchesStatus
  })

  const totalPages = Math.max(1, Math.ceil(filteredWarehouses.length / itemsPerPage))
  const paginatedWarehouses = filteredWarehouses.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  )

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-primary">Warehouses</h2>
          <p className="text-sm text-muted-foreground mt-0.5">
            Manage storage facilities, capacity utilization, and inter-warehouse stock transfers
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="outline"
            onClick={() => setOpenTransfer(true)}
            className="border-accent/50 bg-accent/10 text-[#032C4C] hover:bg-accent/20 font-medium"
          >
            <ArrowLeftRight className="size-4" />
            Stock Transfer
          </Button>
          <Button onClick={() => setOpenAdd(true)}>
            <Plus className="size-4" />
            Add Warehouse
          </Button>
        </div>
      </div>

      {/* KPI Metrics */}
      <div className="grid gap-4 sm:grid-cols-3">
        <MetricCard
          title="Total Warehouses"
          value={warehouses.length.toLocaleString()}
          icon={WarehouseIcon}
        />
        <MetricCard
          title="Total Capacity"
          value={totalCapacity.toLocaleString()}
          icon={Package}
          variant="warning"
        />
        <MetricCard
          title="Average Utilization"
          value={`${avgUtilization.toFixed(1)}%`}
          icon={CheckCircle}
          variant="success"
        />
      </div>

      {/* Warehouses Table Card */}
      <Card>
        <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-base">All Warehouses</CardTitle>
            <CardDescription>
              {filteredWarehouses.length} facilit{filteredWarehouses.length === 1 ? 'y' : 'ies'} found
            </CardDescription>
          </div>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-4 text-slate-400" />
              <Input
                placeholder="Search name, location..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 sm:w-64 bg-slate-50/70"
              />
            </div>

            <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as any)}>
              <SelectTrigger className="sm:w-40 bg-slate-50/70">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Statuses</SelectItem>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="full">Full</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>

        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Facility</TableHead>
                <TableHead>Location</TableHead>
                <TableHead>Capacity</TableHead>
                <TableHead>Items Stored</TableHead>
                <TableHead>Agents</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginatedWarehouses.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="py-10 text-center text-muted-foreground">
                    No warehouses found matching your filters
                  </TableCell>
                </TableRow>
              ) : (
                paginatedWarehouses.map((wh) => {
                  const agentCount = wh.agents?.length ?? 0
                  const cap = Number(wh.capacity || 0)
                  const items = Number(wh.items || 0)
                  const pct = cap > 0 ? Math.min(100, Math.round((items / cap) * 100)) : 0

                  return (
                    <TableRow key={wh.id}>
                      <TableCell>
                        <div>
                          <p className="font-semibold text-primary">{wh.name}</p>
                          <p className="text-[11px] font-mono text-slate-400">
                            {wh.id.slice(0, 8).toUpperCase()}
                          </p>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1.5 text-slate-600">
                          <MapPin className="size-3.5 text-accent shrink-0" />
                          <span>{wh.location}</span>
                        </div>
                      </TableCell>
                      <TableCell className="font-medium tabular-nums">
                        {cap.toLocaleString()}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2.5 min-w-[120px]">
                          <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full rounded-full bg-primary transition-all"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="text-xs font-medium text-slate-600 tabular-nums">
                            {items.toLocaleString()}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/[0.06] px-2.5 py-0.5 text-xs font-medium text-primary">
                          <Users className="size-3" />
                          {agentCount}
                        </span>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={wh.status === 'full' ? 'warning' : 'success'}
                          className="capitalize"
                        >
                          {wh.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            onClick={() => handleView(wh)}
                            title="View details"
                          >
                            <Eye className="size-4 text-slate-600" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            onClick={() => handleEdit(wh)}
                            title="Edit warehouse"
                          >
                            <FileEdit className="size-4 text-amber-700" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            onClick={() => handleDelete(wh.id)}
                            title="Delete warehouse"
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

          {/* Pagination */}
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

      {/* Add Warehouse Modal */}
      <Dialog open={openAdd} onOpenChange={setOpenAdd}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-primary">Add Warehouse</DialogTitle>
            <DialogDescription>Register a new storage facility to your network.</DialogDescription>
          </DialogHeader>

          <form className="space-y-4 mt-2" onSubmit={handleSubmit(handleAddWarehouse)}>
            <div className="space-y-1.5">
              <Label>Name</Label>
              <Input placeholder="e.g. Lagos Mainland Hub" {...register('name')} />
              {errors.name && <p className="text-rose-600 text-xs">{errors.name.message}</p>}
            </div>

            <div className="space-y-1.5">
              <Label>Location</Label>
              <Input placeholder="City, State" {...register('location')} />
              {errors.location && (
                <p className="text-rose-600 text-xs">{errors.location.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label>Capacity</Label>
              <Input placeholder="e.g. 8500" {...register('capacity')} type="number" />
              {errors.capacity && (
                <p className="text-rose-600 text-xs">{errors.capacity.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label>Description</Label>
              <Textarea placeholder="Notes about this facility" rows={4} {...register('description')} />
              {errors.description && (
                <p className="text-rose-600 text-xs">{errors.description.message}</p>
              )}
            </div>

            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" onClick={() => setOpenAdd(false)}>
                Cancel
              </Button>
              <Button type="submit">Add Warehouse</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <EditWarehouseModal
        onDelete={handleDelete}
        onOpenChange={setOpenEdit}
        open={openEdit}
        warehouse={selectedWarehouse}
        onSave={handleSubmitEdit}
      />

      {/* View Warehouse Modal */}
      <Dialog open={openView} onOpenChange={setOpenView}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-primary">Warehouse Details</DialogTitle>
            <DialogDescription>Facility metadata and storage overview</DialogDescription>
          </DialogHeader>

          {selectedWarehouse && (
            <div className="mt-2 space-y-3">
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Name</span>
                  <span className="font-semibold text-primary">{selectedWarehouse.name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Location</span>
                  <span className="font-medium">{selectedWarehouse.location}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">ID</span>
                  <span className="font-mono text-xs text-slate-500">{selectedWarehouse.id}</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-slate-200/80 bg-white p-3.5">
                  <p className="text-xs text-muted-foreground">Capacity</p>
                  <p className="mt-1 text-xl font-bold text-primary tabular-nums">
                    {Number(selectedWarehouse.capacity || 0).toLocaleString()}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200/80 bg-white p-3.5">
                  <p className="text-xs text-muted-foreground">Items Stored</p>
                  <p className="mt-1 text-xl font-bold text-primary tabular-nums">
                    {Number(selectedWarehouse.items || 0).toLocaleString()}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50/70 px-4 py-3">
                <span className="text-sm text-muted-foreground">Status</span>
                <Badge
                  variant={selectedWarehouse.status === 'full' ? 'warning' : 'success'}
                  className="capitalize"
                >
                  {selectedWarehouse.status}
                </Badge>
              </div>
            </div>
          )}

          <DialogFooter>
            <Button className="w-full" onClick={() => setOpenView(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Stock Transfer Modal */}
      <Dialog open={openTransfer} onOpenChange={setOpenTransfer}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-primary">Stock Transfer</DialogTitle>
            <DialogDescription>Move inventory between two warehouse locations.</DialogDescription>
          </DialogHeader>

          <div className="space-y-4 mt-2">
            <div className="space-y-1.5">
              <Label>Source Warehouse</Label>
              <Select
                value={selectedSourceWarehouse || ''}
                onValueChange={(value) => setSelectedSourceWarehouse(value)}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select source warehouse" />
                </SelectTrigger>
                <SelectContent>
                  {warehouses.map((wh) => (
                    <SelectItem key={wh.id} value={wh.id}>
                      {wh.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Destination Warehouse</Label>
              <Select
                value={selectedDestinationWarehouse || ''}
                onValueChange={(value) => setSelectedDestinationWarehouse(value)}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select destination warehouse" />
                </SelectTrigger>
                <SelectContent>
                  {warehouses
                    .filter((wh) => wh.id !== selectedSourceWarehouse)
                    .map((wh) => (
                      <SelectItem key={wh.id} value={wh.id}>
                        {wh.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Note (Optional)</Label>
              <Textarea
                value={transferNote}
                onChange={(e) => setTransferNote(e.target.value)}
                rows={2}
                placeholder="Optional note about this transfer"
              />
            </div>

            <div className="space-y-2">
              <Label>Select Products to Transfer</Label>
              <Command className="rounded-xl border border-slate-200">
                <CommandInput placeholder="Search products..." />
                <CommandList>
                  {transferProducts.length === 0 && <CommandEmpty>No products found.</CommandEmpty>}
                  <CommandGroup>
                    {transferProducts.map((product) => {
                      const selected = selectedProducts.find((p) => p.id === product.productId)
                      return (
                        <CommandItem
                          key={product.productId}
                          onSelect={() => {
                            setSelectedProducts((prev) => {
                              if (selected) {
                                return prev.filter((p) => p.id !== product.productId)
                              }
                              return [...prev, { id: product.productId, quantity: 1 }]
                            })
                          }}
                          className="flex items-center justify-between"
                        >
                          <div className="flex items-center gap-2">
                            <Checkbox checked={!!selected} className="h-4 w-4" />
                            <span>{product?.productName}</span>
                          </div>
                          <span className="text-xs text-muted-foreground tabular-nums">
                            Avail: {product.quantity}
                          </span>
                        </CommandItem>
                      )
                    })}
                  </CommandGroup>
                </CommandList>
              </Command>

              {selectedProducts.map((p) => {
                const product = transferProducts.find((prod) => prod.productId === p.id)
                if (!product) return null
                return (
                  <div key={p.id} className="grid items-center gap-1.5 pt-1">
                    <span className="text-xs font-medium text-slate-600">
                      Quantity for {product.productName} (max {product.quantity})
                    </span>
                    <Input
                      type="number"
                      min={1}
                      max={product.quantity}
                      value={p.quantity}
                      onChange={(e) => {
                        const qty = Number(e.target.value)
                        setSelectedProducts((prev) =>
                          prev.map((item) => (item.id === p.id ? { ...item, quantity: qty } : item))
                        )
                      }}
                    />
                  </div>
                )
              })}
            </div>
          </div>

          <DialogFooter className="mt-2">
            <Button variant="outline" onClick={() => setOpenTransfer(false)}>
              Cancel
            </Button>
            <Button onClick={handleStockTransfer}>Transfer Stock</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
