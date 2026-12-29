import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { apiRequest } from './appShared'
import { useT } from './appContexts'
import { FleetPortalRail } from './AppShellComponents'
import { RailItemIcon } from './AppIcons'
import FleetReports from './FleetReports'

const reportNames = {
  compliance: 'Compliance',
  'vehicle-exceptions': 'Vehicle exceptions',
  'driver-compliance': 'Driver compliance',
  maintenance: 'Maintenance',
}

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

function ActivityDonut({ pct }) {
  const clamped = Math.max(0, Math.min(100, pct))
  const circumference = 2 * Math.PI * 30
  const color = clamped >= 75 ? '#33d17a' : clamped >= 40 ? '#e39a12' : '#f87171'
  return (
    <div className="relative h-[84px] w-[84px] shrink-0">
      <svg viewBox="0 0 76 76" className="h-full w-full -rotate-90" aria-hidden="true">
        <circle cx="38" cy="38" r="30" fill="none" strokeWidth="8" className="stroke-border/60" />
        <circle cx="38" cy="38" r="30" fill="none" strokeWidth="8" strokeLinecap="round" stroke={color}
          strokeDasharray={circumference} strokeDashoffset={circumference * (1 - clamped / 100)}
          style={{ transition: 'stroke-dashoffset 800ms cubic-bezier(0.22,1,0.36,1), stroke 300ms ease' }} />
      </svg>
      <div className="absolute inset-0 grid place-items-center">
        <span className="font-head text-lg font-semibold tabular-nums text-ink"><AnimatedNumber value={Math.round(clamped)} />%</span>
      </div>
    </div>
  )
}

function initials(name) {
  return (name ?? '?').trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('') || '?'
}

const ATTENTION_STATUSES = ['expired', 'missing', 'missing_expiry', 'rejected', 'pending']

function statusMeta(status) {
  const key = String(status ?? '').toLowerCase()
  if (ATTENTION_STATUSES.includes(key)) return { pill: 'bg-red-500/15 text-red-400 ring-1 ring-inset ring-red-400/25', dot: 'bg-red-400' }
  if (['expiring', 'expiring_soon', 'due_soon'].includes(key)) return { pill: 'bg-amber-500/15 text-amber-300 ring-1 ring-inset ring-amber-400/25', dot: 'bg-amber-300' }
  if (['active', 'valid', 'verified', 'compliant', 'in_transit', 'on_route', 'moving'].includes(key)) return { pill: 'bg-green/15 text-green ring-1 ring-inset ring-green/25', dot: 'bg-green' }
  return { pill: 'bg-sky-500/15 text-sky-300 ring-1 ring-inset ring-sky-400/25', dot: 'bg-sky-300' }
}

const KPI_ICONS = {
  depots: 'M4 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16M2 21h20M9 7h2m-2 4h2m-2 4h2m4-8h2m-2 4h2m-2 4h2',
  vehicles: 'M3 7h11v10H3zM14 10h4l3 3v4h-7zM7 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  active: 'M22 12h-4l-3 9L9 3l-3 9H2',
  drivers: 'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75',
  attention: 'M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0zM12 9v4M12 17h.01',
}

export default function OrganisationOverview({ token, handleLogout }) {
  const [railCollapsed, setRailCollapsed] = useState(false)
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)
  const [query, setQuery] = useState('')
  const location = useLocation()
  const navigate = useNavigate()
  const t = useT()

  useEffect(() => {
    let active = true
    setData(null)
    setError('')
    apiRequest('/reports/overview', { token })
      .then((result) => { if (active) setData(result) })
      .catch((err) => { if (active) setError(err.message || t('Unable to load organisation overview')) })
    return () => { active = false }
  }, [token, reload, t])

  const summary = data?.summary ?? { depots: 0, vehicles: 0, active_vehicles: 0, drivers: 0, records_needing_attention: 0 }
  const depots = data?.depots ?? []
  const activityPct = summary.vehicles ? (summary.active_vehicles / summary.vehicles) * 100 : 0
  const shareOf = (value, total) => (total ? Math.min(100, Math.round((value / total) * 100)) : 0)
  const filteredDepots = depots.filter((depot) => {
    if (!query.trim()) return true
    const haystack = `${depot.name} ${depot.vehicles.map((vehicle) => vehicle.name).join(' ')} ${depot.drivers.map((driver) => driver.name).join(' ')}`.toLowerCase()
    return haystack.includes(query.trim().toLowerCase())
  })

  const kpis = [
    { label: 'Accessible depots', value: summary.depots, color: '#38bdf8', icon: KPI_ICONS.depots, share: summary.depots ? 100 : 0, sub: t('In your assigned scope') },
    { label: 'Fleet vehicles', value: summary.vehicles, color: '#0e9c8a', icon: KPI_ICONS.vehicles, share: summary.vehicles ? 100 : 0, sub: t('Across accessible depots') },
    { label: 'Active vehicles', value: summary.active_vehicles, color: '#33d17a', icon: KPI_ICONS.active, share: shareOf(summary.active_vehicles, summary.vehicles), sub: t('{n}% of fleet vehicles', { n: Math.round(activityPct) }) },
    { label: 'Drivers', value: summary.drivers, color: '#e39a12', icon: KPI_ICONS.drivers, share: shareOf(summary.drivers, summary.vehicles + summary.drivers), sub: t('Assigned across depots') },
    {
      label: 'Records needing attention', value: summary.records_needing_attention, color: '#f87171', icon: KPI_ICONS.attention,
      share: shareOf(summary.records_needing_attention, summary.vehicles + summary.drivers + summary.records_needing_attention),
      sub: summary.records_needing_attention ? t('Review compliance records') : t('Nothing needs attention'),
      attention: summary.records_needing_attention > 0,
    },
  ]

  return (
    <div className="fm-shell grid h-svh min-h-0 grid-cols-[auto_minmax(0,1fr)] overflow-hidden text-ink">
      <FleetPortalRail railCollapsed={railCollapsed} setRailCollapsed={setRailCollapsed} currentPath={location.pathname} navigate={navigate} handleLogout={handleLogout} />
      <section className="flex min-h-0 min-w-0 flex-col overflow-y-auto md:overflow-hidden">
        <header className="fm-topbar z-10 shrink-0 border-b border-border px-4 py-3 pr-[7.5rem] sm:px-6 sm:pr-[8rem] xl:px-8 xl:pr-[8rem]">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex min-w-0 items-center gap-3">
              <span className="fm-logo-tile grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-white"><RailItemIcon itemKey="organisation" /></span>
              <div className="min-w-0">
                <p className="font-head text-[10px] font-bold uppercase tracking-[0.16em] text-muted">{t('Operations')} <span className="text-accent">/</span> {t('Organisation')}</p>
                <h1 className="flex items-center gap-2 font-head text-[20px] font-semibold leading-tight tracking-[-0.01em] text-ink">
                  {t('Organisation overview')}
                  {data && <span className="rounded-full border border-accent/25 bg-accent/10 px-2.5 py-0.5 font-head text-[11px] font-bold tabular-nums text-accent">{summary.depots}</span>}
                </h1>
                <p className="hidden truncate text-[12px] text-muted lg:block">{t('Fleet and compliance status grouped by accessible depot.')}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setReload((value) => value + 1)}
              className="group inline-flex h-10 items-center gap-2 rounded-xl border border-border bg-card px-4 font-head text-xs font-semibold text-ink transition hover:-translate-y-px hover:border-border-strong focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent active:translate-y-0"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4 transition-transform duration-300 group-hover:rotate-180" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36M21 3v6h-6" /></svg>
              {t('Refresh')}
            </button>
          </div>
        </header>

        <div className="fleet-manager-scroll min-h-0 flex-none px-4 py-4 sm:px-6 md:flex-1 md:overflow-y-auto md:overscroll-contain lg:py-5 xl:px-8" tabIndex={0} aria-label={t('Organisation overview')}>
          <div className="mx-auto flex w-full max-w-[1680px] flex-col gap-4 pb-8">
            {data?.read_only && (
              <p className="fm-card flex items-start gap-3 px-5 py-4 text-sm text-muted" role="status">
                <span className="fm-head-tile shrink-0" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="h-4 w-4"><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></svg>
                </span>
                {t('Read-only compliance and reporting permission. Other fleet modules continue to use their existing permissions.')}
              </p>
            )}
            {error && (
              <div className="fm-card rte-attention flex flex-wrap items-center justify-between gap-3 px-5 py-4" role="alert">
                <p className="text-sm font-medium text-red-300">{error}</p>
                <button type="button" onClick={() => setReload((value) => value + 1)} className="h-10 rounded-xl border border-red-400/30 bg-red-500/10 px-4 font-head text-xs font-semibold text-red-300 transition hover:-translate-y-px hover:border-red-400/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">{t('Refresh')}</button>
              </div>
            )}
            {!data && !error && (
              <div className="fm-card px-5 py-10 text-center" role="status" aria-live="polite">
                <span className="drv-empty-ring mx-auto grid h-16 w-16 place-items-center rounded-full text-accent" aria-hidden="true"><RailItemIcon itemKey="organisation" /></span>
                <p className="mt-4 text-sm text-muted">{t('Loading organisation overview…')}</p>
              </div>
            )}

            {data && <>
              <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-[repeat(5,minmax(0,1fr))_minmax(270px,1.3fr)]" aria-label={t('Organisation totals')}>
                {kpis.map((stat, i) => (
                  <article key={stat.label} className={`fm-card fm-stat px-5 py-4 ${stat.attention ? 'rte-attention' : ''}`} style={{ '--fm-delay': `${i * 60}ms` }}>
                    <div className="flex items-center justify-between gap-2">
                      <p className="flex items-center gap-2 text-[13px] font-medium text-muted"><span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: stat.color }} />{t(stat.label)}</p>
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl" style={{ backgroundColor: `${stat.color}1f`, color: stat.color }}>
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-[18px] w-[18px]" aria-hidden="true"><path d={stat.icon} /></svg>
                      </span>
                    </div>
                    <p className="mt-2 font-head text-[32px] font-semibold leading-none tracking-[-0.03em] tabular-nums text-ink"><AnimatedNumber value={stat.value} /></p>
                    <div className="fm-bar mt-3" aria-hidden="true"><span style={{ width: `${stat.share}%`, background: `linear-gradient(90deg, ${stat.color}, ${stat.color}99)` }} /></div>
                    <p className="mt-2 text-xs text-muted">{stat.sub}</p>
                  </article>
                ))}
                <article className="fm-card fm-stat flex items-center gap-4 px-5 py-4 sm:col-span-2 lg:col-span-1" style={{ '--fm-delay': '300ms' }} aria-label={t('Fleet activity')}>
                  <ActivityDonut pct={activityPct} />
                  <div className="min-w-0">
                    <p className="font-head text-sm font-semibold text-ink">{t('Fleet activity')}</p>
                    <p className="mt-0.5 text-xs text-muted">{summary.vehicles ? t('{n} of {total} vehicles active', { n: summary.active_vehicles, total: summary.vehicles }) : t('No fleet vehicles yet')}</p>
                    <ul className="mt-2.5 space-y-1 text-xs text-muted">
                      <li className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-green" />{t('Active vehicles')} · <span className="tabular-nums text-ink">{summary.active_vehicles}</span></li>
                      <li className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-sky-300" />{t('Accessible depots')} · <span className="tabular-nums text-ink">{summary.depots}</span></li>
                      <li className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-red-400" />{t('Records needing attention')} · <span className="tabular-nums text-ink">{summary.records_needing_attention}</span></li>
                    </ul>
                  </div>
                </article>
              </section>

              <section className="fm-hero fm-rise relative overflow-hidden rounded-3xl px-5 py-4 text-white" style={{ animationDelay: '180ms' }} aria-label={t('Organisation summary')}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="min-w-0 text-sm text-white/85">
                    <span className="font-head font-semibold text-white">{t('{depots} depots · {vehicles} vehicles · {drivers} drivers', { depots: summary.depots, vehicles: summary.vehicles, drivers: summary.drivers })}</span>
                    <span className="text-white/65"> — {summary.records_needing_attention
                      ? t('{n} compliance records need attention across your depots.', { n: summary.records_needing_attention })
                      : t('No compliance records need attention right now.')}</span>
                  </p>
                  <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 font-head text-[11px] font-bold ring-1 ring-inset ${summary.records_needing_attention ? 'bg-red-500/20 text-red-200 ring-red-300/30' : 'bg-emerald-500/20 text-emerald-200 ring-emerald-300/30'}`}>
                    <span className={`h-1.5 w-1.5 rounded-full ${summary.records_needing_attention ? 'bg-red-300' : 'bg-emerald-300'}`} aria-hidden="true" />
                    {summary.records_needing_attention ? t('{n} needing attention', { n: summary.records_needing_attention }) : t('All clear')}
                  </span>
                </div>
              </section>

              {depots.length === 0 ? (
                <section className="fm-card drv-empty px-5 py-12 text-center" style={{ '--fm-delay': '240ms' }} aria-label={t('Depot summaries')}>
                  <span className="drv-empty-ring mx-auto grid h-20 w-20 place-items-center rounded-full text-accent" aria-hidden="true"><RailItemIcon itemKey="organisation" /></span>
                  <h2 className="mt-5 font-head text-lg font-semibold text-ink">{t('No active depots are available in your assigned scope.')}</h2>
                  <p className="mx-auto mt-2 max-w-md text-sm text-muted">{t('Depots appear here once they are assigned to your scope. Check fleet compliance or add vehicles to get started.')}</p>
                  <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
                    <button type="button" onClick={() => navigate('/compliance')} className="h-10 rounded-xl bg-gradient-to-r from-[#ff6a4d] to-[#ff4b2b] px-4 font-head text-xs font-semibold text-white shadow-lg shadow-accent/25 transition hover:-translate-y-px focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">{t('Fleet Compliance')}</button>
                    <button type="button" onClick={() => navigate('/vehicles')} className="h-10 rounded-xl border border-border bg-card px-4 font-head text-xs font-semibold text-ink transition hover:-translate-y-px hover:border-border-strong focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">{t('Vehicles')}</button>
                  </div>
                </section>
              ) : <>
                <div className="fm-card flex flex-wrap items-center gap-3 px-4 py-3" style={{ '--fm-delay': '240ms' }}>
                  <div className="relative min-w-0 flex-1 basis-[240px]">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3" /></svg>
                    <input
                      className="h-11 w-full rounded-xl border border-border bg-dark/25 pl-10 pr-10 text-sm text-ink outline-none transition placeholder:text-muted hover:border-border-strong focus:border-accent/60 focus:ring-2 focus:ring-accent/25"
                      placeholder={t('Search depots, vehicles, or drivers')}
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      aria-label={t('Search depots, vehicles, or drivers')}
                    />
                    {query && (
                      <button type="button" onClick={() => setQuery('')} aria-label={t('Clear search')} className="absolute right-2 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-lg text-muted transition hover:bg-white/10 hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="h-3.5 w-3.5" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
                      </button>
                    )}
                  </div>
                  <p className="text-xs tabular-nums text-muted" aria-live="polite">{t('{shown} of {total} depots shown', { shown: filteredDepots.length, total: depots.length })}</p>
                </div>

                {filteredDepots.length === 0 ? (
                  <section className="fm-card drv-empty px-5 py-12 text-center" aria-label={t('Depot summaries')}>
                    <span className="drv-empty-ring mx-auto grid h-20 w-20 place-items-center rounded-full text-accent" aria-hidden="true"><RailItemIcon itemKey="organisation" /></span>
                    <h2 className="mt-5 font-head text-lg font-semibold text-ink">{t('No depots match your search.')}</h2>
                    <p className="mx-auto mt-2 max-w-md text-sm text-muted">{t('Try a different depot, vehicle, or driver name.')}</p>
                    <button type="button" onClick={() => setQuery('')} className="mt-6 h-10 rounded-xl border border-border bg-card px-4 font-head text-xs font-semibold text-ink transition hover:-translate-y-px hover:border-border-strong focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">{t('Clear search')}</button>
                  </section>
                ) : (
                  <section className="grid items-start gap-4 xl:grid-cols-2" aria-label={t('Depot summaries')}>
                    {filteredDepots.map((depot, depotIndex) => {
                      const docEntries = Object.entries(depot.compliance.documents_by_status)
                      const totalDocs = docEntries.reduce((sum, [, count]) => sum + count, 0)
                      const attentionDocs = docEntries.reduce((sum, [status, count]) => sum + (ATTENTION_STATUSES.includes(status) ? count : 0), 0)
                      const healthPct = totalDocs ? Math.round(((totalDocs - attentionDocs) / totalDocs) * 100) : null
                      const healthColor = healthPct === null ? '#94a3b8' : healthPct >= 90 ? '#33d17a' : healthPct >= 70 ? '#e39a12' : '#f87171'
                      return (
                        <article key={depot.id} className="fm-card drv-row org-depot overflow-hidden" style={{ '--drv-delay': `${Math.min(depotIndex, 11) * 35}ms` }}>
                          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
                            <div className="flex min-w-0 items-center gap-3">
                              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-teal-500/40 to-emerald-800/40 font-head text-[12px] font-bold text-teal-100" aria-hidden="true">{initials(depot.name)}</span>
                              <div className="min-w-0">
                                <h2 className="truncate font-head text-[16px] font-semibold leading-tight text-ink">{depot.name}</h2>
                                <p className="text-xs tabular-nums text-muted">{t('{v} vehicles · {d} drivers', { v: depot.fleet.vehicles, d: depot.fleet.drivers })}</p>
                              </div>
                              {depot.compliance.records_needing_attention > 0 && (
                                <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-red-500/15 px-2.5 py-1 font-head text-[10px] font-bold tabular-nums text-red-400 ring-1 ring-inset ring-red-400/25">
                                  <span className="h-1.5 w-1.5 rounded-full bg-red-400" aria-hidden="true" />
                                  {t('{n} needing attention', { n: depot.compliance.records_needing_attention })}
                                </span>
                              )}
                            </div>
                            <button type="button" onClick={() => navigate(`/compliance/reports/compliance?depot_id=${depot.id}`)} className="h-10 shrink-0 rounded-xl border border-border bg-card px-3.5 font-head text-xs font-semibold text-ink transition hover:-translate-y-px hover:border-accent/50 hover:text-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">{t('Open depot report')}</button>
                          </header>

                          <div className="grid grid-cols-2 gap-3 px-5 pt-4 sm:grid-cols-4">
                            {[
                              [t('Vehicles'), depot.fleet.vehicles],
                              [t('Drivers'), depot.fleet.drivers],
                              [t('Documents'), totalDocs],
                              [t('Needing attention'), depot.compliance.records_needing_attention],
                            ].map(([label, value]) => (
                              <div key={label} className="fm-tile rounded-2xl px-3.5 py-3">
                                <p className="truncate text-[11px] font-medium text-muted">{label}</p>
                                <p className="mt-1 font-head text-xl font-semibold leading-none tabular-nums text-ink"><AnimatedNumber value={value} /></p>
                              </div>
                            ))}
                          </div>

                          <div className="grid gap-5 px-5 py-4 lg:grid-cols-2">
                            <section aria-label={t('Fleet')}>
                              <h3 className="mb-2.5 flex items-center gap-2 font-head text-[11px] font-bold uppercase tracking-[0.12em] text-muted">
                                <span className="fm-head-tile !h-6 !w-6 !rounded-lg" aria-hidden="true"><RailItemIcon itemKey="vehicles" /></span>{t('Fleet')}
                              </h3>
                              {depot.vehicles.length ? (
                                <ul className="space-y-2">
                                  {depot.vehicles.map((vehicle) => {
                                    const meta = statusMeta(vehicle.status)
                                    return (
                                      <li key={vehicle.id}>
                                        <button type="button" onClick={() => navigate(`/vehicles/${vehicle.id}`)} className="fm-tile flex w-full items-center justify-between gap-3 rounded-2xl px-3.5 py-2.5 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
                                          <span className="min-w-0 truncate text-sm font-semibold text-ink">{vehicle.name}</span>
                                          <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 font-head text-[10px] font-bold capitalize ${meta.pill}`}>
                                            <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} aria-hidden="true" />
                                            {t(vehicle.status.replaceAll('_', ' '))}
                                          </span>
                                        </button>
                                      </li>
                                    )
                                  })}
                                </ul>
                              ) : <p className="text-sm text-muted">{t('No vehicles assigned to this depot.')}</p>}
                              {depot.drivers.length > 0 && (
                                <div className="mt-4 border-t border-border/60 pt-3.5">
                                  <h4 className="mb-2.5 font-head text-[11px] font-bold uppercase tracking-[0.12em] text-muted">{t('Drivers')}</h4>
                                  <ul className="flex flex-wrap gap-2">
                                    {depot.drivers.map((driver) => (
                                      <li key={driver.id}>
                                        <button type="button" onClick={() => navigate(`/drivers/${driver.id}`)} className="inline-flex h-9 items-center gap-2 rounded-full border border-border bg-card py-1 pl-1 pr-3 text-xs font-semibold text-ink transition hover:-translate-y-px hover:border-accent/50 hover:text-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
                                          <span className="grid h-7 w-7 place-items-center rounded-full bg-gradient-to-br from-sky-500/40 to-blue-800/40 font-head text-[10px] font-bold text-sky-100" aria-hidden="true">{initials(driver.name)}</span>
                                          {driver.name}
                                        </button>
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                              )}
                            </section>

                            <section aria-label={t('Compliance')}>
                              <h3 className="mb-2.5 flex items-center gap-2 font-head text-[11px] font-bold uppercase tracking-[0.12em] text-muted">
                                <span className="fm-head-tile !h-6 !w-6 !rounded-lg" aria-hidden="true"><RailItemIcon itemKey="compliance" /></span>{t('Compliance')}
                              </h3>
                              <div className="fm-tile rounded-2xl px-3.5 py-3">
                                <div className="flex items-center justify-between gap-2 text-xs">
                                  <span className="text-muted">{t('{n} records need attention', { n: depot.compliance.records_needing_attention })}</span>
                                  <span className="font-head font-bold tabular-nums" style={{ color: healthColor }}>{healthPct === null ? '—' : `${healthPct}%`}</span>
                                </div>
                                <div className="fm-bar mt-2.5" aria-hidden="true">
                                  <span style={{ width: `${healthPct ?? 0}%`, background: `linear-gradient(90deg, ${healthColor}, ${healthColor}99)` }} />
                                </div>
                                <p className="mt-2 text-[11px] text-muted">{totalDocs ? t('Document health across {n} records', { n: totalDocs }) : t('No compliance requirements or documents recorded.')}</p>
                              </div>
                              {docEntries.length > 0 && (
                                <div className="mt-3 flex flex-wrap gap-2">
                                  {docEntries.map(([status, count]) => {
                                    const meta = statusMeta(status)
                                    return (
                                      <span key={status} className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium capitalize tabular-nums ${meta.pill}`}>
                                        <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} aria-hidden="true" />
                                        {t(status.replaceAll('_', ' '))}: {count}
                                      </span>
                                    )
                                  })}
                                </div>
                              )}
                              <h3 className="mb-2.5 mt-5 font-head text-[11px] font-bold uppercase tracking-[0.12em] text-muted">{t('Reports')}</h3>
                              <div className="flex flex-wrap gap-2">
                                {depot.reports.map((report) => (
                                  <button key={report.kind} type="button" onClick={() => navigate(`/organisation/reports/${report.kind}?depot_id=${depot.id}`)} className="h-10 rounded-xl border border-border bg-card px-3.5 font-head text-xs font-semibold text-ink transition hover:-translate-y-px hover:border-accent/50 hover:text-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">{t(reportNames[report.kind])}</button>
                                ))}
                              </div>
                            </section>
                          </div>
                        </article>
                      )
                    })}
                  </section>
                )}
              </>}

              {data.notes?.length > 0 && (
                <aside className="fm-card flex items-start gap-3 px-5 py-4" style={{ '--fm-delay': '300ms' }} aria-label={t('How totals are calculated')}>
                  <span className="fm-head-tile shrink-0" aria-hidden="true">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="h-4 w-4"><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></svg>
                  </span>
                  <p className="text-xs leading-relaxed text-muted">{data.notes.join(' ')}</p>
                </aside>
              )}
            </>}
          </div>
        </div>
      </section>
    </div>
  )
}

export function OrganisationReportPage({ token }) {
  const { reportType } = useParams()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const t = useT()
  return (
    <main className="fm-shell min-h-svh px-4 py-4 text-ink sm:px-6 lg:py-5 xl:px-8">
      <section className="mx-auto flex w-full max-w-[1680px] flex-col gap-4 pb-8">
        <button type="button" onClick={() => navigate('/organisation')} className="fm-rise inline-flex h-10 items-center gap-2 self-start rounded-xl border border-border bg-card px-3.5 font-head text-xs font-semibold text-ink transition hover:-translate-y-px hover:border-border-strong focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">&larr; {t('Organisation overview')}</button>
        <div className="fm-card flex items-center gap-3 px-5 py-4" style={{ '--fm-delay': '60ms' }}>
          <span className="fm-logo-tile grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-white" aria-hidden="true"><RailItemIcon itemKey="organisation" /></span>
          <div className="min-w-0">
            <p className="font-head text-[10px] font-bold uppercase tracking-[0.16em] text-muted">{t('Operations')} <span className="text-accent">/</span> {t('Organisation')}</p>
            <h1 className="font-head text-[20px] font-semibold leading-tight tracking-[-0.01em] text-ink">{reportNames[reportType] ?? 'Report'}</h1>
          </div>
        </div>
        <FleetReports token={token} initialKind={reportType} initialDepotId={searchParams.get('depot_id') ?? ''} standalone />
      </section>
    </main>
  )
}
