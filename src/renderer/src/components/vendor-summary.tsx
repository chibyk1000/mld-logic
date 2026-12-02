'use client'

import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  Mail,
  MapPin,
  PackagePlus,
  Pencil,
  Phone,
  Search,
  Trash2,
  User
} from 'lucide-react'
import { toast } from 'react-toastify'

import { Card, CardContent, CardHeader, CardTitle } from './ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './ui/table'
import { Badge } from './ui/badge'
import { Button } from './ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from './ui/dialog'
import { Input } from './ui/input'
import { AddProductForm } from '@renderer/pages/clients/AddproductForm'

interface VendorSummaryPageProps {
  vendorSummary: any
  vendorId: string
  loadClients: () => void
}

export function VendorSummaryPage({
  vendorSummary,
  vendorId,
  loadClients
}: VendorSummaryPageProps) {
  const navigate = useNavigate()
  const [isProductDialogOpen, setIsProductDialogOpen] = useState(false)
  const [productSearch, setProductSearch] = useState('')
  const [orderSearch, setOrderSearch] = useState('')
  const [editingProduct, setEditingProduct] = useState<any>(null)
  const [isEditProductOpen, setIsEditProductOpen] = useState(false)

  const getStatusVariant = (status: string): 'success' | 'warning' | 'destructive' | 'secondary' => {
    const s = status?.toLowerCase() || ''
    if (s.includes('active') || s.includes('delivered') || s.includes('paid')) return 'success'
    if (s.includes('pending') || s.includes('partial')) return 'warning'
    if (s.includes('cancelled') || s.includes('inactive')) return 'destructive'
    return 'secondary'
  }

  const filteredProducts = (vendorSummary?.products || []).filter((p: any) => {
    const q = productSearch.toLowerCase()
    return p.name?.toLowerCase().includes(q) || p.sku?.toLowerCase().includes(q)
  })

  const filteredOrders = (vendorSummary?.orders || []).filter((o: any) => {
    const q = orderSearch.toLowerCase()
    return (
      o.id?.toLowerCase().includes(q) ||
      o.clientName?.toLowerCase().includes(q) ||
      o.agentName?.toLowerCase().includes(q) ||
      o.status?.toLowerCase().includes(q)
    )
  })

  return (
    <div className="space-y-6">
      <Dialog open={isEditProductOpen} onOpenChange={setIsEditProductOpen}>
        <DialogContent className="rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-primary">Edit Product</DialogTitle>
          </DialogHeader>
          {editingProduct && (
            <AddProductForm
              vendorId={vendorId}
              defaultValues={editingProduct}
              onClose={() => setIsEditProductOpen(false)}
              onSubmit={async (data) => {
                const res = await window.api.updateProduct(editingProduct.id, data)
                if (res.success) {
                  toast.success('Product updated')
                  setIsEditProductOpen(false)
                  setEditingProduct(null)
                  loadClients()
                } else {
                  toast.error(res.error)
                }
              }}
            />
          )}
        </DialogContent>
      </Dialog>

      {/* Hero Header */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#032C4C] via-[#063A61] to-[#0A4A78] p-6 text-white shadow-[0_8px_28px_rgba(3,44,76,0.15)]">
        <div className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-accent/20 blur-3xl" />

        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => navigate(-1)}
              className="mt-1 bg-white/10 text-white hover:bg-white/20 hover:text-white"
            >
              <ArrowLeft className="size-4" />
            </Button>
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-2xl font-bold tracking-tight">
                  {vendorSummary?.vendor?.companyName ?? 'Vendor Profile'}
                </h1>
                {vendorSummary?.vendor?.status && (
                  <Badge className="bg-accent text-[#032C4C] font-semibold capitalize">
                    {vendorSummary.vendor.status}
                  </Badge>
                )}
              </div>
              <p className="mt-1 text-sm text-white/75">
                Vendor catalog, fulfillment orders, assigned hubs & remittance history
              </p>
            </div>
          </div>

          <Button
            onClick={() => setIsProductDialogOpen(true)}
            className="bg-accent text-[#032C4C] hover:bg-accent/90 font-semibold"
          >
            <PackagePlus className="size-4" />
            Add Product
          </Button>
        </div>
      </div>

      {vendorSummary ? (
        <div className="space-y-6">
          {/* Vendor Contact Info */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Contact & Account Details</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <InfoTile
                  icon={<User className="size-4 text-primary" />}
                  label="Contact Person"
                  value={vendorSummary.vendor.contactName || '—'}
                />
                <InfoTile
                  icon={<Phone className="size-4 text-primary" />}
                  label="Phone"
                  value={vendorSummary.vendor.phone || '—'}
                />
                <InfoTile
                  icon={<Mail className="size-4 text-primary" />}
                  label="Email"
                  value={vendorSummary.vendor.email || '—'}
                />
                <InfoTile
                  icon={<MapPin className="size-4 text-accent" />}
                  label="Address"
                  value={vendorSummary.vendor.address || '—'}
                />
              </div>
            </CardContent>
          </Card>

          {/* Products */}
          <SectionCard
            title="Products"
            count={vendorSummary.products.length}
            toolbar={
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-4 text-slate-400" />
                <Input
                  placeholder="Search product or SKU..."
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  className="pl-9 sm:w-64 bg-slate-50/70"
                />
              </div>
            }
          >
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Product</TableHead>
                  <TableHead>SKU</TableHead>
                  <TableHead className="text-right">Price</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredProducts.map((p: any) => (
                  <TableRow key={p.id}>
                    <TableCell className="font-semibold text-primary">{p.name}</TableCell>
                    <TableCell>
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-600">
                        {p.sku || '—'}
                      </span>
                    </TableCell>
                    <TableCell className="text-right font-semibold text-primary tabular-nums">
                      ₦{Number(p.price || 0).toLocaleString()}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          onClick={() => {
                            setEditingProduct(p)
                            setIsEditProductOpen(true)
                          }}
                          title="Edit product"
                        >
                          <Pencil className="size-4 text-slate-600" />
                        </Button>
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          className="hover:bg-rose-50 hover:text-rose-600"
                          onClick={async () => {
                            if (!confirm(`Delete ${p.name}?`)) return
                            const res = await window.api.deleteProduct(p.id)
                            if (res.success) {
                              toast.success('Product deleted')
                              loadClients()
                            } else {
                              toast.error(res.error)
                            }
                          }}
                          title="Delete product"
                        >
                          <Trash2 className="size-4 text-rose-500" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
                {filteredProducts.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={4} className="py-8 text-center text-muted-foreground">
                      No products found
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </SectionCard>

          {/* Orders */}
          <SectionCard
            title="Delivery Orders"
            count={vendorSummary.orders.length}
            toolbar={
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-4 text-slate-400" />
                <Input
                  placeholder="Search orders..."
                  value={orderSearch}
                  onChange={(e) => setOrderSearch(e.target.value)}
                  className="pl-9 sm:w-64 bg-slate-50/70"
                />
              </div>
            }
          >
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Order #</TableHead>
                  <TableHead>Client</TableHead>
                  <TableHead>Agent</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Amount Received</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredOrders.map((o: any) => (
                  <TableRow key={o.id}>
                    <TableCell>
                      <span className="rounded-md bg-primary/[0.06] px-2 py-0.5 font-mono text-xs font-semibold text-primary">
                        ORD-{o.id.slice(0, 6).toUpperCase()}
                      </span>
                    </TableCell>
                    <TableCell>{o.clientName ?? '—'}</TableCell>
                    <TableCell>{o.agentName ?? '—'}</TableCell>
                    <TableCell>
                      <Badge variant={getStatusVariant(o.status)}>{o.status}</Badge>
                    </TableCell>
                    <TableCell className="text-right font-semibold text-primary tabular-nums">
                      ₦{Number(o.amountReceived || 0).toLocaleString()}
                    </TableCell>
                  </TableRow>
                ))}
                {filteredOrders.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
                      No orders found
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </SectionCard>

          {/* Warehouses + Agents */}
          <div className="grid gap-6 md:grid-cols-2">
            <SimpleListCard title="Warehouses" items={vendorSummary.warehouses}>
              {(w: any) => (
                <>
                  <p className="font-semibold text-primary">{w.name}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{w.location}</p>
                </>
              )}
            </SimpleListCard>

            <SimpleListCard title="Agents" items={vendorSummary.agents}>
              {(a: any) => (
                <>
                  <p className="font-semibold text-primary">{a.fullName}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {a.email} · {a.phone}
                  </p>
                </>
              )}
            </SimpleListCard>
          </div>

          {/* Remittances */}
          <SectionCard title="Remittances" count={vendorSummary.remittances.length}>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Batch ID</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Charged</TableHead>
                  <TableHead className="text-right">Received</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {vendorSummary.remittances.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="py-8 text-center text-muted-foreground">
                      No remittances recorded
                    </TableCell>
                  </TableRow>
                ) : (
                  vendorSummary.remittances.map((r: any) => (
                    <TableRow key={r.id}>
                      <TableCell className="font-mono text-xs text-slate-500">
                        {r.id.slice(0, 8).toUpperCase()}
                      </TableCell>
                      <TableCell>
                        <Badge variant={getStatusVariant(r.status)}>{r.status}</Badge>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        ₦{Number(r.totalCharged ?? 0).toLocaleString()}
                      </TableCell>
                      <TableCell className="text-right font-semibold text-primary tabular-nums">
                        ₦{Number(r.totalReceived ?? 0).toLocaleString()}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </SectionCard>
        </div>
      ) : (
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            Loading vendor details…
          </CardContent>
        </Card>
      )}

      {/* ADD PRODUCT MODAL */}
      <Dialog open={isProductDialogOpen} onOpenChange={setIsProductDialogOpen}>
        <DialogContent className="rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-primary">Add Vendor Product</DialogTitle>
          </DialogHeader>
          <AddProductForm
            vendorId={vendorId}
            onClose={() => setIsProductDialogOpen(false)}
            onSubmit={async (data) => {
              const res = await window.api.createProduct({ ...data, vendorId })
              if (res.success) {
                toast.success('Product added')
                setIsProductDialogOpen(false)
                loadClients()
              } else {
                toast.error(res.error)
              }
            }}
          />
        </DialogContent>
      </Dialog>
    </div>
  )
}

function InfoTile({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        {icon}
        <span>{label}</span>
      </div>
      <p className="mt-1.5 truncate text-sm font-semibold text-primary">{value}</p>
    </div>
  )
}

function SectionCard({ title, count, toolbar, children }: any) {
  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5">
          <CardTitle className="text-base">{title}</CardTitle>
          <Badge variant="secondary" className="tabular-nums">
            {count}
          </Badge>
        </div>
        {toolbar}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  )
}

function SimpleListCard({ title, items, children }: any) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="text-base">{title}</CardTitle>
        <Badge variant="secondary" className="tabular-nums">
          {items.length}
        </Badge>
      </CardHeader>
      <CardContent className="space-y-2.5">
        {items.length === 0 ? (
          <p className="py-4 text-center text-sm text-muted-foreground">None assigned yet</p>
        ) : (
          items.map((item: any) => (
            <div
              key={item.id}
              className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5"
            >
              {children(item)}
            </div>
          ))
        )}
      </CardContent>
    </Card>
  )
}
