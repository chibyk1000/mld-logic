import { useCallback, useEffect, useState } from 'react'
import { Activity, RefreshCw, Search } from 'lucide-react'

interface ActivityLogRow {
  id: string
  actorEmail: string
  actorName: string
  action: string
  entityType: string
  entityId?: string | null
  source: string
  details?: string | null
  createdAt: string
}

const SOURCE_BADGES: Record<string, string> = {
  web: 'bg-blue-50 text-blue-700',
  desktop: 'bg-indigo-50 text-indigo-700',
  mobile: 'bg-amber-50 text-amber-800'
}

export default function ActivityLogsPage() {
  const [logs, setLogs] = useState<ActivityLogRow[]>([])
  const [mode, setMode] = useState<'online' | 'offline'>('online')
  const [source, setSource] = useState('all')
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(true)

  const loadLogs = useCallback(async () => {
    setLoading(true)
    try {
      const res = await window.api.listActivityLogs({
        source,
        query: query.trim() || undefined,
        limit: 150
      })
      if (res?.success) {
        setLogs(res.logs || [])
        setMode(res.mode === 'offline' ? 'offline' : 'online')
      }
    } finally {
      setLoading(false)
    }
  }, [source, query])

  useEffect(() => {
    loadLogs()
  }, [loadLogs])

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2.5 text-2xl font-bold text-[#032C4C]">
            <Activity className="h-6 w-6 text-accent" />
            Activity Logs
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Unified audit trail across Web, Desktop, and Mobile (
            {mode === 'online' ? 'Cloud Live' : 'Local Offline Cache'}).
          </p>
        </div>

        <button
          type="button"
          onClick={loadLogs}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {['all', 'web', 'desktop', 'mobile'].map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSource(s)}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold capitalize transition ${
                source === s
                  ? 'bg-[#032C4C] text-white'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {s === 'all' ? 'All Sources' : s}
            </button>
          ))}
        </div>

        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search actor, action, details…"
            className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-[#032C4C]"
          />
        </div>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">Timestamp</th>
              <th className="px-4 py-3">Actor</th>
              <th className="px-4 py-3">Action</th>
              <th className="px-4 py-3">Entity</th>
              <th className="px-4 py-3">Source</th>
              <th className="px-4 py-3">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                  Loading activity logs…
                </td>
              </tr>
            ) : logs.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                  No activity logs found.
                </td>
              </tr>
            ) : (
              logs.map((log) => (
                <tr key={log.id} className="hover:bg-slate-50/70">
                  <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">
                    {new Date(log.createdAt).toLocaleString()}
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-900">{log.actorName}</div>
                    <div className="text-xs text-slate-500">{log.actorEmail}</div>
                  </td>
                  <td className="px-4 py-3">
                    <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-semibold text-slate-800">
                      {log.action}
                    </code>
                  </td>
                  <td className="px-4 py-3 text-xs font-medium text-slate-700">
                    {log.entityType}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${
                        SOURCE_BADGES[log.source] || 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {log.source}
                    </span>
                  </td>
                  <td className="max-w-md px-4 py-3 text-xs text-slate-600">
                    {log.details || '—'}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
