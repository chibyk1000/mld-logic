'use client'

import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight, MapPin } from 'lucide-react'
import { toast } from 'react-toastify'

import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@renderer/components/ui/card'
import { Badge } from '@renderer/components/ui/badge'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@renderer/components/ui/table'

export function RecentWarehousesTable() {
  const [warehouses, setWarehouses] = useState<any[]>([])

  const loadWarehouses = async () => {
    try {
      const list = await window.api.getDashboardRecentEntities()
      setWarehouses(list?.data?.recentWarehouses || [])
    } catch (err) {
      console.error(err)
      toast.error('Failed to load recent warehouses.')
    }
  }

  useEffect(() => {
    loadWarehouses()
  }, [])

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Recent Warehouses</CardTitle>
        <CardDescription>Recently added storage facilities</CardDescription>
        <CardAction>
          <Link
            to="/warehouses"
            className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:text-accent transition-colors"
          >
            View all
            <ArrowUpRight className="size-3.5" />
          </Link>
        </CardAction>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Location</TableHead>
              <TableHead className="text-right">Capacity</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {warehouses.length === 0 ? (
              <TableRow>
                <TableCell colSpan={3} className="py-8 text-center text-muted-foreground">
                  No warehouses added yet
                </TableCell>
              </TableRow>
            ) : (
              warehouses.map((w, i) => (
                <TableRow key={w.id || i}>
                  <TableCell className="font-medium text-slate-800">{w.name}</TableCell>
                  <TableCell>
                    <span className="inline-flex items-center gap-1.5 text-slate-600">
                      <MapPin className="size-3.5 text-accent" />
                      {w.location}
                    </span>
                  </TableCell>
                  <TableCell className="text-right">
                    <Badge variant="outline" className="font-semibold text-primary tabular-nums">
                      {w.capacity != null ? Number(w.capacity).toLocaleString() : '—'}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  )
}
