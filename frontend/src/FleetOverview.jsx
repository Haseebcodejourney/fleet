import { useState } from 'react'
import { ArrowPathIcon, Bars3Icon, MagnifyingGlassIcon, UserCircleIcon } from '@heroicons/react/24/outline'
import { FleetPortalRail } from './AppShellComponents'
import { useT } from './appContexts'

export default function FleetOverview({
  token, navigate, handleLogout, currentPath, railCollapsed, setRailCollapsed,
  trucks, driverByTruckId, selectedTruckId, focusTruck, search, setSearch,
  statusFilter, setStatusFilter, mapElRef, mapError, resourceError, sampleFleet, refreshVehicles,
}) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const t = useT()
  const selectedTruck = trucks.find((truck) => truck.id === selectedTruckId)

  function navigateFromRail(path) {
    setMobileNavOpen(false)
    navigate(path)
  }

  function openPage(path) {
    navigate(token ? path : '/login')
  }

  const rail = (
    <FleetPortalRail
      mobileDrawer={false}
      onMobileClose={() => setMobileNavOpen(false)}
      railCollapsed={railCollapsed}
      setRailCollapsed={setRailCollapsed}
      currentPath={currentPath}
      navigate={navigateFromRail}
      handleLogout={handleLogout}
    />
  )

  return (
    <div className="fleet-overview-shell flex h-svh min-h-0 overflow-hidden bg-card font-body text-ink">
      <div className="hidden h-full md:block">{rail}</div>
      {mobileNavOpen && (
        <div className="fixed inset-0 z-[11000] flex md:hidden">
          <div className="h-full">{rail}</div>
          <button type="button" className="flex-1 bg-black/50" aria-label="Close navigation" onClick={() => setMobileNavOpen(false)} />
        </div>
      )}

      <main className="flex min-w-0 flex-1 flex-col">
        <header className="z-10 shrink-0 border-b border-border bg-card">
          <div className="flex min-h-[64px] flex-wrap items-center justify-between gap-3 px-4 py-3 pr-[7.5rem] sm:px-5 sm:pr-[8rem]">
            <div className="flex items-center gap-3">
              <button type="button" className="grid h-9 w-9 place-items-center rounded border border-border md:hidden" aria-label="Open navigation" aria-expanded={mobileNavOpen} onClick={() => setMobileNavOpen(true)}><Bars3Icon className="h-5 w-5" aria-hidden="true" /></button>
              <h1 className="font-head text-base font-semibold">Fleet View</h1>
              <span className="hidden text-xs text-muted sm:inline">{sampleFleet ? 'Sample fleet' : 'All vehicles'}</span>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => openPage('/compliance')} className="rounded border border-[#FF4B2B] bg-[#FF4B2B] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#d83c21]">{t('Fleet Compliance')}</button>
              <button type="button" onClick={() => navigate('/route-planner')} className="rounded border border-border px-3 py-2 text-xs font-semibold transition hover:border-[#FF4B2B]">Route planner</button>
              <button type="button" onClick={() => openPage('/vehicles')} className="rounded border border-border px-3 py-2 text-xs font-semibold transition hover:border-[#FF4B2B]">+ Add vehicle</button>
            </div>
          </div>
          <nav className="flex gap-6 overflow-x-auto px-4 text-xs sm:px-5" aria-label="Fleet view">
            <span className="shrink-0 border-b-2 border-[#FF4B2B] py-3 font-semibold text-[#FF4B2B]" aria-current="page">Live</span>
            <button type="button" className="shrink-0 py-3 text-muted hover:text-[#FF4B2B]" onClick={() => openPage('/history')}>History</button>
            <button type="button" className="shrink-0 py-3 text-muted hover:text-[#FF4B2B]" onClick={() => openPage('/vehicles')}>Vehicles</button>
            <button type="button" className="shrink-0 py-3 text-muted hover:text-[#FF4B2B]" onClick={() => openPage('/drivers')}>Drivers</button>
            <button type="button" className="shrink-0 py-3 text-muted hover:text-[#FF4B2B]" onClick={() => openPage('/routes')}>Routes</button>
          </nav>
        </header>

        <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border bg-card px-4 py-3 sm:px-5">
          <label className="relative min-w-[180px] flex-1 sm:max-w-[300px]">
            <span className="sr-only">Search fleet vehicles</span>
            <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search vehicles" className="w-full rounded border border-border bg-card py-2 pl-9 pr-3 text-xs text-ink outline-none placeholder:text-muted focus:border-[#FF4B2B]" />
          </label>
          <label className="sr-only" htmlFor="fleet-status">Vehicle status</label>
          <select id="fleet-status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="rounded border border-border bg-card px-3 py-2 text-xs text-ink outline-none focus:border-[#FF4B2B]">
            <option value="all">All status</option>
            <option value="moving">Moving</option>
            <option value="stopped">Stopped</option>
          </select>
          <button type="button" disabled={!token} onClick={refreshVehicles} className="flex items-center gap-1.5 rounded border border-border px-3 py-2 text-xs text-ink transition hover:border-[#FF4B2B] disabled:opacity-50"><ArrowPathIcon className="h-4 w-4" aria-hidden="true" /> Refresh</button>
          <span className="ml-auto text-xs text-muted">{trucks.length} {trucks.length === 1 ? 'vehicle' : 'vehicles'}</span>
        </div>

        {resourceError && <p className="shrink-0 border-b border-border bg-card px-4 py-2 text-xs text-red-600" role="alert">Vehicles unavailable: {resourceError}</p>}
        {sampleFleet && <p className="shrink-0 border-b border-border bg-card px-4 py-2 text-xs text-muted">Sample fleet shown because no tracked vehicles are available.</p>}

        <div className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto lg:flex-row lg:overflow-hidden">
          <section aria-label="Fleet vehicles" className="flex h-[320px] shrink-0 flex-col border-r border-border bg-card lg:h-auto lg:w-[320px] xl:w-[360px]">
            {selectedTruck && (
              <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border px-4 py-2">
                <span className="truncate text-xs font-semibold">{selectedTruck.license_plate}</span>
                <button type="button" className="shrink-0 text-xs font-semibold text-[#FF4B2B] hover:underline" onClick={() => token ? navigate('/fleet-manager', { state: { truckId: selectedTruck.id, view: 'cameras' } }) : navigate('/login')}>View cameras</button>
              </div>
            )}
            <div className="min-h-0 flex-1 overflow-y-auto">
              {trucks.length === 0 ? <p className="px-4 py-8 text-center text-sm text-muted">No vehicles match your search.</p> : trucks.map((truck) => (
                <button type="button" key={truck.id} onClick={() => focusTruck(truck.id)} aria-pressed={selectedTruckId === truck.id} className={`flex w-full items-start gap-2.5 border-b border-border px-4 py-3.5 text-left transition hover:bg-[#FF4B2B]/5 ${selectedTruckId === truck.id ? 'bg-[#FF4B2B]/10' : ''}`}>
                  <UserCircleIcon className="mt-0.5 h-5 w-5 shrink-0 text-muted" aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-semibold">{driverByTruckId.get(truck.id)?.full_name ?? truck.eld?.driver_name ?? 'Unassigned driver'}</span>
                    <span className="mt-1 block truncate text-[11px] text-muted">{truck.license_plate} · {truck.make} {truck.model}</span>
                    <span className="mt-1 block truncate text-[11px] text-muted">{truck.statusLabel}</span>
                  </span>
                  <span className="shrink-0 text-[11px] text-muted">{truck.speedKph == null ? '—' : `${Math.round(truck.speedKph * 0.621371)} mph`}</span>
                </button>
              ))}
            </div>
          </section>

          <section aria-label="Fleet map" className="relative min-h-[360px] min-w-0 flex-1 bg-band lg:min-h-0">
            <div ref={mapElRef} className="fleet-portal-map fleet-overview-map absolute inset-0" />
            {mapError && <p role="alert" className="absolute bottom-4 left-4 z-[500] max-w-sm rounded border border-border bg-card p-3 text-xs text-ink shadow-float">Map unavailable: {mapError}</p>}
          </section>
        </div>
      </main>
    </div>
  )
}
