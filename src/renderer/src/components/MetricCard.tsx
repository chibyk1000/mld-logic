import { Card, CardContent } from '@renderer/components/ui/card'
import { cn } from '@renderer/lib/utils'
import { LucideIcon } from 'lucide-react'

interface MetricCardProps {
  title: string
  value: string | number
  icon: LucideIcon
  trend?: {
    value: string
    positive: boolean
  }
  variant?: 'default' | 'success' | 'warning' | 'destructive'
}

export function MetricCard({
  title,
  value,
  icon: Icon,
  trend,
  variant = 'default'
}: MetricCardProps) {
  const variantStyles = {
    default: 'bg-primary/[0.07] text-primary ring-1 ring-primary/10',
    success: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/70',
    warning: 'bg-accent/15 text-amber-800 ring-1 ring-accent/30',
    destructive: 'bg-rose-50 text-rose-700 ring-1 ring-rose-200/70'
  }

  return (
    <Card className="group rounded-2xl border-slate-200/80 py-0 hover:-translate-y-0.5 hover:shadow-[0_8px_24px_rgba(3,44,76,0.07)]">
      <CardContent className="p-5">
        <div className="flex items-center justify-between gap-3">
          <p className="text-[13px] font-medium text-slate-500">{title}</p>
          <div
            className={cn(
              'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-transform duration-200 group-hover:scale-105',
              variantStyles[variant]
            )}
          >
            <Icon className="h-[18px] w-[18px]" />
          </div>
        </div>
        <div className="mt-4 flex items-baseline justify-between gap-2">
          <div className="text-2xl font-bold tracking-tight text-primary tabular-nums">
            {value ?? 0}
          </div>
          {trend && (
            <span
              className={cn(
                'rounded-full px-2 py-0.5 text-[11px] font-semibold',
                trend.positive
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-rose-50 text-rose-700'
              )}
            >
              {trend.value}
            </span>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
