import { useEffect, useId, useMemo, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet.markercluster'
import 'leaflet/dist/leaflet.css'
import 'leaflet.markercluster/dist/MarkerCluster.css'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowPathIcon, ChartBarIcon, ChevronDownIcon, ClockIcon, Cog6ToothIcon, ExclamationTriangleIcon,
  InformationCircleIcon, MagnifyingGlassIcon, MapIcon, MapPinIcon,
  PlusIcon, ShareIcon, SparklesIcon, TruckIcon, VideoCameraIcon, XMarkIcon,
} from '@heroicons/react/24/outline'
import dashboardImage from './assets/dashboardimage.png'
import { AtondaWordmark } from './atondaBrand'
import { GOOGLE_MAPS_EMBED_API_KEY, NEW_JERSEY_CENTER, NEW_JERSEY_DEFAULT_ZOOM, USA_CENTER, USA_DEFAULT_ZOOM, RESOURCE_CONFIG, PLANNER_DEMO_VEHICLES, FLEET_VIEW_DEMO_SEEDS, ROUTE_SUGGESTIONS, FLEET_VIEW_DEMO_DRIVERS, isRailRouteActive, apiRequest, buildTruckLocation, distanceInKm, metersToFeet, getRailItems, getRailSections } from './appShared'
import { createUsStatesLayer } from './usStatesLayer'
import { LogoIcon, PlannerPanelIcon, PlannerThemeIcon, RailItemIcon } from './AppIcons'
import { FleetPortalRail, WeatherConditionIcon } from './AppShellComponents'
import DriverActivity from './DriverActivity'
import { useAppTheme } from './useAppTheme'
import { dutyMeta, buildEldInsights, useEldData } from './appEldShared'
import FleetOverview from './FleetOverview'
import { translate } from './i18n'

function fleetVehicleIcon(selected) {
  return L.divIcon({
    className: `fleet-vehicle-marker${selected ? ' fleet-vehicle-marker-selected' : ''}`,
    html: '<span class="fleet-vehicle-pin"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 5h11v11H3zM14 9h4l3 3v4h-7z"/><circle cx="7" cy="18" r="2"/><circle cx="18" cy="18" r="2"/></svg></span>',
    iconSize: [30, 36],
    iconAnchor: [15, 36],
  })
}

function AnimatedNumber({ value, decimals = 0 }) {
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
  return <>{display.toFixed(decimals)}</>
}

function GaugeRing({ pct, color, children }) {
  const clamped = Math.max(0, Math.min(100, pct))
  const circumference = 2 * Math.PI * 30
  return (
    <div className="relative mx-auto h-[76px] w-[76px]">
      <svg viewBox="0 0 76 76" className="h-full w-full -rotate-90" aria-hidden="true">
        <circle cx="38" cy="38" r="30" fill="none" strokeWidth="7" className="stroke-border/60" />
        <circle cx="38" cy="38" r="30" fill="none" strokeWidth="7" strokeLinecap="round" stroke={color}
          strokeDasharray={circumference} strokeDashoffset={circumference * (1 - clamped / 100)}
          style={{ transition: 'stroke-dashoffset 800ms cubic-bezier(0.22,1,0.36,1), stroke 300ms ease' }} />
      </svg>
      <div className="absolute inset-0 grid place-items-center">{children}</div>
    </div>
  )
}

export function RoutePlannerDashboard({ handleLogout, defaultPlannerOpen = true, fleetVehicles = null }) {
  const location = useLocation()
  const navigate = useNavigate()
  const plannerMapElRef = useRef(null)
  const plannerMapRef = useRef(null)
  const plannerMapLayerRef = useRef(null)
  const plannerStatesLayerRef = useRef(null)
  const plannerMarkersRef = useRef([])
  const plannerMapFittedRef = useRef(false)
  const [plannerOpen, setPlannerOpen] = useState(true)

  useEffect(() => {
    setPlannerOpen(true)
  }, [])
  const [origin, setOrigin] = useState('')
  const [destination, setDestination] = useState('')
  const [departure, setDeparture] = useState(() => new Date().toISOString().slice(0, 16))
  const [moreOptions, setMoreOptions] = useState(false)
  const [routeProfile, setRouteProfile] = useState('Balanced')
  const [routeReady, setRouteReady] = useState(false)
  const [theme, setTheme] = useAppTheme()
  const lightTheme = theme === 'light'
  const [plannerTick, setPlannerTick] = useState(0)
  const [selectedDemoVehicleId, setSelectedDemoVehicleId] = useState(null)
  const toggleTheme = () => setTheme(lightTheme ? 'dark' : 'light')

  const liveFleet = fleetVehicles?.length ? fleetVehicles : null
  const plannerVehicles = useMemo(() => liveFleet ?? PLANNER_DEMO_VEHICLES.map((vehicle) => {
    if (vehicle.speed === 0) return { ...vehicle, heading: 0, lat: vehicle.lat, lng: vehicle.lng }
    const phase = plannerTick / 2.4 + vehicle.phase
    return {
      ...vehicle,
      lat: vehicle.lat + Math.sin(phase) * 0.105,
      lng: vehicle.lng + Math.cos(phase) * 0.16,
      heading: (Math.atan2(-Math.sin(phase), Math.cos(phase)) * 180 / Math.PI + 360) % 360,
      speed: vehicle.speed + Math.round(Math.sin(phase * 1.7) * 5),
    }
  }), [plannerTick, liveFleet])

  useEffect(() => {
    plannerMapFittedRef.current = false
  }, [Boolean(liveFleet)])
  const selectedDemoVehicle = plannerVehicles.find((vehicle) => vehicle.id === selectedDemoVehicleId) ?? null

  function createPlannerMapLayer() {
    return L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
      className: 'osm-dark-tiles',
    })
  }

  useEffect(() => {
    if (!plannerMapElRef.current || plannerMapRef.current) return undefined
    const map = L.map(plannerMapElRef.current, { zoomControl: false, worldCopyJump: true, minZoom: 2 }).setView([USA_CENTER.lat, USA_CENTER.lng], USA_DEFAULT_ZOOM)
    plannerMapLayerRef.current = createPlannerMapLayer().addTo(map)
    plannerStatesLayerRef.current = createUsStatesLayer(lightTheme).addTo(map)
    L.control.zoom({ position: 'bottomright' }).addTo(map)
    plannerMapRef.current = map
    window.setTimeout(() => map.invalidateSize(), 0)
    return () => {
      map.remove()
      plannerMapRef.current = null
      plannerMapLayerRef.current = null
      plannerStatesLayerRef.current = null
      plannerMapFittedRef.current = false
    }
  }, [])

  useEffect(() => {
    const map = plannerMapRef.current
    if (!map) return
    plannerMapLayerRef.current?.remove()
    plannerMapLayerRef.current = createPlannerMapLayer().addTo(map)
    plannerStatesLayerRef.current?.remove()
    plannerStatesLayerRef.current = createUsStatesLayer(lightTheme).addTo(map)
  }, [lightTheme])

  useEffect(() => {
    const timerId = window.setInterval(() => setPlannerTick((tick) => tick + 1), 1200)
    return () => window.clearInterval(timerId)
  }, [])

  useEffect(() => {
    const map = plannerMapRef.current
    if (!map) return undefined
    plannerMarkersRef.current.forEach((marker) => marker.remove())
    plannerMarkersRef.current = plannerVehicles.map((vehicle) => {
      const selected = vehicle.id === selectedDemoVehicleId
      const marker = L.marker([vehicle.lat, vehicle.lng], {
        icon: fleetVehicleIcon(selected),
        keyboard: true,
        title: `${vehicle.id} · ${vehicle.make} ${vehicle.model}`,
      }).addTo(map)
      marker.bindTooltip(`${vehicle.id} · ${vehicle.speed === 0 ? vehicle.status || 'Stopped' : `${vehicle.speed} mph`}${vehicle.route ? `<br>${vehicle.route}` : ''}`, { direction: 'top', offset: [0, -18] })
      marker.on('click', () => setSelectedDemoVehicleId(vehicle.id))
      return marker
    })
    if (plannerMarkersRef.current.length > 0 && !plannerMapFittedRef.current) {
      const bounds = L.latLngBounds(plannerMarkersRef.current.map((marker) => marker.getLatLng()))
      map.fitBounds(bounds.pad(0.35), { maxZoom: 6, animate: false })
      plannerMapFittedRef.current = true
    }
    return () => plannerMarkersRef.current.forEach((marker) => marker.remove())
  }, [plannerVehicles, selectedDemoVehicleId])

  useEffect(() => {
    const map = plannerMapRef.current
    if (!map) return undefined
    const resizeMap = window.setTimeout(() => map.invalidateSize({ pan: false }), 270)
    return () => window.clearTimeout(resizeMap)
  }, [plannerOpen])

  function optimizeRoute() {
    if (!origin.trim() || !destination.trim()) return
    setRouteReady(true)
  }

  return (
    <div className={`grid min-h-svh grid-cols-1 text-ink md:grid-cols-[64px_minmax(0,1fr)] ${lightTheme ? 'bg-[#e8ecf1] text-[#111827]' : 'bg-portal-deep'}`}>
      <aside className="sticky top-0 z-20 flex h-14 w-full min-w-0 flex-row items-center gap-2 overflow-hidden border-b border-border bg-[#0a101b] px-2 py-1 md:static md:h-full md:w-auto md:flex-col md:gap-3 md:border-b-0 md:border-r md:px-0 md:py-4">
        <button className="grid h-11 w-11 place-items-center rounded-xl border border-border bg-white/5 text-[#FF4B2B] transition hover:-translate-y-px hover:border-[#FF4B2B]/60 hover:bg-[#FF4B2B]/10 active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" type="button" aria-label="Home" onClick={() => navigate('/')}><LogoIcon className="h-7 w-7 text-[#FF4B2B]" /></button>
        <div className="hidden min-w-0 flex-1 md:flex md:flex-col md:gap-2">
          {getRailSections('en').primary.map((item) => (
            <button type="button" key={item.key} className={`grid h-10 w-10 place-items-center rounded-lg transition hover:scale-105 hover:bg-white/5 active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${isRailRouteActive(location.pathname, item.to) ? 'bg-accent/15 text-accent hover:bg-accent/25' : 'text-muted hover:text-ink'}`} aria-label={item.title} title={item.title} onClick={() => item.to && navigate(item.to)}><RailItemIcon itemKey={item.key} /></button>
          ))}
          <select className="h-10 w-10 cursor-pointer rounded-lg border border-border bg-card text-center text-sm text-ink transition hover:border-accent/60 hover:bg-white/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" aria-label="More navigation" value="" onChange={(event) => navigate(event.target.value)}>
            <option value="" disabled>···</option>
            {getRailSections('en').more.map((item) => <option key={item.key} value={item.to}>{item.title}</option>)}
          </select>
        </div>
        <select className="min-w-0 flex-1 cursor-pointer rounded-lg border border-border bg-card px-2 py-2 text-sm text-ink transition hover:border-accent/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" aria-label="Fleet navigation" value="" onChange={(event) => navigate(event.target.value)}>
          <option value="" disabled>Fleet navigation</option>
          {[...getRailSections('en').primary, ...getRailSections('en').more].map((item) => <option key={item.key} value={item.to}>{item.title}</option>)}
        </select>
        <div className="flex shrink-0 flex-row gap-1 md:mt-auto md:flex-col md:gap-2">
          <button type="button" className="grid h-10 w-10 place-items-center rounded-lg text-muted transition hover:scale-105 hover:bg-white/5 hover:text-ink active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" aria-label={lightTheme ? 'Use dark mode' : 'Use light mode'} title={lightTheme ? 'Use dark mode' : 'Use light mode'} onClick={toggleTheme}><PlannerThemeIcon light={lightTheme} /></button>
          <button type="button" className="grid h-10 w-10 place-items-center rounded-lg text-muted transition hover:scale-105 hover:bg-white/5 hover:text-ink active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" aria-label="Compliance" title="Compliance" onClick={() => navigate('/compliance')}><RailItemIcon itemKey="support" /></button>
          <button type="button" className="grid h-10 w-10 place-items-center rounded-lg text-muted transition hover:scale-105 hover:bg-white/5 hover:text-ink active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" aria-label="Logout" title="Logout" onClick={handleLogout}><RailItemIcon itemKey="logout" /></button>
        </div>
      </aside>
      <main className="relative min-h-[calc(100svh-3.5rem)] md:min-h-0">
        <div ref={plannerMapElRef} className="absolute inset-0 h-full w-full" />
        {selectedDemoVehicle && (
          <article className="absolute left-4 top-4 z-10 w-64 space-y-1 rounded-xl border border-border bg-card/95 p-3 text-xs text-muted shadow-float" aria-live="polite">
            <button type="button" className="absolute right-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-md text-muted transition hover:rotate-90 hover:bg-[#FF4B2B]/15 hover:text-[#FF4B2B] active:scale-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" aria-label="Close vehicle details" onClick={() => setSelectedDemoVehicleId(null)}><XMarkIcon className="h-4 w-4" aria-hidden="true" /></button>
            <div className="flex items-center justify-between"><span className={selectedDemoVehicle.speed === 0 ? 'text-accent-hot' : 'text-green'}>{selectedDemoVehicle.status}</span><strong className="text-ink">{selectedDemoVehicle.id}</strong></div>
            <p>{selectedDemoVehicle.make} {selectedDemoVehicle.model}</p>
            <dl className="grid grid-cols-2 gap-1">
              <div><dt className="text-[10px] uppercase">Driver</dt><dd className="text-ink">{selectedDemoVehicle.driver}</dd></div>
              <div><dt className="text-[10px] uppercase">Speed</dt><dd className="text-ink">{selectedDemoVehicle.speed} mph</dd></div>
              <div><dt className="text-[10px] uppercase">Fuel</dt><dd className="text-ink">{selectedDemoVehicle.fuel}%</dd></div>
              <div><dt className="text-[10px] uppercase">Route</dt><dd className="text-ink">{selectedDemoVehicle.route}</dd></div>
            </dl>
          </article>
        )}
        {!routeReady && <button type="button" className="absolute bottom-4 left-1/2 z-10 -translate-x-1/2 rounded-full border border-border bg-card/95 px-4 py-2 font-head text-xs font-semibold shadow-float transition hover:-translate-y-0.5 hover:border-[#FF4B2B] hover:text-[#FF4B2B] hover:shadow-[0_10px_28px_rgba(255,75,43,0.3)] active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" onClick={() => navigate('/signup')}>Sign up to start using now</button>}
        {routeReady && <div className="absolute bottom-4 left-1/2 z-10 -translate-x-1/2 rounded-xl border border-green/30 bg-green/10 px-4 py-2 text-sm text-green">Route ready: {origin} to {destination}</div>}

        {!plannerOpen ? (
          <button
            type="button"
            className="fixed right-4 top-[4.5rem] z-[9999] flex items-center gap-2.5 rounded-xl border-2 border-[#FF4B2B] bg-[#FF4B2B] px-4 py-3 font-head text-sm font-bold uppercase tracking-wide text-white shadow-[0_12px_40px_rgba(255,75,43,0.55)] transition hover:-translate-y-0.5 hover:bg-[#ff6a4d] hover:shadow-[0_16px_48px_rgba(255,75,43,0.65)] active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            aria-label="Open route planner"
            onClick={() => setPlannerOpen(true)}
          >
            <PlannerPanelIcon open={false} />
            <span>Route Planner</span>
          </button>
        ) : (
          <section
            className="fixed right-4 top-[4.5rem] z-[9999] flex max-h-[min(760px,calc(100svh-5.5rem))] w-[min(400px,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-2xl border-2 border-[#FF4B2B] bg-[#0f1727] shadow-[0_18px_50px_rgba(0,0,0,0.65)]"
            aria-label="Route planner"
          >
            <header className="flex shrink-0 items-center gap-2 border-b border-[#FF4B2B]/40 bg-[#FF4B2B]/20 px-3 py-3">
              <AtondaWordmark className="min-w-0 flex-1 text-[17px]" textClass="text-white" />
              <strong className="shrink-0 rounded-md bg-[#FF4B2B] px-2.5 py-1 font-head text-[11px] font-bold uppercase tracking-wide text-white">Route Planner</strong>
              <button type="button" className="grid h-8 w-8 shrink-0 place-items-center rounded-md border border-white/20 bg-white/10 text-white transition hover:scale-105 hover:border-white/40 hover:bg-white/20 active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" aria-label={lightTheme ? 'Use dark mode' : 'Use light mode'} title={lightTheme ? 'Use dark mode' : 'Use light mode'} onClick={toggleTheme}><PlannerThemeIcon light={lightTheme} /></button>
              <button type="button" className="grid h-8 w-8 shrink-0 place-items-center rounded-md border border-white/20 bg-white/10 text-white transition hover:scale-105 hover:border-white/40 hover:bg-white/20 active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" aria-label="Collapse route planner" title="Collapse route planner" onClick={() => setPlannerOpen(false)}><PlannerPanelIcon open /></button>
            </header>
            <div className="flex-1 space-y-3 overflow-y-auto p-3 text-[#f5f5f2] [&_input]:w-full [&_input]:rounded-md [&_input]:border [&_input]:border-white/15 [&_input]:bg-[#17171a] [&_input]:px-3 [&_input]:py-2 [&_input]:text-sm [&_input]:text-[#f5f5f2] [&_input]:outline-none focus:[&_input]:border-[#FF4B2B] [&_select]:w-full [&_select]:rounded-md [&_select]:border [&_select]:border-white/15 [&_select]:bg-[#17171a] [&_select]:px-3 [&_select]:py-2 [&_select]:text-sm [&_select]:text-[#f5f5f2] [&_button]:rounded-md [&_button]:border [&_button]:border-white/15 [&_button]:bg-[#17171a] [&_button]:px-3 [&_button]:py-2 [&_button]:text-xs [&_button]:text-[#f5f5f2] [&_label]:text-white/60 [&_button]:transition [&_button:hover]:border-[#FF4B2B]/60 [&_button:hover]:bg-[#232328] [&_button:active]:scale-[0.98] [&_select]:cursor-pointer [&_select]:transition [&_select:hover]:border-[#FF4B2B]/60 [&_input]:transition [&_input:hover]:border-white/30 [&_label]:cursor-pointer">
              <article className="rounded-xl border border-white/10 bg-[#17171a] p-2.5">
                <img src={dashboardImage} alt="American long-haul semi truck" className="mb-2 aspect-[16/9] w-full rounded-lg object-cover" />
                {(() => {
                  const unit = selectedDemoVehicle ?? plannerVehicles[1] ?? plannerVehicles[0]
                  if (!unit) return null
                  return (
                    <>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-head text-sm font-semibold text-white"><strong>{unit.make} {unit.model}</strong></div>
                          <p className="mt-0.5 truncate text-[11px] text-white/55">{unit.id} · {unit.driver}</p>
                        </div>
                        <span className={`shrink-0 rounded-full px-2 py-0.5 font-head text-[9px] font-bold uppercase tracking-wide ${unit.speed === 0 ? 'bg-white/10 text-white/70' : 'bg-[#3ecf8e]/15 text-[#3ecf8e]'}`}>
                          {unit.status}
                        </span>
                      </div>
                      <div className="mt-2 flex justify-between text-[10px] text-white/55"><span>Fuel level</span><strong className="text-white">{unit.fuel}%</strong></div>
                      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10"><span className="block h-full bg-[#3ecf8e]" style={{ width: `${unit.fuel}%` }} /></div>
                      <p className="mt-2 truncate text-[11px] text-white/45">{unit.route}</p>
                    </>
                  )
                })()}
              </article>
              <label className="font-head text-[11px] font-semibold uppercase tracking-wider" htmlFor="planner-origin">Origin</label>
              <div><input id="planner-origin" value={origin} onChange={(event) => { setOrigin(event.target.value); setRouteReady(false) }} placeholder="Search origin location..." /></div>
              <div className="flex items-center justify-between"><label className="font-head text-[11px] font-semibold uppercase tracking-wider" htmlFor="planner-destination">Destinations</label><button type="button" className="inline-flex items-center gap-1" onClick={() => setDestination((value) => value ? `${value}; ` : value)}><PlusIcon className="h-4 w-4" aria-hidden="true" />Add Stop</button></div>
              <div><input id="planner-destination" value={destination} onChange={(event) => { setDestination(event.target.value); setRouteReady(false) }} placeholder="Search destination..." /></div>
              <label className="font-head text-[11px] font-semibold uppercase tracking-wider" htmlFor="planner-departure">Departure</label>
              <div className="flex gap-2"><input id="planner-departure" type="datetime-local" value={departure} onChange={(event) => setDeparture(event.target.value)} /><button type="button" onClick={() => setDeparture(new Date().toISOString().slice(0, 16))}>Now</button></div>
              <label className="font-head text-[11px] font-semibold uppercase tracking-wider" htmlFor="planner-profile">Optimization profile</label>
              <div><select id="planner-profile" value={routeProfile} onChange={(event) => setRouteProfile(event.target.value)}><option>Balanced</option><option>Lowest cost</option><option>Fastest arrival</option><option>Lowest emissions</option></select></div>
              <button type="button" className="inline-flex items-center gap-1" onClick={() => setMoreOptions((visible) => !visible)}><Cog6ToothIcon className="h-4 w-4" aria-hidden="true" />{moreOptions ? 'Hide Options' : 'More Options'}</button>
              {moreOptions && <div className="space-y-2 rounded-lg border border-white/10 bg-black/30 p-3 text-xs text-white/80"><label className="flex items-center gap-2"><input type="checkbox" defaultChecked /> Prefer commercial routes</label><label className="flex items-center gap-2"><input type="checkbox" /> Avoid tolls</label></div>}
              <div className="rounded-xl border border-white/10 bg-[#17171a] p-3 text-sm"><span className="text-white/55">Estimated trip</span><strong className="mt-1 block font-head text-white">{routeProfile === 'Fastest arrival' ? '6h 18m' : routeProfile === 'Lowest cost' ? '$184.60' : '482 mi'}</strong><small className="text-white/45">{routeProfile} routing is ready when locations are added.</small></div>
              <button type="button" className="!border-0 !bg-[#FF4B2B] !py-3 font-head text-sm font-bold uppercase tracking-wide !text-white transition hover:!bg-[#ff6a4d] hover:shadow-[0_10px_26px_rgba(255,75,43,0.45)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:!bg-[#FF4B2B] disabled:hover:shadow-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" disabled={!origin.trim() || !destination.trim()} onClick={optimizeRoute}>Optimize Route</button>
            </div>
          </section>
        )}
      </main>
    </div>
  )
}

export function Portal({
  token, resources, fleetCount,
  refreshAllResources, handleLogout, fetchResource, isDemoSession, language, setLanguage, managerMode = false, plannerMode = false,
}) {
  const location = useLocation()
  const navigate = useNavigate()
  const [railCollapsed, setRailCollapsed] = useState(false)
  const [managerPanelOpen, setManagerPanelOpen] = useState(true)
  const [weatherOpen, setWeatherOpen] = useState(false)
  const weatherDetailsId = useId()
  const [mapError, setMapError] = useState('')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [tick, setTick] = useState(0)
  const [selectedTruckId, setSelectedTruckId] = useState(null)
  const [cameraTargetId, setCameraTargetId] = useState(null)
  const [geofenceEnabled, setGeofenceEnabled] = useState(managerMode)
  const [geofenceRadiusKm, setGeofenceRadiusKm] = useState(25)

  const [weatherDetails, setWeatherDetails] = useState(null)
  const [weatherLoading, setWeatherLoading] = useState(false)
  const [weatherError, setWeatherError] = useState('')
  const [currentTime, setCurrentTime] = useState(() => new Date())
  const [truckTimezone, setTruckTimezone] = useState('UTC')

  const mapElRef = useRef(null)
  const mapRef = useRef(null)
  const markersRef = useRef([])
  const markerClusterRef = useRef(null)
  const geofenceRef = useRef(null)
  const mapViewportInitializedRef = useRef(false)
  const lastMapSelectionRef = useRef(null)
  const cameraSectionRef = useRef(null)
  const handledCameraNavigationRef = useRef(null)
  const fetchResourceRef = useRef(fetchResource)

  const truckResource = RESOURCE_CONFIG.find((r) => r.key === 'trucks')
  const driverResource = RESOURCE_CONFIG.find((r) => r.key === 'drivers')
  const liveRefreshMs = 10000
  const trucks = resources.trucks?.items ?? []
  const drivers = resources.drivers?.items ?? []
  const [eldStats, setEldStats] = useState([])
  const [eldStatsError, setEldStatsError] = useState('')
  const eldClockState = useEldData(token, managerMode ? '/eld/hos/clocks' : null, { refreshMs: liveRefreshMs })
  const trackedTrucks = useMemo(
    () => trucks.filter((truck) => truck.is_active !== false && truck.latitude != null && truck.longitude != null && truck.latitude !== '' && truck.longitude !== '' && Number.isFinite(Number(truck.latitude)) && Number.isFinite(Number(truck.longitude))),
    [trucks],
  )
  const useDemoFleetView = trackedTrucks.length === 0
  const localTrucks = useMemo(() => (
    useDemoFleetView
      ? FLEET_VIEW_DEMO_SEEDS.map((seed) => ({
        ...seed,
        license_plate: seed.plate,
        latitude: seed.baseLat,
        longitude: seed.baseLng,
        height_m: seed.heightM,
        length_m: seed.lengthM,
        is_demo: true,
      }))
      : trackedTrucks
  ), [useDemoFleetView, trackedTrucks])
  const localDrivers = useDemoFleetView ? FLEET_VIEW_DEMO_DRIVERS : drivers
  const eldStatByTruckId = useMemo(() => {
    const map = new Map()
    eldStats.forEach((stat) => {
      if (stat.truck_id !== null && stat.truck_id !== undefined) map.set(stat.truck_id, stat)
    })
    return map
  }, [eldStats])
  const eldClockByTruckId = useMemo(() => {
    const map = new Map()
    ;(Array.isArray(eldClockState.data) ? eldClockState.data : []).forEach((clock) => {
      if (clock.truck_id !== null && clock.truck_id !== undefined) map.set(clock.truck_id, clock)
    })
    return map
  }, [eldClockState.data])

  const driverByTruckId = useMemo(() => {
    const map = new Map()
    localDrivers.forEach((driver) => {
      if (driver.assigned_truck_id !== null && driver.assigned_truck_id !== undefined && !map.has(driver.assigned_truck_id)) {
        map.set(driver.assigned_truck_id, driver)
      }
    })
    return map
  }, [localDrivers])


  useEffect(() => {
    if (!token) {
      setEldStats([])
      setEldStatsError('')
      return undefined
    }
    let active = true
    const loadStats = () => {
      apiRequest('/eld/vehicles', { token })
        .then((rows) => {
          if (!active) return
          setEldStats(Array.isArray(rows) ? rows : [])
          setEldStatsError('')
        })
        .catch((err) => {
          if (active) setEldStatsError(err.message || 'Unable to load ELD vehicle health')
        })
    }
    loadStats()
    const timerId = window.setInterval(loadStats, liveRefreshMs)
    return () => {
      active = false
      window.clearInterval(timerId)
    }
  }, [token, liveRefreshMs])

  const railItems = getRailItems(language)
  const railSections = getRailSections(language)

  useEffect(() => {
    fetchResourceRef.current = fetchResource
  }, [fetchResource])

  useEffect(() => {
    if (!token || !truckResource || !driverResource) return
    fetchResource(truckResource)
    fetchResource(driverResource)
  }, [token, truckResource, driverResource, fetchResource])

  useEffect(() => {
    if (!token || !truckResource) return undefined
    const timerId = window.setInterval(() => {
      fetchResourceRef.current(truckResource)
    }, liveRefreshMs)
    return () => window.clearInterval(timerId)
  }, [token, truckResource, liveRefreshMs])

  useEffect(() => {
    if (!token) return undefined
    const id = window.setInterval(() => setTick((v) => v + 1), 6000)
    return () => window.clearInterval(id)
  }, [token])

  useEffect(() => {
    const id = window.setInterval(() => setCurrentTime(new Date()), 1000)
    return () => window.clearInterval(id)
  }, [])

  useEffect(() => {
    let active = true
    async function resolveTruckTimezone() {
      if (!managerMode) return
      if (!selectedTruck?.location) {
        setTruckTimezone('UTC')
        return
      }
      try {
        const lat = selectedTruck.location.lat
        const lon = selectedTruck.location.lng
        const resp = await fetch(
          `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}&current=temperature_2m&timezone=auto`,
        )
        const payload = await resp.json().catch(() => null)
        const zone = payload?.timezone
        if (active && typeof zone === 'string' && zone.length > 0) {
          setTruckTimezone(zone)
        }
      } catch {
        // keep last known timezone if lookup fails
      }
    }
    resolveTruckTimezone()
    return () => { active = false }
  }, [selectedTruckId, managerMode])

  const liveTrucks = useMemo(() => {
    return localTrucks.map((truck, index) => {
      if (truck.is_demo) {
        const phase = tick + index * 2.7
        const stopped = Boolean(truck.stopped)
        return {
          ...truck,
          location: {
            lat: stopped ? truck.baseLat : truck.baseLat + Math.sin(phase / 4) * 0.018,
            lng: stopped ? truck.baseLng : truck.baseLng + Math.cos(phase / 4) * 0.018,
            simulated: true,
          },
          speedKph: stopped ? 0 : Math.max(25, Math.round(truck.baseSpeed + Math.sin(phase / 3) * truck.variance)),
          statusLabel: stopped ? `Stopped · ${truck.stopReason}` : 'On route',
        }
      }

      const location = buildTruckLocation(truck, index, tick)
      const stat = eldStatByTruckId.get(truck.id)
      if (stat) {
        const duty = stat.duty_status ? dutyMeta(stat.duty_status).label : null
        return {
          ...truck,
          location,
          eld: stat,
          speedKph: stat.speed_mph == null && !managerMode && !plannerMode ? null : Math.round((stat.speed_mph ?? 0) * 1.60934),
          statusLabel: [duty, stat.location_name].filter(Boolean).join(' · ') || 'Reporting',
        }
      }
      if (!managerMode && !plannerMode) {
        return { ...truck, location, speedKph: null, statusLabel: truck.status || 'Status unavailable' }
      }
      const speedKph = 62 + ((Number(truck.id ?? index) * 7 + tick * 3) % 26)
      return {
        ...truck,
        location,
        speedKph,
        statusLabel: truck.status === 'on_trip' ? 'On route' : truck.status,
      }
    })
  }, [localTrucks, tick, eldStatByTruckId, managerMode, plannerMode])

  const plannerFleet = useMemo(() => {
    if (useDemoFleetView) return null
    return liveTrucks.map((truck) => ({
      id: truck.license_plate,
      truckId: truck.id,
      make: truck.make,
      model: truck.model,
      driver: truck.eld?.driver_name ?? driverByTruckId.get(truck.id)?.full_name ?? 'Unassigned',
      route: truck.eld?.location_name ?? '',
      status: truck.eld?.duty_status ? dutyMeta(truck.eld.duty_status).label : 'Reporting',
      speed: truck.speedKph == null ? 0 : Math.round(truck.speedKph * 0.621371),
      fuel: Math.round(truck.eld?.fuel_level_pct ?? 0),
      lat: truck.location.lat,
      lng: truck.location.lng,
      heading: truck.eld?.heading ?? 0,
    }))
  }, [useDemoFleetView, liveTrucks, driverByTruckId])

  const filteredTrucks = useMemo(() => {
    const q = search.trim().toLowerCase()
    return liveTrucks.filter((truck) => {
      const text = `${truck.license_plate} ${truck.make} ${truck.model} ${truck.statusLabel}`.toLowerCase()
      const matchesStatus = statusFilter === 'all' || (statusFilter === 'moving' ? truck.speedKph > 0 : truck.speedKph === 0)
      return text.includes(q) && matchesStatus
    })
  }, [liveTrucks, search, statusFilter])

  useEffect(() => {
    if (!mapElRef.current || mapRef.current) return

    let resizeTimer
    try {
      const map = L.map(mapElRef.current, {
        zoomControl: managerMode,
        zoomAnimation: false,
        attributionControl: true,
        worldCopyJump: true,
        minZoom: 2,
      }).setView([NEW_JERSEY_CENTER.lat, NEW_JERSEY_CENTER.lng], NEW_JERSEY_DEFAULT_ZOOM)
      if (!managerMode) L.control.zoom({ position: 'topright' }).addTo(map)

      const layerCandidates = [
        {
          url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
          options: { maxZoom: 19, attribution: '&copy; OpenStreetMap contributors', className: 'osm-dark-tiles' },
        },
        {
          url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
          options: { maxZoom: 19, maxNativeZoom: 16, attribution: 'Tiles &copy; Esri' },
        },
      ]

      let activeLayer = null
      let fallbackIndex = 0
      let tileErrors = 0
      let tileLoaded = false

      const attachLayer = (index) => {
        const source = layerCandidates[index]
        if (!source) {
          setMapError('Map tiles failed to load from all providers')
          return
        }

        if (activeLayer) {
          map.removeLayer(activeLayer)
        }

        tileErrors = 0
        tileLoaded = false
        activeLayer = L.tileLayer(source.url, source.options)
        activeLayer.on('tileload', () => {
          tileLoaded = true
          setMapError('')
        })
        activeLayer.on('tileerror', () => {
          tileErrors += 1
          if (!tileLoaded && tileErrors >= 2) {
            fallbackIndex += 1
            attachLayer(fallbackIndex)
          }
        })
        activeLayer.addTo(map)
      }

      attachLayer(fallbackIndex)
      if (managerMode) createUsStatesLayer(true).addTo(map)
      resizeTimer = window.setTimeout(() => map.invalidateSize(), 0)

      mapRef.current = map
      setMapError('')
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to initialize map'
      setMapError(msg)
    }

    return () => {
      window.clearTimeout(resizeTimer)
      if (mapRef.current) {
        mapRef.current.stop()
        mapRef.current.remove()
        mapRef.current = null
      }
      markerClusterRef.current = null
      mapViewportInitializedRef.current = false
      lastMapSelectionRef.current = null
    }
  }, [token, plannerMode, managerMode])

  useEffect(() => {
    if (!mapRef.current) return undefined
    const resizeMap = window.setTimeout(() => mapRef.current?.invalidateSize({ pan: false }), 280)
    return () => window.clearTimeout(resizeMap)
  }, [managerMode, managerPanelOpen, railCollapsed])

  // Keep Leaflet sized to its panel when the viewport itself changes
  // (window resize / device rotation) so tiles never leave an empty band.
  useEffect(() => {
    let timer
    const onResize = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => mapRef.current?.invalidateSize({ pan: false }), 160)
    }
    window.addEventListener('resize', onResize)
    window.addEventListener('orientationchange', onResize)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('resize', onResize)
      window.removeEventListener('orientationchange', onResize)
    }
  }, [])

  const selectedTruck = filteredTrucks.find((truck) => truck.id === selectedTruckId) ?? filteredTrucks[0]
  const mapTrucks = managerMode
    ? (selectedTruck ? [selectedTruck] : [])
    : filteredTrucks
  const selectedGeofenceCenter = selectedTruck
    ? selectedTruck.is_demo
      ? { lat: selectedTruck.baseLat, lng: selectedTruck.baseLng }
      : selectedTruck.location
    : null
  const selectedGeofenceDistance = selectedTruck && selectedGeofenceCenter
    ? distanceInKm(selectedGeofenceCenter, selectedTruck.location)
    : 0
  const selectedGeofenceInside = selectedGeofenceDistance <= geofenceRadiusKm
  const selectedTruckHeightM = Number(selectedTruck?.heightM ?? selectedTruck?.height_m ?? 4.2)
  const selectedTruckLengthM = Number(selectedTruck?.lengthM ?? selectedTruck?.length_m ?? 20)
  const routeRecommendations = useMemo(() => {
    return ROUTE_SUGGESTIONS.map((route) => ({
      ...route,
      safe: route.clearanceM >= selectedTruckHeightM && route.maxLengthM >= selectedTruckLengthM,
    })).sort((a, b) => Number(b.safe) - Number(a.safe) || a.distanceKm - b.distanceKm)
  }, [selectedTruckHeightM, selectedTruckLengthM])

  useEffect(() => {
    if (!mapRef.current) return

    markerClusterRef.current?.clearLayers()
    markersRef.current.forEach((marker) => marker.remove())
    markersRef.current = []
    if (geofenceRef.current) {
      geofenceRef.current.remove()
      geofenceRef.current = null
    }

    if (mapTrucks.length === 0) {
      mapRef.current.setView([NEW_JERSEY_CENTER.lat, NEW_JERSEY_CENTER.lng], NEW_JERSEY_DEFAULT_ZOOM)
      mapViewportInitializedRef.current = false
      return
    }

    const bounds = []
    if (geofenceEnabled && selectedTruck && selectedGeofenceCenter) {
      geofenceRef.current = L.circle(
        [selectedGeofenceCenter.lat, selectedGeofenceCenter.lng],
        {
          radius: geofenceRadiusKm * 1000,
          color: selectedGeofenceInside ? '#22a06b' : '#d04437',
          weight: 2,
          dashArray: '7 6',
          fillColor: selectedGeofenceInside ? '#62c59a' : '#ef8f84',
          fillOpacity: 0.12,
        },
      ).addTo(mapRef.current)
    }

    if (!managerMode && !markerClusterRef.current) {
      markerClusterRef.current = L.markerClusterGroup({
        showCoverageOnHover: false,
        maxClusterRadius: 45,
        iconCreateFunction: (cluster) => L.divIcon({
          className: 'fleet-marker-cluster',
          html: `<span>${cluster.getChildCount()}</span>`,
          iconSize: [36, 36],
        }),
      }).addTo(mapRef.current)
    }

    mapTrucks.forEach((truck) => {
      const isSelected = selectedTruckId === truck.id
      const marker = L.marker([truck.location.lat, truck.location.lng], {
        title: `${truck.license_plate} · ${truck.make} ${truck.model}`,
        icon: fleetVehicleIcon(isSelected),
      })

      if (managerMode) marker.addTo(mapRef.current)
      else markerClusterRef.current.addLayer(marker)
      marker.bindTooltip(`${truck.license_plate} · ${truck.make} ${truck.model}${truck.eld ? `<br>${truck.statusLabel}${truck.speedKph == null ? '' : ` · ${truck.speedKph} km/h`}` : ''}`, {
        direction: 'top',
        offset: [0, -8],
      })
      marker.on('click', () => setSelectedTruckId(truck.id))

      markersRef.current.push(marker)
      bounds.push([truck.location.lat, truck.location.lng])
    })

    const selectionChanged = lastMapSelectionRef.current !== selectedTruckId
    const shouldSetViewport = !mapViewportInitializedRef.current || selectionChanged

    if (shouldSetViewport) {
      if (!managerMode && selectionChanged && selectedTruckId && selectedTruck) {
        mapRef.current.setView([selectedTruck.location.lat, selectedTruck.location.lng], 10, { animate: false })
      } else if (mapTrucks.length === 1) {
        mapRef.current.setView([mapTrucks[0].location.lat, mapTrucks[0].location.lng], 10, { animate: false })
      } else {
        mapRef.current.fitBounds(bounds, { padding: [40, 40], maxZoom: 10, animate: false })
      }
      mapViewportInitializedRef.current = true
    }
    lastMapSelectionRef.current = selectedTruckId
  }, [geofenceEnabled, geofenceRadiusKm, managerMode, mapTrucks, selectedGeofenceCenter, selectedGeofenceInside, selectedTruck, selectedTruckId])

  useEffect(() => {
    let mounted = true
    async function loadWeather() {
      if (!managerMode) return
      if (!selectedTruck || !selectedTruck.location) {
        setWeatherDetails(null)
        setWeatherError('')
        return
      }
      setWeatherLoading(true)
      setWeatherError('')
      try {
        const lat = selectedTruck.location.lat
        const lon = selectedTruck.location.lng
        const res = await apiRequest(`/hazards/at?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}`)
        if (!mounted) return
        const pd = res?.provider_details ?? {}
        // pick the first provider with temperature info
        let picked = null
        for (const key of Object.keys(pd)) {
          const d = pd[key]
          if (d && (d.temp_c !== undefined || d.temperature_2m !== undefined || d.temp !== undefined)) {
            picked = { provider: key, data: d }
            break
          }
        }
        if (!picked) {
          // fallback to any provider
          const first = Object.keys(pd)[0]
          picked = first ? { provider: first, data: pd[first] } : null
        }
        if (picked) {
          const d = picked.data || {}
          const normalized = {
            provider: picked.provider,
            temp_c: d.temp_c ?? d.temperature_2m ?? d.temp,
            feels_like_c: d.feels_like_c ?? d.apparent_temperature,
            humidity_pct: d.humidity_pct ?? d.relative_humidity_2m,
            precip_mm: d.precip_mm ?? d.precipitation,
            cloud_cover_pct: d.cloud_cover_pct ?? d.cloud_cover,
            wind_m_s: d.wind_m_s ?? d.wind_speed_10m,
          }
          setWeatherDetails(normalized)
        } else {
          setWeatherError('Weather service returned no details')
        }
      } catch (err) {
        if (mounted) {
          setWeatherError('Weather refresh failed')
        }
      } finally {
        if (mounted) setWeatherLoading(false)
      }
    }
    loadWeather()
    return () => { mounted = false }
  }, [managerMode, selectedTruckId, selectedTruck?.location?.lat, selectedTruck?.location?.lng])

  function focusTruck(truckId) {
    setSelectedTruckId(truckId)
    const target = filteredTrucks.find((t) => t.id === truckId)
    if (!target || !mapRef.current) return
    mapRef.current.setView([target.location.lat, target.location.lng], 10, { animate: false })
  }


  useEffect(() => {
    if (filteredTrucks.length === 0) {
      setSelectedTruckId(null)
      return
    }
    if (managerMode && !filteredTrucks.some((truck) => truck.id === selectedTruckId)) {
      setSelectedTruckId(filteredTrucks[0].id)
    } else if (!managerMode && selectedTruckId != null && !filteredTrucks.some((truck) => truck.id === selectedTruckId)) {
      setSelectedTruckId(null)
    }
  }, [filteredTrucks, managerMode, selectedTruckId])

  useEffect(() => {
    if (!managerMode || location.state?.view !== 'cameras' || handledCameraNavigationRef.current === location.key) return
    const target = filteredTrucks.find((truck) => String(truck.id) === String(location.state.truckId))
    if (!target) return
    handledCameraNavigationRef.current = location.key
    setManagerPanelOpen(true)
    setSelectedTruckId(target.id)
    setCameraTargetId(target.id)
  }, [managerMode, location.key, location.state, filteredTrucks])

  useEffect(() => {
    if (cameraTargetId == null || selectedTruckId !== cameraTargetId || !cameraSectionRef.current) return
    cameraSectionRef.current.scrollIntoView({ block: 'start' })
    setCameraTargetId(null)
  }, [cameraTargetId, selectedTruckId])

  const selectedIndex = filteredTrucks.findIndex((truck) => truck.id === selectedTruck?.id)
  const selectedEld = selectedTruck?.eld ?? null
  const selectedEldClock = selectedTruck ? eldClockByTruckId.get(selectedTruck.id) : null
  const eldInsights = buildEldInsights(selectedEld, selectedEldClock)
  const currentDriver = selectedTruck
    ? driverByTruckId.get(selectedTruck.id) ?? (selectedEld?.driver_name ? { full_name: selectedEld.driver_name } : null)
    : null
  const speedMph = selectedTruck ? Math.round(selectedTruck.speedKph * 0.621371) : 0
  const movingMinutes = selectedTruck ? 8 + ((Number(selectedTruck.id ?? 1) * 3 + tick) % 68) : 0
  const fuelPct = selectedEld?.fuel_level_pct != null
    ? Math.round(selectedEld.fuel_level_pct)
    : selectedTruck ? 48 + ((Number(selectedTruck.id ?? 1) * 7 + tick * 2) % 43) : 0
  const engineLoad = selectedEld?.engine_rpm != null
    ? Math.min(100, Math.round((selectedEld.engine_rpm / 2100) * 100))
    : selectedTruck ? 15 + ((Number(selectedTruck.id ?? 1) * 5 + tick) % 65) : 0
  const batteryV = selectedEld?.battery_voltage != null
    ? Number(selectedEld.battery_voltage).toFixed(1)
    : selectedTruck ? (12 + ((Number(selectedTruck.id ?? 1) * 11 + tick) % 21) / 10).toFixed(1) : '12.0'
  const avgSpeedKph = filteredTrucks.length > 0
    ? Math.round(filteredTrucks.reduce((sum, truck) => sum + truck.speedKph, 0) / filteredTrucks.length)
    : 0
  const inMotionCount = filteredTrucks.filter((truck) => truck.speedKph > 0).length
  const topMovers = [...filteredTrucks]
    .sort((a, b) => b.speedKph - a.speedKph)
    .slice(0, 5)
  const attentionUnits = filteredTrucks
    .map((truck) => {
      const seed = Number(truck.id ?? 1)
      const unitFuel = 48 + ((seed * 7 + tick * 2) % 43)
      const unitEngine = 15 + ((seed * 5 + tick) % 65)
      return { ...truck, unitFuel, unitEngine }
    })
    .filter((truck) => truck.unitFuel < 60 || truck.unitEngine > 70)
    .slice(0, 5)
  const streetViewPoint = selectedTruck
    ? `${selectedTruck.location.lat},${selectedTruck.location.lng}`
    : ''
  const streetViewEmbedUrl = selectedTruck && GOOGLE_MAPS_EMBED_API_KEY
    ? `https://www.google.com/maps/embed/v1/streetview?key=${GOOGLE_MAPS_EMBED_API_KEY}&location=${encodeURIComponent(streetViewPoint)}&heading=${(tick * 18) % 360}&pitch=0&fov=80`
    : ''
  const streetViewMapsUrl = selectedTruck
    ? `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${encodeURIComponent(streetViewPoint)}`
    : ''
  function handleShareLocation() {
    if (!selectedTruck) return
    if (streetViewMapsUrl) {
      window.open(streetViewMapsUrl, '_blank', 'noopener,noreferrer')
      return
    }
    const fallbackUrl = `https://maps.google.com/?q=${selectedTruck.location.lat},${selectedTruck.location.lng}`
    window.open(fallbackUrl, '_blank', 'noopener,noreferrer')
  }

  const truckLocalTime = useMemo(() => {
    try {
      return new Intl.DateTimeFormat([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        timeZone: truckTimezone,
        hour12: false,
      }).format(currentTime)
    } catch {
      return currentTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })
    }
  }, [currentTime, truckTimezone])

  if (plannerMode) {
    return <RoutePlannerDashboard handleLogout={handleLogout} defaultPlannerOpen fleetVehicles={plannerFleet} />
  }

  if (!managerMode) {
    return (
      <FleetOverview
        token={token}
        navigate={navigate}
        handleLogout={handleLogout}
        currentPath={location.pathname === '/demo' ? '/portal' : location.pathname}
        railCollapsed={railCollapsed}
        setRailCollapsed={setRailCollapsed}
        trucks={filteredTrucks}
        driverByTruckId={driverByTruckId}
        selectedTruckId={selectedTruckId}
        focusTruck={focusTruck}
        search={search}
        setSearch={setSearch}
        statusFilter={statusFilter}
        setStatusFilter={setStatusFilter}
        mapElRef={mapElRef}
        mapError={mapError}
        resourceError={resources.trucks?.error}
        sampleFleet={useDemoFleetView}
        refreshVehicles={() => truckResource && fetchResource(truckResource)}
      />
    )
  }

  const kpiStats = [
    { label: 'Active', value: localTrucks.length, icon: TruckIcon, color: '#ff4b2b' },
    { label: 'Moving', value: liveTrucks.filter((truck) => truck.speedKph > 0).length, icon: MapPinIcon, color: '#33d17a' },
    { label: 'Alerts', value: eldInsights.length, icon: ExclamationTriangleIcon, color: eldInsights.length ? '#ff7a52' : '#33d17a' },
  ]

  return (
    <div className="fm-shell flex h-svh min-h-0 overflow-hidden font-body text-ink">
      <div className="hidden h-full lg:block">
        <FleetPortalRail
          railCollapsed={railCollapsed}
          setRailCollapsed={setRailCollapsed}
          railItems={railItems}
          currentPath={location.pathname}
          navigate={navigate}
          handleLogout={handleLogout}
        />
      </div>

      <main className="flex min-w-0 flex-1 flex-col">
        {/* Slim command header: title left, KPI strip right */}
        <header className="fm-topbar z-10 flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-b border-border px-4 py-2.5 pr-[7.5rem] sm:px-6 sm:pr-[8rem] xl:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <span className="fm-logo-tile grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-white"><TruckIcon className="h-5 w-5" aria-hidden="true" /></span>
            <div className="min-w-0">
              <p className="font-head text-[10px] font-bold uppercase tracking-[0.16em] text-muted">Fleet operations <span className="text-accent">/</span> Command center</p>
              <h1 className="truncate font-head text-[19px] font-semibold leading-tight tracking-[-0.01em] text-ink">Fleet manager</h1>
            </div>
            {useDemoFleetView && <span className="hidden shrink-0 items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-400/10 px-2.5 py-1 font-head text-[10px] font-bold uppercase tracking-wide text-amber-400 md:inline-flex"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-400" />Sample fleet</span>}
          </div>
          <div className="ml-auto flex items-center gap-2" aria-label="Fleet summary">
            {kpiStats.map((stat) => (
              <div key={stat.label} className="fm-kpi flex items-center gap-2.5 rounded-2xl px-3 py-1.5">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl" style={{ backgroundColor: `${stat.color}1f`, color: stat.color }}><stat.icon className="h-4 w-4" aria-hidden="true" /></span>
                <span className="leading-none">
                  <span className="block font-head text-[16px] font-semibold tabular-nums text-ink"><AnimatedNumber value={stat.value} /></span>
                  <span className="mt-0.5 block font-head text-[9px] font-bold uppercase tracking-[0.12em] text-muted">{stat.label}</span>
                </span>
              </div>
            ))}
          </div>
          <nav className="lg:hidden" aria-label={translate(language, 'Fleet navigation')}>
            <select className="max-w-[155px] cursor-pointer rounded-xl border border-border bg-card px-2 py-2 text-xs text-ink transition hover:border-accent/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" aria-label={translate(language, 'Fleet navigation')} value={location.pathname} onChange={(event) => navigate(event.target.value)}>
              {railSections.primary.map((item) => <option key={item.key} value={item.to}>{item.title}</option>)}
              <optgroup label={translate(language, 'More')}>
                {railSections.more.map((item) => <option key={item.key} value={item.to}>{item.title}</option>)}
              </optgroup>
            </select>
          </nav>
        </header>

        <div className="fleet-manager-scroll min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto flex w-full max-w-[1720px] flex-col gap-4 px-4 py-4 sm:px-6 lg:py-5 xl:px-8">
            {useDemoFleetView && (
              <p className="fm-rise flex items-center gap-2.5 rounded-2xl border border-sky-400/25 bg-sky-400/[0.07] px-4 py-2.5 text-[13px] text-body" role="status">
                <InformationCircleIcon className="h-5 w-5 shrink-0 text-sky-400" aria-hidden="true" />
                Sample fleet shown because no tracked vehicles are available. Monitor a vehicle, its location, and its operational details.
              </p>
            )}

            {/* ── Stage: units | map | selected vehicle ─────────────────── */}
            <div className={`grid min-w-0 gap-4 lg:grid-cols-[300px_minmax(0,1fr)] ${managerPanelOpen ? 'xl:grid-cols-[320px_minmax(0,1fr)_380px]' : 'xl:grid-cols-[320px_minmax(0,1fr)]'}`}>

              {/* Fleet units rail */}
              <article className="fm-card order-2 flex min-h-0 flex-col overflow-hidden lg:order-1 lg:row-span-2 xl:row-span-1" style={{ '--fm-delay': '0ms' }} aria-label="Fleet units">
                <div className="flex items-center justify-between border-b border-border/70 px-4 py-3">
                  <h2 className="flex items-center gap-2 font-head text-sm font-semibold text-ink"><span className="fm-head-tile"><TruckIcon className="h-4 w-4" aria-hidden="true" /></span>Fleet units</h2>
                  <span className="rounded-full bg-accent/10 px-2 py-0.5 font-head text-[10px] font-bold uppercase tracking-wide text-accent">{filteredTrucks.length} active</span>
                </div>
                <div className="flex min-h-0 flex-1 flex-col gap-3 p-3">
                  <div className="relative shrink-0">
                    <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
                    <input
                      className="h-11 w-full rounded-xl border border-border bg-dark/20 pl-9 pr-3 text-sm text-ink outline-none transition placeholder:text-muted hover:border-border-strong focus:border-[#FF4B2B] focus:ring-4 focus:ring-[#FF4B2B]/15"
                      placeholder="Search selected fleet unit"
                      aria-label="Search selected fleet unit"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                    />
                  </div>
                  <div className="fleet-manager-scroll max-h-80 min-h-0 flex-1 space-y-1.5 overflow-auto pr-1 lg:max-h-none">
                    {filteredTrucks.map((truck, index) => (
                      <button
                        key={truck.id}
                        type="button"
                        aria-pressed={selectedTruckId === truck.id}
                        className={`fm-unit ${selectedTruckId === truck.id ? 'fm-unit-selected' : ''} flex w-full items-center justify-between gap-3 rounded-2xl border px-3 py-2.5 text-left transition active:scale-[0.99] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent`}
                        onClick={() => focusTruck(truck.id)}
                      >
                        <span className={`relative grid h-10 w-10 shrink-0 place-items-center rounded-xl font-head text-[11px] font-bold ${selectedTruckId === truck.id ? 'bg-gradient-to-br from-[#FF4B2B] to-[#e83a1e] text-white shadow-[0_6px_16px_rgba(255,75,43,0.4)]' : 'fm-unit-tile text-muted'}`}>
                          {truck.license_plate.replace(/[^A-Z0-9]/gi, '').slice(-3)}
                          <span className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-card ${truck.speedKph > 0 ? 'bg-green' : 'bg-amber-400'}`} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className={`block truncate font-head text-sm font-semibold ${selectedTruckId === truck.id ? 'text-[#FF4B2B]' : 'text-ink'}`}>{truck.license_plate}</span>
                          <span className="block truncate text-xs text-muted">{truck.make} {truck.model}</span>
                        </span>
                        <span className="shrink-0 text-right">
                          <span className="block font-head text-[13px] font-semibold tabular-nums text-ink">{truck.speedKph} <span className="text-[10px] font-medium text-muted">km/h</span></span>
                          <span className="block text-[10px] uppercase tracking-wide text-muted">{selectedIndex === index ? 'Tracking' : `#${index + 1}`}</span>
                        </span>
                      </button>
                    ))}
                    {filteredTrucks.length === 0 && (
                      <p className="rounded-xl border border-dashed border-border px-3 py-6 text-center text-sm text-muted">No units match your search.</p>
                    )}
                  </div>
                </div>
              </article>

              {/* Map stage */}
              <section className="fm-card order-1 min-w-0 overflow-hidden lg:order-2" style={{ '--fm-delay': '60ms' }} aria-label="Fleet map">
                <div className="relative flex h-[400px] flex-col sm:h-[500px] lg:h-full lg:min-h-[560px] xl:min-h-[640px]">
                  {mapError && (
                    <div className="relative h-full min-h-[240px] overflow-hidden bg-[#101820]" aria-label="Dummy map">
                      <div className="absolute inset-0 opacity-30" />
                      <div className="absolute left-[10%] top-1/2 h-0.5 w-[80%] bg-border/40" />
                      <div className="absolute left-1/3 top-[15%] h-[70%] w-0.5 bg-border/40" />
                      <div className="absolute left-[55%] top-[20%] h-[55%] w-0.5 bg-border/40" />
                      <div className="absolute left-[28%] top-[42%] h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-ink bg-accent" />
                      <div className="absolute left-[48%] top-[58%] h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-ink bg-green" />
                      <div className="absolute left-[68%] top-[35%] h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-ink bg-accent-hot" />
                      <div className="absolute left-3 top-3 rounded bg-dark/80 px-2 py-1 font-head text-[10px] font-bold text-ink">New Jersey Demo Map</div>
                    </div>
                  )}
                  <div ref={mapElRef} className="fleet-portal-map relative min-h-0 flex-1" />

                  {/* Floating tracking chip */}
                  <div className="fm-glass absolute left-14 top-3 z-[500] flex max-w-[calc(100%-5rem)] items-center gap-2.5 rounded-2xl px-3.5 py-2.5">
                    <span className="fm-head-tile shrink-0"><MapIcon className="h-4 w-4" aria-hidden="true" /></span>
                    <span className="min-w-0 leading-tight">
                      <span className="flex items-center gap-2 font-head text-[13px] font-semibold text-ink">Vehicle tracking{selectedTruck && <span className="rounded-md bg-accent/12 px-1.5 py-0.5 text-[11px] font-bold text-accent">{selectedTruck.license_plate}</span>}</span>
                      <span className="block truncate text-[11px] text-muted">{mapTrucks.length} selected unit · {localTrucks.length} {useDemoFleetView ? 'sample vehicles' : 'tracked vehicles'}</span>
                    </span>
                    {!useDemoFleetView && <span className="hidden shrink-0 items-center gap-1.5 rounded-full border border-[#3ecf8e]/25 bg-[#3ecf8e]/10 px-2.5 py-1 font-head text-[10px] font-bold uppercase tracking-wide text-[#3ecf8e] sm:inline-flex"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#3ecf8e]" />Streaming</span>}
                    {useDemoFleetView && <span className="hidden shrink-0 rounded-full border border-accent/25 bg-accent/10 px-2.5 py-1 font-head text-[10px] font-bold uppercase tracking-wide text-accent sm:inline-flex">Sample location</span>}
                  </div>

                  {/* Weather chip */}
                  {selectedTruck && (
                    <div className="fleet-manager-scroll fm-glass absolute right-3 top-3 z-[500] max-h-[calc(100%-6rem)] w-[248px] max-w-[calc(100%-4.5rem)] overflow-y-auto rounded-2xl" aria-live="polite">
                      <button
                        type="button"
                        className="flex min-h-12 w-full items-center gap-2 px-3 py-2 text-left transition hover:bg-dark/30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent"
                        aria-label="Weather details"
                        aria-expanded={weatherOpen}
                        aria-controls={weatherOpen ? weatherDetailsId : undefined}
                        onClick={() => setWeatherOpen((open) => !open)}
                      >
                        {weatherDetails && <span className="shrink-0 text-accent"><WeatherConditionIcon weatherDetails={weatherDetails} /></span>}
                        <span className="min-w-0 flex-1">
                          <span className="block font-head text-xs font-semibold text-ink">Weather</span>
                          <span className="block truncate text-[11px] text-muted">{selectedTruck.license_plate} · {weatherLoading ? 'Updating' : truckLocalTime}</span>
                        </span>
                        <strong className="shrink-0 font-head text-base text-ink">{weatherDetails?.temp_c != null ? `${Math.round(weatherDetails.temp_c)}°C` : 'N/A'}</strong>
                        <ChevronDownIcon className={`h-4 w-4 shrink-0 text-muted transition-transform ${weatherOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
                      </button>
                      {weatherOpen && (
                        <div id={weatherDetailsId} className="border-t border-border px-3 py-3">
                          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-xs">
                            <div><dt className="text-muted">Feels like</dt><dd className="mt-0.5 font-semibold text-ink">{weatherDetails?.feels_like_c != null ? `${Math.round(weatherDetails.feels_like_c)}°C` : 'N/A'}</dd></div>
                            <div><dt className="text-muted">Humidity</dt><dd className="mt-0.5 font-semibold text-ink">{weatherDetails?.humidity_pct != null ? `${weatherDetails.humidity_pct}%` : 'N/A'}</dd></div>
                            <div><dt className="text-muted">Precipitation</dt><dd className="mt-0.5 font-semibold text-ink">{weatherDetails?.precip_mm != null ? `${weatherDetails.precip_mm} mm` : 'N/A'}</dd></div>
                            <div><dt className="text-muted">Cloud cover</dt><dd className="mt-0.5 font-semibold text-ink">{weatherDetails?.cloud_cover_pct != null ? `${weatherDetails.cloud_cover_pct}%` : 'N/A'}</dd></div>
                          </dl>
                          <p className="mt-3 border-t border-border pt-2 text-[10px] text-muted">{weatherDetails?.provider ?? 'Provider unavailable'} · {truckTimezone}</p>
                        </div>
                      )}
                      {weatherError && <p className="border-t border-border px-3 py-2 text-[11px] text-accent-hot" role="status">{weatherError}</p>}
                    </div>
                  )}

                  {/* Legend */}
                  <div className="fm-glass absolute bottom-[4.75rem] left-3 z-[500] hidden items-center gap-3 rounded-full px-3.5 py-1.5 text-[11px] text-muted sm:flex" aria-hidden="true">
                    <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-green" />Moving</span>
                    <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-amber-400" />Stopped</span>
                    {geofenceEnabled && <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full border border-dashed border-green" />Geofence</span>}
                  </div>

                  {/* Glass toolbar overlay */}
                  <div className="fm-glass absolute bottom-3 left-3 z-[500] flex max-w-[calc(100%-1.5rem)] flex-wrap items-center gap-1.5 rounded-2xl p-1.5">
                    {!managerPanelOpen && (
                      <button type="button" className="flex h-10 items-center gap-2 rounded-xl border border-[#FF4B2B]/50 bg-[#FF4B2B]/15 px-3 font-head text-xs font-bold uppercase tracking-wide text-[#FF4B2B] transition hover:-translate-y-px hover:bg-[#FF4B2B]/25 active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" aria-label="Open fleet manager" title="Open fleet manager" onClick={() => setManagerPanelOpen(true)}>
                        <PlannerPanelIcon open={false} /><span>Show panel</span>
                      </button>
                    )}
                    <button type="button" className="flex h-10 items-center gap-1.5 rounded-xl px-3 font-head text-xs font-semibold text-ink transition hover:bg-accent/10 hover:text-[#FF4B2B] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" onClick={() => truckResource && fetchResource(truckResource)} disabled={!token || !truckResource}><ArrowPathIcon className="h-4 w-4" aria-hidden="true" /><span className="hidden sm:inline">Refresh vehicles</span><span className="sm:hidden">Refresh</span></button>
                    <button type="button" className="flex h-10 items-center gap-1.5 rounded-xl px-3 font-head text-xs font-semibold text-ink transition hover:bg-accent/10 hover:text-[#FF4B2B] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" onClick={refreshAllResources} disabled={!token}><ArrowPathIcon className="h-4 w-4" aria-hidden="true" />Sync all</button>
                    <button type="button" className="flex h-10 items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#FF4B2B] to-[#ff6a4d] px-4 font-head text-xs font-semibold text-white shadow-[0_8px_22px_rgba(255,75,43,0.35)] transition hover:-translate-y-px hover:shadow-[0_10px_26px_rgba(255,75,43,0.45)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" onClick={handleShareLocation} disabled={!selectedTruck}><ShareIcon className="h-4 w-4" aria-hidden="true" />Share location</button>
                  </div>

                  {mapError && (
                    <div className="fm-glass absolute bottom-[4.75rem] right-3 z-[500] max-w-sm rounded-xl p-3 text-[10px] text-muted">
                      <strong className="text-ink">Fallback map active</strong>
                      <p className="mt-1">{mapError}. Showing built-in dummy map until map tiles are reachable.</p>
                    </div>
                  )}
                </div>
              </section>

              {/* Selected vehicle detail rail */}
              {managerPanelOpen && (
                <aside className="fm-card order-3 flex min-h-0 flex-col overflow-hidden lg:col-span-2 xl:col-span-1" style={{ '--fm-delay': '120ms' }} aria-label="Selected vehicle">
                  <div className="fm-hero relative overflow-hidden px-5 pb-5 pt-4 text-white">
                    <div className="flex items-start justify-between gap-3">
                      <p className="flex items-center gap-2 font-head text-[10px] font-bold uppercase tracking-[0.16em] text-white/70"><span className="h-2 w-2 rounded-full bg-[#FF4B2B]" />Selected vehicle</p>
                      <button type="button" className="flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-2.5 text-xs font-semibold text-white backdrop-blur transition hover:border-white/40 hover:bg-white/20 active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" aria-label="Collapse fleet manager" title="Collapse fleet manager" onClick={() => setManagerPanelOpen(false)}>
                        <PlannerPanelIcon open /><span>Hide panel</span>
                      </button>
                    </div>
                    <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
                      <div className="min-w-0">
                        <h2 className="font-head text-[34px] font-semibold leading-none tracking-[-0.03em]">{selectedTruck ? selectedTruck.license_plate : 'Select a unit'}</h2>
                        <p className="mt-1.5 text-[13px] text-white/70">{selectedTruck ? `${selectedTruck.make} ${selectedTruck.model}` : 'Focused unit monitoring'}</p>
                      </div>
                      <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 font-head text-[10px] font-bold uppercase tracking-wide ${selectedTruck && selectedTruck.speedKph > 0 ? 'bg-[#33d17a]/20 text-[#5eeaa0]' : 'bg-white/10 text-white/70'}`}>
                        <span className={`h-1.5 w-1.5 rounded-full ${selectedTruck && selectedTruck.speedKph > 0 ? 'animate-pulse bg-[#33d17a]' : 'bg-white/50'}`} />
                        {selectedTruck && selectedTruck.speedKph > 0 ? 'In motion' : 'Idle'}
                      </span>
                    </div>
                    {selectedTruck && (
                      <>
                        <div className="mt-5 flex items-end justify-between gap-3">
                          <p className="font-head text-[44px] font-semibold leading-none tracking-[-0.03em] tabular-nums"><AnimatedNumber value={speedMph} /><span className="ml-1.5 text-base font-medium text-white/60">mph</span></p>
                          <p className="pb-1 text-right text-xs leading-relaxed text-white/70">{selectedTruck.speedKph > 0 ? `In motion for ${movingMinutes}m` : 'Currently stopped'}<span className="block text-white/50">Now · {truckLocalTime}</span></p>
                        </div>
                        <div className="fm-bar fm-bar-hero mt-3" aria-hidden="true"><span style={{ width: `${Math.min(100, (selectedTruck.speedKph / Math.max(1, ...filteredTrucks.map((t) => t.speedKph))) * 100)}%`, background: 'linear-gradient(90deg,#0e9c8a,#33d17a)' }} /></div>
                        <div className="mt-4 flex items-center gap-3 rounded-2xl border border-white/12 bg-white/[0.07] px-3.5 py-3 backdrop-blur">
                          <span className="relative grid h-11 w-11 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#0e9c8a] to-[#052424] font-head text-[13px] font-bold text-white ring-2 ring-[#33d17a]/50">
                            {(currentDriver?.full_name ?? 'U').split(' ').map((part) => part[0]).slice(0, 2).join('')}
                            <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-[#07302b] bg-[#33d17a]" />
                          </span>
                          <span className="min-w-0">
                            <span className="block font-head text-[10px] font-semibold uppercase tracking-wider text-white/55">Current driver</span>
                            <span className="block truncate font-head text-sm font-semibold">{currentDriver?.full_name ?? 'Unassigned'}</span>
                          </span>
                          <span className="ml-auto shrink-0 text-right text-[11px] leading-relaxed text-white/60">{selectedTruck.location.lat.toFixed(4)}, {selectedTruck.location.lng.toFixed(4)}<span className="block">New Jersey</span></span>
                        </div>
                      </>
                    )}
                  </div>

                  <div className="flex flex-1 flex-col gap-4 p-4 sm:p-5">
                    {filteredTrucks.length > 0 && (
                      <label className="block space-y-1.5" htmlFor="fleet-manager-unit">
                        <span className="font-head text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">Managed fleet unit</span>
                        <select
                          id="fleet-manager-unit"
                          className="h-11 w-full cursor-pointer rounded-xl border border-border bg-card px-3 text-sm text-ink outline-none transition hover:border-[#FF4B2B]/60 focus:border-[#FF4B2B] focus:ring-4 focus:ring-[#FF4B2B]/15"
                          value={selectedTruck ? String(selectedTruck.id) : ''}
                          onChange={(e) => {
                            const target = filteredTrucks.find((truck) => String(truck.id) === e.target.value)
                            if (target) focusTruck(target.id)
                          }}
                        >
                          {filteredTrucks.map((truck) => (
                            <option key={truck.id} value={String(truck.id)}>{truck.license_plate} · {truck.make} {truck.model}</option>
                          ))}
                        </select>
                      </label>
                    )}
                    <div className="fm-tabs relative grid grid-cols-3 rounded-2xl border border-border bg-dark/25 p-1" role="tablist" aria-label="Vehicle views">
                      <span className="fm-tab-pill" aria-hidden="true" />
                      <button type="button" role="tab" aria-selected="true" className="relative z-10 rounded-xl px-2 py-2.5 font-head text-[11px] font-semibold text-[#FF4B2B] transition active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" onClick={() => navigate('/fleet-manager')}>Live</button>
                      <button type="button" role="tab" aria-selected="false" className="relative z-10 rounded-xl px-2 py-2.5 font-head text-[11px] font-semibold text-muted transition hover:text-ink active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" onClick={() => navigate('/history')}>History</button>
                      <button type="button" role="tab" aria-selected="false" className="relative z-10 rounded-xl px-2 py-2.5 font-head text-[11px] font-semibold text-muted transition hover:text-ink active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" onClick={() => navigate('/drivers')}>Profile</button>
                    </div>
                    {selectedTruck && (
                      <div className="grid grid-cols-2 gap-2.5">
                        <div className="fm-tile rounded-2xl px-3.5 py-3">
                          <p className="font-head text-[10px] font-semibold uppercase tracking-wider text-muted">Height</p>
                          <p className="mt-1 font-head text-[17px] font-semibold tabular-nums text-ink">{metersToFeet(selectedTruckHeightM).toFixed(1)} <span className="text-xs font-medium text-muted">ft</span></p>
                        </div>
                        <div className="fm-tile rounded-2xl px-3.5 py-3">
                          <p className="font-head text-[10px] font-semibold uppercase tracking-wider text-muted">Length</p>
                          <p className="mt-1 font-head text-[17px] font-semibold tabular-nums text-ink">{metersToFeet(selectedTruckLengthM).toFixed(1)} <span className="text-xs font-medium text-muted">ft</span></p>
                        </div>
                      </div>
                    )}
                  </div>
                </aside>
              )}
            </div>

            {/* ── Bento below the stage ─────────────────────────────────── */}
            {managerPanelOpen && (selectedTruck ? (
              <div className="grid min-w-0 items-stretch gap-4 md:grid-cols-2 xl:grid-cols-12">
                <article className="fm-card flex flex-col overflow-hidden xl:col-span-4" style={{ '--fm-delay': '0ms' }}>
                  <div className="flex items-center justify-between border-b border-border/70 px-4 py-3">
                    <h3 className="flex items-center gap-2 font-head text-sm font-semibold text-ink"><span className="fm-head-tile"><ClockIcon className="h-4 w-4" aria-hidden="true" /></span>Live status</h3>
                    <span className="rounded-full bg-green/10 px-2 py-0.5 font-head text-[10px] font-bold uppercase tracking-wide text-green">Now · {truckLocalTime}</span>
                  </div>
                  <div className="flex flex-1 flex-col gap-3 p-4">
                    <div className="fm-tile rounded-2xl p-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-head text-[10px] font-semibold uppercase tracking-wider text-muted">Geofence</p>
                        <span className={`rounded-full px-2 py-0.5 font-head text-[10px] font-bold uppercase tracking-wide ${selectedGeofenceInside ? 'bg-green/15 text-green' : 'bg-accent-hot/15 text-accent-hot'}`}>{selectedGeofenceInside ? 'Inside zone' : 'Outside zone'}</span>
                      </div>
                      <div className="mt-3 flex flex-wrap items-end gap-2">
                        <label className="min-w-[110px] flex-1 space-y-1 text-xs text-muted">
                          <span>Radius (km)</span>
                          <input className="h-10 w-full rounded-lg border border-border bg-card px-2.5 text-sm text-ink outline-none transition hover:border-border-strong focus:border-[#FF4B2B] focus:ring-4 focus:ring-[#FF4B2B]/15" type="number" min="1" max="500" value={geofenceRadiusKm} onChange={(e) => setGeofenceRadiusKm(Math.max(1, Number(e.target.value) || 1))} />
                        </label>
                        <button type="button" className="h-10 rounded-lg border border-border bg-card px-3 font-head text-xs font-semibold text-ink transition hover:border-[#FF4B2B] hover:text-[#FF4B2B] active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" onClick={() => setGeofenceEnabled((enabled) => !enabled)}>{geofenceEnabled ? 'Hide fence' : 'Show fence'}</button>
                      </div>
                      <p className="mt-2 text-xs text-muted">{selectedGeofenceDistance.toFixed(1)} km from zone center</p>
                    </div>
                    <dl className="grid grid-cols-2 gap-2.5 text-sm">
                      <div className="fm-tile rounded-2xl px-3.5 py-3"><dt className="font-head text-[10px] font-semibold uppercase tracking-wider text-muted">Position</dt><dd className="mt-1 font-head text-[13px] font-semibold tabular-nums text-ink">{selectedTruck.location.lat.toFixed(4)}, {selectedTruck.location.lng.toFixed(4)}</dd></div>
                      <div className="fm-tile rounded-2xl px-3.5 py-3"><dt className="font-head text-[10px] font-semibold uppercase tracking-wider text-muted">Status</dt><dd className="mt-1 truncate font-head text-[13px] font-semibold text-ink">{selectedTruck.statusLabel}</dd></div>
                    </dl>
                  </div>
                </article>

                <article className="fm-card flex flex-col overflow-hidden xl:col-span-4" style={{ '--fm-delay': '70ms' }}>
                  <div className="flex items-center justify-between border-b border-border/70 px-4 py-3">
                    <h3 className="flex items-center gap-2 font-head text-sm font-semibold text-ink"><span className="fm-head-tile"><ChartBarIcon className="h-4 w-4" aria-hidden="true" /></span>Telematics</h3>
                    <span className="font-head text-[10px] font-bold uppercase tracking-wider text-muted">Updated now</span>
                  </div>
                  <div className="grid flex-1 grid-cols-3 items-center gap-2 p-4">
                    {[
                      { label: 'Fuel', pct: fuelPct, display: <><AnimatedNumber value={fuelPct} />%</>, color: fuelPct < 25 ? '#ff4b2b' : fuelPct < 45 ? '#e39a12' : '#33d17a' },
                      { label: 'Engine', pct: engineLoad, display: <><AnimatedNumber value={engineLoad} />%</>, color: engineLoad > 85 ? '#ff4b2b' : engineLoad > 65 ? '#e39a12' : '#0e9c8a' },
                      { label: 'Battery', pct: ((Number(batteryV) - 11) / 3.5) * 100, display: <><AnimatedNumber value={Number(batteryV)} decimals={1} />V</>, color: Number(batteryV) < 12 ? '#e39a12' : '#33d17a' },
                    ].map((metric) => (
                      <div key={metric.label} className="text-center">
                        <GaugeRing pct={metric.pct} color={metric.color}><span className="font-head text-[15px] font-semibold tabular-nums text-ink">{metric.display}</span></GaugeRing>
                        <p className="mt-2 font-head text-[10px] font-bold uppercase tracking-[0.12em] text-muted">{metric.label}</p>
                      </div>
                    ))}
                  </div>
                </article>

                <article className="fm-card flex flex-col overflow-hidden md:col-span-2 xl:col-span-4" style={{ '--fm-delay': '140ms' }}>
                  <div className="flex items-start justify-between gap-3 border-b border-border/70 px-4 py-3">
                    <div>
                      <h3 className="flex items-center gap-2 font-head text-sm font-semibold text-ink"><span className="fm-head-tile"><SparklesIcon className="h-4 w-4" aria-hidden="true" /></span>AI fleet insights</h3>
                      <p className="mt-1 text-[11px] text-muted">Actionable signals from synced ELD data</p>
                    </div>
                    <span className="shrink-0 rounded-full border border-border bg-dark/30 px-2 py-1 font-head text-[9px] font-bold uppercase tracking-wide text-muted">ELD</span>
                  </div>
                  <div className="flex flex-1 flex-col gap-2.5 p-3">
                    {eldStatsError ? (
                      <p className="rounded-xl border border-accent-hot/30 bg-accent-hot/10 px-3 py-2.5 text-xs text-accent-hot" role="alert">ELD insights unavailable: {eldStatsError}</p>
                    ) : eldInsights.length > 0 ? (
                      eldInsights.map((insight) => (
                        <div key={insight.title} className={`rounded-xl border px-3 py-2.5 ${insight.severity === 'critical' ? 'border-red-400/35 bg-red-500/[0.07]' : insight.severity === 'warning' ? 'border-accent-hot/30 bg-accent-hot/[0.06]' : 'border-green/25 bg-green/[0.04]'}`}>
                          <p className={`font-head text-xs font-semibold ${insight.severity === 'critical' ? 'text-red-300' : insight.severity === 'warning' ? 'text-accent-hot' : 'text-green'}`}>{insight.title}</p>
                          <p className="mt-1 text-xs leading-relaxed text-body">{insight.detail}</p>
                        </div>
                      ))
                    ) : (
                      <div className="flex flex-1 flex-col items-start justify-center rounded-xl border border-dashed border-border px-4 py-4">
                        <p className="text-[13px] leading-relaxed text-muted">Connect and sync an ELD provider to generate vehicle-health and HOS insights for this fleet.</p>
                        <button type="button" className="mt-2.5 rounded font-head text-[12px] font-semibold text-[#FF4B2B] transition hover:text-[#ff7a52] hover:underline hover:underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" onClick={() => navigate('/integrations')}>Connect ELD provider</button>
                      </div>
                    )}
                    {!eldStatsError && eldClockState.error && <p className="text-[10px] text-muted" role="status">HOS signal unavailable: {eldClockState.error}</p>}
                    <p className="text-[10px] leading-relaxed text-muted">Explainable ELD signal analysis; review recommendations before acting.</p>
                  </div>
                </article>

                <article className="fm-card flex flex-col overflow-hidden md:col-span-2 xl:col-span-8" style={{ '--fm-delay': '210ms' }}>
                  <div className="flex items-center justify-between border-b border-border/70 px-4 py-3">
                    <h3 className="flex items-center gap-2 font-head text-sm font-semibold text-ink"><span className="fm-head-tile"><MapPinIcon className="h-4 w-4" aria-hidden="true" /></span>Suggested routes</h3>
                    <span className="rounded-full bg-green/10 px-2 py-0.5 font-head text-[10px] font-bold uppercase tracking-wide text-green">Clearance checked</span>
                  </div>
                  <div className="grid flex-1 gap-2.5 p-3 sm:grid-cols-2">
                    {routeRecommendations.map((route, routeIndex) => (
                      <div key={route.name} className={`fm-route rounded-2xl border px-4 py-3.5 transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_12px_28px_rgba(0,0,0,0.24)] ${route.safe ? 'border-green/25 bg-green/[0.05]' : 'border-accent-hot/25 bg-accent-hot/[0.05]'} ${routeIndex === 0 && route.safe ? 'ring-1 ring-green/40' : ''}`}>
                        <div className="flex items-start justify-between gap-3">
                          <p className="flex min-w-0 flex-wrap items-center gap-2 font-head text-sm font-semibold text-ink"><span className={`grid h-6 w-6 shrink-0 place-items-center rounded-md font-head text-[11px] font-bold ${route.safe ? 'bg-green/15 text-green' : 'bg-accent-hot/15 text-accent-hot'}`}>{String(routeIndex + 1).padStart(2, '0')}</span>{route.name}{routeIndex === 0 && route.safe && <span className="rounded-full bg-green px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-[#04150c]">Best match</span>}</p>
                          <span className={`shrink-0 rounded-full px-2 py-0.5 font-head text-[10px] font-bold uppercase tracking-wide ${route.safe ? 'bg-green/15 text-green' : 'bg-accent-hot/15 text-accent-hot'}`}>{route.safe ? 'Recommended' : 'Avoid'}</span>
                        </div>
                        <p className="mt-1.5 text-xs leading-relaxed text-muted">{route.detail}</p>
                        <p className="mt-3 flex flex-wrap gap-1.5 text-[11px] text-body">
                          <span className="fm-chip rounded-md px-2 py-1">Bridge {metersToFeet(route.clearanceM).toFixed(1)} ft</span>
                          <span className="fm-chip rounded-md px-2 py-1">Max length {metersToFeet(route.maxLengthM).toFixed(1)} ft</span>
                          <span className="fm-chip rounded-md px-2 py-1 font-semibold text-ink">{route.distanceKm} km</span>
                        </p>
                      </div>
                    ))}
                  </div>
                </article>

                <article ref={cameraSectionRef} className="fm-card flex flex-col overflow-hidden md:col-span-2 xl:col-span-4" style={{ '--fm-delay': '280ms' }}>
                  <div className="flex items-center justify-between border-b border-border/70 px-4 py-3">
                    <h3 className="flex items-center gap-2 font-head text-sm font-semibold text-ink"><span className="fm-head-tile"><VideoCameraIcon className="h-4 w-4" aria-hidden="true" /></span>Cameras</h3>
                    <span className="text-xs text-muted">{selectedTruck.license_plate}</span>
                  </div>
                  <div className="flex flex-1 flex-col gap-3 p-3">
                    <div className="flex items-start gap-3 rounded-2xl border border-dashed border-border bg-dark/20 px-3.5 py-3.5">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white/5 text-muted"><VideoCameraIcon className="h-5 w-5" aria-hidden="true" /></span>
                      <p className="text-sm leading-relaxed text-muted">Camera feeds are unavailable until a camera provider is connected.</p>
                    </div>
                    <div className="flex flex-1 flex-col overflow-hidden rounded-2xl border border-border bg-dark/20">
                      <div className="flex items-center justify-between gap-2 px-3 py-2">
                        <strong className="font-head text-xs font-semibold text-ink">Google Street View</strong>
                        <a className="rounded font-head text-[11px] font-semibold text-[#FF4B2B] transition hover:text-[#ff7a52] hover:underline hover:underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" href={streetViewMapsUrl} target="_blank" rel="noreferrer">Open full view</a>
                      </div>
                      {streetViewEmbedUrl ? (
                        <iframe className="aspect-video w-full flex-1 border-t border-border bg-dark" title="Google Street View near selected vehicle" src={streetViewEmbedUrl} allowFullScreen loading="lazy" referrerPolicy="no-referrer-when-downgrade" />
                      ) : (
                        <div className="flex min-h-[150px] flex-1 flex-col items-center justify-center gap-2 border-t border-border px-4 py-6 text-center text-sm text-muted">
                          <p>Street View embed is not configured yet.<span className="mt-1 block font-mono text-[11px] text-muted/80">Add VITE_GOOGLE_MAPS_EMBED_API_KEY in frontend/.env</span></p>
                          <a className="rounded font-head text-xs font-semibold text-[#FF4B2B] transition hover:text-[#ff7a52] hover:underline hover:underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" href={streetViewMapsUrl} target="_blank" rel="noreferrer">Open Street View in Google Maps</a>
                        </div>
                      )}
                    </div>
                  </div>
                </article>

                <section className="fm-driver-activity min-w-0 md:col-span-2 xl:col-span-12" aria-label="Driver activity feed"><DriverActivity token={token} /></section>
              </div>
            ) : (
              <div className="grid min-w-0 gap-4">
                <div className="fm-card rounded-3xl border-dashed px-4 py-12 text-center">
                  <p className="font-head text-sm font-semibold text-ink">No trucks yet</p>
                  <p className="mt-1 text-sm text-muted">Create one and refresh trucks to start monitoring.</p>
                </div>
                <section className="fm-driver-activity min-w-0" aria-label="Driver activity feed"><DriverActivity token={token} /></section>
              </div>
            ))}
          </div>
        </div>
      </main>
    </div>
  )

}

// ─── Auth wrapper ─────────────────────────────────────────────────────────────
