import { useCallback, useEffect, useState } from 'react'
import { apiRequest, downloadDocument } from './appShared'

const field = 'min-w-0 w-full rounded-md border border-border bg-dark/40 px-3 py-2 text-sm text-ink'
const button = 'rounded-md border border-border bg-card px-3 py-2 text-sm font-semibold text-ink disabled:opacity-45'
const emptyFilters = { q: '', vehicle_id: '', driver_id: '', depot_id: '', from_date: '', to_date: '' }
const dateLabel = (value) => new Date(/(Z|[+-]\d\d:\d\d)$/.test(value) ? value : `${value}Z`)
  .toLocaleString(undefined, { timeZone: 'UTC', timeZoneName: 'short' })

export default function ComplianceAuditCentre({ token, refreshKey, canCorrect }) {
  const [filters, setFilters] = useState(emptyFilters)
  const [applied, setApplied] = useState(emptyFilters)
  const [offset, setOffset] = useState(0)
  const [events, setEvents] = useState([])
  const [depots, setDepots] = useState([])
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [selected, setSelected] = useState(null)
  const [reason, setReason] = useState('')
  const [correction, setCorrection] = useState('')
  const [version, setVersion] = useState(0)
  const load = useCallback(async () => {
    const params = new URLSearchParams({ limit: '50', offset: String(offset) })
    Object.entries(applied).forEach(([key, value]) => { if (value) params.set(key, value) })
    return Promise.all([
      apiRequest(`/compliance/audit/events?${params}`, { token }),
      apiRequest('/compliance/audit/depots', { token }),
    ])
  }, [token, applied, offset])
  useEffect(() => {
    let active = true
    setEvents([]); setDepots([])
    load().then(([result, depotList]) => {
      if (active) { setEvents(result); setDepots(depotList); setError('') }
    }).catch((err) => { if (active) setError(err.message) })
    return () => { active = false }
  }, [load, refreshKey, version])

  async function correct(event) {
    event.preventDefault()
    setError(''); setMessage('')
    try {
      await apiRequest(`/compliance/audit/events/${selected}/corrections`, {
        method: 'POST', token, body: { reason, correction },
      })
      setSelected(null); setReason(''); setCorrection(''); setVersion((value) => value + 1)
      setMessage('Correction recorded as a new event.')
    } catch (err) { setError(err.message) }
  }

  return (
    <details className="rounded-xl border border-border bg-card p-4">
      <summary className="cursor-pointer font-semibold">Audit history and evidence</summary>
      <div className="mt-4 space-y-4">
        <p className="text-sm text-muted">Depot access follows the assignment recorded with each event. Times are UTC.</p>
        {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
        {message && <p role="status" className="text-sm text-green">{message}</p>}
        <form className="grid min-w-0 gap-3 rounded-xl border border-border p-4 sm:grid-cols-2 lg:grid-cols-3 [&_label]:min-w-0" onSubmit={(event) => {
          event.preventDefault(); setOffset(0); setApplied({ ...filters })
        }}>
          <div className="sm:col-span-2 lg:col-span-3"><h3 className="font-semibold">Search audit history</h3><p className="mt-1 text-xs text-muted">Choose the records and dates to include.</p></div>
          <label className="text-sm">Search<input className={field} value={filters.q} maxLength={100} onChange={(e) => setFilters({ ...filters, q: e.target.value })} /></label>
          <label className="text-sm">Vehicle ID<input className={field} type="number" min="1" value={filters.vehicle_id} onChange={(e) => setFilters({ ...filters, vehicle_id: e.target.value, driver_id: '' })} /></label>
          <label className="text-sm">Driver ID<input className={field} type="number" min="1" value={filters.driver_id} onChange={(e) => setFilters({ ...filters, driver_id: e.target.value, vehicle_id: '' })} /></label>
          <label className="text-sm">Depot<select className={field} value={filters.depot_id} onChange={(e) => setFilters({ ...filters, depot_id: e.target.value })}>
            <option value="">All accessible depots</option>{depots.map((depot) => <option key={depot.id} value={depot.id}>{depot.name}{depot.is_active ? '' : ' (inactive)'}</option>)}
          </select></label>
          <label className="text-sm">From date<input className={field} type="date" value={filters.from_date} onChange={(e) => setFilters({ ...filters, from_date: e.target.value })} /></label>
          <label className="text-sm">To date<input className={field} type="date" value={filters.to_date} onChange={(e) => setFilters({ ...filters, to_date: e.target.value })} /></label>
          <button className={button} type="submit">Search history</button>
        </form>
        <div className="space-y-3">
          {events.map((item) => <article key={item.id} className="space-y-1 rounded border border-border p-3 text-sm">
            <p className="font-semibold">{item.record_name} ({item.kind} #{item.record_id}) · {item.action.replaceAll('_', ' ')}</p>
            <p>{dateLabel(item.occurred_at)} · {item.actor_name || 'Unknown actor'}{item.actor_id ? ` (${item.actor_type} #${item.actor_id})` : ''}</p>
            <p>Depots: {item.depots.map((depot) => depot.name).join(', ') || 'Unassigned'}</p>
            {item.doc_type && <p>Document: {item.doc_type}{item.filename ? ` · ${item.filename}` : ''}</p>}
            {item.reason && <p>Reason: {item.reason}</p>}
            {item.details && <pre className="whitespace-pre-wrap break-words text-xs text-muted">{JSON.stringify(item.details, null, 2)}</pre>}
            <div className="flex flex-wrap gap-2">
              {item.has_evidence && <button className={button} type="button" onClick={async () => {
                setError('')
                try { await downloadDocument(`/compliance/audit/events/${item.id}/file`, token, item.filename) } catch (err) { setError(err.message) }
              }}>Open evidence</button>}
              {canCorrect && <button className={button} type="button" onClick={() => { setSelected(item.id); setReason(''); setCorrection('') }}>Record correction</button>}
            </div>
            {selected === item.id && <form className="space-y-2" onSubmit={correct}>
              <label className="block">Correction<textarea className={field} required maxLength={2000} value={correction} onChange={(e) => setCorrection(e.target.value)} /></label>
              <label className="block">Reason<input className={field} required maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} /></label>
              <button className={button} type="submit">Save correction</button>
            </form>}
          </article>)}
          {!events.length && <p className="text-sm text-muted">No accessible events match.</p>}
        </div>
        <div className="flex gap-2">
          <button className={button} type="button" disabled={!offset} onClick={() => setOffset(Math.max(0, offset - 50))}>Previous</button>
          <button className={button} type="button" disabled={events.length < 50} onClick={() => setOffset(offset + 50)}>Next</button>
        </div>
      </div>
    </details>
  )
}
