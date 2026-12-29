import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { BellIcon, PlusIcon } from '@heroicons/react/24/outline'
import { RESOURCE_CONFIG, apiRequest, buildTruckLocation } from './appShared'
import { useLocale, useT } from './appContexts'
import { FleetPortalRail } from './AppShellComponents'
import { RailItemIcon } from './AppIcons'
import { AssignmentNotifications, assignDriverToTruckApi } from './AssignmentNotifications'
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

function ReadinessDonut({ pct }) {
  const clamped = Math.max(0, Math.min(100, pct))
  const circumference = 2 * Math.PI * 30
  const color = clamped >= 70 ? '#33d17a' : clamped >= 40 ? '#e39a12' : '#f87171'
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

const VEHICLE_STATUS_META = {
  active: { color: '#33d17a', pill: 'bg-green/15 text-green ring-1 ring-inset ring-green/25', tile: 'from-emerald-500/35 to-teal-700/35 text-emerald-300' },
  idle: { color: '#e39a12', pill: 'bg-accent-hot/15 text-accent-hot ring-1 ring-inset ring-accent-hot/25', tile: 'from-amber-500/35 to-orange-700/35 text-amber-300' },
}

export function VehiclesPage({ token, resources, refreshAllResources, handleLogout, fetchResource }) {
  const [assigningTruckId, setAssigningTruckId] = useState(null)
  const [assignMessage, setAssignMessage] = useState('')
  const location = useLocation()
  const navigate = useNavigate()
  const { vehicleId } = useParams()
  const [railCollapsed, setRailCollapsed] = useState(false)
  const [queryFleet, setQueryFleet] = useState('')
  const [queryVin, setQueryVin] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [assetType, setAssetType] = useState('vehicles')
  const [truckSaving, setTruckSaving] = useState(false)
  const [truckMessage, setTruckMessage] = useState('')
  const [showRegisterTruck, setShowRegisterTruck] = useState(false)
  const [eldProviders, setEldProviders] = useState([])
  const [eldConnections, setEldConnections] = useState([])
  const [eldBusy, setEldBusy] = useState(false)
  const [eldLoaded, setEldLoaded] = useState(false)
  const [editingEld, setEditingEld] = useState(false)
  const [eldMessage, setEldMessage] = useState(location.state?.eldMessage || '')
  const [eldForm, setEldForm] = useState({ provider: 'samsara', api_token: '', external_vehicle_id: '', account_id: '', api_base_url: '' })
  const [truckForm, setTruckForm] = useState({
    license_plate: '',
    make: '',
    model: '',
    year: new Date().getFullYear(),
    capacity_tons: 20,
    height_m: '',
    length_m: '',
    latitude: '',
    longitude: '',
  })

  const truckResource = RESOURCE_CONFIG.find((r) => r.key === 'trucks')
  const driverResource = RESOURCE_CONFIG.find((r) => r.key === 'drivers')
  const trucks = resources.trucks?.items ?? []
  const drivers = resources.drivers?.items ?? []
  const selectedTruck = trucks.find((truck) => String(truck.id) === vehicleId)
  const selectedConnection = eldConnections.find((connection) => connection.truck_id === selectedTruck?.id)

  const driversByTruckId = useMemo(() => {
    const map = new Map()
    drivers.forEach((driver) => {
      if (driver.assigned_truck_id !== null && driver.assigned_truck_id !== undefined && !map.has(driver.assigned_truck_id)) {
        map.set(driver.assigned_truck_id, driver)
      }
    })
    return map
  }, [drivers])

  const t = useT()

  useEffect(() => {
    setEditingEld(false)
    setEldForm({ provider: 'samsara', api_token: '', external_vehicle_id: '', account_id: '', api_base_url: '' })
    setEldMessage(location.state?.eldMessage || '')
  }, [vehicleId, location.state?.eldMessage])

  const loadEld = useCallback(async () => {
    setEldLoaded(false)
    const [providers, connections] = await Promise.all([
      apiRequest('/integrations/providers', { token }),
      apiRequest('/integrations/', { token }),
    ])
    setEldProviders(providers.filter((provider) => provider.id !== 'sandbox'))
    setEldConnections(connections)
    setEldLoaded(true)
  }, [token])

  useEffect(() => {
    if (!token) return
    loadEld().catch((err) => setEldMessage(err.message || t('Unable to load ELD connections')))
  }, [token, loadEld, t])

  useEffect(() => {
    if (!token) return
    const params = new URLSearchParams(location.search)
    const state = params.get('state')
    const savedState = sessionStorage.getItem('vehicleEldState')
    if (!savedState) return
    const publicToken = params.get('token') || params.get('publicToken') || params.get('public_token')
    const result = params.get('result') || params.get('terminal_result')
    if (!publicToken && !result) return
    const truckId = Number(sessionStorage.getItem('vehicleEldTruckId'))
    const externalId = sessionStorage.getItem('vehicleEldExternalId')
    sessionStorage.removeItem('vehicleEldState')
    sessionStorage.removeItem('vehicleEldTruckId')
    sessionStorage.removeItem('vehicleEldExternalId')
    if (result === 'exit') {
      navigate('/vehicles', { replace: true })
      setEldMessage(t('Terminal Link was closed before authorization finished.'))
      return
    }
    if (!publicToken || !state || state !== savedState || !truckId || !externalId) {
      navigate('/vehicles', { replace: true })
      setEldMessage(t('Terminal Link could not be verified. Please try again.'))
      return
    }
    setEldBusy(true)
    apiRequest('/integrations/terminal/exchange', {
      method: 'POST', token,
      body: { provider: 'rockeld', public_token: publicToken, state, truck_id: truckId, external_vehicle_id: externalId },
    }).then(async (connection) => {
      await loadEld()
      if (truckResource) await fetchResource(truckResource)
      navigate(`/vehicles/${truckId}`, { replace: true, state: { eldMessage: connection.last_error || t('ELD connection saved.') } })
    }).catch((err) => {
      navigate('/vehicles', { replace: true })
      setEldMessage(err.message || t('Connection failed'))
    })
      .finally(() => setEldBusy(false))
  }, [token, location.search, t, loadEld, truckResource, navigate, fetchResource])

  async function connectVehicleEld(event) {
    event.preventDefault()
    if (!selectedTruck) return
    if (!eldForm.external_vehicle_id.trim()) {
      setEldMessage(t('Enter the provider vehicle ID.'))
      return
    }
    setEldBusy(true)
    setEldMessage('')
    try {
      if (eldForm.provider === 'rockeld') {
        const redirectUrl = `${window.location.origin}${import.meta.env.BASE_URL || '/'}vehicles`.replace(/([^:]\/)\/+/g, '$1')
        const response = await apiRequest('/integrations/terminal/link', {
          method: 'POST', token, body: { provider: 'rockeld', redirect_url: redirectUrl },
        })
        if (!response.configured || !response.link_url) throw new Error(response.message || t('Terminal is not configured.'))
        sessionStorage.setItem('vehicleEldState', response.state)
        sessionStorage.setItem('vehicleEldTruckId', String(selectedTruck.id))
        sessionStorage.setItem('vehicleEldExternalId', eldForm.external_vehicle_id.trim())
        window.location.assign(response.link_url)
        return
      }
      const body = editingEld && selectedConnection
        ? { api_token: eldForm.api_token, account_id: eldForm.account_id || null, api_base_url: eldForm.api_base_url || null }
        : { ...eldForm, truck_id: selectedTruck.id, external_vehicle_id: eldForm.external_vehicle_id.trim(), account_id: eldForm.account_id || null, api_base_url: eldForm.api_base_url || null }
      const connection = await apiRequest(editingEld && selectedConnection ? `/integrations/${selectedConnection.id}` : '/integrations/', {
        method: editingEld && selectedConnection ? 'PATCH' : 'POST', token, body,
      })
      setEldMessage(connection.last_error || t('ELD connection saved.'))
      setEldForm({ provider: 'samsara', api_token: '', external_vehicle_id: '', account_id: '', api_base_url: '' })
      setEditingEld(false)
      await loadEld()
      if (truckResource) await fetchResource(truckResource)
    } catch (err) {
      setEldMessage(err.message || t('Connection failed'))
    } finally {
      setEldBusy(false)
    }
  }

  async function vehicleEldAction(connection, action) {
    if (action === 'disconnect' && !window.confirm(t('Disconnecting removes this connection and its imported ELD data. Continue?'))) return
    setEldBusy(true)
    setEldMessage('')
    try {
      const result = await apiRequest(`/integrations/${connection.id}${action === 'disconnect' ? '' : `/${action}`}`, {
        method: action === 'disconnect' ? 'DELETE' : 'POST', token,
      })
      setEldMessage(result?.last_error || result?.warnings?.join('; ') || result?.message || t('ELD connection updated.'))
      await loadEld()
      if (action === 'disconnect') {
        setEditingEld(false)
        setEldForm({ provider: 'samsara', api_token: '', external_vehicle_id: '', account_id: '', api_base_url: '' })
      }
      if (truckResource) await fetchResource(truckResource)
    } catch (err) {
      setEldMessage(err.message || t('ELD action failed'))
      await loadEld().catch((loadError) => setEldMessage(loadError.message || t('Unable to load ELD connections')))
    } finally {
      setEldBusy(false)
    }
  }

  useEffect(() => {
    if (!token || !truckResource || !driverResource) return
    fetchResource(truckResource)
    fetchResource(driverResource)
  }, [token, truckResource, driverResource, fetchResource])

  const vehicleRows = useMemo(() => {
    return trucks.map((truck, index) => {
      const seed = Number(truck.id ?? index + 1)
      const truckCode = String(truck.license_plate ?? `TRK-${seed}`).replace(/\s+/g, '').toUpperCase()
      const locationPoint = buildTruckLocation(truck, index, 0)
      const driver = driversByTruckId.get(truck.id)?.full_name ?? 'Unassigned'
      const status = truck.status === 'on_trip' || truck.status === 'active' ? 'active' : 'idle'

      return {
        id: seed,
        driverId: driversByTruckId.get(truck.id)?.id ?? '',
        vehicleId: truckCode,
        driver,
        location: `${locationPoint.lat.toFixed(2)}, ${locationPoint.lng.toFixed(2)}`,
        vin: truck.vin || '',
        eldSn: truck.external_vehicle_id || '',
        gpsSn: `GPS${String(seed * 89).padStart(9, '0')}`,
        tabletSn: `TAB${String(seed * 57).padStart(8, '0')}`,
        cameraSn: `CAM${String(seed * 41).padStart(8, '0')}`,
        makeModel: [truck.year, truck.make, truck.model].filter(Boolean).join(' '),
        engineHours: 17000 + seed * 17,
        odometer: 640000 + seed * 321,
        status,
      }
    })
  }, [trucks, driversByTruckId])

  const filteredRows = useMemo(() => {
    const fleetQuery = queryFleet.trim().toLowerCase()
    const vinQuery = queryVin.trim().toLowerCase()

    return vehicleRows.filter((row) => {
      const fleetMatch = !fleetQuery
        || `${row.vehicleId} ${row.driver} ${row.gpsSn} ${row.eldSn}`.toLowerCase().includes(fleetQuery)
      const vinMatch = !vinQuery || row.vin.toLowerCase().includes(vinQuery)
      const statusMatch = statusFilter === 'all' || row.status === statusFilter
      return fleetMatch && vinMatch && statusMatch
    })
  }, [vehicleRows, queryFleet, queryVin, statusFilter])

  const visibleRows = assetType === 'vehicles' ? filteredRows : []

  async function refreshAssignmentData() {
    if (truckResource) await fetchResource(truckResource)
    if (driverResource) await fetchResource(driverResource)
  }

  async function assignDriverToRow(truckId, driverId) {
    if (!token) return
    setAssigningTruckId(truckId)
    setAssignMessage('')
    try {
      if (driverId) {
        await assignDriverToTruckApi({ token, drivers, driverId, truckId })
      } else {
        const current = driversByTruckId.get(truckId)
        if (current) await assignDriverToTruckApi({ token, drivers, driverId: current.id, truckId: null })
      }
      await refreshAssignmentData()
      setAssignMessage(t('Driver assignment updated.'))
    } catch (err) {
      setAssignMessage(err.message)
    } finally {
      setAssigningTruckId(null)
    }
  }

  function exportRows() {
    const header = [
      'Vehicle ID', 'Driver', 'Location', 'VIN', 'ELD Provider Vehicle ID', 'GPS S/N',
      'Tablet S/N', 'Camera S/N', 'Engine Hours', 'Odometer (mi)', 'Status',
    ]
    const lines = filteredRows.map((row) => [
      row.vehicleId,
      row.driver,
      row.location,
      row.vin,
      row.eldSn,
      row.gpsSn,
      row.tabletSn,
      row.cameraSn,
      row.engineHours,
      row.odometer,
      row.status,
    ].join(','))

    const csv = [header.join(','), ...lines].join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'vehicles-export.csv'
    link.click()
    URL.revokeObjectURL(url)
  }

  async function handleRegisterTruck(e) {
    e.preventDefault()
    if (!token || !truckResource) return
    setTruckSaving(true)
    setTruckMessage('')
    try {
      const payload = {
        license_plate: truckForm.license_plate.trim(),
        make: truckForm.make.trim(),
        model: truckForm.model.trim(),
        year: Number(truckForm.year),
        capacity_tons: Number(truckForm.capacity_tons),
        height_m: truckForm.height_m === '' ? null : Number(truckForm.height_m),
        length_m: truckForm.length_m === '' ? null : Number(truckForm.length_m),
        latitude: truckForm.latitude === '' ? null : Number(truckForm.latitude),
        longitude: truckForm.longitude === '' ? null : Number(truckForm.longitude),
      }
      await apiRequest('/trucks/', { method: 'POST', token, body: payload })
      await fetchResource(truckResource)
      if (driverResource) await fetchResource(driverResource)
      setTruckMessage(t('Truck registered successfully.'))
      setTruckForm({
        license_plate: '',
        make: '',
        model: '',
        year: new Date().getFullYear(),
        capacity_tons: 20,
        height_m: '',
        length_m: '',
        latitude: '',
        longitude: '',
      })
    } catch (err) {
      setTruckMessage(err.message)
    } finally {
      setTruckSaving(false)
    }
  }

  const activeCount = vehicleRows.filter((row) => row.status === 'active').length
  const idleCount = vehicleRows.length - activeCount
  const assignedCount = vehicleRows.filter((row) => row.driverId !== '').length
  const eldConnectedCount = vehicleRows.filter((row) => eldConnections.some((item) => item.truck_id === row.id)).length
  const readinessPct = vehicleRows.length ? (activeCount / vehicleRows.length) * 100 : 0
  const shareOfTotal = (n) => (vehicleRows.length ? Math.round((n / vehicleRows.length) * 100) : 0)
  const hasActiveFilters = Boolean(queryFleet.trim() || queryVin.trim() || statusFilter !== 'all')
  const clearFilters = () => { setQueryFleet(''); setQueryVin(''); setStatusFilter('all') }

  useEffect(() => {
    if (!showRegisterTruck) return undefined
    const onKey = (e) => { if (e.key === 'Escape' && !truckSaving) setShowRegisterTruck(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [showRegisterTruck, truckSaving])


  if (vehicleId) {
    return (
      <div className="grid h-svh overflow-hidden bg-portal-deep text-ink md:grid-cols-[auto_minmax(0,1fr)]">
        <FleetPortalRail railCollapsed={railCollapsed} setRailCollapsed={setRailCollapsed} currentPath="/vehicles" navigate={navigate} handleLogout={handleLogout} />
        <section className="min-w-0 min-h-0 overflow-auto px-4 pb-5 pt-16 md:p-6" tabIndex={0} aria-label={t('Vehicles')}>
          <button type="button" onClick={() => navigate('/vehicles')} className="mb-5 text-sm text-accent">{t('Back to vehicles')}</button>
          {!selectedTruck ? (
            <p role="status">{resources.trucks?.error || (resources.trucks?.loading ? t('Loading vehicle...') : t('Vehicle not found.'))}</p>
          ) : (
            <>
              <h1 className="font-head text-2xl font-semibold">{selectedTruck.license_plate}</h1>
              <p className="mt-1 text-sm text-muted">{selectedTruck.year} {selectedTruck.make} {selectedTruck.model}</p>
              <section aria-labelledby="vehicle-eld-heading" className="mt-6 max-w-4xl min-w-0 rounded-xl border border-border bg-card p-4 sm:p-5">
                <h2 id="vehicle-eld-heading" className="font-head text-lg font-semibold">{t('ELD integration')}</h2>
                <p className="mt-1 text-sm text-muted">{t('Manage the ELD provider and API credentials for this vehicle.')}</p>
                {eldMessage && <p role="status" className="mt-3 text-sm text-accent-hot">{eldMessage}</p>}
                {!eldLoaded ? (
                  <div className="mt-4">
                    <p className="text-sm text-muted">{t('ELD connections are not loaded.')}</p>
                    <button type="button" onClick={() => loadEld().catch((err) => setEldMessage(err.message || t('Unable to load ELD connections')))} className="mt-2 text-sm text-accent">{t('Retry')}</button>
                  </div>
                ) : selectedConnection && !editingEld ? (
                  <div className="mt-4 space-y-2 text-sm">
                    <p>{t('Provider')}: {eldProviders.find((provider) => provider.id === selectedConnection.provider)?.name || selectedConnection.provider}</p>
                    <p>{t('Status')}: {selectedConnection.status}</p>
                    <p>{t('Provider vehicle ID')}: {selectedConnection.external_vehicle_id}</p>
                    {selectedConnection.token_hint && <p>{t('API credentials')}: {selectedConnection.token_hint}</p>}
                    {selectedConnection.last_error && <p className="text-accent-hot">{selectedConnection.last_error}</p>}
                    <div className="flex flex-wrap gap-3 pt-2">
                      <button type="button" disabled={eldBusy} onClick={() => vehicleEldAction(selectedConnection, 'sync')} className="text-accent disabled:opacity-45">{t('Sync')}</button>
                      <button type="button" disabled={eldBusy} onClick={() => vehicleEldAction(selectedConnection, 'test')} className="text-accent disabled:opacity-45">{t('Test')}</button>
                      {selectedConnection.auth_method !== 'terminal' && <button type="button" disabled={eldBusy} onClick={() => {
                        setEldMessage('')
                        setEldForm({ provider: selectedConnection.provider, api_token: '', external_vehicle_id: selectedConnection.external_vehicle_id, account_id: selectedConnection.account_id || '', api_base_url: selectedConnection.api_base_url || '' })
                        setEditingEld(true)
                      }} className="text-accent disabled:opacity-45">{t('Update API credentials')}</button>}
                      <button type="button" disabled={eldBusy} onClick={() => vehicleEldAction(selectedConnection, 'disconnect')} className="text-accent-hot disabled:opacity-45">{t('Disconnect or change provider')}</button>
                    </div>
                    <p className="text-xs text-muted">{t('Changing providers requires disconnecting first. Disconnecting removes this connection and its imported ELD data.')}</p>
                  </div>
                ) : (
                  <form onSubmit={connectVehicleEld} className="mt-4">
                    {!editingEld && <p className="mb-2 text-sm font-semibold">{t('Not connected')}</p>}
                    <p className="mb-3 text-sm text-muted">{t('Enter this vehicle’s ID from the ELD provider, not the hardware serial number. Only records for this ID will be imported.')}</p>
                    <div className="grid min-w-0 gap-3 sm:grid-cols-2 [&_input]:min-w-0 [&_input]:rounded-md [&_input]:border [&_input]:border-border [&_input]:bg-dark/40 [&_input]:px-3 [&_input]:py-2 [&_input]:text-sm [&_input]:text-ink [&_label]:min-w-0">
                      <label className="text-xs text-muted">{t('ELD provider')}
                        <select disabled={editingEld} className="mt-1 w-full rounded-md border border-border bg-dark/40 px-3 py-2 text-sm text-ink" value={eldForm.provider} onChange={(e) => setEldForm((f) => ({ ...f, provider: e.target.value, api_token: '', account_id: '', api_base_url: '' }))}>
                          {eldProviders.map((provider) => <option key={provider.id} value={provider.id}>{provider.name}</option>)}
                        </select>
                      </label>
                      <label className="text-xs text-muted">{t('Provider vehicle ID')}
                        <input required disabled={editingEld} className="mt-1 w-full" value={eldForm.external_vehicle_id} onChange={(e) => setEldForm((f) => ({ ...f, external_vehicle_id: e.target.value }))} />
                      </label>
                      {eldForm.provider !== 'rockeld' && <label className="text-xs text-muted">{t('Developer API credentials')}
                        <input required minLength={8} type="password" autoComplete="new-password" className="mt-1 w-full" placeholder={eldForm.provider === 'geotab' ? 'username:password' : t('API token or key')} value={eldForm.api_token} onChange={(e) => setEldForm((f) => ({ ...f, api_token: e.target.value }))} />
                      </label>}
                      {eldForm.provider === 'geotab' && <label className="text-xs text-muted">{t('Geotab database')}<input required className="mt-1 w-full" value={eldForm.account_id} onChange={(e) => setEldForm((f) => ({ ...f, account_id: e.target.value }))} /></label>}
                      {eldForm.provider === 'other' && <label className="text-xs text-muted">{t('API base URL')}<input required type="url" className="mt-1 w-full" value={eldForm.api_base_url} onChange={(e) => setEldForm((f) => ({ ...f, api_base_url: e.target.value }))} /></label>}
                    </div>
                    {eldForm.provider === 'rockeld' && <p className="mt-3 text-xs text-muted">{t('Rock ELD is authorized through Terminal Link, not an API token.')}</p>}
                    {eldForm.provider === 'other' && <p className="mt-3 text-xs text-muted">{t('Other providers must support bearer-token authentication and a compatible vehicles API.')}</p>}
                    <div className="mt-4 flex gap-3">
                      <button type="submit" disabled={eldBusy || !eldProviders.length} className="rounded-md bg-accent px-3 py-2 text-xs font-semibold disabled:opacity-45">{eldBusy ? t('Saving…') : editingEld ? t('Save API credentials') : eldForm.provider === 'rockeld' ? t('Connect via Terminal') : t('Connect ELD')}</button>
                      {editingEld && <button type="button" disabled={eldBusy} onClick={() => { setEditingEld(false); setEldForm({ provider: 'samsara', api_token: '', external_vehicle_id: '', account_id: '', api_base_url: '' }) }} className="rounded-md border border-border px-3 py-2 text-xs">{t('Cancel')}</button>}
                    </div>
                  </form>
                )}
              </section>
            </>
          )}
        </section>
      </div>
    )
  }

  const ghostBtn = 'h-10 rounded-xl border border-border bg-card px-3.5 font-head text-xs font-semibold text-ink transition hover:-translate-y-px hover:border-border-strong focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-45'
  const primaryBtn = 'h-10 rounded-xl bg-gradient-to-br from-[#ff6a4d] to-[#ff4b2b] px-4 font-head text-xs font-bold text-white shadow-[0_10px_24px_rgba(255,75,43,0.3)] transition hover:-translate-y-px hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent active:translate-y-0 disabled:opacity-45'
  const searchInput = 'h-11 w-full rounded-xl border border-border bg-dark/20 pl-10 pr-10 text-sm text-ink outline-none transition placeholder:text-muted hover:border-border-strong focus:border-[#FF4B2B] focus:ring-2 focus:ring-[#FF4B2B]/25'
  const searchIcon = (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3" /></svg>
  )
  const clearBtn = (onClear, label) => (
    <button type="button" aria-label={label} onClick={onClear} className="absolute right-2 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-lg text-muted transition hover:bg-white/5 hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent">✕</button>
  )
  const statusPill = (row) => {
    const meta = VEHICLE_STATUS_META[row.status] ?? VEHICLE_STATUS_META.idle
    return (
      <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-head text-[11px] font-bold ${meta.pill}`}>
        <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: meta.color }} />
        {t(row.status === 'active' ? 'Active' : 'Idle')}
      </span>
    )
  }
  const eldCell = (row) => {
    const connection = eldConnections.find((item) => item.truck_id === row.id)
    return (
      <div className="min-w-0">
        <p className="break-words text-xs font-semibold text-ink">
          {!eldLoaded ? t('ELD status unavailable') : connection ? `${eldProviders.find((provider) => provider.id === connection.provider)?.name || connection.provider} · ${connection.status}` : t('Not connected')}
        </p>
        {eldLoaded && connection?.external_vehicle_id && <p className="mt-0.5 break-all font-mono text-[11px] text-muted">{t('Provider vehicle ID')}: {connection.external_vehicle_id}</p>}
        {eldLoaded && connection?.last_error && <p className="mt-0.5 break-words text-[11px] text-accent-hot">{connection.last_error}</p>}
        <p className="mt-0.5 break-all font-mono text-[11px] text-muted">GPS {row.gpsSn}</p>
      </div>
    )
  }
  const eldActions = (row) => {
    const connection = eldConnections.find((item) => item.truck_id === row.id)
    return (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs">
        <button type="button" aria-label={`${t('Manage ELD for')} ${row.vehicleId}`} onClick={() => navigate(`/vehicles/${row.id}`)} className="h-9 rounded-xl bg-gradient-to-br from-[#ff6a4d] to-[#ff4b2b] px-3.5 font-head text-xs font-bold text-white shadow-[0_8px_20px_rgba(255,75,43,0.28)] transition hover:-translate-y-px hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">{eldLoaded && !connection ? t('Connect ELD') : t('Manage ELD')}</button>
        {eldLoaded && connection && (
          <>
            <button type="button" disabled={eldBusy} onClick={() => vehicleEldAction(connection, 'sync')} className="font-semibold text-accent transition hover:underline disabled:opacity-45">{t('Sync')}</button>
            <button type="button" disabled={eldBusy} onClick={() => vehicleEldAction(connection, 'test')} className="font-semibold text-accent transition hover:underline disabled:opacity-45">{t('Test')}</button>
            <button type="button" disabled={eldBusy} onClick={() => vehicleEldAction(connection, 'disconnect')} className="font-semibold text-accent-hot transition hover:underline disabled:opacity-45">{t('Disconnect')}</button>
          </>
        )}
      </div>
    )
  }
  const driverSelect = (row) => (
    <select
      aria-label={`${t('Driver')} ${row.vehicleId}`}
      className="h-10 w-full min-w-0 rounded-xl border border-border bg-dark/25 px-2.5 text-sm text-ink outline-none transition hover:border-border-strong focus:border-[#FF4B2B] focus:ring-2 focus:ring-[#FF4B2B]/25 disabled:opacity-45"
      value={row.driverId}
      disabled={assigningTruckId === row.id}
      onChange={(e) => assignDriverToRow(row.id, e.target.value)}
    >
      <option value="">{t('Unassigned')}</option>
      {drivers.map((driver) => (
        <option key={driver.id} value={driver.id}>
          {driver.full_name}{driver.assigned_truck_label && driver.id !== row.driverId ? ` (${driver.assigned_truck_label})` : ''}
        </option>
      ))}
    </select>
  )
  const vehicleTile = (row) => {
    const meta = VEHICLE_STATUS_META[row.status] ?? VEHICLE_STATUS_META.idle
    return (
      <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br font-head text-[11px] font-bold ring-1 ring-inset ring-white/10 ${meta.tile}`} aria-hidden="true">
        {row.vehicleId.slice(0, 4)}
      </span>
    )
  }
  const emptyPanel = (heading, guidance, cta) => (
    <div className="drv-empty flex flex-col items-center px-6 py-14 text-center">
      <span className="drv-empty-ring grid h-[72px] w-[72px] place-items-center rounded-full text-accent">
        <RailItemIcon itemKey="vehicles" />
      </span>
      <h2 className="mt-5 font-head text-lg font-semibold text-ink">{heading}</h2>
      <p className="mt-1.5 max-w-md text-sm text-muted">{guidance}</p>
      {cta}
    </div>
  )

  return (
    <div className="fm-shell grid h-[100vh] h-svh max-h-[100vh] grid-cols-[auto_minmax(0,1fr)] overflow-hidden text-ink">
      <FleetPortalRail
        railCollapsed={railCollapsed}
        setRailCollapsed={setRailCollapsed}
        currentPath={location.pathname}
        navigate={navigate}
        handleLogout={handleLogout}
      />

      <section className="flex min-h-0 min-w-0 flex-col overflow-y-auto md:overflow-hidden">
        <header className="vehicles-page-header fm-topbar z-10 shrink-0 border-b border-border px-4 py-3 pr-[7.5rem] sm:px-6 sm:pr-[8rem] xl:px-8 xl:pr-[8rem]">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex min-w-0 items-center gap-3">
              <span className="fm-logo-tile grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-white"><RailItemIcon itemKey="vehicles" /></span>
              <div className="min-w-0">
                <p className="font-head text-[10px] font-bold uppercase tracking-[0.16em] text-muted">{t('Operations')} <span className="text-accent">/</span> {t('Assets')}</p>
                <h1 className="flex items-center gap-2 font-head text-[20px] font-semibold leading-tight tracking-[-0.01em] text-ink">
                  {assetType === 'vehicles' ? t('Vehicles') : t('Trailers')}
                  <span className="rounded-full border border-accent/25 bg-accent/10 px-2.5 py-0.5 font-head text-[11px] font-bold tabular-nums text-accent">{visibleRows.length}</span>
                </h1>
                <p className="hidden truncate text-[12px] text-muted lg:block">{t('Manage vehicles, ELD connections, and driver assignments across the fleet.')}</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className={`${ghostBtn} hidden !rounded-full sm:block`}>Liberte Trucking</button>
              <button type="button" className={`${ghostBtn} hidden !rounded-full md:block`}>{t('All Groups')}</button>
              <button type="button" className="grid h-10 w-10 place-items-center rounded-xl border border-border bg-card text-ink transition hover:-translate-y-px hover:border-border-strong focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" aria-label={t('Register Truck')} aria-expanded={showRegisterTruck} aria-controls="register-truck-form" onClick={() => setShowRegisterTruck((open) => !open)}><PlusIcon className="h-5 w-5" aria-hidden="true" /></button>
              <span className="drv-bell">
                <AssignmentNotifications token={token} trucks={trucks} drivers={drivers} fetchResources={refreshAssignmentData} />
              </span>
              <span className="ml-1 hidden items-center gap-2 xl:flex">
                <span className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-[#ff6a4d] to-[#ff4b2b] font-head text-[11px] font-bold text-white" aria-hidden="true">BC</span>
                <span className="font-head text-xs font-semibold text-ink">Bourlaye Coulibaly</span>
              </span>
            </div>
          </div>
        </header>

        <div className="fleet-manager-scroll min-h-0 flex-none px-4 py-4 sm:px-6 md:flex-1 md:overflow-y-auto md:overscroll-contain lg:py-5 xl:px-8" tabIndex={0} aria-label={t('Vehicles')}>
          <div className="mx-auto flex w-full max-w-[1680px] flex-col gap-4 pb-8">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-[repeat(4,minmax(0,1fr))_minmax(280px,1.25fr)]">
              {[
                { label: 'Total vehicles', value: vehicleRows.length, color: '#38bdf8', share: vehicleRows.length ? 100 : 0, sub: t('{n} with a driver assigned', { n: assignedCount }), icon: 'M1 8h13v8H1zM14 11h4l3 3v2h-7zM5.5 19a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM17.5 19a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z' },
                { label: 'Active', value: activeCount, color: '#33d17a', share: shareOfTotal(activeCount), sub: t('{n}% of all vehicles', { n: shareOfTotal(activeCount) }), icon: 'M13 2 4.5 13.5H11L9.5 22 19 10h-6.5L13 2z' },
                { label: 'Idle', value: idleCount, color: '#e39a12', share: shareOfTotal(idleCount), sub: t('Parked or awaiting dispatch'), icon: 'M12 8v4l3 3M12 22a10 10 0 1 1 0-20 10 10 0 0 1 0 20z' },
                { label: 'ELD connected', value: eldConnectedCount, color: '#0e9c8a', share: shareOfTotal(eldConnectedCount), sub: t('{n} of {total} vehicles linked', { n: eldConnectedCount, total: vehicleRows.length }), icon: 'M9 17H7a5 5 0 0 1 0-10h2M15 7h2a5 5 0 0 1 0 10h-2M8 12h8' },
              ].map((stat, i) => (
                <article key={stat.label} className="fm-card fm-stat px-5 py-4" style={{ '--fm-delay': `${i * 60}ms` }}>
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
              <article className="fm-card fm-stat flex items-center gap-4 px-5 py-4 sm:col-span-2 xl:col-span-1" style={{ '--fm-delay': '240ms' }} aria-label={t('Fleet readiness')}>
                <ReadinessDonut pct={readinessPct} />
                <div className="min-w-0">
                  <p className="font-head text-sm font-semibold text-ink">{t('Fleet readiness')}</p>
                  <p className="mt-0.5 text-xs text-muted">{vehicleRows.length ? t('{active} of {total} vehicles active', { active: activeCount, total: vehicleRows.length }) : t('No vehicles yet')}</p>
                  <ul className="mt-2.5 space-y-1 text-xs text-muted">
                    <li className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-green" />{t('Active')} · <span className="tabular-nums text-ink">{activeCount}</span></li>
                    <li className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-accent-hot" />{t('Idle')} · <span className="tabular-nums text-ink">{idleCount}</span></li>
                    <li className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-[#0e9c8a]" />{t('ELD connected')} · <span className="tabular-nums text-ink">{eldConnectedCount}</span></li>
                  </ul>
                </div>
              </article>
            </div>

            {assignMessage && <p role="status" className="fm-rise rounded-2xl border border-green/30 bg-green/10 px-4 py-3 text-sm text-green">{assignMessage}</p>}
            {eldMessage && <p role="status" className="fm-rise rounded-2xl border border-accent-hot/30 bg-accent-hot/10 px-4 py-3 text-sm text-accent-hot">{eldMessage}</p>}
            {truckMessage && !showRegisterTruck && <p role="status" className="fm-rise rounded-2xl border border-green/30 bg-green/10 px-4 py-3 text-sm text-green">{truckMessage}</p>}

            <div className="fm-card flex flex-col gap-3 p-3" style={{ '--fm-delay': '80ms' }}>
              <div className="flex flex-col gap-3 xl:flex-row xl:items-center">
                <div className="relative min-w-0 flex-1">
                  {searchIcon}
                  <input className={searchInput} placeholder={t('Search by Vehicle ID, ELD provider ID or GPS S/N')} value={queryFleet} onChange={(e) => setQueryFleet(e.target.value)} aria-label={t('Search by Vehicle ID, ELD provider ID or GPS S/N')} />
                  {queryFleet && clearBtn(() => setQueryFleet(''), t('Clear search'))}
                </div>
                <div className="relative min-w-0 flex-1 xl:max-w-[320px]">
                  {searchIcon}
                  <input className={searchInput} placeholder={t('Search by VIN')} value={queryVin} onChange={(e) => setQueryVin(e.target.value)} aria-label={t('Search by VIN')} />
                  {queryVin && clearBtn(() => setQueryVin(''), t('Clear search'))}
                </div>
                <select
                  aria-label={t('All Status')}
                  className="h-11 shrink-0 rounded-xl border border-border bg-dark/25 px-3 text-sm text-ink outline-none transition hover:border-border-strong focus:border-[#FF4B2B] focus:ring-2 focus:ring-[#FF4B2B]/25"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                >
                  <option value="all">{t('All Status')}</option>
                  <option value="active">{t('Active')}</option>
                  <option value="idle">{t('Idle')}</option>
                </select>
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" className={ghostBtn} onClick={exportRows}>{t('Export')}</button>
                  <button type="button" className={ghostBtn} onClick={() => truckResource && fetchResource(truckResource)} disabled={!token || !truckResource}>{t('Refresh')}</button>
                  <button type="button" className={primaryBtn} onClick={refreshAllResources} disabled={!token}>{t('Sync')}</button>
                  <button type="button" className={primaryBtn} aria-expanded={showRegisterTruck} aria-controls="register-truck-form" onClick={() => setShowRegisterTruck((open) => !open)}>+ {t('Register Truck')}</button>
                </div>
              </div>
              <div className="relative grid w-full max-w-[420px] grid-cols-2 rounded-2xl border border-border bg-dark/25 p-1" role="tablist" aria-label={t('Asset type')}>
                <span className="veh-tab-pill" style={{ transform: `translateX(${assetType === 'trailers' ? 100 : 0}%)` }} aria-hidden="true" />
                {[
                  { id: 'vehicles', label: 'Vehicles', count: vehicleRows.length },
                  { id: 'trailers', label: 'Trailers', count: 0 },
                ].map((tab) => (
                  <button
                    type="button"
                    key={tab.id}
                    role="tab"
                    aria-selected={assetType === tab.id}
                    className={`relative z-[1] flex h-9 items-center justify-center gap-1.5 rounded-xl px-3 font-head text-xs font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${assetType === tab.id ? 'text-ink' : 'text-muted hover:text-ink'}`}
                    onClick={() => setAssetType(tab.id)}
                  >
                    {t(tab.label)}
                    <span className={`rounded-full px-1.5 py-px font-head text-[10px] font-bold tabular-nums ${assetType === tab.id ? 'bg-accent/20 text-accent' : 'bg-dark/40 text-muted'}`}>{tab.count}</span>
                  </button>
                ))}
              </div>
            </div>

            <section className="fm-card overflow-hidden" style={{ '--fm-delay': '140ms' }} aria-label={assetType === 'vehicles' ? t('Vehicle roster') : t('Trailers')}>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
                <div className="flex items-center gap-3">
                  <span className="fm-head-tile"><RailItemIcon itemKey="vehicles" /></span>
                  <div>
                    <h2 className="font-head text-[15px] font-semibold text-ink">{assetType === 'vehicles' ? t('Vehicle roster') : t('Trailers')}</h2>
                    <p className="text-xs text-muted">{t('{n} shown', { n: visibleRows.length })}</p>
                  </div>
                </div>
                <button type="button" className={ghostBtn} onClick={() => truckResource && fetchResource(truckResource)} disabled={!token || !truckResource}>{t('Refresh')}</button>
              </div>

              {visibleRows.length === 0 ? (
                assetType === 'trailers'
                  ? emptyPanel(t('No trailers yet'), t('Trailer view is ready. Connect trailer data to display records.'), null)
                  : vehicleRows.length === 0
                    ? emptyPanel(
                      t('No vehicles yet'),
                      t('Register your first truck to start tracking, ELD sync, and driver assignments.'),
                      <button type="button" className={`${primaryBtn} mt-5`} onClick={() => setShowRegisterTruck(true)}>+ {t('Register Truck')}</button>,
                    )
                    : emptyPanel(
                      t('No vehicles match current filters.'),
                      t('Try a different search or clear the filters to see the full fleet.'),
                      hasActiveFilters ? <button type="button" className={`${ghostBtn} mt-5`} onClick={clearFilters}>{t('Clear search and filters')}</button> : null,
                    )
              ) : (
                <>
                  <div className="fleet-manager-scroll hidden max-h-[640px] overflow-auto xl:block">
                    <table className="w-full min-w-[1080px] border-collapse text-left text-sm">
                      <thead>
                        <tr>
                          {[t('Vehicle'), t('Status'), t('Driver'), 'VIN', t('ELD / GPS'), t('Location'), t('Actions')].map((head) => (
                            <th key={head} className="drv-th px-4 py-3 font-head text-[11px] font-semibold uppercase tracking-wider text-muted">{head}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {visibleRows.map((row, i) => (
                          <tr key={row.id} className={`drv-row border-b border-border/50 transition hover:bg-white/[0.03] ${i % 2 ? 'bg-dark/15' : ''}`} style={{ '--drv-delay': `${Math.min(i, 12) * 35}ms` }}>
                            <td className="px-4 py-3">
                              <div className="flex min-w-0 items-center gap-3">
                                {vehicleTile(row)}
                                <div className="min-w-0">
                                  <h3 id={`vehicle-${row.id}`} className="truncate font-head text-sm font-semibold">
                                    <button type="button" onClick={() => navigate(`/vehicles/${row.id}`)} className="text-left text-ink transition hover:text-accent hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent">{row.vehicleId}</button>
                                  </h3>
                                  <p className="truncate text-xs text-muted">{row.makeModel || '—'}</p>
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-3">{statusPill(row)}</td>
                            <td className="min-w-[190px] px-4 py-3">{driverSelect(row)}</td>
                            <td className="px-4 py-3 font-mono text-xs text-body">{row.vin || '—'}</td>
                            <td className="min-w-[200px] px-4 py-3">{eldCell(row)}</td>
                            <td className="px-4 py-3 font-mono text-xs text-muted">{row.location}</td>
                            <td className="px-4 py-3">{eldActions(row)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="grid gap-3 p-3 sm:grid-cols-2 xl:hidden">
                    {visibleRows.map((row, i) => (
                      <article key={row.id} aria-labelledby={`vehicle-card-${row.id}`} className="drv-row fm-tile min-w-0 rounded-2xl p-4" style={{ '--drv-delay': `${Math.min(i, 12) * 35}ms` }}>
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-3">
                            {vehicleTile(row)}
                            <div className="min-w-0">
                              <h3 id={`vehicle-card-${row.id}`} className="truncate font-head text-sm font-semibold">
                                <button type="button" onClick={() => navigate(`/vehicles/${row.id}`)} className="text-left text-ink transition hover:text-accent hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent">{row.vehicleId}</button>
                              </h3>
                              <p className="truncate text-xs text-muted">{row.makeModel || '—'}</p>
                            </div>
                          </div>
                          {statusPill(row)}
                        </div>
                        <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                          <div className="fm-chip rounded-xl px-3 py-2"><p className="text-muted">VIN</p><p className="mt-0.5 break-all font-mono text-ink">{row.vin || '—'}</p></div>
                          <div className="fm-chip rounded-xl px-3 py-2"><p className="text-muted">{t('Location')}</p><p className="mt-0.5 font-mono text-ink">{row.location}</p></div>
                          <div className="fm-chip rounded-xl px-3 py-2"><p className="text-muted">{t('Odometer')}</p><p className="mt-0.5 tabular-nums text-ink">{row.odometer.toLocaleString()} mi</p></div>
                          <div className="fm-chip rounded-xl px-3 py-2"><p className="text-muted">{t('Engine Hours')}</p><p className="mt-0.5 tabular-nums text-ink">{row.engineHours.toLocaleString()} hrs</p></div>
                        </div>
                        <div className="mt-3">{eldCell(row)}</div>
                        <label className="mt-3 block text-xs text-muted">{t('Driver')}<span className="mt-1 block">{driverSelect(row)}</span></label>
                        <div className="mt-3">{eldActions(row)}</div>
                      </article>
                    ))}
                  </div>
                </>
              )}
            </section>
          </div>
        </div>

        {showRegisterTruck && (
          <div className="drv-overlay fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-sm" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget && !truckSaving) setShowRegisterTruck(false) }}>
            <form
              id="register-truck-form"
              role="dialog"
              aria-modal="true"
              aria-labelledby="register-truck-heading"
              className="drv-drawer flex h-full w-full max-w-[560px] flex-col overflow-hidden rounded-l-3xl border-l border-border bg-card shadow-2xl"
              onSubmit={handleRegisterTruck}
            >
              <div className="fm-topbar sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-border px-5 py-4">
                <div className="flex items-center gap-3">
                  <span className="fm-logo-tile grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-white"><RailItemIcon itemKey="vehicles" /></span>
                  <div>
                    <h2 id="register-truck-heading" className="font-head text-lg font-semibold text-ink">{t('Register Truck')}</h2>
                    <p className="text-xs text-muted">{t('Add a vehicle to your fleet.')}</p>
                  </div>
                </div>
                <button type="button" aria-label={t('Close')} disabled={truckSaving} onClick={() => setShowRegisterTruck(false)} className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-border bg-card text-muted transition hover:-translate-y-px hover:border-border-strong hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-45">✕</button>
              </div>
              <div className="fleet-manager-scroll min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-5 [&_input]:h-11 [&_input]:w-full [&_input]:min-w-0 [&_input]:rounded-xl [&_input]:border [&_input]:border-border [&_input]:bg-dark/20 [&_input]:px-3.5 [&_input]:text-sm [&_input]:text-ink [&_input]:outline-none [&_input]:transition [&_input]:placeholder:text-muted hover:[&_input]:border-border-strong focus:[&_input]:border-[#FF4B2B] focus:[&_input]:ring-2 focus:[&_input]:ring-[#FF4B2B]/25">
                <fieldset className="fm-tile min-w-0 rounded-2xl p-4">
                  <legend className="px-1 font-head text-sm font-semibold text-ink">{t('Vehicle details')}</legend>
                  <p className="mb-3 text-xs text-muted">{t('Identify the vehicle in your fleet.')}</p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <input required placeholder={t('License plate')} value={truckForm.license_plate} onChange={(e) => setTruckForm((f) => ({ ...f, license_plate: e.target.value }))} />
                    <input required placeholder={t('Make')} value={truckForm.make} onChange={(e) => setTruckForm((f) => ({ ...f, make: e.target.value }))} />
                    <input required placeholder={t('Model')} value={truckForm.model} onChange={(e) => setTruckForm((f) => ({ ...f, model: e.target.value }))} />
                    <input required type="number" min="1980" max="2100" placeholder={t('Year')} value={truckForm.year} onChange={(e) => setTruckForm((f) => ({ ...f, year: e.target.value }))} />
                  </div>
                </fieldset>
                <fieldset className="fm-tile min-w-0 rounded-2xl p-4">
                  <legend className="px-1 font-head text-sm font-semibold text-ink">{t('Capacity and dimensions')}</legend>
                  <p className="mb-3 text-xs text-muted">{t('Record the vehicle capacity and optional dimensions.')}</p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <input required type="number" min="0" step="0.1" placeholder={t('Capacity tons')} value={truckForm.capacity_tons} onChange={(e) => setTruckForm((f) => ({ ...f, capacity_tons: e.target.value }))} />
                    <input type="number" min="0" step="0.01" placeholder={t('Height (m) optional')} value={truckForm.height_m} onChange={(e) => setTruckForm((f) => ({ ...f, height_m: e.target.value }))} />
                    <input type="number" min="0" step="0.01" placeholder={t('Length (m) optional')} value={truckForm.length_m} onChange={(e) => setTruckForm((f) => ({ ...f, length_m: e.target.value }))} />
                  </div>
                </fieldset>
                <fieldset className="fm-tile min-w-0 rounded-2xl p-4">
                  <legend className="px-1 font-head text-sm font-semibold text-ink">{t('Initial location')}</legend>
                  <p className="mb-3 text-xs text-muted">{t('Optionally set the starting coordinates.')}</p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <input type="number" step="0.000001" placeholder={t('Latitude optional')} value={truckForm.latitude} onChange={(e) => setTruckForm((f) => ({ ...f, latitude: e.target.value }))} />
                    <input type="number" step="0.000001" placeholder={t('Longitude optional')} value={truckForm.longitude} onChange={(e) => setTruckForm((f) => ({ ...f, longitude: e.target.value }))} />
                  </div>
                </fieldset>
                {truckMessage && <p role="status" className="rounded-2xl border border-green/30 bg-green/10 px-4 py-3 text-sm text-green">{truckMessage}</p>}
              </div>
              <div className="sticky bottom-0 flex items-center justify-end gap-2 border-t border-border bg-card px-5 py-4">
                <button type="button" className={ghostBtn} disabled={truckSaving} onClick={() => setShowRegisterTruck(false)}>{t('Cancel')}</button>
                <button type="submit" className={primaryBtn} disabled={truckSaving}>{truckSaving ? t('Registering...') : t('Register Truck')}</button>
              </div>
            </form>
          </div>
        )}
      </section>
    </div>
  )
}

export function HistoryPage({ token, resources, refreshAllResources, handleLogout, fetchResource }) {
  const location = useLocation()
  const navigate = useNavigate()
  const { historyId } = useParams()
  const [railCollapsed, setRailCollapsed] = useState(false)
  const [queryText, setQueryText] = useState('')
  const [eventType, setEventType] = useState('all')

  const truckResource = RESOURCE_CONFIG.find((r) => r.key === 'trucks')
  const tripResource = RESOURCE_CONFIG.find((r) => r.key === 'trips')
  const maintenanceResource = RESOURCE_CONFIG.find((r) => r.key === 'maintenance')
  const iftaResource = RESOURCE_CONFIG.find((r) => r.key === 'ifta')

  const trucks = resources.trucks?.items ?? []
  const trips = resources.trips?.items ?? []
  const maintenance = resources.maintenance?.items ?? []
  const ifta = resources.ifta?.items ?? []

  const t = useT()
  const locale = useLocale()

  useEffect(() => {
    if (!token) return
    if (truckResource) fetchResource(truckResource)
    if (tripResource) fetchResource(tripResource)
    if (maintenanceResource) fetchResource(maintenanceResource)
    if (iftaResource) fetchResource(iftaResource)
  }, [token, fetchResource, truckResource, tripResource, maintenanceResource, iftaResource])

  const truckById = useMemo(() => {
    const map = new Map()
    trucks.forEach((truck) => {
      map.set(Number(truck.id), truck)
    })
    return map
  }, [trucks])

  const historyRows = useMemo(() => {
    const tripRows = trips.map((trip, index) => {
      const truck = truckById.get(Number(trip.truck_id))
      const plate = truck?.license_plate ?? `TRIP-${trip.id ?? index + 1}`
      const when = trip.actual_departure ?? trip.scheduled_departure ?? trip.created_at ?? ''
      return {
        id: `trip-${trip.id ?? index}`,
        hasStableId: trip.id != null,
        source: trip,
        at: when,
        event: 'Trip',
        vehicle: plate,
        details: `${trip.origin ?? 'Unknown'} -> ${trip.destination ?? 'Unknown'}`,
        status: trip.status ?? 'scheduled',
        reference: `TRP-${trip.id ?? index + 1}`,
      }
    })

    const maintenanceRows = maintenance.map((entry, index) => {
      const truck = truckById.get(Number(entry.truck_id))
      const plate = truck?.license_plate ?? `MNT-${entry.id ?? index + 1}`
      return {
        id: `maintenance-${entry.id ?? index}`,
        hasStableId: entry.id != null,
        source: entry,
        at: entry.service_date ?? entry.created_at ?? '',
        event: 'Maintenance',
        vehicle: plate,
        details: `${entry.service_type ?? 'Service'} at ${entry.vendor ?? 'Vendor N/A'}`,
        status: 'completed',
        reference: `MNT-${entry.id ?? index + 1}`,
      }
    })

    const iftaRows = ifta.map((report, index) => {
      const truck = truckById.get(Number(report.truck_id))
      const plate = truck?.license_plate ?? `IFTA-${report.id ?? index + 1}`
      return {
        id: `ifta-${report.id ?? index}`,
        hasStableId: report.id != null,
        source: report,
        at: report.period_end ?? report.created_at ?? '',
        event: 'IFTA',
        vehicle: plate,
        details: `${report.jurisdiction ?? 'N/A'} | ${Number(report.miles_driven ?? 0).toLocaleString()} mi`,
        status: 'filed',
        reference: `IFT-${report.id ?? index + 1}`,
      }
    })

    return [...tripRows, ...maintenanceRows, ...iftaRows]
      .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
  }, [trips, maintenance, ifta, truckById])

  const filteredRows = useMemo(() => {
    const q = queryText.trim().toLowerCase()
    return historyRows.filter((row) => {
      const matchesQuery = !q
        || `${row.vehicle} ${row.event} ${row.details} ${row.reference}`.toLowerCase().includes(q)
      const matchesType = eventType === 'all' || row.event.toLowerCase() === eventType
      return matchesQuery && matchesType
    })
  }, [historyRows, queryText, eventType])

  function formatAt(value) {
    if (!value) return t('N/A')
    const d = new Date(value)
    if (Number.isNaN(d.getTime())) return value
    return d.toLocaleString(locale)
  }

  function exportRows() {
    const header = ['Date / Time', 'Event', 'Vehicle', 'Details', 'Status', 'Reference']
    const lines = filteredRows.map((row) => [
      formatAt(row.at), row.event, row.vehicle, row.details, row.status, row.reference,
    ].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))

    const csv = [header.join(','), ...lines].join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'history-export.csv'
    link.click()
    URL.revokeObjectURL(url)
  }

  const selectedHistory = historyRows.find((row) => row.hasStableId && row.id === historyId)
  const historyResourceKey = historyId?.startsWith('trip-') ? 'trips'
    : historyId?.startsWith('maintenance-') ? 'maintenance'
      : historyId?.startsWith('ifta-') ? 'ifta' : null
  const selectedResource = historyResourceKey ? resources[historyResourceKey] : null

  const tripCount = historyRows.filter((row) => row.event === 'Trip').length
  const maintenanceCount = historyRows.filter((row) => row.event === 'Maintenance').length
  const iftaCount = historyRows.filter((row) => row.event === 'IFTA').length
  const shownPct = historyRows.length ? (filteredRows.length / historyRows.length) * 100 : 0
  const shareOfTotal = (n) => (historyRows.length ? Math.round((n / historyRows.length) * 100) : 0)
  const hasActiveFilters = Boolean(queryText.trim() || eventType !== 'all')
  const clearFilters = () => { setQueryText(''); setEventType('all') }
  const historyResources = [resources.trucks, resources.trips, resources.maintenance, resources.ifta]
  const isLoading = historyResources.some((resource) => resource?.loading)
  const loadErrors = [...new Set(historyResources.map((resource) => resource?.error).filter(Boolean))]
  const latestRow = historyRows[0]

  const EVENT_META = {
    Trip: { color: '#38bdf8', tile: 'from-sky-500/35 to-blue-700/35 text-sky-300', icon: 'M9 20H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3m6 17h5a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2h-5m-6 17v-4m6 4v-4M9 7h6M9 11h6' },
    Maintenance: { color: '#e39a12', tile: 'from-amber-500/35 to-orange-700/35 text-amber-300', icon: 'M14.7 6.3a4.5 4.5 0 0 0-6 6L3 18l3 3 5.7-5.7a4.5 4.5 0 0 0 6-6L14 13l-3-3 3.7-3.7z' },
    IFTA: { color: '#0e9c8a', tile: 'from-teal-500/35 to-emerald-700/35 text-teal-300', icon: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M9 13h6M9 17h6' },
  }
  const statusPill = (status) => {
    const key = String(status ?? '').toLowerCase()
    const meta = ['completed', 'filed', 'active', 'delivered'].includes(key)
      ? { pill: 'bg-green/15 text-green ring-green/25', dot: '#33d17a' }
      : ['cancelled', 'canceled', 'failed', 'rejected'].includes(key)
        ? { pill: 'bg-red-500/15 text-red-400 ring-red-400/25', dot: '#f87171' }
        : ['in_transit', 'on_route', 'moving', 'scheduled', 'pending'].includes(key)
          ? { pill: 'bg-sky-500/15 text-sky-300 ring-sky-400/25', dot: '#38bdf8' }
          : { pill: 'bg-accent/15 text-accent ring-accent/25', dot: '#ff6a4d' }
    return (
      <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 font-head text-[11px] font-bold capitalize ring-1 ring-inset ${meta.pill}`}>
        <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: meta.dot }} aria-hidden="true" />
        {t(status)}
      </span>
    )
  }
  const eventIcon = (event, className = 'h-[18px] w-[18px]') => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true"><path d={(EVENT_META[event] ?? EVENT_META.Trip).icon} /></svg>
  )
  const dayLabel = (value) => {
    if (!value) return t('N/A')
    const d = new Date(value)
    if (Number.isNaN(d.getTime())) return value
    return d.toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  }
  const timeLabel = (value) => {
    if (!value) return t('N/A')
    const d = new Date(value)
    if (Number.isNaN(d.getTime())) return value
    return d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })
  }
  const groupedRows = useMemo(() => {
    const groups = []
    const byDay = new Map()
    filteredRows.forEach((row) => {
      const label = dayLabel(row.at)
      if (!byDay.has(label)) {
        const group = { label, rows: [] }
        byDay.set(label, group)
        groups.push(group)
      }
      byDay.get(label).rows.push(row)
    })
    return groups
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filteredRows, locale])

  const ghostBtn = 'h-10 rounded-xl border border-border bg-card px-3.5 font-head text-xs font-semibold text-ink transition hover:-translate-y-px hover:border-border-strong focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-45'
  const primaryBtn = 'h-10 rounded-xl bg-gradient-to-br from-[#ff6a4d] to-[#ff4b2b] px-4 font-head text-xs font-bold text-white shadow-[0_10px_24px_rgba(255,75,43,0.3)] transition hover:-translate-y-px hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent active:translate-y-0 disabled:opacity-45'
  const iconBtn = 'grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-border bg-card text-ink transition hover:-translate-y-px hover:border-border-strong focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent'
  const headerActions = (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className={`${ghostBtn} hidden !rounded-full sm:block`} onClick={() => navigate('/portal')}>Liberte Trucking</button>
      <button type="button" className={`${ghostBtn} hidden !rounded-full md:block`} onClick={() => setEventType('all')}>{t('All Groups')}</button>
      <button type="button" className={iconBtn} aria-label={t('Add')} onClick={() => navigate('/portal')}><PlusIcon className="h-5 w-5" aria-hidden="true" /></button>
      <button type="button" className={iconBtn} aria-label={t('Notifications')} onClick={() => setEventType('maintenance')}><BellIcon className="h-5 w-5" aria-hidden="true" /></button>
      <span className="ml-1 hidden items-center gap-2 xl:flex">
        <span className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-[#ff6a4d] to-[#ff4b2b] font-head text-[11px] font-bold text-white" aria-hidden="true">BC</span>
        <span className="font-head text-xs font-semibold text-ink">Bourlaye Coulibaly</span>
      </span>
    </div>
  )
  const emptyPanel = (heading, guidance, cta) => (
    <div className="drv-empty flex flex-col items-center px-6 py-14 text-center">
      <span className="drv-empty-ring grid h-[72px] w-[72px] place-items-center rounded-full text-accent" aria-hidden="true">
        <RailItemIcon itemKey="history" />
      </span>
      <h2 className="mt-5 font-head text-lg font-semibold text-ink">{heading}</h2>
      {guidance && <p className="mt-1.5 max-w-md text-sm text-muted">{guidance}</p>}
      {cta}
    </div>
  )
  const loadingPanel = (
    <div className="drv-empty flex flex-col items-center px-6 py-14 text-center" role="status" aria-live="polite">
      <span className="drv-empty-ring his-pulse grid h-[72px] w-[72px] place-items-center rounded-full text-accent" aria-hidden="true">
        <RailItemIcon itemKey="history" />
      </span>
      <p className="mt-5 text-sm text-muted">{t('Loading history...')}</p>
      <div className="mt-6 w-full max-w-md space-y-2.5" aria-hidden="true">
        {[92, 78, 86].map((width) => <div key={width} className="his-skeleton h-11 rounded-2xl" style={{ width: `${width}%` }} />)}
      </div>
    </div>
  )

  return (
    <div className="fm-shell grid h-[100vh] h-svh max-h-[100vh] grid-cols-[auto_minmax(0,1fr)] overflow-hidden text-ink">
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
              <span className="fm-logo-tile grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-white"><RailItemIcon itemKey="history" /></span>
              <div className="min-w-0">
                <p className="font-head text-[10px] font-bold uppercase tracking-[0.16em] text-muted">{t('Operations')} <span className="text-accent">/</span> {t('History')}</p>
                <h1 className="flex items-center gap-2 font-head text-[20px] font-semibold leading-tight tracking-[-0.01em] text-ink">
                  {historyId && selectedHistory ? selectedHistory.reference : t('History')}
                  <span className="rounded-full border border-accent/25 bg-accent/10 px-2.5 py-0.5 font-head text-[11px] font-bold tabular-nums text-accent">{historyId && selectedHistory ? t(selectedHistory.event) : filteredRows.length}</span>
                </h1>
                <p className="hidden truncate text-[12px] text-muted lg:block">{t('Trips, maintenance, and IFTA records across the fleet.')}</p>
              </div>
            </div>
            {headerActions}
          </div>
        </header>

        <div className="fleet-manager-scroll min-h-0 flex-none px-4 py-4 sm:px-6 md:flex-1 md:overflow-y-auto md:overscroll-contain lg:py-5 xl:px-8" tabIndex={0} aria-label={t('History')}>
          <div className="mx-auto flex w-full max-w-[1680px] flex-col gap-4 pb-8">
            {historyId ? <>
              <button type="button" onClick={() => navigate('/history')} className={`${ghostBtn} fm-rise inline-flex items-center gap-2 self-start`}>&larr; {t('History')}</button>
              {selectedHistory ? <>
                <section className="fm-card overflow-hidden" style={{ '--fm-delay': '60ms' }} aria-label={selectedHistory.reference}>
                  <div className="fm-hero relative overflow-hidden px-5 py-5 text-white sm:px-6">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="flex min-w-0 items-center gap-3.5">
                        <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br ring-1 ring-inset ring-white/15 ${(EVENT_META[selectedHistory.event] ?? EVENT_META.Trip).tile}`} aria-hidden="true">{eventIcon(selectedHistory.event, 'h-6 w-6')}</span>
                        <div className="min-w-0">
                          <p className="font-head text-[10px] font-bold uppercase tracking-[0.16em] text-white/65">{t(selectedHistory.event)}</p>
                          <p className="truncate font-head text-[22px] font-semibold leading-tight tracking-[-0.01em]">{selectedHistory.reference}</p>
                          <p className="mt-0.5 break-words text-[13px] text-white/75">{selectedHistory.details}</p>
                        </div>
                      </div>
                      {statusPill(selectedHistory.status)}
                    </div>
                    <div className="mt-4 flex flex-wrap gap-2 text-xs">
                      <span className="rounded-full bg-white/10 px-3 py-1.5 ring-1 ring-inset ring-white/15">{t('Vehicle')} · <span className="font-head font-semibold">{selectedHistory.vehicle}</span></span>
                      <span className="rounded-full bg-white/10 px-3 py-1.5 tabular-nums ring-1 ring-inset ring-white/15">{t('Date / Time')} · <span className="font-head font-semibold">{formatAt(selectedHistory.at)}</span></span>
                      <span className="rounded-full bg-white/10 px-3 py-1.5 ring-1 ring-inset ring-white/15">{t('Reference')} · <span className="font-mono font-semibold">{selectedHistory.reference}</span></span>
                    </div>
                  </div>
                  <div className="his-detail-fields px-5 py-5 sm:px-6">
                    <ProfileDetails fields={[
                      [t('Date / Time'), formatAt(selectedHistory.at)], [t('Vehicle'), selectedHistory.vehicle],
                      [t('Details'), selectedHistory.details], [t('Status'), t(selectedHistory.status)],
                      ...Object.entries(selectedHistory.source).map(([key, value]) => [t(key.replaceAll('_', ' ')), value]),
                    ]} />
                  </div>
                </section>
              </> : (
                <section className={`fm-card overflow-hidden ${selectedResource?.error ? 'rte-attention' : ''}`} style={{ '--fm-delay': '60ms' }} aria-label={t('History')} role="status">
                  {historyResourceKey && (!selectedResource || selectedResource.loading) && !selectedResource?.error
                    ? loadingPanel
                    : emptyPanel(
                      selectedResource?.error || (historyResourceKey && (!selectedResource || selectedResource.loading) ? t('Loading history...') : t('History record not found.')),
                      selectedResource?.error ? t('Try again, or return to the full history timeline.') : t('This record may have been removed, or the link may be out of date.'),
                      <button type="button" className={`${ghostBtn} mt-5`} onClick={() => navigate('/history')}>&larr; {t('History')}</button>,
                    )}
                </section>
              )}
            </> : <>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-[repeat(4,minmax(0,1fr))_minmax(280px,1.25fr)]">
                {[
                  { label: 'Total records', value: historyRows.length, color: '#38bdf8', share: historyRows.length ? 100 : 0, sub: t('{n} shown with current filters', { n: filteredRows.length }), icon: 'M12 8v4l3 3M12 22a10 10 0 1 1 0-20 10 10 0 0 1 0 20z' },
                  { label: 'Trips', value: tripCount, color: '#38bdf8', share: shareOfTotal(tripCount), sub: t('{n}% of all records', { n: shareOfTotal(tripCount) }), icon: EVENT_META.Trip.icon },
                  { label: 'Maintenance', value: maintenanceCount, color: '#e39a12', share: shareOfTotal(maintenanceCount), sub: t('{n}% of all records', { n: shareOfTotal(maintenanceCount) }), icon: EVENT_META.Maintenance.icon },
                  { label: 'IFTA', value: iftaCount, color: '#0e9c8a', share: shareOfTotal(iftaCount), sub: t('{n}% of all records', { n: shareOfTotal(iftaCount) }), icon: EVENT_META.IFTA.icon },
                ].map((stat, i) => (
                  <article key={stat.label} className="fm-card fm-stat px-5 py-4" style={{ '--fm-delay': `${i * 60}ms` }}>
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
                <article className="fm-card fm-stat flex items-center gap-4 px-5 py-4 sm:col-span-2 xl:col-span-1" style={{ '--fm-delay': '240ms' }} aria-label={t('Records shown')}>
                  <ReadinessDonut pct={shownPct} />
                  <div className="min-w-0">
                    <p className="font-head text-sm font-semibold text-ink">{t('Records shown')}</p>
                    <p className="mt-0.5 text-xs text-muted">{historyRows.length ? t('{shown} of {total} records', { shown: filteredRows.length, total: historyRows.length }) : t('No history records yet')}</p>
                    <ul className="mt-2.5 space-y-1 text-xs text-muted">
                      <li className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-sky-400" />{t('Trips')} · <span className="tabular-nums text-ink">{tripCount}</span></li>
                      <li className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-accent-hot" />{t('Maintenance')} · <span className="tabular-nums text-ink">{maintenanceCount}</span></li>
                      <li className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-[#0e9c8a]" />IFTA · <span className="tabular-nums text-ink">{iftaCount}</span></li>
                    </ul>
                  </div>
                </article>
              </div>

              <section className="fm-hero fm-rise relative overflow-hidden rounded-3xl px-5 py-4 text-white" style={{ animationDelay: '180ms' }} aria-label={t('History summary')}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="min-w-0 text-sm text-white/85">
                    <span className="font-head font-semibold text-white">{t('{total} records · {trips} trips · {maintenance} maintenance · {ifta} IFTA', { total: historyRows.length, trips: tripCount, maintenance: maintenanceCount, ifta: iftaCount })}</span>
                    <span className="text-white/65"> — {latestRow
                      ? t('Latest: {reference} · {when}', { reference: latestRow.reference, when: formatAt(latestRow.at) })
                      : t('No history records yet')}</span>
                  </p>
                  <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 font-head text-[11px] font-bold ring-1 ring-inset ${hasActiveFilters ? 'bg-amber-500/20 text-amber-200 ring-amber-300/30' : 'bg-emerald-500/20 text-emerald-200 ring-emerald-300/30'}`}>
                    <span className={`h-1.5 w-1.5 rounded-full ${hasActiveFilters ? 'bg-amber-300' : 'bg-emerald-300'}`} aria-hidden="true" />
                    {hasActiveFilters ? t('{n} shown', { n: filteredRows.length }) : t('All records')}
                  </span>
                </div>
              </section>

              {loadErrors.length > 0 && (
                <div className="fm-card rte-attention flex flex-wrap items-center justify-between gap-3 px-5 py-4" role="alert">
                  <p className="min-w-0 text-sm font-medium text-red-300">{loadErrors.join(' ')}</p>
                  <button type="button" className="h-10 shrink-0 rounded-xl border border-red-400/30 bg-red-500/10 px-4 font-head text-xs font-semibold text-red-300 transition hover:-translate-y-px hover:border-red-400/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-45" onClick={refreshAllResources} disabled={!token}>{t('Sync')}</button>
                </div>
              )}

              <div className="fm-card flex flex-col gap-3 p-3" style={{ '--fm-delay': '80ms' }}>
                <div className="flex flex-col gap-3 xl:flex-row xl:items-center">
                  <div className="relative min-w-0 flex-1">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3" /></svg>
                    <input
                      className="h-11 w-full rounded-xl border border-border bg-dark/20 pl-10 pr-10 text-sm text-ink outline-none transition placeholder:text-muted hover:border-border-strong focus:border-[#FF4B2B] focus:ring-2 focus:ring-[#FF4B2B]/25"
                      placeholder={t('Search by vehicle, event, details, or reference')}
                      value={queryText}
                      onChange={(e) => setQueryText(e.target.value)}
                      aria-label={t('Search by vehicle, event, details, or reference')}
                    />
                    {queryText && (
                      <button type="button" aria-label={t('Clear search')} onClick={() => setQueryText('')} className="absolute right-2 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-lg text-muted transition hover:bg-white/5 hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent">✕</button>
                    )}
                  </div>
                  <select
                    aria-label={t('All Events')}
                    className="h-11 shrink-0 rounded-xl border border-border bg-dark/25 px-3 text-sm text-ink outline-none transition hover:border-border-strong focus:border-[#FF4B2B] focus:ring-2 focus:ring-[#FF4B2B]/25"
                    value={eventType}
                    onChange={(e) => setEventType(e.target.value)}
                  >
                    <option value="all">{t('All Events')}</option>
                    <option value="trip">{t('Trips')}</option>
                    <option value="maintenance">{t('Maintenance')}</option>
                    <option value="ifta">IFTA</option>
                  </select>
                  <div className="flex flex-wrap items-center gap-2">
                    <button type="button" className={ghostBtn} onClick={exportRows}>{t('Export')}</button>
                    <button type="button" className={primaryBtn} onClick={refreshAllResources} disabled={!token}>{t('Sync')}</button>
                  </div>
                </div>
                <div className="relative grid w-full max-w-[560px] grid-cols-4 rounded-2xl border border-border bg-dark/25 p-1" role="tablist" aria-label={t('All Events')}>
                  <span className="his-filter-pill" style={{ transform: `translateX(${['all', 'trip', 'maintenance', 'ifta'].indexOf(eventType) * 100}%)` }} aria-hidden="true" />
                  {[
                    { id: 'all', label: 'All', count: historyRows.length },
                    { id: 'trip', label: 'Trips', count: tripCount },
                    { id: 'maintenance', label: 'Maintenance', count: maintenanceCount },
                    { id: 'ifta', label: 'IFTA', count: iftaCount },
                  ].map((tab) => (
                    <button
                      type="button"
                      key={tab.id}
                      role="tab"
                      aria-selected={eventType === tab.id}
                      className={`relative z-[1] flex h-9 min-w-0 items-center justify-center gap-1.5 rounded-xl px-2 font-head text-xs font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${eventType === tab.id ? 'text-ink' : 'text-muted hover:text-ink'}`}
                      onClick={() => setEventType(tab.id)}
                    >
                      <span className="truncate">{t(tab.label)}</span>
                      <span className={`shrink-0 rounded-full px-1.5 py-px font-head text-[10px] font-bold tabular-nums ${eventType === tab.id ? 'bg-accent/20 text-accent' : 'bg-dark/40 text-muted'}`}>{tab.count}</span>
                    </button>
                  ))}
                </div>
              </div>

              <section className="fm-card overflow-hidden" style={{ '--fm-delay': '140ms' }} aria-label={t('History')}>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
                  <div className="flex items-center gap-3">
                    <span className="fm-head-tile" aria-hidden="true"><RailItemIcon itemKey="history" /></span>
                    <div>
                      <h2 className="font-head text-[15px] font-semibold text-ink">{t('History timeline')}</h2>
                      <p className="text-xs tabular-nums text-muted">{t('{n} shown', { n: filteredRows.length })}</p>
                    </div>
                  </div>
                  <button type="button" className={ghostBtn} onClick={refreshAllResources} disabled={!token}>{t('Sync')}</button>
                </div>

                {filteredRows.length === 0 ? (
                  isLoading && historyRows.length === 0
                    ? loadingPanel
                    : emptyPanel(
                      t('No history records match current filters.'),
                      historyRows.length === 0
                        ? t('Trips, maintenance, and IFTA records will appear here as they are recorded.')
                        : t('Try a different search or clear the filters to see the full timeline.'),
                      hasActiveFilters ? <button type="button" className={`${ghostBtn} mt-5`} onClick={clearFilters}>{t('Clear search and filters')}</button> : null,
                    )
                ) : (
                  <div className="his-timeline fleet-manager-scroll max-h-[760px] overflow-y-auto px-3 py-3 sm:px-4">
                    {groupedRows.map((group) => (
                      <div key={group.label} className="his-group">
                        <h3 className="his-group-head">
                          <span className="his-group-dot" aria-hidden="true" />
                          <span className="truncate">{group.label}</span>
                          <span className="shrink-0 rounded-full bg-accent/10 px-2 py-0.5 font-head text-[10px] font-bold tabular-nums text-accent ring-1 ring-inset ring-accent/20">{group.rows.length}</span>
                        </h3>
                        <ol className="his-rail">
                          {group.rows.map((row, i) => {
                            const meta = EVENT_META[row.event] ?? EVENT_META.Trip
                            const rowContent = (
                              <>
                                <span className={`his-dot grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br ring-1 ring-inset ring-white/10 ${meta.tile}`} aria-hidden="true">{eventIcon(row.event)}</span>
                                <span className="min-w-0 flex-1">
                                  <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                                    <span className="font-head text-sm font-semibold text-ink">{row.reference}</span>
                                    <span className="font-head text-[11px] font-bold uppercase tracking-wider" style={{ color: meta.color }}>{t(row.event)}</span>
                                    <span className="text-xs tabular-nums text-muted">{formatAt(row.at)}</span>
                                  </span>
                                  <span className="mt-1 block break-words text-sm text-body">{row.details}</span>
                                  <span className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                                    <span>{t('Vehicle')} · <span className="font-head font-semibold text-ink">{row.vehicle}</span></span>
                                    <span className="tabular-nums">{t('Date / Time')} · {timeLabel(row.at)}</span>
                                    <span className="font-mono">{t('Reference')} · {row.reference}</span>
                                  </span>
                                  {!row.hasStableId && <span className="mt-1.5 block text-xs text-muted">{t('Profile unavailable: record ID not provided.')}</span>}
                                </span>
                                <span className="flex shrink-0 flex-col items-end gap-2">
                                  {statusPill(row.status)}
                                  {row.hasStableId && <span className="his-view font-head text-xs font-semibold text-accent">{t('View profile')} &rarr;</span>}
                                </span>
                              </>
                            )
                            return (
                              <li key={row.id} className="drv-row his-item" style={{ '--drv-delay': `${Math.min(i, 12) * 35}ms` }}>
                                {row.hasStableId ? (
                                  <button
                                    type="button"
                                    aria-label={`${t('View profile')} ${row.reference}`}
                                    onClick={() => navigate(`/history/${encodeURIComponent(row.id)}`)}
                                    className="his-row fm-tile flex w-full items-start gap-3.5 rounded-2xl p-4 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:items-center"
                                  >
                                    {rowContent}
                                  </button>
                                ) : (
                                  <article className="his-row fm-tile flex w-full items-start gap-3.5 rounded-2xl p-4 sm:items-center">{rowContent}</article>
                                )}
                              </li>
                            )
                          })}
                        </ol>
                      </div>
                    ))}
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
