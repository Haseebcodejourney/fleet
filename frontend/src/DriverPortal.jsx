import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowPathIcon,
  ArrowRightOnRectangleIcon,
  BellAlertIcon,
  ChartBarIcon,
  ClockIcon,
  Cog6ToothIcon,
  MapPinIcon,
  ReceiptPercentIcon,
  Squares2X2Icon,
  TruckIcon,
  UserCircleIcon,
  WrenchScrewdriverIcon,
} from '@heroicons/react/24/outline'
import { apiRequest, downloadDocument } from './appShared'
import DriverReceiptForm from './DriverReceiptForm'
import DriverDocumentUpload from './DriverDocumentUpload'
import { AuthPage } from './AppPagesExtra'
import { AtondaWordmark } from './atondaBrand'

const TOKEN_KEY = 'driverPortalToken'
const value = (item, suffix = '') => item === null || item === undefined ? 'Not available' : `${item}${suffix}`
const date = (item) => item ? new Date(item).toLocaleString() : 'Not available'
const hours = (ms) => ms === null || ms === undefined ? 'Not available' : `${Math.floor(ms / 3600000)}h ${Math.floor((ms % 3600000) / 60000)}m`

export default function DriverPortal() {
  const navigate = useNavigate()
  const [token, setToken] = useState(() => sessionStorage.getItem(TOKEN_KEY) ?? '')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [activeSection, setActiveSection] = useState('overview')

  const signOut = useCallback(() => {
    sessionStorage.removeItem(TOKEN_KEY)
    setToken('')
    setData(null)
    navigate('/driver-login', { replace: true })
  }, [navigate])

  const refresh = useCallback(async () => {
    if (!token) return
    try {
      const result = await apiRequest('/driver-portal/dashboard', { token })
      if (sessionStorage.getItem(TOKEN_KEY) !== token) return
      setData(result)
      setError('')
    } catch (err) {
      if (sessionStorage.getItem(TOKEN_KEY) !== token) return
      if (err.status === 401) {
        signOut()
        setError('Your driver session has expired. Please sign in again.')
      } else {
        setError(err.message)
      }
    }
  }, [token, signOut])

  useEffect(() => {
    if (!token) return undefined
    refresh()
    const timer = window.setInterval(refresh, 60000)
    return () => window.clearInterval(timer)
  }, [token, refresh])

  useEffect(() => {
    if (activeSection === 'receipts' || activeSection === 'overview') window.scrollTo({ top: 0 })
    else document.getElementById(activeSection)?.scrollIntoView()
  }, [activeSection])

  async function login(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const result = await apiRequest('/driver-portal/login', { method: 'POST', body: { username, password } })
      setData(null)
      sessionStorage.setItem(TOKEN_KEY, result.access_token)
      setPassword('')
      setToken(result.access_token)
      navigate('/driver-dashboard', { replace: true })
    } catch (err) {
      setError(err.status === 422 ? 'Incorrect username or password.' : err.message)
    } finally {
      setBusy(false)
    }
  }

  if (!token) return (
    <AuthPage title="Driver sign in" subtitle="Use the username and password provided by your fleet administrator." message={error}>
      <form onSubmit={login} className="grid gap-4">
        <label className="grid gap-1 text-sm text-muted">Username
          <input required autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} className="min-h-[50px] rounded border border-border-strong bg-white/[0.045] px-3 text-ink" />
        </label>
        <label className="grid gap-1 text-sm text-muted">Password
          <input required type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} className="min-h-[50px] rounded border border-border-strong bg-white/[0.045] px-3 text-ink" />
        </label>
        <button disabled={busy} className="min-h-[54px] rounded-md bg-accent px-4 font-head font-bold text-ink disabled:opacity-50">{busy ? 'Signing in...' : 'Sign in'}</button>
      </form>
      <p className="mt-5 text-center text-sm text-muted">Need access? Contact your fleet administrator. <Link className="text-ink" to="/login">Fleet sign in</Link></p>
    </AuthPage>
  )

  const vehicle = data?.vehicle
  const hos = data?.hos
  const navigation = [
    { id: 'overview', label: 'Overview', icon: Squares2X2Icon },
    { id: 'receipts', label: 'Receipts', icon: ReceiptPercentIcon },
    { id: 'profile', label: 'My profile', icon: UserCircleIcon },
    { id: 'trips', label: 'My trips', icon: MapPinIcon },
    { id: 'documents', label: 'My documents', icon: UserCircleIcon },
    { id: 'hours-of-service', label: 'Hours of service', icon: ClockIcon },
    { id: 'alerts', label: 'Alerts', icon: BellAlertIcon },
    { id: 'vehicle', label: 'My vehicle', icon: TruckIcon },
    { id: 'fuel', label: 'Fuel consumption', icon: ChartBarIcon },
    { id: 'service', label: 'Service & maintenance', icon: WrenchScrewdriverIcon },
  ]
  const fuelLevel = vehicle?.fuel_level_pct
  const onReceipts = activeSection === 'receipts'
  const hasFuelLevel = typeof fuelLevel === 'number' && Number.isFinite(fuelLevel) && fuelLevel >= 0 && fuelLevel <= 100
  return (
    <div className="min-h-screen bg-[#f2f5f7] font-body text-[#293744] md:flex">
      <aside className="bg-[#1c2d3e] text-[#bdcbd7] md:sticky md:top-0 md:flex md:h-screen md:w-[220px] md:shrink-0 md:flex-col">
        <div className="flex h-[72px] flex-col justify-center border-b border-[#314354] px-5" aria-label="AtondaFleet driver portal">
          <AtondaWordmark className="text-[20px]" />
          <p className="mt-1 pl-8 text-[10px] font-medium uppercase tracking-[0.17em] text-[#8fa6b8]">Driver portal</p>
        </div>
        <div className="hidden px-5 pt-7 md:block"><p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#7890a3]">Your workspace</p><p className="mt-2 truncate text-sm font-medium text-[#dbe5ed]">{data?.driver.full_name || 'Driver dashboard'}</p></div>
        <nav aria-label="Driver dashboard sections" className="flex gap-1 overflow-x-auto px-3 py-3 md:mt-5 md:min-h-0 md:flex-1 md:flex-col md:overflow-y-auto md:overflow-x-visible         md:px-3">
          {navigation.map(({ id, label, icon: Icon }) => (
            <a key={id} href={`#${id}`} onClick={() => setActiveSection(id)} aria-current={activeSection === id ? 'location' : undefined} className={`flex shrink-0 items-center gap-3 rounded px-3 py-2.5 text-[13px] font-medium transition-colors ${activeSection === id ? 'bg-[#d83c21] text-white' : 'text-[#aebfcd] hover:bg-[#2b4053] hover:text-white'}`}>
              <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />{label}
            </a>
          ))}
        </nav>
        <div className="mt-auto hidden border-t border-[#314354] p-5 md:block"><p className="text-[11px] leading-5 text-[#8fa6b8]">Your fleet, in view.<br />Drive safe out there.</p></div>
      </aside>

      <main id="overview" className="min-w-0 flex-1">
        <header className="sticky top-0 z-20 flex min-h-[72px] flex-wrap items-center justify-between gap-3 border-b border-[#e1e6eb] bg-white px-5 py-3 sm:px-8">
          <div><p className="text-sm font-semibold text-[#253544]">{onReceipts ? 'Receipts' : 'Overview'}</p><p className="mt-0.5 text-xs text-[#83919e]">Driver dashboard</p></div>
          <div className="flex items-center gap-3 sm:gap-5">
            <button type="button" onClick={refresh} className="flex items-center gap-1.5 text-xs font-medium text-[#a93620] hover:text-[#772817]"><ArrowPathIcon className="h-4 w-4" /> Refresh</button>
            <span className="hidden h-6 w-px bg-[#e1e6eb] sm:block" />
            <div className="flex items-center gap-2"><UserCircleIcon className="h-7 w-7 text-[#a3b2bd]" /><span className="hidden max-w-36 truncate text-xs font-semibold text-[#435361] sm:block">{data?.driver.full_name || 'Driver'}</span></div>
            <button type="button" onClick={signOut} className="flex items-center gap-1 text-xs font-medium text-[#728391] hover:text-[#2e4252]"><ArrowRightOnRectangleIcon className="h-4 w-4" /> <span className="hidden sm:inline">Sign out</span><span className="sr-only sm:hidden">Sign out</span></button>
          </div>
        </header>

        <div className="mx-auto max-w-[1300px] px-5 py-7 sm:px-8 lg:px-10 lg:py-9">
          <div className="mb-7 flex flex-wrap items-end justify-between gap-3">
            <div><p className="text-[10px] font-semibold uppercase tracking-[0.17em] text-[#7990a3]">Your day at a glance</p>            <h1 className="mt-1 font-head text-[26px] font-semibold text-[#243747]">{onReceipts ? 'Receipts' : 'Driver overview'}</h1><p className="mt-1 text-sm text-[#7b8b98]">{onReceipts ? 'Scan a receipt or enter the details, then track its review status.' : data ? `Welcome back, ${data.driver.full_name}. Here is your latest fleet information.` : 'Loading your dashboard...'}</p></div>
                        {!onReceipts && <span className="rounded border border-[#dce5eb] bg-white px-3 py-1.5 text-[11px] font-medium text-[#82919c]">Updates every 60 seconds</span>}
          </div>
          {error && <p role="alert" className="mb-5 rounded border border-[#eec9c7] bg-[#fff4f3] px-4 py-3 text-sm text-[#a94442]">{error}</p>}
          {data && !onReceipts && <>
            {!vehicle && <p className="mb-6 rounded border border-[#f5d2c9] bg-[#fff3ef] px-4 py-3 text-sm text-[#8c3928]">No vehicle is assigned. Contact your fleet administrator to see vehicle information.</p>}
            <div className="grid gap-x-6 gap-y-7 lg:grid-cols-2">
              <Card id="profile" title="My profile" subtitle="Your details" icon={UserCircleIcon} stamp="DRIVER PROFILE">
                <Row label="Name" text={value(data.driver.full_name)} />
                <Row label="Email" text={value(data.driver.email)} />
                <Row label="Phone" text={value(data.driver.phone)} />
                <Row label="License" text={value(data.driver.license_number)} />
                <Row label="License class" text={value(data.driver.license_class)} />
                <Row label="License expiry" text={value(data.driver.license_expiry)} />
              </Card>
              <Card id="trips" title="My trips" subtitle="Assigned trips and history" icon={MapPinIcon} stamp="FLEET ASSIGNMENTS">
                {data.trips.length ? <div className="max-h-80 overflow-y-auto">{data.trips.map((trip) => (
                  <div key={trip.id} className="border-b border-[#edf1f3] py-3 text-xs text-[#526675]">
                    <p className="font-semibold">{trip.origin} → {trip.destination}</p>
                    <Row label="Status" text={trip.status.replaceAll('_', ' ')} />
                    <Row label="Scheduled departure" text={date(trip.scheduled_departure)} />
                    <Row label="Cargo" text={value(trip.cargo_description)} />
                    {trip.cargo_weight_tons != null && <Row label="Cargo weight" text={value(trip.cargo_weight_tons, ' tons')} />}
                    {trip.actual_departure && <Row label="Actual departure" text={date(trip.actual_departure)} />}
                    {trip.actual_arrival && <Row label="Actual arrival" text={date(trip.actual_arrival)} />}
                    {trip.notes && <Row label="Instructions" text={trip.notes} />}
                  </div>
                ))}</div> : <Empty text="No trips have been assigned." />}
              </Card>
              <Card id="documents" title="My documents" subtitle="Your compliance documents" icon={UserCircleIcon} stamp="PRIVATE DOCUMENTS">
                {data.documents.length ? <div className="max-h-80 overflow-y-auto">{data.documents.map((item) => (
                  <div key={item.id} className="border-b border-[#edf1f3] py-3 text-xs text-[#526675]">
                    <p className="font-semibold capitalize">{item.doc_type.replaceAll('_', ' ')}</p>
                    <p className="mt-1 break-all">{item.original_filename}</p>
                    <p className="mt-1">Expires: {item.expiry_date || 'Not specified'}</p>
                    <p className="mt-1">Verification: {item.verification_status === 'pending' ? 'Awaiting verification' : item.verification_status}</p>
                    {item.review_note && <p className="mt-1">Review note: {item.review_note}</p>}
                    <button type="button" className="mt-2 font-semibold text-[#a93620] hover:underline" onClick={async () => {
                      try { await downloadDocument(`/driver-portal/documents/${item.id}/file`, token, item.original_filename) }
                      catch (err) {
                        if (err.status === 401) { signOut(); setError('Your driver session has expired. Please sign in again.') }
                        else setError(err.message)
                      }
                    }}>Download</button>
                  </div>
                ))}</div> : <Empty text="No documents have been uploaded." />}
                <DriverDocumentUpload token={token} onUploaded={refresh} />
              </Card>
              <Card id="hours-of-service" title="Hours of service" subtitle="Driver status" icon={ClockIcon} stamp={`Last synced: ${date(hos?.updated_at)}`}>
                <div className="grid gap-5 sm:grid-cols-[145px_minmax(0,1fr)] sm:items-center">
                  <SummaryCircle icon={ClockIcon} main={hos ? hours(hos.drive_remaining_ms) : '—'} label="Drive remaining" />
                  <div><Row label="Duty status" text={value(hos?.current_status?.replaceAll('_', ' '))} /><Row label="Shift remaining" text={hours(hos?.shift_remaining_ms)} /><Row label="Cycle remaining" text={hours(hos?.cycle_remaining_ms)} /><Row label="Break remaining" text={hours(hos?.break_remaining_ms)} /></div>
                </div>
                <p className="mt-4 text-[11px] leading-5 text-[#96a3ad]">Verify your ELD before driving.</p>
              </Card>

              <Card id="alerts" title="Alerts & notifications" subtitle="Driver and vehicle" icon={BellAlertIcon} stamp="LATEST AVAILABLE">
                <div className="grid gap-5 sm:grid-cols-[145px_minmax(0,1fr)] sm:items-start">
                  <SummaryCircle icon={BellAlertIcon} main={data.alerts.length + data.faults.length} label="Available alerts" />
                  <div className="max-h-52 overflow-y-auto">
                    {data.alerts.map((alert) => <Notice key={`alert-${alert.id}`} title={alert.title} detail={alert.message} status={`${alert.severity} · ${alert.status}`} time={alert.created_at} />)}
                    {data.faults.map((fault) => <Notice key={`fault-${fault.id}`} title={`Engine fault ${fault.code}`} detail={fault.description || 'Details unavailable'} status={`${fault.severity} · ${fault.status}`} time={fault.observed_at} />)}
                    {!data.alerts.length && !data.faults.length && <Empty text="No alerts available." />}
                  </div>
                </div>
              </Card>

              <Card id="vehicle" title="Vehicle & location" subtitle="Assigned vehicle" icon={TruckIcon} stamp={`LOCATION RECORDED: ${date(vehicle?.location_updated_at)}`}>
                <div className="grid gap-5 sm:grid-cols-[145px_minmax(0,1fr)] sm:items-center">
                  <SummaryCircle icon={TruckIcon} main={vehicle?.license_plate || '—'} label="Assigned vehicle" />
                  <div>
                    <Row label="Vehicle" text={vehicle ? `${vehicle.make} ${vehicle.model}` : 'Not assigned'} />
                    <Row label="Location" text={vehicle?.location_name || 'Not available'} />
                    <Row label="Coordinates" text={vehicle?.latitude != null && vehicle?.longitude != null ? `${vehicle.latitude}, ${vehicle.longitude}` : 'Not available'} />
                    <div className="mt-3 flex items-center gap-1.5 text-[11px] text-[#91a0ad]"><MapPinIcon className="h-4 w-4" /> Last reported location</div>
                  </div>
                </div>
              </Card>

              <Card id="fuel" title="Fuel consumption" subtitle="Vehicle performance" icon={ChartBarIcon} stamp={`RECORDED: ${date(vehicle?.fuel_updated_at)}`}>
                <div className="grid gap-5 sm:grid-cols-[145px_minmax(0,1fr)] sm:items-center">
                  <SummaryCircle icon={ChartBarIcon} main={hasFuelLevel ? `${fuelLevel}%` : '—'} label="Fuel level" progress={hasFuelLevel ? fuelLevel : null} />
                  <div><Row label="Fuel level" text={value(fuelLevel, '%')} /><Row label="Fuel used" text={value(vehicle?.fuel_used_gal, ' gal')} /><Row label="Efficiency" text={value(vehicle?.mpg, ' mpg')} /></div>
                </div>
              </Card>

              <Card id="service" title="Upcoming service" subtitle="Maintenance schedule" icon={WrenchScrewdriverIcon} stamp="ACTIVE SCHEDULES">
                {data.schedules.length ? <div className="max-h-56 overflow-y-auto">{data.schedules.map((item) => <Notice key={item.id} title={item.service_type} detail={`Due: ${date(item.next_due_date)} · ${value(item.next_due_km, ' km')}`} />)}</div> : <Empty text="No scheduled services available." />}
              </Card>

              <Card id="service-history" title="Recent service" subtitle="Maintenance history" icon={Cog6ToothIcon} stamp="LATEST RECORDS">
                {data.services.length ? <div className="max-h-56 overflow-y-auto">{data.services.map((item) => <Notice key={item.id} title={item.service_type} detail={`${date(item.service_date)} · ${item.vendor || 'Vendor unavailable'}${item.notes ? ` · ${item.notes}` : ''}`} />)}</div> : <Empty text="No service history available." />}
              </Card>
            </div>
          </>}
          {onReceipts && (
            <div className="max-w-3xl">
              <Card id="receipts" title="Receipts" subtitle="Scan or enter details" icon={ReceiptPercentIcon}>
                <DriverReceiptForm token={token} />
              </Card>
            </div>
          )}
        </div>

      </main>
    </div>
  )
}

function Card({ id, title, subtitle, icon: Icon, stamp, children }) {
  return (
    <section id={id} className="min-w-0 scroll-mt-24">
      <div className="mb-3 flex items-center gap-2"><h2 className="text-sm font-semibold text-[#344654]">{title}</h2><span className="text-[#c3cdd5]">·</span><span className="text-xs text-[#a93620]">{subtitle}</span></div>
      <div className="min-h-[236px] rounded-sm border border-[#dce3e8] bg-white shadow-[0_1px_2px_rgba(27,46,61,0.04)]">
        <div className="flex min-h-[39px] items-center justify-between gap-3 border-b border-[#edf0f3] px-5"><Icon className="h-4 w-4 shrink-0 text-[#9cadba]" /><p className="truncate text-[10px] font-medium uppercase tracking-[0.05em] text-[#a1adb7]">{stamp}</p></div>
        <div className="p-5">{children}</div>
      </div>
    </section>
  )
}

function Row({ label, text }) {
  return <p className="flex justify-between gap-4 border-b border-[#eff2f4] py-2 text-xs last:border-0"><span className="text-[#8594a0]">{label}</span><span className="break-words text-right font-medium text-[#526675]">{text}</span></p>
}

function SummaryCircle({ icon: Icon, main, label, progress = null }) {
  const background = progress === null ? '#eaf0f4' : `conic-gradient(#ff4b2b ${progress}%, #eaf0f4 ${progress}%)`
  return (
    <div className="flex flex-col items-center text-center">
      <div className="grid h-[86px] w-[86px] place-items-center rounded-full p-[4px]" style={{ background }}>
        <div className="flex h-full w-full flex-col items-center justify-center rounded-full bg-white"><Icon className="mb-1 h-4 w-4 text-[#d83c21]" /><span className="max-w-[72px] break-all text-xs font-semibold text-[#405563]">{main}</span></div>
      </div>
      <p className="mt-2 text-xs font-semibold text-[#526675]">{label}</p>
    </div>
  )
}

function Notice({ title, detail, status, time }) {
  return <div className="border-b border-[#edf1f3] py-2.5 first:pt-0 last:border-0"><p className="flex items-start gap-2 text-xs font-semibold text-[#526675]"><span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[#e78884]" />{title}</p>{status && <p className="mt-1 pl-3.5 text-[10px] capitalize text-[#c47773]">{status}</p>}<p className="mt-1 pl-3.5 text-xs leading-5 text-[#8a99a5]">{detail}</p>{time && <p className="mt-1 pl-3.5 text-[10px] text-[#a5b1ba]">{date(time)}</p>}</div>
}

function Empty({ text }) {
  return <p className="py-4 text-center text-xs leading-5 text-[#98a6b0] sm:text-left">{text}</p>
}
