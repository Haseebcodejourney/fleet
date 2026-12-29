import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { RESOURCE_CONFIG, apiRequest, formatDaysUntilExpiry, humanizeLicenseStatus } from './appShared'
import { useT } from './appContexts'
import { FleetPortalRail } from './AppShellComponents'
import { RailItemIcon } from './AppIcons'
import DriverAccess from './DriverAccess'
import ReceiptHistory from './ReceiptHistory'
import DriverRecords from './DriverRecords'
import DriverActivity from './DriverActivity'
import { AssignmentNotifications } from './AssignmentNotifications'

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

function driverInitials(name) {
  return (name ?? '?').trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('') || '?'
}

const LICENSE_META = {
  valid: { color: '#33d17a', pill: 'bg-green/15 text-green ring-1 ring-inset ring-green/25', avatar: 'from-emerald-500/35 to-teal-700/35 text-emerald-300' },
  expiring_soon: { color: '#e39a12', pill: 'bg-accent-hot/15 text-accent-hot ring-1 ring-inset ring-accent-hot/25', avatar: 'from-amber-500/35 to-orange-700/35 text-amber-300' },
  expired: { color: '#f87171', pill: 'bg-red-500/15 text-red-400 ring-1 ring-inset ring-red-400/25', avatar: 'from-red-500/35 to-rose-800/35 text-red-300' },
}
function licenseMeta(status) { return LICENSE_META[status] ?? LICENSE_META.valid }

function ComplianceDonut({ pct }) {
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

export function DriversPage({ token, resources, refreshAllResources, handleLogout, fetchResource }) {
  const emptyDriverForm = {
    full_name: '',
    email: '',
    phone: '',
    license_number: '',
    license_class: 'C',
    license_state: 'NJ',
    license_issue_date: '',
    license_expiry: '',
    date_of_birth: '',
    address: '',
    emergency_contact_name: '',
    emergency_contact_phone: '',
    notes: '',
    assigned_truck_id: '',
  }

  const location = useLocation()
  const navigate = useNavigate()
  const [railCollapsed, setRailCollapsed] = useState(false)
  const [queryText, setQueryText] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [message, setMessage] = useState('')
  const [createdDriverId, setCreatedDriverId] = useState(null)
  const [saving, setSaving] = useState(false)
  const [toolbarBusy, setToolbarBusy] = useState(false)
  const [assignmentSavingId, setAssignmentSavingId] = useState(null)
  const [assignmentMessage, setAssignmentMessage] = useState('')
  const [driverForm, setDriverForm] = useState(emptyDriverForm)
  const [showAddForm, setShowAddForm] = useState(false)

  const truckResource = RESOURCE_CONFIG.find((r) => r.key === 'trucks')
  const driverResource = RESOURCE_CONFIG.find((r) => r.key === 'drivers')
  const trucks = resources.trucks?.items ?? []
  const drivers = resources.drivers?.items ?? []

  const t = useT()

  useEffect(() => {
    if (!token || !truckResource || !driverResource) return
    fetchResource(truckResource)
    fetchResource(driverResource)
  }, [token, truckResource, driverResource, fetchResource])

  async function handleCreateDriver(e) {
    e.preventDefault()
    if (!token) return
    setSaving(true)
    setMessage('')
    setCreatedDriverId(null)
    try {
      const selectedTruckId = driverForm.assigned_truck_id ? Number(driverForm.assigned_truck_id) : null
      if (selectedTruckId !== null && occupiedTruckIds.has(selectedTruckId)) {
        throw new Error(t('Selected truck is already occupied. Choose an unoccupied truck.'))
      }

      const payload = {
        ...driverForm,
        assigned_truck_id: selectedTruckId,
        license_issue_date: driverForm.license_issue_date || null,
        date_of_birth: driverForm.date_of_birth || null,
        notes: driverForm.notes || null,
        address: driverForm.address || null,
        emergency_contact_name: driverForm.emergency_contact_name || null,
        emergency_contact_phone: driverForm.emergency_contact_phone || null,
      }
      const createdDriver = await apiRequest('/drivers/', { method: 'POST', token, body: payload })
      setCreatedDriverId(createdDriver.id)
      setDriverForm(emptyDriverForm)
      setShowAddForm(false)

      if (selectedTruckId !== null) {
        try {
          await apiRequest(`/trucks/${selectedTruckId}`, {
            method: 'PATCH',
            token,
            body: { status: 'on_trip' },
          })
        } catch (err) {
          setMessage(`Driver created, but the truck status could not be updated: ${err.message}`)
          if (driverResource) await fetchResource(driverResource)
          if (truckResource) await fetchResource(truckResource)
          return
        }
      }

      setMessage(t('Driver saved successfully. Open the driver profile to create dashboard access.'))
      if (driverResource) await fetchResource(driverResource)
      if (truckResource) await fetchResource(truckResource)
    } catch (err) {
      setMessage(err.message)
    } finally {
      setSaving(false)
    }
  }

  async function assignDriverToTruck(driverId, truckId) {
    if (!token || !driverResource) return
    const normalizedTruckId = truckId ? Number(truckId) : null
    if (normalizedTruckId !== null && !trucks.some((truck) => truck.id === normalizedTruckId)) {
      setAssignmentMessage(t('Selected truck is unavailable in your account. Refresh trucks and try again.'))
      return
    }

    setAssignmentSavingId(driverId)
    setMessage('')
    setAssignmentMessage('')
    try {
      const targetDriver = drivers.find((driver) => Number(driver.id) === Number(driverId))
      const previousTruckId = targetDriver?.assigned_truck_id ?? null

      if (normalizedTruckId !== null) {
        const occupiedByOthers = drivers.some((driver) => Number(driver.id) !== Number(driverId) && Number(driver.assigned_truck_id) === normalizedTruckId)
        if (occupiedByOthers) {
          throw new Error(t('Selected truck is already occupied by another driver.'))
        }
      }

      await apiRequest(`/drivers/${driverId}`, {
        method: 'PATCH',
        token,
        body: {
          assigned_truck_id: normalizedTruckId,
        },
      })

      if (normalizedTruckId !== null) {
        await apiRequest(`/trucks/${normalizedTruckId}`, {
          method: 'PATCH',
          token,
          body: { status: 'on_trip' },
        })
      }

      if (previousTruckId !== null && Number(previousTruckId) !== normalizedTruckId) {
        const previousStillOccupied = drivers.some((driver) => Number(driver.id) !== Number(driverId) && Number(driver.assigned_truck_id) === Number(previousTruckId))
        if (!previousStillOccupied) {
          await apiRequest(`/trucks/${previousTruckId}`, {
            method: 'PATCH',
            token,
            body: { status: 'available' },
          })
        }
      }

      await fetchResource(driverResource)
      if (truckResource) {
        await fetchResource(truckResource)
      }
      setAssignmentMessage(t('Driver assignment updated.'))
    } catch (err) {
      setAssignmentMessage(err.message)
    } finally {
      setAssignmentSavingId(null)
    }
  }

  async function runToolbarAction(action) {
    if (toolbarBusy) return
    setToolbarBusy(true)
    setMessage('')
    try {
      await action()
    } finally {
      setToolbarBusy(false)
    }
  }

  const expiredCount = drivers.filter((d) => d.license_status === 'expired').length
  const expiringSoonCount = drivers.filter((d) => d.license_status === 'expiring_soon').length

  const criticalLicenseAlerts = useMemo(() => {
    return drivers
      .filter((driver) => Number.isFinite(driver.license_days_until_expiry) && driver.license_days_until_expiry <= 30)
      .sort((a, b) => a.license_days_until_expiry - b.license_days_until_expiry)
  }, [drivers])

  const filteredDrivers = useMemo(() => {
    const q = queryText.trim().toLowerCase()
    return drivers.filter((driver) => {
      const statusMatch = statusFilter === 'all' || driver.license_status === statusFilter
      const textMatch = !q
        || `${driver.full_name} ${driver.email} ${driver.phone} ${driver.license_number} ${driver.assigned_truck_label ?? ''}`.toLowerCase().includes(q)
      return statusMatch && textMatch
    })
  }, [drivers, queryText, statusFilter])

  const occupiedTruckIds = useMemo(() => {
    const ids = new Set()
    drivers.forEach((driver) => {
      if (driver.assigned_truck_id !== null && driver.assigned_truck_id !== undefined) {
        ids.add(Number(driver.assigned_truck_id))
      }
    })
    return ids
  }, [drivers])

  const unoccupiedTrucks = useMemo(() => {
    return trucks.filter((truck) => !occupiedTruckIds.has(Number(truck.id)))
  }, [trucks, occupiedTruckIds])

  const validCount = drivers.filter((d) => d.license_status === 'valid').length
  const unassignedCount = drivers.filter((d) => d.assigned_truck_id === null || d.assigned_truck_id === undefined).length
  const assignedCount = drivers.length - unassignedCount
  const compliancePct = drivers.length ? (validCount / drivers.length) * 100 : 0
  const shareOfTotal = (n) => (drivers.length ? Math.round((n / drivers.length) * 100) : 0)
  const filterOptions = [
    { id: 'all', label: 'All', count: drivers.length },
    { id: 'valid', label: 'Valid', count: validCount },
    { id: 'expiring_soon', label: 'Expiring', count: expiringSoonCount },
    { id: 'expired', label: 'Expired', count: expiredCount },
  ]
  const filterIndex = Math.max(0, filterOptions.findIndex((f) => f.id === statusFilter))

  useEffect(() => {
    if (!showAddForm) return undefined
    const onKey = (e) => { if (e.key === 'Escape' && !saving) setShowAddForm(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [showAddForm, saving])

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
        <header className="drivers-page-header fm-topbar z-10 shrink-0 border-b border-border px-4 py-3 pr-[7.5rem] sm:px-6 sm:pr-[8rem] xl:px-8 xl:pr-[8rem]">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex min-w-0 items-center gap-3">
              <span className="fm-logo-tile grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-white"><RailItemIcon itemKey="drivers" /></span>
              <div className="min-w-0">
                <p className="font-head text-[10px] font-bold uppercase tracking-[0.16em] text-muted">{t('Operations')} <span className="text-accent">/</span> {t('People')}</p>
                <h1 className="flex items-center gap-2 font-head text-[20px] font-semibold leading-tight tracking-[-0.01em] text-ink">
                  {t('Drivers')}
                  <span className="rounded-full border border-accent/25 bg-accent/10 px-2.5 py-0.5 font-head text-[11px] font-bold tabular-nums text-accent">{drivers.length}</span>
                </h1>
                <p className="hidden truncate text-[12px] text-muted lg:block">{t('Manage profiles, license compliance, and truck assignments across the fleet.')}</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="drv-bell">
              <AssignmentNotifications
                token={token}
                trucks={trucks}
                drivers={drivers}
                fetchResources={async () => {
                  if (truckResource) await fetchResource(truckResource)
                  if (driverResource) await fetchResource(driverResource)
                }}
              />
              </span>
              <button
                type="button"
                className="h-10 rounded-xl border border-border bg-card px-3.5 font-head text-xs font-semibold text-ink transition hover:-translate-y-px hover:border-border-strong focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-45"
                onClick={() => runToolbarAction(async () => {
                  if (driverResource) await fetchResource(driverResource)
                })}
                disabled={!token || !driverResource || toolbarBusy}
              >
                {t(toolbarBusy ? 'Working…' : 'Refresh')}
              </button>
              <button
                type="button"
                className="h-10 rounded-xl border border-border bg-card px-3.5 font-head text-xs font-semibold text-ink transition hover:-translate-y-px hover:border-border-strong focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-45"
                onClick={() => runToolbarAction(refreshAllResources)}
                disabled={!token || toolbarBusy}
              >
                {t(toolbarBusy ? 'Syncing…' : 'Sync all')}
              </button>
              <button
                type="button"
                className="h-10 rounded-xl bg-gradient-to-br from-[#ff6a4d] to-[#ff4b2b] px-4 font-head text-xs font-bold text-white shadow-[0_10px_24px_rgba(255,75,43,0.3)] transition hover:-translate-y-px hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent active:translate-y-0"
                onClick={() => { setMessage(''); setShowAddForm(true) }}
              >
                + {t('Add driver')}
              </button>
            </div>
          </div>
        </header>

        <div className="fleet-manager-scroll min-h-0 flex-none px-4 py-4 sm:px-6 md:flex-1 md:overflow-y-auto md:overscroll-contain lg:py-5 xl:px-8" tabIndex={0} aria-label={t('Drivers')}>
          <div className="mx-auto flex w-full max-w-[1680px] flex-col gap-4 pb-8">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-[repeat(4,minmax(0,1fr))_minmax(280px,1.25fr)]">
              {[
                { label: 'Total drivers', value: drivers.length, color: '#38bdf8', share: drivers.length ? 100 : 0, sub: t('{n} assigned to a truck', { n: assignedCount }), icon: 'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75' },
                { label: 'Valid licenses', value: validCount, color: '#33d17a', share: shareOfTotal(validCount), sub: t('{n}% of all drivers', { n: shareOfTotal(validCount) }), icon: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10zM9 12l2 2 4-4' },
                { label: 'Expiring soon', value: expiringSoonCount, color: '#e39a12', share: shareOfTotal(expiringSoonCount), sub: t('Renew before they lapse'), icon: 'M12 8v4l3 3M12 22a10 10 0 1 1 0-20 10 10 0 0 1 0 20z' },
                { label: 'Expired / unassigned', value: null, color: '#f87171', share: shareOfTotal(expiredCount), sub: t('Needs attention first'), icon: 'M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0zM12 9v4M12 17h.01' },
              ].map((stat, i) => (
                <article key={stat.label} className="fm-card fm-stat px-5 py-4" style={{ '--fm-delay': `${i * 60}ms` }}>
                  <div className="flex items-center justify-between gap-2">
                    <p className="flex items-center gap-2 text-[13px] font-medium text-muted"><span className="h-2 w-2 rounded-full" style={{ backgroundColor: stat.color }} />{t(stat.label)}</p>
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl" style={{ backgroundColor: `${stat.color}1f`, color: stat.color }}>
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-[18px] w-[18px]" aria-hidden="true"><path d={stat.icon} /></svg>
                    </span>
                  </div>
                  <p className="mt-2 font-head text-[32px] font-semibold leading-none tracking-[-0.03em] tabular-nums text-ink">
                    {stat.value === null
                      ? <><AnimatedNumber value={expiredCount} /><span className="mx-1 text-muted">/</span><AnimatedNumber value={unassignedCount} /></>
                      : <AnimatedNumber value={stat.value} />}
                  </p>
                  <div className="fm-bar mt-3" aria-hidden="true"><span style={{ width: `${stat.share}%`, background: `linear-gradient(90deg, ${stat.color}, ${stat.color}99)` }} /></div>
                  <p className="mt-2 text-xs text-muted">{stat.sub}</p>
                </article>
              ))}
              <article className="fm-card fm-stat flex items-center gap-4 px-5 py-4 sm:col-span-2 xl:col-span-1" style={{ '--fm-delay': '240ms' }} aria-label={t('License compliance')}>
                <ComplianceDonut pct={compliancePct} />
                <div className="min-w-0">
                  <p className="font-head text-sm font-semibold text-ink">{t('License compliance')}</p>
                  <p className="mt-0.5 text-xs text-muted">{drivers.length ? t('{valid} of {total} licenses valid', { valid: validCount, total: drivers.length }) : t('No drivers yet')}</p>
                  <ul className="mt-2.5 space-y-1 text-xs text-muted">
                    <li className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-green" />{t('Valid')} · <span className="tabular-nums text-ink">{validCount}</span></li>
                    <li className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-accent-hot" />{t('Expiring')} · <span className="tabular-nums text-ink">{expiringSoonCount}</span></li>
                    <li className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-red-400" />{t('Expired')} · <span className="tabular-nums text-ink">{expiredCount}</span></li>
                  </ul>
                </div>
              </article>
            </div>

            {message && !showAddForm && (
              <div role="status" className="fm-rise flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-green/30 bg-green/10 px-4 py-3 text-sm text-green">
                <span>{message}</span>
                {createdDriverId && <button type="button" className="font-semibold underline" onClick={() => navigate(`/drivers/${createdDriverId}`)}>{t('Set up driver login')}</button>}
              </div>
            )}

            <div className="fm-driver-activity drv-activity"><DriverActivity token={token} /></div>

            {criticalLicenseAlerts.length > 0 && (
              <section className="fm-card overflow-hidden !border-accent-hot/30" aria-live="polite">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-accent-hot/20 px-4 py-3">
                  <h2 className="font-head text-sm font-semibold text-ink">{t('License alerts')}</h2>
                  <span className="rounded-full bg-accent-hot/15 px-2.5 py-0.5 font-head text-[10px] font-bold uppercase tracking-wide text-accent-hot">
                    {t('{n} due within 30 days', { n: criticalLicenseAlerts.length })}
                  </span>
                </div>
                <div className="grid gap-2 p-3 md:grid-cols-2">
                  {criticalLicenseAlerts.slice(0, 6).map((driver) => {
                    const days = driver.license_days_until_expiry
                    const level = days < 0 ? 'expired' : days <= 7 ? 'urgent' : 'warning'
                    const label = days < 0
                      ? t('{n}d overdue', { n: Math.abs(days) })
                      : days === 0
                        ? t('Expires today')
                        : t('{n}d left', { n: days })
                    return (
                      <button
                        type="button"
                        key={`alert-${driver.id}`}
                        className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-left transition hover:border-[#FF4B2B]/40 ${
                          level === 'expired' ? 'border-red-400/40 bg-red-500/10' : level === 'urgent' ? 'border-accent/40 bg-accent/10' : 'border-accent-hot/40 bg-accent-hot/10'
                        }`}
                        onClick={() => navigate(`/drivers/${driver.id}`)}
                      >
                        <div className="min-w-0">
                          <p className="truncate font-head text-sm font-semibold text-ink">{driver.full_name}</p>
                          <p className="truncate text-xs text-muted">{driver.license_number} · {driver.license_state ?? 'N/A'} · {driver.license_expiry}</p>
                        </div>
                        <span className="shrink-0 rounded-full bg-dark/40 px-2 py-0.5 font-head text-[10px] font-bold uppercase tracking-wide text-ink">{label}</span>
                      </button>
                    )
                  })}
                </div>
              </section>
            )}

            <div className="fm-card flex flex-col gap-3 p-3 lg:flex-row lg:items-center" style={{ '--fm-delay': '80ms' }}>
              <div className="relative min-w-0 flex-1">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3" /></svg>
                <input
                  className="h-11 w-full rounded-xl border border-border bg-dark/20 pl-10 pr-10 text-sm text-ink outline-none transition placeholder:text-muted hover:border-border-strong focus:border-[#FF4B2B] focus:ring-2 focus:ring-[#FF4B2B]/25"
                  placeholder={t('Search name, email, phone, license, or truck…')}
                  value={queryText}
                  onChange={(e) => setQueryText(e.target.value)}
                  aria-label={t('Search drivers')}
                />
                {queryText && (
                  <button type="button" aria-label={t('Clear search')} onClick={() => setQueryText('')} className="absolute right-2 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-lg text-muted transition hover:bg-white/5 hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent">✕</button>
                )}
              </div>
              <div className="relative grid shrink-0 grid-cols-4 rounded-2xl border border-border bg-dark/25 p-1" role="tablist" aria-label={t('License status filter')}>
                <span className="drv-filter-pill" style={{ transform: `translateX(${filterIndex * 100}%)` }} aria-hidden="true" />
                {filterOptions.map((filter) => (
                  <button
                    type="button"
                    key={filter.id}
                    role="tab"
                    aria-selected={statusFilter === filter.id}
                    className={`relative z-[1] flex h-9 items-center justify-center gap-1.5 rounded-xl px-3 font-head text-xs font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${statusFilter === filter.id ? 'text-ink' : 'text-muted hover:text-ink'}`}
                    onClick={() => setStatusFilter(filter.id)}
                  >
                    {t(filter.label)}
                    <span className={`rounded-full px-1.5 py-px font-head text-[10px] font-bold tabular-nums ${statusFilter === filter.id ? 'bg-accent/20 text-accent' : 'bg-dark/40 text-muted'}`}>{filter.count}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-5">
              {showAddForm && (
              <div className="drv-overlay fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-sm" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget && !saving) setShowAddForm(false) }}>
              <form className="drv-drawer fleet-manager-scroll h-full w-full max-w-md overflow-y-auto rounded-l-3xl border-l border-border bg-card shadow-2xl" onSubmit={handleCreateDriver} role="dialog" aria-modal="true" aria-label={t('Add driver')}>
                <div className="fm-topbar sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-border px-5 py-4">
                  <div className="flex items-start gap-3">
                    <span className="fm-logo-tile grid h-10 w-10 shrink-0 place-items-center rounded-xl text-white"><RailItemIcon itemKey="drivers" /></span>
                    <div>
                    <h2 className="font-head text-base font-semibold text-ink">{t('Add driver')}</h2>
                    <p className="mt-0.5 text-xs text-muted">{t('Create a profile and optionally assign an open truck.')}</p>
                    </div>
                  </div>
                  <button type="button" className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-border text-sm text-muted transition hover:border-border-strong hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent" onClick={() => setShowAddForm(false)} aria-label={t('Close')}>✕</button>
                </div>
                <div className="space-y-4 p-4">
                  <div className="fm-tile space-y-2 rounded-2xl p-4">
                    <p className="font-head text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">{t('Profile')}</p>
                    <p className="text-xs text-muted">{t('Contact and personal information.')}</p>
                    <div className="grid gap-2 [&_input]:w-full [&_input]:rounded-xl [&_input]:border [&_input]:border-border [&_input]:bg-dark/25 [&_input]:px-3 [&_input]:h-11 [&_input]:py-2.5 hover:[&_input]:border-border-strong focus:[&_input]:ring-2 focus:[&_input]:ring-[#FF4B2B]/25 [&_input]:text-sm [&_input]:text-ink [&_input]:outline-none focus:[&_input]:border-[#FF4B2B] [&_select]:w-full [&_select]:rounded-xl [&_select]:border [&_select]:border-border [&_select]:bg-dark/25 [&_select]:px-3 [&_select]:h-11 [&_select]:py-2.5 hover:[&_select]:border-border-strong focus:[&_select]:border-[#FF4B2B] [&_select]:text-sm [&_select]:text-ink">
                      <input required placeholder={t('Full name')} value={driverForm.full_name} onChange={(e) => setDriverForm((f) => ({ ...f, full_name: e.target.value }))} />
                      <input required type="email" placeholder={t('Email')} value={driverForm.email} onChange={(e) => setDriverForm((f) => ({ ...f, email: e.target.value }))} />
                      <input required placeholder={t('Phone')} value={driverForm.phone} onChange={(e) => setDriverForm((f) => ({ ...f, phone: e.target.value }))} />
                      <input placeholder={t('Address')} value={driverForm.address} onChange={(e) => setDriverForm((f) => ({ ...f, address: e.target.value }))} />
                    </div>
                  </div>

                  <div className="fm-tile space-y-2 rounded-2xl p-4">
                    <p className="font-head text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">{t('License')}</p>
                    <p className="text-xs text-muted">{t('License details and important dates.')}</p>
                    <div className="grid gap-2 sm:grid-cols-2 [&_input]:w-full [&_input]:rounded-xl [&_input]:border [&_input]:border-border [&_input]:bg-dark/25 [&_input]:px-3 [&_input]:h-11 [&_input]:py-2.5 hover:[&_input]:border-border-strong focus:[&_input]:ring-2 focus:[&_input]:ring-[#FF4B2B]/25 [&_input]:text-sm [&_input]:text-ink [&_input]:outline-none focus:[&_input]:border-[#FF4B2B] [&_label]:space-y-1 [&_label]:text-[11px] [&_label]:text-muted [&_select]:w-full [&_select]:rounded-xl [&_select]:border [&_select]:border-border [&_select]:bg-dark/25 [&_select]:px-3 [&_select]:h-11 [&_select]:py-2.5 hover:[&_select]:border-border-strong focus:[&_select]:border-[#FF4B2B] [&_select]:text-sm [&_select]:text-ink">
                      <input required className="sm:col-span-2" placeholder={t('License number')} value={driverForm.license_number} onChange={(e) => setDriverForm((f) => ({ ...f, license_number: e.target.value }))} />
                      <select value={driverForm.license_class} onChange={(e) => setDriverForm((f) => ({ ...f, license_class: e.target.value }))}>
                        <option value="C">{t('CDL Class {c}', { c: 'C' })}</option>
                        <option value="B">{t('CDL Class {c}', { c: 'B' })}</option>
                        <option value="A">{t('CDL Class {c}', { c: 'A' })}</option>
                      </select>
                      <input placeholder={t('State (e.g. NJ)')} value={driverForm.license_state} onChange={(e) => setDriverForm((f) => ({ ...f, license_state: e.target.value }))} />
                      <label>
                        {t('Issue date')}
                        <input type="date" value={driverForm.license_issue_date} onChange={(e) => setDriverForm((f) => ({ ...f, license_issue_date: e.target.value }))} />
                      </label>
                      <label>
                        {t('Expiry')}
                        <input required type="date" value={driverForm.license_expiry} onChange={(e) => setDriverForm((f) => ({ ...f, license_expiry: e.target.value }))} />
                      </label>
                      <label className="sm:col-span-2">
                        {t('Date of birth')}
                        <input type="date" value={driverForm.date_of_birth} onChange={(e) => setDriverForm((f) => ({ ...f, date_of_birth: e.target.value }))} />
                      </label>
                    </div>
                  </div>

                  <div className="fm-tile space-y-2 rounded-2xl p-4">
                    <p className="font-head text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">{t('Assignment & emergency')}</p>
                    <p className="text-xs text-muted">{t('Truck assignment and emergency contact.')}</p>
                    <div className="grid gap-2 [&_input]:w-full [&_input]:rounded-xl [&_input]:border [&_input]:border-border [&_input]:bg-dark/25 [&_input]:px-3 [&_input]:h-11 [&_input]:py-2.5 hover:[&_input]:border-border-strong focus:[&_input]:ring-2 focus:[&_input]:ring-[#FF4B2B]/25 [&_input]:text-sm [&_input]:text-ink [&_input]:outline-none focus:[&_input]:border-[#FF4B2B] [&_select]:w-full [&_select]:rounded-xl [&_select]:border [&_select]:border-border [&_select]:bg-dark/25 [&_select]:px-3 [&_select]:h-11 [&_select]:py-2.5 hover:[&_select]:border-border-strong focus:[&_select]:border-[#FF4B2B] [&_select]:text-sm [&_select]:text-ink [&_textarea]:w-full [&_textarea]:rounded-xl [&_textarea]:border [&_textarea]:border-border [&_textarea]:bg-dark/25 [&_textarea]:px-3 [&_textarea]:py-2.5 [&_textarea]:text-sm [&_textarea]:text-ink [&_textarea]:outline-none focus:[&_textarea]:border-[#FF4B2B]">
                      <select value={driverForm.assigned_truck_id} onChange={(e) => setDriverForm((f) => ({ ...f, assigned_truck_id: e.target.value }))}>
                        <option value="">{t('Unassigned truck')}</option>
                        {unoccupiedTrucks.map((truck) => (
                          <option key={truck.id} value={String(truck.id)}>{truck.license_plate} · {truck.make} {truck.model}</option>
                        ))}
                      </select>
                      <input placeholder={t('Emergency contact name')} value={driverForm.emergency_contact_name} onChange={(e) => setDriverForm((f) => ({ ...f, emergency_contact_name: e.target.value }))} />
                      <input placeholder={t('Emergency contact phone')} value={driverForm.emergency_contact_phone} onChange={(e) => setDriverForm((f) => ({ ...f, emergency_contact_phone: e.target.value }))} />
                      <textarea placeholder={t('Notes')} rows={3} value={driverForm.notes} onChange={(e) => setDriverForm((f) => ({ ...f, notes: e.target.value }))} />
                    </div>
                  </div>

                  <div className="sticky bottom-0 -mx-4 flex flex-wrap items-center gap-3 border-t border-border bg-card/95 px-4 py-4 backdrop-blur">
                    <button
                      type="submit"
                      className="h-11 rounded-xl bg-gradient-to-br from-[#ff6a4d] to-[#ff4b2b] px-5 font-head text-xs font-bold text-white shadow-[0_10px_24px_rgba(255,75,43,0.3)] transition hover:-translate-y-px hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-45"
                      disabled={saving}
                    >
                      {t(saving ? 'Saving…' : 'Save driver')}
                    </button>
                    <button type="button" className="h-11 rounded-xl border border-border px-4 font-head text-xs font-semibold text-ink transition hover:border-border-strong focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" onClick={() => setShowAddForm(false)}>{t('Cancel')}</button>
                    {message && <p className="text-sm text-red-400">{message}</p>}
                  </div>
                </div>
              </form>
              </div>
              )}

              <article className="fm-card overflow-hidden" style={{ '--fm-delay': '140ms' }}>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 px-5 py-4">
                  <div className="flex items-center gap-3">
                    <span className="fm-head-tile"><RailItemIcon itemKey="drivers" /></span>
                    <div>
                      <h2 className="font-head text-sm font-semibold text-ink">{t('Driver roster')}</h2>
                      <p className="text-xs text-muted">{t('{shown} shown · {trucks} trucks available', { shown: filteredDrivers.length, trucks: unoccupiedTrucks.length })}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="h-10 rounded-xl border border-border bg-dark/20 px-3.5 font-head text-[11px] font-semibold text-ink transition hover:-translate-y-px hover:border-[#FF4B2B] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-45"
                    onClick={() => runToolbarAction(async () => {
                      if (truckResource) await fetchResource(truckResource)
                    })}
                    disabled={!token || !truckResource || toolbarBusy}
                  >
                    {t('Refresh trucks')}
                  </button>
                </div>

                {(trucks.length === 0 || assignmentMessage) && (
                  <div className="space-y-2 border-b border-border/50 px-5 py-3 text-sm">
                    {trucks.length === 0 && (
                      <p className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-400/25 bg-sky-400/[0.07] px-4 py-2.5 text-[13px] text-body">
                        <span>{t('No trucks yet. Add vehicles first, then assign drivers.')}</span>
                        <button type="button" className="font-head text-xs font-bold text-sky-400 underline-offset-2 transition hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent" onClick={() => navigate('/vehicles')}>{t('Add vehicles')}</button>
                      </p>
                    )}
                    {assignmentMessage && <p className="rounded-2xl border border-green/25 bg-green/10 px-4 py-2.5 text-[13px] text-green" role="status">{assignmentMessage}</p>}
                  </div>
                )}

                {filteredDrivers.length === 0 ? (
                  <div className="drv-empty flex flex-col items-center px-6 py-14 text-center">
                    <span className="drv-empty-ring grid h-20 w-20 place-items-center rounded-full text-accent">
                      <RailItemIcon itemKey="drivers" />
                    </span>
                    <h3 className="mt-5 font-head text-base font-semibold text-ink">
                      {drivers.length === 0 ? t('No drivers yet') : t('No drivers match the current filters.')}
                    </h3>
                    <p className="mt-1.5 max-w-sm text-sm text-muted">
                      {drivers.length === 0
                        ? t('Add your first driver to track license compliance and truck assignments.')
                        : t('Try a different search, or clear the filters to see every driver.')}
                    </p>
                    {drivers.length === 0 ? (
                      <button type="button" className="mt-5 h-11 rounded-xl bg-gradient-to-br from-[#ff6a4d] to-[#ff4b2b] px-5 font-head text-xs font-bold text-white shadow-[0_10px_24px_rgba(255,75,43,0.3)] transition hover:-translate-y-px hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" onClick={() => { setMessage(''); setShowAddForm(true) }}>
                        + {t('Add driver')}
                      </button>
                    ) : (
                      <button type="button" className="mt-5 h-11 rounded-xl border border-border px-5 font-head text-xs font-semibold text-ink transition hover:border-border-strong focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" onClick={() => { setQueryText(''); setStatusFilter('all') }}>
                        {t('Clear search and filters')}
                      </button>
                    )}
                  </div>
                ) : (
                  <>
                    <div className="grid gap-3 p-4 sm:grid-cols-2 xl:hidden">
                      {filteredDrivers.map((driver, i) => {
                        const meta = licenseMeta(driver.license_status)
                        const days = driver.license_days_until_expiry
                        return (
                          <article key={driver.id} className="drv-row fm-tile rounded-2xl p-4" style={{ '--drv-delay': `${Math.min(i, 11) * 35}ms` }}>
                            <div className="flex items-start gap-3">
                              <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-full bg-gradient-to-br font-head text-[13px] font-bold ring-1 ring-inset ring-white/10 ${meta.avatar}`}>{driverInitials(driver.full_name)}</span>
                              <div className="min-w-0 flex-1">
                                <p className="truncate font-head text-sm font-semibold text-ink">{driver.full_name}</p>
                                <p className="truncate text-xs text-muted">{driver.email}</p>
                              </div>
                              <span className={`shrink-0 rounded-full px-2.5 py-1 font-head text-[10px] font-bold uppercase tracking-wide ${meta.pill}`}>{humanizeLicenseStatus(driver.license_status, t)}</span>
                            </div>
                            <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
                              <div className="rounded-xl bg-dark/25 px-3 py-2">
                                <dt className="font-head text-[9px] font-bold uppercase tracking-[0.12em] text-muted">{t('License')}</dt>
                                <dd className="mt-0.5 truncate font-mono text-[12px] text-ink">{driver.license_number}</dd>
                              </div>
                              <div className="rounded-xl bg-dark/25 px-3 py-2">
                                <dt className="font-head text-[9px] font-bold uppercase tracking-[0.12em] text-muted">{t('Expiry')}</dt>
                                <dd className="mt-0.5 truncate text-ink">{driver.license_expiry} · {formatDaysUntilExpiry(days, t)}</dd>
                              </div>
                            </dl>
                            <div className="mt-3 flex items-center gap-2">
                              <select
                                className="h-10 min-w-0 flex-1 cursor-pointer rounded-xl border border-border bg-dark/25 px-2.5 text-xs text-ink outline-none transition hover:border-border-strong focus:border-[#FF4B2B] disabled:opacity-45"
                                value={driver.assigned_truck_id ?? ''}
                                onChange={(e) => assignDriverToTruck(driver.id, e.target.value)}
                                disabled={assignmentSavingId === driver.id || trucks.length === 0}
                                aria-label={t('Reassign truck for {name}', { name: driver.full_name })}
                              >
                                <option value="">{t('Unassigned')}</option>
                                {trucks
                                  .filter((truck) => Number(driver.assigned_truck_id) === Number(truck.id) || !occupiedTruckIds.has(Number(truck.id)))
                                  .map((truck) => <option key={truck.id} value={String(truck.id)}>{truck.license_plate}</option>)}
                              </select>
                              <button type="button" className="h-10 shrink-0 rounded-xl border border-border bg-dark/20 px-3.5 font-head text-[11px] font-semibold text-ink transition hover:border-[#FF4B2B] focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent" onClick={() => navigate(`/drivers/${driver.id}`)}>{t('View')}</button>
                            </div>
                          </article>
                        )
                      })}
                    </div>
                    <div className="fleet-manager-scroll hidden max-h-[640px] overflow-auto xl:block">
                      <table className="w-full min-w-[920px] border-collapse text-left text-sm">
                        <thead>
                          <tr className="border-b border-border">
                            {['Driver', 'License', 'Expiry', 'Status', 'Truck', 'Reassign', ''].map((heading) => (
                              <th key={heading || 'actions'} className="drv-th px-4 py-3 font-head text-[10px] font-bold uppercase tracking-[0.14em] text-muted">{heading && t(heading)}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {filteredDrivers.map((driver, i) => {
                            const meta = licenseMeta(driver.license_status)
                            const days = driver.license_days_until_expiry
                            const daysPill = !Number.isFinite(days)
                              ? 'bg-dark/40 text-muted'
                              : days < 0
                                ? 'bg-red-500/15 text-red-400'
                                : days <= 30
                                  ? 'bg-accent-hot/15 text-accent-hot'
                                  : 'bg-green/12 text-green'
                            return (
                              <tr
                                key={driver.id}
                                className={`drv-row border-b border-border/40 transition hover:bg-white/[0.03] ${i % 2 ? 'bg-white/[0.015]' : ''} ${
                                  driver.license_status === 'expired' ? 'bg-red-500/[0.04]' : driver.license_status === 'expiring_soon' ? 'bg-accent-hot/[0.04]' : ''
                                }`}
                                style={{ '--drv-delay': `${Math.min(i, 11) * 35}ms` }}
                              >
                                <td className="px-4 py-3.5">
                                  <div className="flex items-center gap-3">
                                    <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gradient-to-br font-head text-xs font-bold ring-1 ring-inset ring-white/10 ${meta.avatar}`}>{driverInitials(driver.full_name)}</span>
                                    <div className="min-w-0">
                                      <p className="truncate font-head text-sm font-semibold text-ink">{driver.full_name}</p>
                                      <p className="truncate text-xs text-muted">{driver.email}{driver.phone ? ` · ${driver.phone}` : ''}</p>
                                    </div>
                                  </div>
                                </td>
                                <td className="px-4 py-3.5">
                                  <span className="inline-block rounded-lg bg-dark/35 px-2 py-1 font-mono text-[12px] tracking-wide text-ink ring-1 ring-inset ring-border/60">{driver.license_number}</span>
                                  <p className="mt-1 text-xs text-muted">{t('Class {c}', { c: driver.license_class })} · {driver.license_state ?? '—'}</p>
                                </td>
                                <td className="px-4 py-3.5 text-body">
                                  <p className="tabular-nums">{driver.license_expiry}</p>
                                  <span className={`mt-1 inline-block rounded-full px-2 py-0.5 font-head text-[10px] font-bold ${daysPill}`}>{formatDaysUntilExpiry(days, t)}</span>
                                </td>
                                <td className="px-4 py-3.5">
                                  <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-head text-[10px] font-bold uppercase tracking-wide ${meta.pill}`}>
                                    <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: meta.color }} />
                                    {humanizeLicenseStatus(driver.license_status, t)}
                                  </span>
                                </td>
                                <td className="px-4 py-3.5">
                                  {driver.assigned_truck_label
                                    ? <span className="inline-block rounded-lg bg-accent/10 px-2 py-1 font-head text-[11px] font-semibold text-accent ring-1 ring-inset ring-accent/20">{driver.assigned_truck_label}</span>
                                    : <span className="inline-block rounded-lg border border-dashed border-border px-2 py-1 text-[11px] text-muted">{t('Unassigned')}</span>}
                                </td>
                                <td className="px-4 py-3.5">
                                  <select
                                    className="h-10 w-full min-w-[130px] cursor-pointer rounded-xl border border-border bg-dark/25 px-2.5 text-xs text-ink outline-none transition hover:border-border-strong focus:border-[#FF4B2B] disabled:opacity-45"
                                    value={driver.assigned_truck_id ?? ''}
                                    onChange={(e) => assignDriverToTruck(driver.id, e.target.value)}
                                    disabled={assignmentSavingId === driver.id || trucks.length === 0}
                                    aria-label={t('Reassign truck for {name}', { name: driver.full_name })}
                                  >
                                    <option value="">{t('Unassigned')}</option>
                                    {trucks
                                      .filter((truck) => Number(driver.assigned_truck_id) === Number(truck.id) || !occupiedTruckIds.has(Number(truck.id)))
                                      .map((truck) => <option key={truck.id} value={String(truck.id)}>{truck.license_plate}</option>)}
                                  </select>
                                </td>
                                <td className="px-4 py-3.5">
                                  <button
                                    type="button"
                                    className="h-10 rounded-xl border border-border bg-dark/20 px-3.5 font-head text-[11px] font-semibold text-ink transition hover:-translate-y-px hover:border-[#FF4B2B] focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
                                    onClick={() => navigate(`/drivers/${driver.id}`)}
                                  >
                                    {t('View')}
                                  </button>
                                </td>
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </article>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}

export function DriverDetailsPage({ token, resources, refreshAllResources, handleLogout, fetchResource }) {
  const { driverId } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const [railCollapsed, setRailCollapsed] = useState(false)
  const [saving, setSaving] = useState(false)
  const [toolbarBusy, setToolbarBusy] = useState(false)
  const [message, setMessage] = useState('')

  const emptyDriverEditForm = {
    full_name: '',
    email: '',
    phone: '',
    license_number: '',
    license_class: 'C',
    license_state: 'NJ',
    license_issue_date: '',
    license_expiry: '',
    date_of_birth: '',
    address: '',
    emergency_contact_name: '',
    emergency_contact_phone: '',
    notes: '',
    assigned_truck_id: '',
    is_active: true,
  }

  const [driverEditForm, setDriverEditForm] = useState(emptyDriverEditForm)

  const truckResource = RESOURCE_CONFIG.find((r) => r.key === 'trucks')
  const driverResource = RESOURCE_CONFIG.find((r) => r.key === 'drivers')
  const trucks = resources.trucks?.items ?? []
  const drivers = resources.drivers?.items ?? []
  const parsedDriverId = Number(driverId)
  const selectedDriver = drivers.find((driver) => driver.id === parsedDriverId) ?? null

  const occupiedTruckIds = useMemo(() => {
    const ids = new Set()
    drivers.forEach((driver) => {
      if (driver.assigned_truck_id !== null && driver.assigned_truck_id !== undefined) {
        ids.add(Number(driver.assigned_truck_id))
      }
    })
    return ids
  }, [drivers])

  const availableTrucksForSelectedDriver = useMemo(() => {
    const selectedAssignedId = selectedDriver?.assigned_truck_id ?? null
    return trucks.filter((truck) => {
      if (selectedAssignedId !== null && Number(truck.id) === Number(selectedAssignedId)) return true
      return !occupiedTruckIds.has(Number(truck.id))
    })
  }, [trucks, occupiedTruckIds, selectedDriver])

  const t = useT()

  useEffect(() => {
    if (!token || !truckResource || !driverResource) return
    fetchResource(truckResource)
    fetchResource(driverResource)
  }, [token, truckResource, driverResource, fetchResource])

  useEffect(() => {
    if (!selectedDriver) {
      setDriverEditForm(emptyDriverEditForm)
      return
    }
    setDriverEditForm({
      full_name: selectedDriver.full_name ?? '',
      email: selectedDriver.email ?? '',
      phone: selectedDriver.phone ?? '',
      license_number: selectedDriver.license_number ?? '',
      license_class: selectedDriver.license_class ?? 'C',
      license_state: selectedDriver.license_state ?? '',
      license_issue_date: selectedDriver.license_issue_date ?? '',
      license_expiry: selectedDriver.license_expiry ?? '',
      date_of_birth: selectedDriver.date_of_birth ?? '',
      address: selectedDriver.address ?? '',
      emergency_contact_name: selectedDriver.emergency_contact_name ?? '',
      emergency_contact_phone: selectedDriver.emergency_contact_phone ?? '',
      notes: selectedDriver.notes ?? '',
      assigned_truck_id: selectedDriver.assigned_truck_id ? String(selectedDriver.assigned_truck_id) : '',
      is_active: selectedDriver.is_active ?? true,
    })
  }, [selectedDriver])

  async function handleUpdateDriver(e) {
    e.preventDefault()
    if (!token || !driverResource || !selectedDriver) return
    setSaving(true)
    setMessage('')
    try {
      const nextAssignedTruckId = driverEditForm.assigned_truck_id ? Number(driverEditForm.assigned_truck_id) : null
      if (nextAssignedTruckId !== null) {
        const occupiedByOthers = drivers.some((driver) => Number(driver.id) !== Number(selectedDriver.id) && Number(driver.assigned_truck_id) === nextAssignedTruckId)
        if (occupiedByOthers) {
          throw new Error(t('Selected truck is already occupied by another driver.'))
        }
      }

      const previousAssignedTruckId = selectedDriver.assigned_truck_id ?? null
      const payload = {
        ...driverEditForm,
        assigned_truck_id: nextAssignedTruckId,
        license_issue_date: driverEditForm.license_issue_date || null,
        date_of_birth: driverEditForm.date_of_birth || null,
        address: driverEditForm.address || null,
        emergency_contact_name: driverEditForm.emergency_contact_name || null,
        emergency_contact_phone: driverEditForm.emergency_contact_phone || null,
        notes: driverEditForm.notes || null,
      }
      await apiRequest(`/drivers/${selectedDriver.id}`, { method: 'PATCH', token, body: payload })

      if (nextAssignedTruckId !== null) {
        await apiRequest(`/trucks/${nextAssignedTruckId}`, {
          method: 'PATCH',
          token,
          body: { status: 'on_trip' },
        })
      }

      if (previousAssignedTruckId !== null && Number(previousAssignedTruckId) !== nextAssignedTruckId) {
        const previousStillOccupied = drivers.some((driver) => Number(driver.id) !== Number(selectedDriver.id) && Number(driver.assigned_truck_id) === Number(previousAssignedTruckId))
        if (!previousStillOccupied) {
          await apiRequest(`/trucks/${previousAssignedTruckId}`, {
            method: 'PATCH',
            token,
            body: { status: 'available' },
          })
        }
      }

      await fetchResource(driverResource)
      if (truckResource) await fetchResource(truckResource)
      setMessage(t('Driver details updated successfully.'))
    } catch (err) {
      setMessage(err.message)
    } finally {
      setSaving(false)
    }
  }

  async function runToolbarAction(action) {
    if (toolbarBusy) return
    setToolbarBusy(true)
    setMessage('')
    try {
      await action()
    } finally {
      setToolbarBusy(false)
    }
  }

  return (
    <div className="grid h-svh overflow-hidden bg-portal-deep text-ink md:grid-cols-[auto_minmax(0,1fr)]">
      <FleetPortalRail
        railCollapsed={railCollapsed}
        setRailCollapsed={setRailCollapsed}
        currentPath={location.pathname}
        navigate={navigate}
        handleLogout={handleLogout}
      />

      <section className="flex min-h-0 min-w-0 flex-col overflow-auto p-5 md:p-6" tabIndex={0} aria-label={t('Driver Details')}>
        <header className="mb-5 flex flex-wrap items-center justify-between gap-4 pr-24">
          <div className="[&_h1]:font-head [&_h1]:text-2xl [&_h1]:font-semibold [&_h1]:text-ink">
            <h1 className="flex items-center gap-2"><span className="text-accent"><RailItemIcon itemKey="drivers" /></span>{t('Driver Details')}</h1>
            <p className="text-sm text-muted">{t('View and edit complete information for one driver profile.')}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="rounded-full border border-border bg-card px-3 py-1.5 font-head text-xs font-semibold text-muted">{t('Driver Center')}</button>
            <button type="button" className="rounded-full border border-border bg-card px-3 py-1.5 font-head text-xs font-semibold text-muted">{t('Profile Editor')}</button>
            <button type="button" className="grid h-8 w-8 place-items-center rounded-md border border-border bg-card text-ink" aria-label={t('Drivers')}><RailItemIcon itemKey="drivers" /></button>
            <span className="ml-1 font-head text-xs font-semibold text-ink">{t('Fleet Team')}</span>
          </div>
        </header>

        <div className="mb-4 flex flex-wrap items-center gap-3 flex flex-wrap items-center gap-3">
          <button type="button" className="rounded-md border border-border bg-card px-3 py-2 font-head text-xs font-semibold text-ink transition hover:border-accent disabled:opacity-45" onClick={() => navigate('/drivers')}>{t('Back to Drivers')}</button>
          <div className="grid gap-3 sm:grid-cols-2">
            {selectedDriver ? (
              <span>{selectedDriver.full_name} · {selectedDriver.license_number}</span>
            ) : (
              <span>{t('Driver not found')}</span>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="rounded-md border border-border bg-card px-3 py-2 font-head text-xs font-semibold text-ink transition hover:border-accent disabled:opacity-45"
              onClick={() => runToolbarAction(async () => {
                if (driverResource) await fetchResource(driverResource)
              })}
              disabled={!token || !driverResource || toolbarBusy}
            >
              {t(toolbarBusy ? 'Working…' : 'Refresh Drivers')}
            </button>
            <button
              type="button"
              className="rounded-md border border-border bg-card px-3 py-2 font-head text-xs font-semibold text-ink transition hover:border-accent disabled:opacity-45"
              onClick={() => runToolbarAction(async () => {
                if (truckResource) await fetchResource(truckResource)
              })}
              disabled={!token || !truckResource || toolbarBusy}
            >
              {t(toolbarBusy ? 'Working…' : 'Refresh Trucks')}
            </button>
            <button
              type="button"
              className="rounded-md border border-border bg-card px-3 py-2 font-head text-xs font-semibold text-ink transition hover:border-accent disabled:opacity-45 border-transparent bg-accent text-ink hover:bg-accent-hot"
              onClick={() => runToolbarAction(refreshAllResources)}
              disabled={!token || toolbarBusy}
            >
              {t(toolbarBusy ? 'Syncing…' : 'Sync')}
            </button>
          </div>
        </div>

        {!selectedDriver && (
          <div className="mb-5 rounded-xl border border-border bg-card p-5 [&_h3]:mb-3 [&_h3]:font-head [&_h3]:text-base [&_h3]:font-semibold [&_h3]:text-ink">
            <h3>{t('Driver Not Available')}</h3>
            <p className="text-sm text-green">{t('This driver record could not be found. Try returning to Drivers and opening the record again.')}</p>
          </div>
        )}

        {selectedDriver && (
          <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
            <div className="min-w-0">
            <aside className="rounded-xl border border-border bg-card p-5 space-y-3 mb-5 rounded-xl border border-border bg-card p-5 [&_h3]:mb-3 [&_h3]:font-head [&_h3]:text-base [&_h3]:font-semibold [&_h3]:text-ink">
              <h3>{selectedDriver.full_name}</h3>
              <p className="flex justify-between gap-3 border-b border-border/40 py-2 text-sm last:border-0 [&_span]:text-muted [&_strong]:text-ink">{t('Email')}: {selectedDriver.email}</p>
              <p className="flex justify-between gap-3 border-b border-border/40 py-2 text-sm last:border-0 [&_span]:text-muted [&_strong]:text-ink">{t('Phone')}: {selectedDriver.phone}</p>
              <p className="flex justify-between gap-3 border-b border-border/40 py-2 text-sm last:border-0 [&_span]:text-muted [&_strong]:text-ink">{t('License')}: {selectedDriver.license_number} · {t('Class {c}', { c: selectedDriver.license_class })}</p>
              <p className="flex justify-between gap-3 border-b border-border/40 py-2 text-sm last:border-0 [&_span]:text-muted [&_strong]:text-ink">{t('Status')}: {humanizeLicenseStatus(selectedDriver.license_status, t)} ({formatDaysUntilExpiry(selectedDriver.license_days_until_expiry, t)})</p>
              <p className="flex justify-between gap-3 border-b border-border/40 py-2 text-sm last:border-0 [&_span]:text-muted [&_strong]:text-ink">{t('Assigned Truck')}: {selectedDriver.assigned_truck_label ?? t('Unassigned')}</p>
              <p className="flex justify-between gap-3 border-b border-border/40 py-2 text-sm last:border-0 [&_span]:text-muted [&_strong]:text-ink">{t('Record ID')}: {selectedDriver.id}</p>
            </aside>
            <DriverAccess token={token} driverId={selectedDriver.id} />
            <div className="rounded-xl border border-border bg-card px-5 pb-5">
              <ReceiptHistory key={selectedDriver.id} token={token} driverId={selectedDriver.id} />
            </div>
            <DriverRecords key={selectedDriver.id} token={token} driver={selectedDriver} fetchResource={fetchResource} truckResource={truckResource} />
            </div>

            <form className="mb-5 min-w-0 rounded-xl border border-border bg-card p-5 [&_h3]:mb-3 [&_h3]:font-head [&_h3]:text-base [&_h3]:font-semibold [&_h3]:text-ink" onSubmit={handleUpdateDriver}>
              <h3>{t('Edit Driver')}</h3>
              <div className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-3 [&_input]:min-w-0 [&_input]:rounded-md [&_input]:border [&_input]:border-border [&_input]:bg-dark/40 [&_input]:px-3 [&_input]:py-2 [&_input]:text-sm [&_input]:text-ink [&_input]:outline-none [&_input[type=date]]:w-full [&_label]:min-w-0 focus:[&_input]:border-accent [&_select]:min-w-0 [&_select]:rounded-md [&_select]:border [&_select]:border-border [&_select]:bg-dark/40 [&_select]:px-3 [&_select]:py-2 [&_select]:text-sm [&_select]:text-ink">
                <input required placeholder={t('Full name')} value={driverEditForm.full_name} onChange={(e) => setDriverEditForm((f) => ({ ...f, full_name: e.target.value }))} />
                <input required type="email" placeholder={t('Email')} value={driverEditForm.email} onChange={(e) => setDriverEditForm((f) => ({ ...f, email: e.target.value }))} />
                <input required placeholder={t('Phone')} value={driverEditForm.phone} onChange={(e) => setDriverEditForm((f) => ({ ...f, phone: e.target.value }))} />
                <input required placeholder={t('License number')} value={driverEditForm.license_number} onChange={(e) => setDriverEditForm((f) => ({ ...f, license_number: e.target.value }))} />
                <select value={driverEditForm.license_class} onChange={(e) => setDriverEditForm((f) => ({ ...f, license_class: e.target.value }))}>
                  <option value="C">{t('CDL Class {c}', { c: 'C' })}</option>
                  <option value="B">{t('CDL Class {c}', { c: 'B' })}</option>
                  <option value="A">{t('CDL Class {c}', { c: 'A' })}</option>
                </select>
                <input placeholder={t('State (e.g. NJ)')} value={driverEditForm.license_state} onChange={(e) => setDriverEditForm((f) => ({ ...f, license_state: e.target.value }))} />
                <label>
                  {t('Issue date')}
                  <input type="date" value={driverEditForm.license_issue_date} onChange={(e) => setDriverEditForm((f) => ({ ...f, license_issue_date: e.target.value }))} />
                </label>
                <label>
                  {t('Expiry')}
                  <input required type="date" value={driverEditForm.license_expiry} onChange={(e) => setDriverEditForm((f) => ({ ...f, license_expiry: e.target.value }))} />
                </label>
                <label>
                  {t('Date of birth')}
                  <input type="date" value={driverEditForm.date_of_birth} onChange={(e) => setDriverEditForm((f) => ({ ...f, date_of_birth: e.target.value }))} />
                </label>
                <input placeholder={t('Address')} value={driverEditForm.address} onChange={(e) => setDriverEditForm((f) => ({ ...f, address: e.target.value }))} />
                <input placeholder={t('Emergency contact name')} value={driverEditForm.emergency_contact_name} onChange={(e) => setDriverEditForm((f) => ({ ...f, emergency_contact_name: e.target.value }))} />
                <input placeholder={t('Emergency contact phone')} value={driverEditForm.emergency_contact_phone} onChange={(e) => setDriverEditForm((f) => ({ ...f, emergency_contact_phone: e.target.value }))} />
                <select value={driverEditForm.assigned_truck_id} onChange={(e) => setDriverEditForm((f) => ({ ...f, assigned_truck_id: e.target.value }))}>
                  <option value="">{t('Unassigned truck')}</option>
                  {availableTrucksForSelectedDriver.map((truck) => (
                    <option key={truck.id} value={String(truck.id)}>{truck.license_plate} · {truck.make} {truck.model}</option>
                  ))}
                </select>
                <label className="flex items-center gap-2 rounded-md border border-border bg-card px-3 py-2 text-xs text-body">
                  {t('Active driver')}
                  <input type="checkbox" checked={driverEditForm.is_active} onChange={(e) => setDriverEditForm((f) => ({ ...f, is_active: e.target.checked }))} />
                </label>
              </div>
              <textarea className="w-full min-w-0" placeholder={t('Notes')} rows={3} value={driverEditForm.notes} onChange={(e) => setDriverEditForm((f) => ({ ...f, notes: e.target.value }))} />
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <button type="submit" className="rounded-md border border-border bg-card px-3 py-2 font-head text-xs font-semibold text-ink transition hover:border-accent disabled:opacity-45 border-transparent bg-accent text-ink hover:bg-accent-hot" disabled={saving}>{t(saving ? 'Saving…' : 'Save Driver Changes')}</button>
                {message && <p className="text-sm text-green">{message}</p>}
              </div>
            </form>
          </div>
        )}
      </section>
    </div>
  )
}
