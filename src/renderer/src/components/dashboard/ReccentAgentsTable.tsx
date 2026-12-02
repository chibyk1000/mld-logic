'use client'

import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight } from 'lucide-react'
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

export function RecentAgentsTable() {
  const [agents, setAgents] = useState<any[]>([])

  const loadAgents = async () => {
    try {
      const list = await window.api.getDashboardRecentEntities()
      setAgents(list?.data?.recentAgents || [])
    } catch (err) {
      console.error(err)
      toast.error('Failed to load recent agents.')
    }
  }

  useEffect(() => {
    loadAgents()
  }, [])

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Recent Agents</CardTitle>
        <CardDescription>Newly registered delivery personnel</CardDescription>
        <CardAction>
          <Link
            to="/agents"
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
              <TableHead>Phone</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {agents.length === 0 ? (
              <TableRow>
                <TableCell colSpan={3} className="py-8 text-center text-muted-foreground">
                  No agents registered yet
                </TableCell>
              </TableRow>
            ) : (
              agents.map((a, i) => {
                const initials = (a.fullName || 'AG')
                  .split(' ')
                  .map((p: string) => p[0])
                  .join('')
                  .slice(0, 2)
                  .toUpperCase()
                const status = (a.status || 'active').toLowerCase()

                return (
                  <TableRow key={a.id || i}>
                    <TableCell>
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/[0.08] text-xs font-semibold text-primary">
                          {initials}
                        </div>
                        <span className="font-medium text-slate-800">{a.fullName}</span>
                      </div>
                    </TableCell>
                    <TableCell className="text-slate-600 tabular-nums">{a.phone}</TableCell>
                    <TableCell>
                      <Badge
                        variant={status === 'active' ? 'success' : 'secondary'}
                        className="capitalize"
                      >
                        {status}
                      </Badge>
                    </TableCell>
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  )
}
