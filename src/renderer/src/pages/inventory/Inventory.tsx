import { useEffect, useState } from 'react'
import {
  AlertTriangle,
  Check,
  Minus,
  Package,
  Plus,
  Save,
  Search,
  Warehouse as WarehouseIcon,
  X
} from 'lucide-react'
import { toast } from 'react-toastify'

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
import { MetricCard } from '@renderer/components/MetricCard'
import { InventoryAddModal } from './inventoryAddModal'
import { Vendor } from '../clients/vip'

type DeltaMode = 'add' | 'remove'

interface InlinePanel {
  mode: DeltaMode
  delta: number
}

interface BulkBarProps {
  selectedCount: number
  onClear: () => void
  bulkDelta: number
  onBulkDeltaChange: (v: number) => void
  onBulkAdd: () => void
  onBulkRemove: () => void
  isBulkLoading: boolean
}

function BulkActionBar({
  selectedCount,
  onClear,
  bulkDelta,
  onBulkDeltaChange,
  onBulkAdd,
  onBulkRemove,
  isBulkLoading
}: BulkBarProps) {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-primary/15 bg-primary/[0.04] px-4 py-2.5">
      <span className="inline-flex items-center gap-2 text-sm font-semibold text-primary">
        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-accent text-[11px] font-bold text-[#032C4C]">
          {selectedCount}
        </span>
        item{selectedCount !== 1 ? 's' : ''} selected
      </span>

      <div className="ml-auto flex flex-wrap items-center gap-2">
        <Input
          type="number"
          value={bulkDelta || ''}
          onChange={(e) => onBulkDeltaChange(parseInt(e.target.value) || 0)}
          placeholder="Qty"
          className="h-8 w-20 bg-white text-center"
          min={1}
        />
        <Button size="sm" variant="default" onClick={onBulkAdd} disabled={isBulkLoading}>
          <Plus className="size-3.5" />
          Add to all
        </Button>
        <Button size="sm" variant="destructive" onClick={onBulkRemove} disabled={isBulkLoading}>
          <Minus className="size-3.5" />
          Remove
        </Button>
        <Button size="sm" variant="ghost" onClick={onClear} disabled={isBulkLoading}>
          <X className="size-3.5" />
          Clear
        </Button>
      </div>
    </div>
  )
}

export default function Inventory() {
  const [clients, setClients] = useState<Vendor[]>([])
  const [warehouses, setWarehouses] = useState<any[]>([])
  const [products, setProducts] = useState<any[]>([])
  const [inventories, setInventories] = useState<any[]>([])
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'low' | 'in'>('all')
  const [warehouseFilter, setWarehouseFilter] = useState<'all' | string>('all')
  const [vendorFilter, setVendorFilter] = useState<'all' | string>('all')
  const [currentPage, setCurrentPage] = useState(1)
  const pageSize = 10

  const [stats, setStats] = useState<{
    totalItemsInStock: any
    lowStockItems: number
    threshold: number
  }>({ lowStockItems: 0, threshold: 0, totalItemsInStock: 0 })

  const [editableQuantities, setEditableQuantities] = useState<{ [key: string]: number }>({})
  const [inlinePanels, setInlinePanels] = useState<{ [key: string]: InlinePanel | null }>({})
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [bulkDelta, setBulkDelta] = useState(0)
  const [isBulkLoading, setIsBulkLoading] = useState(false)

  const loadClients = async () => {
    try {
      const list = await window.api.listVendors()
      setClients(list.data || [])
    } catch (err) {
      console.error(err)
      toast.error('Failed to load clients.')
    }
  }

  const loadWarehouses = async () => {
    try {
      const list = await window.api.listWarehouses()
      setWarehouses(list.data || [])
    } catch (err) {
      console.error(err)
      toast.error('Failed to load warehouses.')
    }
  }

  const loadProducts = async () => {
    try {
      const list = await window.api.listProducts()
      setProducts(list.data || [])
    } catch (err) {
      console.error(err)
      toast.error('Failed to load products')
    }
  }

  const loadInventories = async () => {
    try {
      const list = await window.api.listInventory()
      const items = list.data?.items || []
      setInventories(items)
      const qtyMap: { [key: string]: number } = {}
      items.forEach((item: any) => {
        qtyMap[item.id] = item.quantity
      })
      setEditableQuantities(qtyMap)
      setStats(list.data?.stats || { lowStockItems: 0, threshold: 10, totalItemsInStock: 0 })
    } catch (err) {
      console.error(err)
      toast.error('Failed to load inventories')
    }
  }

  useEffect(() => {
    loadClients()
    loadWarehouses()
    loadProducts()
    loadInventories()
  }, [])

  useEffect(() => {
    setCurrentPage(1)
  }, [searchQuery, statusFilter, warehouseFilter, vendorFilter])

  const getStatusConfig = (quantity: number) => {
    if (quantity <= 10) return { label: 'Low Stock', variant: 'destructive' as const }
    return { label: 'In Stock', variant: 'success' as const }
  }

  const filteredInventories = inventories.filter((item) => {
    const query = searchQuery.toLowerCase()
    const matchesSearch =
      item.vendor?.companyName?.toLowerCase().includes(query) ||
      item.product?.name?.toLowerCase().includes(query) ||
      item.product?.sku?.toLowerCase().includes(query) ||
      item.warehouse?.name?.toLowerCase().includes(query)

    const matchesStatus =
      statusFilter === 'all'
        ? true
        : statusFilter === 'low'
          ? item.quantity <= 10
          : item.quantity > 10

    const matchesWarehouse =
      warehouseFilter === 'all' ? true : item.warehouse?.id === warehouseFilter
    const matchesVendor = vendorFilter === 'all' ? true : item.vendor?.id === vendorFilter

    return matchesSearch && matchesStatus && matchesWarehouse && matchesVendor
  })

  const totalPages = Math.max(1, Math.ceil(filteredInventories.length / pageSize))
  const paginatedInventories = filteredInventories.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  )

  const handleSaveQuantity = async (inventoryId: string) => {
    const newQuantity = editableQuantities[inventoryId]
    if (newQuantity == null || newQuantity < 0) {
      toast.error('Please enter a valid quantity')
      return
    }
    try {
      await window.api.updateInventoryQuanity({ inventoryId, quantity: newQuantity })
      toast.success('Quantity updated')
      loadInventories()
    } catch (err) {
      console.error(err)
      toast.error('Failed to update quantity')
    }
  }

  const openPanel = (inventoryId: string, mode: DeltaMode) => {
    setInlinePanels((prev) => ({ ...prev, [inventoryId]: { mode, delta: 0 } }))
  }

  const closePanel = (inventoryId: string) => {
    setInlinePanels((prev) => ({ ...prev, [inventoryId]: null }))
  }

  const setPanelDelta = (inventoryId: string, delta: number) => {
    setInlinePanels((prev) => {
      const panel = prev[inventoryId]
      if (!panel) return prev
      return { ...prev, [inventoryId]: { ...panel, delta } }
    })
  }

  const confirmPanel = async (inventoryId: string) => {
    const panel = inlinePanels[inventoryId]
    if (!panel || panel.delta <= 0) {
      toast.error('Please enter a quantity greater than 0')
      return
    }

    const currentQty = editableQuantities[inventoryId] ?? 0
    const newQuantity =
      panel.mode === 'add' ? currentQty + panel.delta : Math.max(0, currentQty - panel.delta)

    if (panel.mode === 'remove' && panel.delta > currentQty) {
      toast.error(`Cannot remove more than current stock (${currentQty})`)
      return
    }

    try {
      await window.api.updateInventoryQuanity({ inventoryId, quantity: newQuantity })
      toast.success(
        panel.mode === 'add'
          ? `Added ${panel.delta} unit${panel.delta !== 1 ? 's' : ''}`
          : `Removed ${panel.delta} unit${panel.delta !== 1 ? 's' : ''}`
      )
      closePanel(inventoryId)
      loadInventories()
    } catch (err) {
      console.error(err)
      toast.error('Failed to update stock')
    }
  }

  const allPageIds = paginatedInventories.map((i) => i.id)
  const allPageSelected = allPageIds.length > 0 && allPageIds.every((id) => selectedIds.has(id))
  const somePageSelected = allPageIds.some((id) => selectedIds.has(id))

  const toggleSelectAll = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (allPageSelected) {
        allPageIds.forEach((id) => next.delete(id))
      } else {
        allPageIds.forEach((id) => next.add(id))
      }
      return next
    })
  }

  const toggleSelectRow = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })
  }

  const handleBulkUpdate = async (mode: DeltaMode) => {
    if (!bulkDelta || bulkDelta <= 0) {
      toast.error('Please enter a quantity greater than 0')
      return
    }

    const ids = Array.from(selectedIds)
    if (mode === 'remove') {
      const invalid = ids.filter((id) => bulkDelta > (editableQuantities[id] ?? 0))
      if (invalid.length > 0) {
        const names = invalid
          .map((id) => inventories.find((i) => i.id === id)?.product?.name ?? id)
          .join(', ')
        toast.error(`Cannot remove ${bulkDelta} from: ${names} (insufficient stock)`)
        return
      }
    }

    setIsBulkLoading(true)
    let successCount = 0
    let failCount = 0

    await Promise.all(
      ids.map(async (inventoryId) => {
        const currentQty = editableQuantities[inventoryId] ?? 0
        const newQuantity =
          mode === 'add' ? currentQty + bulkDelta : Math.max(0, currentQty - bulkDelta)
        try {
          await window.api.updateInventoryQuanity({ inventoryId, quantity: newQuantity })
          successCount++
        } catch {
          failCount++
        }
      })
    )

    setIsBulkLoading(false)
    if (successCount > 0) {
      toast.success(
        `${mode === 'add' ? 'Added' : 'Removed'} ${bulkDelta} unit${bulkDelta !== 1 ? 's' : ''} ${mode === 'add' ? 'to' : 'from'} ${successCount} item${successCount !== 1 ? 's' : ''}`
      )
    }
    if (failCount > 0) {
      toast.error(`Failed to update ${failCount} item${failCount !== 1 ? 's' : ''}`)
    }

    setSelectedIds(new Set())
    setBulkDelta(0)
    loadInventories()
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-primary">Inventory Management</h2>
          <p className="text-sm text-muted-foreground mt-0.5">
            Track product stock levels across warehouses and perform bulk adjustments
          </p>
        </div>
        <InventoryAddModal
          vendors={clients}
          onSuccess={() => {
            loadInventories()
            loadWarehouses()
          }}
          warehouses={warehouses}
          products={products}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <MetricCard
          title="Total Units in Stock"
          value={Number(stats?.totalItemsInStock || 0).toLocaleString()}
          icon={Package}
        />
        <MetricCard
          title="Low Stock Items"
          value={stats?.lowStockItems ?? 0}
          icon={AlertTriangle}
          variant="warning"
        />
        <MetricCard
          title="Active Warehouses"
          value={warehouses.length}
          icon={WarehouseIcon}
          variant="success"
        />
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div>
            <CardTitle className="text-base">Current Stock</CardTitle>
            <CardDescription>{filteredInventories.length} inventory records</CardDescription>
          </div>

          <div className="flex flex-col sm:flex-row flex-wrap gap-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-4 text-slate-400" />
              <Input
                placeholder="Search vendor, product, SKU..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 sm:w-60 bg-slate-50/70"
              />
            </div>

            <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as any)}>
              <SelectTrigger className="sm:w-36 bg-slate-50/70">
                <SelectValue placeholder="Stock status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Stock</SelectItem>
                <SelectItem value="in">In Stock</SelectItem>
                <SelectItem value="low">Low Stock</SelectItem>
              </SelectContent>
            </Select>

            <Select value={warehouseFilter} onValueChange={setWarehouseFilter}>
              <SelectTrigger className="sm:w-40 bg-slate-50/70">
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

            <Select value={vendorFilter} onValueChange={setVendorFilter}>
              <SelectTrigger className="sm:w-40 bg-slate-50/70">
                <SelectValue placeholder="Vendor" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Vendors</SelectItem>
                {clients.map((v) => (
                  <SelectItem key={v.id} value={v.id}>
                    {v.companyName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardHeader>

        <CardContent>
          {selectedIds.size > 0 && (
            <BulkActionBar
              selectedCount={selectedIds.size}
              onClear={() => {
                setSelectedIds(new Set())
                setBulkDelta(0)
              }}
              bulkDelta={bulkDelta}
              onBulkDeltaChange={setBulkDelta}
              onBulkAdd={() => handleBulkUpdate('add')}
              onBulkRemove={() => handleBulkUpdate('remove')}
              isBulkLoading={isBulkLoading}
            />
          )}

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-10">
                  <input
                    type="checkbox"
                    className="h-4 w-4 cursor-pointer rounded border-slate-300 accent-[#032C4C]"
                    checked={allPageSelected}
                    ref={(el) => {
                      if (el) el.indeterminate = somePageSelected && !allPageSelected
                    }}
                    onChange={toggleSelectAll}
                    title="Select all on this page"
                  />
                </TableHead>
                <TableHead>Vendor</TableHead>
                <TableHead>Product</TableHead>
                <TableHead>SKU</TableHead>
                <TableHead>Warehouse</TableHead>
                <TableHead className="text-center">Quantity</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-center">Quick Adjust</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginatedInventories.map((item) => {
                const panel = inlinePanels[item.id] ?? null
                const currentQty = editableQuantities[item.id] ?? item.quantity
                const isSelected = selectedIds.has(item.id)
                const statusCfg = getStatusConfig(currentQty)

                return (
                  <TableRow
                    key={item.id}
                    className={isSelected ? 'bg-primary/[0.04]' : undefined}
                  >
                    <TableCell>
                      <input
                        type="checkbox"
                        className="h-4 w-4 cursor-pointer rounded border-slate-300 accent-[#032C4C]"
                        checked={isSelected}
                        onChange={() => toggleSelectRow(item.id)}
                      />
                    </TableCell>
                    <TableCell className="font-semibold text-primary">
                      {item.vendor?.companyName}
                    </TableCell>
                    <TableCell className="font-medium text-slate-800">
                      {item.product?.name}
                    </TableCell>
                    <TableCell>
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-600">
                        {item.product?.sku || '—'}
                      </span>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="text-primary">
                        {item.warehouse?.name}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        <Input
                          type="number"
                          value={currentQty}
                          onChange={(e) =>
                            setEditableQuantities((prev) => ({
                              ...prev,
                              [item.id]: parseInt(e.target.value) || 0
                            }))
                          }
                          className="h-8 w-20 text-center tabular-nums"
                          min={0}
                        />
                        <Button
                          size="icon-sm"
                          variant="outline"
                          onClick={() => handleSaveQuantity(item.id)}
                          title="Save quantity"
                        >
                          <Save className="size-3.5 text-primary" />
                        </Button>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={statusCfg.variant}>{statusCfg.label}</Badge>
                    </TableCell>
                    <TableCell className="text-center">
                      {panel ? (
                        <div className="flex flex-wrap items-center justify-center gap-1.5">
                          <Badge
                            variant={panel.mode === 'add' ? 'default' : 'destructive'}
                            className="cursor-pointer select-none px-2 py-1 text-[11px]"
                            onClick={() =>
                              setInlinePanels((prev) => ({
                                ...prev,
                                [item.id]: {
                                  ...panel,
                                  mode: panel.mode === 'add' ? 'remove' : 'add'
                                }
                              }))
                            }
                            title="Toggle add / remove"
                          >
                            {panel.mode === 'add' ? (
                              <>
                                <Plus className="size-3" /> Add
                              </>
                            ) : (
                              <>
                                <Minus className="size-3" /> Remove
                              </>
                            )}
                          </Badge>
                          <Input
                            type="number"
                            placeholder="Qty"
                            value={panel.delta || ''}
                            onChange={(e) => setPanelDelta(item.id, parseInt(e.target.value) || 0)}
                            className="h-8 w-16 text-center"
                            min={1}
                            autoFocus
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') confirmPanel(item.id)
                              if (e.key === 'Escape') closePanel(item.id)
                            }}
                          />
                          <Button
                            size="icon-sm"
                            variant={panel.mode === 'add' ? 'default' : 'destructive'}
                            onClick={() => confirmPanel(item.id)}
                            title="Confirm"
                          >
                            <Check className="size-3.5" />
                          </Button>
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            onClick={() => closePanel(item.id)}
                            title="Cancel"
                          >
                            <X className="size-3.5" />
                          </Button>
                        </div>
                      ) : (
                        <div className="flex items-center justify-center gap-1.5">
                          <Button
                            size="icon-sm"
                            variant="outline"
                            onClick={() => openPanel(item.id, 'add')}
                            title="Add stock"
                            className="hover:border-primary/40 hover:text-primary"
                          >
                            <Plus className="size-3.5" />
                          </Button>
                          <Button
                            size="icon-sm"
                            variant="outline"
                            onClick={() => openPanel(item.id, 'remove')}
                            title="Remove stock"
                            disabled={currentQty === 0}
                            className="hover:border-rose-300 hover:text-rose-600"
                          >
                            <Minus className="size-3.5" />
                          </Button>
                        </div>
                      )}
                    </TableCell>
                  </TableRow>
                )
              })}

              {filteredInventories.length === 0 && (
                <TableRow>
                  <TableCell colSpan={8} className="py-10 text-center text-muted-foreground">
                    No inventory items found
                  </TableCell>
                </TableRow>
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
