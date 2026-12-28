import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { apiRequest } from './appShared'

const statusStyle = {
  pending: 'bg-amber-500/15 text-amber-300',
  verified: 'bg-emerald-500/15 text-emerald-300',
  rejected: 'bg-red-500/15 text-red-300',
}

function timeAgo(value) {
  if (!value) return ''
  const seconds = Math.max(0, Math.round((Date.now() - new Date(value + 'Z').getTime()) / 1000))
  if (seconds < 60) return 'just now'
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`
  return `${Math.floor(seconds / 86400)}d ago`
}

export default function DriverActivity({ token, pollMs = 10000 }) {
  const navigate = useNavigate()
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [fresh, setFresh] = useState(() => new Set())
  const seen = useRef(null)

  useEffect(() => {
    if (!token) return undefined
    let active = true
    const load = () => apiRequest('/driver-activity', { token })
      .then((result) => {
        if (!active) return
        const ids = new Set(result.items.map((item) => item.id))
        if (seen.current) setFresh(new Set([...ids].filter((id) => !seen.current.has(id))))
        seen.current = ids
        setData(result)
        setError('')
      })
      .catch((err) => { if (active) setError(err.message) })
    load()
    const timer = window.setInterval(load, pollMs)
    return () => { active = false; window.clearInterval(timer) }
  }, [token, pollMs])

  return (
    <section className="overflow-hidden rounded-xl border border-border bg-card" aria-label="Driver activity">
      <div className="flex items-center justify-between gap-3 border-b border-border/70 px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green opacity-60" /><span className="relative inline-flex h-2 w-2 rounded-full bg-green" /></span>
          <h2 className="font-head text-sm font-semibold text-ink">Driver activity</h2>
          <span className="text-xs text-muted">live</span>
        </div>
        {data?.pending > 0 && <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-300">{data.pending} receipt{data.pending === 1 ? '' : 's'} to review</span>}
      </div>
      {error && <p role="alert" className="px-4 py-3 text-sm text-red-400">{error}</p>}
      {!error && !data && <p className="px-4 py-3 text-sm text-muted">Loading activity…</p>}
      {data?.items.length === 0 && <p className="px-4 py-3 text-sm text-muted">No driver submissions yet.</p>}
      <ul className="max-h-72 divide-y divide-border/60 overflow-y-auto">
        {data?.items.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              onClick={() => navigate(`/drivers/${item.driver_id}`)}
              className={`flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition hover:bg-white/5 ${fresh.has(item.id) ? 'bg-accent/10' : ''}`}
            >
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold text-ink">{item.driver_name} <span className="font-normal text-muted">uploaded a receipt</span></span>
                <span className="block truncate text-xs text-muted">{item.vendor} · {item.amount} · {item.expense_type}{item.truck_number ? ` · Truck ${item.truck_number}` : ''} · {timeAgo(item.created_at)}</span>
              </span>
              <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold capitalize ${statusStyle[item.status] || ''}`}>{item.status}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
