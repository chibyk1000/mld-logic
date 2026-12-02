import { useEffect, useState } from 'react'
import { toast } from 'react-toastify'
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@renderer/components/ui/card'

const BRAND_SLICE_COLORS = [
  '#032C4C',
  'oklch(0.73 0.13 70)',
  '#2A628F',
  '#808C97',
  '#134074',
  '#E3B76B'
]

export function TrafficByLocation() {
  const [analytics, setAnalytics] = useState<
    { name: string; value: number; color: string }[]
  >([])

  const loadOrdersByLocation = async () => {
    try {
      const list = await window.api.getDashboardOrdersByLocation()
      const normalized = (list?.pieData || []).map((item: any, idx: number) => ({
        name: item.name || 'Other',
        value: Number(item.value) || 0,
        color: BRAND_SLICE_COLORS[idx % BRAND_SLICE_COLORS.length]
      }))
      setAnalytics(normalized)
    } catch (err) {
      console.error(err)
      toast.error('Failed to load orders by location.')
    }
  }

  useEffect(() => {
    loadOrdersByLocation()
  }, [])

  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle className="text-base">Orders by Warehouse</CardTitle>
        <CardDescription>Share of order volume per facility</CardDescription>
      </CardHeader>

      <CardContent className="flex flex-col items-center justify-center gap-5">
        {analytics.length === 0 ? (
          <div className="flex h-60 items-center justify-center text-sm text-muted-foreground">
            No order distribution data yet
          </div>
        ) : (
          <>
            <div className="relative h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={analytics}
                    innerRadius={56}
                    outerRadius={84}
                    paddingAngle={3}
                    cornerRadius={5}
                    dataKey="value"
                    nameKey="name"
                    stroke="none"
                  >
                    {analytics.map((entry, index) => (
                      <Cell key={index} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(val: any) => [`${val}%`, 'Share']}
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      border: '1px solid #E2E8F0',
                      borderRadius: '12px',
                      boxShadow: '0 8px 24px rgba(3, 44, 76, 0.08)',
                      fontSize: '12.5px'
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-2xl font-bold text-primary tabular-nums">
                  {analytics.length}
                </span>
                <span className="text-[11px] font-medium text-muted-foreground">
                  Locations
                </span>
              </div>
            </div>

            <div className="w-full space-y-2.5">
              {analytics.map((item, index) => (
                <div
                  key={index}
                  className="flex items-center justify-between gap-3 rounded-lg bg-slate-50/80 px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: item.color }}
                    />
                    <span className="truncate font-medium text-slate-700">
                      {item.name}
                    </span>
                  </div>
                  <span className="font-semibold text-primary tabular-nums">
                    {item.value}%
                  </span>
                </div>
              ))}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  )
}
