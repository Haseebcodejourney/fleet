import L from 'leaflet'
import { feature } from 'topojson-client'
import usStatesTopo from 'us-atlas/states-10m.json'
import heroVideo from './assets/Hailuo_Video_A cinematic realistic fleet of_554063152114913281.mp4'
import { translate } from './i18n'

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api'
export const GOOGLE_MAPS_EMBED_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_EMBED_API_KEY ?? ''
export const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID ?? ''
export const NEW_JERSEY_CENTER = { lat: 40.0583, lng: -74.4057 }
export const NEW_JERSEY_DEFAULT_ZOOM = 8
export const USA_CENTER = { lat: 39.8283, lng: -98.5795 }
export const USA_DEFAULT_ZOOM = 4
const US_STATES_GEOJSON = feature(usStatesTopo, usStatesTopo.objects.states)
export const HERO_VIDEO_URL = heroVideo

export function createUsStatesLayer(isLight = false) {
  return L.geoJSON(US_STATES_GEOJSON, {
    style: {
      color: isLight ? '#475569' : '#94a3b8',
      weight: 1.25,
      opacity: isLight ? 0.75 : 0.85,
      fillColor: isLight ? '#94a3b8' : '#1e293b',
      fillOpacity: isLight ? 0.06 : 0.12,
    },
    onEachFeature: (stateFeature, layer) => {
      const name = stateFeature.properties?.name
      if (!name) return
      layer.bindTooltip(name, {
        permanent: true,
        direction: 'center',
        className: `us-state-label${isLight ? ' light' : ''}`,
        opacity: 1,
      })
    },
  })
}

export const RESOURCE_CONFIG = [
  {
    key: 'trucks',
    label: 'Trucks',
    path: '/trucks/',
    template: { license_plate: 'AB-1234', make: 'Volvo', model: 'FH16', year: 2021, capacity_tons: 24, latitude: 40.7357, longitude: -74.1724 },
  },
  {
    key: 'drivers',
    label: 'Drivers',
    path: '/drivers/',
    template: {
      full_name: 'Alex Driver',
      email: 'alex.driver@example.com',
      phone: '+1-555-0100',
      license_number: 'D1234567',
      license_class: 'C',
      license_state: 'NJ',
      license_issue_date: '2024-01-10',
      license_expiry: '2030-12-31',
      date_of_birth: '1992-04-18',
      address: '123 Fleet Ave, Newark, NJ',
      emergency_contact_name: 'Sam Driver',
      emergency_contact_phone: '+1-555-0101',
      notes: 'Prefers regional routes',
      assigned_truck_id: null,
    },
  },
  {
    key: 'trips',
    label: 'Trips',
    path: '/trips/',
    template: { truck_id: 1, driver_id: 1, origin: 'Dallas, TX', destination: 'Phoenix, AZ', cargo_description: 'Construction materials', cargo_weight_tons: 8, scheduled_departure: '2026-07-20T09:00:00', notes: 'Deliver before noon if possible' },
  },
  {
    key: 'routes',
    label: 'Routes',
    path: '/routes/',
    template: { reference: 'RT-3006', origin: 'Newark, NJ', destination: 'Boston, MA', truck_id: 1, driver_id: 1, cargo_description: 'Refrigerated produce', scheduled_departure: '2026-08-21T07:30:00', estimated_arrival: '2026-08-21T15:45:00', distance_miles: 392, notes: '' },
  },
  {
    key: 'maintenance',
    label: 'Maintenance',
    path: '/maintenance-services/',
    template: { truck_id: 1, service_date: '2026-07-01T10:00:00', service_type: 'Oil Change', vendor: 'Northstar Fleet Services', mileage_km: 152300, cost: 420.5, notes: 'Replaced filters' },
  },
  {
    key: 'ifta',
    label: 'IFTA',
    path: '/ifta/',
    template: { truck_id: 1, period_start: '2026-04-01', period_end: '2026-06-30', jurisdiction: 'TX', miles_driven: 3500, gallons_purchased: 500, tax_rate_per_gallon: 0.2, fleet_mpg: 7 },
  },
]

export const DEFAULT_REGISTER = { email: '', full_name: '', password: '', account_type: 'individual', company_name: '' }
export const DEFAULT_LOGIN = { email: '', password: '' }
export const DUMMY_LOGIN = { email: 'demo@truckappdemo.com', password: 'Demo123!' }
export const DEFAULT_RESOURCE_STATE = { items: [], loading: false, error: '' }

const SITE_COPY = {
  en: {
    features: 'Features', compliance: 'Fleet Compliance', contact: 'Contact', login: 'Login', portal: 'Portal', language: 'Language',
    contactTeam: 'Contact our team', dispatchSupport: '24/7 dispatch support', eyebrow: 'ATONDA FLEET OS',
    heroTitle: 'Fleet management.', heroAccent: 'Freight delivered.', heroCopy: "Real-time GPS, compliance, and dispatch for fleets that can't afford downtime. Every fleet, every load, every mile, visible in one command center.",
    demo: 'Request a demo', openingDemo: 'Opening demo...', seeFleet: 'See the fleet in motion', appointment: 'Call and book an appointment',
    whatWeDo: 'WHAT WE DO', engine: 'The engine of every fleet.', engineCopy: "We don't just show fleet management activity on a map. We connect GPS tracking, driver compliance, and dispatch into one live view, so you always know where every load stands, from pickup to delivery.",
    authWorkspace: 'Fleet operations workspace', signIn: 'Sign in', signInSub: 'Access your existing fleet portal account.', createAccount: 'Create account', createAccountSub: 'Set up a secure workspace for your fleet.', control: 'ATONDA CONTROL', everyMile: 'Every mile.', inView: 'In view.', authContext: 'A clearer operating picture for dispatch, compliance, and the people moving freight.',
    workEmail: 'Work email', password: 'Password', fullName: 'Full name', createPassword: 'Create password', workspaceType: 'Workspace type', companyName: 'Company name', optional: '(optional)', emailPlaceholder: 'name@company.com', passwordPlaceholder: 'Enter your password', newPasswordPlaceholder: 'Create a secure password', namePlaceholder: 'Your full name', companyPlaceholder: 'Your business name', enterPortal: 'Enter fleet portal', testAccount: 'Fill test account', createWorkspace: 'Create workspace', newToAtonda: 'New to ATONDA?', createAnAccount: 'Create an account', alreadyHaveAccess: 'Already have access?', independentOperator: 'Independent operator', fleetCompany: 'Fleet company', home: 'Home', fleetVisibility: 'Fleet visibility', operationalSignals: 'Operational signals',
  },
  fr: {
    features: 'Fonctionnalites', compliance: 'Conformite flotte', contact: 'Contact', login: 'Connexion', portal: 'Portail', language: 'Langue',
    contactTeam: 'Contacter notre equipe', dispatchSupport: 'Assistance repartition 24 h/24, 7 j/7', eyebrow: 'ATONDA FLEET OS',
    heroTitle: 'Gestion de flotte.', heroAccent: 'Fret livre.', heroCopy: "GPS en temps reel, conformite et repartition pour les flottes qui ne peuvent pas se permettre d'arret. Chaque flotte, chaque chargement, chaque kilometre, visible dans un seul centre de controle.",
    demo: 'Demander une demo', openingDemo: 'Ouverture de la demo...', seeFleet: 'Voir la flotte en mouvement', appointment: 'Appelez pour prendre rendez-vous',
    whatWeDo: 'NOS SERVICES', engine: 'Le moteur de chaque flotte.', engineCopy: "Nous ne montrons pas seulement l'activite de votre flotte sur une carte. Nous relions le suivi GPS, la conformite des conducteurs et la repartition dans une vue en direct.",
    authWorkspace: "Espace d'exploitation de flotte", signIn: 'Connexion', signInSub: 'Accedez a votre espace flotte existant.', createAccount: 'Creer un compte', createAccountSub: 'Creez un espace securise pour votre flotte.', control: 'ATONDA CONTROL', everyMile: 'Chaque kilometre.', inView: 'En vue.', authContext: "Une vision plus claire pour la repartition, la conformite et les personnes qui transportent votre fret.",
    workEmail: 'E-mail professionnel', password: 'Mot de passe', fullName: 'Nom complet', createPassword: 'Creer un mot de passe', workspaceType: "Type d'espace", companyName: "Nom de l'entreprise", optional: '(facultatif)', emailPlaceholder: 'nom@entreprise.com', passwordPlaceholder: 'Saisissez votre mot de passe', newPasswordPlaceholder: 'Creez un mot de passe securise', namePlaceholder: 'Votre nom complet', companyPlaceholder: 'Le nom de votre entreprise', enterPortal: 'Acceder au portail', testAccount: 'Remplir le compte test', createWorkspace: "Creer l'espace", newToAtonda: 'Nouveau sur ATONDA ?', createAnAccount: 'Creer un compte', alreadyHaveAccess: 'Vous avez deja un acces ?', independentOperator: 'Operateur independant', fleetCompany: 'Entreprise de flotte', home: 'Accueil', fleetVisibility: 'Visibilite de flotte', operationalSignals: "Signaux d'exploitation",
  },
  es: {
    features: 'Funciones', compliance: 'Cumplimiento de flota', contact: 'Contacto', login: 'Iniciar sesion', portal: 'Portal', language: 'Idioma',
    contactTeam: 'Contacte a nuestro equipo', dispatchSupport: 'Soporte de despacho 24/7', eyebrow: 'ATONDA FLEET OS',
    heroTitle: 'Gestion de flotas.', heroAccent: 'Carga entregada.', heroCopy: 'GPS en tiempo real, cumplimiento y despacho para flotas que no pueden permitirse tiempos de inactividad. Cada flota, cada carga y cada milla, visibles en un solo centro de control.',
    demo: 'Solicitar una demo', openingDemo: 'Abriendo demo...', seeFleet: 'Ver la flota en movimiento', appointment: 'Llame y reserve una cita',
    whatWeDo: 'LO QUE HACEMOS', engine: 'El motor de cada flota.', engineCopy: 'No solo mostramos la actividad de su flota en un mapa. Conectamos el seguimiento GPS, el cumplimiento de los conductores y el despacho en una vista en vivo, para que siempre sepa donde esta cada carga, desde la recogida hasta la entrega.',
    authWorkspace: 'Espacio de operaciones de flota', signIn: 'Iniciar sesion', signInSub: 'Acceda a su cuenta existente del portal de flota.', createAccount: 'Crear cuenta', createAccountSub: 'Configure un espacio seguro para su flota.', control: 'ATONDA CONTROL', everyMile: 'Cada milla.', inView: 'A la vista.', authContext: 'Una imagen operativa mas clara para el despacho, el cumplimiento y las personas que mueven la carga.',
    workEmail: 'Correo de trabajo', password: 'Contrasena', fullName: 'Nombre completo', createPassword: 'Crear contrasena', workspaceType: 'Tipo de espacio', companyName: 'Nombre de la empresa', optional: '(opcional)', emailPlaceholder: 'nombre@empresa.com', passwordPlaceholder: 'Ingrese su contrasena', newPasswordPlaceholder: 'Cree una contrasena segura', namePlaceholder: 'Su nombre completo', companyPlaceholder: 'El nombre de su empresa', enterPortal: 'Entrar al portal de flota', testAccount: 'Completar cuenta de prueba', createWorkspace: 'Crear espacio', newToAtonda: 'Nuevo en ATONDA?', createAnAccount: 'Crear una cuenta', alreadyHaveAccess: 'Ya tiene acceso?', independentOperator: 'Operador independiente', fleetCompany: 'Empresa de flota', home: 'Inicio', fleetVisibility: 'Visibilidad de flota', operationalSignals: 'Senales operativas',
  },
}

const RAIL_COPY = {
  en: ['Fleet View', 'Fleet Manager', 'Drivers', 'Vehicles', 'Fleet Compliance', 'Hours of Service', 'Vehicle Health', 'Safety', 'IFTA Mileage', 'Alerts', 'History', 'ELD Integrations', 'Cameras', 'Routes', 'Organisation Overview'],
  fr: ['Vue flotte', 'Gestion de flotte', 'Conducteurs', 'Vehicules', 'Conformite flotte', 'Heures de service', 'Etat des vehicules', 'Securite', 'Kilometrage IFTA', 'Alertes', 'Historique', 'Integrations ELD', 'Cameras', 'Itineraires', 'Vue organisation'],
  es: ['Vista de flota', 'Gestion de flota', 'Conductores', 'Vehiculos', 'Cumplimiento de flota', 'Horas de servicio', 'Estado de vehiculos', 'Seguridad', 'Millaje IFTA', 'Alertas', 'Historial', 'Integraciones ELD', 'Camaras', 'Rutas', 'Resumen de organizacion'],
}

const STANDARD_RAIL_ITEMS = [
  { key: 'fleet-view', title: 'Fleet View', to: '/portal' },
  { key: 'fleet-manager', title: 'Fleet Manager', to: '/fleet-manager' },
  { key: 'drivers', title: 'Drivers', to: '/drivers' },
  { key: 'vehicles', title: 'Vehicles', to: '/vehicles' },
  { key: 'compliance', title: 'Fleet Compliance', to: '/compliance' },
  { key: 'hos', title: 'Hours of Service', to: '/hos' },
  { key: 'diagnostics', title: 'Vehicle Health', to: '/diagnostics' },
  { key: 'safety', title: 'Safety', to: '/safety' },
  { key: 'ifta', title: 'IFTA Mileage', to: '/ifta' },
  { key: 'alerts', title: 'Alerts', to: '/alerts' },
  { key: 'history', title: 'History', to: '/history' },
  { key: 'integrations', title: 'ELD Integrations', to: '/integrations' },
  { key: 'cameras', title: 'Cameras', to: '/cameras' },
  { key: 'routes', title: 'Routes', to: '/routes' },
  { key: 'organisation', title: 'Organisation Overview', to: '/organisation' },
]

export function getSiteCopy(language) {
  return SITE_COPY[language] ?? SITE_COPY.en
}

export function getRailItems(language) {
  const labels = RAIL_COPY[language] ?? RAIL_COPY.en
  return STANDARD_RAIL_ITEMS.map((item, index) => ({ ...item, title: labels[index] }))
}

export function getRailSections(language) {
  const primaryKeys = new Set(['fleet-view', 'fleet-manager', 'drivers', 'vehicles', 'compliance', 'routes', 'organisation'])
  const items = getRailItems(language).filter((item) => item.key !== 'cameras')
  return {
    primary: items.filter((item) => primaryKeys.has(item.key)),
    more: items.filter((item) => !primaryKeys.has(item.key)),
  }
}

export const PUBLIC_PATHS = ['/', '/fleet', '/contact', '/login', '/signup', '/signup/create', '/driver-login', '/driver-dashboard']

export const PLANNER_DEMO_VEHICLES = [
  { id: 'ATD-101', make: 'Volvo', model: 'VNL 860', driver: 'Jordan Lee', route: 'Newark to Boston', status: 'On route', speed: 61, fuel: 78, lat: 40.71, lng: -74.01, phase: 0.4 },
  { id: 'ATD-102', make: 'Freightliner', model: 'Cascadia', driver: 'Morgan Diaz', route: 'Philadelphia to Washington', status: 'On route', speed: 58, fuel: 61, lat: 39.95, lng: -75.17, phase: 2.1 },
  { id: 'ATD-104', make: 'Kenworth', model: 'T680', driver: 'Casey Brooks', route: 'Pittsburgh to Columbus', status: 'Traffic delay', speed: 42, fuel: 53, lat: 40.44, lng: -79.99, phase: 3.8 },
  { id: 'ATD-105', make: 'Mack', model: 'Anthem', driver: 'Riley Morgan', route: 'Denver to Omaha', status: 'Stopped', speed: 0, fuel: 85, lat: 39.74, lng: -104.99, phase: 0 },
]

export const FLEET_VIEW_DEMO_SEEDS = [
  { id: 101, plate: 'ATD-101', make: 'Volvo', model: 'VNL 860', heightM: 4.05, lengthM: 18.5, baseLat: 40.7128, baseLng: -74.0060, baseSpeed: 61, variance: 8 },
  { id: 102, plate: 'ATD-102', make: 'Freightliner', model: 'Cascadia', heightM: 4.18, lengthM: 20.0, baseLat: 39.9526, baseLng: -75.1652, baseSpeed: 58, variance: 11 },
  { id: 103, plate: 'ATD-103', make: 'Kenworth', model: 'T680', heightM: 4.25, lengthM: 21.5, baseLat: 38.9072, baseLng: -77.0369, baseSpeed: 71, variance: 7 },
  { id: 104, plate: 'ATD-104', make: 'Peterbilt', model: '579', heightM: 4.32, lengthM: 22.0, baseLat: 35.2271, baseLng: -80.8431, baseSpeed: 52, variance: 9 },
  { id: 105, plate: 'ATD-105', make: 'Mack', model: 'Anthem', heightM: 4.10, lengthM: 19.0, baseLat: 33.4484, baseLng: -112.0740, baseSpeed: 67, variance: 12 },
  { id: 106, plate: 'ATD-106', make: 'International', model: 'LT', heightM: 4.38, lengthM: 23.0, baseLat: 32.7767, baseLng: -96.7970, baseSpeed: 45, variance: 6 },
  { id: 107, plate: 'ATD-107', make: 'Volvo', model: 'VNL', heightM: 4.00, lengthM: 18.0, baseLat: 29.7604, baseLng: -95.3698, baseSpeed: 0, variance: 0, stopped: true, stopReason: 'Rest stop' },
  { id: 108, plate: 'ATD-108', make: 'Freightliner', model: 'Cascadia', heightM: 4.24, lengthM: 21.0, baseLat: 39.7392, baseLng: -104.9903, baseSpeed: 76, variance: 10 },
  { id: 109, plate: 'ATD-109', make: 'Kenworth', model: 'T680', heightM: 4.45, lengthM: 24.0, baseLat: 47.6062, baseLng: -122.3321, baseSpeed: 0, variance: 0, stopped: true, stopReason: 'Loading' },
  { id: 110, plate: 'ATD-110', make: 'Peterbilt', model: '579', heightM: 4.16, lengthM: 20.5, baseLat: 34.0522, baseLng: -118.2437, baseSpeed: 61, variance: 13 },
  { id: 111, plate: 'ATD-111', make: 'Volvo', model: 'VNL', heightM: 3.60, lengthM: 21.0, baseLat: 40.2732, baseLng: -76.8867, baseSpeed: 59, variance: 9 },
]

export const ROUTE_SUGGESTIONS = [
  { name: 'I-95 Northeast Corridor', clearanceM: 4.57, maxLengthM: 25, distanceKm: 420, detail: 'Mainline route with standard truck clearances.' },
  { name: 'I-81 Freight Corridor', clearanceM: 4.42, maxLengthM: 25, distanceKm: 510, detail: 'Good heavy-freight option with fewer urban restrictions.' },
  { name: 'US-40 Commercial Route', clearanceM: 4.27, maxLengthM: 22, distanceKm: 465, detail: 'Suitable for standard combinations; check local delivery windows.' },
  { name: 'State Route 17 Alternate', clearanceM: 4.05, maxLengthM: 20, distanceKm: 390, detail: 'Shorter alternate with tighter bridge and length limits.' },
]

export const DEMO_ROUTES = [
  { id: 3001, reference: 'RT-3001', status: 'In Transit', origin: 'Newark, NJ', destination: 'Boston, MA', departure: 'Sep 21, 07:30', eta: 'Sep 21, 15:45', distance: '392 mi', truck: 'ATD-101', driver: 'Jordan Lee', cargo: 'Refrigerated produce' },
  { id: 3002, reference: 'RT-3002', status: 'In Transit', origin: 'Philadelphia, PA', destination: 'Washington, DC', departure: 'Sep 21, 06:00', eta: 'Sep 21, 12:30', distance: '140 mi', truck: 'ATD-102', driver: 'Morgan Diaz', cargo: 'Building materials' },
  { id: 3003, reference: 'RT-3003', status: 'Delayed', origin: 'Pittsburgh, PA', destination: 'Columbus, OH', departure: 'Sep 21, 05:15', eta: 'Sep 21, 11:20', distance: '185 mi', truck: 'ATD-104', driver: 'Casey Brooks', cargo: 'Automotive parts' },
  { id: 3004, reference: 'RT-3004', status: 'Completed', origin: 'Albany, NY', destination: 'Newark, NJ', departure: 'Sep 20, 08:00', eta: 'Sep 20, 13:10', distance: '170 mi', truck: 'ATD-103', driver: 'Taylor Reed', cargo: 'Packaged goods' },
  { id: 3005, reference: 'RT-3005', status: 'Scheduled', origin: 'Denver, CO', destination: 'Omaha, NE', departure: 'Sep 22, 09:00', eta: 'Sep 22, 15:45', distance: '540 mi', truck: 'ATD-105', driver: 'Riley Morgan', cargo: 'Industrial equipment' },
]

export const FLEET_VIEW_DEMO_DRIVERS = FLEET_VIEW_DEMO_SEEDS.map((truck, index) => ({
  id: 201 + index,
  full_name: ['Jordan Lee', 'Morgan Diaz', 'Taylor Reed', 'Casey Brooks', 'Riley Morgan', 'Avery Smith', 'Cameron Hall', 'Drew Wilson', 'Quinn Davis', 'Parker Clark', 'Jamie Foster'][index],
  assigned_truck_id: truck.id,
}))

export function isRailRouteActive(currentPath, targetPath) {
  return currentPath === targetPath || currentPath.startsWith(`${targetPath}/`)
}

function buildHeaders(token, withJson = true) {
  const h = {}
  if (withJson) h['Content-Type'] = 'application/json'
  if (token) h.Authorization = `Bearer ${token}`
  return h
}

export async function apiRequest(path, { method = 'GET', token, body } = {}) {
  const isFormData = body instanceof FormData
  const res = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers: buildHeaders(token, body !== undefined && !isFormData),
    body: body !== undefined ? (isFormData ? body : JSON.stringify(body)) : undefined,
  })
  if (res.status === 204) return null
  const payload = await res.json().catch(() => null)
  if (!res.ok) {
    const error = new Error(payload?.detail ?? `Request failed ${res.status}`)
    error.status = res.status
    throw error
  }
  return payload
}

export async function downloadDocument(path, token, filename) {
  const res = await fetch(`${API_BASE_URL}${path}`, { headers: buildHeaders(token, false) })
  if (!res.ok) {
    const payload = await res.json().catch(() => null)
    const error = new Error(typeof payload?.detail === 'string' ? payload.detail : `Download failed ${res.status}`)
    error.status = res.status
    throw error
  }
  const url = URL.createObjectURL(await res.blob())
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function buildTruckLocation(truck, index, tick) {
  const rawLat = Number(truck.latitude ?? truck.lat)
  const rawLng = Number(truck.longitude ?? truck.lng ?? truck.lon)

  if (Number.isFinite(rawLat) && Number.isFinite(rawLng)) {
    return { lat: rawLat, lng: rawLng, simulated: false }
  }

  const seed = Number(truck.id ?? index + 1)
  const baseLat = NEW_JERSEY_CENTER.lat + ((seed % 9) - 4) * 0.05
  const baseLng = NEW_JERSEY_CENTER.lng + ((seed % 11) - 5) * 0.05
  const drift = tick / 4
  return {
    lat: baseLat + Math.sin(drift + seed) * 0.01,
    lng: baseLng + Math.cos(drift + seed * 1.7) * 0.01,
    simulated: true,
  }
}

export function distanceInKm(pointA, pointB) {
  const earthRadiusKm = 6371
  const latDelta = (pointB.lat - pointA.lat) * Math.PI / 180
  const lngDelta = (pointB.lng - pointA.lng) * Math.PI / 180
  const latA = pointA.lat * Math.PI / 180
  const latB = pointB.lat * Math.PI / 180
  const haversine = Math.sin(latDelta / 2) ** 2
    + Math.sin(lngDelta / 2) ** 2 * Math.cos(latA) * Math.cos(latB)
  return earthRadiusKm * 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine))
}

export function metersToFeet(value) {
  return Number(value) * 3.28084
}

export function formatDaysUntilExpiry(days, t = (s, v) => translate('en', s, v)) {
  if (days === null || days === undefined) return t('Unknown')
  if (days < 0) return t('{n} days overdue', { n: Math.abs(days) })
  if (days === 0) return t('Expires today')
  return t('{n} days left', { n: days })
}

export function humanizeLicenseStatus(status, t = (s) => s) {
  if (status === 'expired') return t('Expired')
  if (status === 'expiring_soon') return t('Expiring Soon')
  if (status === 'valid') return t('Valid')
  return t('Unknown')
}
