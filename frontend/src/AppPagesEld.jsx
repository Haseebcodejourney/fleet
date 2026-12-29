import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { apiRequest } from './appShared'
import { FleetPortalRail } from './AppShellComponents'
import { RailItemIcon } from './AppIcons'
import { DUTY_GRAPH_ROWS, SAFETY_TYPE_LABELS, SEVERITY_TONES, dutyMeta, formatDurationMs, formatUtc, formatRelative, formatNumber, useEldData } from './appEldShared'
import { ProfileDetails, RecordCard } from './RecordProfiles'

function AnimatedNumber({ value }) {
  const [display, setDisplay] = useState(value)
  const prev = useRef(value)
  useEffect(() => {
    const from = prev.current
    prev.current = value
    if (from === value || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setDisplay(value); return undefined }
    let raf
    const start = performance.now()
    const step = (now) => {
      const t = Math.min(1, (now - start) / 550)
      setDisplay(from + (value - from) * (1 - (1 - t) ** 3))
      if (t < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [value])
  return <>{Math.round(display)}</>
}

function eldInitials(name) {
  return (name ?? '?').trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('') || '?'
}

function shareOf(value, total) {
  return total ? Math.max(0, Math.min(100, Math.round((value / total) * 100))) : 0
}

const ELD_ICONS = {
  clock: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2',
  wheel: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3.5 9h5.6M14.9 9h5.6M12 15v7',
  moon: 'M21 12.8A9 9 0 1 1 11.2 3 7 7 0 0 0 21 12.8z',
  pause: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM10 9v6M14 9v6',
  alert: 'M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0zM12 9v4M12 17h.01',
  truck: 'M3 7h11v10H3zM14 10h4l3 3v4h-7zM7 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  wrench: 'M14.7 6.3a4.5 4.5 0 0 0-6 6L3 18l3 3 5.7-5.7a4.5 4.5 0 0 0 6-6L14 13l-3-3 3.7-3.7z',
  shield: 'M12 22s8-3.6 8-10V5l-8-3-8 3v7c0 6.4 8 10 8 10zM9 11.5l2 2 4-4.5',
  gauge: 'M12 15l4-6M4 15a8 8 0 1 1 16 0M12 19h.01',
  bell: 'M18 8a6 6 0 1 0-12 0c0 7-3 8-3 8h18s-3-1-3-8M10.3 21a2 2 0 0 0 3.4 0',
  map: 'M9 20l-5.5-2.5v-13L9 7l6-2.5L20.5 7v13L15 17.5 9 20zM9 7v13M15 4.5v13',
  fuel: 'M5 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3 21h14M15 9l3 3v5a2 2 0 0 0 4 0V9.5L19 6M8 7h4v4H8z',
  check: 'M22 11.1V12a10 10 0 1 1-5.9-9.1M22 4 12 14l-3-3',
  activity: 'M22 12h-4l-3 9L9 3l-3 9H2',
  doc: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M9 13h6M9 17h6',
}

function EldIcon({ path, className = 'h-[18px] w-[18px]' }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true"><path d={path} /></svg>
  )
}

function EldDonut({ pct, label, sub, legend = [], color }) {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(pct) ? pct : 0))
  const circumference = 2 * Math.PI * 30
  const ring = color ?? (clamped >= 75 ? '#33d17a' : clamped >= 40 ? '#e39a12' : '#f87171')
  return (
    <article className="fm-card fm-stat flex items-center gap-4 px-5 py-4 sm:col-span-2 xl:col-span-1" style={{ '--fm-delay': '300ms' }} aria-label={label}>
      <div className="relative h-[84px] w-[84px] shrink-0">
        <svg viewBox="0 0 76 76" className="h-full w-full -rotate-90" aria-hidden="true">
          <circle cx="38" cy="38" r="30" fill="none" strokeWidth="8" className="stroke-border/60" />
          <circle cx="38" cy="38" r="30" fill="none" strokeWidth="8" strokeLinecap="round" stroke={ring}
            strokeDasharray={circumference} strokeDashoffset={circumference * (1 - clamped / 100)} className="eld-donut-ring" />
        </svg>
        <div className="absolute inset-0 grid place-items-center">
          <span className="font-head text-lg font-semibold tabular-nums text-ink"><AnimatedNumber value={Math.round(clamped)} />%</span>
        </div>
      </div>
      <div className="min-w-0">
        <p className="font-head text-sm font-semibold text-ink">{label}</p>
        {sub && <p className="mt-0.5 text-xs text-muted">{sub}</p>}
        {legend.length > 0 && (
          <ul className="mt-2.5 space-y-1 text-xs text-muted">
            {legend.map((item) => (
              <li key={item.label} className="flex items-center gap-2">
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: item.color }} aria-hidden="true" />
                <span className="truncate">{item.label}</span> · <span className="tabular-nums text-ink">{item.value}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </article>
  )
}

function EldEmpty({ icon = ELD_ICONS.check, title, description, children }) {
  return (
    <div className="drv-empty px-5 py-12 text-center" role="status">
      <span className="drv-empty-ring mx-auto grid h-[72px] w-[72px] place-items-center rounded-full text-accent" aria-hidden="true">
        <EldIcon path={icon} className="h-8 w-8" />
      </span>
      <p className="mt-4 font-head text-sm font-semibold text-ink">{title}</p>
      {description && <p className="mx-auto mt-1 max-w-md text-xs text-muted">{description}</p>}
      {children}
    </div>
  )
}

function EldState({ tone = 'muted', children }) {
  return (
    <div className="drv-empty px-5 py-12 text-center" role={tone === 'error' ? 'alert' : 'status'}>
      <span className={`drv-empty-ring mx-auto grid h-[72px] w-[72px] place-items-center rounded-full ${tone === 'error' ? 'text-red-400' : 'text-accent'}`} aria-hidden="true">
        <EldIcon path={tone === 'error' ? ELD_ICONS.alert : ELD_ICONS.activity} className="h-8 w-8" />
      </span>
      <p className={`mt-4 text-sm ${tone === 'error' ? 'font-medium text-red-300' : 'text-muted'}`}>{children}</p>
    </div>
  )
}

function eldProfilePath(type, key, filters = {}) {
  const query = new URLSearchParams({ key: String(key), ...filters })
  return `/eld-records/${type}?${query}`
}

function EldCards({ type, entries, identity, title, description, meta, filters }) {
  const navigate = useNavigate()
  return <div className="eld-cards grid gap-3 p-4 sm:grid-cols-2 2xl:hidden">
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
    <button type="button" className="fm-rise inline-flex h-10 items-center gap-2 self-start rounded-xl border border-border bg-card px-3.5 font-head text-xs font-semibold text-ink transition hover:-translate-y-px hover:border-border-strong focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" onClick={() => navigate(settings?.back ?? '/portal')}>&larr; Back to records</button>
    {result.loading && <section className="fm-card"><EldState>Loading record...</EldState></section>}
    {result.error && <section className="fm-card rte-attention"><EldState tone="error">{result.error}</EldState></section>}
    {!result.loading && !result.error && !item && (
      <section className="fm-card">
        <EldEmpty icon={ELD_ICONS.doc} title="Record not found or no longer accessible." />
      </section>
    )}
    {item && (
      <section className="fm-card eld-profile px-5 py-5" style={{ '--fm-delay': '60ms' }}>
        <ProfileDetails fields={fields} />
      </section>
    )}
  </EldPageLayout>
}

function EldPageLayout({ eyebrow, title, subtitle, actions, badge, handleLogout, children }) {
  const location = useLocation()
  const navigate = useNavigate()
  const [railCollapsed, setRailCollapsed] = useState(false)
  const iconKey = location.pathname.slice(1).split('/')[0]
  const breadcrumb = eyebrow && eyebrow !== 'Operations' ? <>Operations <span className="text-accent">/</span> {eyebrow} <span className="text-accent">/</span> {title}</> : <>Operations <span className="text-accent">/</span> {title}</>
  return (
    <div className="fm-shell h-[100vh] h-svh max-h-[100vh] overflow-hidden text-ink grid grid-cols-[auto_minmax(0,1fr)]">
      <FleetPortalRail
        railCollapsed={railCollapsed}
        setRailCollapsed={setRailCollapsed}
        currentPath={location.pathname}
        navigate={navigate}
        handleLogout={handleLogout}
      />
      <section className="flex min-h-0 min-w-0 flex-col overflow-y-auto md:overflow-hidden">
        <header className="fm-topbar z-10 shrink-0 border-b border-border px-4 py-3 pr-[7.5rem] sm:px-6 sm:pr-[8rem] xl:px-8 xl:pr-[8rem]">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex min-w-0 items-center gap-3">
              <span className="fm-logo-tile grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-white"><RailItemIcon itemKey={iconKey} /></span>
              <div className="min-w-0">
                <p className="truncate font-head text-[10px] font-bold uppercase tracking-[0.16em] text-muted">{breadcrumb}</p>
                <h1 className="flex items-center gap-2 font-head text-[20px] font-semibold leading-tight tracking-[-0.01em] text-ink">
                  {title}
                  {badge !== undefined && badge !== null && badge !== '' && (
                    <span className="rounded-full border border-accent/25 bg-accent/10 px-2.5 py-0.5 font-head text-[11px] font-bold tabular-nums text-accent">{badge}</span>
                  )}
                </h1>
                {subtitle && <div className="hidden max-w-3xl truncate text-[12px] text-muted lg:block">{subtitle}</div>}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">{actions}</div>
          </div>
          {subtitle && <div className="mt-2 text-[12px] text-muted lg:hidden">{subtitle}</div>}
        </header>
        <div className="fleet-manager-scroll min-h-0 flex-none px-4 py-4 sm:px-6 md:flex-1 md:overflow-y-auto md:overscroll-contain lg:py-5 xl:px-8" tabIndex={0} aria-label={title}>
          <div className="mx-auto flex w-full max-w-[1680px] flex-col gap-4 pb-8">{children}</div>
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
      {note && <span className="max-w-[260px] truncate rounded-full border border-border bg-card px-2.5 py-1 text-[11px] text-muted" title={note}>{note}</span>}
      {lastSyncAt && <span className="hidden text-[11px] tabular-nums text-muted xl:inline">ELD sync {formatRelative(lastSyncAt)}</span>}
      <button
        type="button"
        className="group inline-flex h-10 items-center gap-2 rounded-xl border border-border bg-card px-4 font-head text-xs font-semibold text-ink transition hover:-translate-y-px hover:border-border-strong focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-45"
        onClick={() => run('refresh')}
        disabled={!!busy}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4 transition-transform duration-300 group-hover:rotate-180" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36M21 3v6h-6" /></svg>
        {busy === 'refresh' ? 'Refreshing…' : 'Refresh'}
      </button>
      <button
        type="button"
        className="inline-flex h-10 items-center gap-2 rounded-xl bg-gradient-to-r from-[#ff6a4d] to-[#ff4b2b] px-4 font-head text-xs font-semibold text-white shadow-lg shadow-accent/25 transition hover:-translate-y-px hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-45"
        onClick={() => run('sync')}
        disabled={!!busy}
      >
        <EldIcon path={ELD_ICONS.activity} className="h-4 w-4" />
        {busy === 'sync' ? 'Pulling from ELD…' : 'Sync ELD'}
      </button>
    </>
  )
}

function EldNotConnected() {
  const navigate = useNavigate()
  return (
    <section className="fm-card drv-empty px-5 py-12 text-center">
      <span className="drv-empty-ring mx-auto grid h-20 w-20 place-items-center rounded-full text-accent" aria-hidden="true">
        <EldIcon path={ELD_ICONS.clock} className="h-9 w-9" />
      </span>
      <h2 className="mt-5 font-head text-lg font-semibold text-ink">No ELD provider connected</h2>
      <p className="mx-auto mt-2 max-w-lg text-sm text-muted">
        Everything on this page comes from your ELD provider. Connect Samsara, Motive, Rock ELD (via Terminal), or start the sandbox feed to see it here.
      </p>
      <div className="mt-5 flex flex-wrap items-center justify-center gap-2" aria-hidden="true">
        {['Samsara', 'Motive', 'Rock ELD (via Terminal)', 'Sandbox feed'].map((provider) => (
          <span key={provider} className="eld-provider-chip rounded-full px-3 py-1.5 font-head text-[11px] font-semibold text-muted">{provider}</span>
        ))}
      </div>
      <button
        type="button"
        className="mt-6 h-10 rounded-xl bg-gradient-to-r from-[#ff6a4d] to-[#ff4b2b] px-4 font-head text-xs font-semibold text-white shadow-lg shadow-accent/25 transition hover:-translate-y-px hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        onClick={() => navigate('/integrations')}
      >
        Open ELD Integrations
      </button>
    </section>
  )
}

function EldStatCard({ label, value, tone = 'text-ink', hint, icon = ELD_ICONS.activity, color = '#0e9c8a', share = 0, delay = 0, attention = false }) {
  return (
    <article className={`fm-card fm-stat px-5 py-4 ${attention ? 'rte-attention' : ''}`} style={{ '--fm-delay': `${delay}ms` }}>
      <div className="flex items-center justify-between gap-2">
        <p className="flex min-w-0 items-center gap-2 text-[13px] font-medium text-muted">
          <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: color }} aria-hidden="true" />
          <span className="truncate">{label}</span>
        </p>
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl" style={{ backgroundColor: `${color}1f`, color }} aria-hidden="true">
          <EldIcon path={icon} />
        </span>
      </div>
      <p className={`mt-2 font-head text-[32px] font-semibold leading-none tracking-[-0.03em] tabular-nums ${tone}`}>
        {typeof value === 'number' && Number.isFinite(value) ? <AnimatedNumber value={value} /> : value}
      </p>
      <div className="fm-bar mt-3" aria-hidden="true"><span style={{ width: `${Math.max(0, Math.min(100, share))}%`, background: `linear-gradient(90deg, ${color}, ${color}99)` }} /></div>
      {hint && <p className="mt-2 text-xs text-muted">{hint}</p>}
    </article>
  )
}

function EldPanel({ title, subtitle, actions, icon, delay = 120, children, className = '' }) {
  return (
    <section className={`fm-card overflow-hidden ${className}`} style={{ '--fm-delay': `${delay}ms` }} aria-label={title}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
        <div className="flex min-w-0 items-center gap-3">
          {icon && <span className="fm-head-tile shrink-0" aria-hidden="true"><EldIcon path={icon} className="h-4 w-4" /></span>}
          <div className="min-w-0">
            <h2 className="font-head text-sm font-semibold text-ink">{title}</h2>
            {subtitle && <p className="text-xs text-muted">{subtitle}</p>}
          </div>
        </div>
        {actions && <div className="flex min-w-0 flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {children}
    </section>
  )
}

function EldHeroStrip({ children, pill, pillTone = 'ok' }) {
  return (
    <section className="fm-hero fm-rise relative overflow-hidden rounded-3xl px-5 py-4 text-white" style={{ animationDelay: '180ms' }}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="min-w-0 text-sm text-white/85">{children}</p>
        {pill && (
          <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 font-head text-[11px] font-bold ring-1 ring-inset ${pillTone === 'alert' ? 'bg-red-500/20 text-red-200 ring-red-300/30' : 'bg-emerald-500/20 text-emerald-200 ring-emerald-300/30'}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${pillTone === 'alert' ? 'bg-red-300' : 'bg-emerald-300'}`} aria-hidden="true" />
            {pill}
          </span>
        )}
      </div>
    </section>
  )
}

function DutyPill({ status }) {
  const meta = dutyMeta(status)
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-head text-[10px] font-bold uppercase tracking-wide" style={{ color: meta.color, borderColor: `${meta.color}55`, backgroundColor: `${meta.color}1a` }}>
      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: meta.color }} aria-hidden="true" />
      {meta.label}
    </span>
  )
}

function FilterChips({ options, value, onChange, label }) {
  const activeIndex = Math.max(0, options.findIndex((option) => option.id === value))
  if (!options.length) return null
  return (
    <div className="eld-filter-scroll fleet-manager-scroll max-w-full overflow-x-auto">
      <div
        className="relative grid rounded-2xl border border-border bg-dark/25 p-1"
        style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))`, minWidth: options.length > 4 ? `${options.length * 76}px` : undefined }}
        role="group"
        aria-label={label}
      >
        <span className="eld-filter-pill" style={{ width: `calc((100% - 8px) / ${options.length})`, transform: `translateX(${activeIndex * 100}%)` }} aria-hidden="true" />
        {options.map((option) => (
          <button
            type="button"
            key={option.id}
            aria-pressed={value === option.id}
            className={`relative z-[1] inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 font-head text-[11px] font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:px-3 sm:text-xs ${value === option.id ? 'text-ink' : 'text-muted hover:text-ink'}`}
            onClick={() => onChange(option.id)}
          >
            {option.label}
            {option.count !== undefined && (
              <span className={`rounded-full px-1.5 py-px text-[10px] font-bold tabular-nums ${value === option.id ? 'bg-accent/15 text-accent' : 'bg-white/10 text-muted'}`}>{option.count}</span>
            )}
          </button>
        ))}
      </div>
    </div>
  )
}

function HosClockBar({ label, remaining, limit }) {
  const ratio = remaining === null || remaining === undefined || !limit ? null : Math.max(0, Math.min(1, remaining / limit))
  const color = ratio === null ? '#94a3b8' : ratio === 0 ? '#f87171' : ratio < 0.15 ? '#e39a12' : '#33d17a'
  return (
    <div className="min-w-0">
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-head text-[9px] font-bold uppercase tracking-[0.12em] text-muted">{label}</span>
        <span className={`font-head text-[12px] font-semibold tabular-nums ${ratio === 0 ? 'text-red-400' : 'text-ink'}`}>{formatDurationMs(remaining)}</span>
      </div>
      <div className="fm-bar mt-1" aria-hidden="true">
        <span style={{ width: `${(ratio ?? 0) * 100}%`, background: `linear-gradient(90deg, ${color}, ${color}99)` }} />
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
    <div className="fleet-manager-scroll overflow-x-auto">
      <svg viewBox={`0 0 ${labelWidth + width + totalsWidth} ${height}`} className="h-auto w-full min-w-[720px]" role="img" aria-label="Record of duty status graph">
        {DUTY_GRAPH_ROWS.map((row, index) => (
          <g key={`label-${row}`}>
            <text x={0} y={top + index * rowHeight + rowHeight / 2 + 4} className="eld-graph-label" fontSize="11" fontWeight="700">
              {dutyMeta(row).short}
            </text>
            <text x={labelWidth + width + totalsWidth} y={top + index * rowHeight + rowHeight / 2 + 4} fontSize="12" fontWeight="600" textAnchor="end" className="eld-graph-total">
              {formatDurationMs(totals[index])}
            </text>
          </g>
        ))}
        <g transform={`translate(${labelWidth} 0)`}>
          {Array.from({ length: 25 }).map((_, hour) => (
            <g key={`h-${hour}`}>
              <line x1={toX(dayStart + hour * 3600000)} x2={toX(dayStart + hour * 3600000)} y1={top} y2={height} className="eld-graph-grid" />
              {hour < 24 && (
                <text x={toX(dayStart + hour * 3600000) + 2} y={14} className="eld-graph-hour" fontSize="10">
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
                  className="eld-graph-tick"
                />
              ))}
            </g>
          ))}
          {DUTY_GRAPH_ROWS.map((row, index) => (
            <rect key={row} x={0} y={top + index * rowHeight} width={width} height={rowHeight} className={index % 2 ? 'eld-graph-band-alt' : 'eld-graph-band'} />
          ))}
          {segments.map((segment, index) => {
            const previous = segments[index - 1]
            return (
              <g key={`${segment.start}-${index}`}>
                {previous && previous.end === segment.start && (
                  <line x1={toX(segment.start)} x2={toX(segment.start)} y1={rowY(previous.status)} y2={rowY(segment.status)} className="eld-graph-join" strokeWidth="2" />
                )}
                <line x1={toX(segment.start)} x2={toX(segment.end)} y1={rowY(segment.status)} y2={rowY(segment.status)} stroke={dutyMeta(segment.status).color} strokeWidth="4" strokeLinecap="round" className="eld-graph-segment" />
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
  const totalDrivers = info?.drivers ?? clockRows.length
  const onDutyCount = (counts.on_duty ?? 0) + (counts.yard_move ?? 0)
  const offDutyCount = (counts.off_duty ?? 0) + (counts.personal_conveyance ?? 0)
  const statusCount = (status) => clockRows.filter((clock) => clock.current_status === status).length
  const clearFilters = () => { setQueryText(''); setStatusFilter('all') }

  async function reloadAll() {
    await Promise.all([summary.reload(), clocks.reload(), logs.reload()])
  }

  return (
    <EldPageLayout
      eyebrow="FMCSA Compliance"
      title="Hours of Service"
      badge={info?.connected ? totalDrivers : undefined}
      handleLogout={handleLogout}
      subtitle={info?.connected
        ? <span>{info.carrier_name || 'Carrier'}{info.usdot_number ? ` · USDOT ${info.usdot_number}` : ''} · Property-carrying, USA 70 hour / 8 day · Times shown in UTC</span>
        : 'Live duty status, drive time, and record of duty status logs pulled from your ELD.'}
      actions={<EldSyncActions token={token} lastSyncAt={info?.last_sync_at} onDone={reloadAll} />}
    >
      {info && !info.connected ? <EldNotConnected /> : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-[repeat(5,minmax(0,1fr))_minmax(270px,1.3fr)]">
            <EldStatCard label="Driving" value={counts.driving ?? 0} tone="text-green" icon={ELD_ICONS.wheel} color="#33d17a" share={shareOf(counts.driving ?? 0, totalDrivers)} hint={`${shareOf(counts.driving ?? 0, totalDrivers)}% of drivers on ELD`} />
            <EldStatCard label="On duty" value={onDutyCount} tone="text-accent-hot" icon={ELD_ICONS.clock} color="#e39a12" share={shareOf(onDutyCount, totalDrivers)} hint={`${shareOf(onDutyCount, totalDrivers)}% of drivers on ELD`} delay={60} />
            <EldStatCard label="Sleeper berth" value={counts.sleeper_bed ?? 0} tone="text-[#a5b4fc]" icon={ELD_ICONS.moon} color="#818cf8" share={shareOf(counts.sleeper_bed ?? 0, totalDrivers)} hint={`${shareOf(counts.sleeper_bed ?? 0, totalDrivers)}% of drivers on ELD`} delay={120} />
            <EldStatCard label="Off duty" value={offDutyCount} icon={ELD_ICONS.pause} color="#94a3b8" share={shareOf(offDutyCount, totalDrivers)} hint={`${shareOf(offDutyCount, totalDrivers)}% of drivers on ELD`} delay={180} />
            <EldStatCard label="HOS violations" value={info?.hos_violations ?? 0} tone={(info?.hos_violations ?? 0) > 0 ? 'text-red-400' : 'text-green'} icon={ELD_ICONS.alert} color="#f87171" share={shareOf(info?.hos_violations ?? 0, totalDrivers)} hint={`${info?.drivers ?? 0} drivers on ELD`} delay={240} attention={(info?.hos_violations ?? 0) > 0} />
            <EldDonut
              pct={shareOf(counts.driving ?? 0, totalDrivers)}
              label="Driving now"
              sub={totalDrivers ? `${counts.driving ?? 0} of ${totalDrivers} drivers driving` : 'No drivers on ELD yet'}
              legend={[
                { label: 'Driving', value: counts.driving ?? 0, color: '#33d17a' },
                { label: 'On duty', value: onDutyCount, color: '#e39a12' },
                { label: 'Sleeper berth', value: counts.sleeper_bed ?? 0, color: '#818cf8' },
                { label: 'Off duty', value: offDutyCount, color: '#94a3b8' },
              ]}
            />
          </div>

          <EldHeroStrip pill={(info?.hos_violations ?? 0) > 0 ? `${info.hos_violations} HOS violations` : 'No HOS violations'} pillTone={(info?.hos_violations ?? 0) > 0 ? 'alert' : 'ok'}>
            <span className="font-head font-semibold text-white">{counts.driving ?? 0} driving · {onDutyCount} on duty · {totalDrivers} drivers on ELD</span>
            <span className="text-white/65"> — {(info?.hos_violations ?? 0) > 0 ? 'Review the drivers flagged below before dispatch.' : 'Every driver clock is inside its limits right now.'}</span>
          </EldHeroStrip>

          <EldPanel
            title="Driver clocks"
            icon={ELD_ICONS.clock}
            subtitle="Remaining time on the 11-hour drive, 14-hour shift, 70-hour cycle, and time until a 30-minute break. Counts down live between syncs."
            actions={
              <>
                <div className="relative min-w-0 basis-[220px]">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3" /></svg>
                  <input
                    className="h-11 w-full rounded-xl border border-border bg-dark/25 pl-10 pr-10 text-sm text-ink outline-none transition placeholder:text-muted hover:border-border-strong focus:border-accent/60 focus:ring-2 focus:ring-accent/25"
                    placeholder="Search driver or truck…"
                    value={queryText}
                    onChange={(e) => setQueryText(e.target.value)}
                    aria-label="Search driver or truck"
                  />
                  {queryText && (
                    <button type="button" onClick={() => setQueryText('')} aria-label="Clear search" className="absolute right-2 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-lg text-muted transition hover:bg-white/10 hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="h-3.5 w-3.5" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
                    </button>
                  )}
                </div>
                <FilterChips
                  label="Duty status filter"
                  value={statusFilter}
                  onChange={setStatusFilter}
                  options={[
                    { id: 'all', label: 'All', count: clockRows.length },
                    { id: 'driving', label: 'Driving', count: statusCount('driving') },
                    { id: 'on_duty', label: 'On duty', count: statusCount('on_duty') },
                    { id: 'sleeper_bed', label: 'Sleeper', count: statusCount('sleeper_bed') },
                    { id: 'off_duty', label: 'Off duty', count: statusCount('off_duty') },
                    { id: 'violations', label: 'Violations', count: clockRows.filter((clock) => clock.violations.length > 0).length },
                  ]}
                />
              </>
            }
          >
            {clocks.loading && !clocks.data ? (
              <EldState>Loading driver clocks…</EldState>
            ) : clocks.error ? (
              <EldState tone="error">{clocks.error}</EldState>
            ) : filteredClocks.length === 0 ? (
              <EldEmpty icon={ELD_ICONS.clock} title="No drivers match this filter." description="Try a different search, or clear the filters to see every driver clock again.">
                <button type="button" onClick={clearFilters} className="mt-5 h-10 rounded-xl border border-border bg-card px-4 font-head text-xs font-semibold text-ink transition hover:-translate-y-px hover:border-border-strong focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">Clear search and filters</button>
              </EldEmpty>
            ) : (
              <ul className="divide-y divide-border/50">
                {filteredClocks.map((clock, index) => {
                  const selected = clock.external_id === selectedDriver
                  const meta = dutyMeta(clock.current_status)
                  return (
                    <li key={clock.external_id} className="drv-row" style={{ '--drv-delay': `${Math.min(index, 11) * 35}ms` }}>
                      <button
                        type="button"
                        aria-pressed={selected}
                        className={`eld-row grid w-full cursor-pointer gap-3 px-5 py-4 text-left focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent md:grid-cols-[minmax(190px,1.2fr)_140px_repeat(4,minmax(92px,1fr))] md:items-center ${selected ? 'eld-row-selected' : ''} ${!selected && clock.violations.length > 0 ? 'eld-row-attention' : ''}`}
                        onClick={() => setSelectedDriver(clock.external_id)}
                      >
                        <span className="flex min-w-0 items-start gap-3">
                          <span className="eld-avatar grid h-10 w-10 shrink-0 place-items-center rounded-xl font-head text-[11px] font-bold" style={{ backgroundColor: `${meta.color}26`, color: meta.color }} aria-hidden="true">{eldInitials(clock.driver_name || 'Unknown driver')}</span>
                          <span className="min-w-0">
                            <span className="block truncate font-head text-sm font-semibold text-ink">{clock.driver_name || 'Unknown driver'}</span>
                            <span className="block truncate text-[11px] text-muted">{clock.truck_label ? `Truck ${clock.truck_label}` : 'No vehicle'} · {clock.eld_provider}</span>
                            {(clock.violations.length > 0 || clock.warnings.length > 0) && (
                              <span className="mt-1.5 flex flex-wrap gap-1">
                                {clock.violations.map((item) => (
                                  <span key={item} className="rounded-md bg-red-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-red-300 ring-1 ring-inset ring-red-400/25">{item}</span>
                                ))}
                                {clock.warnings.map((item) => (
                                  <span key={item} className="rounded-md bg-accent-hot/15 px-1.5 py-0.5 text-[10px] font-semibold text-accent-hot ring-1 ring-inset ring-accent-hot/25">{item}</span>
                                ))}
                              </span>
                            )}
                          </span>
                        </span>
                        <span className="block">
                          <DutyPill status={clock.current_status} />
                          <span className="mt-1 block text-[11px] tabular-nums text-muted">for {formatDurationMs(clock.status_duration_ms)}</span>
                        </span>
                        <span className="grid grid-cols-2 gap-3 md:contents">
                          <HosClockBar label="Drive" remaining={clock.drive_remaining_ms} limit={clock.limits?.drive} />
                          <HosClockBar label="Shift" remaining={clock.shift_remaining_ms} limit={clock.limits?.shift} />
                          <HosClockBar label="Cycle" remaining={clock.cycle_remaining_ms} limit={clock.limits?.cycle} />
                          <HosClockBar label="Break" remaining={clock.break_remaining_ms} limit={clock.limits?.break} />
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </EldPanel>

          <EldPanel
            title={selectedClock ? `Record of duty status · ${selectedClock.driver_name}` : 'Record of duty status'}
            icon={ELD_ICONS.doc}
            delay={180}
            subtitle={selectedClock ? `${selectedClock.truck_label ? `Truck ${selectedClock.truck_label} · ` : ''}${selectedClock.cycle_rule || 'USA 70 hour / 8 day'} · Graph in UTC` : 'Select a driver above to view their daily log.'}
            actions={<FilterChips label="Duty log day" value={day} onChange={setDay} options={days} />}
          >
            <div className="p-4 sm:p-5">
              {logs.loading && !logs.data ? (
                <EldState>Loading duty log…</EldState>
              ) : logs.error ? (
                <EldState tone="error">{logs.error}</EldState>
              ) : (logs.data?.logs?.length ?? 0) === 0 ? (
                <EldEmpty icon={ELD_ICONS.doc} title="No duty log entries for this day." description="Pick another day above, or select a different driver to view their record of duty status." />
              ) : (
                <div className="fm-tile rounded-2xl px-3 py-3 sm:px-4">
                  <DutyStatusGraph logs={logs.data?.logs} day={day} />
                </div>
              )}
            </div>
            {(logs.data?.logs?.length ?? 0) > 0 && (
              <>
              <EldCards type="duty-log" entries={logs.data.logs} identity={(log) => log.id} title={(log) => formatUtc(log.started_at)} description={(log) => dutyMeta(log.status).label} meta={(log) => log.location_name || 'Location not recorded'} filters={{ driver: selectedDriver, day }} />
              <div className="fleet-manager-scroll hidden overflow-x-auto border-t border-border/60 2xl:block">
                <table className="w-full min-w-[860px] text-left text-xs tabular-nums">
                  <thead className="font-head text-[10px] uppercase tracking-[0.12em] text-muted">
                    <tr>
                      <th className="drv-th px-5 py-3">Start (UTC)</th>
                      <th className="drv-th px-3 py-3">Status</th>
                      <th className="drv-th px-3 py-3">Duration</th>
                      <th className="drv-th px-3 py-3">Location</th>
                      <th className="drv-th px-3 py-3 text-right">Odometer (mi)</th>
                      <th className="drv-th px-3 py-3 text-right">Engine hrs</th>
                      <th className="drv-th px-3 py-3">Origin</th>
                      <th className="drv-th px-5 py-3">Remarks</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/40">
                    {logs.data.logs.map((log, index) => {
                      const end = log.ended_at ? new Date(log.ended_at).getTime() : Date.now()
                      return (
                        <tr key={log.id} className="eld-row drv-row text-ink" style={{ '--drv-delay': `${Math.min(index, 11) * 35}ms` }}>
                          <td className="whitespace-nowrap px-5 py-3 font-head font-semibold">{formatUtc(log.started_at)}</td>
                          <td className="px-3 py-3"><DutyPill status={log.status} /></td>
                          <td className="whitespace-nowrap px-3 py-3">{formatDurationMs(end - new Date(log.started_at).getTime())}{log.ended_at ? '' : ' · now'}</td>
                          <td className="px-3 py-3 text-muted">{log.location_name || (log.latitude ? `${log.latitude.toFixed(3)}, ${log.longitude.toFixed(3)}` : '—')}</td>
                          <td className="px-3 py-3 text-right">{formatNumber(log.odometer_mi, 1)}</td>
                          <td className="px-3 py-3 text-right">{formatNumber(log.engine_hours, 1)}</td>
                          <td className="px-3 py-3 capitalize text-muted">{log.origin || '—'}</td>
                          <td className="px-5 py-3 text-muted">{log.remarks || '—'}</td>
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
    <div className="eld-metric fm-tile min-w-0 rounded-xl px-2.5 py-2">
      <p className="truncate font-head text-[9px] font-bold uppercase tracking-[0.12em] text-muted">{label}</p>
      <p className={`mt-0.5 truncate font-head text-[13px] font-semibold tabular-nums ${tone}`}>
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
  const allVehicles = vehicles.data ?? []
  const rows = allVehicles.filter((row) => healthFilter === 'all' || row.health === healthFilter)
  const healthCount = (health) => allVehicles.filter((row) => row.health === health).length
  const totalVehicles = info?.vehicles ?? allVehicles.length

  async function reloadAll() {
    await Promise.all([summary.reload(), vehicles.reload(), faults.reload(), dvirs.reload()])
  }

  const healthTone = { good: 'bg-green/15 text-green ring-1 ring-inset ring-green/25', attention: 'bg-accent-hot/15 text-accent-hot ring-1 ring-inset ring-accent-hot/25', critical: 'bg-red-500/15 text-red-300 ring-1 ring-inset ring-red-400/25' }
  const healthColor = { good: '#33d17a', attention: '#e39a12', critical: '#f87171' }

  return (
    <EldPageLayout
      eyebrow="Engine & Diagnostics"
      title="Vehicle Health"
      badge={info?.connected ? totalVehicles : undefined}
      handleLogout={handleLogout}
      subtitle="Odometer, engine hours, fuel, battery, and engine fault codes (DTCs) reported by each truck's ELD, plus driver vehicle inspection reports."
      actions={<EldSyncActions token={token} lastSyncAt={info?.last_sync_at} onDone={reloadAll} />}
    >
      {info && !info.connected ? <EldNotConnected /> : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-[repeat(4,minmax(0,1fr))_minmax(270px,1.3fr)]">
            <EldStatCard label="Vehicles reporting" value={info?.vehicles ?? 0} icon={ELD_ICONS.truck} color="#38bdf8" share={totalVehicles ? 100 : 0} hint={`${info?.moving ?? 0} moving now`} />
            <EldStatCard label="Open fault codes" value={info?.faults_open ?? 0} tone={(info?.faults_open ?? 0) ? 'text-accent-hot' : 'text-green'} icon={ELD_ICONS.wrench} color="#e39a12" share={shareOf(info?.faults_open ?? 0, (info?.faults_open ?? 0) + totalVehicles)} hint={`Across ${totalVehicles} vehicles reporting`} delay={60} attention={(info?.faults_open ?? 0) > 0} />
            <EldStatCard label="Critical faults" value={info?.faults_critical ?? 0} tone={(info?.faults_critical ?? 0) ? 'text-red-400' : 'text-green'} icon={ELD_ICONS.alert} color="#f87171" share={shareOf(info?.faults_critical ?? 0, info?.faults_open ?? 0)} hint={`${shareOf(info?.faults_critical ?? 0, info?.faults_open ?? 0)}% of open fault codes`} delay={120} attention={(info?.faults_critical ?? 0) > 0} />
            <EldStatCard label="DVIR defects (14d)" value={info?.dvir_defects ?? 0} tone={(info?.dvir_defects ?? 0) ? 'text-accent-hot' : 'text-green'} icon={ELD_ICONS.doc} color="#818cf8" share={shareOf(info?.dvir_defects ?? 0, (dvirs.data ?? []).length)} hint={`${(dvirs.data ?? []).length} inspections in 14 days`} delay={180} attention={(info?.dvir_defects ?? 0) > 0} />
            <EldDonut
              pct={shareOf(healthCount('good'), allVehicles.length)}
              label="Fleet health"
              sub={allVehicles.length ? `${healthCount('good')} of ${allVehicles.length} vehicles good` : 'No vehicles reporting yet'}
              legend={[
                { label: 'Good', value: healthCount('good'), color: '#33d17a' },
                { label: 'Attention', value: healthCount('attention'), color: '#e39a12' },
                { label: 'Critical', value: healthCount('critical'), color: '#f87171' },
                { label: 'Moving now', value: info?.moving ?? 0, color: '#38bdf8' },
              ]}
            />
          </div>

          <EldHeroStrip pill={(info?.faults_critical ?? 0) > 0 ? `${info.faults_critical} critical faults` : 'No critical faults'} pillTone={(info?.faults_critical ?? 0) > 0 ? 'alert' : 'ok'}>
            <span className="font-head font-semibold text-white">{totalVehicles} vehicles reporting · {info?.moving ?? 0} moving now</span>
            <span className="text-white/65"> — {(info?.faults_open ?? 0) > 0 ? `${info.faults_open} open fault codes to review in diagnostics below.` : 'No open fault codes across the fleet right now.'}</span>
          </EldHeroStrip>

          <EldPanel
            title="Fleet diagnostics"
            icon={ELD_ICONS.gauge}
            subtitle="Latest engine snapshot per truck"
            actions={
              <FilterChips
                label="Vehicle health filter"
                value={healthFilter}
                onChange={setHealthFilter}
                options={[
                  { id: 'all', label: 'All', count: allVehicles.length },
                  { id: 'critical', label: 'Critical', count: healthCount('critical') },
                  { id: 'attention', label: 'Attention', count: healthCount('attention') },
                  { id: 'good', label: 'Good', count: healthCount('good') },
                ]}
              />
            }
          >
            {vehicles.loading && !vehicles.data ? (
              <EldState>Loading vehicle diagnostics…</EldState>
            ) : vehicles.error && !vehicles.data ? (
              <EldState tone="error">{vehicles.error}</EldState>
            ) : rows.length === 0 ? (
              <EldEmpty icon={ELD_ICONS.truck} title="No vehicles match this filter." description="Try a different health status to see the rest of the fleet.">
                <button type="button" onClick={() => setHealthFilter('all')} className="mt-5 h-10 rounded-xl border border-border bg-card px-4 font-head text-xs font-semibold text-ink transition hover:-translate-y-px hover:border-border-strong focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">Show all vehicles</button>
              </EldEmpty>
            ) : (
              <div className="grid gap-4 p-4 sm:p-5 md:grid-cols-2 2xl:grid-cols-3">
                {rows.map((vehicle, index) => {
                  const fuel = vehicle.fuel_level_pct
                  const fuelColor = fuel !== null && fuel < 20 ? '#f87171' : fuel !== null && fuel < 35 ? '#e39a12' : '#33d17a'
                  return (
                    <article key={vehicle.id} className={`eld-vehicle fm-tile drv-row rounded-2xl p-4 ${vehicle.health === 'critical' ? 'eld-vehicle-critical' : ''}`} style={{ '--drv-delay': `${Math.min(index, 11) * 35}ms` }}>
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-start gap-3">
                          <span className="eld-avatar grid h-10 w-10 shrink-0 place-items-center rounded-xl" style={{ backgroundColor: `${healthColor[vehicle.health] ?? '#38bdf8'}26`, color: healthColor[vehicle.health] ?? '#38bdf8' }} aria-hidden="true">
                            <EldIcon path={ELD_ICONS.truck} />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate font-head text-[15px] font-semibold text-ink">{vehicle.truck_label || vehicle.external_id}</p>
                            <p className="truncate text-[11px] text-muted">{[vehicle.year, vehicle.make, vehicle.model].filter(Boolean).join(' ')}{vehicle.vin ? ` · VIN ${vehicle.vin}` : ''}</p>
                          </div>
                        </div>
                        <span className={`shrink-0 rounded-full px-2 py-0.5 font-head text-[10px] font-bold uppercase tracking-wide ${healthTone[vehicle.health]}`}>{vehicle.health}</span>
                      </div>
                      <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-muted">
                        {vehicle.duty_status && <DutyPill status={vehicle.duty_status} />}
                        {vehicle.driver_name && <span className="font-medium text-ink">{vehicle.driver_name}</span>}
                        <span className="capitalize">Engine {vehicle.engine_state || '—'}</span>
                      </div>
                      <p className="mt-2 truncate text-[11px] tabular-nums text-muted" title={vehicle.location_name || ''}>
                        {vehicle.location_name || (vehicle.latitude ? `${vehicle.latitude.toFixed(4)}, ${vehicle.longitude.toFixed(4)}` : 'No GPS fix')} · {formatUtc(vehicle.recorded_at)}
                      </p>
                      <div className="mt-3">
                        <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-muted">
                          <span>Fuel</span>
                          <span className={`tabular-nums ${fuel !== null && fuel < 20 ? 'text-red-300' : 'text-ink'}`}>{formatNumber(fuel)}%</span>
                        </div>
                        <div className="fm-bar mt-1" aria-hidden="true">
                          <span style={{ width: `${Math.max(0, Math.min(100, fuel ?? 0))}%`, background: `linear-gradient(90deg, ${fuelColor}, ${fuelColor}99)` }} />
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
                        <span className={vehicle.open_faults ? (vehicle.critical_faults ? 'font-semibold text-red-300' : 'font-semibold text-accent-hot') : 'font-semibold text-green'}>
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
            icon={tab === 'faults' ? ELD_ICONS.wrench : ELD_ICONS.doc}
            delay={180}
            subtitle={tab === 'faults' ? 'J1939 SPN/FMI and OBD-II codes reported by the ELD' : 'Pre-trip and post-trip inspections from the last 14 days'}
            actions={
              <>
                <FilterChips label="Diagnostics tab" value={tab} onChange={setTab} options={[{ id: 'faults', label: 'Fault codes', count: (faults.data ?? []).length }, { id: 'dvirs', label: 'DVIRs', count: (dvirs.data ?? []).length }]} />
                {tab === 'faults' && (
                  <FilterChips label="Fault code status" value={faultFilter} onChange={setFaultFilter} options={[{ id: 'open', label: 'Active' }, { id: 'closed', label: 'Cleared' }, { id: 'all', label: 'All' }]} />
                )}
              </>
            }
          >
            {tab === 'faults' ? (
              (faults.data ?? []).length === 0 ? (
                faults.loading ? <EldState>Loading fault codes…</EldState>
                  : faults.error ? <EldState tone="error">{faults.error}</EldState>
                    : <EldEmpty icon={ELD_ICONS.wrench} title="No fault codes for this filter." description="Fault codes reported by the ELD will appear here as soon as a truck raises one." />
              ) : (
                <>
                <EldCards type="fault" entries={faults.data} identity={(fault) => fault.id} title={(fault) => fault.code} description={(fault) => fault.description || 'Description not recorded'} meta={(fault) => `${fault.truck_label || 'Truck not recorded'} · ${fault.status}`} />
                <div className="fleet-manager-scroll hidden overflow-x-auto 2xl:block">
                  <table className="w-full min-w-[900px] text-left text-xs tabular-nums">
                    <thead className="font-head text-[10px] uppercase tracking-[0.12em] text-muted">
                      <tr>
                        <th className="drv-th px-5 py-3">Severity</th>
                        <th className="drv-th px-3 py-3">Truck</th>
                        <th className="drv-th px-3 py-3">Code</th>
                        <th className="drv-th px-3 py-3">Description</th>
                        <th className="drv-th px-3 py-3">MIL</th>
                        <th className="drv-th px-3 py-3">Status</th>
                        <th className="drv-th px-5 py-3">Observed</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/40">
                      {faults.data.map((fault, index) => (
                        <tr key={fault.id} className={`eld-row drv-row text-ink ${fault.severity === 'critical' ? 'eld-row-attention' : ''}`} style={{ '--drv-delay': `${Math.min(index, 11) * 35}ms` }}>
                          <td className="px-5 py-3"><span className={`rounded-full border px-2 py-0.5 font-head text-[10px] font-bold uppercase ${SEVERITY_TONES[fault.severity] ?? SEVERITY_TONES.info}`}>{fault.severity}</span></td>
                          <td className="px-3 py-3 font-head font-semibold">{fault.truck_label || '—'}</td>
                          <td className="whitespace-nowrap px-3 py-3 font-mono text-[11px]">{fault.code}{fault.protocol ? <span className="ml-1 text-muted">({fault.protocol})</span> : null}</td>
                          <td className="px-3 py-3 text-muted">{fault.description || '—'}</td>
                          <td className="px-3 py-3">{fault.mil_on === null ? '—' : fault.mil_on ? <span className="font-semibold text-accent-hot">On</span> : 'Off'}</td>
                          <td className="px-3 py-3 capitalize">{fault.status}</td>
                          <td className="whitespace-nowrap px-5 py-3 text-muted">{formatUtc(fault.observed_at)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                </>
              )
            ) : (dvirs.data ?? []).length === 0 ? (
              dvirs.loading ? <EldState>Loading inspections…</EldState>
                : dvirs.error ? <EldState tone="error">{dvirs.error}</EldState>
                  : <EldEmpty icon={ELD_ICONS.doc} title="No DVIRs in the last 14 days." description="Rock ELD via Terminal does not expose DVIRs; Samsara and Motive do." />
            ) : (
              <>
              <EldCards type="inspection" entries={dvirs.data} identity={(dvir) => dvir.id} title={(dvir) => `${dvir.truck_label || 'Truck not recorded'} · ${formatUtc(dvir.inspected_at)}`} description={(dvir) => dvir.driver_name || 'Driver not recorded'} meta={(dvir) => dvir.status} />
              <div className="fleet-manager-scroll hidden overflow-x-auto 2xl:block">
                <table className="w-full min-w-[900px] text-left text-xs tabular-nums">
                  <thead className="font-head text-[10px] uppercase tracking-[0.12em] text-muted">
                    <tr>
                      <th className="drv-th px-5 py-3">Inspected (UTC)</th>
                      <th className="drv-th px-3 py-3">Truck</th>
                      <th className="drv-th px-3 py-3">Driver</th>
                      <th className="drv-th px-3 py-3">Type</th>
                      <th className="drv-th px-3 py-3">Result</th>
                      <th className="drv-th px-3 py-3">Defects</th>
                      <th className="drv-th px-3 py-3 text-right">Odometer</th>
                      <th className="drv-th px-5 py-3">Mechanic sign-off</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/40">
                    {dvirs.data.map((dvir, index) => (
                      <tr key={dvir.id} className="eld-row drv-row text-ink" style={{ '--drv-delay': `${Math.min(index, 11) * 35}ms` }}>
                        <td className="whitespace-nowrap px-5 py-3 font-head font-semibold">{formatUtc(dvir.inspected_at)}</td>
                        <td className="px-3 py-3">{dvir.truck_label || '—'}</td>
                        <td className="px-3 py-3">{dvir.driver_name || '—'}</td>
                        <td className="px-3 py-3">{dvir.inspection_type === 'pre_trip' ? 'Pre-trip' : 'Post-trip'}</td>
                        <td className="px-3 py-3">
                          <span className={`rounded-full px-2 py-0.5 font-head text-[10px] font-bold uppercase ring-1 ring-inset ${dvir.status === 'defects' ? 'bg-accent-hot/15 text-accent-hot ring-accent-hot/25' : dvir.status === 'corrected' ? 'bg-[#818cf8]/15 text-[#a5b4fc] ring-[#818cf8]/25' : 'bg-green/15 text-green ring-green/25'}`}>
                            {dvir.status === 'safe' ? 'Safe to operate' : dvir.status}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-muted">
                          {dvir.defects?.length ? dvir.defects.map((defect) => `${defect.component}: ${defect.note}`).join('; ') : 'None'}
                        </td>
                        <td className="px-3 py-3 text-right">{formatNumber(dvir.odometer_mi)}</td>
                        <td className="whitespace-nowrap px-5 py-3 text-muted">{dvir.mechanic_signed_at ? formatUtc(dvir.mechanic_signed_at) : '—'}</td>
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
  const scoreColor = (score) => (score >= 85 ? '#33d17a' : score >= 70 ? '#e39a12' : '#f87171')

  return (
    <EldPageLayout
      eyebrow="Telematics & Safety"
      title="Safety"
      badge={info?.connected ? (data?.total ?? 0) : undefined}
      handleLogout={handleLogout}
      subtitle="Harsh braking, acceleration, cornering, and speeding events detected by the ELD, driver scorecards, and geofence activity."
      actions={<EldSyncActions token={token} lastSyncAt={info?.last_sync_at} onDone={reloadAll} />}
    >
      {info && !info.connected ? <EldNotConnected /> : (
        <>
          <div className="fm-card flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <p className="flex items-center gap-2 text-xs text-muted">
              <span className="fm-head-tile shrink-0" aria-hidden="true"><EldIcon path={ELD_ICONS.shield} className="h-4 w-4" /></span>
              <span><span className="font-head font-semibold tabular-nums text-ink">{events.length}</span> of <span className="tabular-nums">{data?.total ?? 0}</span> safety events shown · last {days} days</span>
            </p>
            <FilterChips label="Safety period" value={days} onChange={setDays} options={[{ id: 7, label: 'Last 7 days' }, { id: 30, label: 'Last 30 days' }, { id: 90, label: 'Last 90 days' }]} />
          </div>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-[repeat(4,minmax(0,1fr))_minmax(270px,1.3fr)]">
            <EldStatCard label="Fleet safety score" value={data?.fleet_score ?? '—'} tone={data?.fleet_score ? scoreTone(data.fleet_score) : 'text-ink'} icon={ELD_ICONS.shield} color={data?.fleet_score ? scoreColor(data.fleet_score) : '#94a3b8'} share={data?.fleet_score ?? 0} hint="100 = no events" />
            <EldStatCard label="Safety events" value={data?.total ?? 0} icon={ELD_ICONS.activity} color="#38bdf8" share={(data?.total ?? 0) ? 100 : 0} hint={`Last ${days} days`} delay={60} />
            <EldStatCard label="High severity" value={data?.by_severity?.high ?? 0} tone={(data?.by_severity?.high ?? 0) ? 'text-red-400' : 'text-green'} icon={ELD_ICONS.alert} color="#f87171" share={shareOf(data?.by_severity?.high ?? 0, data?.total ?? 0)} hint={`${shareOf(data?.by_severity?.high ?? 0, data?.total ?? 0)}% of safety events`} delay={120} attention={(data?.by_severity?.high ?? 0) > 0} />
            <EldStatCard label="Avg over speed limit" value={data?.avg_over_limit_mph ? `+${data.avg_over_limit_mph}` : '—'} hint="mph on speeding events" tone="text-accent-hot" icon={ELD_ICONS.gauge} color="#e39a12" share={Math.min(100, (data?.avg_over_limit_mph ?? 0) * 5)} delay={180} />
            <EldDonut
              pct={data?.fleet_score ?? 0}
              label="Fleet safety score"
              sub={data?.fleet_score ? `${data.fleet_score} of 100 · last ${days} days` : 'No score yet for this period'}
              legend={[
                { label: 'Safety events', value: data?.total ?? 0, color: '#38bdf8' },
                { label: 'High severity', value: data?.by_severity?.high ?? 0, color: '#f87171' },
                { label: 'Drivers scored', value: (data?.scorecards ?? []).length, color: '#33d17a' },
              ]}
            />
          </div>

          <EldHeroStrip pill={(data?.by_severity?.high ?? 0) > 0 ? `${data.by_severity.high} high severity` : 'No high-severity events'} pillTone={(data?.by_severity?.high ?? 0) > 0 ? 'alert' : 'ok'}>
            <span className="font-head font-semibold text-white">{data?.total ?? 0} safety events · fleet score {data?.fleet_score ?? '—'}</span>
            <span className="text-white/65"> — {(data?.total ?? 0) > 0 ? 'Filter by event type below to see which drivers need coaching.' : 'No harsh driving detected in this period.'}</span>
          </EldHeroStrip>

          <div className="grid items-start gap-4 xl:grid-cols-[380px_minmax(0,1fr)]">
            <EldPanel title="Events by type" icon={ELD_ICONS.activity}>
              <div className="space-y-2 p-4">
                {Object.keys(data?.by_type ?? {}).length === 0 ? (
                  <EldEmpty icon={ELD_ICONS.shield} title="No safety events in this period." description="Harsh braking, acceleration, cornering, and speeding events will appear here." />
                ) : Object.entries(data.by_type).sort((a, b) => b[1] - a[1]).map(([type, count]) => (
                  <button
                    type="button"
                    key={type}
                    aria-pressed={typeFilter === type}
                    className={`fm-tile block w-full cursor-pointer rounded-2xl px-3.5 py-3 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${typeFilter === type ? 'eld-row-selected' : ''}`}
                    onClick={() => setTypeFilter(typeFilter === type ? 'all' : type)}
                  >
                    <span className="flex items-center justify-between gap-2 text-xs">
                      <span className={`font-head font-semibold ${typeFilter === type ? 'text-accent' : 'text-ink'}`}>{SAFETY_TYPE_LABELS[type] ?? type}</span>
                      <span className="rounded-full bg-white/10 px-1.5 py-px font-head text-[10px] font-bold tabular-nums text-muted">{count}</span>
                    </span>
                    <span className="fm-bar mt-2 block" aria-hidden="true">
                      <span style={{ width: `${(count / maxTypeCount) * 100}%`, background: 'linear-gradient(90deg, #ff6a4d, #ff4b2b99)' }} />
                    </span>
                    <span className="mt-1.5 block text-[11px] tabular-nums text-muted">{shareOf(count, data?.total ?? 0)}% of safety events</span>
                  </button>
                ))}
              </div>
            </EldPanel>

            <EldPanel title="Driver scorecards" icon={ELD_ICONS.shield} delay={180} subtitle="Score drops with each event, weighted by severity">
              {(data?.scorecards ?? []).length === 0 ? (
                safety.loading && !data ? <EldState>Loading scorecards…</EldState>
                  : <EldEmpty icon={ELD_ICONS.shield} title="No drivers reporting yet." description="Driver scorecards appear once the ELD reports safety events." />
              ) : (
                <>
                <EldCards type="scorecard" entries={data.scorecards} identity={(card) => card.driver_name} title={(card) => card.driver_name} description={(card) => `Score ${card.score} · ${card.events} events`} filters={{ days: String(days) }} />
                <div className="fleet-manager-scroll hidden overflow-x-auto 2xl:block">
                  <table className="w-full min-w-[640px] text-left text-xs tabular-nums">
                    <thead className="font-head text-[10px] uppercase tracking-[0.12em] text-muted">
                      <tr>
                        <th className="drv-th px-5 py-3">Driver</th>
                        <th className="drv-th px-3 py-3">Score</th>
                        <th className="drv-th px-3 py-3 text-right">Events</th>
                        <th className="drv-th px-5 py-3">Breakdown</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/40">
                      {data.scorecards.map((card, index) => (
                        <tr key={card.driver_name} className="eld-row drv-row text-ink" style={{ '--drv-delay': `${Math.min(index, 11) * 35}ms` }}>
                          <td className="px-5 py-3">
                            <span className="flex items-center gap-2.5">
                              <span className="eld-avatar grid h-8 w-8 shrink-0 place-items-center rounded-lg font-head text-[10px] font-bold" style={{ backgroundColor: `${scoreColor(card.score)}26`, color: scoreColor(card.score) }} aria-hidden="true">{eldInitials(card.driver_name)}</span>
                              <span className="font-head font-semibold">{card.driver_name}</span>
                            </span>
                          </td>
                          <td className="px-3 py-3">
                            <div className="flex items-center gap-2">
                              <span className={`w-8 font-head text-sm font-semibold ${scoreTone(card.score)}`}>{card.score}</span>
                              <div className="fm-bar w-24" aria-hidden="true">
                                <span style={{ width: `${card.score}%`, background: `linear-gradient(90deg, ${scoreColor(card.score)}, ${scoreColor(card.score)}99)` }} />
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-3 text-right">{card.events}</td>
                          <td className="px-5 py-3 text-muted">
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
            icon={ELD_ICONS.activity}
            delay={240}
            subtitle={typeFilter === 'all' ? 'All event types' : `Filtered to ${SAFETY_TYPE_LABELS[typeFilter] ?? typeFilter}`}
            actions={typeFilter !== 'all' && (
              <button type="button" className="h-10 rounded-xl border border-border bg-card px-3.5 font-head text-xs font-semibold text-ink transition hover:-translate-y-px hover:border-border-strong focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" onClick={() => setTypeFilter('all')}>
                Clear filter
              </button>
            )}
          >
            {events.length === 0 ? (
              safety.loading ? <EldState>Loading events…</EldState>
                : safety.error ? <EldState tone="error">{safety.error}</EldState>
                  : (
                    <EldEmpty icon={ELD_ICONS.shield} title="No events for this filter." description="Try a different event type or a longer period.">
                      {typeFilter !== 'all' && (
                        <button type="button" onClick={() => setTypeFilter('all')} className="mt-5 h-10 rounded-xl border border-border bg-card px-4 font-head text-xs font-semibold text-ink transition hover:-translate-y-px hover:border-border-strong focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">Clear filter</button>
                      )}
                    </EldEmpty>
                  )
            ) : (
              <>
              <EldCards type="safety-event" entries={events} identity={(event) => event.id} title={(event) => SAFETY_TYPE_LABELS[event.event_type] ?? event.event_type} description={(event) => `${event.driver_name || 'Driver not recorded'} · ${event.truck_label || 'Truck not recorded'}`} meta={(event) => formatUtc(event.occurred_at)} filters={{ days: String(days) }} />
              <div className="fleet-manager-scroll hidden overflow-x-auto 2xl:block">
                <table className="w-full min-w-[920px] text-left text-xs tabular-nums">
                  <thead className="font-head text-[10px] uppercase tracking-[0.12em] text-muted">
                    <tr>
                      <th className="drv-th px-5 py-3">Time (UTC)</th>
                      <th className="drv-th px-3 py-3">Event</th>
                      <th className="drv-th px-3 py-3">Severity</th>
                      <th className="drv-th px-3 py-3">Driver</th>
                      <th className="drv-th px-3 py-3">Truck</th>
                      <th className="drv-th px-3 py-3 text-right">Speed / limit</th>
                      <th className="drv-th px-3 py-3 text-right">G-force</th>
                      <th className="drv-th px-5 py-3">Location</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/40">
                    {events.map((event, index) => (
                      <tr key={event.id} className={`eld-row drv-row text-ink ${event.severity === 'high' || event.severity === 'critical' ? 'eld-row-attention' : ''}`} style={{ '--drv-delay': `${Math.min(index, 11) * 35}ms` }}>
                        <td className="whitespace-nowrap px-5 py-3 font-head font-semibold">{formatUtc(event.occurred_at)}</td>
                        <td className="px-3 py-3 font-medium">{SAFETY_TYPE_LABELS[event.event_type] ?? event.event_type}</td>
                        <td className="px-3 py-3"><span className={`rounded-full border px-2 py-0.5 font-head text-[10px] font-bold uppercase ${SEVERITY_TONES[event.severity] ?? SEVERITY_TONES.info}`}>{event.severity || '—'}</span></td>
                        <td className="px-3 py-3">{event.driver_name || '—'}</td>
                        <td className="px-3 py-3">{event.truck_label || '—'}</td>
                        <td className="whitespace-nowrap px-3 py-3 text-right">
                          {event.max_speed_mph ? `${formatNumber(event.max_speed_mph)} mph` : '—'}
                          {event.speed_limit_mph ? <span className="text-muted"> / {formatNumber(event.speed_limit_mph)}</span> : null}
                        </td>
                        <td className="px-3 py-3 text-right">{event.g_force ? `${formatNumber(event.g_force, 2)} g` : '—'}</td>
                        <td className="px-5 py-3 text-muted">{event.location_name || (event.latitude ? `${event.latitude.toFixed(3)}, ${event.longitude.toFixed(3)}` : '—')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              </>
            )}
          </EldPanel>

          <EldPanel title="Geofence activity" icon={ELD_ICONS.map} delay={300} subtitle="Arrivals and departures detected from ELD GPS positions over the last 7 days">
            {(geofence.data ?? []).length === 0 ? (
              geofence.loading ? <EldState>Loading geofence activity…</EldState>
                : geofence.error ? <EldState tone="error">{geofence.error}</EldState>
                  : <EldEmpty icon={ELD_ICONS.map} title="No geofence crossings yet." description="Geofences you create for yards, shippers, and receivers are checked on every ELD sync." />
            ) : (
              <ul className="divide-y divide-border/50">
                {geofence.data.map((item, index) => (
                  <li key={item.id} className="eld-row drv-row flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-xs" style={{ '--drv-delay': `${Math.min(index, 11) * 35}ms` }}>
                    <span className="flex min-w-0 flex-wrap items-center gap-2">
                      <span className={`rounded-full px-2 py-0.5 font-head text-[10px] font-bold uppercase ring-1 ring-inset ${item.event === 'enter' ? 'bg-green/15 text-green ring-green/25' : 'bg-white/10 text-muted ring-border'}`}>{item.event === 'enter' ? 'Arrived' : 'Departed'}</span>
                      <span className="font-head font-semibold text-ink">{item.truck_label || `Truck ${item.truck_id}`}</span>
                      <span className="text-muted">{item.geofence_name}</span>
                    </span>
                    <span className="tabular-nums text-muted">{formatUtc(item.occurred_at)}{item.dwell_minutes ? ` · dwell ${formatDurationMs(item.dwell_minutes * 60000)}` : ''}</span>
                  </li>
                ))}
              </ul>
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
  const topJurisdiction = (data?.jurisdictions ?? [])[0]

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
      badge={info?.connected ? (data?.quarter ? data.quarter.replace('-', ' ') : (data?.jurisdictions?.length ?? 0)) : undefined}
      handleLogout={handleLogout}
      subtitle="State-by-state miles calculated automatically from ELD GPS. Add fuel receipts under IFTA records to compute taxable gallons and net tax per jurisdiction."
      actions={
        <>
          <button
            type="button"
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-border bg-card px-4 font-head text-xs font-semibold text-ink transition hover:-translate-y-px hover:border-border-strong focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-45"
            onClick={exportCsv}
            disabled={!data?.jurisdictions?.length}
          >
            <EldIcon path={ELD_ICONS.doc} className="h-4 w-4" />
            Export CSV
          </button>
          <EldSyncActions token={token} lastSyncAt={info?.last_sync_at} onDone={reloadAll} />
        </>
      }
    >
      {info && !info.connected ? <EldNotConnected /> : (
        <>
          <div className="fm-card flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <FilterChips
              label="IFTA quarter"
              value={data?.quarter ?? quarter}
              onChange={setQuarter}
              options={(data?.available_quarters ?? []).map((item) => ({ id: item, label: item.replace('-', ' ') }))}
            />
            {data && (
              <div className="flex flex-wrap gap-1.5 text-[11px] tabular-nums text-muted">
                {Object.entries(data.by_month).map(([month, miles]) => (
                  <span key={month} className="fm-tile rounded-xl px-2.5 py-1.5">
                    {new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' })}: <strong className="text-ink">{formatNumber(miles)} mi</strong>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-[repeat(4,minmax(0,1fr))_minmax(270px,1.3fr)]">
            <EldStatCard label="Total miles" value={formatNumber(data?.total_miles)} icon={ELD_ICONS.map} color="#38bdf8" share={(data?.total_miles ?? 0) ? 100 : 0} hint={data?.quarter} />
            <EldStatCard label="Jurisdictions" value={data?.jurisdictions?.length ?? 0} icon={ELD_ICONS.doc} color="#0e9c8a" share={shareOf(data?.jurisdictions?.length ?? 0, 50)} hint={`${shareOf(data?.jurisdictions?.length ?? 0, 50)}% of 50 states`} delay={60} />
            <EldStatCard label="Trucks reporting" value={data?.vehicles?.length ?? 0} icon={ELD_ICONS.truck} color="#818cf8" share={shareOf(data?.vehicles?.length ?? 0, info?.vehicles ?? 0)} hint={`${shareOf(data?.vehicles?.length ?? 0, info?.vehicles ?? 0)}% of vehicles reporting`} delay={120} />
            <EldStatCard label="Fleet MPG" value={data?.fleet_mpg ? formatNumber(data.fleet_mpg, 2) : '—'} icon={ELD_ICONS.fuel} color="#e39a12" share={Math.min(100, ((data?.fleet_mpg ?? 0) / 10) * 100)} hint={data?.total_gallons ? `${formatNumber(data.total_gallons)} gal purchased` : 'Needs fuel receipts'} delay={180} />
            <EldDonut
              pct={topJurisdiction?.pct ?? 0}
              label={topJurisdiction ? `Top jurisdiction · ${topJurisdiction.jurisdiction}` : 'Top jurisdiction'}
              sub={topJurisdiction ? `${formatNumber(topJurisdiction.miles, 1)} of ${formatNumber(data?.total_miles)} miles` : 'No jurisdiction miles yet'}
              color="#38bdf8"
              legend={(data?.jurisdictions ?? []).slice(0, 4).map((item, index) => ({
                label: item.jurisdiction,
                value: `${formatNumber(item.miles)} mi`,
                color: ['#38bdf8', '#0e9c8a', '#e39a12', '#818cf8'][index],
              }))}
            />
          </div>

          <EldHeroStrip pill={data?.quarter ? data.quarter.replace('-', ' ') : undefined}>
            <span className="font-head font-semibold text-white">{formatNumber(data?.total_miles)} miles · {data?.jurisdictions?.length ?? 0} jurisdictions · {data?.vehicles?.length ?? 0} trucks reporting</span>
            <span className="text-white/65"> — {topJurisdiction ? `${topJurisdiction.jurisdiction} carries the largest share at ${topJurisdiction.pct}% of miles.` : 'Jurisdiction miles appear here once the ELD reports GPS breadcrumbs.'}</span>
          </EldHeroStrip>

          <EldPanel title="Miles by jurisdiction" icon={ELD_ICONS.map} subtitle="Calculated by your ELD provider from GPS breadcrumbs">
            {(data?.jurisdictions ?? []).length === 0 ? (
              ifta.loading ? <EldState>Loading IFTA miles…</EldState>
                : ifta.error ? <EldState tone="error">{ifta.error}</EldState>
                  : <EldEmpty icon={ELD_ICONS.map} title="No jurisdiction miles reported for this quarter yet." description="State-by-state miles are calculated automatically from ELD GPS once trucks report." />
            ) : (
              <>
              <EldCards type="jurisdiction" entries={data.jurisdictions} identity={(item) => item.jurisdiction} title={(item) => item.jurisdiction} description={(item) => `${formatNumber(item.miles, 1)} miles · ${item.pct}%`} filters={{ quarter: data.quarter }} />
              <div className="fleet-manager-scroll hidden overflow-x-auto 2xl:block">
                <table className="w-full min-w-[760px] text-left text-xs tabular-nums">
                  <thead className="font-head text-[10px] uppercase tracking-[0.12em] text-muted">
                    <tr>
                      <th className="drv-th px-5 py-3">State</th>
                      <th className="drv-th px-3 py-3">Share</th>
                      <th className="drv-th px-3 py-3 text-right">Miles</th>
                      <th className="drv-th px-3 py-3 text-right">Taxable gal</th>
                      <th className="drv-th px-3 py-3 text-right">Purchased gal</th>
                      <th className="drv-th px-5 py-3 text-right">Net tax</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/40">
                    {data.jurisdictions.map((item, index) => (
                      <tr key={item.jurisdiction} className="eld-row drv-row text-ink" style={{ '--drv-delay': `${Math.min(index, 11) * 35}ms` }}>
                        <td className="px-5 py-3">
                          <span className="flex items-center gap-2.5">
                            <span className="eld-avatar grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-sky-500/15 font-head text-[10px] font-bold text-sky-300" aria-hidden="true">{item.jurisdiction}</span>
                            <span className="font-head text-sm font-semibold">{item.jurisdiction}</span>
                          </span>
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex items-center gap-2">
                            <div className="fm-bar w-40" aria-hidden="true">
                              <span style={{ width: `${(item.miles / maxMiles) * 100}%`, background: 'linear-gradient(90deg, #ff6a4d, #ff4b2b99)' }} />
                            </div>
                            <span className="text-muted">{item.pct}%</span>
                          </div>
                        </td>
                        <td className="px-3 py-3 text-right font-head font-semibold">{formatNumber(item.miles, 1)}</td>
                        <td className="px-3 py-3 text-right">{formatNumber(item.taxable_gallons, 1)}</td>
                        <td className="px-3 py-3 text-right">{formatNumber(item.purchased_gallons, 1)}</td>
                        <td className={`px-5 py-3 text-right font-semibold ${item.net_tax > 0 ? 'text-accent-hot' : item.net_tax < 0 ? 'text-green' : ''}`}>
                          {item.net_tax === null || item.net_tax === undefined ? '—' : `$${formatNumber(item.net_tax, 2)}`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="border-t border-border font-head text-xs font-semibold text-ink">
                    <tr>
                      <td className="px-5 py-3">Total</td>
                      <td className="px-3 py-3 text-muted">100%</td>
                      <td className="px-3 py-3 text-right">{formatNumber(data?.total_miles, 1)}</td>
                      <td className="px-3 py-3" />
                      <td className="px-3 py-3 text-right">{formatNumber(data?.total_gallons, 1)}</td>
                      <td className="px-5 py-3" />
                    </tr>
                  </tfoot>
                </table>
              </div>
              </>
            )}
          </EldPanel>

          <EldPanel title="Miles by truck" icon={ELD_ICONS.truck} delay={180} subtitle="Per-vehicle split across the top jurisdictions this quarter">
            {(data?.vehicles ?? []).length === 0 ? (
              ifta.loading ? <EldState>Loading vehicle mileage…</EldState>
                : <EldEmpty icon={ELD_ICONS.truck} title="No vehicle mileage yet." description="Per-truck mileage appears here once vehicles report GPS breadcrumbs for the quarter." />
            ) : (
              <>
              <EldCards type="vehicle-mileage" entries={data.vehicles} identity={(vehicle) => vehicle.truck_id ?? 'unassigned'} title={(vehicle) => vehicle.truck_label || 'Unassigned vehicle'} description={(vehicle) => `${formatNumber(vehicle.total_miles)} miles`} filters={{ quarter: data.quarter }} />
              <div className="fleet-manager-scroll hidden overflow-x-auto 2xl:block">
                <table className="w-full min-w-[760px] text-left text-xs tabular-nums">
                  <thead className="font-head text-[10px] uppercase tracking-[0.12em] text-muted">
                    <tr>
                      <th className="drv-th px-5 py-3">Truck</th>
                      <th className="drv-th px-3 py-3 text-right">Total</th>
                      {topStates.map((state) => <th key={state} className="drv-th px-3 py-3 text-right">{state}</th>)}
                      <th className="drv-th px-5 py-3 text-right">Other</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/40">
                    {data.vehicles.map((vehicle, index) => {
                      const shown = topStates.reduce((sum, state) => sum + (vehicle.by_jurisdiction[state] ?? 0), 0)
                      return (
                        <tr key={vehicle.truck_id ?? vehicle.truck_label} className="eld-row drv-row text-ink" style={{ '--drv-delay': `${Math.min(index, 11) * 35}ms` }}>
                          <td className="px-5 py-3">
                            <span className="flex items-center gap-2.5">
                              <span className="eld-avatar grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-teal-500/15 text-teal-300" aria-hidden="true"><EldIcon path={ELD_ICONS.truck} className="h-4 w-4" /></span>
                              <span className="font-head font-semibold">{vehicle.truck_label}</span>
                            </span>
                          </td>
                          <td className="px-3 py-3 text-right font-head font-semibold">{formatNumber(vehicle.total_miles)}</td>
                          {topStates.map((state) => (
                            <td key={state} className="px-3 py-3 text-right text-muted">{vehicle.by_jurisdiction[state] ? formatNumber(vehicle.by_jurisdiction[state]) : '—'}</td>
                          ))}
                          <td className="px-5 py-3 text-right text-muted">{formatNumber(Math.max(0, vehicle.total_miles - shown))}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                  <tfoot className="border-t border-border font-head text-xs font-semibold text-ink">
                    <tr>
                      <td className="px-5 py-3">Total</td>
                      <td className="px-3 py-3 text-right">{formatNumber(data?.total_miles)}</td>
                      {topStates.map((state) => <td key={state} className="px-3 py-3" />)}
                      <td className="px-5 py-3" />
                    </tr>
                  </tfoot>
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
  const criticalCount = alerts.filter((alert) => alert.severity === 'critical').length
  const categoryCount = (key) => alerts.filter((alert) => alert.category === key).length
  const severityRail = (severity) => (severity === 'critical' || severity === 'high' ? 'eld-alert-critical' : severity === 'warning' || severity === 'medium' ? 'eld-alert-warning' : 'eld-alert-info')

  return (
    <EldPageLayout
      eyebrow="Operations"
      title="Alerts"
      badge={info?.connected ? alerts.length : undefined}
      handleLogout={handleLogout}
      subtitle="HOS violations, critical fault codes, unresolved DVIR defects, severe driving events, and low fuel or battery — generated from ELD data."
      actions={<EldSyncActions token={token} lastSyncAt={info?.last_sync_at} onDone={summary.reload} />}
    >
      {info && !info.connected ? <EldNotConnected /> : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-[repeat(4,minmax(0,1fr))_minmax(270px,1.3fr)]">
            <EldStatCard label="Open alerts" value={alerts.length} icon={ELD_ICONS.bell} color="#38bdf8" share={alerts.length ? 100 : 0} hint={`${categories.length} categories reporting`} />
            <EldStatCard label="Critical" value={criticalCount} tone={criticalCount ? 'text-red-400' : 'text-green'} icon={ELD_ICONS.alert} color="#f87171" share={shareOf(criticalCount, alerts.length)} hint={`${shareOf(criticalCount, alerts.length)}% of open alerts`} delay={60} attention={criticalCount > 0} />
            <EldStatCard label="HOS violations" value={info?.hos_violations ?? 0} tone={(info?.hos_violations ?? 0) ? 'text-red-400' : 'text-green'} icon={ELD_ICONS.clock} color="#e39a12" share={shareOf(info?.hos_violations ?? 0, alerts.length)} hint={`${categoryCount('hos')} HOS alerts in feed`} delay={120} attention={(info?.hos_violations ?? 0) > 0} />
            <EldStatCard label="High-severity events (7d)" value={info?.safety_high_7d ?? 0} tone="text-accent-hot" icon={ELD_ICONS.shield} color="#818cf8" share={shareOf(info?.safety_high_7d ?? 0, alerts.length)} hint={`${categoryCount('safety')} safety alerts in feed`} delay={180} />
            <EldDonut
              pct={alerts.length ? shareOf(alerts.length - criticalCount, alerts.length) : 100}
              label="Not critical"
              sub={alerts.length ? `${alerts.length - criticalCount} of ${alerts.length} open alerts` : 'No open alerts'}
              legend={[
                { label: 'Critical', value: criticalCount, color: '#f87171' },
                { label: 'Other open alerts', value: alerts.length - criticalCount, color: '#38bdf8' },
                { label: 'HOS violations', value: info?.hos_violations ?? 0, color: '#e39a12' },
              ]}
            />
          </div>

          <EldHeroStrip pill={criticalCount > 0 ? `${criticalCount} critical` : 'Fleet clear'} pillTone={criticalCount > 0 ? 'alert' : 'ok'}>
            <span className="font-head font-semibold text-white">{alerts.length} open alerts · {criticalCount} critical</span>
            <span className="text-white/65"> — {alerts.length > 0 ? 'Critical items are listed first in the feed below.' : 'No alerts. Your fleet is clear.'}</span>
          </EldHeroStrip>

          <EldPanel
            title="Alert feed"
            icon={ELD_ICONS.bell}
            subtitle="Critical items first, newest within each severity"
            actions={<FilterChips label="Alert category" value={category} onChange={setCategory} options={[{ id: 'all', label: 'All', count: alerts.length }, ...categories.map((key) => ({ id: key, label: categoryLabels[key], count: categoryCount(key) }))]} />}
          >
            {filtered.length === 0 ? (
              summary.loading && !info ? <EldState>Loading alerts…</EldState>
                : summary.error && !info ? <EldState tone="error">{summary.error}</EldState>
                  : alerts.length > 0 ? (
                    <EldEmpty icon={ELD_ICONS.bell} title="No alerts in this category." description="Try a different category to see the rest of the alert feed.">
                      <button type="button" onClick={() => setCategory('all')} className="mt-5 h-10 rounded-xl border border-border bg-card px-4 font-head text-xs font-semibold text-ink transition hover:-translate-y-px hover:border-border-strong focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">Show all alerts</button>
                    </EldEmpty>
                  ) : (
                    <EldEmpty icon={ELD_ICONS.check} title="No alerts. Your fleet is clear." description="HOS violations, critical fault codes, and severe driving events will appear here as the ELD reports them." />
                  )
            ) : (
              <ul className="divide-y divide-border/50">
                {filtered.map((alert, index) => (
                  <li key={`${alert.category}-${index}`} className={`eld-row drv-row flex flex-wrap items-start justify-between gap-3 px-5 py-4 ${severityRail(alert.severity)}`} style={{ '--drv-delay': `${Math.min(index, 11) * 35}ms` }}>
                    <div className="flex min-w-0 items-start gap-3">
                      <span className={`eld-avatar grid h-10 w-10 shrink-0 place-items-center rounded-xl ${alert.severity === 'critical' || alert.severity === 'high' ? 'bg-red-500/15 text-red-300' : alert.severity === 'warning' || alert.severity === 'medium' ? 'bg-accent-hot/15 text-accent-hot' : 'bg-sky-500/15 text-sky-300'}`} aria-hidden="true">
                        <EldIcon path={ELD_ICONS.bell} />
                      </span>
                      <div className="min-w-0">
                        <p className="flex flex-wrap items-center gap-2">
                          <span className="font-head text-sm font-semibold text-ink">{alert.title}</span>
                          <span className={`rounded-full border px-2 py-0.5 font-head text-[10px] font-bold uppercase ${SEVERITY_TONES[alert.severity] ?? SEVERITY_TONES.info}`}>{alert.severity}</span>
                        </p>
                        <p className="mt-0.5 text-xs text-muted">{alert.detail || '—'}</p>
                      </div>
                    </div>
                    <div className="text-right text-[11px] tabular-nums text-muted">
                      <p className="font-head font-semibold text-ink">{alert.truck_label || '—'}</p>
                      <p>{categoryLabels[alert.category]} · {formatRelative(alert.at)}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </EldPanel>
        </>
      )}
    </EldPageLayout>
  )
}
