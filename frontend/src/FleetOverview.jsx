import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowPathIcon,
  Bars3Icon,
  ChevronRightIcon,
  ExclamationTriangleIcon,
  InformationCircleIcon,
  MagnifyingGlassIcon,
  MapPinIcon,
  PlusIcon,
  ShieldCheckIcon,
  TruckIcon,
  VideoCameraIcon,
} from '@heroicons/react/24/outline'
import { AccountProfileControl, FleetPortalRail, LanguageControl } from './AppShellComponents'
import { useT } from './appContexts'

function initials(name) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('') || '—'
}

/* Tween the displayed speed when live data changes it, with a brief
   highlight flash. Instant for first value, nulls and reduced motion. */
function useAnimatedNumber(value) {
  const [display, setDisplay] = useState(value)
  const [flash, setFlash] = useState(false)
  const displayRef = useRef(value)
  const firstRef = useRef(true)

  useEffect(() => {
    if (firstRef.current) {
      firstRef.current = false
      displayRef.current = value
      setDisplay(value)
      return undefined
    }
    const from = displayRef.current
    if (value == null || from == null || value === from
      || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      displayRef.current = value
      setDisplay(value)
      return undefined
    }
    setFlash(true)
    const flashTimer = window.setTimeout(() => setFlash(false), 650)
    let frame
    const startedAt = performance.now()
    const duration = 550
    function step(now) {
      const progress = Math.min(1, (now - startedAt) / duration)
      const eased = 1 - Math.pow(1 - progress, 3)
      const next = Math.round(from + (value - from) * eased)
      displayRef.current = next
      setDisplay(next)
      if (progress < 1) frame = window.requestAnimationFrame(step)
    }
    frame = window.requestAnimationFrame(step)
    return () => {
      window.cancelAnimationFrame(frame)
      window.clearTimeout(flashTimer)
    }
  }, [value])

  return { display, flash }
}

function VehicleCard({ truck, driverName, selected, index, fleetMaxMph, onSelect }) {
  const moving = truck.speedKph > 0
  const stopped = truck.speedKph === 0
  const speedMph = truck.speedKph == null ? null : Math.round(truck.speedKph * 0.621371)
  const { display: displayMph, flash } = useAnimatedNumber(speedMph)
  const barPct = speedMph > 0 && fleetMaxMph > 0
    ? Math.max(8, Math.round((speedMph / fleetMaxMph) * 100))
    : 0
  const status = moving ? 'moving' : stopped ? 'stopped' : 'unknown'

  return (
    <button
      type="button"
      onClick={() => onSelect(truck.id)}
      aria-pressed={selected}
      data-status={status}
      data-selected={selected || undefined}
      style={{ animationDelay: `${Math.min(index, 12) * 35}ms` }}
      className={`fleet-vehicle-card group relative flex w-full items-center gap-2.5 overflow-hidden rounded-[18px] border text-left shadow-[0_1px_2px_rgba(5,36,36,0.05),0_4px_14px_rgba(5,36,36,0.04)] transition-[transform,box-shadow,border-color] duration-200 ease-out hover:-translate-y-0.5 hover:border-accent/45 hover:shadow-[0_10px_24px_rgba(5,36,36,0.12),0_2px_6px_rgba(5,36,36,0.06)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent active:scale-[0.99] sm:gap-3 ${selected ? 'border-accent/70 shadow-[0_10px_26px_rgba(255,75,43,0.16),0_2px_8px_rgba(255,75,43,0.10)] ring-1 ring-accent/35' : 'border-border'}`}
    >
      <span className="relative shrink-0" aria-hidden="true">
        <span className={`block rounded-full p-[2px] ${moving ? 'bg-[linear-gradient(135deg,#10B981,#0E7C6B)]' : stopped ? 'bg-[linear-gradient(135deg,#F59E0B,#D97706)]' : 'bg-[linear-gradient(135deg,#94A3B8,#64748B)]'}`}>
          <span className={`fleet-vehicle-avatar grid place-items-center rounded-full font-head text-[13px] font-bold ring-2 ring-card transition-transform duration-200 group-hover:scale-[1.04] ${moving ? 'bg-[linear-gradient(135deg,#052424,#0E7C6B)] text-white' : 'bg-band text-muted'}`}>
            {initials(driverName)}
          </span>
        </span>
        <span className="absolute -bottom-0.5 -right-0.5 grid h-3.5 w-3.5 place-items-center">
          {moving && <span className="fleet-status-ping absolute inset-0 rounded-full bg-emerald-400/60" />}
          <span className={`relative h-3 w-3 rounded-full border-2 border-card ${moving ? 'bg-emerald-500' : stopped ? 'bg-amber-500' : 'bg-slate-400'}`} />
        </span>
      </span>

      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold leading-snug tracking-tight text-ink">{driverName}</span>
        <span className="mt-0.5 flex min-w-0 items-center gap-1 text-[11px] text-muted">
          <TruckIcon className="h-3.5 w-3.5 shrink-0 opacity-70" aria-hidden="true" />
          <span className="shrink-0 font-semibold">{truck.license_plate}</span>
          <span className="truncate">· {truck.make} {truck.model}</span>
        </span>
        <span className={`mt-1.5 inline-flex max-w-full items-center gap-1.5 truncate rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 transition-colors duration-300 ${moving ? 'bg-emerald-500/10 text-emerald-500 ring-emerald-500/25' : stopped ? 'bg-amber-400/15 text-amber-500 ring-amber-400/35' : 'bg-slate-400/10 text-muted ring-slate-400/25'}`}>
          <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${moving ? 'bg-emerald-500' : stopped ? 'bg-amber-500' : 'bg-slate-400'}`} aria-hidden="true" />
          <span className="truncate">{truck.statusLabel}</span>
        </span>
      </span>

      <span className="shrink-0 text-right">
        <span className={`block font-head text-[22px] font-bold leading-none tabular-nums transition-[color,transform] duration-300 ${flash ? 'fleet-speed-flash' : 'text-ink'}`}>
          {displayMph == null ? '—' : displayMph}
        </span>
        <span className="mt-1 block text-[9px] font-bold uppercase tracking-[0.14em] text-muted">mph</span>
        <span className="mt-1.5 block h-1 w-12 overflow-hidden rounded-full bg-band ring-1 ring-border/60" aria-hidden="true">
          <span
            className={`fleet-speed-bar block h-full rounded-full ${moving ? 'bg-[linear-gradient(90deg,#0E7C6B,#10B981)]' : 'bg-amber-400/70'}`}
            style={{ width: `${barPct}%` }}
          />
        </span>
      </span>

      <span
        aria-hidden="true"
        className={`hidden h-6 w-6 shrink-0 place-items-center rounded-full transition-all duration-200 min-[380px]:grid ${selected ? 'bg-accent text-white shadow-[0_4px_10px_rgba(255,75,43,0.4)]' : '-translate-x-1 text-muted opacity-0 group-hover:translate-x-0 group-hover:bg-band group-hover:opacity-100'}`}
      >
        <ChevronRightIcon className="h-3.5 w-3.5" />
      </span>
    </button>
  )
}

export default function FleetOverview({
  token, navigate, handleLogout, currentPath, railCollapsed, setRailCollapsed,
  trucks, driverByTruckId, selectedTruckId, focusTruck, search, setSearch,
  statusFilter, setStatusFilter, mapElRef, mapError, resourceError, sampleFleet, refreshVehicles,
}) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [mobileNavMounted, setMobileNavMounted] = useState(false)
  const mobileNavTimerRef = useRef(null)
  const mobileNavButtonRef = useRef(null)

  function openMobileNav() {
    window.clearTimeout(mobileNavTimerRef.current)
    setMobileNavMounted(true)
    // Next frame so the drawer/backdrop transition from their closed state.
    window.requestAnimationFrame(() => window.requestAnimationFrame(() => setMobileNavOpen(true)))
  }

  function closeMobileNav({ restoreFocus = false } = {}) {
    setMobileNavOpen(false)
    window.clearTimeout(mobileNavTimerRef.current)
    mobileNavTimerRef.current = window.setTimeout(() => setMobileNavMounted(false), 360)
    if (restoreFocus) mobileNavButtonRef.current?.focus()
  }

  useEffect(() => () => window.clearTimeout(mobileNavTimerRef.current), [])

  // Mobile drawer: Escape to close, body scroll lock, auto-close at desktop.
  useEffect(() => {
    if (!mobileNavMounted) return undefined
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    function handleKeyDown(event) {
      if (event.key === 'Escape') closeMobileNav({ restoreFocus: true })
    }
    const desktopQuery = window.matchMedia('(min-width: 768px)')
    function handleBreakpoint(event) {
      if (event.matches) closeMobileNav()
    }
    document.addEventListener('keydown', handleKeyDown)
    desktopQuery.addEventListener('change', handleBreakpoint)
    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', handleKeyDown)
      desktopQuery.removeEventListener('change', handleBreakpoint)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mobileNavMounted])
  const [refreshing, setRefreshing] = useState(false)
  const t = useT()
  const selectedTruck = trucks.find((truck) => truck.id === selectedTruckId)

  const stats = useMemo(() => ({
    total: trucks.length,
    moving: trucks.filter((truck) => truck.speedKph > 0).length,
    stopped: trucks.filter((truck) => truck.speedKph === 0).length,
  }), [trucks])

  /* Speed bars scale to the fastest vehicle currently in the list. */
  const fleetMaxMph = useMemo(() => trucks.reduce(
    (max, truck) => (truck.speedKph == null ? max : Math.max(max, Math.round(truck.speedKph * 0.621371))),
    0,
  ), [trucks])

  /* Top/bottom fade hints, shown only while more list is scrollable. */
  const listRef = useRef(null)
  const [listFade, setListFade] = useState({ top: false, bottom: false })
  const updateListFade = useCallback(() => {
    const el = listRef.current
    if (!el) return
    const top = el.scrollTop > 4
    const bottom = el.scrollTop + el.clientHeight < el.scrollHeight - 4
    setListFade((prev) => (prev.top === top && prev.bottom === bottom ? prev : { top, bottom }))
  }, [])

  useEffect(() => {
    const frame = window.requestAnimationFrame(updateListFade)
    window.addEventListener('resize', updateListFade)
    return () => {
      window.cancelAnimationFrame(frame)
      window.removeEventListener('resize', updateListFade)
    }
  }, [updateListFade, trucks.length, statusFilter, search])

  function navigateFromRail(path) {
    closeMobileNav()
    navigate(path)
  }

  function openPage(path) {
    navigate(token ? path : '/login')
  }

  function handleRefresh() {
    if (!token || refreshing) return
    setRefreshing(true)
    refreshVehicles()
    window.setTimeout(() => setRefreshing(false), 800)
  }

  const rail = (
    <FleetPortalRail
      mobileDrawer={false}
      onMobileClose={() => closeMobileNav({ restoreFocus: true })}
      railCollapsed={railCollapsed}
      setRailCollapsed={setRailCollapsed}
      currentPath={currentPath}
      navigate={navigateFromRail}
      handleLogout={handleLogout}
    />
  )

  const tabs = [
    { label: 'Live', current: true, count: stats.moving },
    { label: 'History', path: '/history' },
    { label: 'Vehicles', path: '/vehicles', count: stats.total },
    { label: 'Drivers', path: '/drivers', count: driverByTruckId.size },
    { label: 'Routes', path: '/routes' },
  ]

  return (
    <div className="fleet-overview-shell fixed inset-0 flex h-dvh max-h-dvh min-h-0 w-full overflow-hidden bg-portal font-body text-ink">
      <div className="hidden h-full shrink-0 md:block">{rail}</div>
      {mobileNavMounted && (
        <div className="fixed inset-0 z-[11000] flex md:hidden" role="dialog" aria-modal="true" aria-label="Fleet navigation">
          <div className={`fleet-mobile-drawer h-full shrink-0 ${mobileNavOpen ? 'translate-x-0' : '-translate-x-full'}`}>{rail}</div>
          <button
            type="button"
            tabIndex={mobileNavOpen ? 0 : -1}
            className={`fleet-mobile-backdrop min-w-0 flex-1 cursor-pointer bg-black/55 backdrop-blur-sm hover:brightness-100 ${mobileNavOpen ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
            aria-label="Close navigation"
            onClick={() => closeMobileNav({ restoreFocus: true })}
          />
        </div>
      )}

      <main className="flex min-h-0 min-w-0 flex-1 flex-col">
        {/* ---------- Header: one aligned block ----------
            Alignment rules: px-4 / sm:px-5 everywhere (header rows, alerts,
            list and map share the same left/right edges); every control in
            row 1 and row 2 is h-10 with rounded-xl; 8px vertical rhythm. */}
        <header className="relative z-10 shrink-0 border-b border-border bg-card/95 shadow-[0_10px_30px_rgba(5,36,36,0.06)] backdrop-blur-xl after:pointer-events-none after:absolute after:inset-x-0 after:bottom-0 after:h-px after:bg-[linear-gradient(90deg,#FF4B2B,#E39A12,#0E7C6B,transparent)] after:opacity-70">
          {/* Row 1 — title left, actions + language/profile right */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 pb-3 pt-3.5 sm:px-5">
            <div className="flex min-w-0 flex-1 items-center gap-3 sm:flex-none">
              <button
                type="button"
                ref={mobileNavButtonRef}
                className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-border bg-card text-ink shadow-sm transition hover:border-accent/50 hover:text-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent active:scale-95 md:hidden"
                aria-label="Open navigation"
                aria-expanded={mobileNavOpen}
                onClick={openMobileNav}
              >
                <Bars3Icon className="h-5 w-5" aria-hidden="true" />
              </button>
              <span className="hidden h-12 w-12 shrink-0 place-items-center rounded-2xl bg-[linear-gradient(135deg,#052424,#0E7C6B)] text-white shadow-[0_8px_20px_rgba(5,36,36,0.25)] ring-1 ring-white/20 sm:grid" aria-hidden="true">
                <TruckIcon className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="hidden text-[10px] font-bold uppercase leading-4 tracking-[0.16em] text-muted md:block">Operations <span className="mx-1 text-accent" aria-hidden="true">/</span> Live map</p>
                <div className="flex min-w-0 items-center gap-2.5">
                  <h1 className="truncate font-head text-xl font-semibold leading-7 tracking-tight sm:text-[22px]">Fleet View</h1>
                  <span className={`inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-[11px] font-semibold leading-none ring-1 ${sampleFleet ? 'bg-amber-400/15 text-amber-500 ring-amber-400/40' : 'bg-emerald-500/10 text-emerald-500 ring-emerald-500/30'}`}>
                    <span className={`h-1.5 w-1.5 rounded-full ${sampleFleet ? 'bg-amber-500' : 'bg-emerald-500'}`} aria-hidden="true" />
                    {sampleFleet ? 'Sample fleet' : 'All vehicles'}
                  </span>
                </div>
                <p className="hidden truncate text-xs leading-4 text-muted sm:block">Live positions, status and speed across your operation.</p>
              </div>
            </div>

            <div className="ml-auto flex items-center gap-2">
              <button
                type="button"
                title={t('Fleet Compliance')}
                aria-label={t('Fleet Compliance')}
                onClick={() => openPage('/compliance')}
                className="group relative inline-flex h-10 w-10 items-center justify-center gap-1.5 overflow-hidden rounded-xl bg-[linear-gradient(135deg,#FF4B2B,#E83A1E)] text-[13px] font-semibold text-white shadow-[0_6px_16px_rgba(255,75,43,0.35)] transition hover:-translate-y-px hover:shadow-[0_8px_22px_rgba(255,75,43,0.45)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent active:scale-[0.98] sm:w-auto sm:px-3.5"
              >
                <ShieldCheckIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">{t('Fleet Compliance')}</span>
                <span className="pointer-events-none absolute inset-0 -translate-x-full bg-[linear-gradient(105deg,transparent_40%,rgba(255,255,255,0.35)_50%,transparent_60%)] transition-transform duration-700 group-hover:translate-x-full" aria-hidden="true" />
              </button>
              <button type="button" title="Route planner" aria-label="Route planner" onClick={() => navigate('/route-planner')} className="inline-flex h-10 w-10 items-center justify-center gap-1.5 rounded-xl border border-border bg-card text-[13px] font-semibold shadow-sm transition hover:-translate-y-px hover:border-accent/60 hover:text-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent active:scale-[0.98] xl:w-auto xl:px-3.5">
                <MapPinIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="hidden xl:inline">Route planner</span>
              </button>
              <button type="button" title="Add vehicle" aria-label="Add vehicle" onClick={() => openPage('/vehicles')} className="inline-flex h-10 w-10 items-center justify-center gap-1 rounded-xl border border-border bg-card text-[13px] font-semibold shadow-sm transition hover:-translate-y-px hover:border-accent/60 hover:text-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent active:scale-[0.98] xl:w-auto xl:px-3.5">
                <PlusIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="hidden xl:inline">Add vehicle</span>
              </button>
              <span className="mx-1 hidden h-6 w-px bg-border sm:block" aria-hidden="true" />
              <LanguageControl />
              {token && <AccountProfileControl />}
            </div>
          </div>

          {/* Row 2 — tabs left, toolbar right, same h-10 rhythm */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border/70 px-4 py-2.5 sm:px-5">
            <nav className="max-w-full overflow-x-auto" aria-label="Fleet view">
              <div className="inline-flex h-10 shrink-0 items-center gap-1 rounded-full border border-border bg-band p-1">
                {tabs.map((tab) => tab.current ? (
                  <span key={tab.label} aria-current="page" className="inline-flex h-8 items-center gap-1.5 rounded-full bg-card px-3.5 text-xs font-semibold text-accent shadow-sm ring-1 ring-border">
                    <span className="relative flex h-2 w-2" aria-hidden="true">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-70" />
                      <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
                    </span>
                    {tab.label}
                    {tab.count != null && <span className="rounded-full bg-emerald-500/10 px-1.5 py-px text-[10px] font-bold tabular-nums text-emerald-600 ring-1 ring-emerald-500/25">{tab.count}</span>}
                  </span>
                ) : (
                  <button
                    key={tab.label}
                    type="button"
                    className="inline-flex h-8 items-center rounded-full px-3.5 text-xs font-medium text-muted transition hover:bg-card hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent active:scale-[0.98]"
                    onClick={() => openPage(tab.path)}
                  >
                    {tab.label}
                    {tab.count != null && <span className="ml-1.5 rounded-full bg-band px-1.5 py-px text-[10px] font-bold tabular-nums text-muted ring-1 ring-border">{tab.count}</span>}
                  </button>
                ))}
              </div>
            </nav>

            <div className="ml-auto flex min-w-0 flex-1 flex-wrap items-center justify-end gap-2 min-[1280px]:flex-none">
              <label className="relative min-w-[170px] flex-1 min-[1280px]:w-[280px] min-[1280px]:flex-none min-[1600px]:w-[320px]">
                <span className="sr-only">Search fleet vehicles</span>
                <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search vehicles, drivers, plates…"
                  className="h-10 w-full rounded-xl border border-border bg-portal py-2 pl-9 pr-3 text-base text-ink shadow-inner outline-none transition placeholder:text-muted focus:border-accent focus:bg-card focus:ring-4 focus:ring-accent/15 sm:text-[13px]"
                />
              </label>
              <label className="sr-only" htmlFor="fleet-status">Vehicle status</label>
              <select
                id="fleet-status"
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value)}
                className="h-10 cursor-pointer rounded-xl border border-border bg-portal px-3 py-2 text-base text-ink outline-none transition hover:border-accent/60 focus:border-accent focus:ring-4 focus:ring-accent/15 sm:text-[13px]"
              >
                <option value="all">All status</option>
                <option value="moving">Moving</option>
                <option value="stopped">Stopped</option>
              </select>
              <button
                type="button"
                disabled={!token}
                onClick={handleRefresh}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-border bg-card px-3.5 text-xs font-semibold shadow-sm transition hover:border-accent/60 hover:text-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <ArrowPathIcon className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
                Refresh
              </button>
              <div className="flex h-10 items-center gap-1.5 text-[11px] font-semibold" aria-label="Fleet summary">
                <span className="inline-flex h-7 items-center gap-1.5 rounded-full bg-band px-2.5 text-ink ring-1 ring-border">
                  <TruckIcon className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
                  {stats.total} {stats.total === 1 ? 'vehicle' : 'vehicles'}
                </span>
                <span className="hidden h-7 items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 text-emerald-500 ring-1 ring-emerald-500/25 lg:inline-flex">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                  {stats.moving} on route
                </span>
                <span className="hidden h-7 items-center gap-1.5 rounded-full bg-amber-400/15 px-2.5 text-amber-500 ring-1 ring-amber-400/35 lg:inline-flex">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden="true" />
                  {stats.stopped} stopped
                </span>
              </div>
            </div>
          </div>
        </header>

        {/* ---------- Alerts ---------- */}
        {resourceError ? (
          <div className="mx-4 mt-3 flex shrink-0 items-start gap-3 rounded-2xl border border-red-500/30 bg-red-500/[0.07] px-4 py-3 sm:mx-5" role="alert">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-red-500/15 text-red-500">
              <ExclamationTriangleIcon className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-semibold text-ink">Vehicles unavailable</p>
              <p className="mt-0.5 text-xs leading-relaxed text-muted">
                {resourceError}
                {sampleFleet && ' Showing the sample fleet so you can keep exploring.'}
              </p>
            </div>
            <button
              type="button"
              disabled={!token}
              onClick={handleRefresh}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-red-500/40 bg-card px-3 py-1.5 text-xs font-semibold text-red-500 transition hover:-translate-y-px hover:bg-red-500 hover:text-white hover:shadow-[0_8px_20px_rgba(239,68,68,0.35)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <ArrowPathIcon className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
              Retry
            </button>
          </div>
        ) : sampleFleet && (
          <div className="mx-4 mt-3 flex shrink-0 items-center gap-2.5 rounded-2xl border border-sky-500/25 bg-sky-500/[0.07] px-4 py-2.5 sm:mx-5">
            <InformationCircleIcon className="h-5 w-5 shrink-0 text-sky-500" aria-hidden="true" />
            <p className="text-xs leading-relaxed text-muted">
              <span className="font-semibold text-ink">Sample fleet</span> shown because no tracked vehicles are available yet.
            </p>
          </div>
        )}

        {/* ---------- List + map ---------- */}
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:grid lg:grid-cols-[340px_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)] xl:grid-cols-[372px_minmax(0,1fr)]">
          {/* Map first on mobile, right column on desktop */}
          <section aria-label="Fleet map" className="order-first h-[42dvh] min-h-[280px] shrink-0 p-4 pb-0 sm:p-5 sm:pb-0 lg:order-last lg:h-full lg:min-h-0 lg:p-5 lg:pl-0">
            <div className="relative h-full min-h-0 overflow-hidden rounded-2xl border border-border bg-band shadow-[0_10px_30px_rgba(5,36,36,0.10)] ring-1 ring-black/[0.03]">
              <div ref={mapElRef} className="fleet-portal-map fleet-overview-map absolute inset-0" />
              <div className="pointer-events-none absolute bottom-3 left-3 z-[500] flex items-center gap-3 rounded-full border border-border bg-card/92 px-3 py-1.5 text-[11px] font-semibold text-ink shadow-lg backdrop-blur">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#FF4B2B] ring-2 ring-white" aria-hidden="true" />
                  On route · {stats.moving}
                </span>
                <span className="h-3 w-px bg-border" aria-hidden="true" />
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-amber-500 ring-2 ring-white" aria-hidden="true" />
                  Stopped · {stats.stopped}
                </span>
              </div>
              {selectedTruck && (
                <div className="pointer-events-none absolute left-3 top-3 z-[500] max-w-[calc(100%-6rem)] truncate rounded-full border border-border bg-card/92 px-3 py-1.5 text-[11px] font-semibold text-ink shadow-lg backdrop-blur">
                  {selectedTruck.license_plate} · {selectedTruck.statusLabel}
                </div>
              )}
              {mapError && (
                <p role="alert" className="absolute bottom-14 left-3 z-[500] max-w-sm rounded-xl border border-red-500/30 bg-card p-3 text-xs text-ink shadow-float">
                  Map unavailable: {mapError}
                </p>
              )}
            </div>
          </section>

          <section aria-label="Fleet vehicles" className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden lg:h-full">
            {selectedTruck && (
              <div className="mx-4 mt-4 flex shrink-0 items-center justify-between gap-2 rounded-xl border border-accent/30 bg-accent/[0.06] px-3.5 py-2.5 sm:mx-5 lg:mr-4">
                <span className="min-w-0 truncate text-xs">
                  <span className="font-semibold text-ink">{selectedTruck.license_plate}</span>
                  <span className="text-muted"> · {selectedTruck.make} {selectedTruck.model}</span>
                </span>
                <button
                  type="button"
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-accent px-2.5 py-1.5 text-[11px] font-semibold text-white shadow-sm transition hover:-translate-y-px hover:bg-[#d83c21] hover:shadow-[0_8px_20px_rgba(255,75,43,0.35)] active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  onClick={() => token ? navigate('/fleet-manager', { state: { truckId: selectedTruck.id, view: 'cameras' } }) : navigate('/login')}
                >
                  <VideoCameraIcon className="h-3.5 w-3.5" aria-hidden="true" />
                  View cameras
                </button>
              </div>
            )}
            <div className="relative min-h-0 flex-1">
              {refreshing && (
                <span className="pointer-events-none absolute inset-x-4 top-1.5 z-10 h-[3px] overflow-hidden rounded-full bg-accent/15" aria-hidden="true">
                  <span className="fleet-list-progress block h-full w-1/3 rounded-full bg-[linear-gradient(90deg,#FF4B2B,#E39A12,#0E7C6B)]" />
                </span>
              )}
              <div
                key={statusFilter}
                ref={listRef}
                onScroll={updateListFade}
                className="fleet-manager-scroll fleet-vehicle-list h-full min-h-0 space-y-2.5 overflow-y-auto overscroll-contain p-4 sm:p-5 lg:pr-4"
              >
                {trucks.length === 0 ? (
                  <div className="fleet-vehicle-card grid place-items-center rounded-[18px] border border-dashed border-border-strong bg-card px-4 py-12 text-center">
                    <span className="grid h-12 w-12 place-items-center rounded-2xl bg-band text-muted">
                      <TruckIcon className="h-6 w-6" aria-hidden="true" />
                    </span>
                    <p className="mt-3 text-sm font-semibold text-ink">No vehicles match your search</p>
                    <p className="mt-1 max-w-[26ch] text-xs leading-relaxed text-muted">Try a different driver, plate or status filter.</p>
                  </div>
                ) : trucks.map((truck, index) => (
                  <VehicleCard
                    key={truck.id}
                    truck={truck}
                    driverName={driverByTruckId.get(truck.id)?.full_name ?? truck.eld?.driver_name ?? 'Unassigned driver'}
                    selected={selectedTruckId === truck.id}
                    index={index}
                    fleetMaxMph={fleetMaxMph}
                    onSelect={focusTruck}
                  />
                ))}
              </div>
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute inset-x-0 top-0 h-7 bg-[linear-gradient(180deg,var(--color-portal),transparent)] transition-opacity duration-300 ${listFade.top ? 'opacity-100' : 'opacity-0'}`}
              />
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute inset-x-0 bottom-0 h-9 bg-[linear-gradient(0deg,var(--color-portal),transparent)] transition-opacity duration-300 ${listFade.bottom ? 'opacity-100' : 'opacity-0'}`}
              />
            </div>
          </section>
        </div>
      </main>
    </div>
  )
}
