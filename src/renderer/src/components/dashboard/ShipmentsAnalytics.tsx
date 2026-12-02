import { useEffect, useState } from 'react'
import { toast } from 'react-toastify'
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

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@renderer/components/ui/card'

export function ShipmentsAnalytics() {
  const [analytics, setAnalytics] = useState<any[]>([])

  const loadAnalytics = async () => {
    try {
      const list = await window.api.getDashboardShipmentAnalytics()
      setAnalytics(list?.chartData || [])
    } catch (err) {
      console.error(err)
      toast.error('Failed to load shipments analytics.')
    }
  }

  useEffect(() => {
    loadAnalytics()
  }, [])

  return (
    <Card className="xl:col-span-2">
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
          <CardTitle className="text-base">Shipments Analytics</CardTitle>
          <CardDescription>Monthly shipments volume vs. completed deliveries</CardDescription>
        </div>
        <div className="hidden sm:flex items-center gap-4 text-xs font-medium text-slate-600">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#032C4C]" />
            Shipments
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-accent" />
            Deliveries
          </span>
        </div>
      </CardHeader>
      <CardContent>
        <ResponsiveContainer width="100%" height={300}>
          <BarChart
            data={analytics}
            margin={{ top: 10, right: 12, left: -12, bottom: 0 }}
            barGap={6}
          >
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
            <XAxis
              dataKey="name"
              axisLine={false}
              tickLine={false}
              tick={{ fill: '#64748B', fontSize: 12 }}
              dy={6}
            />
            <YAxis
              axisLine={false}
              tickLine={false}
              tick={{ fill: '#64748B', fontSize: 12 }}
              allowDecimals={false}
            />
            <Tooltip
              cursor={{ fill: 'rgba(3, 44, 76, 0.04)', radius: 8 }}
              contentStyle={{
                backgroundColor: '#FFFFFF',
                border: '1px solid #E2E8F0',
                borderRadius: '12px',
                boxShadow: '0 8px 24px rgba(3, 44, 76, 0.08)',
                fontSize: '12.5px'
              }}
            />
            <Legend wrapperStyle={{ display: 'none' }} />
            <Bar
              dataKey="shipment"
              name="Shipments"
              barSize={14}
              fill="#032C4C"
              radius={[6, 6, 0, 0]}
            />
            <Bar
              dataKey="delivery"
              name="Deliveries"
              barSize={14}
              fill="oklch(0.73 0.13 70)"
              radius={[6, 6, 0, 0]}
            />
          </BarChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  )
}
