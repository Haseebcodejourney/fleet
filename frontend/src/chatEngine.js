import { SITE_KNOWLEDGE } from './chatKnowledge'

const API_BASE_URL = import.meta.env?.VITE_API_BASE_URL || 'https://fleet-api-tkapesa.onrender.com'

const STOP = new Set([
  'a', 'an', 'the', 'is', 'are', 'was', 'were', 'what', 'whats', 'how', 'do', 'does', 'can', 'could',
  'i', 'we', 'you', 'your', 'my', 'our', 'me', 'to', 'of', 'for', 'and', 'or', 'on', 'in', 'with',
  'about', 'please', 'show', 'tell', 'give', 'any', 'there', 'this', 'that', 'from', 'into', 'at',
])

const FLEET_INTENTS = [
  { id: 'risk', words: ['dangerous', 'danger', 'risk', 'risky', 'unsafe', 'crash', 'collision', 'speeding', 'harsh', 'safety', 'committed', 'commit'] },
  { id: 'attention', words: ['attention', 'alert', 'alerts', 'exception', 'priority', 'priorities', 'urgent', 'wrong', 'problem', 'problems'] },
  { id: 'drivers', words: ['driver', 'drivers', 'license', 'licence', 'licenses', 'licences', 'expir', 'cdl'] },
  { id: 'trucks', words: ['truck', 'trucks', 'vehicle', 'vehicles', 'unit', 'units', 'fleet'] },
  { id: 'idle', words: ['idle', 'idling', 'parked', 'available', 'moving', 'utilization'] },
  { id: 'trips', words: ['trip', 'trips', 'load', 'loads', 'cargo', 'delivery', 'deliveries'] },
  { id: 'routes', words: ['route', 'routes', 'lane', 'lanes', 'eta'] },
  { id: 'maintenance', words: ['maintenance', 'service', 'repair', 'uptime', 'overdue', 'shop'] },
  { id: 'ifta', words: ['ifta', 'fuel', 'gallon', 'gallons', 'tax', 'mileage'] },
  { id: 'hos', words: ['hos', 'hours', 'duty', 'clock', 'clocks', 'violation', 'violations'] },
  { id: 'spending', words: ['spend', 'spending', 'cost', 'costs', 'spent', 'expense', 'expenses'] },
  { id: 'eld', words: ['eld', 'integration', 'integrations', 'sync', 'terminal', 'sandbox', 'provider'] },
  { id: 'efficiency', words: ['efficiency', 'efficient', 'ontime', 'performance', 'kpi'] },
]

const PRODUCT_WORDS = ['atonda', 'tms', 'implement', 'hardware', 'roi', 'pricing', 'price', 'demo', 'contact', 'agentic', 'module', 'calculator', 'savings', 'phone', 'email', 'signup', 'login']

function tokens(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((word) => word && !STOP.has(word))
}

function asList(value) {
  return Array.isArray(value) ? value : []
}

function money(value) {
  const amount = Number(value) || 0
  return amount.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
}

function daysUntil(value) {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return Math.ceil((date.getTime() - Date.now()) / 86400000)
}

function truckName(truck) {
  if (!truck) return 'Unknown truck'
  return `${truck.license_plate} · ${truck.year} ${truck.make} ${truck.model}`
}

function truckById(snapshot, id) {
  return asList(snapshot.trucks).find((truck) => truck.id === id)
}

function driverById(snapshot, id) {
  return asList(snapshot.drivers).find((driver) => driver.id === id)
}

function wantsAll(question) {
  return /\b(all|every|full|list)\b/i.test(question)
}

function clip(items, question, limit = 6) {
  const max = wantsAll(question) ? 20 : limit
  return { shown: items.slice(0, max), hidden: Math.max(0, items.length - max) }
}

function joinLines(lines) {
  return lines.filter(Boolean).join('\n')
}

async function readJson(path, token) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  })
  if (!response.ok) return null
  return response.json()
}

export async function gatherFleetSnapshot(token) {
  const gatheredAt = Date.now()
  if (!token) return { signedIn: false, gatheredAt, apiError: false }

  const paths = {
    me: '/auth/me',
    trucks: '/trucks/',
    drivers: '/drivers/',
    trips: '/trips/',
    routes: '/routes/',
    maintenance: '/maintenance-services/',
    schedules: '/maintenance-schedules/',
    ifta: '/ifta/',
    alerts: '/alerts/?limit=50',
    alertSummary: '/alerts/summary',
    eld: '/eld/summary',
    safety: '/eld/safety?days=30',
    clocks: '/eld/hos/clocks',
    vehicles: '/eld/vehicles',
    faults: '/eld/faults?status=open',
    dvirs: '/eld/dvirs?days=30',
    geofences: '/eld/geofence-events?days=7',
    integrations: '/integrations/',
    spending: '/trucks/spending/summary',
  }

  const entries = await Promise.all(
    Object.entries(paths).map(async ([key, path]) => {
      try {
        return [key, await readJson(path, token)]
      } catch {
        return [key, null]
      }
    }),
  )
  const data = Object.fromEntries(entries)
  const snapshot = {
    signedIn: Boolean(data.me),
    apiError: !data.me,
    gatheredAt,
    ...data,
  }
  snapshot.facts = snapshot.signedIn ? indexAccount(snapshot) : []
  return snapshot
}

export function greeting(snapshot) {
  if (snapshot?.signedIn) {
    const name = snapshot.me?.full_name || snapshot.me?.email || 'there'
    const trucks = asList(snapshot.trucks).length
    const drivers = asList(snapshot.drivers).length
    const trips = asList(snapshot.trips).length
    const risks = asList(snapshot.safety?.high_risk).length
    return joinLines([
      `Hi **${name}**. Your account is loaded.`,
      `• **${trucks}** vehicle${trucks === 1 ? '' : 's'}`,
      `• **${drivers}** driver${drivers === 1 ? '' : 's'}`,
      `• **${trips}** trip${trips === 1 ? '' : 's'}`,
      `• **${risks}** driver${risks === 1 ? '' : 's'} with high-severity events`,
      '',
      'Ask about a **person**, **truck**, **place**, **license**, **trip**, or **risk**.',
    ])
  }
  if (snapshot?.apiError) {
    return 'I can answer from the public AtondaFleet site. I could not read a signed-in workspace — sign in again if you want live trucks, drivers, and alerts.'
  }
  return 'I can answer from everything on this site: the product, FAQs, savings calculator, contact options, and the fleet portal. Sign in and I will also read your live trucks, drivers, trips, and alerts.'
}

export function suggestions(snapshot) {
  if (snapshot?.signedIn) {
    return [
      'Who committed a dangerous risk?',
      'What needs attention now?',
      'How many trucks and drivers do I have?',
      'Which licenses are expiring?',
    ]
  }
  return [
    'What does AtondaFleet do?',
    'How is this different from a TMS?',
    'How do I request a demo?',
    'What is in the fleet portal?',
  ]
}

function currentPageKnowledge() {
  if (typeof document === 'undefined') return []
  const root = document.querySelector('main') || document.getElementById('root')
  if (!root) return []

  const content = root.cloneNode(true)
  content.querySelectorAll(
    'script, style, nav, footer, [aria-label="Atonda AI chatbot"], [aria-label="Open Atonda AI chatbot"]',
  ).forEach((node) => node.remove())

  const sections = Array.from(content.querySelectorAll('section, article'))
    .filter((node) => !node.parentElement.closest('section, article'))
  const blocks = sections.length ? sections : [content]

  return blocks.slice(0, 40).flatMap((node, index) => {
    const text = String(node.innerText || node.textContent || '').replace(/\s+/g, ' ').trim()
    if (text.length < 50) return []
    const heading = node.querySelector('h1, h2, h3, h4')?.textContent?.trim() || ''
    return [{
      id: `current-page-${index}`,
      topic: 'current page',
      terms: [heading, window.location.pathname].filter(Boolean),
      text,
    }]
  })
}

function knowledgeTokens(text) {
  return tokens(text).map((word) => {
    if (word.endsWith('ies') && word.length > 4) return `${word.slice(0, -3)}y`
    if (word.endsWith('ing') && word.length > 5) return word.slice(0, -3)
    if (word.endsWith('ed') && word.length > 4) return word.slice(0, -2)
    if (word.endsWith('s') && !/(ss|us|is)$/.test(word) && word.length > 4) return word.slice(0, -1)
    return word
  })
}

function knowledgeAnswer(question) {
  const query = [...new Set(knowledgeTokens(question).filter((word) => word.length > 2))]
  if (!query.length) return ''

  const entries = [...SITE_KNOWLEDGE, ...currentPageKnowledge()]
  const ranked = entries
    .map((entry) => {
      const textWords = new Set(knowledgeTokens(entry.text))
      const termWords = new Set(knowledgeTokens([entry.id, entry.topic, ...(entry.terms || [])].join(' ')))
      const phraseMatches = (entry.terms || []).filter((term) => {
        const normalizedTerm = knowledgeTokens(term).join(' ')
        return normalizedTerm.length > 0 && question.toLowerCase().includes(normalizedTerm)
      }).length
      const score = query.reduce((sum, word) => {
        if (termWords.has(word)) return sum + 3
        if (textWords.has(word)) return sum + 1
        return sum
      }, phraseMatches * 4)
      return { entry, score }
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
  if (!ranked.length || ranked[0].score < 3) return ''
  const best = ranked[0].entry.text
  const second = ranked[1] && ranked[1].score >= ranked[0].score - 2 && ranked[1].entry.topic !== ranked[0].entry.topic
    ? ranked[1].entry.text
    : ''
  return second ? `${best}\n\n${second}` : best
}

function signedOutFleetAnswer() {
  return 'That question is about live fleet data. Sign in from Login — the Fill test account button opens the shared demo workspace — then ask me again. I can still explain the product, portal, and how to book a demo.'
}

function mentionAnswer(question, snapshot) {
  const text = question.toLowerCase()
  const truck = asList(snapshot.trucks).find((item) => item.license_plate && text.includes(String(item.license_plate).toLowerCase()))
  const driver = asList(snapshot.drivers).find((item) => {
    const name = String(item.full_name || '').toLowerCase()
    if (!name || name.length < 3) return false
    return text.includes(name) || name.split(' ').some((part) => part.length > 2 && text.includes(part))
  })
  if (!truck && !driver) return ''

  const lines = []
  if (driver) {
    const days = driver.license_days_until_expiry ?? daysUntil(driver.license_expiry)
    const truckLabel = driver.assigned_truck_label || (driver.assigned_truck_id ? truckName(truckById(snapshot, driver.assigned_truck_id)) : 'no truck')
    lines.push(`${driver.full_name} · license ${driver.license_number || 'n/a'} (${driver.license_status || 'unknown'}${days == null ? '' : `, ${days} days`}). Assigned to ${truckLabel}. ${driver.phone || ''} ${driver.email || ''}`.trim())
  }
  if (truck) {
    lines.push(`${truckName(truck)} is ${String(truck.status || 'unknown').replaceAll('_', ' ')}, ${Number(truck.mileage_km || 0).toLocaleString()} km, ${truck.capacity_tons ?? '—'} tons. ${truck.eld_provider ? `ELD: ${truck.eld_provider}.` : 'No ELD provider on file.'}`)
  }
  return lines.join('\n')
}

const SAFETY_LABELS = {
  harsh_brake: 'harsh braking',
  harsh_acceleration: 'harsh acceleration',
  harsh_turn: 'harsh cornering',
  speeding: 'speeding',
  crash: 'collision',
  rolling_stop: 'rolling stop',
  distracted_driving: 'distracted driving',
  seatbelt: 'seatbelt',
}

function safetyLabel(type) {
  return SAFETY_LABELS[type] || String(type || 'event').replaceAll('_', ' ')
}

export function dangerousRiskBoard(snapshot) {
  const safety = snapshot?.safety
  const people = asList(safety?.high_risk)
  if (!snapshot?.signedIn || !people.length) return null
  const days = safety.days || 30
  return {
    days,
    high: safety.by_severity?.high ?? people.reduce((sum, person) => sum + (person.count || 0), 0),
    drivers: people.length,
    topName: people[0].driver_name,
    topCount: people[0].count,
    rows: people.slice(0, 5).map((item) => ({
      name: item.driver_name,
      count: item.count,
      breakdown: Object.entries(item.by_type || {})
        .sort((a, b) => b[1] - a[1])
        .map(([type, count]) => `${count} ${safetyLabel(type)}`)
        .join(', '),
      latest: riskLatest(item),
    })),
  }
}

function riskLatest(item) {
  const speed = item.max_speed_mph && item.speed_limit_mph
    ? `${Math.round(item.max_speed_mph)} mph in a ${Math.round(item.speed_limit_mph)} zone`
    : item.g_force
      ? `${Number(item.g_force).toFixed(2)} g`
      : ''
  const place = item.location_name
    ? (/^near\b/i.test(item.location_name) ? item.location_name : `near ${item.location_name}`)
    : ''
  const where = [item.truck_label, place].filter(Boolean).join(', ')
  return [`Latest ${safetyLabel(item.latest_type)}`, where, speed].filter(Boolean).join(' · ')
}

function riskDetail(item) {
  const breakdown = Object.entries(item.by_type || {})
    .sort((a, b) => b[1] - a[1])
    .map(([type, count]) => `${count} ${safetyLabel(type)}`)
    .join(', ')
  return joinLines([
    `• **${item.driver_name}** — **${item.count}** high-severity event${item.count === 1 ? '' : 's'}`,
    breakdown ? `  ${breakdown}` : '',
    `  ${riskLatest(item)}`,
  ])
}

function answerRisk(snapshot, question) {
  const safety = snapshot.safety
  if (!safety) return 'Safety events are not available yet. Open Safety after an ELD sync, then ask again.'
  const people = asList(safety.high_risk)
  const days = safety.days || 30
  const high = safety.by_severity?.high ?? people.reduce((sum, person) => sum + (person.count || 0), 0)
  if (!people.length) return `No driver has a high-severity safety event in the last ${days} days. High severity means a collision, speeding at least 15 mph over the limit, or a harsh maneuver at 0.5 g or more.`
  const top = people[0]
  const { shown, hidden } = clip(people, question, 5)
  return joinLines([
    `**${top.driver_name}** committed the most dangerous driving events in the last **${days} days**.`,
    `**${top.count}** high-severity event${top.count === 1 ? '' : 's'}.`,
    '',
    `**${high}** high-severity events across **${people.length}** driver${people.length === 1 ? '' : 's'}.`,
    '',
    ...shown.map(riskDetail),
    hidden ? `• **${hidden}** more drivers are on the Safety page.` : '',
  ])
}

function answerAttention(snapshot, question) {
  const alerts = asList(snapshot.alerts).filter((alert) => alert.status === 'open')
  const summary = snapshot.alertSummary
  const drivers = asList(snapshot.drivers).filter((driver) => ['expired', 'expiring', 'expiring_soon'].includes(String(driver.license_status || '').toLowerCase()) || (driver.license_days_until_expiry != null && driver.license_days_until_expiry <= 30))
  const shops = asList(snapshot.trucks).filter((truck) => truck.status === 'maintenance')
  const due = asList(snapshot.schedules).filter((item) => item.is_active !== false && daysUntil(item.next_due_date) != null && daysUntil(item.next_due_date) <= 0)

  const lines = []
  if (summary) lines.push(`**Open alerts** **${summary.open ?? alerts.length}** — **${summary.critical ?? 0}** critical, **${summary.warning ?? 0}** warning, **${summary.info ?? 0}** info.`)
  else if (alerts.length) lines.push(`**${alerts.length}** open alert${alerts.length === 1 ? '' : 's'}.`)
  const { shown, hidden } = clip(alerts, question, 4)
  shown.forEach((alert) => lines.push(`• **${alert.severity}** — **${alert.title}**\n  ${alert.message}`))
  if (hidden) lines.push(`• **${hidden}** more open alerts are in Alerts.`)
  if (drivers.length) {
    lines.push('', '**Licenses to watch**')
    drivers.slice(0, 4).forEach((driver) => lines.push(`• **${driver.full_name}** — ${driver.license_status}`))
  }
  if (shops.length) lines.push('', `**In maintenance** ${shops.map((truck) => `**${truck.license_plate}**`).join(', ')}`)
  if (due.length) lines.push(`**Past due** ${due.slice(0, 4).map((item) => item.service_type).join(', ')}`)
  const risky = asList(snapshot.safety?.high_risk)
  if (risky.length) {
    lines.push('', `**Highest dangerous-driving risk** **${risky[0].driver_name}**, **${risky[0].count}** high-severity events in the last **${snapshot.safety?.days || 30} days**.`)
  }
  if (snapshot.eld?.hos_violations) lines.push(`**HOS clock violations** **${snapshot.eld.hos_violations}**. These are hours limits, separate from dangerous-driving events.`)
  if (lines.length === 0) {
    return `Nothing urgent in this workspace. ${asList(snapshot.trucks).length} vehicles, ${asList(snapshot.drivers).length} drivers, and ${asList(snapshot.trips).filter((trip) => trip.status !== 'completed' && trip.status !== 'cancelled').length} open trips.`
  }
  return joinLines(lines)
}

function answerTrucks(snapshot, question) {
  const trucks = asList(snapshot.trucks)
  if (!trucks.length) return 'No vehicles are on this account yet. Register one from Vehicles, or connect an ELD under ELD Integrations.'
  const counts = {}
  trucks.forEach((truck) => {
    const status = String(truck.status || 'unknown').replaceAll('_', ' ')
    counts[status] = (counts[status] || 0) + 1
  })
  const { shown, hidden } = clip(trucks, question)
  return joinLines([
    `**${trucks.length}** vehicle${trucks.length === 1 ? '' : 's'}: ${Object.entries(counts).map(([status, count]) => `**${count}** ${status}`).join(', ')}.`,
    '',
    ...shown.map((truck) => `• **${truck.license_plate}** — ${truck.year} ${truck.make} ${truck.model}, ${String(truck.status).replaceAll('_', ' ')}`),
    hidden ? `• **${hidden}** more in Vehicles.` : '',
  ])
}

function answerDrivers(snapshot, question) {
  const drivers = asList(snapshot.drivers)
  if (!drivers.length) return 'No drivers are on this account yet. Add one from Drivers.'
  const watch = [...drivers].sort((a, b) => (a.license_days_until_expiry ?? 9999) - (b.license_days_until_expiry ?? 9999))
  const { shown, hidden } = clip(watch, question)
  return joinLines([
    `**${drivers.length}** driver${drivers.length === 1 ? '' : 's'}. **${drivers.filter((driver) => driver.license_status === 'valid').length}** licenses are valid.`,
    '',
    ...shown.map((driver) => {
      const days = driver.license_days_until_expiry
      const when = days == null ? driver.license_status : `${driver.license_status}, **${days} days**`
      const truck = driver.assigned_truck_label || 'unassigned'
      return `• **${driver.full_name}** — ${when}\n  Truck **${truck}**`
    }),
    hidden ? `• **${hidden}** more in Drivers.` : '',
  ])
}

function answerTrips(snapshot, question) {
  const trips = asList(snapshot.trips)
  if (!trips.length) return 'No trips are logged yet. History is where completed trips, maintenance, and IFTA records show up together.'
  const open = trips.filter((trip) => trip.status === 'scheduled' || trip.status === 'in_progress')
  const { shown, hidden } = clip(open.length ? open : trips, question)
  return joinLines([
    `${trips.length} trips: ${trips.filter((trip) => trip.status === 'in_progress').length} in progress, ${trips.filter((trip) => trip.status === 'scheduled').length} scheduled, ${trips.filter((trip) => trip.status === 'completed').length} completed.`,
    ...shown.map((trip) => {
      const driver = driverById(snapshot, trip.driver_id)
      const truck = truckById(snapshot, trip.truck_id)
      return `• ${String(trip.status).replaceAll('_', ' ')}: ${trip.origin} → ${trip.destination}${truck ? ` (${truck.license_plate})` : ''}${driver ? `, ${driver.full_name}` : ''}`
    }),
    hidden ? `• ${hidden} more in History.` : '',
  ])
}

function answerRoutes(snapshot, question) {
  const routes = asList(snapshot.routes)
  if (!routes.length) return 'No routes are saved yet. Route Center is in the portal under Routes.'
  const { shown, hidden } = clip(routes, question)
  return joinLines([
    `${routes.length} route${routes.length === 1 ? '' : 's'}.`,
    ...shown.map((route) => `• ${route.reference}: ${route.origin} → ${route.destination} (${String(route.status || '').replaceAll('_', ' ')}${route.distance_miles ? `, ${route.distance_miles} mi` : ''})`),
    hidden ? `• ${hidden} more in Routes.` : '',
  ])
}

function answerMaintenance(snapshot, question) {
  const logs = asList(snapshot.maintenance)
  const schedules = asList(snapshot.schedules)
  const spent = logs.reduce((sum, item) => sum + (Number(item.cost) || 0), 0)
  const due = schedules.filter((item) => daysUntil(item.next_due_date) != null && daysUntil(item.next_due_date) <= 7)
  const { shown, hidden } = clip(logs, question, 4)
  return joinLines([
    `${logs.length} maintenance log${logs.length === 1 ? '' : 's'} totaling ${money(spent)}. ${schedules.length} schedule${schedules.length === 1 ? '' : 's'}, ${due.length} due within 7 days.`,
    ...shown.map((item) => {
      const truck = truckById(snapshot, item.truck_id)
      return `• ${item.service_type} on ${truck?.license_plate || `truck ${item.truck_id}`} — ${money(item.cost)}${item.vendor ? ` at ${item.vendor}` : ''}`
    }),
    hidden ? `• ${hidden} more in History.` : '',
  ])
}

function answerIfta(snapshot) {
  const rows = asList(snapshot.ifta)
  if (!rows.length && !snapshot.eld?.ifta_miles_qtd) return 'No IFTA records yet. Add them from the fleet records, or sync mileage from an ELD connection. The IFTA Mileage page is in the portal.'
  const miles = rows.reduce((sum, row) => sum + (Number(row.miles_driven) || 0), 0)
  const gallons = rows.reduce((sum, row) => sum + (Number(row.gallons_purchased) || 0), 0)
  const jurisdictions = [...new Set(rows.map((row) => row.jurisdiction).filter(Boolean))]
  const eldMiles = snapshot.eld?.ifta_miles_qtd
  return joinLines([
    `${rows.length} IFTA record${rows.length === 1 ? '' : 's'} covering ${miles.toLocaleString()} miles and ${gallons.toLocaleString()} gallons${jurisdictions.length ? ` in ${jurisdictions.join(', ')}` : ''}.`,
    eldMiles ? `Connected ELD quarter-to-date miles: ${Number(eldMiles).toLocaleString()}.` : '',
  ])
}

function answerHos(snapshot) {
  const eld = snapshot.eld
  if (!eld?.connected) return 'No ELD connection is active, so there are no live hours-of-service clocks. Connect a provider or start the sandbox from ELD Integrations, then sync.'
  const duty = eld.duty_counts || {}
  const dutyLine = Object.entries(duty).map(([status, count]) => `${count} ${String(status).replaceAll('_', ' ')}`).join(', ')
  return joinLines([
    `ELD is connected${eld.carrier_name ? ` for ${eld.carrier_name}` : ''}. ${eld.drivers ?? 0} driver clocks${dutyLine ? `: ${dutyLine}` : ''}.`,
    `${eld.hos_violations ?? 0} HOS violation${eld.hos_violations === 1 ? '' : 's'}. ${eld.vehicles ?? 0} vehicles reporting, ${eld.moving ?? 0} moving.`,
    eld.last_sync_at ? `Last sync ${eld.last_sync_at}.` : '',
  ])
}

function answerSpending(snapshot, question) {
  const rows = asList(snapshot.spending)
  if (!rows.length) return 'No spending summary yet. Maintenance costs and IFTA tax totals appear after those records exist.'
  const total = rows.reduce((sum, row) => sum + (Number(row.total_spent) || 0), 0)
  const ranked = [...rows].sort((a, b) => (b.total_spent || 0) - (a.total_spent || 0))
  const { shown, hidden } = clip(ranked, question, 4)
  return joinLines([
    `Fleet spend on file: ${money(total)} across maintenance and IFTA tax.`,
    ...shown.map((row) => `• ${row.license_plate}: ${money(row.total_spent)} (${money(row.maintenance_total)} maintenance, ${money(row.ifta_tax_total)} IFTA)`),
    hidden ? `• ${hidden} more trucks in the spending summary.` : '',
  ])
}

function answerEld(snapshot) {
  const connections = asList(snapshot.integrations).length ? asList(snapshot.integrations) : asList(snapshot.eld?.connections)
  if (!connections.length) return 'No ELD integration is connected. ELD Integrations can link a provider through Terminal or start a sandbox fleet, then sync vehicles, drivers, HOS, faults, DVIRs, and IFTA mileage into the portal.'
  return joinLines([
    `${connections.length} ELD connection${connections.length === 1 ? '' : 's'}.`,
    ...connections.slice(0, 6).map((item) => `• ${item.label || item.provider}: ${item.status}${item.vehicle_count != null ? `, ${item.vehicle_count} vehicles` : ''}${item.driver_count != null ? `, ${item.driver_count} drivers` : ''}`),
  ])
}

function answerEfficiency(snapshot) {
  const trucks = asList(snapshot.trucks)
  const trips = asList(snapshot.trips)
  const moving = trucks.filter((truck) => truck.status === 'on_trip').length
  const completed = trips.filter((trip) => trip.status === 'completed').length
  const active = trips.filter((trip) => trip.status === 'in_progress' || trip.status === 'scheduled').length
  const eld = snapshot.eld
  return joinLines([
    trucks.length
      ? `${moving} of ${trucks.length} vehicles are on a trip. ${trucks.filter((truck) => truck.status === 'available').length} are available.`
      : 'No vehicles yet, so utilization is empty.',
    trips.length ? `${completed} trips completed and ${active} still open.` : 'No trips yet to measure on-time performance.',
    eld?.connected ? `ELD reports ${eld.moving ?? 0} of ${eld.vehicles ?? 0} connected vehicles moving, with ${eld.safety_events_7d ?? 0} safety events in the last 7 days.` : '',
  ])
}

const HANDLERS = {
  risk: answerRisk,
  attention: answerAttention,
  drivers: answerDrivers,
  trucks: answerTrucks,
  idle: answerEfficiency,
  trips: answerTrips,
  routes: answerRoutes,
  maintenance: answerMaintenance,
  ifta: answerIfta,
  hos: answerHos,
  spending: answerSpending,
  eld: answerEld,
  efficiency: answerEfficiency,
}

function fleetIntent(question) {
  const words = tokens(question)
  let best = { id: '', score: 0 }
  FLEET_INTENTS.forEach((intent) => {
    const score = intent.words.reduce((sum, word) => sum + (words.some((token) => token.includes(word) || word.includes(token)) ? 1 : 0), 0)
    if (score > best.score) best = { id: intent.id, score }
  })
  return best
}

const GENERIC = new Set([
  'near', 'last', 'days', 'high', 'truck', 'trucks', 'driver', 'drivers', 'event', 'events', 'latest',
  'zone', 'mph', 'harsh', 'speeding', 'braking', 'cornering', 'severity', 'account', 'status', 'open',
  'vehicle', 'vehicles', 'trip', 'trips', 'route', 'alert', 'alerts', 'license', 'safety', 'fleet',
])

function compact(value) {
  return String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '')
}

function mentions(question, value) {
  const raw = String(value || '').trim()
  if (!raw) return false
  const hay = compact(question)
  const head = compact(raw.split('(')[0])
  if (head.length >= 4 && hay.includes(head)) return true
  const questionText = question.toLowerCase()
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .some((word) => word.length >= 4 && !GENERIC.has(word) && questionText.includes(word))
}

function samePerson(left, right) {
  const a = compact(left)
  const b = compact(right)
  if (!a || !b) return false
  return a === b || (a.length >= 5 && b.includes(a)) || (b.length >= 5 && a.includes(b))
}

function hoursLeft(ms) {
  if (ms == null) return ''
  return `${(ms / 3600000).toFixed(1)}h`
}

function addFact(facts, title, body) {
  const text = `${title} ${body}`.trim()
  if (!text) return
  facts.push({ title, body, haystack: text.toLowerCase() })
}

function indexAccount(snapshot) {
  const facts = []
  const me = snapshot.me
  if (me) addFact(facts, 'Account', `${me.full_name || me.email}, ${me.email}, ${me.account_type || 'account'}${me.company_name ? `, ${me.company_name}` : ''}.`)

  asList(snapshot.drivers).forEach((driver) => {
    addFact(facts, driver.full_name, `license ${driver.license_number || 'n/a'} is ${driver.license_status || 'unknown'}, truck ${driver.assigned_truck_label || 'unassigned'}, ${driver.phone || ''} ${driver.email || ''}.`)
  })
  asList(snapshot.trucks).forEach((truck) => {
    addFact(facts, truck.license_plate, `${truck.year} ${truck.make} ${truck.model}, ${String(truck.status || '').replaceAll('_', ' ')}, ${Number(truck.mileage_km || 0).toLocaleString()} km.`)
  })
  asList(snapshot.trips).slice(0, 200).forEach((trip) => {
    const driver = driverById(snapshot, trip.driver_id)
    const truck = truckById(snapshot, trip.truck_id)
    addFact(facts, `Trip ${trip.origin} to ${trip.destination}`, `${String(trip.status || '').replaceAll('_', ' ')}${driver ? `, ${driver.full_name}` : ''}${truck ? `, ${truck.license_plate}` : ''}${trip.cargo_description ? `, ${trip.cargo_description}` : ''}.`)
  })
  asList(snapshot.routes).forEach((route) => {
    addFact(facts, route.reference || 'Route', `${route.origin} to ${route.destination}, ${String(route.status || '').replaceAll('_', ' ')}${route.distance_miles ? `, ${route.distance_miles} mi` : ''}.`)
  })
  asList(snapshot.safety?.high_risk).forEach((row) => {
    addFact(facts, row.driver_name, riskDetail(row).replace(/^•\s*/, ''))
  })
  asList(snapshot.safety?.events).slice(0, 80).forEach((event) => {
    addFact(facts, event.driver_name || 'Safety event', `${safetyLabel(event.event_type)}, ${event.severity || 'unspecified'} severity${event.truck_label ? `, ${event.truck_label}` : ''}${event.location_name ? `, ${event.location_name}` : ''}.`)
  })
  asList(snapshot.clocks).forEach((clock) => {
    const violations = asList(clock.violations)
    addFact(facts, clock.driver_name || 'HOS clock', `${String(clock.current_status || 'unknown').replaceAll('_', ' ')}${clock.truck_label ? ` in ${clock.truck_label}` : ''}, drive ${hoursLeft(clock.drive_remaining_ms) || 'n/a'} left${violations.length ? `, violation: ${violations.join(', ')}` : ''}.`)
  })
  asList(snapshot.vehicles).filter((row) => row.health && row.health !== 'good').slice(0, 40).forEach((row) => {
    addFact(facts, row.truck_label || 'Vehicle health', `${row.health}, ${row.open_faults || 0} open faults, driver ${row.driver_name || 'unassigned'}, duty ${String(row.duty_status || 'unknown').replaceAll('_', ' ')}.`)
  })
  asList(snapshot.faults).slice(0, 40).forEach((fault) => {
    addFact(facts, fault.truck_label || fault.code, `${fault.severity} fault code ${fault.code}${fault.description ? `, ${fault.description}` : ''}.`)
  })
  asList(snapshot.dvirs).filter((row) => row.status === 'defects').slice(0, 30).forEach((row) => {
    const notes = asList(row.defects).map((item) => item.note || item.component).filter(Boolean).slice(0, 2).join('; ')
    addFact(facts, row.driver_name || row.truck_label || 'DVIR', `defects on ${row.truck_label || 'a truck'}${notes ? `: ${notes}` : ''}.`)
  })
  asList(snapshot.alerts).slice(0, 40).forEach((alert) => {
    addFact(facts, alert.title, `${alert.severity}, ${alert.status}. ${alert.message || ''}`)
  })
  asList(snapshot.spending).slice(0, 30).forEach((row) => {
    addFact(facts, row.license_plate, `spent ${money(row.total_spent)}, maintenance ${money(row.maintenance_total)}, IFTA ${money(row.ifta_tax_total)}.`)
  })
  asList(snapshot.maintenance).slice(0, 30).forEach((item) => {
    const truck = truckById(snapshot, item.truck_id)
    addFact(facts, item.service_type, `${truck?.license_plate || `truck ${item.truck_id}`}, ${money(item.cost)}${item.vendor ? ` at ${item.vendor}` : ''}.`)
  })
  asList(snapshot.ifta).slice(0, 30).forEach((row) => {
    const truck = truckById(snapshot, row.truck_id)
    addFact(facts, `IFTA ${row.jurisdiction || ''}`.trim(), `${truck?.license_plate || `truck ${row.truck_id}`}, ${Number(row.miles_driven || 0).toLocaleString()} miles, ${Number(row.gallons_purchased || 0).toLocaleString()} gallons.`)
  })
  asList(snapshot.geofences).slice(0, 30).forEach((row) => {
    addFact(facts, row.geofence_name || 'Geofence', `${row.event} ${row.truck_label || ''}`.trim())
  })
  return facts
}

function driverBlock(driver, snapshot) {
  const risk = asList(snapshot.safety?.high_risk).find((row) => samePerson(row.driver_name, driver.full_name))
  const clock = asList(snapshot.clocks).find((row) => samePerson(row.driver_name, driver.full_name))
  const trips = asList(snapshot.trips).filter((trip) => trip.driver_id === driver.id).slice(0, 2)
  const days = driver.license_days_until_expiry
  return joinLines([
    `**${driver.full_name}**`,
    `**License** ${driver.license_number || 'n/a'} — **${driver.license_status || 'unknown'}**${days == null ? '' : ` (**${days} days**)`}`,
    `**Truck** ${driver.assigned_truck_label || 'unassigned'}`,
    driver.phone ? `**Phone** ${driver.phone}` : '',
    driver.email ? `**Email** ${driver.email}` : '',
    risk ? riskDetail(risk) : '',
    clock ? `**Hours** ${String(clock.current_status || 'unknown').replaceAll('_', ' ')}${clock.truck_label ? ` in **${clock.truck_label}**` : ''}${asList(clock.violations).length ? `\n**Violation** ${clock.violations.join(', ')}` : `\n**Drive left** ${hoursLeft(clock.drive_remaining_ms) || 'n/a'}`}` : '',
    trips.length ? `**Trips** ${trips.map((trip) => `**${trip.origin} → ${trip.destination}** (${String(trip.status).replaceAll('_', ' ')})`).join('; ')}` : '',
  ])
}

function truckBlock(truck, snapshot) {
  const health = asList(snapshot.vehicles).find((row) => row.truck_label === truck.license_plate)
  const spend = asList(snapshot.spending).find((row) => row.license_plate === truck.license_plate)
  const faults = asList(snapshot.faults).filter((row) => row.truck_label === truck.license_plate).slice(0, 2)
  return joinLines([
    `**${truck.license_plate}** — ${truck.year} ${truck.make} ${truck.model}`,
    `**Status** ${String(truck.status || 'unknown').replaceAll('_', ' ')}`,
    `**Mileage** ${Number(truck.mileage_km || 0).toLocaleString()} km`,
    health ? `**Health** ${health.health}\n**Driver** ${health.driver_name || 'unassigned'}\n**Open faults** ${health.open_faults || 0}` : '',
    spend ? `**Spend** ${money(spend.total_spent)}` : '',
    faults.length ? `**Faults** ${faults.map((fault) => `**${fault.code}** ${fault.description || ''}`.trim()).join('; ')}` : '',
  ])
}

function answerSpecific(question, snapshot) {
  const drivers = asList(snapshot.drivers).filter((driver) => mentions(question, driver.full_name))
  const trucks = asList(snapshot.trucks).filter((truck) => mentions(question, truck.license_plate))
  const risks = asList(snapshot.safety?.high_risk).filter((row) => mentions(question, row.driver_name) || mentions(question, row.truck_label) || mentions(question, row.location_name))
  const named = new Set(drivers.map((driver) => compact(driver.full_name)))
  if (!drivers.length && !trucks.length && !risks.length) return ''

  const lines = []
  drivers.slice(0, 3).forEach((driver) => lines.push(driverBlock(driver, snapshot)))
  risks
    .filter((row) => !named.has(compact(row.driver_name)))
    .slice(0, 4)
    .forEach((row) => lines.push(riskDetail(row).replace(/^•\s*/, '')))
  if (!drivers.length) trucks.slice(0, 3).forEach((truck) => lines.push(truckBlock(truck, snapshot)))
  return joinLines(lines)
}

function wordScore(haystack, word) {
  if (haystack.includes(word)) return 2
  const stem = word.endsWith('s') ? word.slice(0, -1) : ''
  if (stem.length >= 4 && haystack.includes(stem)) return 2
  return 0
}

function answerFromFacts(question, snapshot) {
  const words = tokens(question).filter((word) => word.length >= 4 && !GENERIC.has(word))
  if (!words.length) return ''
  const hits = asList(snapshot.facts)
    .map((fact) => ({
      fact,
      score: words.reduce((sum, word) => sum + wordScore(fact.haystack, word), 0),
    }))
    .filter((hit) => hit.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5)
  if (!hits.length || hits[0].score < 2) return ''
  return joinLines([
    '**From your account**',
    '',
    ...hits.map((hit) => `• **${hit.fact.title}**\n  ${hit.fact.body}`),
  ])
}

function helpText(snapshot) {
  if (snapshot?.signedIn) {
    return 'I have this account loaded. Ask about a driver, truck, plate, city, trip, license, maintenance, IFTA, hours of service, faults, or who created a dangerous risk.'
  }
  return 'Ask what AtondaFleet does, how it differs from a TMS, what ROI to expect, how implementation works, how to request a demo, or what is inside the portal. Sign in if you want answers from your own fleet data.'
}

function notFoundText(snapshot) {
  if (snapshot?.signedIn) {
    return 'I could not find that in the site content or your account data. Try asking about a site feature, driver, truck, trip, alert, or compliance record.'
  }
  return 'I could not find that in the site content I can access. Ask about AtondaFleet, its features, pricing, privacy policy, or contact options, or email hello@atondafleet.com.'
}

export function answerFromSite(question, snapshot) {
  const clean = String(question || '').trim()
  if (!clean) return helpText(snapshot)
  if (/^(hi|hello|hey|help|what can you do)\b/i.test(clean)) return snapshot?.signedIn ? greeting(snapshot) : helpText(snapshot)

  const productScore = tokens(clean).reduce((sum, word) => sum + (PRODUCT_WORDS.some((hint) => word.includes(hint) || hint.includes(word)) ? 1 : 0), 0)
  const intent = fleetIntent(clean)
  const specific = snapshot?.signedIn ? answerSpecific(clean, snapshot) : ''

  if (specific) return specific

  const asksAboutSiteFeatures = /\b(?:feature|features|module|modules|product|platform|site|website|faq|policy|privacy|contact|demo)\b/i.test(clean)
  const asksAboutDataPractices =
    /\b(?:privacy|policy|collect(?:ed|ion)?|store(?:d|s)?|share(?:d|s)?|retain(?:ed|s)?|retention|delete|personal information|security)\b/i.test(clean) ||
    /\b(?:use|used|sharing)\b.*\b(?:my )?(?:data|information)\b/i.test(clean)
  const asksForAccountData =
    !asksAboutDataPractices && (
      /\b(?:my|our|in my fleet|in our fleet)\b/i.test(clean) ||
      (!asksAboutSiteFeatures && /\b(?:who|which)\b.*\b(?:driver|truck|vehicle|trip|alert|risk|route|license|fault|ifta)\b/i.test(clean)) ||
      /\b(?:who|which|how many|list|show|find)\b.*\b(?:expiring|expired|overdue|open alerts?|high risk|dangerous|available|idle|maintenance|mileage|license|fault|ifta|spending)\b/i.test(clean) ||
      /\bhow many\b.*\b(?:drivers?|trucks?|vehicles?|trips?|alerts?)\b/i.test(clean)
    )
  if (asksForAccountData && intent.score > 0) {
    return snapshot?.signedIn ? HANDLERS[intent.id](snapshot, clean) : signedOutFleetAnswer()
  }

  const fromSite = knowledgeAnswer(clean)
  if (fromSite) return fromSite

  if (intent.score > 0 && productScore === 0) {
    if (!snapshot?.signedIn) return signedOutFleetAnswer()
    return HANDLERS[intent.id](snapshot, clean)
  }

  const fromFacts = snapshot?.signedIn ? answerFromFacts(clean, snapshot) : ''
  if (fromFacts && productScore === 0) return fromFacts

  if (snapshot?.signedIn && intent.score > 0) return HANDLERS[intent.id](snapshot, clean)
  return notFoundText(snapshot)
}
