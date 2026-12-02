import { ArrowDownRight, ArrowUpRight } from 'lucide-react'
import { Card, CardContent } from '@renderer/components/ui/card'
import { cn } from '@renderer/lib/utils'

const MetricCard = ({
  icon,
  title,
  value,
  trend,
  trendType,
  subtitle,
  highlight = false
}: {
  icon: React.ReactNode
  title: string
  value: string | number | undefined
  trend: string
  trendType: 'up' | 'down'
  subtitle: string
  highlight?: boolean
}) => {
  const displayValue =
    value === undefined || value === null
      ? '—'
      : typeof value === 'number'
        ? value.toLocaleString()
        : value

  return (
    <Card
      className={cn(
        'group relative overflow-hidden rounded-2xl py-0 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_8px_24px_rgba(3,44,76,0.08)]',
        highlight
          ? 'border-[#032C4C] bg-gradient-to-br from-[#032C4C] to-[#063E68] text-white'
          : 'border-slate-200/80 bg-white'
      )}
    >
      <div
        className={cn(
          'pointer-events-none absolute -right-6 -top-6 h-24 w-24 rounded-full opacity-50 blur-2xl transition-opacity group-hover:opacity-80',
          highlight ? 'bg-accent/30' : 'bg-accent/15'
        )}
      />

      <CardContent className="relative p-5">
        <div className="flex items-center justify-between gap-3">
          <p
            className={cn(
              'text-[13px] font-medium',
              highlight ? 'text-white/75' : 'text-slate-500'
            )}
          >
            {title}
          </p>
          <div
            className={cn(
              'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-transform duration-200 group-hover:scale-105',
              highlight
                ? 'bg-white/12 text-accent ring-1 ring-white/15'
                : 'bg-primary/[0.06] text-primary ring-1 ring-primary/[0.08]'
            )}
          >
            {icon}
          </div>
        </div>

        <div className="mt-4 flex items-end justify-between gap-2">
          <h2
            className={cn(
              'text-3xl font-bold tracking-tight tabular-nums leading-none',
              highlight ? 'text-white' : 'text-primary'
            )}
          >
            {displayValue}
          </h2>

          <div className="flex flex-col items-end gap-1">
            <span
              className={cn(
                'inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-semibold',
                highlight
                  ? 'bg-accent/20 text-accent'
                  : trendType === 'up'
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-rose-50 text-rose-700'
              )}
            >
              {trendType === 'up' ? (
                <ArrowUpRight className="size-3" />
              ) : (
                <ArrowDownRight className="size-3" />
              )}
              {trend}
            </span>
            <span
              className={cn(
                'text-[11px]',
                highlight ? 'text-white/60' : 'text-slate-400'
              )}
            >
              {subtitle}
            </span>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

export default MetricCard
