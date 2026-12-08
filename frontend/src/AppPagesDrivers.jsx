import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { RESOURCE_CONFIG, apiRequest, formatDaysUntilExpiry, humanizeLicenseStatus } from './appShared'
import { useT } from './appContexts'
import { FleetPortalRail } from './AppShellComponents'
import { RailItemIcon } from './AppIcons'
import DriverAccess from './DriverAccess'
import ReceiptHistory from './ReceiptHistory'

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
  const [saving, setSaving] = useState(false)
  const [toolbarBusy, setToolbarBusy] = useState(false)
  const [assignmentSavingId, setAssignmentSavingId] = useState(null)
  const [assignmentMessage, setAssignmentMessage] = useState('')
  const [driverForm, setDriverForm] = useState(emptyDriverForm)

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
      await apiRequest('/drivers/', { method: 'POST', token, body: payload })

      if (selectedTruckId !== null) {
        await apiRequest(`/trucks/${selectedTruckId}`, {
          method: 'PATCH',
          token,
          body: { status: 'on_trip' },
        })
      }

      setMessage(t('Driver saved successfully. Open the driver profile to create dashboard access.'))
      setDriverForm(emptyDriverForm)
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
            <div>
              <p className="font-head text-[10px] font-bold uppercase tracking-[0.16em] text-[#FF4B2B]">{t('Driver Center')}</p>
              <h1 className="mt-1 flex items-center gap-2 font-head text-[26px] font-semibold tracking-[-0.03em] text-ink"><span className="text-accent"><RailItemIcon itemKey="drivers" /></span>{t('Drivers')}</h1>
              <p className="mt-1 max-w-xl text-sm text-muted">
                {t('Manage profiles, license compliance, and truck assignments across the fleet.')}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                className="rounded-xl border border-border bg-card px-3 py-2 font-head text-xs font-semibold text-ink transition hover:border-[#FF4B2B] disabled:opacity-45"
                onClick={() => runToolbarAction(async () => {
                  if (driverResource) await fetchResource(driverResource)
                })}
                disabled={!token || !driverResource || toolbarBusy}
              >
                {t(toolbarBusy ? 'Working…' : 'Refresh')}
              </button>
              <button
                type="button"
                className="rounded-xl border border-transparent bg-[#FF4B2B] px-3 py-2 font-head text-xs font-semibold text-white transition hover:bg-[#ff6a4d] disabled:opacity-45"
                onClick={() => runToolbarAction(refreshAllResources)}
                disabled={!token || toolbarBusy}
              >
                {t(toolbarBusy ? 'Syncing…' : 'Sync all')}
              </button>
            </div>
          </div>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-5 md:p-6">
          <div className="mx-auto flex max-w-[1400px] flex-col gap-5 pb-8">
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {[
                { label: 'Total drivers', value: drivers.length, tone: 'text-ink' },
                { label: 'Valid licenses', value: validCount, tone: 'text-green' },
                { label: 'Expiring soon', value: expiringSoonCount, tone: 'text-accent-hot' },
                { label: 'Expired / unassigned', value: `${expiredCount} / ${unassignedCount}`, tone: 'text-red-400' },
              ].map((stat) => (
                <article key={stat.label} className="rounded-2xl border border-border bg-card px-4 py-4 shadow-[0_8px_24px_rgba(0,0,0,0.12)]">
                  <p className="font-head text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">{t(stat.label)}</p>
                  <p className={`mt-2 font-head text-[28px] font-semibold tracking-[-0.03em] ${stat.tone}`}>{stat.value}</p>
                </article>
              ))}
            </div>

            {criticalLicenseAlerts.length > 0 && (
              <section className="overflow-hidden rounded-2xl border border-accent-hot/30 bg-accent-hot/[0.06]" aria-live="polite">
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

            <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card/60 p-3 sm:flex-row sm:items-center">
              <input
                className="min-w-0 flex-1 rounded-xl border border-border bg-dark/20 px-3 py-2.5 text-sm text-ink outline-none placeholder:text-muted focus:border-[#FF4B2B]"
                placeholder={t('Search name, email, phone, license, or truck…')}
                value={queryText}
                onChange={(e) => setQueryText(e.target.value)}
              />
              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: 'all', label: 'All' },
                  { id: 'valid', label: 'Valid' },
                  { id: 'expiring_soon', label: 'Expiring' },
                  { id: 'expired', label: 'Expired' },
                ].map((filter) => (
                  <button
                    type="button"
                    key={filter.id}
                    className={`rounded-lg px-3 py-2 font-head text-xs font-semibold transition ${
                      statusFilter === filter.id
                        ? 'bg-[#FF4B2B]/18 text-[#FF4B2B]'
                        : 'border border-border bg-card text-muted hover:text-ink'
                    }`}
                    onClick={() => setStatusFilter(filter.id)}
                  >
                    {t(filter.label)}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-5 xl:grid-cols-[380px_minmax(0,1fr)]">
              <form className="h-fit overflow-hidden rounded-2xl border border-border bg-card shadow-[0_10px_30px_rgba(0,0,0,0.14)]" onSubmit={handleCreateDriver}>
                <div className="border-b border-border/70 px-4 py-3">
                  <h2 className="font-head text-sm font-semibold text-ink">{t('Add driver')}</h2>
                  <p className="mt-0.5 text-xs text-muted">{t('Create a profile and optionally assign an open truck.')}</p>
                </div>
                <div className="space-y-4 p-4">
                  <div className="space-y-2">
                    <p className="font-head text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">{t('Profile')}</p>
                    <div className="grid gap-2 [&_input]:w-full [&_input]:rounded-xl [&_input]:border [&_input]:border-border [&_input]:bg-dark/25 [&_input]:px-3 [&_input]:py-2.5 [&_input]:text-sm [&_input]:text-ink [&_input]:outline-none focus:[&_input]:border-[#FF4B2B] [&_select]:w-full [&_select]:rounded-xl [&_select]:border [&_select]:border-border [&_select]:bg-dark/25 [&_select]:px-3 [&_select]:py-2.5 [&_select]:text-sm [&_select]:text-ink">
                      <input required placeholder={t('Full name')} value={driverForm.full_name} onChange={(e) => setDriverForm((f) => ({ ...f, full_name: e.target.value }))} />
                      <input required type="email" placeholder={t('Email')} value={driverForm.email} onChange={(e) => setDriverForm((f) => ({ ...f, email: e.target.value }))} />
                      <input required placeholder={t('Phone')} value={driverForm.phone} onChange={(e) => setDriverForm((f) => ({ ...f, phone: e.target.value }))} />
                      <input placeholder={t('Address')} value={driverForm.address} onChange={(e) => setDriverForm((f) => ({ ...f, address: e.target.value }))} />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <p className="font-head text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">{t('License')}</p>
                    <div className="grid gap-2 sm:grid-cols-2 [&_input]:w-full [&_input]:rounded-xl [&_input]:border [&_input]:border-border [&_input]:bg-dark/25 [&_input]:px-3 [&_input]:py-2.5 [&_input]:text-sm [&_input]:text-ink [&_input]:outline-none focus:[&_input]:border-[#FF4B2B] [&_label]:space-y-1 [&_label]:text-[11px] [&_label]:text-muted [&_select]:w-full [&_select]:rounded-xl [&_select]:border [&_select]:border-border [&_select]:bg-dark/25 [&_select]:px-3 [&_select]:py-2.5 [&_select]:text-sm [&_select]:text-ink">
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

                  <div className="space-y-2">
                    <p className="font-head text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">{t('Assignment & emergency')}</p>
                    <div className="grid gap-2 [&_input]:w-full [&_input]:rounded-xl [&_input]:border [&_input]:border-border [&_input]:bg-dark/25 [&_input]:px-3 [&_input]:py-2.5 [&_input]:text-sm [&_input]:text-ink [&_input]:outline-none focus:[&_input]:border-[#FF4B2B] [&_select]:w-full [&_select]:rounded-xl [&_select]:border [&_select]:border-border [&_select]:bg-dark/25 [&_select]:px-3 [&_select]:py-2.5 [&_select]:text-sm [&_select]:text-ink [&_textarea]:w-full [&_textarea]:rounded-xl [&_textarea]:border [&_textarea]:border-border [&_textarea]:bg-dark/25 [&_textarea]:px-3 [&_textarea]:py-2.5 [&_textarea]:text-sm [&_textarea]:text-ink [&_textarea]:outline-none focus:[&_textarea]:border-[#FF4B2B]">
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

                  <div className="flex flex-wrap items-center gap-3 border-t border-border/60 pt-4">
                    <button
                      type="submit"
                      className="rounded-xl border border-transparent bg-[#FF4B2B] px-4 py-2.5 font-head text-xs font-bold uppercase tracking-wide text-white transition hover:bg-[#ff6a4d] disabled:opacity-45"
                      disabled={saving}
                    >
                      {t(saving ? 'Saving…' : 'Save driver')}
                    </button>
                    {message && <p className="text-sm text-green">{message}</p>}
                  </div>
                </div>
              </form>

              <article className="overflow-hidden rounded-2xl border border-border bg-card shadow-[0_10px_30px_rgba(0,0,0,0.14)]">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 px-4 py-3">
                  <div>
                    <h2 className="font-head text-sm font-semibold text-ink">{t('Driver roster')}</h2>
                    <p className="text-xs text-muted">{t('{shown} shown · {trucks} trucks available', { shown: filteredDrivers.length, trucks: unoccupiedTrucks.length })}</p>
                  </div>
                  <button
                    type="button"
                    className="rounded-lg border border-border bg-dark/20 px-2.5 py-1.5 font-head text-[11px] font-semibold text-ink transition hover:border-[#FF4B2B] disabled:opacity-45"
                    onClick={() => runToolbarAction(async () => {
                      if (truckResource) await fetchResource(truckResource)
                    })}
                    disabled={!token || !truckResource || toolbarBusy}
                  >
                    {t('Refresh trucks')}
                  </button>
                </div>

                {(trucks.length === 0 || assignmentMessage) && (
                  <div className="space-y-1 border-b border-border/50 px-4 py-3 text-sm">
                    {trucks.length === 0 && <p className="text-muted">{t('No trucks yet. Add vehicles first, then assign drivers.')}</p>}
                    {assignmentMessage && <p className="text-green">{assignmentMessage}</p>}
                  </div>
                )}

                <div className="overflow-auto">
                  <table className="w-full min-w-[860px] border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-border bg-band/40">
                        {['Driver', 'License', 'Expiry', 'Status', 'Truck', 'Reassign', ''].map((heading) => (
                          <th key={heading || 'actions'} className="px-3 py-3 font-head text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">{heading && t(heading)}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {filteredDrivers.length === 0 && (
                        <tr>
                          <td colSpan={7} className="px-3 py-14 text-center text-muted">{t('No drivers match the current filters.')}</td>
                        </tr>
                      )}
                      {filteredDrivers.map((driver) => (
                        <tr
                          key={driver.id}
                          className={`border-b border-border/40 transition hover:bg-white/[0.02] ${
                            driver.license_status === 'expired' ? 'bg-red-500/[0.04]' : driver.license_status === 'expiring_soon' ? 'bg-accent-hot/[0.04]' : ''
                          }`}
                        >
                          <td className="px-3 py-3">
                            <div className="flex items-center gap-3">
                              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#FF4B2B]/15 font-head text-xs font-bold text-[#FF4B2B]">
                                {(driver.full_name ?? '?').slice(0, 1).toUpperCase()}
                              </span>
                              <div className="min-w-0">
                                <p className="truncate font-head text-sm font-semibold text-ink">{driver.full_name}</p>
                                <p className="truncate text-xs text-muted">{driver.email}</p>
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-3 text-body">
                            <p>{driver.license_number}</p>
                            <p className="text-xs text-muted">{t('Class {c}', { c: driver.license_class })} · {driver.license_state ?? '—'}</p>
                          </td>
                          <td className="px-3 py-3 text-body">
                            <p>{driver.license_expiry}</p>
                            <p className="text-xs text-muted">{formatDaysUntilExpiry(driver.license_days_until_expiry, t)}</p>
                          </td>
                          <td className="px-3 py-3">
                            <span className={`inline-flex rounded-full px-2.5 py-1 font-head text-[10px] font-bold uppercase tracking-wide ${
                              driver.license_status === 'expired'
                                ? 'bg-red-500/15 text-red-400'
                                : driver.license_status === 'expiring_soon'
                                  ? 'bg-accent-hot/15 text-accent-hot'
                                  : 'bg-green/15 text-green'
                            }`}>
                              {humanizeLicenseStatus(driver.license_status, t)}
                            </span>
                          </td>
                          <td className="px-3 py-3 text-sm text-body">{driver.assigned_truck_label ?? t('Unassigned')}</td>
                          <td className="px-3 py-3">
                            <select
                              className="w-full min-w-[120px] rounded-lg border border-border bg-dark/25 px-2.5 py-2 text-xs text-ink outline-none focus:border-[#FF4B2B] disabled:opacity-45"
                              value={driver.assigned_truck_id ?? ''}
                              onChange={(e) => assignDriverToTruck(driver.id, e.target.value)}
                              disabled={assignmentSavingId === driver.id || trucks.length === 0}
                            >
                              <option value="">{t('Unassigned')}</option>
                              {trucks
                                .filter((truck) => {
                                  if (Number(driver.assigned_truck_id) === Number(truck.id)) return true
                                  return !occupiedTruckIds.has(Number(truck.id))
                                })
                                .map((truck) => (
                                  <option key={truck.id} value={String(truck.id)}>{truck.license_plate}</option>
                                ))}
                            </select>
                          </td>
                          <td className="px-3 py-3">
                            <button
                              type="button"
                              className="rounded-lg border border-border bg-dark/20 px-3 py-2 font-head text-[11px] font-semibold text-ink transition hover:border-[#FF4B2B]"
                              onClick={() => navigate(`/drivers/${driver.id}`)}
                            >
                              {t('View')}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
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
    <div className="min-h-svh overflow-hidden bg-portal-deep text-ink grid md:grid-cols-[auto_minmax(0,1fr)]">
      <FleetPortalRail
        railCollapsed={railCollapsed}
        setRailCollapsed={setRailCollapsed}
        currentPath={location.pathname}
        navigate={navigate}
        handleLogout={handleLogout}
      />

      <section className="flex min-h-0 flex-col overflow-auto p-5 md:p-6 flex min-h-0 flex-col overflow-auto p-5 md:p-6">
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
          <div className="grid gap-5 lg:grid-cols-[1fr_1.2fr]">
            <div>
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
            </div>

            <form className="mb-5 rounded-xl border border-border bg-card p-5 [&_h3]:mb-3 [&_h3]:font-head [&_h3]:text-base [&_h3]:font-semibold [&_h3]:text-ink" onSubmit={handleUpdateDriver}>
              <h3>{t('Edit Driver')}</h3>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 [&_input]:rounded-md [&_input]:border [&_input]:border-border [&_input]:bg-dark/40 [&_input]:px-3 [&_input]:py-2 [&_input]:text-sm [&_input]:text-ink [&_input]:outline-none focus:[&_input]:border-accent [&_select]:rounded-md [&_select]:border [&_select]:border-border [&_select]:bg-dark/40 [&_select]:px-3 [&_select]:py-2 [&_select]:text-sm [&_select]:text-ink">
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
              <textarea placeholder={t('Notes')} rows={3} value={driverEditForm.notes} onChange={(e) => setDriverEditForm((f) => ({ ...f, notes: e.target.value }))} />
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
