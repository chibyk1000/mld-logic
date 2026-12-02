import { Dispatch, SetStateAction, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  XAxis,
  YAxis
} from 'recharts'

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@renderer/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@renderer/components/ui/tabs'
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@renderer/components/ui/chart'

const chartConfig = {
  requested: {
    label: 'Requested',
    color: '#032C4C'
  },
  delivered: {
    label: 'Delivered',
    color: 'oklch(0.73 0.13 70)'
  },
  failed: {
    label: 'Failed',
    color: '#E11D48'
  }
}

export function ClientPerformanceAnalytics({
  stats
}: {
  stats: {
    weekly: {
      period: string
      requested: number
      delivered: number
      failed: number
    }[]
    monthly: {
      period: string
      requested: number
      delivered: number
      failed: number
    }[]
  }
  setStats: Dispatch<
    SetStateAction<{
      weekly: {
        period: string
        requested: number
        delivered: number
        failed: number
      }[]
      monthly: {
        period: string
        requested: number
        delivered: number
        failed: number
      }[]
    }>
  >
}) {
  const [period, setPeriod] = useState<'weekly' | 'monthly'>('weekly')

  const data = period === 'weekly' ? stats.weekly : stats.monthly
  const totalRequested = data.reduce((sum, item) => sum + item.requested, 0)
  const totalDelivered = data.reduce((sum, item) => sum + item.delivered, 0)
  const successRate =
    totalRequested > 0 ? Number(((totalDelivered / totalRequested) * 100).toFixed(1)) : 0

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle className="text-base">Performance Analytics</CardTitle>
          <CardDescription>Order fulfillment trends and delivery success rate</CardDescription>
        </div>

        <div className="flex items-center gap-4 text-xs font-medium text-slate-600">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#032C4C]" />
            Requested
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-accent" />
            Delivered
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
            Failed
          </span>
        </div>
      </CardHeader>

      <CardContent className="space-y-6">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4">
            <p className="text-xs font-medium text-muted-foreground">Orders Requested</p>
            <p className="mt-1 text-2xl font-bold text-primary tabular-nums">
              {totalRequested.toLocaleString()}
            </p>
          </div>
          <div className="rounded-xl border border-emerald-200/60 bg-emerald-50/50 p-4">
            <p className="text-xs font-medium text-emerald-700/80">Delivered</p>
            <p className="mt-1 text-2xl font-bold text-emerald-700 tabular-nums">
              {totalDelivered.toLocaleString()}
            </p>
          </div>
          <div className="rounded-xl border border-accent/30 bg-accent/10 p-4">
            <p className="text-xs font-medium text-amber-900/80">Success Rate</p>
            <p className="mt-1 text-2xl font-bold text-primary tabular-nums">{successRate}%</p>
          </div>
        </div>

        <Tabs value={period} onValueChange={(v) => setPeriod(v as 'weekly' | 'monthly')}>
          <TabsList className="grid w-full max-w-xs grid-cols-2 rounded-xl bg-slate-100 p-1">
            <TabsTrigger value="weekly" className="rounded-lg text-xs font-medium">
              Weekly Report
            </TabsTrigger>
            <TabsTrigger value="monthly" className="rounded-lg text-xs font-medium">
              Monthly Report
            </TabsTrigger>
          </TabsList>

          <TabsContent value="weekly" className="pt-4">
            <ChartContainer config={chartConfig} className="h-[280px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.weekly} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                  <XAxis
                    dataKey="period"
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
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Bar
                    dataKey="requested"
                    fill="#032C4C"
                    name="Requested"
                    radius={[6, 6, 0, 0]}
                    barSize={16}
                  />
                  <Bar
                    dataKey="delivered"
                    fill="oklch(0.73 0.13 70)"
                    name="Delivered"
                    radius={[6, 6, 0, 0]}
                    barSize={16}
                  />
                  <Bar
                    dataKey="failed"
                    fill="#E11D48"
                    name="Failed"
                    radius={[6, 6, 0, 0]}
                    barSize={16}
                  />
                </BarChart>
              </ResponsiveContainer>
            </ChartContainer>
          </TabsContent>

          <TabsContent value="monthly" className="pt-4">
            <ChartContainer config={chartConfig} className="h-[280px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={stats.monthly} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                  <XAxis
                    dataKey="period"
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
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Line
                    type="monotone"
                    dataKey="requested"
                    stroke="#032C4C"
                    strokeWidth={2.5}
                    dot={{ r: 3.5, fill: '#032C4C' }}
                    name="Requested"
                  />
                  <Line
                    type="monotone"
                    dataKey="delivered"
                    stroke="oklch(0.73 0.13 70)"
                    strokeWidth={2.5}
                    dot={{ r: 3.5, fill: 'oklch(0.73 0.13 70)' }}
                    name="Delivered"
                  />
                  <Line
                    type="monotone"
                    dataKey="failed"
                    stroke="#E11D48"
                    strokeWidth={2}
                    dot={{ r: 3, fill: '#E11D48' }}
                    name="Failed"
                  />
                </LineChart>
              </ResponsiveContainer>
            </ChartContainer>
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  )
}
