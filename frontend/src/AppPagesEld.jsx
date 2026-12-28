import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { apiRequest } from './appShared'
import { FleetPortalRail } from './AppShellComponents'
import { RailItemIcon } from './AppIcons'
import { DUTY_GRAPH_ROWS, SAFETY_TYPE_LABELS, SEVERITY_TONES, dutyMeta, formatDurationMs, formatUtc, formatRelative, formatNumber, useEldData } from './appEldShared'
import { ProfileDetails, RecordCard } from './RecordProfiles'

function eldProfilePath(type, key, filters = {}) {
  const query = new URLSearchParams({ key: String(key), ...filters })
  return `/eld-records/${type}?${query}`
}

function EldCards({ type, entries, identity, title, description, meta, filters }) {
  const navigate = useNavigate()
  return <div className="grid gap-3 p-4 sm:grid-cols-2 2xl:hidden">
    {entries.map((item) => <RecordCard key={String(identity(item))} title={title(item)} description={description(item)} meta={meta?.(item)} onClick={() => navigate(eldProfilePath(type, identity(item), filters))} />)}
  </div>
}

export function EldRecordProfile({ token, handleLogout }) {
  const { recordType } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const query = new URLSearchParams(location.search)
  const key = query.get('key')
  const driver = query.get('driver') ?? ''
  const day = query.get('day') ?? ''
  const days = query.get('days') ?? '30'
  const quarter = query.get('quarter') ?? ''
  const settings = {
    'duty-log': { title: 'Duty log', back: '/hos', path: `/eld/hos/logs?${new URLSearchParams({ driver, day })}`, list: (data) => data.logs, id: (item) => item.id },
    fault: { title: 'Fault code', back: '/diagnostics', path: '/eld/faults?status=all', list: (data) => data, id: (item) => item.id },
    inspection: { title: 'Vehicle inspection', back: '/diagnostics', path: '/eld/dvirs?days=14', list: (data) => data, id: (item) => item.id },
    scorecard: { title: 'Driver scorecard', back: '/safety', path: `/eld/safety?${new URLSearchParams({ days })}`, list: (data) => data.scorecards, id: (item) => item.driver_name },
    'safety-event': { title: 'Safety event', back: '/safety', path: `/eld/safety?${new URLSearchParams({ days })}`, list: (data) => data.events, id: (item) => item.id },
    jurisdiction: { title: 'Jurisdiction mileage', back: '/ifta', path: `/eld/ifta?${new URLSearchParams({ quarter })}`, list: (data) => data.jurisdictions, id: (item) => item.jurisdiction },
    'vehicle-mileage': { title: 'Vehicle mileage', back: '/ifta', path: `/eld/ifta?${new URLSearchParams({ quarter })}`, list: (data) => data.vehicles, id: (item) => item.truck_id ?? 'unassigned' },
  }[recordType]
  const path = settings?.path
  const [result, setResult] = useState({ data: null, error: '', loading: true })
  useEffect(() => {
    let active = true
    if (!path || key === null) {
      setResult({ data: null, error: 'Invalid record profile.', loading: false })
      return () => { active = false }
    }
    setResult({ data: null, error: '', loading: true })
    apiRequest(path, { token }).then((data) => {
      if (active) setResult({ data, error: '', loading: false })
    }).catch((err) => {
      if (active) setResult({ data: null, error: err.message, loading: false })
    })
    return () => { active = false }
  }, [path, key, token])
  const item = result.data && settings?.list(result.data)?.find((entry) => String(settings.id(entry)) === key)
  const fields = item ? Object.entries(item).map(([name, value]) => [name.replaceAll('_', ' '), value]) : []

  return <EldPageLayout eyebrow="ELD records" title={settings?.title ?? 'Record'} handleLogout={handleLogout}>
    <button type="button" className="self-start text-sm font-semibold text-accent" onClick={() => navigate(settings?.back ?? '/portal')}>&larr; Back to records</button>
    {result.loading && <p className="text-sm text-muted">Loading record...</p>}
    {result.error && <p role="alert" className="text-sm text-red-300">{result.error}</p>}
    {!result.loading && !result.error && !item && <p role="status" className="text-sm text-muted">Record not found or no longer accessible.</p>}
    {item && <ProfileDetails fields={fields} />}
  </EldPageLayout>
}

function EldPageLayout({ eyebrow, title, subtitle, actions, handleLogout, children }) {
  const location = useLocation()
  const navigate = useNavigate()
  const [railCollapsed, setRailCollapsed] = useState(false)
  return (
    <div className="h-[100vh] h-svh max-h-[100vh] overflow-hidden bg-portal-deep text-ink grid grid-cols-[auto_minmax(0,1fr)]">
      <FleetPortalRail
        railCollapsed={railCollapsed}
        setRailCollapsed={setRailCollapsed}
        currentPath={location.pathname}
        navigate={navigate}
        handleLogout={handleLogout}
      />
      <section className="flex min-h-0 flex-col overflow-hidden">
        <header className="shrink-0 border-b border-border/80 bg-[#121826]/95 px-5 py-4 pr-[7.5rem] backdrop-blur-md md:px-6 md:pr-[7.5rem]">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="font-head text-[10px] font-bold uppercase tracking-[0.16em] text-[#FF4B2B]">{eyebrow}</p>
              <h1 className="mt-1 flex items-center gap-2 font-head text-[26px] font-semibold tracking-[-0.03em] text-ink"><span className="text-accent"><RailItemIcon itemKey={location.pathname.slice(1)} /></span>{title}</h1>
              {subtitle && <div className="mt-1 max-w-3xl text-sm text-muted">{subtitle}</div>}
            </div>
            <div className="flex flex-wrap items-center gap-2">{actions}</div>
          </div>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-5 md:p-6">
          <div className="mx-auto flex max-w-[1400px] flex-col gap-5 pb-8">{children}</div>
        </div>
      </section>
    </div>
  )
}

function EldSyncActions({ token, lastSyncAt, onDone }) {
  const [busy, setBusy] = useState('')
  const [note, setNote] = useState('')

  async function run(kind) {
    setBusy(kind)
    setNote('')
    try {
      if (kind === 'sync') {
        const response = await apiRequest('/eld/sync', { method: 'POST', token })
        const failed = response?.results?.find((result) => !result.ok)
        setNote(failed ? failed.message : 'ELD data synced')
      }
      if (onDone) await onDone()
    } catch (err) {
      setNote(err.message || 'Sync failed')
    } finally {
      setBusy('')
    }
  }

  return (
    <>
      {note && <span className="max-w-[260px] truncate text-[11px] text-muted" title={note}>{note}</span>}
      {lastSyncAt && <span className="text-[11px] text-muted">ELD sync {formatRelative(lastSyncAt)}</span>}
      <button
        type="button"
        className="rounded-xl border border-border bg-card px-3 py-2 font-head text-xs font-semibold text-ink transition hover:border-[#FF4B2B] disabled:opacity-45"
        onClick={() => run('refresh')}
        disabled={!!busy}
      >
        {busy === 'refresh' ? 'Refreshing…' : 'Refresh'}
      </button>
      <button
        type="button"
        className="rounded-xl border border-transparent bg-[#FF4B2B] px-3 py-2 font-head text-xs font-semibold text-white transition hover:bg-[#ff6a4d] disabled:opacity-45"
        onClick={() => run('sync')}
        disabled={!!busy}
      >
        {busy === 'sync' ? 'Pulling from ELD…' : 'Sync ELD'}
      </button>
    </>
  )
}

function EldNotConnected() {
  const navigate = useNavigate()
  return (
    <section className="rounded-2xl border border-dashed border-border bg-card/60 px-6 py-12 text-center">
      <p className="font-head text-lg font-semibold text-ink">No ELD provider connected</p>
      <p className="mx-auto mt-2 max-w-lg text-sm text-muted">
        Everything on this page comes from your ELD provider. Connect Samsara, Motive, Rock ELD (via Terminal), or start the sandbox feed to see it here.
      </p>
      <button
        type="button"
        className="mt-5 rounded-xl bg-[#FF4B2B] px-4 py-2.5 font-head text-xs font-bold uppercase tracking-wide text-white transition hover:bg-[#ff6a4d]"
        onClick={() => navigate('/integrations')}
      >
        Open ELD Integrations
      </button>
    </section>
  )
}

function EldStatCard({ label, value, tone = 'text-ink', hint }) {
  return (
    <article className="rounded-2xl border border-border bg-card px-4 py-4 shadow-[0_8px_24px_rgba(0,0,0,0.12)]">
      <p className="font-head text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">{label}</p>
      <p className={`mt-2 font-head text-[28px] font-semibold tracking-[-0.03em] ${tone}`}>{value}</p>
      {hint && <p className="mt-0.5 text-[11px] text-muted">{hint}</p>}
    </article>
  )
}

function EldPanel({ title, subtitle, actions, children, className = '' }) {
  return (
    <section className={`overflow-hidden rounded-2xl border border-border bg-card shadow-[0_10px_30px_rgba(0,0,0,0.14)] ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 px-4 py-3">
        <div>
          <h2 className="font-head text-sm font-semibold text-ink">{title}</h2>
          {subtitle && <p className="text-xs text-muted">{subtitle}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-1.5">{actions}</div>}
      </div>
      {children}
    </section>
  )
}

function DutyPill({ status }) {
  const meta = dutyMeta(status)
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-dark/40 px-2 py-0.5 font-head text-[10px] font-bold uppercase tracking-wide" style={{ color: meta.color }}>
      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: meta.color }} />
      {meta.label}
    </span>
  )
}

function FilterChips({ options, value, onChange }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((option) => (
        <button
          type="button"
          key={option.id}
          className={`rounded-lg border px-2.5 py-1.5 font-head text-[11px] font-semibold transition ${
            value === option.id ? 'border-[#FF4B2B]/60 bg-[#FF4B2B]/15 text-ink' : 'border-border bg-dark/20 text-muted hover:text-ink'
          }`}
          onClick={() => onChange(option.id)}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

function HosClockBar({ label, remaining, limit }) {
  const ratio = remaining === null || remaining === undefined || !limit ? null : Math.max(0, Math.min(1, remaining / limit))
  const tone = ratio === null ? 'bg-white/20' : ratio === 0 ? 'bg-red-500' : ratio < 0.15 ? 'bg-accent-hot' : 'bg-green'
  return (
    <div className="min-w-[92px]">
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-head text-[9px] font-bold uppercase tracking-[0.12em] text-muted">{label}</span>
        <span className={`font-head text-[12px] font-semibold ${ratio === 0 ? 'text-red-300' : 'text-ink'}`}>{formatDurationMs(remaining)}</span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10">
        <div className={`h-full rounded-full ${tone}`} style={{ width: `${(ratio ?? 0) * 100}%` }} />
      </div>
    </div>
  )
}

function DutyStatusGraph({ logs, day }) {
  const dayStart = new Date(`${day}T00:00:00Z`).getTime()
  const dayEnd = dayStart + 24 * 3600 * 1000
  const now = Date.now()
  const width = 960
  const rowHeight = 34
  const top = 22
  const height = top + rowHeight * 4
  const toX = (ms) => ((ms - dayStart) / (dayEnd - dayStart)) * width
  const rowY = (status) => top + dutyMeta(status).row * rowHeight + rowHeight / 2

  const segments = (logs ?? [])
    .map((log) => {
      const start = Math.max(new Date(log.started_at).getTime(), dayStart)
      const end = Math.min(log.ended_at ? new Date(log.ended_at).getTime() : now, dayEnd, now)
      return end > start ? { status: log.status, start, end } : null
    })
    .filter(Boolean)
    .sort((a, b) => a.start - b.start)

  const totals = DUTY_GRAPH_ROWS.map((row) => segments
    .filter((segment) => DUTY_GRAPH_ROWS[dutyMeta(segment.status).row] === row)
    .reduce((sum, segment) => sum + (segment.end - segment.start), 0))

  const labelWidth = 40
  const totalsWidth = 72

  return (
    <div className="overflow-x-auto">
      <svg viewBox={`0 0 ${labelWidth + width + totalsWidth} ${height}`} className="h-auto w-full min-w-[720px]" role="img" aria-label="Record of duty status graph">
        {DUTY_GRAPH_ROWS.map((row, index) => (
          <g key={`label-${row}`}>
            <text x={0} y={top + index * rowHeight + rowHeight / 2 + 4} className="fill-white/55" fontSize="11" fontWeight="700">
              {dutyMeta(row).short}
            </text>
            <text x={labelWidth + width + totalsWidth} y={top + index * rowHeight + rowHeight / 2 + 4} fill="#e2e8f0" fontSize="12" fontWeight="600" textAnchor="end" className="fill-ink">
              {formatDurationMs(totals[index])}
            </text>
          </g>
        ))}
        <g transform={`translate(${labelWidth} 0)`}>
          {Array.from({ length: 25 }).map((_, hour) => (
            <g key={`h-${hour}`}>
              <line x1={toX(dayStart + hour * 3600000)} x2={toX(dayStart + hour * 3600000)} y1={top} y2={height} className="stroke-white/12" />
              {hour < 24 && (
                <text x={toX(dayStart + hour * 3600000) + 2} y={14} className="fill-white/45" fontSize="10">
                  {hour === 0 ? 'M' : hour === 12 ? 'N' : hour % 12}
                </text>
              )}
              {hour < 24 && [1, 2, 3].map((quarter) => (
                <line
                  key={`q-${hour}-${quarter}`}
                  x1={toX(dayStart + hour * 3600000 + quarter * 900000)}
                  x2={toX(dayStart + hour * 3600000 + quarter * 900000)}
                  y1={top}
                  y2={top + (quarter === 2 ? 10 : 6)}
                  className="stroke-white/20"
                />
              ))}
            </g>
          ))}
          {DUTY_GRAPH_ROWS.map((row, index) => (
            <rect key={row} x={0} y={top + index * rowHeight} width={width} height={rowHeight} className={`stroke-white/10 ${index % 2 ? 'fill-white/[0.025]' : 'fill-transparent'}`} />
          ))}
          {segments.map((segment, index) => {
            const previous = segments[index - 1]
            return (
              <g key={`${segment.start}-${index}`}>
                {previous && previous.end === segment.start && (
                  <line x1={toX(segment.start)} x2={toX(segment.start)} y1={rowY(previous.status)} y2={rowY(segment.status)} className="stroke-ink" strokeWidth="2" />
                )}
                <line x1={toX(segment.start)} x2={toX(segment.end)} y1={rowY(segment.status)} y2={rowY(segment.status)} stroke={dutyMeta(segment.status).color} strokeWidth="4" strokeLinecap="round" />
              </g>
            )
          })}
          {now > dayStart && now < dayEnd && (
            <line x1={toX(now)} x2={toX(now)} y1={top} y2={height} stroke="#FF4B2B" strokeDasharray="4 3" />
          )}
        </g>
      </svg>
    </div>
  )
}

export function HoursOfServicePage({ token, handleLogout }) {
  const summary = useEldData(token, '/eld/summary', { refreshMs: 120000 })
  const clocks = useEldData(token, '/eld/hos/clocks', { refreshMs: 60000 })
  const [selectedDriver, setSelectedDriver] = useState('')
  const [day, setDay] = useState(() => new Date().toISOString().slice(0, 10))
  const [queryText, setQueryText] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const clockRows = useMemo(() => clocks.data ?? [], [clocks.data])
  const logs = useEldData(token, selectedDriver ? `/eld/hos/logs?driver=${encodeURIComponent(selectedDriver)}&day=${day}` : null)

  useEffect(() => {
    if (!selectedDriver && clockRows.length) setSelectedDriver(clockRows[0].external_id)
  }, [clockRows, selectedDriver])

  const days = useMemo(() => Array.from({ length: 8 }).map((_, index) => {
    const d = new Date(Date.now() - index * 86400000)
    return {
      id: d.toISOString().slice(0, 10),
      label: index === 0 ? 'Today' : d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }),
    }
  }), [])

  const filteredClocks = useMemo(() => {
    const q = queryText.trim().toLowerCase()
    return clockRows.filter((clock) => {
      const matchesStatus = statusFilter === 'all'
        || (statusFilter === 'violations' ? clock.violations.length > 0 : clock.current_status === statusFilter)
      const matchesText = !q || `${clock.driver_name} ${clock.truck_label ?? ''}`.toLowerCase().includes(q)
      return matchesStatus && matchesText
    })
  }, [clockRows, queryText, statusFilter])

  const selectedClock = clockRows.find((clock) => clock.external_id === selectedDriver)
  const info = summary.data
  const counts = info?.duty_counts ?? {}

  async function reloadAll() {
    await Promise.all([summary.reload(), clocks.reload(), logs.reload()])
  }

  return (
    <EldPageLayout
      eyebrow="FMCSA Compliance"
      title="Hours of Service"
      handleLogout={handleLogout}
      subtitle={info?.connected
        ? <span>{info.carrier_name || 'Carrier'}{info.usdot_number ? ` · USDOT ${info.usdot_number}` : ''} · Property-carrying, USA 70 hour / 8 day · Times shown in UTC</span>
        : 'Live duty status, drive time, and record of duty status logs pulled from your ELD.'}
      actions={<EldSyncActions token={token} lastSyncAt={info?.last_sync_at} onDone={reloadAll} />}
    >
      {info && !info.connected ? <EldNotConnected /> : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <EldStatCard label="Driving" value={counts.driving ?? 0} tone="text-green" />
            <EldStatCard label="On duty" value={(counts.on_duty ?? 0) + (counts.yard_move ?? 0)} tone="text-accent-hot" />
            <EldStatCard label="Sleeper berth" value={counts.sleeper_bed ?? 0} tone="text-[#a5b4fc]" />
            <EldStatCard label="Off duty" value={(counts.off_duty ?? 0) + (counts.personal_conveyance ?? 0)} />
            <EldStatCard label="HOS violations" value={info?.hos_violations ?? 0} tone={(info?.hos_violations ?? 0) > 0 ? 'text-red-400' : 'text-green'} hint={`${info?.drivers ?? 0} drivers on ELD`} />
          </div>

          <EldPanel
            title="Driver clocks"
            subtitle="Remaining time on the 11-hour drive, 14-hour shift, 70-hour cycle, and time until a 30-minute break. Counts down live between syncs."
            actions={
              <>
                <input
                  className="w-48 rounded-lg border border-border bg-dark/20 px-2.5 py-1.5 text-xs text-ink outline-none placeholder:text-muted focus:border-[#FF4B2B]"
                  placeholder="Search driver or truck…"
                  value={queryText}
                  onChange={(e) => setQueryText(e.target.value)}
                />
                <FilterChips
                  value={statusFilter}
                  onChange={setStatusFilter}
                  options={[
                    { id: 'all', label: 'All' },
                    { id: 'driving', label: 'Driving' },
                    { id: 'on_duty', label: 'On duty' },
                    { id: 'sleeper_bed', label: 'Sleeper' },
                    { id: 'off_duty', label: 'Off duty' },
                    { id: 'violations', label: 'Violations' },
                  ]}
                />
              </>
            }
          >
            {clocks.loading && !clocks.data ? (
              <p className="px-4 py-10 text-center text-sm text-muted">Loading driver clocks…</p>
            ) : clocks.error ? (
              <p className="px-4 py-10 text-center text-sm text-red-300">{clocks.error}</p>
            ) : filteredClocks.length === 0 ? (
              <p className="px-4 py-10 text-center text-sm text-muted">No drivers match this filter.</p>
            ) : (
              <div className="divide-y divide-border/50">
                {filteredClocks.map((clock) => {
                  const selected = clock.external_id === selectedDriver
                  return (
                    <button
                      type="button"
                      key={clock.external_id}
                      className={`grid w-full gap-3 px-4 py-3 text-left transition md:grid-cols-[minmax(180px,1.2fr)_150px_repeat(4,minmax(92px,1fr))] md:items-center ${selected ? 'bg-[#FF4B2B]/10' : 'hover:bg-white/[0.03]'}`}
                      onClick={() => setSelectedDriver(clock.external_id)}
                    >
                      <div className="min-w-0">
                        <p className="truncate font-head text-sm font-semibold text-ink">{clock.driver_name || 'Unknown driver'}</p>
                        <p className="truncate text-[11px] text-muted">{clock.truck_label ? `Truck ${clock.truck_label}` : 'No vehicle'} · {clock.eld_provider}</p>
                        {(clock.violations.length > 0 || clock.warnings.length > 0) && (
                          <div className="mt-1 flex flex-wrap gap-1">
                            {clock.violations.map((item) => (
                              <span key={item} className="rounded-md bg-red-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-red-300">{item}</span>
                            ))}
                            {clock.warnings.map((item) => (
                              <span key={item} className="rounded-md bg-accent-hot/15 px-1.5 py-0.5 text-[10px] font-semibold text-accent-hot">{item}</span>
                            ))}
                          </div>
                        )}
                      </div>
                      <div>
                        <DutyPill status={clock.current_status} />
                        <p className="mt-1 text-[11px] text-muted">for {formatDurationMs(clock.status_duration_ms)}</p>
                      </div>
                      <HosClockBar label="Drive" remaining={clock.drive_remaining_ms} limit={clock.limits?.drive} />
                      <HosClockBar label="Shift" remaining={clock.shift_remaining_ms} limit={clock.limits?.shift} />
                      <HosClockBar label="Cycle" remaining={clock.cycle_remaining_ms} limit={clock.limits?.cycle} />
                      <HosClockBar label="Break" remaining={clock.break_remaining_ms} limit={clock.limits?.break} />
                    </button>
                  )
                })}
              </div>
            )}
          </EldPanel>

          <EldPanel
            title={selectedClock ? `Record of duty status · ${selectedClock.driver_name}` : 'Record of duty status'}
            subtitle={selectedClock ? `${selectedClock.truck_label ? `Truck ${selectedClock.truck_label} · ` : ''}${selectedClock.cycle_rule || 'USA 70 hour / 8 day'} · Graph in UTC` : 'Select a driver above to view their daily log.'}
            actions={<FilterChips value={day} onChange={setDay} options={days} />}
          >
            <div className="p-4">
              {logs.loading && !logs.data ? (
                <p className="py-8 text-center text-sm text-muted">Loading duty log…</p>
              ) : logs.error ? (
                <p className="py-8 text-center text-sm text-red-300">{logs.error}</p>
              ) : (
                <DutyStatusGraph logs={logs.data?.logs} day={day} />
              )}
            </div>
            {(logs.data?.logs?.length ?? 0) > 0 && (
              <>
              <EldCards type="duty-log" entries={logs.data.logs} identity={(log) => log.id} title={(log) => formatUtc(log.started_at)} description={(log) => dutyMeta(log.status).label} meta={(log) => log.location_name || 'Location not recorded'} filters={{ driver: selectedDriver, day }} />
              <div className="hidden overflow-x-auto border-t border-border/60 2xl:block">
                <table className="w-full min-w-[860px] text-left text-xs">
                  <thead className="bg-dark/30 font-head text-[10px] uppercase tracking-[0.12em] text-muted">
                    <tr>
                      <th className="px-4 py-2.5">Start (UTC)</th>
                      <th className="px-3 py-2.5">Status</th>
                      <th className="px-3 py-2.5">Duration</th>
                      <th className="px-3 py-2.5">Location</th>
                      <th className="px-3 py-2.5 text-right">Odometer (mi)</th>
                      <th className="px-3 py-2.5 text-right">Engine hrs</th>
                      <th className="px-3 py-2.5">Origin</th>
                      <th className="px-4 py-2.5">Remarks</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/40">
                    {logs.data.logs.map((log) => {
                      const end = log.ended_at ? new Date(log.ended_at).getTime() : Date.now()
                      return (
                        <tr key={log.id} className="text-ink">
                          <td className="whitespace-nowrap px-4 py-2.5 font-head font-semibold">{formatUtc(log.started_at)}</td>
                          <td className="px-3 py-2.5"><DutyPill status={log.status} /></td>
                          <td className="whitespace-nowrap px-3 py-2.5">{formatDurationMs(end - new Date(log.started_at).getTime())}{log.ended_at ? '' : ' · now'}</td>
                          <td className="px-3 py-2.5 text-muted">{log.location_name || (log.latitude ? `${log.latitude.toFixed(3)}, ${log.longitude.toFixed(3)}` : '—')}</td>
                          <td className="px-3 py-2.5 text-right">{formatNumber(log.odometer_mi, 1)}</td>
                          <td className="px-3 py-2.5 text-right">{formatNumber(log.engine_hours, 1)}</td>
                          <td className="px-3 py-2.5 capitalize text-muted">{log.origin || '—'}</td>
                          <td className="px-4 py-2.5 text-muted">{log.remarks || '—'}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              </>
            )}
          </EldPanel>
        </>
      )}
    </EldPageLayout>
  )
}

function HealthMetric({ label, value, unit, tone = 'text-ink' }) {
  return (
    <div className="rounded-lg bg-dark/25 px-2.5 py-2">
      <p className="font-head text-[9px] font-bold uppercase tracking-[0.12em] text-muted">{label}</p>
      <p className={`mt-0.5 font-head text-[13px] font-semibold ${tone}`}>
        {value}{value !== '—' && unit ? <span className="ml-0.5 text-[10px] font-medium text-muted">{unit}</span> : null}
      </p>
    </div>
  )
}

export function VehicleHealthPage({ token, handleLogout }) {
  const summary = useEldData(token, '/eld/summary', { refreshMs: 120000 })
  const vehicles = useEldData(token, '/eld/vehicles', { refreshMs: 120000 })
  const [faultFilter, setFaultFilter] = useState('open')
  const faults = useEldData(token, `/eld/faults?status=${faultFilter}`)
  const dvirs = useEldData(token, '/eld/dvirs?days=14')
  const [tab, setTab] = useState('faults')
  const [healthFilter, setHealthFilter] = useState('all')
  const info = summary.data
  const rows = (vehicles.data ?? []).filter((row) => healthFilter === 'all' || row.health === healthFilter)

  async function reloadAll() {
    await Promise.all([summary.reload(), vehicles.reload(), faults.reload(), dvirs.reload()])
  }

  const healthTone = { good: 'bg-green/15 text-green', attention: 'bg-accent-hot/15 text-accent-hot', critical: 'bg-red-500/15 text-red-300' }

  return (
    <EldPageLayout
      eyebrow="Engine & Diagnostics"
      title="Vehicle Health"
      handleLogout={handleLogout}
      subtitle="Odometer, engine hours, fuel, battery, and engine fault codes (DTCs) reported by each truck's ELD, plus driver vehicle inspection reports."
      actions={<EldSyncActions token={token} lastSyncAt={info?.last_sync_at} onDone={reloadAll} />}
    >
      {info && !info.connected ? <EldNotConnected /> : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <EldStatCard label="Vehicles reporting" value={info?.vehicles ?? 0} hint={`${info?.moving ?? 0} moving now`} />
            <EldStatCard label="Open fault codes" value={info?.faults_open ?? 0} tone={(info?.faults_open ?? 0) ? 'text-accent-hot' : 'text-green'} />
            <EldStatCard label="Critical faults" value={info?.faults_critical ?? 0} tone={(info?.faults_critical ?? 0) ? 'text-red-400' : 'text-green'} />
            <EldStatCard label="DVIR defects (14d)" value={info?.dvir_defects ?? 0} tone={(info?.dvir_defects ?? 0) ? 'text-accent-hot' : 'text-green'} />
          </div>

          <EldPanel
            title="Fleet diagnostics"
            subtitle="Latest engine snapshot per truck"
            actions={
              <FilterChips
                value={healthFilter}
                onChange={setHealthFilter}
                options={[
                  { id: 'all', label: 'All' },
                  { id: 'critical', label: 'Critical' },
                  { id: 'attention', label: 'Attention' },
                  { id: 'good', label: 'Good' },
                ]}
              />
            }
          >
            {vehicles.loading && !vehicles.data ? (
              <p className="px-4 py-10 text-center text-sm text-muted">Loading vehicle diagnostics…</p>
            ) : rows.length === 0 ? (
              <p className="px-4 py-10 text-center text-sm text-muted">No vehicles match this filter.</p>
            ) : (
              <div className="grid gap-3 p-4 md:grid-cols-2 2xl:grid-cols-3">
                {rows.map((vehicle) => {
                  const fuel = vehicle.fuel_level_pct
                  return (
                    <article key={vehicle.id} className="rounded-xl border border-border bg-dark/20 p-3.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate font-head text-[15px] font-semibold text-ink">{vehicle.truck_label || vehicle.external_id}</p>
                          <p className="truncate text-[11px] text-muted">{[vehicle.year, vehicle.make, vehicle.model].filter(Boolean).join(' ')}{vehicle.vin ? ` · VIN ${vehicle.vin}` : ''}</p>
                        </div>
                        <span className={`shrink-0 rounded-full px-2 py-0.5 font-head text-[10px] font-bold uppercase tracking-wide ${healthTone[vehicle.health]}`}>{vehicle.health}</span>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-muted">
                        {vehicle.duty_status && <DutyPill status={vehicle.duty_status} />}
                        {vehicle.driver_name && <span>{vehicle.driver_name}</span>}
                        <span className="capitalize">Engine {vehicle.engine_state || '—'}</span>
                      </div>
                      <p className="mt-2 truncate text-[11px] text-muted" title={vehicle.location_name || ''}>
                        {vehicle.location_name || (vehicle.latitude ? `${vehicle.latitude.toFixed(4)}, ${vehicle.longitude.toFixed(4)}` : 'No GPS fix')} · {formatUtc(vehicle.recorded_at)}
                      </p>
                      <div className="mt-3">
                        <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-muted">
                          <span>Fuel</span>
                          <span className={fuel !== null && fuel < 20 ? 'text-red-300' : 'text-ink'}>{formatNumber(fuel)}%</span>
                        </div>
                        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10">
                          <div className={`h-full rounded-full ${fuel !== null && fuel < 20 ? 'bg-red-500' : fuel !== null && fuel < 35 ? 'bg-accent-hot' : 'bg-green'}`} style={{ width: `${Math.max(0, Math.min(100, fuel ?? 0))}%` }} />
                        </div>
                      </div>
                      <div className="mt-3 grid grid-cols-3 gap-1.5">
                        <HealthMetric label="Odometer" value={formatNumber(vehicle.odometer_mi)} unit="mi" />
                        <HealthMetric label="Engine hrs" value={formatNumber(vehicle.engine_hours, 1)} unit="h" />
                        <HealthMetric label="Speed" value={formatNumber(vehicle.speed_mph)} unit="mph" />
                        <HealthMetric label="Battery" value={formatNumber(vehicle.battery_voltage, 1)} unit="V" tone={vehicle.battery_voltage !== null && vehicle.battery_voltage < 12.2 ? 'text-red-300' : 'text-ink'} />
                        <HealthMetric label="Coolant" value={formatNumber(vehicle.coolant_temp_f)} unit="°F" tone={vehicle.coolant_temp_f > 220 ? 'text-red-300' : 'text-ink'} />
                        <HealthMetric label="Oil" value={formatNumber(vehicle.oil_pressure_psi)} unit="psi" />
                        <HealthMetric label="DEF" value={formatNumber(vehicle.def_level_pct)} unit="%" tone={vehicle.def_level_pct !== null && vehicle.def_level_pct < 15 ? 'text-accent-hot' : 'text-ink'} />
                        <HealthMetric label="MPG" value={formatNumber(vehicle.mpg, 1)} />
                        <HealthMetric label="RPM" value={formatNumber(vehicle.engine_rpm)} />
                      </div>
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2.5 text-[11px]">
                        <span className={vehicle.open_faults ? (vehicle.critical_faults ? 'text-red-300' : 'text-accent-hot') : 'text-green'}>
                          {vehicle.open_faults ? `${vehicle.open_faults} active DTC${vehicle.open_faults > 1 ? 's' : ''}${vehicle.critical_faults ? ` · ${vehicle.critical_faults} critical` : ''}` : 'No active DTCs'}
                        </span>
                        <span className="text-muted">
                          DVIR {vehicle.last_dvir_status ? <strong className={vehicle.last_dvir_status === 'defects' ? 'text-accent-hot' : 'text-ink'}>{vehicle.last_dvir_status}</strong> : '—'}
                          {vehicle.last_dvir_at ? ` · ${formatRelative(vehicle.last_dvir_at)}` : ''}
                        </span>
                      </div>
                    </article>
                  )
                })}
              </div>
            )}
          </EldPanel>

          <EldPanel
            title={tab === 'faults' ? 'Engine fault codes (DTCs)' : 'Driver vehicle inspection reports'}
            subtitle={tab === 'faults' ? 'J1939 SPN/FMI and OBD-II codes reported by the ELD' : 'Pre-trip and post-trip inspections from the last 14 days'}
            actions={
              <>
                <FilterChips value={tab} onChange={setTab} options={[{ id: 'faults', label: 'Fault codes' }, { id: 'dvirs', label: 'DVIRs' }]} />
                {tab === 'faults' && (
                  <FilterChips value={faultFilter} onChange={setFaultFilter} options={[{ id: 'open', label: 'Active' }, { id: 'closed', label: 'Cleared' }, { id: 'all', label: 'All' }]} />
                )}
              </>
            }
          >
            {tab === 'faults' ? (
              (faults.data ?? []).length === 0 ? (
                <p className="px-4 py-10 text-center text-sm text-muted">{faults.loading ? 'Loading fault codes…' : 'No fault codes for this filter.'}</p>
              ) : (
                <>
                <EldCards type="fault" entries={faults.data} identity={(fault) => fault.id} title={(fault) => fault.code} description={(fault) => fault.description || 'Description not recorded'} meta={(fault) => `${fault.truck_label || 'Truck not recorded'} · ${fault.status}`} />
                <div className="hidden overflow-x-auto 2xl:block">
                  <table className="w-full min-w-[900px] text-left text-xs">
                    <thead className="bg-dark/30 font-head text-[10px] uppercase tracking-[0.12em] text-muted">
                      <tr>
                        <th className="px-4 py-2.5">Severity</th>
                        <th className="px-3 py-2.5">Truck</th>
                        <th className="px-3 py-2.5">Code</th>
                        <th className="px-3 py-2.5">Description</th>
                        <th className="px-3 py-2.5">MIL</th>
                        <th className="px-3 py-2.5">Status</th>
                        <th className="px-4 py-2.5">Observed</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/40">
                      {faults.data.map((fault) => (
                        <tr key={fault.id} className="text-ink">
                          <td className="px-4 py-2.5"><span className={`rounded-full border px-2 py-0.5 font-head text-[10px] font-bold uppercase ${SEVERITY_TONES[fault.severity] ?? SEVERITY_TONES.info}`}>{fault.severity}</span></td>
                          <td className="px-3 py-2.5 font-head font-semibold">{fault.truck_label || '—'}</td>
                          <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[11px]">{fault.code}{fault.protocol ? <span className="ml-1 text-muted">({fault.protocol})</span> : null}</td>
                          <td className="px-3 py-2.5 text-muted">{fault.description || '—'}</td>
                          <td className="px-3 py-2.5">{fault.mil_on === null ? '—' : fault.mil_on ? <span className="text-accent-hot">On</span> : 'Off'}</td>
                          <td className="px-3 py-2.5 capitalize">{fault.status}</td>
                          <td className="whitespace-nowrap px-4 py-2.5 text-muted">{formatUtc(fault.observed_at)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                </>
              )
            ) : (dvirs.data ?? []).length === 0 ? (
              <p className="px-4 py-10 text-center text-sm text-muted">
                {dvirs.loading ? 'Loading inspections…' : 'No DVIRs in the last 14 days. Rock ELD via Terminal does not expose DVIRs; Samsara and Motive do.'}
              </p>
            ) : (
              <>
              <EldCards type="inspection" entries={dvirs.data} identity={(dvir) => dvir.id} title={(dvir) => `${dvir.truck_label || 'Truck not recorded'} · ${formatUtc(dvir.inspected_at)}`} description={(dvir) => dvir.driver_name || 'Driver not recorded'} meta={(dvir) => dvir.status} />
              <div className="hidden overflow-x-auto 2xl:block">
                <table className="w-full min-w-[900px] text-left text-xs">
                  <thead className="bg-dark/30 font-head text-[10px] uppercase tracking-[0.12em] text-muted">
                    <tr>
                      <th className="px-4 py-2.5">Inspected (UTC)</th>
                      <th className="px-3 py-2.5">Truck</th>
                      <th className="px-3 py-2.5">Driver</th>
                      <th className="px-3 py-2.5">Type</th>
                      <th className="px-3 py-2.5">Result</th>
                      <th className="px-3 py-2.5">Defects</th>
                      <th className="px-3 py-2.5 text-right">Odometer</th>
                      <th className="px-4 py-2.5">Mechanic sign-off</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/40">
                    {dvirs.data.map((dvir) => (
                      <tr key={dvir.id} className="text-ink">
                        <td className="whitespace-nowrap px-4 py-2.5 font-head font-semibold">{formatUtc(dvir.inspected_at)}</td>
                        <td className="px-3 py-2.5">{dvir.truck_label || '—'}</td>
                        <td className="px-3 py-2.5">{dvir.driver_name || '—'}</td>
                        <td className="px-3 py-2.5">{dvir.inspection_type === 'pre_trip' ? 'Pre-trip' : 'Post-trip'}</td>
                        <td className="px-3 py-2.5">
                          <span className={`rounded-full px-2 py-0.5 font-head text-[10px] font-bold uppercase ${dvir.status === 'defects' ? 'bg-accent-hot/15 text-accent-hot' : dvir.status === 'corrected' ? 'bg-[#818cf8]/15 text-[#a5b4fc]' : 'bg-green/15 text-green'}`}>
                            {dvir.status === 'safe' ? 'Safe to operate' : dvir.status}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-muted">
                          {dvir.defects?.length ? dvir.defects.map((defect) => `${defect.component}: ${defect.note}`).join('; ') : 'None'}
                        </td>
                        <td className="px-3 py-2.5 text-right">{formatNumber(dvir.odometer_mi)}</td>
                        <td className="whitespace-nowrap px-4 py-2.5 text-muted">{dvir.mechanic_signed_at ? formatUtc(dvir.mechanic_signed_at) : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              </>
            )}
          </EldPanel>
        </>
      )}
    </EldPageLayout>
  )
}

export function SafetyPage({ token, handleLogout }) {
  const [days, setDays] = useState(30)
  const [typeFilter, setTypeFilter] = useState('all')
  const summary = useEldData(token, '/eld/summary', { refreshMs: 120000 })
  const safety = useEldData(token, `/eld/safety?days=${days}`)
  const geofence = useEldData(token, '/eld/geofence-events?days=7')
  const info = summary.data
  const data = safety.data
  const events = (data?.events ?? []).filter((event) => typeFilter === 'all' || event.event_type === typeFilter)
  const maxTypeCount = Math.max(1, ...Object.values(data?.by_type ?? {}))

  async function reloadAll() {
    await Promise.all([summary.reload(), safety.reload(), geofence.reload()])
  }

  const scoreTone = (score) => (score >= 85 ? 'text-green' : score >= 70 ? 'text-accent-hot' : 'text-red-400')

  return (
    <EldPageLayout
      eyebrow="Telematics & Safety"
      title="Safety"
      handleLogout={handleLogout}
      subtitle="Harsh braking, acceleration, cornering, and speeding events detected by the ELD, driver scorecards, and geofence activity."
      actions={<EldSyncActions token={token} lastSyncAt={info?.last_sync_at} onDone={reloadAll} />}
    >
      {info && !info.connected ? <EldNotConnected /> : (
        <>
          <div className="flex justify-end">
            <FilterChips value={days} onChange={setDays} options={[{ id: 7, label: 'Last 7 days' }, { id: 30, label: 'Last 30 days' }, { id: 90, label: 'Last 90 days' }]} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <EldStatCard label="Fleet safety score" value={data?.fleet_score ?? '—'} tone={data?.fleet_score ? scoreTone(data.fleet_score) : 'text-ink'} hint="100 = no events" />
            <EldStatCard label="Safety events" value={data?.total ?? 0} />
            <EldStatCard label="High severity" value={data?.by_severity?.high ?? 0} tone={(data?.by_severity?.high ?? 0) ? 'text-red-400' : 'text-green'} />
            <EldStatCard label="Avg over speed limit" value={data?.avg_over_limit_mph ? `+${data.avg_over_limit_mph}` : '—'} hint="mph on speeding events" tone="text-accent-hot" />
          </div>

          <div className="grid gap-5 xl:grid-cols-[380px_minmax(0,1fr)]">
            <EldPanel title="Events by type">
              <div className="space-y-3 p-4">
                {Object.keys(data?.by_type ?? {}).length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted">No safety events in this period.</p>
                ) : Object.entries(data.by_type).sort((a, b) => b[1] - a[1]).map(([type, count]) => (
                  <button type="button" key={type} className="block w-full text-left" onClick={() => setTypeFilter(typeFilter === type ? 'all' : type)}>
                    <div className="flex items-center justify-between text-xs">
                      <span className={`font-head font-semibold ${typeFilter === type ? 'text-[#FF4B2B]' : 'text-ink'}`}>{SAFETY_TYPE_LABELS[type] ?? type}</span>
                      <span className="text-muted">{count}</span>
                    </div>
                    <div className="mt-1 h-2 overflow-hidden rounded-full bg-white/10">
                      <div className="h-full rounded-full bg-[#FF4B2B]" style={{ width: `${(count / maxTypeCount) * 100}%` }} />
                    </div>
                  </button>
                ))}
              </div>
            </EldPanel>

            <EldPanel title="Driver scorecards" subtitle="Score drops with each event, weighted by severity">
              {(data?.scorecards ?? []).length === 0 ? (
                <p className="px-4 py-10 text-center text-sm text-muted">No drivers reporting yet.</p>
              ) : (
                <>
                <EldCards type="scorecard" entries={data.scorecards} identity={(card) => card.driver_name} title={(card) => card.driver_name} description={(card) => `Score ${card.score} · ${card.events} events`} filters={{ days: String(days) }} />
                <div className="hidden overflow-x-auto 2xl:block">
                  <table className="w-full min-w-[640px] text-left text-xs">
                    <thead className="bg-dark/30 font-head text-[10px] uppercase tracking-[0.12em] text-muted">
                      <tr>
                        <th className="px-4 py-2.5">Driver</th>
                        <th className="px-3 py-2.5">Score</th>
                        <th className="px-3 py-2.5 text-right">Events</th>
                        <th className="px-4 py-2.5">Breakdown</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/40">
                      {data.scorecards.map((card) => (
                        <tr key={card.driver_name} className="text-ink">
                          <td className="px-4 py-2.5 font-head font-semibold">{card.driver_name}</td>
                          <td className="px-3 py-2.5">
                            <div className="flex items-center gap-2">
                              <span className={`w-8 font-head text-sm font-semibold ${scoreTone(card.score)}`}>{card.score}</span>
                              <div className="h-1.5 w-24 overflow-hidden rounded-full bg-white/10">
                                <div className={`h-full rounded-full ${card.score >= 85 ? 'bg-green' : card.score >= 70 ? 'bg-accent-hot' : 'bg-red-500'}`} style={{ width: `${card.score}%` }} />
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-right">{card.events}</td>
                          <td className="px-4 py-2.5 text-muted">
                            {Object.entries(card.by_type ?? {}).map(([type, count]) => `${SAFETY_TYPE_LABELS[type] ?? type} ${count}`).join(' · ') || 'Clean'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                </>
              )}
            </EldPanel>
          </div>

          <EldPanel
            title="Safety event log"
            subtitle={typeFilter === 'all' ? 'All event types' : `Filtered to ${SAFETY_TYPE_LABELS[typeFilter] ?? typeFilter}`}
            actions={typeFilter !== 'all' && (
              <button type="button" className="rounded-lg border border-border bg-dark/20 px-2.5 py-1.5 font-head text-[11px] font-semibold text-muted hover:text-ink" onClick={() => setTypeFilter('all')}>
                Clear filter
              </button>
            )}
          >
            {events.length === 0 ? (
              <p className="px-4 py-10 text-center text-sm text-muted">{safety.loading ? 'Loading events…' : 'No events for this filter.'}</p>
            ) : (
              <>
              <EldCards type="safety-event" entries={events} identity={(event) => event.id} title={(event) => SAFETY_TYPE_LABELS[event.event_type] ?? event.event_type} description={(event) => `${event.driver_name || 'Driver not recorded'} · ${event.truck_label || 'Truck not recorded'}`} meta={(event) => formatUtc(event.occurred_at)} filters={{ days: String(days) }} />
              <div className="hidden overflow-x-auto 2xl:block">
                <table className="w-full min-w-[920px] text-left text-xs">
                  <thead className="bg-dark/30 font-head text-[10px] uppercase tracking-[0.12em] text-muted">
                    <tr>
                      <th className="px-4 py-2.5">Time (UTC)</th>
                      <th className="px-3 py-2.5">Event</th>
                      <th className="px-3 py-2.5">Severity</th>
                      <th className="px-3 py-2.5">Driver</th>
                      <th className="px-3 py-2.5">Truck</th>
                      <th className="px-3 py-2.5 text-right">Speed / limit</th>
                      <th className="px-3 py-2.5 text-right">G-force</th>
                      <th className="px-4 py-2.5">Location</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/40">
                    {events.map((event) => (
                      <tr key={event.id} className="text-ink">
                        <td className="whitespace-nowrap px-4 py-2.5 font-head font-semibold">{formatUtc(event.occurred_at)}</td>
                        <td className="px-3 py-2.5">{SAFETY_TYPE_LABELS[event.event_type] ?? event.event_type}</td>
                        <td className="px-3 py-2.5"><span className={`rounded-full border px-2 py-0.5 font-head text-[10px] font-bold uppercase ${SEVERITY_TONES[event.severity] ?? SEVERITY_TONES.info}`}>{event.severity || '—'}</span></td>
                        <td className="px-3 py-2.5">{event.driver_name || '—'}</td>
                        <td className="px-3 py-2.5">{event.truck_label || '—'}</td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-right">
                          {event.max_speed_mph ? `${formatNumber(event.max_speed_mph)} mph` : '—'}
                          {event.speed_limit_mph ? <span className="text-muted"> / {formatNumber(event.speed_limit_mph)}</span> : null}
                        </td>
                        <td className="px-3 py-2.5 text-right">{event.g_force ? `${formatNumber(event.g_force, 2)} g` : '—'}</td>
                        <td className="px-4 py-2.5 text-muted">{event.location_name || (event.latitude ? `${event.latitude.toFixed(3)}, ${event.longitude.toFixed(3)}` : '—')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              </>
            )}
          </EldPanel>

          <EldPanel title="Geofence activity" subtitle="Arrivals and departures detected from ELD GPS positions over the last 7 days">
            {(geofence.data ?? []).length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-muted">No geofence crossings yet. Geofences you create for yards, shippers, and receivers are checked on every ELD sync.</p>
            ) : (
              <div className="divide-y divide-border/50">
                {geofence.data.map((item) => (
                  <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs">
                    <div className="flex items-center gap-2">
                      <span className={`rounded-full px-2 py-0.5 font-head text-[10px] font-bold uppercase ${item.event === 'enter' ? 'bg-green/15 text-green' : 'bg-white/10 text-muted'}`}>{item.event === 'enter' ? 'Arrived' : 'Departed'}</span>
                      <span className="font-head font-semibold text-ink">{item.truck_label || `Truck ${item.truck_id}`}</span>
                      <span className="text-muted">{item.geofence_name}</span>
                    </div>
                    <span className="text-muted">{formatUtc(item.occurred_at)}{item.dwell_minutes ? ` · dwell ${formatDurationMs(item.dwell_minutes * 60000)}` : ''}</span>
                  </div>
                ))}
              </div>
            )}
          </EldPanel>
        </>
      )}
    </EldPageLayout>
  )
}

export function IftaMileagePage({ token, handleLogout }) {
  const [quarter, setQuarter] = useState('')
  const summary = useEldData(token, '/eld/summary', { refreshMs: 120000 })
  const ifta = useEldData(token, `/eld/ifta${quarter ? `?quarter=${quarter}` : ''}`)
  const info = summary.data
  const data = ifta.data
  const maxMiles = Math.max(1, ...(data?.jurisdictions ?? []).map((item) => item.miles))
  const topStates = (data?.jurisdictions ?? []).slice(0, 6).map((item) => item.jurisdiction)

  function exportCsv() {
    if (!data) return
    const lines = [['Jurisdiction', 'Miles', 'Percent', 'Taxable gallons', 'Purchased gallons', 'Net tax']]
    data.jurisdictions.forEach((item) => {
      lines.push([item.jurisdiction, item.miles, item.pct, item.taxable_gallons ?? '', item.purchased_gallons ?? '', item.net_tax ?? ''])
    })
    lines.push([])
    lines.push(['Truck', 'Total miles', ...topStates])
    data.vehicles.forEach((vehicle) => {
      lines.push([vehicle.truck_label, vehicle.total_miles, ...topStates.map((state) => vehicle.by_jurisdiction[state] ?? 0)])
    })
    const blob = new Blob([lines.map((line) => line.join(',')).join('\n')], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `ifta-mileage-${data.quarter}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  async function reloadAll() {
    await Promise.all([summary.reload(), ifta.reload()])
  }

  return (
    <EldPageLayout
      eyebrow="Fuel Tax Reporting"
      title="IFTA Mileage"
      handleLogout={handleLogout}
      subtitle="State-by-state miles calculated automatically from ELD GPS. Add fuel receipts under IFTA records to compute taxable gallons and net tax per jurisdiction."
      actions={
        <>
          <button
            type="button"
            className="rounded-xl border border-border bg-card px-3 py-2 font-head text-xs font-semibold text-ink transition hover:border-[#FF4B2B] disabled:opacity-45"
            onClick={exportCsv}
            disabled={!data?.jurisdictions?.length}
          >
            Export CSV
          </button>
          <EldSyncActions token={token} lastSyncAt={info?.last_sync_at} onDone={reloadAll} />
        </>
      }
    >
      {info && !info.connected ? <EldNotConnected /> : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <FilterChips
              value={data?.quarter ?? quarter}
              onChange={setQuarter}
              options={(data?.available_quarters ?? []).map((item) => ({ id: item, label: item.replace('-', ' ') }))}
            />
            {data && (
              <div className="flex flex-wrap gap-1.5 text-[11px] text-muted">
                {Object.entries(data.by_month).map(([month, miles]) => (
                  <span key={month} className="rounded-lg border border-border bg-dark/20 px-2.5 py-1.5">
                    {new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' })}: <strong className="text-ink">{formatNumber(miles)} mi</strong>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <EldStatCard label="Total miles" value={formatNumber(data?.total_miles)} hint={data?.quarter} />
            <EldStatCard label="Jurisdictions" value={data?.jurisdictions?.length ?? 0} />
            <EldStatCard label="Trucks reporting" value={data?.vehicles?.length ?? 0} />
            <EldStatCard label="Fleet MPG" value={data?.fleet_mpg ? formatNumber(data.fleet_mpg, 2) : '—'} hint={data?.total_gallons ? `${formatNumber(data.total_gallons)} gal purchased` : 'Needs fuel receipts'} />
          </div>

          <EldPanel title="Miles by jurisdiction" subtitle="Calculated by your ELD provider from GPS breadcrumbs">
            {(data?.jurisdictions ?? []).length === 0 ? (
              <p className="px-4 py-10 text-center text-sm text-muted">{ifta.loading ? 'Loading IFTA miles…' : 'No jurisdiction miles reported for this quarter yet.'}</p>
            ) : (
              <>
              <EldCards type="jurisdiction" entries={data.jurisdictions} identity={(item) => item.jurisdiction} title={(item) => item.jurisdiction} description={(item) => `${formatNumber(item.miles, 1)} miles · ${item.pct}%`} filters={{ quarter: data.quarter }} />
              <div className="hidden overflow-x-auto 2xl:block">
                <table className="w-full min-w-[760px] text-left text-xs">
                  <thead className="bg-dark/30 font-head text-[10px] uppercase tracking-[0.12em] text-muted">
                    <tr>
                      <th className="px-4 py-2.5">State</th>
                      <th className="px-3 py-2.5">Share</th>
                      <th className="px-3 py-2.5 text-right">Miles</th>
                      <th className="px-3 py-2.5 text-right">Taxable gal</th>
                      <th className="px-3 py-2.5 text-right">Purchased gal</th>
                      <th className="px-4 py-2.5 text-right">Net tax</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/40">
                    {data.jurisdictions.map((item) => (
                      <tr key={item.jurisdiction} className="text-ink">
                        <td className="px-4 py-2.5 font-head text-sm font-semibold">{item.jurisdiction}</td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-2">
                            <div className="h-2 w-40 overflow-hidden rounded-full bg-white/10">
                              <div className="h-full rounded-full bg-[#FF4B2B]" style={{ width: `${(item.miles / maxMiles) * 100}%` }} />
                            </div>
                            <span className="text-muted">{item.pct}%</span>
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-right font-head font-semibold">{formatNumber(item.miles, 1)}</td>
                        <td className="px-3 py-2.5 text-right">{formatNumber(item.taxable_gallons, 1)}</td>
                        <td className="px-3 py-2.5 text-right">{formatNumber(item.purchased_gallons, 1)}</td>
                        <td className={`px-4 py-2.5 text-right ${item.net_tax > 0 ? 'text-accent-hot' : item.net_tax < 0 ? 'text-green' : ''}`}>
                          {item.net_tax === null || item.net_tax === undefined ? '—' : `$${formatNumber(item.net_tax, 2)}`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              </>
            )}
          </EldPanel>

          <EldPanel title="Miles by truck" subtitle="Per-vehicle split across the top jurisdictions this quarter">
            {(data?.vehicles ?? []).length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-muted">No vehicle mileage yet.</p>
            ) : (
              <>
              <EldCards type="vehicle-mileage" entries={data.vehicles} identity={(vehicle) => vehicle.truck_id ?? 'unassigned'} title={(vehicle) => vehicle.truck_label || 'Unassigned vehicle'} description={(vehicle) => `${formatNumber(vehicle.total_miles)} miles`} filters={{ quarter: data.quarter }} />
              <div className="hidden overflow-x-auto 2xl:block">
                <table className="w-full min-w-[760px] text-left text-xs">
                  <thead className="bg-dark/30 font-head text-[10px] uppercase tracking-[0.12em] text-muted">
                    <tr>
                      <th className="px-4 py-2.5">Truck</th>
                      <th className="px-3 py-2.5 text-right">Total</th>
                      {topStates.map((state) => <th key={state} className="px-3 py-2.5 text-right">{state}</th>)}
                      <th className="px-4 py-2.5 text-right">Other</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/40">
                    {data.vehicles.map((vehicle) => {
                      const shown = topStates.reduce((sum, state) => sum + (vehicle.by_jurisdiction[state] ?? 0), 0)
                      return (
                        <tr key={vehicle.truck_id ?? vehicle.truck_label} className="text-ink">
                          <td className="px-4 py-2.5 font-head font-semibold">{vehicle.truck_label}</td>
                          <td className="px-3 py-2.5 text-right font-head font-semibold">{formatNumber(vehicle.total_miles)}</td>
                          {topStates.map((state) => (
                            <td key={state} className="px-3 py-2.5 text-right text-muted">{vehicle.by_jurisdiction[state] ? formatNumber(vehicle.by_jurisdiction[state]) : '—'}</td>
                          ))}
                          <td className="px-4 py-2.5 text-right text-muted">{formatNumber(Math.max(0, vehicle.total_miles - shown))}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              </>
            )}
          </EldPanel>
        </>
      )}
    </EldPageLayout>
  )
}

export function EldAlertsPage({ token, handleLogout }) {
  const summary = useEldData(token, '/eld/summary', { refreshMs: 60000 })
  const [category, setCategory] = useState('all')
  const info = summary.data
  const alerts = info?.alerts ?? []
  const filtered = alerts.filter((alert) => category === 'all' || alert.category === category)
  const categoryLabels = { hos: 'Hours of Service', fault: 'Engine faults', dvir: 'DVIR defects', safety: 'Safety', fuel: 'Fuel', battery: 'Battery' }
  const categories = Object.keys(categoryLabels).filter((key) => alerts.some((alert) => alert.category === key))

  return (
    <EldPageLayout
      eyebrow="Operations"
      title="Alerts"
      handleLogout={handleLogout}
      subtitle="HOS violations, critical fault codes, unresolved DVIR defects, severe driving events, and low fuel or battery — generated from ELD data."
      actions={<EldSyncActions token={token} lastSyncAt={info?.last_sync_at} onDone={summary.reload} />}
    >
      {info && !info.connected ? <EldNotConnected /> : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <EldStatCard label="Open alerts" value={alerts.length} />
            <EldStatCard label="Critical" value={alerts.filter((alert) => alert.severity === 'critical').length} tone="text-red-400" />
            <EldStatCard label="HOS violations" value={info?.hos_violations ?? 0} tone={(info?.hos_violations ?? 0) ? 'text-red-400' : 'text-green'} />
            <EldStatCard label="High-severity events (7d)" value={info?.safety_high_7d ?? 0} tone="text-accent-hot" />
          </div>
          <EldPanel
            title="Alert feed"
            subtitle="Critical items first, newest within each severity"
            actions={<FilterChips value={category} onChange={setCategory} options={[{ id: 'all', label: 'All' }, ...categories.map((key) => ({ id: key, label: categoryLabels[key] }))]} />}
          >
            {filtered.length === 0 ? (
              <p className="px-4 py-10 text-center text-sm text-muted">{summary.loading ? 'Loading alerts…' : 'No alerts. Your fleet is clear.'}</p>
            ) : (
              <div className="divide-y divide-border/50">
                {filtered.map((alert, index) => (
                  <div key={`${alert.category}-${index}`} className="flex flex-wrap items-start justify-between gap-3 px-4 py-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <span className={`mt-0.5 shrink-0 rounded-full border px-2 py-0.5 font-head text-[10px] font-bold uppercase ${SEVERITY_TONES[alert.severity] ?? SEVERITY_TONES.info}`}>{alert.severity}</span>
                      <div className="min-w-0">
                        <p className="font-head text-sm font-semibold text-ink">{alert.title}</p>
                        <p className="text-xs text-muted">{alert.detail || '—'}</p>
                      </div>
                    </div>
                    <div className="text-right text-[11px] text-muted">
                      <p className="font-head font-semibold text-ink">{alert.truck_label || '—'}</p>
                      <p>{categoryLabels[alert.category]} · {formatRelative(alert.at)}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </EldPanel>
        </>
      )}
    </EldPageLayout>
  )
}
