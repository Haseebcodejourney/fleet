import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { ArrowRightOnRectangleIcon, UserPlusIcon } from '@heroicons/react/24/outline'
import { AtondaWordmark } from './atondaBrand'
import { getSiteCopy, DEMO_ROUTES, apiRequest, getRailItems } from './appShared'
import { RailItemIcon } from './AppIcons'
import { useLocale, useT } from './appContexts'
import { FleetPortalRail } from './AppShellComponents'
import { ProfileDetails } from './RecordProfiles'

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

const ROUTE_STATUS_META = {
  'In Transit': { color: '#0e9c8a', pill: 'bg-teal-500/15 text-teal-300 ring-1 ring-inset ring-teal-400/25', dot: 'bg-teal-300 rte-pulse', avatar: 'from-teal-500/35 to-emerald-800/35 text-teal-200' },
  Delayed: { color: '#f87171', pill: 'bg-red-500/15 text-red-400 ring-1 ring-inset ring-red-400/25', dot: 'bg-red-400', avatar: 'from-red-500/35 to-rose-800/35 text-red-300' },
  Completed: { color: '#33d17a', pill: 'bg-green/15 text-green ring-1 ring-inset ring-green/25', dot: 'bg-green', avatar: 'from-emerald-500/35 to-teal-700/35 text-emerald-300' },
  Scheduled: { color: '#38bdf8', pill: 'bg-sky-500/15 text-sky-300 ring-1 ring-inset ring-sky-400/25', dot: 'bg-sky-300', avatar: 'from-sky-500/35 to-blue-800/35 text-sky-200' },
}
function routeStatusMeta(status) { return ROUTE_STATUS_META[status] ?? ROUTE_STATUS_META.Scheduled }

function driverInitials(name) {
  return (name ?? '?').trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('') || '?'
}

function splitPlace(place) {
  const text = String(place ?? '')
  const idx = text.lastIndexOf(',')
  if (idx < 0) return { city: text, region: '' }
  return { city: text.slice(0, idx).trim(), region: text.slice(idx + 1).trim() }
}

// Duration only when both existing schedule strings parse ("Sep 21, 07:30").
function routeDuration(departure, eta) {
  const parse = (value) => {
    const match = String(value ?? '').match(/^([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{1,2}):(\d{2})/)
    if (!match) return NaN
    return Date.parse(`${match[1]} ${match[2]} ${new Date().getFullYear()} ${match[3]}:${match[4]}`)
  }
  const start = parse(departure)
  const end = parse(eta)
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return ''
  const minutes = Math.round((end - start) / 60000)
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return hours ? `${hours}h${rest ? ` ${rest}m` : ''}` : `${rest}m`
}

function OnTrackDonut({ pct }) {
  const clamped = Math.max(0, Math.min(100, pct))
  const circumference = 2 * Math.PI * 30
  const color = clamped >= 90 ? '#33d17a' : clamped >= 70 ? '#e39a12' : '#f87171'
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

const ROUTE_FILTERS = ['all', 'In Transit', 'Scheduled', 'Delayed', 'Completed']

export function RoutesPage({ handleLogout, language, setLanguage }) {
  const location = useLocation()
  const navigate = useNavigate()
  const { routeId } = useParams()
  const [railCollapsed, setRailCollapsed] = useState(false)
  const [statusFilter, setStatusFilter] = useState('all')
  const [query, setQuery] = useState('')
  const t = useT()

  const railItems = getRailItems(language)
  const selectedRoute = DEMO_ROUTES.find((route) => String(route.id) === routeId)

  const filteredRoutes = DEMO_ROUTES.filter((route) => {
    const statusMatch = statusFilter === 'all' || route.status === statusFilter
    const queryMatch = !query.trim() || `${route.reference} ${route.origin} ${route.destination} ${route.truck} ${route.driver} ${route.cargo}`.toLowerCase().includes(query.trim().toLowerCase())
    return statusMatch && queryMatch
  })

  const countByStatus = (status) => DEMO_ROUTES.filter((route) => route.status === status).length
  const totalRoutes = DEMO_ROUTES.length
  const inTransitCount = countByStatus('In Transit')
  const delayedCount = countByStatus('Delayed')
  const completedCount = countByStatus('Completed')
  const scheduledCount = countByStatus('Scheduled')
  const shareOfTotal = (value) => (totalRoutes ? Math.round((value / totalRoutes) * 100) : 0)
  const onTrackPct = totalRoutes ? ((totalRoutes - delayedCount) / totalRoutes) * 100 : 0
  const filterIndex = Math.max(0, ROUTE_FILTERS.indexOf(statusFilter))
  const clearFilters = () => { setQuery(''); setStatusFilter('all') }

  return (
    <div className="fm-shell h-[100vh] h-svh max-h-[100vh] overflow-hidden text-ink grid grid-cols-[auto_minmax(0,1fr)]">
      <FleetPortalRail
        railCollapsed={railCollapsed}
        setRailCollapsed={setRailCollapsed}
        railItems={railItems}
        currentPath={location.pathname}
        navigate={navigate}
        handleLogout={handleLogout}
      />

      <section className="flex min-h-0 min-w-0 flex-col overflow-y-auto md:overflow-hidden">
        <header className="fm-topbar z-10 shrink-0 border-b border-border px-4 py-3 pr-[7.5rem] sm:px-6 sm:pr-[8rem] xl:px-8 xl:pr-[8rem]">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex min-w-0 items-center gap-3">
              <span className="fm-logo-tile grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-white"><RailItemIcon itemKey="routes" /></span>
              <div className="min-w-0">
                <p className="font-head text-[10px] font-bold uppercase tracking-[0.16em] text-muted">{t('Operations')} <span className="text-accent">/</span> {t('Routes')}</p>
                <h1 className="flex items-center gap-2 font-head text-[20px] font-semibold leading-tight tracking-[-0.01em] text-ink">
                  {t('Routes')}
                  <span className="rounded-full border border-accent/25 bg-accent/10 px-2.5 py-0.5 font-head text-[11px] font-bold tabular-nums text-accent">{filteredRoutes.length}</span>
                </h1>
                <p className="hidden truncate text-[12px] text-muted lg:block">{t('Plan, monitor, and review active fleet routes.')}</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex h-10 items-center rounded-xl border border-border bg-card px-3.5 font-head text-xs font-semibold text-muted">{t('Route Center')}</span>
              <span className="grid h-10 w-10 place-items-center rounded-xl border border-border bg-card text-accent" aria-hidden="true"><RailItemIcon itemKey="routes" /></span>
              <span className="inline-flex h-10 items-center gap-2 rounded-xl border border-border bg-card py-1 pl-1 pr-3.5">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-br from-teal-500/40 to-emerald-800/40 font-head text-[11px] font-bold text-teal-100" aria-hidden="true">FT</span>
                <span className="font-head text-xs font-semibold text-ink">{t('Fleet Team')}</span>
              </span>
            </div>
          </div>
        </header>

        <div className="fleet-manager-scroll min-h-0 flex-none px-4 py-4 sm:px-6 md:flex-1 md:overflow-y-auto md:overscroll-contain lg:py-5 xl:px-8" tabIndex={0} aria-label={t('Routes')}>
          <div className="mx-auto flex w-full max-w-[1680px] flex-col gap-4 pb-8">
            {routeId ? <>
              <button type="button" onClick={() => navigate('/routes')} className="fm-rise inline-flex h-10 items-center gap-2 self-start rounded-xl border border-border bg-card px-3.5 font-head text-xs font-semibold text-ink transition hover:-translate-y-px hover:border-border-strong focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">&larr; {t('Routes')}</button>
              {selectedRoute ? <>
                <div className="fm-card px-5 py-4">
                  <p className="font-head text-[10px] font-bold uppercase tracking-[0.16em] text-muted">{t('Demo data')}</p>
                  <h2 className="mt-1 font-head text-2xl font-semibold tracking-[-0.01em] text-ink">{selectedRoute.reference}</h2>
                  <p className="mt-1 text-sm text-muted">{selectedRoute.origin} &rarr; {selectedRoute.destination} · {selectedRoute.distance}</p>
                </div>
                <div className="fm-card px-5 py-4" style={{ '--fm-delay': '60ms' }}>
                  <ProfileDetails fields={[
                    [t('Status'), t(selectedRoute.status)], [t('Origin'), selectedRoute.origin], [t('Destination'), selectedRoute.destination],
                    [t('Departure'), selectedRoute.departure], [t('ETA'), selectedRoute.eta], [t('Distance'), selectedRoute.distance],
                    [t('Truck'), selectedRoute.truck], [t('Driver'), selectedRoute.driver], [t('Cargo'), selectedRoute.cargo],
                  ]} />
                </div>
              </> : (
                <div className="fm-card drv-empty px-5 py-10 text-center" role="status">
                  <p className="font-head text-sm font-semibold text-ink">{t('Route not found.')}</p>
                </div>
              )}
            </> : <>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-[repeat(4,minmax(0,1fr))_minmax(280px,1.25fr)]">
                {[
                  { label: 'Total Routes', value: totalRoutes, color: '#38bdf8', share: totalRoutes ? 100 : 0, sub: t('{n} scheduled', { n: scheduledCount }), icon: 'M9 20l-5.5-2.5v-13L9 7l6-2.5L20.5 7v13L15 17.5 9 20zM9 7v13M15 4.5v13' },
                  { label: 'In Transit', value: inTransitCount, color: '#0e9c8a', share: shareOfTotal(inTransitCount), sub: t('{n}% of all routes', { n: shareOfTotal(inTransitCount) }), icon: 'M3 7h11v10H3zM14 10h4l3 3v4h-7zM7 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4z' },
                  { label: 'Needs Attention', value: delayedCount, color: '#f87171', share: shareOfTotal(delayedCount), sub: t('Delayed routes first'), icon: 'M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0zM12 9v4M12 17h.01', attention: delayedCount > 0 },
                  { label: 'Completed', value: completedCount, color: '#33d17a', share: shareOfTotal(completedCount), sub: t('{n}% of all routes', { n: shareOfTotal(completedCount) }), icon: 'M22 11.1V12a10 10 0 1 1-5.9-9.1M22 4 12 14l-3-3' },
                ].map((stat, i) => (
                  <article key={stat.label} className={`fm-card fm-stat px-5 py-4 ${stat.attention ? 'rte-attention' : ''}`} style={{ '--fm-delay': `${i * 60}ms` }}>
                    <div className="flex items-center justify-between gap-2">
                      <p className="flex items-center gap-2 text-[13px] font-medium text-muted"><span className="h-2 w-2 rounded-full" style={{ backgroundColor: stat.color }} />{t(stat.label)}</p>
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl" style={{ backgroundColor: `${stat.color}1f`, color: stat.color }}>
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-[18px] w-[18px]" aria-hidden="true"><path d={stat.icon} /></svg>
                      </span>
                    </div>
                    <p className="mt-2 font-head text-[32px] font-semibold leading-none tracking-[-0.03em] tabular-nums text-ink"><AnimatedNumber value={stat.value} /></p>
                    <div className="fm-bar mt-3" aria-hidden="true"><span style={{ width: `${stat.share}%`, background: `linear-gradient(90deg, ${stat.color}, ${stat.color}99)` }} /></div>
                    <p className="mt-2 text-xs text-muted">{stat.sub}</p>
                  </article>
                ))}
                <article className="fm-card fm-stat flex items-center gap-4 px-5 py-4 sm:col-span-2 xl:col-span-1" style={{ '--fm-delay': '240ms' }} aria-label={t('Routes on track')}>
                  <OnTrackDonut pct={onTrackPct} />
                  <div className="min-w-0">
                    <p className="font-head text-sm font-semibold text-ink">{t('Routes on track')}</p>
                    <p className="mt-0.5 text-xs text-muted">{totalRoutes ? t('{n} of {total} routes not delayed', { n: totalRoutes - delayedCount, total: totalRoutes }) : t('No routes yet')}</p>
                    <ul className="mt-2.5 space-y-1 text-xs text-muted">
                      <li className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-teal-300" />{t('In Transit')} · <span className="tabular-nums text-ink">{inTransitCount}</span></li>
                      <li className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-sky-300" />{t('Scheduled')} · <span className="tabular-nums text-ink">{scheduledCount}</span></li>
                      <li className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-red-400" />{t('Delayed')} · <span className="tabular-nums text-ink">{delayedCount}</span></li>
                      <li className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-green" />{t('Completed')} · <span className="tabular-nums text-ink">{completedCount}</span></li>
                    </ul>
                  </div>
                </article>
              </div>

              <div className="fm-card flex flex-wrap items-center gap-3 px-4 py-3" style={{ '--fm-delay': '120ms' }}>
                <div className="relative min-w-0 flex-1 basis-[240px]">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3" /></svg>
                  <input
                    className="h-11 w-full rounded-xl border border-border bg-dark/25 pl-10 pr-10 text-sm text-ink outline-none transition placeholder:text-muted hover:border-border-strong focus:border-accent/60 focus:ring-2 focus:ring-accent/25"
                    placeholder={t('Search route, location, truck, driver, or cargo')}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    aria-label={t('Search route, location, truck, driver, or cargo')}
                  />
                  {query && (
                    <button type="button" onClick={() => setQuery('')} aria-label={t('Clear search')} className="absolute right-2 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-lg text-muted transition hover:bg-white/10 hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="h-3.5 w-3.5" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
                    </button>
                  )}
                </div>
                <div className="relative grid grid-cols-5 rounded-2xl border border-border bg-dark/25 p-1" role="group" aria-label={t('All Route Statuses')}>
                  <span className="rte-filter-pill" style={{ transform: `translateX(${filterIndex * 100}%)` }} aria-hidden="true" />
                  {ROUTE_FILTERS.map((status) => (
                    <button
                      key={status}
                      type="button"
                      aria-pressed={statusFilter === status}
                      onClick={() => setStatusFilter(status)}
                      className={`relative z-[1] inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 font-head text-[11px] font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:px-3 sm:text-xs ${statusFilter === status ? 'text-ink' : 'text-muted hover:text-ink'}`}
                    >
                      {status === 'all' ? t('All') : t(status)}
                      <span className={`rounded-full px-1.5 py-px text-[10px] font-bold tabular-nums ${statusFilter === status ? 'bg-accent/15 text-accent' : 'bg-white/10 text-muted'}`}>{status === 'all' ? totalRoutes : countByStatus(status)}</span>
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={clearFilters}
                  className="h-11 rounded-xl border border-border bg-card px-4 font-head text-xs font-semibold text-ink transition hover:-translate-y-px hover:border-border-strong focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent active:translate-y-0"
                >
                  {t('Reset View')}
                </button>
              </div>

              <section className="fm-card overflow-hidden" style={{ '--fm-delay': '180ms' }} aria-label={t('Route Schedule')}>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
                  <div className="flex items-center gap-3">
                    <span className="fm-head-tile"><RailItemIcon itemKey="routes" /></span>
                    <div>
                      <h2 className="font-head text-sm font-semibold text-ink">{t('Route Schedule')}</h2>
                      <p className="text-xs text-muted">{t('{shown} of {total} routes shown', { shown: filteredRoutes.length, total: totalRoutes })}</p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-accent-hot/25 bg-accent-hot/10 px-2.5 py-1 font-head text-[10px] font-bold uppercase tracking-wide text-accent-hot">
                    <span className="h-1.5 w-1.5 rounded-full bg-accent-hot" aria-hidden="true" />
                    {t('Demo data')}
                  </span>
                </div>

                {filteredRoutes.length === 0 ? (
                  <div className="drv-empty px-5 py-12 text-center">
                    <span className="drv-empty-ring mx-auto grid h-[72px] w-[72px] place-items-center rounded-full text-accent"><RailItemIcon itemKey="routes" /></span>
                    <p className="mt-4 font-head text-sm font-semibold text-ink">{t('No routes match the current filters.')}</p>
                    <p className="mx-auto mt-1 max-w-sm text-xs text-muted">{t('Try a different search, or clear the filters to see every route again.')}</p>
                    <button type="button" onClick={clearFilters} className="mt-4 h-10 rounded-xl bg-gradient-to-br from-[#ff6a4d] to-[#ff4b2b] px-4 font-head text-xs font-bold text-white shadow-[0_10px_24px_rgba(255,75,43,0.3)] transition hover:-translate-y-px hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
                      {t('Clear search and filters')}
                    </button>
                  </div>
                ) : (
                  <div className="fleet-manager-scroll overflow-x-auto">
                    <div className="min-w-0">
                      <div className="rte-head hidden border-b border-border px-5 py-3 font-head text-[11px] font-semibold uppercase tracking-wider text-muted xl:grid" aria-hidden="true">
                        <span>{t('Route')}</span><span>{t('From / To')}</span><span>{t('Schedule')}</span><span>{t('Truck / Driver')}</span><span>{t('Cargo')}</span><span className="text-right">{t('Status')}</span>
                      </div>
                      <ul className="divide-y divide-border/50">
                        {filteredRoutes.map((route, index) => {
                          const meta = routeStatusMeta(route.status)
                          const origin = splitPlace(route.origin)
                          const destination = splitPlace(route.destination)
                          const duration = routeDuration(route.departure, route.eta)
                          return (
                            <li key={route.id} className="drv-row" style={{ '--drv-delay': `${Math.min(index, 11) * 35}ms` }}>
                              <button
                                type="button"
                                onClick={() => navigate(`/routes/${route.id}`)}
                                aria-label={`${route.reference} · ${route.origin} ${t('to {place}', { place: route.destination })} · ${t(route.status)}`}
                                className={`rte-row group grid w-full grid-cols-1 items-center gap-x-5 gap-y-3 px-5 py-4 text-left transition focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent xl:grid-cols-[150px_minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,0.9fr)_auto] ${route.status === 'Delayed' ? 'rte-row-delayed' : ''} ${route.status === 'Completed' ? 'rte-row-completed' : ''}`}
                              >
                                <span className="flex items-center gap-3">
                                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl" style={{ backgroundColor: `${meta.color}1f`, color: meta.color }}>
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-[18px] w-[18px]" aria-hidden="true"><circle cx="6" cy="19" r="3" /><circle cx="18" cy="5" r="3" /><path d="M9 19h6.5a3.5 3.5 0 0 0 0-7h-7a3.5 3.5 0 0 1 0-7H15" /></svg>
                                  </span>
                                  <span className="min-w-0">
                                    <span className="block font-head text-sm font-semibold tabular-nums text-ink">{route.reference}</span>
                                    <span className="mt-0.5 block text-xs tabular-nums text-muted">{route.distance}</span>
                                  </span>
                                </span>

                                <span className="flex min-w-0 items-center gap-3">
                                  <span className="min-w-0 shrink-0">
                                    <span className="block truncate font-head text-sm font-semibold text-ink">{origin.city}</span>
                                    <span className="mt-0.5 block text-[11px] font-medium uppercase tracking-wide text-muted">{origin.region}</span>
                                  </span>
                                  <span className="rte-track relative mx-1 hidden min-w-[56px] flex-1 items-center sm:flex" aria-hidden="true">
                                    <span className="h-2 w-2 shrink-0 rounded-full border-2" style={{ borderColor: meta.color }} />
                                    <span className="rte-track-line mx-1 h-px flex-1" style={{ background: `linear-gradient(90deg, ${meta.color}66, ${meta.color})` }} />
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4 shrink-0" style={{ color: meta.color }}><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0z" /><circle cx="12" cy="10" r="3" /></svg>
                                  </span>
                                  <span className="shrink-0 text-muted sm:hidden" aria-hidden="true">&rarr;</span>
                                  <span className="min-w-0 shrink-0">
                                    <span className="block truncate font-head text-sm font-semibold text-ink">{destination.city}</span>
                                    <span className="mt-0.5 block text-[11px] font-medium uppercase tracking-wide text-muted">{destination.region}</span>
                                  </span>
                                </span>

                                <span className="min-w-0">
                                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                    <span className="font-head text-sm font-semibold tabular-nums text-ink">{route.departure}</span>
                                    {duration && <span className="rounded-full bg-white/10 px-2 py-0.5 font-head text-[10px] font-bold tabular-nums text-muted">{duration}</span>}
                                  </span>
                                  <span className="mt-0.5 block text-xs tabular-nums text-muted">{t('ETA {time}', { time: route.eta })}</span>
                                </span>

                                <span className="flex min-w-0 items-center gap-2.5">
                                  <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-to-br font-head text-[11px] font-bold ${meta.avatar}`} aria-hidden="true">{driverInitials(route.driver)}</span>
                                  <span className="min-w-0">
                                    <span className="block truncate text-sm font-medium text-ink">{route.driver}</span>
                                    <span className="mt-0.5 inline-block rounded-md bg-white/10 px-1.5 py-px font-mono text-[11px] font-semibold tabular-nums text-muted">{route.truck}</span>
                                  </span>
                                </span>

                                <span className="min-w-0">
                                  <span className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-border bg-dark/25 px-2.5 py-1 text-xs font-medium text-muted">
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5 shrink-0" aria-hidden="true"><path d="M21 8 12 3 3 8v8l9 5 9-5V8zM3 8l9 5 9-5M12 13v8" /></svg>
                                    <span className="truncate">{route.cargo}</span>
                                  </span>
                                </span>

                                <span className="flex items-center gap-2 xl:justify-end">
                                  <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-head text-[10px] font-bold uppercase tracking-wide ${meta.pill}`}>
                                    {route.status === 'Completed' ? (
                                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="h-3 w-3" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>
                                    ) : (
                                      <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} aria-hidden="true" />
                                    )}
                                    {t(route.status)}
                                  </span>
                                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4 shrink-0 text-muted transition group-hover:translate-x-0.5 group-hover:text-accent" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg>
                                </span>
                              </button>
                            </li>
                          )
                        })}
                      </ul>
                    </div>
                  </div>
                )}
              </section>
            </>}
          </div>
        </div>
      </section>
    </div>
  )
}

export function IntegrationsPage({ token, handleLogout, refreshAllResources, language, setLanguage }) {
  const location = useLocation()
  const navigate = useNavigate()
  const [railCollapsed, setRailCollapsed] = useState(false)
  const [providers, setProviders] = useState([])
  const [connections, setConnections] = useState([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState('')
  const [mappingConnectionId, setMappingConnectionId] = useState(null)
  const [providerVehicles, setProviderVehicles] = useState([])
  const [fleetVehicles, setFleetVehicles] = useState([])
  const [mappingTruckIds, setMappingTruckIds] = useState({})
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [selectedProvider, setSelectedProvider] = useState('samsara')
  const t = useT()
  const locale = useLocale()
  const [terminalStatus, setTerminalStatus] = useState(null)
  const [pendingTerminalState, setPendingTerminalState] = useState(() => sessionStorage.getItem('terminalLinkState') ?? '')
  const [form, setForm] = useState({
    api_token: '',
    label: '',
    account_id: '',
    api_base_url: '',
  })

  const selectedProviderInfo = providers.find((provider) => provider.id === selectedProvider) ?? null
  const isTerminalProvider = selectedProviderInfo?.auth_method === 'terminal' || selectedProvider === 'rockeld'
  const isSandboxProvider = selectedProviderInfo?.auth_method === 'sandbox'
  const connectedByProvider = useMemo(() => {
    const map = new Map()
    connections.forEach((connection) => {
      if (connection.status !== 'disconnected' && connection.truck_id == null) map.set(connection.provider, connection)
    })
    return map
  }, [connections])

  async function loadIntegrations() {
    if (!token) return
    setLoading(true)
    setError('')
    try {
      const [providerList, connectionList, terminal] = await Promise.all([
        apiRequest('/integrations/providers', { token }),
        apiRequest('/integrations/', { token }),
        apiRequest('/integrations/terminal/status', { token }).catch(() => null),
      ])
      setProviders(providerList ?? [])
      setConnections(connectionList ?? [])
      setTerminalStatus(terminal)
    } catch (err) {
      setError(err.message || t('Unable to load ELD integrations'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadIntegrations()
  }, [token])

  useEffect(() => {
    async function finishTerminalRedirect() {
      if (!token) return
      const params = new URLSearchParams(location.search)
      const result = params.get('result') || params.get('terminal_result')
      const publicToken = params.get('token') || params.get('publicToken') || params.get('public_token')
      const returnedState = params.get('state')
      if (!result && !publicToken) return

      const savedState = sessionStorage.getItem('terminalLinkState')
      const savedProvider = sessionStorage.getItem('terminalLinkProvider') || 'rockeld'
      const savedLabel = sessionStorage.getItem('terminalLinkLabel') || ''

      navigate('/integrations', { replace: true })

      if (result === 'exit') {
        setMessage(t('Terminal Link was closed before authorization finished.'))
        sessionStorage.removeItem('terminalLinkState')
        sessionStorage.removeItem('terminalLinkProvider')
        sessionStorage.removeItem('terminalLinkLabel')
        return
      }

      if (!publicToken) {
        setError(t('Terminal did not return a public token. Try Connect via Terminal again.'))
        return
      }

      if (savedState && returnedState && savedState !== returnedState) {
        setError(t('Terminal Link state mismatch. Please start the Rock ELD connection again.'))
        return
      }

      setBusyId('terminal-exchange')
      setError('')
      try {
        await apiRequest('/integrations/terminal/exchange', {
          method: 'POST',
          token,
          body: {
            public_token: publicToken,
            provider: savedProvider,
            label: savedLabel || null,
            state: returnedState,
          },
        })
        setMessage(t('Rock ELD connected through Terminal. Vehicles are syncing into your fleet.'))
        sessionStorage.removeItem('terminalLinkState')
        sessionStorage.removeItem('terminalLinkProvider')
        sessionStorage.removeItem('terminalLinkLabel')
        setPendingTerminalState('')
        await loadIntegrations()
        if (refreshAllResources) await refreshAllResources()
      } catch (err) {
        setError(err.message || t('Failed to complete Terminal connection'))
      } finally {
        setBusyId('')
      }
    }

    finishTerminalRedirect()
  }, [token, location.search])

  async function handleConnect(event) {
    event.preventDefault()
    if (!token || !selectedProvider || isTerminalProvider || isSandboxProvider) return
    setBusyId('connect')
    setMessage('')
    setError('')
    try {
      await apiRequest('/integrations/', {
        method: 'POST',
        token,
        body: {
          provider: selectedProvider,
          api_token: form.api_token,
          label: form.label || null,
          account_id: form.account_id || null,
          api_base_url: form.api_base_url || null,
        },
      })
      setForm({ api_token: '', label: '', account_id: '', api_base_url: '' })
      setMessage(t('ELD provider connected. Vehicles will appear in Fleet Manager and Vehicles after sync.'))
      await loadIntegrations()
      if (refreshAllResources) await refreshAllResources()
    } catch (err) {
      setError(err.message || t('Connection failed'))
    } finally {
      setBusyId('')
    }
  }

  async function handleStartSandbox() {
    if (!token) return
    setBusyId('sandbox')
    setMessage('')
    setError('')
    try {
      await apiRequest('/integrations/sandbox', { method: 'POST', token })
      setMessage(t('Sandbox ELD feed connected. Open Hours of Service, Vehicle Health, Safety, and IFTA to see the data.'))
      await loadIntegrations()
      if (refreshAllResources) await refreshAllResources()
    } catch (err) {
      setError(err.message || t('Unable to start the sandbox feed'))
    } finally {
      setBusyId('')
    }
  }

  async function handleConnectViaTerminal() {
    if (!token) return
    setBusyId('terminal-link')
    setMessage('')
    setError('')
    try {
      const redirectUrl = `${window.location.origin}${import.meta.env.BASE_URL || '/'}integrations`.replace(/([^:]\/)\/+/g, '$1')
      const response = await apiRequest('/integrations/terminal/link', {
        method: 'POST',
        token,
        body: {
          provider: selectedProvider || 'rockeld',
          redirect_url: redirectUrl,
          label: form.label || null,
        },
      })
      if (!response?.configured || !response?.link_url) {
        setError(response?.message || t('Terminal is not configured on the server yet.'))
        return
      }
      sessionStorage.setItem('terminalLinkState', response.state)
      sessionStorage.setItem('terminalLinkProvider', selectedProvider || 'rockeld')
      sessionStorage.setItem('terminalLinkLabel', form.label || '')
      setPendingTerminalState(response.state)
      window.location.assign(response.link_url)
    } catch (err) {
      setError(err.message || t('Unable to start Terminal Link'))
      setBusyId('')
    }
  }

  async function runConnectionAction(connectionId, action) {
    if (!token) return
    setBusyId(`${action}-${connectionId}`)
    setMessage('')
    setError('')
    try {
      if (action === 'disconnect') {
        await apiRequest(`/integrations/${connectionId}`, { method: 'DELETE', token })
        setMessage(t('Provider disconnected.'))
      } else {
        const result = await apiRequest(`/integrations/${connectionId}/${action}`, { method: 'POST', token })
        setMessage(result?.message || t('{action} completed.', { action: t(action === 'sync' ? 'Sync' : 'Test') }))
      }
      await loadIntegrations()
      if (action === 'sync' && refreshAllResources) await refreshAllResources()
    } catch (err) {
      setError(err.message || t('{action} failed', { action: t(action === 'sync' ? 'Sync' : action === 'test' ? 'Test' : 'Disconnect') }))
      await loadIntegrations()
    } finally {
      setBusyId('')
    }
  }

  async function toggleVehicleMapping(connectionId) {
    if (mappingConnectionId === connectionId) {
      setMappingConnectionId(null)
      return
    }
    setBusyId(`vehicles-${connectionId}`)
    setError('')
    try {
      const [providerList, fleetList] = await Promise.all([
        apiRequest(`/integrations/${connectionId}/vehicles`, { token }),
        apiRequest('/trucks/', { token }),
      ])
      setProviderVehicles(providerList ?? [])
      setFleetVehicles((fleetList ?? []).filter((truck) => truck.is_active !== false))
      setMappingTruckIds(Object.fromEntries(
        (providerList ?? []).map((vehicle) => [
          vehicle.external_vehicle_id,
          String(vehicle.mapped_truck_id ?? vehicle.suggested_truck_id ?? ''),
        ]),
      ))
      setMappingConnectionId(connectionId)
    } catch (err) {
      setError(err.message || t('Unable to load provider vehicles'))
    } finally {
      setBusyId('')
    }
  }

  async function mapProviderVehicle(connectionId, vehicle) {
    const truckId = mappingTruckIds[vehicle.external_vehicle_id]
    if (!truckId) {
      setError(t('Choose a fleet vehicle before mapping.'))
      return
    }
    setBusyId(`map-${connectionId}-${vehicle.external_vehicle_id}`)
    setMessage('')
    setError('')
    try {
      await apiRequest(`/integrations/${connectionId}/map`, {
        method: 'PUT',
        token,
        body: { external_vehicle_id: vehicle.external_vehicle_id, truck_id: Number(truckId) },
      })
      setMessage(t('Provider vehicle mapped. Sync the connection to import its supported data.'))
      await loadIntegrations()
      if (refreshAllResources) await refreshAllResources()
      await toggleVehicleMapping(connectionId)
    } catch (err) {
      setError(err.message || t('Unable to map provider vehicle'))
    } finally {
      setBusyId('')
    }
  }

  function statusTone(status) {
    if (status === 'connected') return 'bg-green/15 text-green'
    if (status === 'error') return 'bg-red-500/15 text-red-400'
    if (status === 'pending') return 'bg-accent-hot/15 text-accent-hot'
    return 'bg-white/10 text-muted'
  }

  const totalProviders = providers.length
  const companyConnections = connections.filter((connection) => connection.truck_id == null)
  const connectedCount = providers.filter((provider) => connectedByProvider.get(provider.id)?.status === 'connected').length
  const pendingCount = companyConnections.filter((connection) => connection.status === 'pending').length
  const errorCount = companyConnections.filter((connection) => connection.status === 'error').length
  const notConnectedCount = Math.max(0, totalProviders - connectedByProvider.size)
  const sandboxConnection = companyConnections.find((connection) => connection.auth_method === 'sandbox' || connection.provider === 'sandbox')
  const syncedVehicles = companyConnections.reduce((sum, connection) => sum + (connection.vehicle_count ?? 0), 0)
  const syncedDrivers = companyConnections.reduce((sum, connection) => sum + (connection.driver_count ?? 0), 0)
  const connectedPct = totalProviders ? (connectedCount / totalProviders) * 100 : 0
  const shareOfProviders = (value) => (totalProviders ? Math.round((value / totalProviders) * 100) : 0)
  const donutCircumference = 2 * Math.PI * 30
  const donutColor = connectedCount > 0 ? '#0e9c8a' : '#94a3b8'
  const providerColors = ['#0e9c8a', '#38bdf8', '#e39a12', '#a78bfa', '#ff6a4d', '#33d17a']
  const statusDot = (status) => (status === 'connected' ? 'bg-green' : status === 'error' ? 'bg-red-400' : status === 'pending' ? 'bg-accent-hot int-pulse' : 'bg-muted')
  const primaryBtn = 'inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-[#ff6a4d] to-[#ff4b2b] px-4 font-head text-xs font-bold uppercase tracking-wide text-white shadow-[0_10px_24px_rgba(255,75,43,0.28)] transition hover:-translate-y-px hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:translate-y-0'
  const actionBtn = 'inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-border bg-card px-3.5 font-head text-[11px] font-semibold text-ink transition hover:-translate-y-px hover:border-accent/50 hover:text-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:translate-y-0'
  const inputCls = 'int-input h-11 w-full rounded-xl border border-border bg-dark/25 px-3.5 text-sm font-normal normal-case tracking-normal text-ink outline-none transition placeholder:text-muted hover:border-border-strong focus:border-accent/60 focus:ring-2 focus:ring-accent/25'
  const labelCls = 'flex flex-col gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted'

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
              <span className="fm-logo-tile grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-white"><RailItemIcon itemKey="integrations" /></span>
              <div className="min-w-0">
                <p className="font-head text-[10px] font-bold uppercase tracking-[0.16em] text-muted">{t('Operations')} <span className="text-accent">/</span> {t('ELD Integrations')}</p>
                <h1 className="flex items-center gap-2 font-head text-[20px] font-semibold leading-tight tracking-[-0.01em] text-ink">
                  {t('ELD Integrations')}
                  <span className="rounded-full border border-accent/25 bg-accent/10 px-2.5 py-0.5 font-head text-[11px] font-bold tabular-nums text-accent" title={t('Connected providers')}>{connectedCount}</span>
                </h1>
                <p className="hidden max-w-[760px] text-[12px] leading-snug text-muted lg:block">
                  {t('Connect the ELD platforms your company already uses — Samsara, Motive, RockELD, Geotab, and others — so truck data appears in AtondaFleet when your team logs in.')}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="hidden h-10 items-center rounded-xl border border-border bg-card px-3.5 font-head text-xs font-semibold text-muted sm:inline-flex">{t('Company ELD')}</span>
              <button
                type="button"
                className="group inline-flex h-10 items-center gap-2 rounded-xl border border-border bg-card px-4 font-head text-xs font-semibold text-ink transition hover:-translate-y-px hover:border-border-strong focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:translate-y-0"
                onClick={loadIntegrations}
                disabled={loading || !!busyId}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={`h-4 w-4 transition-transform duration-300 group-hover:rotate-180 ${loading ? 'int-spin' : ''}`} aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36M21 3v6h-6" /></svg>
                {loading ? t('Loading…') : t('Refresh')}
              </button>
            </div>
          </div>
        </header>

        <div className="fleet-manager-scroll min-h-0 flex-none px-4 py-4 sm:px-6 md:flex-1 md:overflow-y-auto md:overscroll-contain lg:py-5 xl:px-8" tabIndex={0} aria-label={t('ELD Integrations')}>
          <div className="mx-auto flex w-full max-w-[1680px] flex-col gap-4 pb-8">
            {(message || error) && (
              <div className={`fm-card int-banner flex items-start gap-3 px-5 py-4 text-sm ${error ? 'rte-attention text-red-300' : 'text-green'}`} role={error ? 'alert' : 'status'}>
                <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${error ? 'bg-red-500/15 text-red-400' : 'bg-green/15 text-green'}`} aria-hidden="true">
                  {error ? (
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-[18px] w-[18px]"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0zM12 9v4M12 17h.01" /></svg>
                  ) : (
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-[18px] w-[18px]"><path d="M22 11.1V12a10 10 0 1 1-5.9-9.1M22 4 12 14l-3-3" /></svg>
                  )}
                </span>
                <p className="min-w-0 flex-1 pt-1.5 font-medium">{error || message}</p>
                <button type="button" onClick={() => { setMessage(''); setError('') }} aria-label={t('Dismiss')} className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted transition hover:bg-white/10 hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="h-3.5 w-3.5" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
                </button>
              </div>
            )}

            {loading && totalProviders === 0 ? (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-[repeat(4,minmax(0,1fr))_minmax(280px,1.25fr)]" role="status" aria-live="polite" aria-label={t('Loading integrations…')}>
                {[0, 1, 2, 3, 4].map((item) => (
                  <div key={item} className="fm-card px-5 py-4" style={{ '--fm-delay': `${item * 60}ms` }} aria-hidden="true">
                    <div className="int-skeleton h-4 w-24 rounded-md" />
                    <div className="int-skeleton mt-3 h-8 w-14 rounded-md" />
                    <div className="int-skeleton mt-3 h-1.5 w-full rounded-full" />
                    <div className="int-skeleton mt-2.5 h-3 w-32 rounded-md" />
                  </div>
                ))}
                <p className="sr-only">{t('Loading integrations…')}</p>
              </div>
            ) : (
              <>
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-[repeat(4,minmax(0,1fr))_minmax(280px,1.25fr)]">
                  {[
                    { label: 'Total Providers', value: totalProviders, color: '#38bdf8', share: totalProviders ? 100 : 0, sub: t('{n} connections', { n: companyConnections.length }), icon: 'M9 2v6M15 2v6M6 8h12v3a6 6 0 0 1-12 0V8zM12 17v5' },
                    { label: 'Connected', value: connectedCount, color: '#0e9c8a', share: shareOfProviders(connectedCount), sub: t('{n}% of all providers', { n: shareOfProviders(connectedCount) }), icon: 'M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71' },
                    { label: 'Needs Attention', value: errorCount, color: '#f87171', share: shareOfProviders(errorCount), sub: pendingCount ? t('{n} pending', { n: pendingCount }) : t('Connection errors first'), icon: 'M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0zM12 9v4M12 17h.01', attention: errorCount > 0 },
                    { label: 'Vehicles Synced', value: syncedVehicles, color: '#33d17a', share: syncedVehicles + syncedDrivers ? Math.round((syncedVehicles / (syncedVehicles + syncedDrivers)) * 100) : 0, sub: t('{d} drivers synced', { d: syncedDrivers }), icon: 'M3 7h11v10H3zM14 10h4l3 3v4h-7zM7 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4z' },
                  ].map((stat, i) => (
                    <article key={stat.label} className={`fm-card fm-stat px-5 py-4 ${stat.attention ? 'rte-attention' : ''}`} style={{ '--fm-delay': `${i * 60}ms` }}>
                      <div className="flex items-center justify-between gap-2">
                        <p className="flex items-center gap-2 text-[13px] font-medium text-muted"><span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: stat.color }} />{t(stat.label)}</p>
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl" style={{ backgroundColor: `${stat.color}1f`, color: stat.color }}>
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-[18px] w-[18px]" aria-hidden="true"><path d={stat.icon} /></svg>
                        </span>
                      </div>
                      <p className="mt-2 font-head text-[32px] font-semibold leading-none tracking-[-0.03em] tabular-nums text-ink"><AnimatedNumber value={stat.value} /></p>
                      <div className="fm-bar mt-3" aria-hidden="true"><span style={{ width: `${stat.share}%`, background: `linear-gradient(90deg, ${stat.color}, ${stat.color}99)` }} /></div>
                      <p className="mt-2 text-xs tabular-nums text-muted">{stat.sub}</p>
                    </article>
                  ))}
                  <article className="fm-card fm-stat flex items-center gap-4 px-5 py-4 sm:col-span-2 xl:col-span-1" style={{ '--fm-delay': '240ms' }} aria-label={t('Providers connected')}>
                    <div className="relative h-[84px] w-[84px] shrink-0">
                      <svg viewBox="0 0 76 76" className="h-full w-full -rotate-90" aria-hidden="true">
                        <circle cx="38" cy="38" r="30" fill="none" strokeWidth="8" className="stroke-border/60" />
                        <circle cx="38" cy="38" r="30" fill="none" strokeWidth="8" strokeLinecap="round" stroke={donutColor}
                          strokeDasharray={donutCircumference} strokeDashoffset={donutCircumference * (1 - Math.max(0, Math.min(100, connectedPct)) / 100)}
                          style={{ transition: 'stroke-dashoffset 800ms cubic-bezier(0.22,1,0.36,1), stroke 300ms ease' }} />
                      </svg>
                      <div className="absolute inset-0 grid place-items-center">
                        <span className="font-head text-lg font-semibold tabular-nums text-ink"><AnimatedNumber value={Math.round(connectedPct)} />%</span>
                      </div>
                    </div>
                    <div className="min-w-0">
                      <p className="font-head text-sm font-semibold text-ink">{t('Providers connected')}</p>
                      <p className="mt-0.5 text-xs tabular-nums text-muted">{totalProviders ? t('{n} of {total} providers connected', { n: connectedCount, total: totalProviders }) : t('No providers yet')}</p>
                      <ul className="mt-2.5 space-y-1 text-xs text-muted">
                        <li className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-green" />{t('connected')} · <span className="tabular-nums text-ink">{connectedCount}</span></li>
                        <li className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-accent-hot" />{t('pending')} · <span className="tabular-nums text-ink">{pendingCount}</span></li>
                        <li className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-red-400" />{t('error')} · <span className="tabular-nums text-ink">{errorCount}</span></li>
                        <li className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-muted" />{t('Not connected')} · <span className="tabular-nums text-ink">{notConnectedCount}</span></li>
                      </ul>
                    </div>
                  </article>
                </div>

                <section className="fm-hero fm-rise relative overflow-hidden rounded-3xl px-5 py-4 text-white" style={{ animationDelay: '180ms' }} aria-label={t('ELD Integrations')}>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="min-w-0 text-sm text-white/85">
                      <span className="font-head font-semibold tabular-nums text-white">{t('{n} of {total} providers connected', { n: connectedCount, total: totalProviders })}</span>
                      <span className="text-white/65"> — {errorCount
                        ? t('{n} connections need attention.', { n: errorCount })
                        : connectedCount
                          ? t('Synced trucks show in Vehicles and Fleet Manager for your company login.')
                          : t('Choose a provider below to connect your first ELD platform.')}</span>
                    </p>
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      {sandboxConnection && (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-500/20 px-3 py-1 font-head text-[11px] font-bold text-sky-200 ring-1 ring-inset ring-sky-300/30">
                          <span className="h-1.5 w-1.5 rounded-full bg-sky-300" aria-hidden="true" />{t('Sandbox')}
                        </span>
                      )}
                      {terminalStatus?.configured && (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-500/20 px-3 py-1 font-head text-[11px] font-bold text-teal-200 ring-1 ring-inset ring-teal-300/30">
                          <span className="h-1.5 w-1.5 rounded-full bg-teal-300" aria-hidden="true" />Terminal
                        </span>
                      )}
                      <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-head text-[11px] font-bold ring-1 ring-inset ${errorCount ? 'bg-red-500/20 text-red-200 ring-red-300/30' : 'bg-emerald-500/20 text-emerald-200 ring-emerald-300/30'}`}>
                        <span className={`h-1.5 w-1.5 rounded-full ${errorCount ? 'bg-red-300' : 'bg-emerald-300'}`} aria-hidden="true" />
                        {errorCount ? t('{n} needing attention', { n: errorCount }) : t('All clear')}
                      </span>
                    </div>
                  </div>
                </section>
              </>
            )}

            <section aria-label={t('ELD providers')}>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="fm-head-tile"><RailItemIcon itemKey="integrations" /></span>
                  <div>
                    <h2 className="font-head text-sm font-semibold text-ink">{t('ELD providers')}</h2>
                    <p className="text-xs tabular-nums text-muted">{t('{shown} of {total} providers shown', { shown: totalProviders, total: totalProviders })}</p>
                  </div>
                </div>
                {selectedProviderInfo && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/25 bg-accent/10 px-2.5 py-1 font-head text-[10px] font-bold uppercase tracking-wide text-accent">
                    <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden="true" />{selectedProviderInfo.name}
                  </span>
                )}
              </div>

              {loading && totalProviders === 0 ? (
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" role="status" aria-live="polite" aria-label={t('Loading integrations…')}>
                  {[0, 1, 2, 3, 4, 5].map((item) => (
                    <div key={item} className="fm-card px-5 py-4" style={{ '--fm-delay': `${item * 60}ms` }} aria-hidden="true">
                      <div className="flex items-start gap-3">
                        <div className="int-skeleton h-11 w-11 shrink-0 rounded-2xl" />
                        <div className="min-w-0 flex-1">
                          <div className="int-skeleton h-4 w-28 rounded-md" />
                          <div className="int-skeleton mt-2 h-3 w-full rounded-md" />
                          <div className="int-skeleton mt-1.5 h-3 w-2/3 rounded-md" />
                        </div>
                      </div>
                      <div className="mt-4 flex gap-1.5">
                        <div className="int-skeleton h-5 w-14 rounded-md" />
                        <div className="int-skeleton h-5 w-16 rounded-md" />
                        <div className="int-skeleton h-5 w-12 rounded-md" />
                      </div>
                    </div>
                  ))}
                  <p className="sr-only">{t('Loading integrations…')}</p>
                </div>
              ) : totalProviders === 0 ? (
                <div className="fm-card drv-empty px-5 py-12 text-center" role="status">
                  <span className="drv-empty-ring mx-auto grid h-[72px] w-[72px] place-items-center rounded-full text-accent"><RailItemIcon itemKey="integrations" /></span>
                  <p className="mt-4 font-head text-sm font-semibold text-ink">{t('No ELD providers connected yet')}</p>
                  <p className="mx-auto mt-1 max-w-sm text-xs text-muted">{error || t('Choose a provider on the left and paste your company API credentials.')}</p>
                  <button type="button" onClick={loadIntegrations} disabled={loading || !!busyId} className="mt-4 inline-flex h-10 items-center gap-2 rounded-xl bg-gradient-to-br from-[#ff6a4d] to-[#ff4b2b] px-4 font-head text-xs font-bold text-white shadow-[0_10px_24px_rgba(255,75,43,0.3)] transition hover:-translate-y-px hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-45">
                    {loading ? t('Loading…') : t('Refresh')}
                  </button>
                </div>
              ) : (
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {providers.map((provider, providerIndex) => {
                    const connection = connectedByProvider.get(provider.id)
                    const selected = selectedProvider === provider.id
                    const color = providerColors[providerIndex % providerColors.length]
                    return (
                      <button
                        type="button"
                        key={provider.id}
                        aria-pressed={selected}
                        className={`fm-card int-provider drv-row px-5 py-4 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${selected ? 'int-provider-selected' : ''}`}
                        style={{ '--drv-delay': `${Math.min(providerIndex, 11) * 35}ms` }}
                        onClick={() => setSelectedProvider(provider.id)}
                      >
                        <span className="flex items-start justify-between gap-3">
                          <span className="flex min-w-0 items-start gap-3">
                            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl font-head text-[12px] font-bold" style={{ backgroundColor: `${color}24`, color }} aria-hidden="true">{driverInitials(provider.name)}</span>
                            <span className="min-w-0">
                              <span className="block truncate font-head text-[15px] font-semibold leading-tight text-ink">{provider.name}</span>
                              <span className="mt-1 block text-xs leading-relaxed text-muted">{provider.description}</span>
                            </span>
                          </span>
                          <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 font-head text-[10px] font-bold uppercase tracking-wide ring-1 ring-inset ring-border/60 ${connection ? statusTone(connection.status) : 'bg-white/10 text-muted'}`}>
                            <span className={`h-1.5 w-1.5 rounded-full ${connection ? statusDot(connection.status) : 'bg-muted'}`} aria-hidden="true" />
                            {connection ? t(connection.status) : t('Not connected')}
                          </span>
                        </span>
                        {provider.data_coverage?.length > 0 && (
                          <span className="mt-3.5 flex flex-wrap gap-1.5">
                            {provider.data_coverage.map((item) => (
                              <span key={item} className="rounded-md border border-border/60 bg-dark/25 px-1.5 py-0.5 text-[10px] font-medium text-muted">{t(item)}</span>
                            ))}
                          </span>
                        )}
                        {connection && (
                          <span className="mt-3 block text-[11px] tabular-nums text-muted">
                            {t('{v} vehicles · {d} drivers', { v: connection.vehicle_count, d: connection.driver_count ?? 0 })}{connection.auth_method === 'sandbox' ? '' : ` · token ${connection.token_hint || '••••'}`}
                            {connection.last_sync_at && <span className="mt-0.5 block">{t('Last sync {time}', { time: new Date(connection.last_sync_at).toLocaleString(locale) })}</span>}
                          </span>
                        )}
                        <span className="mt-4 flex items-center justify-between gap-2 border-t border-border/60 pt-3">
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 font-head text-[10px] font-bold uppercase tracking-wide text-muted">
                            {provider.auth_method === 'terminal' ? 'Terminal' : provider.auth_method === 'sandbox' ? t('Sandbox') : t('API token')}
                          </span>
                          {selected ? (
                            <span className="inline-flex items-center gap-1.5 font-head text-[11px] font-bold text-accent">
                              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>
                              {t('Selected')}
                            </span>
                          ) : (
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="int-provider-chevron h-4 w-4 shrink-0 text-muted" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg>
                          )}
                        </span>
                      </button>
                    )
                  })}
                </div>
              )}
            </section>

            <div className="grid items-start gap-4 xl:grid-cols-[420px_minmax(0,1fr)]">
              <form className="fm-card h-fit overflow-hidden" style={{ '--fm-delay': '120ms' }} onSubmit={handleConnect}>
                <div className="flex items-start gap-3 border-b border-border px-5 py-4">
                  <span className="fm-head-tile !h-11 !w-11 !rounded-2xl font-head text-[12px] font-bold" aria-hidden="true">{selectedProviderInfo ? driverInitials(selectedProviderInfo.name) : <RailItemIcon itemKey="integrations" />}</span>
                  <div className="min-w-0">
                    <h2 className="font-head text-sm font-semibold text-ink">{t('Connect {name}', { name: selectedProviderInfo?.name ?? t('provider') })}</h2>
                    <p className="mt-0.5 text-xs leading-relaxed text-muted">
                      {isSandboxProvider
                        ? t('Runs a test ELD feed through the same sync pipeline as live providers, so every screen fills with HOS, diagnostics, DVIR, safety, and IFTA data.')
                        : isTerminalProvider
                          ? t('Rock ELD connects through Terminal. Your fleet manager authorizes the Rock ELD Cloud Portal in an OAuth-style Link flow; we then pull HOS, GPS, diagnostics, safety events, and IFTA miles into AtondaFleet.')
                          : t('Enter the API credentials from your existing ELD account. We store them encrypted and use them only to pull your fleet data.')}
                    </p>
                  </div>
                </div>
                {isSandboxProvider ? (
                  <div className="space-y-3 px-5 py-4">
                    <div className="fm-tile rounded-2xl px-4 py-3.5 text-xs text-muted">
                      <p className="font-head text-[11px] font-semibold uppercase tracking-[0.12em] text-ink">{t('What the sandbox sends')}</p>
                      <ul className="mt-2.5 space-y-2">
                        {[
                          t('8-day duty status logs and live 11 / 14 / 70-hour clocks'),
                          t('GPS, odometer, engine hours, fuel, DEF, battery, and coolant'),
                          t('J1939 fault codes and pre/post-trip DVIRs'),
                          t('Harsh braking, acceleration, cornering, and speeding events'),
                          t('Monthly miles by state for IFTA'),
                        ].map((item) => (
                          <li key={item} className="flex items-start gap-2">
                            <span className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full bg-teal-500/20 text-teal-300" aria-hidden="true">
                              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="h-2.5 w-2.5"><path d="M20 6 9 17l-5-5" /></svg>
                            </span>
                            <span className="leading-relaxed">{item}</span>
                          </li>
                        ))}
                      </ul>
                      <p className="mt-3 border-t border-border/60 pt-2.5 leading-relaxed">{t('Your existing trucks and drivers are reused. Disconnect to remove all sandbox records.')}</p>
                    </div>
                    <button
                      type="button"
                      className={primaryBtn}
                      onClick={handleStartSandbox}
                      disabled={busyId === 'sandbox'}
                    >
                      {busyId === 'sandbox' && <span className="int-spinner" aria-hidden="true" />}
                      {busyId === 'sandbox' ? t('Syncing sandbox…') : connectedByProvider.get(selectedProvider) ? t('Re-sync sandbox feed') : t('Start sandbox feed')}
                    </button>
                  </div>
                ) : (
                <div className="space-y-3.5 px-5 py-4">
                  <label className={labelCls}>
                    {t('Connection label')}
                    <input
                      className={inputCls}
                      placeholder={isTerminalProvider ? t('e.g. Rock ELD – main fleet') : t('e.g. East Coast Samsara')}
                      value={form.label}
                      onChange={(e) => setForm((current) => ({ ...current, label: e.target.value }))}
                    />
                  </label>

                  {isTerminalProvider ? (
                    <>
                      <div className="fm-tile rounded-2xl px-4 py-3.5 text-xs text-muted">
                        <p className="font-head text-[11px] font-semibold uppercase tracking-[0.12em] text-ink">{t('Setup via Terminal')}</p>
                        <ol className="int-steps mt-2.5 space-y-2">
                          <li>{t('Create a Terminal account and app at withterminal.com')}</li>
                          <li>{t('Copy publishable + secret keys into backend')} <code className="rounded bg-white/10 px-1 py-px font-mono text-[11px] text-ink">.env</code></li>
                          <li>{t('Click Connect via Terminal and sign in to Rock ELD Cloud Portal')}</li>
                          <li>{t('We exchange the public token and sync vehicles automatically')}</li>
                        </ol>
                        <p className="mt-3 flex flex-wrap items-center gap-2 border-t border-border/60 pt-2.5">
                          <span>{t('Status')}:</span>
                          <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-head text-[10px] font-bold uppercase tracking-wide ring-1 ring-inset ${terminalStatus?.configured ? 'bg-green/15 text-green ring-green/25' : 'bg-accent-hot/15 text-accent-hot ring-accent-hot/25'}`}>
                            <span className={`h-1.5 w-1.5 rounded-full ${terminalStatus?.configured ? 'bg-green' : 'bg-accent-hot int-pulse'}`} aria-hidden="true" />
                            {terminalStatus?.configured ? t('Terminal ready ({env})', { env: terminalStatus.environment }) : t('Terminal keys not configured')}
                          </span>
                        </p>
                        {pendingTerminalState && (
                          <p className="mt-2 flex items-center gap-2 text-[11px]"><span className="int-spinner" aria-hidden="true" />{t('Waiting for Terminal Link return…')}</p>
                        )}
                      </div>
                      {selectedProviderInfo?.docs_url && (
                        <a className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-border bg-card px-3.5 font-head text-xs font-semibold text-accent transition hover:-translate-y-px hover:border-accent/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" href={selectedProviderInfo.docs_url} target="_blank" rel="noreferrer">
                          {t('Rock ELD on Terminal docs')}
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5" aria-hidden="true"><path d="M7 17 17 7M8 7h9v9" /></svg>
                        </a>
                      )}
                      <button
                        type="button"
                        className={primaryBtn}
                        onClick={handleConnectViaTerminal}
                        disabled={busyId === 'terminal-link' || busyId === 'terminal-exchange' || !!connectedByProvider.get(selectedProvider)}
                      >
                        {(busyId === 'terminal-link' || busyId === 'terminal-exchange') && <span className="int-spinner" aria-hidden="true" />}
                        {connectedByProvider.get(selectedProvider)
                          ? t('Already connected')
                          : busyId === 'terminal-link' || busyId === 'terminal-exchange'
                            ? t('Opening Terminal…')
                            : t('Connect via Terminal')}
                      </button>
                    </>
                  ) : (
                    <>
                      <label className={labelCls}>
                        {t(selectedProviderInfo?.credential_label ?? 'API token')}
                        <input
                          className={inputCls}
                          required
                          type="password"
                          autoComplete="off"
                          placeholder={t('Paste API token or key')}
                          value={form.api_token}
                          onChange={(e) => setForm((current) => ({ ...current, api_token: e.target.value }))}
                        />
                      </label>
                      {(selectedProvider === 'geotab' || selectedProvider === 'other') && (
                        <label className={labelCls}>
                          {t('Account / org ID')}
                          <input
                            className={inputCls}
                            placeholder={selectedProvider === 'geotab' ? t('Geotab database name') : t('Optional org ID')}
                            value={form.account_id}
                            onChange={(e) => setForm((current) => ({ ...current, account_id: e.target.value }))}
                            required={selectedProvider === 'geotab'}
                          />
                        </label>
                      )}
                      {(selectedProvider === 'other' || selectedProvider === 'geotab') && (
                        <label className={labelCls}>
                          {t('API base URL')} {selectedProvider === 'other' ? '' : t('(optional)')}
                          <input
                            className={inputCls}
                            placeholder="https://api.provider.com"
                            value={form.api_base_url}
                            onChange={(e) => setForm((current) => ({ ...current, api_base_url: e.target.value }))}
                            required={selectedProvider === 'other'}
                          />
                        </label>
                      )}
                      {selectedProvider === 'geotab' && (
                        <p className="fm-tile rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed text-muted">
                          {t('For Geotab, enter credentials as')} <strong className="font-mono text-ink">username:password</strong> {t('in the token field.')}
                        </p>
                      )}
                      {selectedProviderInfo?.docs_url && (
                        <a className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-border bg-card px-3.5 font-head text-xs font-semibold text-accent transition hover:-translate-y-px hover:border-accent/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" href={selectedProviderInfo.docs_url} target="_blank" rel="noreferrer">
                          {t('Open provider API docs')}
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5" aria-hidden="true"><path d="M7 17 17 7M8 7h9v9" /></svg>
                        </a>
                      )}
                      <button
                        type="submit"
                        className={primaryBtn}
                        disabled={busyId === 'connect' || !!connectedByProvider.get(selectedProvider)}
                      >
                        {busyId === 'connect' && <span className="int-spinner" aria-hidden="true" />}
                        {connectedByProvider.get(selectedProvider)
                          ? t('Already connected')
                          : busyId === 'connect'
                            ? t('Connecting…')
                            : t('Connect & sync fleet')}
                      </button>
                    </>
                  )}
                </div>
                )}
              </form>

              <article className="fm-card overflow-hidden" style={{ '--fm-delay': '180ms' }}>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
                  <div className="flex items-center gap-3">
                    <span className="fm-head-tile"><RailItemIcon itemKey="integrations" /></span>
                    <div>
                      <h2 className="font-head text-sm font-semibold text-ink">{t('Connected providers')}</h2>
                      <p className="text-xs text-muted">{t('Synced trucks show in Vehicles and Fleet Manager for your company login.')}</p>
                    </div>
                  </div>
                  <span className="rounded-full border border-accent/25 bg-accent/10 px-2.5 py-0.5 font-head text-[11px] font-bold tabular-nums text-accent">{connections.length}</span>
                </div>
                {loading ? (
                  <div className="space-y-3 px-5 py-5" role="status" aria-live="polite" aria-label={t('Loading integrations…')}>
                    {[0, 1, 2].map((item) => (
                      <div key={item} className="flex items-center gap-3" aria-hidden="true">
                        <div className="int-skeleton h-11 w-11 shrink-0 rounded-2xl" />
                        <div className="min-w-0 flex-1">
                          <div className="int-skeleton h-4 w-40 rounded-md" />
                          <div className="int-skeleton mt-2 h-3 w-56 max-w-full rounded-md" />
                        </div>
                        <div className="int-skeleton hidden h-10 w-24 shrink-0 rounded-xl sm:block" />
                      </div>
                    ))}
                    <p className="pt-1 text-center text-sm text-muted">{t('Loading integrations…')}</p>
                  </div>
                ) : connections.length === 0 ? (
                  <div className="drv-empty px-5 py-12 text-center">
                    <span className="drv-empty-ring mx-auto grid h-[72px] w-[72px] place-items-center rounded-full text-accent"><RailItemIcon itemKey="integrations" /></span>
                    <p className="mt-4 font-head text-sm font-semibold text-ink">{t('No ELD providers connected yet')}</p>
                    <p className="mx-auto mt-1 max-w-sm text-xs text-muted">{t('Choose a provider on the left and paste your company API credentials.')}</p>
                  </div>
                ) : (
                  <div className="divide-y divide-border/50">
                    {connections.map((connection, connectionIndex) => (
                      <div key={connection.id} className={`drv-row int-connection px-5 py-4 ${connection.status === 'error' ? 'int-connection-error' : ''}`} style={{ '--drv-delay': `${Math.min(connectionIndex, 11) * 35}ms` }}>
                        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                          <div className="flex min-w-0 items-start gap-3">
                            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-teal-500/40 to-emerald-800/40 font-head text-[12px] font-bold text-teal-100" aria-hidden="true">{driverInitials(connection.label || connection.provider)}</span>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="truncate font-head text-sm font-semibold text-ink">{connection.label || connection.provider}</p>
                                <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-head text-[10px] font-bold uppercase tracking-wide ring-1 ring-inset ring-border/60 ${statusTone(connection.status)}`}>
                                  <span className={`h-1.5 w-1.5 rounded-full ${statusDot(connection.status)}`} aria-hidden="true" />
                                  {t(connection.status)}
                                </span>
                                {connection.auth_method === 'sandbox' && (
                                  <span className="rounded-full bg-sky-500/15 px-2.5 py-1 font-head text-[10px] font-bold uppercase tracking-wide text-sky-300 ring-1 ring-inset ring-sky-400/25">{t('Sandbox')}</span>
                                )}
                              </div>
                              <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-muted">
                                <span className="rounded-md border border-border/60 bg-dark/25 px-1.5 py-0.5 font-mono text-[11px] font-semibold">{connection.provider}</span>
                                <span className="tabular-nums">{connection.truck_id != null ? `${t('Vehicle')} #${connection.truck_id} · ${connection.external_vehicle_id}` : t('{v} vehicles · {d} drivers', { v: connection.vehicle_count, d: connection.driver_count ?? 0 })}</span>
                                {connection.auth_method !== 'sandbox' && <span className="rounded-md bg-white/10 px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums">{connection.token_hint || '••••'}</span>}
                              </p>
                              {(connection.carrier_name || connection.usdot_number) && (
                                <p className="mt-1 text-[11px] tabular-nums text-muted">
                                  {t('Carrier')} {connection.carrier_name || '—'}{connection.usdot_number ? ` · USDOT ${connection.usdot_number}` : ''}
                                </p>
                              )}
                              {connection.last_sync_at && (
                                <p className="mt-1 flex items-center gap-1.5 text-[11px] tabular-nums text-muted">
                                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5 shrink-0" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
                                  {t('Last sync {time}', { time: new Date(connection.last_sync_at).toLocaleString(locale) })}
                                </p>
                              )}
                              {connection.last_error && (
                                <p className={`mt-2 rounded-xl border px-3 py-2 text-xs leading-relaxed ${connection.status === 'error' ? 'border-red-400/30 bg-red-500/10 text-red-300' : 'border-accent-hot/30 bg-accent-hot/10 text-accent-hot'}`} role={connection.status === 'error' ? 'alert' : 'status'}>
                                  {connection.status === 'error' ? connection.last_error : t('Partial data: {msg}', { msg: connection.last_error })}
                                </p>
                              )}
                            </div>
                          </div>
                          <div className="flex shrink-0 flex-wrap gap-2 pl-14 lg:pl-0">
                            {connection.truck_id == null && connection.provider !== 'sandbox' && (
                              <button
                                type="button"
                                className={actionBtn}
                                aria-expanded={mappingConnectionId === connection.id}
                                onClick={() => toggleVehicleMapping(connection.id)}
                                disabled={!!busyId}
                              >
                                {busyId === `vehicles-${connection.id}` && <span className="int-spinner" aria-hidden="true" />}
                                {busyId === `vehicles-${connection.id}`
                                  ? t('Loading vehicles…')
                                  : mappingConnectionId === connection.id
                                    ? t('Hide vehicle mapping')
                                    : t('Map provider vehicles')}
                              </button>
                            )}
                            <button
                              type="button"
                              className={actionBtn}
                              onClick={() => runConnectionAction(connection.id, 'test')}
                              disabled={!!busyId}
                            >
                              {busyId === `test-${connection.id}` && <span className="int-spinner" aria-hidden="true" />}
                              {busyId === `test-${connection.id}` ? t('Testing…') : t('Test')}
                            </button>
                            <button
                              type="button"
                              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-br from-[#ff6a4d] to-[#ff4b2b] px-3.5 font-head text-[11px] font-bold text-white shadow-[0_8px_20px_rgba(255,75,43,0.25)] transition hover:-translate-y-px hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:translate-y-0"
                              onClick={() => runConnectionAction(connection.id, 'sync')}
                              disabled={!!busyId}
                            >
                              {busyId === `sync-${connection.id}` && <span className="int-spinner" aria-hidden="true" />}
                              {busyId === `sync-${connection.id}` ? t('Syncing…') : t('Sync now')}
                            </button>
                            <button
                              type="button"
                              className="inline-flex h-10 items-center justify-center rounded-xl border border-border bg-card px-3.5 font-head text-[11px] font-semibold text-muted transition hover:-translate-y-px hover:border-red-400/50 hover:text-red-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:translate-y-0"
                              onClick={() => runConnectionAction(connection.id, 'disconnect')}
                              disabled={!!busyId}
                            >
                              {t('Disconnect')}
                            </button>
                          </div>
                        </div>
                        {mappingConnectionId === connection.id && (
                          <div className="int-expand mt-4 border-t border-border/60 pt-4">
                            {providerVehicles.length === 0 ? (
                              <div className="drv-empty px-4 py-8 text-center">
                                <span className="drv-empty-ring mx-auto grid h-14 w-14 place-items-center rounded-full text-accent"><RailItemIcon itemKey="vehicles" /></span>
                                <p className="mt-3 text-xs text-muted">{t('No provider vehicles are available to map.')}</p>
                              </div>
                            ) : (
                              <div className="space-y-2">
                                {providerVehicles.map((vehicle) => {
                                  const mappedTruck = fleetVehicles.find((truck) => String(truck.id) === String(vehicle.mapped_truck_id))
                                  return (
                                    <div key={vehicle.external_vehicle_id} className="fm-tile grid gap-2.5 rounded-2xl p-3.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-center">
                                      <div className="min-w-0">
                                        <p className="truncate font-head text-xs font-semibold text-ink">{vehicle.license_plate || vehicle.external_vehicle_id}</p>
                                        <p className="mt-0.5 truncate text-[10px] tabular-nums text-muted">{t('Provider ID')}: {vehicle.external_vehicle_id}{vehicle.vin ? ` · VIN ${vehicle.vin}` : ''}</p>
                                        {mappedTruck && (
                                          <p className="mt-1 inline-flex items-center gap-1 rounded-full bg-green/15 px-2 py-0.5 text-[10px] font-bold text-green ring-1 ring-inset ring-green/25">
                                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="h-2.5 w-2.5" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>
                                            {t('Mapped to {vehicle}', { vehicle: mappedTruck.license_plate })}
                                          </p>
                                        )}
                                      </div>
                                      <select
                                        className={`${inputCls} min-w-0 cursor-pointer`}
                                        aria-label={t('Choose existing fleet vehicle')}
                                        value={mappingTruckIds[vehicle.external_vehicle_id] ?? ''}
                                        onChange={(event) => setMappingTruckIds((current) => ({
                                          ...current,
                                          [vehicle.external_vehicle_id]: event.target.value,
                                        }))}
                                      >
                                        <option value="">{t('Choose existing fleet vehicle')}</option>
                                        {fleetVehicles.map((truck) => (
                                          <option key={truck.id} value={truck.id}>{truck.license_plate} · {truck.make} {truck.model}</option>
                                        ))}
                                      </select>
                                      <button
                                        type="button"
                                        className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-br from-[#ff6a4d] to-[#ff4b2b] px-4 font-head text-[11px] font-bold text-white shadow-[0_8px_20px_rgba(255,75,43,0.25)] transition hover:-translate-y-px hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:translate-y-0"
                                        onClick={() => mapProviderVehicle(connection.id, vehicle)}
                                        disabled={!!busyId || !mappingTruckIds[vehicle.external_vehicle_id]}
                                      >
                                        {busyId === `map-${connection.id}-${vehicle.external_vehicle_id}` && <span className="int-spinner" aria-hidden="true" />}
                                        {busyId === `map-${connection.id}-${vehicle.external_vehicle_id}` ? t('Mapping…') : t('Map vehicle')}
                                      </button>
                                    </div>
                                  )
                                })}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </article>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}

// ─── ELD data pages ───────────────────────────────────────────────────────────

export function FeaturePlaceholderPage({ handleLogout, title, subtitle, language, setLanguage }) {
  const location = useLocation()
  const navigate = useNavigate()
  const [railCollapsed, setRailCollapsed] = useState(false)
  const railItems = getRailItems(language)

  return (
    <div className={`min-h-svh overflow-hidden bg-portal-deep text-ink grid md:grid-cols-[auto_minmax(0,1fr)]`}>
      <FleetPortalRail
        railCollapsed={railCollapsed}
        setRailCollapsed={setRailCollapsed}
        railItems={railItems}
        currentPath={location.pathname}
        navigate={navigate}
        handleLogout={handleLogout}
      />

      <section className="flex min-h-0 flex-col overflow-auto p-5 md:p-6 flex min-h-0 flex-col overflow-auto p-5 md:p-6">
        <header className="mb-5 flex flex-wrap items-center justify-between gap-4 pr-24">
          <div className="[&_h1]:font-head [&_h1]:text-2xl [&_h1]:font-semibold [&_h1]:text-ink">
            <h1 className="flex items-center gap-2"><span className="text-accent"><RailItemIcon itemKey="cameras" /></span>{title}</h1>
            <p className="text-sm text-muted">{subtitle}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="rounded-full border border-border bg-card px-3 py-1.5 font-head text-xs font-semibold text-muted">{title} Center</button>
            <span className="ml-1 font-head text-xs font-semibold text-ink">Fleet Team</span>
          </div>
        </header>

        <div className="rounded-xl border border-border bg-card p-5">
          <div className="mb-3 flex items-center justify-between [&_h3]:font-head [&_h3]:text-sm [&_h3]:font-semibold">
            <h3>{title} Dashboard</h3>
            <span>Standalone page</span>
          </div>
          <p className="text-sm text-green">This is the dedicated {title.toLowerCase()} page. You are no longer redirected to a different section.</p>
        </div>
      </section>
    </div>
  )
}


const AUTH_INTELLIGENCE_COPY = {
  en: {
    label: 'Fleet intelligence',
    title: 'A clearer picture for every decision.',
    intro: 'Bring your fleet information together and focus on what needs attention.',
    steps: [
      ['Connect your fleet', 'Bring vehicle, driver and dispatch records together, with supported provider data when connected.'],
      ['See the signals', 'Review fleet status, compliance, maintenance and alerts in one place.'],
      ['Ask Atonda', 'Ask questions about available vehicles, drivers, trips and alerts in your workspace.'],
      ['Decide with context', 'Use AI-assisted insights to help prioritize your next action.'],
    ],
    note: 'Insights depend on available data and connected providers.',
    mobile: 'How fleet intelligence works',
  },
  fr: {
    label: 'Intelligence de flotte',
    title: 'Une vision plus claire pour chaque decision.',
    intro: "Rassemblez les informations de votre flotte et concentrez-vous sur l'essentiel.",
    steps: [
      ['Connectez votre flotte', 'Rassemblez les dossiers des vehicules, des conducteurs et de la repartition, ainsi que les donnees des fournisseurs connectes.'],
      ['Consultez les signaux', "Suivez l'etat de la flotte, la conformite, la maintenance et les alertes au meme endroit."],
      ['Interrogez Atonda', 'Posez des questions sur les vehicules, conducteurs, trajets et alertes disponibles dans votre espace.'],
      ['Decidez en contexte', "Utilisez les analyses assistees par l'IA pour definir vos priorites."],
    ],
    note: 'Les analyses dependent des donnees disponibles et des fournisseurs connectes.',
    mobile: "Comment fonctionne l'intelligence de flotte",
  },
  es: {
    label: 'Inteligencia de flota',
    title: 'Una vision mas clara para cada decision.',
    intro: 'Reuna la informacion de su flota y concentrese en lo que necesita atencion.',
    steps: [
      ['Conecte su flota', 'Reuna los registros de vehiculos, conductores y despacho, junto con los datos de proveedores conectados.'],
      ['Observe las senales', 'Consulte el estado de la flota, el cumplimiento, el mantenimiento y las alertas en un solo lugar.'],
      ['Pregunte a Atonda', 'Haga preguntas sobre los vehiculos, conductores, viajes y alertas disponibles en su espacio.'],
      ['Decida con contexto', 'Use informacion asistida por IA para priorizar su siguiente accion.'],
    ],
    note: 'La informacion depende de los datos disponibles y los proveedores conectados.',
    mobile: 'Como funciona la inteligencia de flota',
  },
}

function AuthIntelligenceContent({ copy }) {
  return (
    <>
      <span className="auth-intelligence-eyebrow">{copy.label}</span>
      <h2>{copy.title}</h2>
      <p className="auth-intelligence-intro">{copy.intro}</p>
      <ol className="auth-intelligence-steps">
        {copy.steps.map(([title, description], index) => (
          <li key={title}>
            <span className="auth-intelligence-number" aria-hidden="true">0{index + 1}</span>
            <div><h3>{title}</h3><p>{description}</p></div>
          </li>
        ))}
      </ol>
      <p className="auth-intelligence-note">{copy.note}</p>
    </>
  )
}

export function AuthPage({ title, subtitle, children, message, language = 'en', variant = 'login', showIntelligence = false, headingAction }) {
  const copy = getSiteCopy(language)
  const intelligenceCopy = AUTH_INTELLIGENCE_COPY[language] ?? AUTH_INTELLIGENCE_COPY.en
  const headerAction = variant === 'signup' ? copy.signIn : copy.createAnAccount
  const HeaderIcon = variant === 'signup' ? ArrowRightOnRectangleIcon : UserPlusIcon

  return (
    <div className="auth-page">
      <header className="auth-header">
        <Link to="/" className="inline-flex items-center" aria-label="AtondaFleet home">
          <AtondaWordmark className="text-[24px]" textClass="auth-wordmark-text" />
        </Link>
        <div className="auth-header-link">
          <span className="auth-header-prompt">{variant === 'signup' ? copy.alreadyHaveAccess : copy.newToAtonda}{' '}</span>
          <Link to={variant === 'signup' ? '/login' : '/signup'} aria-label={headerAction} title={headerAction}>
            <span className="auth-header-action-text">{headerAction}</span>
            <HeaderIcon className="auth-header-icon" aria-hidden="true" />
          </Link>
        </div>
      </header>
      <main className="auth-main">
        <div className={showIntelligence ? 'auth-login-layout' : 'auth-single-layout'}>
          <section className={`auth-card ${variant === 'signup' ? 'auth-card-signup' : ''}`} aria-labelledby="auth-title">
            <div className="auth-card-heading">
              <div>
                <div className="auth-heading-topline">
                  <span className="auth-eyebrow">{copy.authWorkspace}</span>
                  {headingAction}
                </div>
                <h1 id="auth-title">{title}</h1>
                <p>{subtitle}</p>
              </div>
            </div>
            <div className="auth-card-body">
              {children}
              {message && <p role="status" className="auth-message">{message}</p>}
            </div>
          </section>
          {showIntelligence && <>
            <aside className="auth-intelligence" aria-label={intelligenceCopy.label}>
              <AuthIntelligenceContent copy={intelligenceCopy} />
            </aside>
            <details className="auth-intelligence-mobile">
              <summary>{intelligenceCopy.mobile}</summary>
              <div className="auth-intelligence-mobile-content"><AuthIntelligenceContent copy={intelligenceCopy} /></div>
            </details>
          </>}
        </div>
      </main>
    </div>
  )
}

// ─── Root App ─────────────────────────────────────────────────────────────────
