import { useCallback, useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { BellIcon, PlusIcon } from '@heroicons/react/24/outline'
import { RESOURCE_CONFIG, apiRequest, buildTruckLocation } from './appShared'
import { useLocale, useT } from './appContexts'
import { FleetPortalRail } from './AppShellComponents'
import { RailItemIcon } from './AppIcons'
import { AssignmentNotifications, assignDriverToTruckApi } from './AssignmentNotifications'
import { ProfileDetails, RecordCard } from './RecordProfiles'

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

  return (
    <div className="grid h-svh overflow-hidden bg-portal-deep text-ink md:grid-cols-[auto_minmax(0,1fr)]">
      <FleetPortalRail
        railCollapsed={railCollapsed}
        setRailCollapsed={setRailCollapsed}
        currentPath={location.pathname}
        navigate={navigate}
        handleLogout={handleLogout}
      />

      <section className="flex min-w-0 min-h-0 flex-col overflow-auto px-4 pb-5 pt-16 md:p-6" tabIndex={0} aria-label={t('Vehicles')}>
        <header className="mb-5 flex flex-wrap items-center justify-between gap-4 md:pr-24">
          <div className="[&_h1]:font-head [&_h1]:text-2xl [&_h1]:font-semibold [&_h1]:text-ink">
            <h1 className="flex items-center gap-2"><span className="text-accent"><RailItemIcon itemKey="vehicles" /></span>{assetType === 'vehicles' ? `${t('Vehicles')} (${visibleRows.length})` : `${t('Trailers')} (0)`}</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button className="rounded-full border border-border bg-card px-3 py-1.5 font-head text-xs font-semibold text-muted">Liberte Trucking</button>
            <button className="rounded-full border border-border bg-card px-3 py-1.5 font-head text-xs font-semibold text-muted">{t('All Groups')}</button>
            <button type="button" className="grid h-8 w-8 place-items-center rounded-md border border-border bg-card text-ink" aria-label={t('Register Truck')} aria-expanded={showRegisterTruck} aria-controls="register-truck-form" onClick={() => setShowRegisterTruck((open) => !open)}><PlusIcon className="h-[18px] w-[18px]" aria-hidden="true" /></button>
            <AssignmentNotifications token={token} trucks={trucks} drivers={drivers} fetchResources={refreshAssignmentData} />
            <span className="ml-1 font-head text-xs font-semibold text-ink">Bourlaye Coulibaly</span>
          </div>
        </header>

        {assignMessage && <p className="mb-3 text-sm text-green">{assignMessage}</p>}
        {eldMessage && <p role="status" className="mb-3 text-sm text-accent-hot">{eldMessage}</p>}

        <div className="mb-4 flex flex-wrap items-center gap-3">
          <input
            className="w-full min-w-0 flex-1 basis-full rounded-md border border-border bg-card px-3 py-2 text-sm text-ink outline-none placeholder:text-muted focus:border-accent sm:basis-[200px]"
            placeholder={t('Search by Vehicle ID, ELD provider ID or GPS S/N')}
            value={queryFleet}
            onChange={(e) => setQueryFleet(e.target.value)}
          />
          <input
            className="w-full min-w-0 flex-1 basis-full rounded-md border border-border bg-card px-3 py-2 text-sm text-ink outline-none placeholder:text-muted focus:border-accent sm:basis-[200px]"
            placeholder={t('Search by VIN')}
            value={queryVin}
            onChange={(e) => setQueryVin(e.target.value)}
          />
          <select
            className="rounded-md border border-border bg-card px-3 py-2 text-sm text-ink outline-none focus:border-accent"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="all">{t('All Status')}</option>
            <option value="active">{t('Active')}</option>
            <option value="idle">{t('Idle')}</option>
          </select>

          <div className="flex flex-wrap gap-2">
            <button className="rounded-md border border-border bg-card px-3 py-2 font-head text-xs font-semibold text-ink transition hover:border-accent disabled:opacity-45" onClick={exportRows}>{t('Export')}</button>
            <button className="rounded-md border border-border bg-card px-3 py-2 font-head text-xs font-semibold text-ink transition hover:border-accent disabled:opacity-45" onClick={() => truckResource && fetchResource(truckResource)} disabled={!token || !truckResource}>{t('Refresh')}</button>
            <button className="rounded-md border border-border bg-card px-3 py-2 font-head text-xs font-semibold text-ink transition hover:border-accent disabled:opacity-45 border-transparent bg-accent text-ink hover:bg-accent-hot" onClick={refreshAllResources} disabled={!token}>{t('Sync')}</button>
          </div>
        </div>

        <button type="button" className="mb-3 self-start text-sm font-semibold text-accent" aria-expanded={showRegisterTruck} aria-controls="register-truck-form" onClick={() => setShowRegisterTruck((open) => !open)}>{showRegisterTruck ? t('Hide registration') : t('Register Truck')}</button>
        <form id="register-truck-form" hidden={!showRegisterTruck} className="mb-5 min-w-0 rounded-xl border border-border bg-card p-4 sm:p-5 [&_h3]:mb-3 [&_h3]:font-head [&_h3]:text-base [&_h3]:font-semibold [&_h3]:text-ink" onSubmit={handleRegisterTruck}>
          <h3>{t('Register Truck')}</h3>
          <div className="grid min-w-0 gap-3 lg:grid-cols-2 [&_input]:min-w-0 [&_input]:w-full [&_input]:rounded-md [&_input]:border [&_input]:border-border [&_input]:bg-dark/40 [&_input]:px-3 [&_input]:py-2 [&_input]:text-sm [&_input]:text-ink [&_input]:outline-none focus:[&_input]:border-accent">
            <fieldset className="min-w-0 rounded-xl border border-border p-4">
            <legend className="px-1 text-sm font-semibold">{t('Vehicle details')}</legend>
            <p className="mb-3 text-xs text-muted">{t('Identify the vehicle in your fleet.')}</p>
            <div className="grid gap-3 sm:grid-cols-2">
            <input required placeholder={t('License plate')} value={truckForm.license_plate} onChange={(e) => setTruckForm((f) => ({ ...f, license_plate: e.target.value }))} />
            <input required placeholder={t('Make')} value={truckForm.make} onChange={(e) => setTruckForm((f) => ({ ...f, make: e.target.value }))} />
            <input required placeholder={t('Model')} value={truckForm.model} onChange={(e) => setTruckForm((f) => ({ ...f, model: e.target.value }))} />
            <input required type="number" min="1980" max="2100" placeholder={t('Year')} value={truckForm.year} onChange={(e) => setTruckForm((f) => ({ ...f, year: e.target.value }))} />
            </div>
            </fieldset>
            <fieldset className="min-w-0 rounded-xl border border-border p-4">
            <legend className="px-1 text-sm font-semibold">{t('Capacity and dimensions')}</legend>
            <p className="mb-3 text-xs text-muted">{t('Record the vehicle capacity and optional dimensions.')}</p>
            <div className="grid gap-3 sm:grid-cols-2">
            <input required type="number" min="0" step="0.1" placeholder={t('Capacity tons')} value={truckForm.capacity_tons} onChange={(e) => setTruckForm((f) => ({ ...f, capacity_tons: e.target.value }))} />
            <input type="number" min="0" step="0.01" placeholder={t('Height (m) optional')} value={truckForm.height_m} onChange={(e) => setTruckForm((f) => ({ ...f, height_m: e.target.value }))} />
            <input type="number" min="0" step="0.01" placeholder={t('Length (m) optional')} value={truckForm.length_m} onChange={(e) => setTruckForm((f) => ({ ...f, length_m: e.target.value }))} />
            </div>
            </fieldset>
            <fieldset className="min-w-0 rounded-xl border border-border p-4">
            <legend className="px-1 text-sm font-semibold">{t('Initial location')}</legend>
            <p className="mb-3 text-xs text-muted">{t('Optionally set the starting coordinates.')}</p>
            <div className="grid gap-3 sm:grid-cols-2">
            <input type="number" step="0.000001" placeholder={t('Latitude optional')} value={truckForm.latitude} onChange={(e) => setTruckForm((f) => ({ ...f, latitude: e.target.value }))} />
            <input type="number" step="0.000001" placeholder={t('Longitude optional')} value={truckForm.longitude} onChange={(e) => setTruckForm((f) => ({ ...f, longitude: e.target.value }))} />
            </div>
            </fieldset>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button type="submit" className="rounded-md border border-border bg-card px-3 py-2 font-head text-xs font-semibold text-ink transition hover:border-accent disabled:opacity-45 border-transparent bg-accent text-ink hover:bg-accent-hot" disabled={truckSaving}>{truckSaving ? t('Registering...') : t('Register Truck')}</button>
            {truckMessage && <p className="text-sm text-green">{truckMessage}</p>}
          </div>
        </form>

        <div className="grid min-w-0 gap-4 lg:grid-cols-[180px_minmax(0,1fr)]">
          <aside className="flex flex-row flex-wrap gap-2 rounded-xl border border-border bg-card p-2 lg:flex-col">
            <button type="button" className={assetType === 'vehicles' ? 'rounded-md bg-accent/15 px-3 py-2 font-head text-xs font-semibold text-accent' : 'rounded-md px-3 py-2 font-head text-xs font-semibold text-muted'} onClick={() => setAssetType('vehicles')}>{t('Vehicles')}</button>
            <button type="button" className={assetType === 'trailers' ? 'rounded-md bg-accent/15 px-3 py-2 font-head text-xs font-semibold text-accent' : 'rounded-md px-3 py-2 font-head text-xs font-semibold text-muted'} onClick={() => setAssetType('trailers')}>{t('Trailers')}</button>
          </aside>

          <div className="min-w-0">
            {visibleRows.length === 0 && (
              <p className="rounded-xl border border-border bg-card px-4 py-10 text-center text-sm text-muted">
                {t(assetType === 'vehicles' ? 'No vehicles match current filters.' : 'Trailer view is ready. Connect trailer data to display records.')}
              </p>
            )}
            <div className="grid min-w-0 gap-4 xl:grid-cols-2 2xl:grid-cols-3">
              {visibleRows.map((row) => {
                const connection = eldConnections.find((item) => item.truck_id === row.id)
                return (
                  <article key={row.id} aria-labelledby={`vehicle-${row.id}`} className="min-w-0 rounded-xl border border-border bg-card p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 id={`vehicle-${row.id}`} className="min-w-0 break-words font-head text-base font-semibold">
                        <button type="button" onClick={() => navigate(`/vehicles/${row.id}`)} className="text-left text-accent hover:underline">{row.vehicleId}</button>
                      </h2>
                      <span className="text-xs text-muted">{t(row.status === 'active' ? 'Active' : 'Idle')}</span>
                    </div>
                    <div className="mt-4 rounded-lg border border-border bg-dark/20 p-3">
                      <h3 className="text-sm font-semibold">{t('ELD integration')}</h3>
                      <p className="mt-1 break-words text-xs text-muted">
                        {!eldLoaded ? t('ELD status unavailable') : connection ? `${eldProviders.find((provider) => provider.id === connection.provider)?.name || connection.provider} · ${connection.status}` : t('Not connected')}
                      </p>
                      {eldLoaded && connection?.external_vehicle_id && <p className="mt-1 break-all text-xs text-muted">{t('Provider vehicle ID')}: {connection.external_vehicle_id}</p>}
                      {eldLoaded && connection?.last_error && <p className="mt-1 break-words text-xs text-accent-hot">{connection.last_error}</p>}
                      <div className="mt-3 flex flex-wrap gap-x-3 gap-y-2 text-xs">
                        <button type="button" aria-label={`${t('Manage ELD for')} ${row.vehicleId}`} onClick={() => navigate(`/vehicles/${row.id}`)} className="rounded-md bg-accent px-3 py-2 font-semibold text-ink">{eldLoaded && !connection ? t('Connect ELD') : t('Manage ELD')}</button>
                        {eldLoaded && connection && (
                          <>
                            <button type="button" disabled={eldBusy} onClick={() => vehicleEldAction(connection, 'sync')} className="text-accent disabled:opacity-45">{t('Sync')}</button>
                            <button type="button" disabled={eldBusy} onClick={() => vehicleEldAction(connection, 'test')} className="text-accent disabled:opacity-45">{t('Test')}</button>
                            <button type="button" disabled={eldBusy} onClick={() => vehicleEldAction(connection, 'disconnect')} className="text-accent-hot disabled:opacity-45">{t('Disconnect')}</button>
                          </>
                        )}
                      </div>
                    </div>
                    <label className="mt-4 block text-xs text-muted">{t('Driver')}
                      <select
                        className="mt-1 w-full min-w-0 rounded-md border border-border bg-dark/40 px-2 py-2 text-sm text-ink outline-none focus:border-accent disabled:opacity-45"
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
                    </label>
                    <dl className="mt-4 grid min-w-0 grid-cols-2 gap-3 text-xs [&_dd]:mt-1 [&_dd]:break-all [&_dd]:text-ink [&_dt]:text-muted">
                      <div><dt>{t('Location')}</dt><dd>{row.location}</dd></div>
                      <div><dt>VIN</dt><dd>{row.vin || '—'}</dd></div>
                      <div><dt>GPS S/N</dt><dd>{row.gpsSn}</dd></div>
                      <div><dt>{t('Tablet S/N')}</dt><dd>{row.tabletSn}</dd></div>
                      <div><dt>{t('Camera S/N')}</dt><dd>{row.cameraSn}</dd></div>
                      <div><dt>{t('Engine Hours')}</dt><dd>{row.engineHours.toLocaleString()} hrs</dd></div>
                      <div><dt>{t('Odometer')}</dt><dd>{row.odometer.toLocaleString()} mi</dd></div>
                    </dl>
                  </article>
                )
              })}
            </div>
          </div>
        </div>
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

  return (
    <div className="grid h-svh overflow-hidden bg-portal-deep text-ink md:grid-cols-[auto_minmax(0,1fr)]">
      <FleetPortalRail
        railCollapsed={railCollapsed}
        setRailCollapsed={setRailCollapsed}
        currentPath={location.pathname}
        navigate={navigate}
        handleLogout={handleLogout}
      />

      <section className="flex min-h-0 min-w-0 flex-col overflow-auto p-5 md:p-6" tabIndex={0} aria-label={t('History')}>
        {historyId ? <>
          <button type="button" onClick={() => navigate('/history')} className="mb-5 self-start text-sm font-semibold text-accent">&larr; {t('History')}</button>
          {selectedHistory ? <>
            <header className="mb-5 pr-24"><p className="text-xs font-semibold uppercase tracking-wide text-muted">{t(selectedHistory.event)}</p><h1 className="mt-1 font-head text-2xl font-semibold">{selectedHistory.reference}</h1></header>
            <ProfileDetails fields={[
              [t('Date / Time'), formatAt(selectedHistory.at)], [t('Vehicle'), selectedHistory.vehicle],
              [t('Details'), selectedHistory.details], [t('Status'), t(selectedHistory.status)],
              ...Object.entries(selectedHistory.source).map(([key, value]) => [t(key.replaceAll('_', ' ')), value]),
            ]} />
          </> : <p role="status">{selectedResource?.error || (historyResourceKey && (!selectedResource || selectedResource.loading) ? t('Loading history...') : t('History record not found.'))}</p>}
        </> : <>
        <header className="mb-5 flex flex-wrap items-center justify-between gap-4 pr-24">
          <div className="[&_h1]:font-head [&_h1]:text-2xl [&_h1]:font-semibold [&_h1]:text-ink">
            <h1 className="flex items-center gap-2"><span className="text-accent"><RailItemIcon itemKey="history" /></span>{t('History')} ({filteredRows.length})</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="rounded-full border border-border bg-card px-3 py-1.5 font-head text-xs font-semibold text-muted" onClick={() => navigate('/portal')}>Liberte Trucking</button>
            <button type="button" className="rounded-full border border-border bg-card px-3 py-1.5 font-head text-xs font-semibold text-muted" onClick={() => setEventType('all')}>{t('All Groups')}</button>
            <button type="button" className="grid h-8 w-8 place-items-center rounded-md border border-border bg-card text-ink" aria-label={t('Add')} onClick={() => navigate('/portal')}><PlusIcon className="h-[18px] w-[18px]" aria-hidden="true" /></button>
            <button type="button" className="grid h-8 w-8 place-items-center rounded-md border border-border bg-card text-ink" aria-label={t('Notifications')} onClick={() => setEventType('maintenance')}><BellIcon className="h-[18px] w-[18px]" aria-hidden="true" /></button>
            <span className="ml-1 font-head text-xs font-semibold text-ink">Bourlaye Coulibaly</span>
          </div>
        </header>

        <div className="mb-4 flex flex-wrap items-center gap-3">
          <input
            className="min-w-0 flex-1 basis-[200px] rounded-md border border-border bg-card px-3 py-2 text-sm text-ink outline-none placeholder:text-muted focus:border-accent"
            placeholder={t('Search by vehicle, event, details, or reference')}
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
          />
          <select
            className="rounded-md border border-border bg-card px-3 py-2 text-sm text-ink outline-none focus:border-accent"
            value={eventType}
            onChange={(e) => setEventType(e.target.value)}
          >
            <option value="all">{t('All Events')}</option>
            <option value="trip">{t('Trips')}</option>
            <option value="maintenance">{t('Maintenance')}</option>
            <option value="ifta">IFTA</option>
          </select>
          <div className="flex flex-wrap gap-2">
            <button className="rounded-md border border-border bg-card px-3 py-2 font-head text-xs font-semibold text-ink transition hover:border-accent disabled:opacity-45" onClick={exportRows}>{t('Export')}</button>
            <button className="rounded-md border border-border bg-card px-3 py-2 font-head text-xs font-semibold text-ink transition hover:border-accent disabled:opacity-45" onClick={refreshAllResources} disabled={!token}>{t('Sync')}</button>
          </div>
        </div>

        <div className="grid min-w-0 gap-4 lg:grid-cols-[180px_minmax(0,1fr)]">
          <aside className="flex flex-row flex-wrap gap-2 rounded-xl border border-border bg-card p-2 lg:flex-col">
            <button className={eventType === 'all' ? 'rounded-md bg-accent/15 px-3 py-2 font-head text-xs font-semibold text-accent' : 'rounded-md px-3 py-2 font-head text-xs font-semibold text-muted'} onClick={() => setEventType('all')}>{t('All')}</button>
            <button className={eventType === 'trip' ? 'rounded-md bg-accent/15 px-3 py-2 font-head text-xs font-semibold text-accent' : 'rounded-md px-3 py-2 font-head text-xs font-semibold text-muted'} onClick={() => setEventType('trip')}>{t('Trips')}</button>
            <button className={eventType === 'maintenance' ? 'rounded-md bg-accent/15 px-3 py-2 font-head text-xs font-semibold text-accent' : 'rounded-md px-3 py-2 font-head text-xs font-semibold text-muted'} onClick={() => setEventType('maintenance')}>{t('Maintenance')}</button>
            <button className={eventType === 'ifta' ? 'rounded-md bg-accent/15 px-3 py-2 font-head text-xs font-semibold text-accent' : 'rounded-md px-3 py-2 font-head text-xs font-semibold text-muted'} onClick={() => setEventType('ifta')}>IFTA</button>
          </aside>

          <div className="grid content-start gap-3 sm:grid-cols-2 2xl:hidden">
            {filteredRows.map((row) => row.hasStableId
              ? <RecordCard key={row.id} title={row.reference} description={`${t(row.event)} · ${row.vehicle}`} meta={`${formatAt(row.at)} · ${t(row.status)}`} actionLabel={t('View profile')} onClick={() => navigate(`/history/${encodeURIComponent(row.id)}`)} />
              : <article key={row.id} className="rounded-xl border border-border bg-card p-4 text-sm"><p className="font-semibold">{row.reference}</p><p className="mt-1 text-muted">{row.details}</p><p className="mt-2 text-xs text-muted">{t('Profile unavailable: record ID not provided.')}</p></article>)}
            {!filteredRows.length && <p className="py-6 text-sm text-muted">{t('No history records match current filters.')}</p>}
          </div>
          <div className="hidden overflow-auto rounded-xl border border-border bg-card 2xl:block">
            <table className="w-full min-w-[900px] border-collapse text-left text-sm [&_th]:border-b [&_th]:border-border [&_th]:bg-band/50 [&_th]:px-3 [&_th]:py-3 [&_th]:font-head [&_th]:text-[11px] [&_th]:font-semibold [&_th]:uppercase [&_th]:tracking-wider [&_th]:text-muted [&_td]:border-b [&_td]:border-border/50 [&_td]:px-3 [&_td]:py-3 [&_td]:text-body">
              <thead>
                <tr>
                  <th>{t('Date / Time')}</th>
                  <th>{t('Event')}</th>
                  <th>{t('Vehicle')}</th>
                  <th>{t('Details')}</th>
                  <th>{t('Status')}</th>
                  <th>{t('Reference')}</th>
                </tr>
              </thead>
              <tbody>
                {filteredRows.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-muted">{t('No history records match current filters.')}</td>
                  </tr>
                )}
                {filteredRows.map((row) => (
                  <tr key={row.id}>
                    <td>{formatAt(row.at)}</td>
                    <td>{t(row.event)}</td>
                    <td>{row.vehicle}</td>
                    <td>{row.details}</td>
                    <td className="font-head text-xs font-semibold">
                      <span className="inline-flex rounded-full bg-accent/15 px-2 py-0.5 font-head text-[10px] font-bold text-accent">{t(row.status)}</span>
                    </td>
                    <td>{row.reference}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        </>}
      </section>
    </div>
  )
}
