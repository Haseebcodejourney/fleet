import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { BellIcon, PlusIcon } from '@heroicons/react/24/outline'
import { RESOURCE_CONFIG, apiRequest, buildTruckLocation } from './appShared'
import { useLocale, useT } from './appContexts'
import { FleetPortalRail } from './AppShellComponents'
import { RailItemIcon } from './AppIcons'

export function VehiclesPage({ token, resources, refreshAllResources, handleLogout, fetchResource }) {
  const location = useLocation()
  const navigate = useNavigate()
  const [railCollapsed, setRailCollapsed] = useState(false)
  const [queryFleet, setQueryFleet] = useState('')
  const [queryVin, setQueryVin] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [assetType, setAssetType] = useState('vehicles')
  const [truckSaving, setTruckSaving] = useState(false)
  const [truckMessage, setTruckMessage] = useState('')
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
        vehicleId: truckCode,
        driver,
        location: `${locationPoint.lat.toFixed(2)}, ${locationPoint.lng.toFixed(2)}`,
        vin: `VIN${String(seed).padStart(6, '0')}${truckCode.slice(0, 5)}`,
        eldSn: `87A${String(seed * 113).padStart(8, '0')}`,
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

  function exportRows() {
    const header = [
      'Vehicle ID', 'Driver', 'Location', 'VIN', 'ELD S/N', 'GPS S/N',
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

  return (
    <div className="min-h-svh overflow-hidden bg-portal-deep text-ink grid md:grid-cols-[auto_minmax(0,1fr)]">
      <FleetPortalRail
        railCollapsed={railCollapsed}
        setRailCollapsed={setRailCollapsed}
        currentPath={location.pathname}
        navigate={navigate}
        handleLogout={handleLogout}
      />

      <section className="flex min-h-0 flex-col overflow-auto p-5 md:p-6">
        <header className="mb-5 flex flex-wrap items-center justify-between gap-4 pr-24">
          <div className="[&_h1]:font-head [&_h1]:text-2xl [&_h1]:font-semibold [&_h1]:text-ink">
            <h1 className="flex items-center gap-2"><span className="text-accent"><RailItemIcon itemKey="vehicles" /></span>{assetType === 'vehicles' ? `${t('Vehicles')} (${visibleRows.length})` : `${t('Trailers')} (0)`}</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button className="rounded-full border border-border bg-card px-3 py-1.5 font-head text-xs font-semibold text-muted">Liberte Trucking</button>
            <button className="rounded-full border border-border bg-card px-3 py-1.5 font-head text-xs font-semibold text-muted">{t('All Groups')}</button>
            <button className="grid h-8 w-8 place-items-center rounded-md border border-border bg-card text-ink" aria-label={t('Add')}><PlusIcon className="h-[18px] w-[18px]" aria-hidden="true" /></button>
            <button className="grid h-8 w-8 place-items-center rounded-md border border-border bg-card text-ink" aria-label={t('Notifications')}><BellIcon className="h-[18px] w-[18px]" aria-hidden="true" /></button>
            <span className="ml-1 font-head text-xs font-semibold text-ink">Bourlaye Coulibaly</span>
          </div>
        </header>

        <div className="mb-4 flex flex-wrap items-center gap-3">
          <input
            className="min-w-[200px] flex-1 rounded-md border border-border bg-card px-3 py-2 text-sm text-ink outline-none placeholder:text-muted focus:border-accent"
            placeholder={t('Search by Vehicle ID, ELD S/N or GPS S/N')}
            value={queryFleet}
            onChange={(e) => setQueryFleet(e.target.value)}
          />
          <input
            className="min-w-[200px] flex-1 rounded-md border border-border bg-card px-3 py-2 text-sm text-ink outline-none placeholder:text-muted focus:border-accent"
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

        <form className="mb-5 rounded-xl border border-border bg-card p-5 [&_h3]:mb-3 [&_h3]:font-head [&_h3]:text-base [&_h3]:font-semibold [&_h3]:text-ink" onSubmit={handleRegisterTruck}>
          <h3>{t('Register Truck')}</h3>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 [&_input]:rounded-md [&_input]:border [&_input]:border-border [&_input]:bg-dark/40 [&_input]:px-3 [&_input]:py-2 [&_input]:text-sm [&_input]:text-ink [&_input]:outline-none focus:[&_input]:border-accent [&_select]:rounded-md [&_select]:border [&_select]:border-border [&_select]:bg-dark/40 [&_select]:px-3 [&_select]:py-2 [&_select]:text-sm [&_select]:text-ink">
            <input required placeholder={t('License plate')} value={truckForm.license_plate} onChange={(e) => setTruckForm((f) => ({ ...f, license_plate: e.target.value }))} />
            <input required placeholder={t('Make')} value={truckForm.make} onChange={(e) => setTruckForm((f) => ({ ...f, make: e.target.value }))} />
            <input required placeholder={t('Model')} value={truckForm.model} onChange={(e) => setTruckForm((f) => ({ ...f, model: e.target.value }))} />
            <input required type="number" min="1980" max="2100" placeholder={t('Year')} value={truckForm.year} onChange={(e) => setTruckForm((f) => ({ ...f, year: e.target.value }))} />
            <input required type="number" min="0" step="0.1" placeholder={t('Capacity tons')} value={truckForm.capacity_tons} onChange={(e) => setTruckForm((f) => ({ ...f, capacity_tons: e.target.value }))} />
            <input type="number" min="0" step="0.01" placeholder={t('Height (m) optional')} value={truckForm.height_m} onChange={(e) => setTruckForm((f) => ({ ...f, height_m: e.target.value }))} />
            <input type="number" min="0" step="0.01" placeholder={t('Length (m) optional')} value={truckForm.length_m} onChange={(e) => setTruckForm((f) => ({ ...f, length_m: e.target.value }))} />
            <input type="number" step="0.000001" placeholder={t('Latitude optional')} value={truckForm.latitude} onChange={(e) => setTruckForm((f) => ({ ...f, latitude: e.target.value }))} />
            <input type="number" step="0.000001" placeholder={t('Longitude optional')} value={truckForm.longitude} onChange={(e) => setTruckForm((f) => ({ ...f, longitude: e.target.value }))} />
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button type="submit" className="rounded-md border border-border bg-card px-3 py-2 font-head text-xs font-semibold text-ink transition hover:border-accent disabled:opacity-45 border-transparent bg-accent text-ink hover:bg-accent-hot" disabled={truckSaving}>{truckSaving ? t('Registering...') : t('Register Truck')}</button>
            {truckMessage && <p className="text-sm text-green">{truckMessage}</p>}
          </div>
        </form>

        <div className="grid gap-4 lg:grid-cols-[180px_minmax(0,1fr)]">
          <aside className="flex flex-row gap-2 rounded-xl border border-border bg-card p-2 lg:flex-col">
            <button type="button" className={assetType === 'vehicles' ? 'rounded-md bg-accent/15 px-3 py-2 font-head text-xs font-semibold text-accent' : 'rounded-md px-3 py-2 font-head text-xs font-semibold text-muted'} onClick={() => setAssetType('vehicles')}>{t('Vehicles')}</button>
            <button type="button" className={assetType === 'trailers' ? 'rounded-md bg-accent/15 px-3 py-2 font-head text-xs font-semibold text-accent' : 'rounded-md px-3 py-2 font-head text-xs font-semibold text-muted'} onClick={() => setAssetType('trailers')}>{t('Trailers')}</button>
          </aside>

          <div className="overflow-auto rounded-xl border border-border bg-card">
            <table className="w-full min-w-[900px] border-collapse text-left text-sm [&_th]:border-b [&_th]:border-border [&_th]:bg-band/50 [&_th]:px-3 [&_th]:py-3 [&_th]:font-head [&_th]:text-[11px] [&_th]:font-semibold [&_th]:uppercase [&_th]:tracking-wider [&_th]:text-muted [&_td]:border-b [&_td]:border-border/50 [&_td]:px-3 [&_td]:py-3 [&_td]:text-body">
              <thead>
                <tr>
                  <th>{t('Vehicle ID')}</th>
                  <th>{t('Drivers')}</th>
                  <th>{t('Location')}</th>
                  <th>VIN</th>
                  <th>ELD S/N</th>
                  <th>GPS S/N</th>
                  <th>{t('Tablet S/N')}</th>
                  <th>{t('Camera S/N')}</th>
                  <th>{t('Engine Hours')}</th>
                  <th>{t('Odometer')}</th>
                </tr>
              </thead>
              <tbody>
                {visibleRows.length === 0 && (
                  <tr>
                    <td colSpan={10} className="py-10 text-center text-muted">
                      {t(assetType === 'vehicles' ? 'No vehicles match current filters.' : 'Trailer view is ready. Connect trailer data to display records.')}
                    </td>
                  </tr>
                )}
                {visibleRows.map((row) => (
                  <tr key={row.id}>
                    <td>{row.vehicleId}</td>
                    <td>{t(row.driver)}</td>
                    <td>{row.location}</td>
                    <td>{row.vin}</td>
                    <td>{row.eldSn}</td>
                    <td>{row.gpsSn}</td>
                    <td>{row.tabletSn}</td>
                    <td>{row.cameraSn}</td>
                    <td>{row.engineHours.toLocaleString()} hrs</td>
                    <td>{row.odometer.toLocaleString()} mi</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  )
}

export function HistoryPage({ token, resources, refreshAllResources, handleLogout, fetchResource }) {
  const location = useLocation()
  const navigate = useNavigate()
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

  return (
    <div className="min-h-svh overflow-hidden bg-portal-deep text-ink grid md:grid-cols-[auto_minmax(0,1fr)]">
      <FleetPortalRail
        railCollapsed={railCollapsed}
        setRailCollapsed={setRailCollapsed}
        currentPath={location.pathname}
        navigate={navigate}
        handleLogout={handleLogout}
      />

      <section className="flex min-h-0 flex-col overflow-auto p-5 md:p-6">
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

        <div className="mb-4 flex flex-wrap items-center gap-3 mb-4 flex flex-wrap gap-3">
          <input
            className="min-w-[200px] flex-1 rounded-md border border-border bg-card px-3 py-2 text-sm text-ink outline-none placeholder:text-muted focus:border-accent"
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

        <div className="grid gap-4 lg:grid-cols-[180px_minmax(0,1fr)]">
          <aside className="flex flex-row gap-2 rounded-xl border border-border bg-card p-2 lg:flex-col">
            <button className={eventType === 'all' ? 'rounded-md bg-accent/15 px-3 py-2 font-head text-xs font-semibold text-accent' : 'rounded-md px-3 py-2 font-head text-xs font-semibold text-muted'} onClick={() => setEventType('all')}>{t('All')}</button>
            <button className={eventType === 'trip' ? 'rounded-md bg-accent/15 px-3 py-2 font-head text-xs font-semibold text-accent' : 'rounded-md px-3 py-2 font-head text-xs font-semibold text-muted'} onClick={() => setEventType('trip')}>{t('Trips')}</button>
            <button className={eventType === 'maintenance' ? 'rounded-md bg-accent/15 px-3 py-2 font-head text-xs font-semibold text-accent' : 'rounded-md px-3 py-2 font-head text-xs font-semibold text-muted'} onClick={() => setEventType('maintenance')}>{t('Maintenance')}</button>
            <button className={eventType === 'ifta' ? 'rounded-md bg-accent/15 px-3 py-2 font-head text-xs font-semibold text-accent' : 'rounded-md px-3 py-2 font-head text-xs font-semibold text-muted'} onClick={() => setEventType('ifta')}>IFTA</button>
          </aside>

          <div className="overflow-auto rounded-xl border border-border bg-card">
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
      </section>
    </div>
  )
}
