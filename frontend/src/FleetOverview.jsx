import { useState } from 'react'
import { FleetPortalRail } from './AppShellComponents'

export default function FleetOverview({
  token, navigate, handleLogout, currentPath, railCollapsed, setRailCollapsed,
  trucks, driverByTruckId, selectedTruckId, focusTruck, search, setSearch,
  statusFilter, setStatusFilter, mapElRef, mapError, resourceError, sampleFleet, refreshVehicles,
}) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const selectedTruck = trucks.find((truck) => truck.id === selectedTruckId)

  function navigateFromRail(path) {
    setMobileNavOpen(false)
    navigate(path)
  }

  const rail = (
    <FleetPortalRail
      railCollapsed={railCollapsed}
      setRailCollapsed={setRailCollapsed}
      currentPath={currentPath}
      navigate={navigateFromRail}
      handleLogout={handleLogout}
    />
  )

  function openPage(path) {
    navigate(token ? path : '/login')
  }

  return (
    <div className="flex h-svh min-h-0 overflow-hidden bg-portal-deep text-ink">
      <div className="hidden h-full md:block">{rail}</div>
      {mobileNavOpen && (
        <div className="fixed inset-0 z-[1000] flex md:hidden">
          <div className="h-full">{rail}</div>
          <button type="button" className="flex-1 bg-black/50" aria-label="Close navigation" onClick={() => setMobileNavOpen(false)} />
        </div>
      )}

      <main className="flex min-w-0 flex-1 flex-col">
        <header className="shrink-0 border-b border-border bg-card">
          <div className="flex min-h-[64px] flex-wrap items-center justify-between gap-3 px-4 py-3 pr-[7.5rem] sm:px-6 sm:pr-[8rem]">
            <div className="flex items-center gap-3">
              <button type="button" className="rounded border border-border px-2.5 py-1.5 text-sm md:hidden" aria-label="Open navigation" onClick={() => setMobileNavOpen(true)}>☰</button>
              <h1 className="font-head text-lg font-semibold">Fleet View</h1>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => navigate('/route-planner')} className="rounded border border-border bg-card px-3 py-2 text-xs font-semibold transition hover:border-accent">Route planner</button>
              <button type="button" onClick={() => openPage('/vehicles')} className="rounded bg-accent px-3 py-2 text-xs font-semibold text-white transition hover:bg-accent-hot">+ Add vehicle</button>
            </div>
          </div>
          <nav className="flex gap-6 px-4 text-sm sm:px-6" aria-label="Fleet view">
            <span className="border-b-2 border-accent pb-3 font-semibold text-accent" aria-current="page">Map</span>
            <button type="button" className="pb-3 text-muted transition hover:text-ink" onClick={() => openPage('/vehicles')}>Vehicles</button>
            <button type="button" className="pb-3 text-muted transition hover:text-ink" onClick={() => openPage('/drivers')}>Drivers</button>
          </nav>
        </header>

        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          <section className="flex h-[42%] min-h-[180px] shrink-0 flex-col overflow-hidden border-b border-border bg-card md:h-full md:w-[320px] md:border-b-0 md:border-r" aria-label="Fleet vehicles">
            <div className="shrink-0 space-y-3 border-b border-border p-3">
              <div className="flex gap-2">
                <label className="sr-only" htmlFor="fleet-search">Search fleet vehicles</label>
                <input id="fleet-search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search vehicles" className="min-w-0 flex-1 rounded border border-border bg-card px-3 py-2 text-sm text-ink outline-none placeholder:text-muted focus:border-accent" />
                <label className="sr-only" htmlFor="fleet-status">Vehicle status</label>
                <select id="fleet-status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="max-w-[115px] rounded border border-border bg-card px-2 py-2 text-xs text-ink outline-none focus:border-accent">
                  <option value="all">All status</option>
                  <option value="moving">Moving</option>
                  <option value="stopped">Stopped</option>
                </select>
              </div>
              <div className="flex items-center justify-between gap-2 text-xs text-muted">
                <span>{sampleFleet ? 'Sample fleet · no tracked vehicles' : `${trucks.length} vehicles`}</span>
                <button type="button" disabled={!token} onClick={refreshVehicles} className="font-semibold text-accent hover:underline disabled:opacity-50">Refresh</button>
              </div>
              {resourceError && <p className="text-xs text-accent-hot" role="alert">Vehicles unavailable: {resourceError}</p>}
              {selectedTruck && (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-dark/20 px-3 py-2">
                  <span className="truncate text-xs font-semibold text-ink">{selectedTruck.license_plate}</span>
                  <button
                    type="button"
                    className="shrink-0 rounded-md bg-accent px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-accent-hot"
                    onClick={() => token
                      ? navigate('/fleet-manager', { state: { truckId: selectedTruck.id, view: 'cameras' } })
                      : navigate('/login')}
                  >
                    View cameras
                  </button>
                </div>
              )}
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">
              {trucks.length === 0 ? (
                <p className="px-4 py-8 text-center text-sm text-muted">No vehicles match your search.</p>
              ) : trucks.map((truck) => (
                <button
                  type="button"
                  key={truck.id}
                  onClick={() => focusTruck(truck.id)}
                  aria-pressed={selectedTruckId === truck.id}
                  className={`flex w-full items-start gap-3 border-b border-border px-4 py-4 text-left transition hover:bg-accent/5 ${selectedTruckId === truck.id ? 'bg-accent/10' : ''}`}
                >
                  <span className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${truck.speedKph > 0 ? 'bg-green' : 'bg-muted'}`} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-ink">{truck.license_plate} <span className="font-normal text-muted">{truck.make} {truck.model}</span></span>
                    <span className="mt-1 block truncate text-xs text-muted">{driverByTruckId.get(truck.id)?.full_name ?? truck.eld?.driver_name ?? 'Unassigned driver'}</span>
                    <span className="mt-1 block truncate text-xs text-muted">{truck.statusLabel}</span>
                  </span>
                  <span className="shrink-0 text-xs text-muted">{truck.speedKph == null ? '—' : `${Math.round(truck.speedKph * 0.621371)} mph`}</span>
                </button>
              ))}
            </div>
          </section>

          <section className="relative min-h-[200px] min-w-0 flex-1 bg-band" aria-label="Fleet map">
            <div ref={mapElRef} className="fleet-portal-map absolute inset-0" />
            {mapError && <p role="alert" className="absolute bottom-4 left-4 z-[500] max-w-sm rounded border border-border bg-card p-3 text-xs text-ink shadow-float">Map unavailable: {mapError}</p>}
          </section>
        </div>
      </main>
    </div>
  )
}
