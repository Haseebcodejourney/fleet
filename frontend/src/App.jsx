import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import L from 'leaflet'
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import dashboardImage from './assets/dashboardimage.png'
import ContactUsPage from './ContactUsPage'
import PrivacyPolicyPage from './PrivacyPolicyPage'
import ChatbotDemo from './ChatbotDemo'
import { AtondaWordmark } from './atondaBrand'
import {
  API_BASE_URL,
  GOOGLE_MAPS_EMBED_API_KEY,
  NEW_JERSEY_CENTER,
  NEW_JERSEY_DEFAULT_ZOOM,
  USA_CENTER,
  USA_DEFAULT_ZOOM,
  createUsStatesLayer,
  RESOURCE_CONFIG,
  DEFAULT_REGISTER,
  DEFAULT_LOGIN,
  DUMMY_LOGIN,
  DEFAULT_RESOURCE_STATE,
  getSiteCopy,
  PUBLIC_PATHS,
  PLANNER_DEMO_VEHICLES,
  FLEET_VIEW_DEMO_SEEDS,
  ROUTE_SUGGESTIONS,
  DEMO_ROUTES,
  FLEET_VIEW_DEMO_DRIVERS,
  isRailRouteActive,
  apiRequest,
  buildTruckLocation,
  distanceInKm,
  metersToFeet,
  formatDaysUntilExpiry,
  humanizeLicenseStatus,
} from './appShared'
import {
  LogoIcon,
  PlannerPanelIcon,
  PlannerThemeIcon,
  RailItemIcon,
  GpsIcon,
  EldIcon,
  DvirIcon,
  IftaIcon,
  ThermometerIcon,
  DropletIcon,
  RainDropIcon,
  CloudsIcon,
} from './AppIcons'
import { LanguageContext, AccountProfileContext, useLocale, useT, useTheme } from './appContexts'
import {
  FleetPortalRail,
  AccountProfileControl,
  WeatherConditionIcon,
  FeatureOrbitItem,
  AiCapabilityIcon,
  AiAnalyticsVisual,
  BenefitCard,
  UseCaseCard,
} from './AppShellComponents'
import { Landing, FleetCompliance } from './AppPagesPrimary'
import { VehiclesPage, HistoryPage } from './AppPagesOperations'
import { DriversPage, DriverDetailsPage } from './AppPagesDrivers'


// ─── Portal ───────────────────────────────────────────────────────────────────
function RoutesPage({ handleLogout, language, setLanguage }) {
  const location = useLocation()
  const navigate = useNavigate()
  const [railCollapsed, setRailCollapsed] = useState(false)
  const [statusFilter, setStatusFilter] = useState('all')
  const [query, setQuery] = useState('')
  const t = useT()

  const railItems = STANDARD_RAIL_ITEMS

  const filteredRoutes = DEMO_ROUTES.filter((route) => {
    const statusMatch = statusFilter === 'all' || route.status === statusFilter
    const queryMatch = !query.trim() || `${route.reference} ${route.origin} ${route.destination} ${route.truck} ${route.driver} ${route.cargo}`.toLowerCase().includes(query.trim().toLowerCase())
    return statusMatch && queryMatch
  })

  return (
    <div className={`min-h-svh overflow-hidden bg-portal-deep text-ink grid md:grid-cols-[auto_minmax(0,1fr)]`}>
      <FleetPortalRail
        railCollapsed={railCollapsed}
        setRailCollapsed={setRailCollapsed}
        railItems={railItems}
        currentPath={location.pathname}
        navigate={navigate}
        handleLogout={handleLogout}
      />

      <section className="flex min-h-0 flex-col overflow-auto p-5 md:p-6 flex min-h-0 flex-col overflow-auto p-5 md:p-6">
        <header className="mb-5 flex flex-wrap items-center justify-between gap-4">
          <div className="[&_h1]:font-head [&_h1]:text-2xl [&_h1]:font-semibold [&_h1]:text-ink">
            <h1>{t('Routes')} ({filteredRoutes.length})</h1>
            <p className="text-sm text-muted">{t('Plan, monitor, and review active fleet routes.')}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="rounded-full border border-border bg-card px-3 py-1.5 font-head text-xs font-semibold text-muted">{t('Route Center')}</button>
            <button type="button" className="grid h-8 w-8 place-items-center rounded-md border border-border bg-card text-ink" aria-label={t('Routes')}>RT</button>
            <span className="ml-1 font-head text-xs font-semibold text-ink">{t('Fleet Team')}</span>
          </div>
        </header>

        <div className="mb-4 flex flex-wrap items-center gap-3">
          <input className="min-w-[200px] flex-1 rounded-md border border-border bg-card px-3 py-2 text-sm text-ink outline-none placeholder:text-muted focus:border-accent" placeholder={t('Search route, location, truck, driver, or cargo')} value={query} onChange={(e) => setQuery(e.target.value)} />
          <select className="rounded-md border border-border bg-card px-3 py-2 text-sm text-ink outline-none focus:border-accent" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="all">{t('All Route Statuses')}</option>
            <option value="In Transit">{t('In Transit')}</option>
            <option value="Scheduled">{t('Scheduled')}</option>
            <option value="Delayed">{t('Delayed')}</option>
            <option value="Completed">{t('Completed')}</option>
          </select>
          <button type="button" className="rounded-md border border-border bg-card px-3 py-2 font-head text-xs font-semibold text-ink transition hover:border-accent disabled:opacity-45 border-transparent bg-accent text-ink hover:bg-accent-hot" onClick={() => setQuery('')}>{t('Reset View')}</button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 mb-4 grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-border bg-card p-4 [&_p]:text-xs [&_p]:uppercase [&_p]:tracking-wider [&_p]:text-muted [&_strong]:mt-1 [&_strong]:block [&_strong]:font-head [&_strong]:text-xl [&_strong]:text-ink"><small>{t('Total Routes')}</small><strong>{DEMO_ROUTES.length}</strong></div>
          <div className="rounded-xl border border-border bg-card p-4 [&_p]:text-xs [&_p]:uppercase [&_p]:tracking-wider [&_p]:text-muted [&_strong]:mt-1 [&_strong]:block [&_strong]:font-head [&_strong]:text-xl [&_strong]:text-ink bg-accent-hot/15 text-accent-hot"><small>{t('In Transit')}</small><strong>{DEMO_ROUTES.filter((route) => route.status === 'In Transit').length}</strong></div>
          <div className="rounded-xl border border-border bg-card p-4 [&_p]:text-xs [&_p]:uppercase [&_p]:tracking-wider [&_p]:text-muted [&_strong]:mt-1 [&_strong]:block [&_strong]:font-head [&_strong]:text-xl [&_strong]:text-ink bg-red-500/15 text-red-400"><small>{t('Needs Attention')}</small><strong>{DEMO_ROUTES.filter((route) => route.status === 'Delayed').length}</strong></div>
        </div>

        <div className="rounded-xl border border-border bg-card p-5">
          <div className="mb-3 flex items-center justify-between [&_h3]:font-head [&_h3]:text-sm [&_h3]:font-semibold">
            <h3>{t('Route Schedule')}</h3>
            <span>{t('Demo data')}</span>
          </div>
          <div className="overflow-auto rounded-xl border border-border bg-card">
            <table className="w-full min-w-[900px] border-collapse text-left text-sm [&_th]:border-b [&_th]:border-border [&_th]:bg-band/50 [&_th]:px-3 [&_th]:py-3 [&_th]:font-head [&_th]:text-[11px] [&_th]:font-semibold [&_th]:uppercase [&_th]:tracking-wider [&_th]:text-muted [&_td]:border-b [&_td]:border-border/50 [&_td]:px-3 [&_td]:py-3 [&_td]:text-body">
              <thead><tr><th>{t('Route')}</th><th>{t('Status')}</th><th>{t('From / To')}</th><th>{t('Schedule')}</th><th>{t('Truck / Driver')}</th><th>{t('Cargo')}</th></tr></thead>
              <tbody>
                {filteredRoutes.length === 0 && <tr><td colSpan={6} className="py-10 text-center text-muted">{t('No routes match the current filters.')}</td></tr>}
                {filteredRoutes.map((route) => (
                  <tr key={route.id}>
                    <td><strong>{route.reference}</strong><small>{route.distance}</small></td>
                    <td><span className={`rounded-full px-2 py-0.5 font-head text-[10px] font-bold uppercase ${route.status === 'Completed' ? 'bg-green/15 text-green' : route.status === 'Delayed' ? 'bg-accent/15 text-accent' : 'bg-white/10 text-muted'}`}>{t(route.status)}</span></td>
                    <td><strong>{route.origin}</strong><small>{t('to {place}', { place: route.destination })}</small></td>
                    <td><strong>{route.departure}</strong><small>{t('ETA {time}', { time: route.eta })}</small></td>
                    <td><strong>{route.truck}</strong><small>{route.driver}</small></td>
                    <td>{route.cargo}</td>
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

function IntegrationsPage({ token, handleLogout, refreshAllResources, language, setLanguage }) {
  const location = useLocation()
  const navigate = useNavigate()
  const [railCollapsed, setRailCollapsed] = useState(false)
  const [providers, setProviders] = useState([])
  const [connections, setConnections] = useState([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [selectedProvider, setSelectedProvider] = useState('samsara')
  const t = useT()
  const locale = useLocale()
  const [terminalStatus, setTerminalStatus] = useState(null)
  const [pendingTerminalState, setPendingTerminalState] = useState(() => sessionStorage.getItem('terminalLinkState') ?? '')
  const [form, setForm] = useState({
    api_token: '',
    label: '',
    account_id: '',
    api_base_url: '',
  })

  const selectedProviderInfo = providers.find((provider) => provider.id === selectedProvider) ?? null
  const isTerminalProvider = selectedProviderInfo?.auth_method === 'terminal' || selectedProvider === 'rockeld'
  const isSandboxProvider = selectedProviderInfo?.auth_method === 'sandbox'
  const connectedByProvider = useMemo(() => {
    const map = new Map()
    connections.forEach((connection) => {
      if (connection.status !== 'disconnected') map.set(connection.provider, connection)
    })
    return map
  }, [connections])

  async function loadIntegrations() {
    if (!token) return
    setLoading(true)
    setError('')
    try {
      const [providerList, connectionList, terminal] = await Promise.all([
        apiRequest('/integrations/providers', { token }),
        apiRequest('/integrations/', { token }),
        apiRequest('/integrations/terminal/status', { token }).catch(() => null),
      ])
      setProviders(providerList ?? [])
      setConnections(connectionList ?? [])
      setTerminalStatus(terminal)
    } catch (err) {
      setError(err.message || t('Unable to load ELD integrations'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadIntegrations()
  }, [token])

  useEffect(() => {
    async function finishTerminalRedirect() {
      if (!token) return
      const params = new URLSearchParams(location.search)
      const result = params.get('result') || params.get('terminal_result')
      const publicToken = params.get('token') || params.get('publicToken') || params.get('public_token')
      const returnedState = params.get('state')
      if (!result && !publicToken) return

      const savedState = sessionStorage.getItem('terminalLinkState')
      const savedProvider = sessionStorage.getItem('terminalLinkProvider') || 'rockeld'
      const savedLabel = sessionStorage.getItem('terminalLinkLabel') || ''

      navigate('/integrations', { replace: true })

      if (result === 'exit') {
        setMessage(t('Terminal Link was closed before authorization finished.'))
        sessionStorage.removeItem('terminalLinkState')
        sessionStorage.removeItem('terminalLinkProvider')
        sessionStorage.removeItem('terminalLinkLabel')
        return
      }

      if (!publicToken) {
        setError(t('Terminal did not return a public token. Try Connect via Terminal again.'))
        return
      }

      if (savedState && returnedState && savedState !== returnedState) {
        setError(t('Terminal Link state mismatch. Please start the Rock ELD connection again.'))
        return
      }

      setBusyId('terminal-exchange')
      setError('')
      try {
        await apiRequest('/integrations/terminal/exchange', {
          method: 'POST',
          token,
          body: {
            public_token: publicToken,
            provider: savedProvider,
            label: savedLabel || null,
            state: returnedState,
          },
        })
        setMessage(t('Rock ELD connected through Terminal. Vehicles are syncing into your fleet.'))
        sessionStorage.removeItem('terminalLinkState')
        sessionStorage.removeItem('terminalLinkProvider')
        sessionStorage.removeItem('terminalLinkLabel')
        setPendingTerminalState('')
        await loadIntegrations()
        if (refreshAllResources) await refreshAllResources()
      } catch (err) {
        setError(err.message || t('Failed to complete Terminal connection'))
      } finally {
        setBusyId('')
      }
    }

    finishTerminalRedirect()
  }, [token, location.search])

  async function handleConnect(event) {
    event.preventDefault()
    if (!token || !selectedProvider || isTerminalProvider || isSandboxProvider) return
    setBusyId('connect')
    setMessage('')
    setError('')
    try {
      await apiRequest('/integrations/', {
        method: 'POST',
        token,
        body: {
          provider: selectedProvider,
          api_token: form.api_token,
          label: form.label || null,
          account_id: form.account_id || null,
          api_base_url: form.api_base_url || null,
        },
      })
      setForm({ api_token: '', label: '', account_id: '', api_base_url: '' })
      setMessage(t('ELD provider connected. Vehicles will appear in Fleet Manager and Vehicles after sync.'))
      await loadIntegrations()
      if (refreshAllResources) await refreshAllResources()
    } catch (err) {
      setError(err.message || t('Connection failed'))
    } finally {
      setBusyId('')
    }
  }

  async function handleStartSandbox() {
    if (!token) return
    setBusyId('sandbox')
    setMessage('')
    setError('')
    try {
      await apiRequest('/integrations/sandbox', { method: 'POST', token })
      setMessage(t('Sandbox ELD feed connected. Open Hours of Service, Vehicle Health, Safety, and IFTA to see the data.'))
      await loadIntegrations()
      if (refreshAllResources) await refreshAllResources()
    } catch (err) {
      setError(err.message || t('Unable to start the sandbox feed'))
    } finally {
      setBusyId('')
    }
  }

  async function handleConnectViaTerminal() {
    if (!token) return
    setBusyId('terminal-link')
    setMessage('')
    setError('')
    try {
      const redirectUrl = `${window.location.origin}${import.meta.env.BASE_URL || '/'}integrations`.replace(/([^:]\/)\/+/g, '$1')
      const response = await apiRequest('/integrations/terminal/link', {
        method: 'POST',
        token,
        body: {
          provider: selectedProvider || 'rockeld',
          redirect_url: redirectUrl,
          label: form.label || null,
        },
      })
      if (!response?.configured || !response?.link_url) {
        setError(response?.message || t('Terminal is not configured on the server yet.'))
        return
      }
      sessionStorage.setItem('terminalLinkState', response.state)
      sessionStorage.setItem('terminalLinkProvider', selectedProvider || 'rockeld')
      sessionStorage.setItem('terminalLinkLabel', form.label || '')
      setPendingTerminalState(response.state)
      window.location.assign(response.link_url)
    } catch (err) {
      setError(err.message || t('Unable to start Terminal Link'))
      setBusyId('')
    }
  }

  async function runConnectionAction(connectionId, action) {
    if (!token) return
    setBusyId(`${action}-${connectionId}`)
    setMessage('')
    setError('')
    try {
      if (action === 'disconnect') {
        await apiRequest(`/integrations/${connectionId}`, { method: 'DELETE', token })
        setMessage(t('Provider disconnected.'))
      } else {
        const result = await apiRequest(`/integrations/${connectionId}/${action}`, { method: 'POST', token })
        setMessage(result?.message || t('{action} completed.', { action: t(action === 'sync' ? 'Sync' : 'Test') }))
      }
      await loadIntegrations()
      if (action === 'sync' && refreshAllResources) await refreshAllResources()
    } catch (err) {
      setError(err.message || t('{action} failed', { action: t(action === 'sync' ? 'Sync' : action === 'test' ? 'Test' : 'Disconnect') }))
      await loadIntegrations()
    } finally {
      setBusyId('')
    }
  }

  function statusTone(status) {
    if (status === 'connected') return 'bg-green/15 text-green'
    if (status === 'error') return 'bg-red-500/15 text-red-400'
    if (status === 'pending') return 'bg-accent-hot/15 text-accent-hot'
    return 'bg-white/10 text-muted'
  }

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
        <header className="shrink-0 border-b border-border/80 bg-[#121826]/95 px-5 py-4 backdrop-blur-md md:px-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="font-head text-[10px] font-bold uppercase tracking-[0.16em] text-[#FF4B2B]">{t('Company ELD')}</p>
              <h1 className="mt-1 font-head text-[26px] font-semibold tracking-[-0.03em] text-ink">{t('ELD Integrations')}</h1>
              <p className="mt-1 max-w-2xl text-sm text-muted">
                {t('Connect the ELD platforms your company already uses — Samsara, Motive, RockELD, Geotab, and others — so truck data appears in AtondaFleet when your team logs in.')}
              </p>
            </div>
            <button
              type="button"
              className="rounded-xl border border-border bg-card px-3 py-2 font-head text-xs font-semibold text-ink transition hover:border-[#FF4B2B] disabled:opacity-45"
              onClick={loadIntegrations}
              disabled={loading || !!busyId}
            >
              {loading ? t('Loading…') : t('Refresh')}
            </button>
          </div>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-5 md:p-6">
          <div className="mx-auto flex max-w-[1200px] flex-col gap-5 pb-8">
            {(message || error) && (
              <div className={`rounded-2xl border px-4 py-3 text-sm ${error ? 'border-red-400/40 bg-red-500/10 text-red-300' : 'border-green/30 bg-green/10 text-green'}`}>
                {error || message}
              </div>
            )}

            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {providers.map((provider) => {
                const connection = connectedByProvider.get(provider.id)
                const selected = selectedProvider === provider.id
                return (
                  <button
                    type="button"
                    key={provider.id}
                    className={`rounded-2xl border p-4 text-left transition ${
                      selected ? 'border-[#FF4B2B]/60 bg-[#FF4B2B]/10' : 'border-border bg-card hover:border-[#FF4B2B]/35'
                    }`}
                    onClick={() => setSelectedProvider(provider.id)}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-head text-sm font-semibold text-ink">{provider.name}</p>
                        <p className="mt-1 text-xs leading-relaxed text-muted">{provider.description}</p>
                      </div>
                      <span className={`shrink-0 rounded-full px-2 py-0.5 font-head text-[10px] font-bold uppercase tracking-wide ${connection ? statusTone(connection.status) : 'bg-white/10 text-muted'}`}>
                        {connection ? t(connection.status) : t('Not connected')}
                      </span>
                    </div>
                    {provider.data_coverage?.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1">
                        {provider.data_coverage.map((item) => (
                          <span key={item} className="rounded-md bg-dark/30 px-1.5 py-0.5 text-[10px] font-medium text-muted">{t(item)}</span>
                        ))}
                      </div>
                    )}
                    {connection && (
                      <p className="mt-3 text-[11px] text-muted">
                        {t('{v} vehicles · {d} drivers', { v: connection.vehicle_count, d: connection.driver_count ?? 0 })}{connection.auth_method === 'sandbox' ? '' : ` · token ${connection.token_hint || '••••'}`}
                      </p>
                    )}
                  </button>
                )
              })}
            </div>

            <div className="grid gap-5 xl:grid-cols-[420px_minmax(0,1fr)]">
              <form className="h-fit overflow-hidden rounded-2xl border border-border bg-card shadow-[0_10px_30px_rgba(0,0,0,0.14)]" onSubmit={handleConnect}>
                <div className="border-b border-border/70 px-4 py-3">
                  <h2 className="font-head text-sm font-semibold text-ink">{t('Connect {name}', { name: selectedProviderInfo?.name ?? t('provider') })}</h2>
                  <p className="mt-0.5 text-xs text-muted">
                    {isSandboxProvider
                      ? t('Runs a test ELD feed through the same sync pipeline as live providers, so every screen fills with HOS, diagnostics, DVIR, safety, and IFTA data.')
                      : isTerminalProvider
                        ? t('Rock ELD connects through Terminal. Your fleet manager authorizes the Rock ELD Cloud Portal in an OAuth-style Link flow; we then pull HOS, GPS, diagnostics, safety events, and IFTA miles into AtondaFleet.')
                        : t('Enter the API credentials from your existing ELD account. We store them encrypted and use them only to pull your fleet data.')}
                  </p>
                </div>
                {isSandboxProvider ? (
                  <div className="space-y-3 p-4">
                    <div className="rounded-xl border border-border/70 bg-dark/20 px-3 py-3 text-xs text-muted">
                      <p className="font-head text-[11px] font-semibold uppercase tracking-[0.12em] text-ink">{t('What the sandbox sends')}</p>
                      <ul className="mt-2 list-disc space-y-1 pl-4">
                        <li>{t('8-day duty status logs and live 11 / 14 / 70-hour clocks')}</li>
                        <li>{t('GPS, odometer, engine hours, fuel, DEF, battery, and coolant')}</li>
                        <li>{t('J1939 fault codes and pre/post-trip DVIRs')}</li>
                        <li>{t('Harsh braking, acceleration, cornering, and speeding events')}</li>
                        <li>{t('Monthly miles by state for IFTA')}</li>
                      </ul>
                      <p className="mt-2">{t('Your existing trucks and drivers are reused. Disconnect to remove all sandbox records.')}</p>
                    </div>
                    <button
                      type="button"
                      className="w-full rounded-xl border border-transparent bg-[#FF4B2B] px-4 py-2.5 font-head text-xs font-bold uppercase tracking-wide text-white transition hover:bg-[#ff6a4d] disabled:opacity-45"
                      onClick={handleStartSandbox}
                      disabled={busyId === 'sandbox'}
                    >
                      {busyId === 'sandbox' ? t('Syncing sandbox…') : connectedByProvider.get(selectedProvider) ? t('Re-sync sandbox feed') : t('Start sandbox feed')}
                    </button>
                  </div>
                ) : (
                <div className="space-y-3 p-4 [&_input]:w-full [&_input]:rounded-xl [&_input]:border [&_input]:border-border [&_input]:bg-dark/25 [&_input]:px-3 [&_input]:py-2.5 [&_input]:text-sm [&_input]:text-ink [&_input]:outline-none focus:[&_input]:border-[#FF4B2B] [&_label]:block [&_label]:space-y-1.5 [&_label]:text-[11px] [&_label]:font-semibold [&_label]:uppercase [&_label]:tracking-wider [&_label]:text-muted">
                  <label>
                    {t('Connection label')}
                    <input
                      placeholder={isTerminalProvider ? t('e.g. Rock ELD – main fleet') : t('e.g. East Coast Samsara')}
                      value={form.label}
                      onChange={(e) => setForm((current) => ({ ...current, label: e.target.value }))}
                    />
                  </label>

                  {isTerminalProvider ? (
                    <>
                      <div className="rounded-xl border border-border/70 bg-dark/20 px-3 py-3 text-xs normal-case tracking-normal text-muted">
                        <p className="font-head text-[11px] font-semibold uppercase tracking-[0.12em] text-ink">{t('Setup via Terminal')}</p>
                        <ol className="mt-2 list-decimal space-y-1 pl-4">
                          <li>{t('Create a Terminal account and app at withterminal.com')}</li>
                          <li>{t('Copy publishable + secret keys into backend')} <code className="text-ink">.env</code></li>
                          <li>{t('Click Connect via Terminal and sign in to Rock ELD Cloud Portal')}</li>
                          <li>{t('We exchange the public token and sync vehicles automatically')}</li>
                        </ol>
                        <p className="mt-2">
                          {t('Status')}:{' '}
                          <strong className={terminalStatus?.configured ? 'text-green' : 'text-accent-hot'}>
                            {terminalStatus?.configured ? t('Terminal ready ({env})', { env: terminalStatus.environment }) : t('Terminal keys not configured')}
                          </strong>
                        </p>
                        {pendingTerminalState && (
                          <p className="mt-1 text-[11px]">{t('Waiting for Terminal Link return…')}</p>
                        )}
                      </div>
                      {selectedProviderInfo?.docs_url && (
                        <a className="inline-flex text-xs font-semibold text-[#FF4B2B] hover:underline" href={selectedProviderInfo.docs_url} target="_blank" rel="noreferrer">
                          {t('Rock ELD on Terminal docs')}
                        </a>
                      )}
                      <button
                        type="button"
                        className="w-full rounded-xl border border-transparent bg-[#FF4B2B] px-4 py-2.5 font-head text-xs font-bold uppercase tracking-wide text-white transition hover:bg-[#ff6a4d] disabled:opacity-45"
                        onClick={handleConnectViaTerminal}
                        disabled={busyId === 'terminal-link' || busyId === 'terminal-exchange' || !!connectedByProvider.get(selectedProvider)}
                      >
                        {connectedByProvider.get(selectedProvider)
                          ? t('Already connected')
                          : busyId === 'terminal-link' || busyId === 'terminal-exchange'
                            ? t('Opening Terminal…')
                            : t('Connect via Terminal')}
                      </button>
                    </>
                  ) : (
                    <>
                      <label>
                        {t(selectedProviderInfo?.credential_label ?? 'API token')}
                        <input
                          required
                          type="password"
                          autoComplete="off"
                          placeholder={t('Paste API token or key')}
                          value={form.api_token}
                          onChange={(e) => setForm((current) => ({ ...current, api_token: e.target.value }))}
                        />
                      </label>
                      {(selectedProvider === 'geotab' || selectedProvider === 'other') && (
                        <label>
                          {t('Account / org ID')}
                          <input
                            placeholder={selectedProvider === 'geotab' ? t('Geotab database name') : t('Optional org ID')}
                            value={form.account_id}
                            onChange={(e) => setForm((current) => ({ ...current, account_id: e.target.value }))}
                            required={selectedProvider === 'geotab'}
                          />
                        </label>
                      )}
                      {(selectedProvider === 'other' || selectedProvider === 'geotab') && (
                        <label>
                          {t('API base URL')} {selectedProvider === 'other' ? '' : t('(optional)')}
                          <input
                            placeholder="https://api.provider.com"
                            value={form.api_base_url}
                            onChange={(e) => setForm((current) => ({ ...current, api_base_url: e.target.value }))}
                            required={selectedProvider === 'other'}
                          />
                        </label>
                      )}
                      {selectedProvider === 'geotab' && (
                        <p className="text-xs normal-case tracking-normal text-muted">
                          {t('For Geotab, enter credentials as')} <strong className="text-ink">username:password</strong> {t('in the token field.')}
                        </p>
                      )}
                      {selectedProviderInfo?.docs_url && (
                        <a className="inline-flex text-xs font-semibold text-[#FF4B2B] hover:underline" href={selectedProviderInfo.docs_url} target="_blank" rel="noreferrer">
                          {t('Open provider API docs')}
                        </a>
                      )}
                      <button
                        type="submit"
                        className="w-full rounded-xl border border-transparent bg-[#FF4B2B] px-4 py-2.5 font-head text-xs font-bold uppercase tracking-wide text-white transition hover:bg-[#ff6a4d] disabled:opacity-45"
                        disabled={busyId === 'connect' || !!connectedByProvider.get(selectedProvider)}
                      >
                        {connectedByProvider.get(selectedProvider)
                          ? t('Already connected')
                          : busyId === 'connect'
                            ? t('Connecting…')
                            : t('Connect & sync fleet')}
                      </button>
                    </>
                  )}
                </div>
                )}
              </form>

              <article className="overflow-hidden rounded-2xl border border-border bg-card shadow-[0_10px_30px_rgba(0,0,0,0.14)]">
                <div className="border-b border-border/70 px-4 py-3">
                  <h2 className="font-head text-sm font-semibold text-ink">{t('Connected providers')}</h2>
                  <p className="text-xs text-muted">{t('Synced trucks show in Vehicles and Fleet Manager for your company login.')}</p>
                </div>
                {loading ? (
                  <p className="px-4 py-10 text-center text-sm text-muted">{t('Loading integrations…')}</p>
                ) : connections.length === 0 ? (
                  <div className="px-4 py-10 text-center">
                    <p className="font-head text-sm font-semibold text-ink">{t('No ELD providers connected yet')}</p>
                    <p className="mt-1 text-sm text-muted">{t('Choose a provider on the left and paste your company API credentials.')}</p>
                  </div>
                ) : (
                  <div className="divide-y divide-border/50">
                    {connections.map((connection) => (
                      <div key={connection.id} className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-head text-sm font-semibold text-ink">{connection.label || connection.provider}</p>
                            <span className={`rounded-full px-2 py-0.5 font-head text-[10px] font-bold uppercase tracking-wide ${statusTone(connection.status)}`}>
                              {t(connection.status)}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-muted">
                            {connection.provider} · {t('{v} vehicles · {d} drivers', { v: connection.vehicle_count, d: connection.driver_count ?? 0 })}{connection.auth_method === 'sandbox' ? '' : ` · ${connection.token_hint || '••••'}`}
                          </p>
                          {(connection.carrier_name || connection.usdot_number) && (
                            <p className="mt-1 text-[11px] text-muted">
                              {t('Carrier')} {connection.carrier_name || '—'}{connection.usdot_number ? ` · USDOT ${connection.usdot_number}` : ''}
                            </p>
                          )}
                          {connection.last_sync_at && (
                            <p className="mt-1 text-[11px] text-muted">{t('Last sync {time}', { time: new Date(connection.last_sync_at).toLocaleString(locale) })}</p>
                          )}
                          {connection.last_error && (
                            <p className={`mt-1 text-xs ${connection.status === 'error' ? 'text-red-300' : 'text-accent-hot'}`}>
                              {connection.status === 'error' ? connection.last_error : t('Partial data: {msg}', { msg: connection.last_error })}
                            </p>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            className="rounded-lg border border-border bg-dark/20 px-3 py-2 font-head text-[11px] font-semibold text-ink transition hover:border-[#FF4B2B] disabled:opacity-45"
                            onClick={() => runConnectionAction(connection.id, 'test')}
                            disabled={!!busyId}
                          >
                            {busyId === `test-${connection.id}` ? t('Testing…') : t('Test')}
                          </button>
                          <button
                            type="button"
                            className="rounded-lg border border-transparent bg-[#FF4B2B] px-3 py-2 font-head text-[11px] font-semibold text-white transition hover:bg-[#ff6a4d] disabled:opacity-45"
                            onClick={() => runConnectionAction(connection.id, 'sync')}
                            disabled={!!busyId}
                          >
                            {busyId === `sync-${connection.id}` ? t('Syncing…') : t('Sync now')}
                          </button>
                          <button
                            type="button"
                            className="rounded-lg border border-border bg-dark/20 px-3 py-2 font-head text-[11px] font-semibold text-muted transition hover:border-red-400/50 hover:text-red-300 disabled:opacity-45"
                            onClick={() => runConnectionAction(connection.id, 'disconnect')}
                            disabled={!!busyId}
                          >
                            {t('Disconnect')}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </article>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}

// ─── ELD data pages ───────────────────────────────────────────────────────────
const DUTY_STATUS_META = {
  off_duty: { label: 'Off duty', short: 'OFF', color: '#94a3b8', row: 0 },
  sleeper_bed: { label: 'Sleeper berth', short: 'SB', color: '#818cf8', row: 1 },
  driving: { label: 'Driving', short: 'D', color: '#22c55e', row: 2 },
  on_duty: { label: 'On duty', short: 'ON', color: '#f59e0b', row: 3 },
  yard_move: { label: 'Yard move', short: 'YM', color: '#fb923c', row: 3 },
  personal_conveyance: { label: 'Personal conveyance', short: 'PC', color: '#cbd5e1', row: 0 },
}
const DUTY_GRAPH_ROWS = ['off_duty', 'sleeper_bed', 'driving', 'on_duty']
const SAFETY_TYPE_LABELS = {
  harsh_brake: 'Harsh braking',
  harsh_acceleration: 'Harsh acceleration',
  harsh_turn: 'Harsh cornering',
  speeding: 'Speeding',
  crash: 'Collision',
  rolling_stop: 'Rolling stop',
  distracted_driving: 'Distracted driving',
  seatbelt: 'Seatbelt',
}
const SEVERITY_TONES = {
  critical: 'border-red-400/40 bg-red-500/10 text-red-300',
  high: 'border-red-400/40 bg-red-500/10 text-red-300',
  warning: 'border-accent-hot/40 bg-accent-hot/10 text-accent-hot',
  medium: 'border-accent-hot/40 bg-accent-hot/10 text-accent-hot',
  low: 'border-border bg-white/5 text-muted',
  info: 'border-border bg-white/5 text-muted',
}

function dutyMeta(status) {
  return DUTY_STATUS_META[status] ?? DUTY_STATUS_META.off_duty
}

function formatDurationMs(ms) {
  if (ms === null || ms === undefined || !Number.isFinite(Number(ms))) return '—'
  const totalMinutes = Math.max(0, Math.round(Number(ms) / 60000))
  return `${Math.floor(totalMinutes / 60)}h ${String(totalMinutes % 60).padStart(2, '0')}m`
}

function buildEldInsights(vehicle, clock) {
  if (!vehicle && !clock) return []

  const insights = []
  const label = vehicle?.truck_label || clock?.truck_label || 'This vehicle'
  const criticalFaults = Number(vehicle?.critical_faults ?? 0)
  const openFaults = Number(vehicle?.open_faults ?? 0)
  const fuel = Number(vehicle?.fuel_level_pct)
  const voltage = Number(vehicle?.battery_voltage)

  if (criticalFaults > 0 || vehicle?.health === 'critical') {
    insights.push({
      severity: 'critical',
      title: 'Review vehicle health before dispatch',
      detail: `${label} has a critical ELD health signal. Review fault codes and the latest inspection before assigning its next trip.`,
    })
  } else if (openFaults > 0) {
    insights.push({
      severity: 'warning',
      title: 'Open vehicle fault needs review',
      detail: `${label} has ${openFaults} open ELD fault${openFaults === 1 ? '' : 's'}. Check the diagnostic details before its next dispatch.`,
    })
  }

  if (Number.isFinite(fuel) && fuel < 20) {
    insights.push({
      severity: 'warning',
      title: 'Plan a fuel stop',
      detail: `${label} is reporting ${Math.round(fuel)}% fuel. Consider a refueling stop before the next leg.`,
    })
  }

  if (Number.isFinite(voltage) && voltage < 12.2) {
    insights.push({
      severity: 'warning',
      title: 'Check the vehicle electrical system',
      detail: `${label} is reporting ${voltage.toFixed(1)} V. Review the battery and charging system before the next dispatch.`,
    })
  }

  if (clock?.current_status === 'driving' && Number.isFinite(Number(clock.drive_remaining_ms))) {
    const driveRemaining = Number(clock.drive_remaining_ms)
    if (driveRemaining <= 60 * 60 * 1000) {
      insights.push({
        severity: driveRemaining <= 0 ? 'critical' : 'warning',
        title: driveRemaining <= 0 ? 'Driving limit reached' : 'Driving limit approaching',
        detail: `${clock.driver_name || label} has ${formatDurationMs(driveRemaining)} on the ELD drive clock. Review the next stop and dispatch timing.`,
      })
    }
  }

  if (insights.length === 0 && vehicle) {
    insights.push({
      severity: 'info',
      title: 'No priority ELD signals detected',
      detail: `${label} has no reported critical faults or low-fuel / low-voltage flags in the latest available ELD snapshot.`,
    })
  }

  return insights
    .sort((a, b) => ({ critical: 0, warning: 1, info: 2 }[a.severity] - { critical: 0, warning: 1, info: 2 }[b.severity]))
    .slice(0, 3)
}

function formatUtc(iso, withDate = true) {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  const time = d.toISOString().slice(11, 16)
  if (!withDate) return `${time} UTC`
  return `${d.toLocaleDateString('en-US', { month: 'short', day: '2-digit', timeZone: 'UTC' })} ${time} UTC`
}

function formatRelative(iso) {
  if (!iso) return 'never'
  const diff = Date.now() - new Date(iso).getTime()
  if (!Number.isFinite(diff)) return '—'
  const minutes = Math.round(diff / 60000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.round(minutes / 60)
  if (hours < 48) return `${hours} h ago`
  return `${Math.round(hours / 24)} d ago`
}

function formatNumber(value, digits = 0) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return '—'
  return Number(value).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })
}

function useEldData(token, path, { refreshMs } = {}) {
  const [state, setState] = useState({ data: null, loading: Boolean(path), error: '' })
  const load = useCallback(async () => {
    if (!token || !path) {
      setState({ data: null, loading: false, error: '' })
      return
    }
    setState((current) => ({ ...current, loading: true, error: '' }))
    try {
      const data = await apiRequest(path, { token })
      setState({ data, loading: false, error: '' })
    } catch (err) {
      setState((current) => ({ ...current, loading: false, error: err.message || 'Unable to load ELD data' }))
    }
  }, [token, path])

  useEffect(() => {
    load()
    if (!refreshMs) return undefined
    const id = setInterval(load, refreshMs)
    return () => clearInterval(id)
  }, [load, refreshMs])

  return { ...state, reload: load }
}

function EldPageLayout({ eyebrow, title, subtitle, actions, handleLogout, children }) {
  const location = useLocation()
  const navigate = useNavigate()
  const [railCollapsed, setRailCollapsed] = useState(false)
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
        <header className="shrink-0 border-b border-border/80 bg-[#121826]/95 px-5 py-4 backdrop-blur-md md:px-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="font-head text-[10px] font-bold uppercase tracking-[0.16em] text-[#FF4B2B]">{eyebrow}</p>
              <h1 className="mt-1 font-head text-[26px] font-semibold tracking-[-0.03em] text-ink">{title}</h1>
              {subtitle && <div className="mt-1 max-w-3xl text-sm text-muted">{subtitle}</div>}
            </div>
            <div className="flex flex-wrap items-center gap-2">{actions}</div>
          </div>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-5 md:p-6">
          <div className="mx-auto flex max-w-[1400px] flex-col gap-5 pb-8">{children}</div>
        </div>
      </section>
    </div>
  )
}

function EldSyncActions({ token, lastSyncAt, onDone }) {
  const [busy, setBusy] = useState('')
  const [note, setNote] = useState('')

  async function run(kind) {
    setBusy(kind)
    setNote('')
    try {
      if (kind === 'sync') {
        const response = await apiRequest('/eld/sync', { method: 'POST', token })
        const failed = response?.results?.find((result) => !result.ok)
        setNote(failed ? failed.message : 'ELD data synced')
      }
      if (onDone) await onDone()
    } catch (err) {
      setNote(err.message || 'Sync failed')
    } finally {
      setBusy('')
    }
  }

  return (
    <>
      {note && <span className="max-w-[260px] truncate text-[11px] text-muted" title={note}>{note}</span>}
      {lastSyncAt && <span className="text-[11px] text-muted">ELD sync {formatRelative(lastSyncAt)}</span>}
      <button
        type="button"
        className="rounded-xl border border-border bg-card px-3 py-2 font-head text-xs font-semibold text-ink transition hover:border-[#FF4B2B] disabled:opacity-45"
        onClick={() => run('refresh')}
        disabled={!!busy}
      >
        {busy === 'refresh' ? 'Refreshing…' : 'Refresh'}
      </button>
      <button
        type="button"
        className="rounded-xl border border-transparent bg-[#FF4B2B] px-3 py-2 font-head text-xs font-semibold text-white transition hover:bg-[#ff6a4d] disabled:opacity-45"
        onClick={() => run('sync')}
        disabled={!!busy}
      >
        {busy === 'sync' ? 'Pulling from ELD…' : 'Sync ELD'}
      </button>
    </>
  )
}

function EldNotConnected() {
  const navigate = useNavigate()
  return (
    <section className="rounded-2xl border border-dashed border-border bg-card/60 px-6 py-12 text-center">
      <p className="font-head text-lg font-semibold text-ink">No ELD provider connected</p>
      <p className="mx-auto mt-2 max-w-lg text-sm text-muted">
        Everything on this page comes from your ELD provider. Connect Samsara, Motive, Rock ELD (via Terminal), or start the sandbox feed to see it here.
      </p>
      <button
        type="button"
        className="mt-5 rounded-xl bg-[#FF4B2B] px-4 py-2.5 font-head text-xs font-bold uppercase tracking-wide text-white transition hover:bg-[#ff6a4d]"
        onClick={() => navigate('/integrations')}
      >
        Open ELD Integrations
      </button>
    </section>
  )
}

function EldStatCard({ label, value, tone = 'text-ink', hint }) {
  return (
    <article className="rounded-2xl border border-border bg-card px-4 py-4 shadow-[0_8px_24px_rgba(0,0,0,0.12)]">
      <p className="font-head text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">{label}</p>
      <p className={`mt-2 font-head text-[28px] font-semibold tracking-[-0.03em] ${tone}`}>{value}</p>
      {hint && <p className="mt-0.5 text-[11px] text-muted">{hint}</p>}
    </article>
  )
}

function EldPanel({ title, subtitle, actions, children, className = '' }) {
  return (
    <section className={`overflow-hidden rounded-2xl border border-border bg-card shadow-[0_10px_30px_rgba(0,0,0,0.14)] ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 px-4 py-3">
        <div>
          <h2 className="font-head text-sm font-semibold text-ink">{title}</h2>
          {subtitle && <p className="text-xs text-muted">{subtitle}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-1.5">{actions}</div>}
      </div>
      {children}
    </section>
  )
}

function DutyPill({ status }) {
  const meta = dutyMeta(status)
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-dark/40 px-2 py-0.5 font-head text-[10px] font-bold uppercase tracking-wide" style={{ color: meta.color }}>
      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: meta.color }} />
      {meta.label}
    </span>
  )
}

function FilterChips({ options, value, onChange }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((option) => (
        <button
          type="button"
          key={option.id}
          className={`rounded-lg border px-2.5 py-1.5 font-head text-[11px] font-semibold transition ${
            value === option.id ? 'border-[#FF4B2B]/60 bg-[#FF4B2B]/15 text-ink' : 'border-border bg-dark/20 text-muted hover:text-ink'
          }`}
          onClick={() => onChange(option.id)}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

function HosClockBar({ label, remaining, limit }) {
  const ratio = remaining === null || remaining === undefined || !limit ? null : Math.max(0, Math.min(1, remaining / limit))
  const tone = ratio === null ? 'bg-white/20' : ratio === 0 ? 'bg-red-500' : ratio < 0.15 ? 'bg-accent-hot' : 'bg-green'
  return (
    <div className="min-w-[92px]">
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-head text-[9px] font-bold uppercase tracking-[0.12em] text-muted">{label}</span>
        <span className={`font-head text-[12px] font-semibold ${ratio === 0 ? 'text-red-300' : 'text-ink'}`}>{formatDurationMs(remaining)}</span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10">
        <div className={`h-full rounded-full ${tone}`} style={{ width: `${(ratio ?? 0) * 100}%` }} />
      </div>
    </div>
  )
}

function DutyStatusGraph({ logs, day }) {
  const dayStart = new Date(`${day}T00:00:00Z`).getTime()
  const dayEnd = dayStart + 24 * 3600 * 1000
  const now = Date.now()
  const width = 960
  const rowHeight = 34
  const top = 22
  const height = top + rowHeight * 4
  const toX = (ms) => ((ms - dayStart) / (dayEnd - dayStart)) * width
  const rowY = (status) => top + dutyMeta(status).row * rowHeight + rowHeight / 2

  const segments = (logs ?? [])
    .map((log) => {
      const start = Math.max(new Date(log.started_at).getTime(), dayStart)
      const end = Math.min(log.ended_at ? new Date(log.ended_at).getTime() : now, dayEnd, now)
      return end > start ? { status: log.status, start, end } : null
    })
    .filter(Boolean)
    .sort((a, b) => a.start - b.start)

  const totals = DUTY_GRAPH_ROWS.map((row) => segments
    .filter((segment) => DUTY_GRAPH_ROWS[dutyMeta(segment.status).row] === row)
    .reduce((sum, segment) => sum + (segment.end - segment.start), 0))

  const labelWidth = 40
  const totalsWidth = 72

  return (
    <div className="overflow-x-auto">
      <svg viewBox={`0 0 ${labelWidth + width + totalsWidth} ${height}`} className="h-auto w-full min-w-[720px]" role="img" aria-label="Record of duty status graph">
        {DUTY_GRAPH_ROWS.map((row, index) => (
          <g key={`label-${row}`}>
            <text x={0} y={top + index * rowHeight + rowHeight / 2 + 4} className="fill-white/55" fontSize="11" fontWeight="700">
              {dutyMeta(row).short}
            </text>
            <text x={labelWidth + width + totalsWidth} y={top + index * rowHeight + rowHeight / 2 + 4} fill="#e2e8f0" fontSize="12" fontWeight="600" textAnchor="end" className="fill-ink">
              {formatDurationMs(totals[index])}
            </text>
          </g>
        ))}
        <g transform={`translate(${labelWidth} 0)`}>
          {Array.from({ length: 25 }).map((_, hour) => (
            <g key={`h-${hour}`}>
              <line x1={toX(dayStart + hour * 3600000)} x2={toX(dayStart + hour * 3600000)} y1={top} y2={height} className="stroke-white/12" />
              {hour < 24 && (
                <text x={toX(dayStart + hour * 3600000) + 2} y={14} className="fill-white/45" fontSize="10">
                  {hour === 0 ? 'M' : hour === 12 ? 'N' : hour % 12}
                </text>
              )}
              {hour < 24 && [1, 2, 3].map((quarter) => (
                <line
                  key={`q-${hour}-${quarter}`}
                  x1={toX(dayStart + hour * 3600000 + quarter * 900000)}
                  x2={toX(dayStart + hour * 3600000 + quarter * 900000)}
                  y1={top}
                  y2={top + (quarter === 2 ? 10 : 6)}
                  className="stroke-white/20"
                />
              ))}
            </g>
          ))}
          {DUTY_GRAPH_ROWS.map((row, index) => (
            <rect key={row} x={0} y={top + index * rowHeight} width={width} height={rowHeight} className={`stroke-white/10 ${index % 2 ? 'fill-white/[0.025]' : 'fill-transparent'}`} />
          ))}
          {segments.map((segment, index) => {
            const previous = segments[index - 1]
            return (
              <g key={`${segment.start}-${index}`}>
                {previous && previous.end === segment.start && (
                  <line x1={toX(segment.start)} x2={toX(segment.start)} y1={rowY(previous.status)} y2={rowY(segment.status)} className="stroke-ink" strokeWidth="2" />
                )}
                <line x1={toX(segment.start)} x2={toX(segment.end)} y1={rowY(segment.status)} y2={rowY(segment.status)} stroke={dutyMeta(segment.status).color} strokeWidth="4" strokeLinecap="round" />
              </g>
            )
          })}
          {now > dayStart && now < dayEnd && (
            <line x1={toX(now)} x2={toX(now)} y1={top} y2={height} stroke="#FF4B2B" strokeDasharray="4 3" />
          )}
        </g>
      </svg>
    </div>
  )
}

function HoursOfServicePage({ token, handleLogout }) {
  const summary = useEldData(token, '/eld/summary', { refreshMs: 120000 })
  const clocks = useEldData(token, '/eld/hos/clocks', { refreshMs: 60000 })
  const [selectedDriver, setSelectedDriver] = useState('')
  const [day, setDay] = useState(() => new Date().toISOString().slice(0, 10))
  const [queryText, setQueryText] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const clockRows = useMemo(() => clocks.data ?? [], [clocks.data])
  const logs = useEldData(token, selectedDriver ? `/eld/hos/logs?driver=${encodeURIComponent(selectedDriver)}&day=${day}` : null)

  useEffect(() => {
    if (!selectedDriver && clockRows.length) setSelectedDriver(clockRows[0].external_id)
  }, [clockRows, selectedDriver])

  const days = useMemo(() => Array.from({ length: 8 }).map((_, index) => {
    const d = new Date(Date.now() - index * 86400000)
    return {
      id: d.toISOString().slice(0, 10),
      label: index === 0 ? 'Today' : d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }),
    }
  }), [])

  const filteredClocks = useMemo(() => {
    const q = queryText.trim().toLowerCase()
    return clockRows.filter((clock) => {
      const matchesStatus = statusFilter === 'all'
        || (statusFilter === 'violations' ? clock.violations.length > 0 : clock.current_status === statusFilter)
      const matchesText = !q || `${clock.driver_name} ${clock.truck_label ?? ''}`.toLowerCase().includes(q)
      return matchesStatus && matchesText
    })
  }, [clockRows, queryText, statusFilter])

  const selectedClock = clockRows.find((clock) => clock.external_id === selectedDriver)
  const info = summary.data
  const counts = info?.duty_counts ?? {}

  async function reloadAll() {
    await Promise.all([summary.reload(), clocks.reload(), logs.reload()])
  }

  return (
    <EldPageLayout
      eyebrow="FMCSA Compliance"
      title="Hours of Service"
      handleLogout={handleLogout}
      subtitle={info?.connected
        ? <span>{info.carrier_name || 'Carrier'}{info.usdot_number ? ` · USDOT ${info.usdot_number}` : ''} · Property-carrying, USA 70 hour / 8 day · Times shown in UTC</span>
        : 'Live duty status, drive time, and record of duty status logs pulled from your ELD.'}
      actions={<EldSyncActions token={token} lastSyncAt={info?.last_sync_at} onDone={reloadAll} />}
    >
      {info && !info.connected ? <EldNotConnected /> : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <EldStatCard label="Driving" value={counts.driving ?? 0} tone="text-green" />
            <EldStatCard label="On duty" value={(counts.on_duty ?? 0) + (counts.yard_move ?? 0)} tone="text-accent-hot" />
            <EldStatCard label="Sleeper berth" value={counts.sleeper_bed ?? 0} tone="text-[#a5b4fc]" />
            <EldStatCard label="Off duty" value={(counts.off_duty ?? 0) + (counts.personal_conveyance ?? 0)} />
            <EldStatCard label="HOS violations" value={info?.hos_violations ?? 0} tone={(info?.hos_violations ?? 0) > 0 ? 'text-red-400' : 'text-green'} hint={`${info?.drivers ?? 0} drivers on ELD`} />
          </div>

          <EldPanel
            title="Driver clocks"
            subtitle="Remaining time on the 11-hour drive, 14-hour shift, 70-hour cycle, and time until a 30-minute break. Counts down live between syncs."
            actions={
              <>
                <input
                  className="w-48 rounded-lg border border-border bg-dark/20 px-2.5 py-1.5 text-xs text-ink outline-none placeholder:text-muted focus:border-[#FF4B2B]"
                  placeholder="Search driver or truck…"
                  value={queryText}
                  onChange={(e) => setQueryText(e.target.value)}
                />
                <FilterChips
                  value={statusFilter}
                  onChange={setStatusFilter}
                  options={[
                    { id: 'all', label: 'All' },
                    { id: 'driving', label: 'Driving' },
                    { id: 'on_duty', label: 'On duty' },
                    { id: 'sleeper_bed', label: 'Sleeper' },
                    { id: 'off_duty', label: 'Off duty' },
                    { id: 'violations', label: 'Violations' },
                  ]}
                />
              </>
            }
          >
            {clocks.loading && !clocks.data ? (
              <p className="px-4 py-10 text-center text-sm text-muted">Loading driver clocks…</p>
            ) : clocks.error ? (
              <p className="px-4 py-10 text-center text-sm text-red-300">{clocks.error}</p>
            ) : filteredClocks.length === 0 ? (
              <p className="px-4 py-10 text-center text-sm text-muted">No drivers match this filter.</p>
            ) : (
              <div className="divide-y divide-border/50">
                {filteredClocks.map((clock) => {
                  const selected = clock.external_id === selectedDriver
                  return (
                    <button
                      type="button"
                      key={clock.external_id}
                      className={`grid w-full gap-3 px-4 py-3 text-left transition md:grid-cols-[minmax(180px,1.2fr)_150px_repeat(4,minmax(92px,1fr))] md:items-center ${selected ? 'bg-[#FF4B2B]/10' : 'hover:bg-white/[0.03]'}`}
                      onClick={() => setSelectedDriver(clock.external_id)}
                    >
                      <div className="min-w-0">
                        <p className="truncate font-head text-sm font-semibold text-ink">{clock.driver_name || 'Unknown driver'}</p>
                        <p className="truncate text-[11px] text-muted">{clock.truck_label ? `Truck ${clock.truck_label}` : 'No vehicle'} · {clock.eld_provider}</p>
                        {(clock.violations.length > 0 || clock.warnings.length > 0) && (
                          <div className="mt-1 flex flex-wrap gap-1">
                            {clock.violations.map((item) => (
                              <span key={item} className="rounded-md bg-red-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-red-300">{item}</span>
                            ))}
                            {clock.warnings.map((item) => (
                              <span key={item} className="rounded-md bg-accent-hot/15 px-1.5 py-0.5 text-[10px] font-semibold text-accent-hot">{item}</span>
                            ))}
                          </div>
                        )}
                      </div>
                      <div>
                        <DutyPill status={clock.current_status} />
                        <p className="mt-1 text-[11px] text-muted">for {formatDurationMs(clock.status_duration_ms)}</p>
                      </div>
                      <HosClockBar label="Drive" remaining={clock.drive_remaining_ms} limit={clock.limits?.drive} />
                      <HosClockBar label="Shift" remaining={clock.shift_remaining_ms} limit={clock.limits?.shift} />
                      <HosClockBar label="Cycle" remaining={clock.cycle_remaining_ms} limit={clock.limits?.cycle} />
                      <HosClockBar label="Break" remaining={clock.break_remaining_ms} limit={clock.limits?.break} />
                    </button>
                  )
                })}
              </div>
            )}
          </EldPanel>

          <EldPanel
            title={selectedClock ? `Record of duty status · ${selectedClock.driver_name}` : 'Record of duty status'}
            subtitle={selectedClock ? `${selectedClock.truck_label ? `Truck ${selectedClock.truck_label} · ` : ''}${selectedClock.cycle_rule || 'USA 70 hour / 8 day'} · Graph in UTC` : 'Select a driver above to view their daily log.'}
            actions={<FilterChips value={day} onChange={setDay} options={days} />}
          >
            <div className="p-4">
              {logs.loading && !logs.data ? (
                <p className="py-8 text-center text-sm text-muted">Loading duty log…</p>
              ) : logs.error ? (
                <p className="py-8 text-center text-sm text-red-300">{logs.error}</p>
              ) : (
                <DutyStatusGraph logs={logs.data?.logs} day={day} />
              )}
            </div>
            {(logs.data?.logs?.length ?? 0) > 0 && (
              <div className="overflow-x-auto border-t border-border/60">
                <table className="w-full min-w-[860px] text-left text-xs">
                  <thead className="bg-dark/30 font-head text-[10px] uppercase tracking-[0.12em] text-muted">
                    <tr>
                      <th className="px-4 py-2.5">Start (UTC)</th>
                      <th className="px-3 py-2.5">Status</th>
                      <th className="px-3 py-2.5">Duration</th>
                      <th className="px-3 py-2.5">Location</th>
                      <th className="px-3 py-2.5 text-right">Odometer (mi)</th>
                      <th className="px-3 py-2.5 text-right">Engine hrs</th>
                      <th className="px-3 py-2.5">Origin</th>
                      <th className="px-4 py-2.5">Remarks</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/40">
                    {logs.data.logs.map((log) => {
                      const end = log.ended_at ? new Date(log.ended_at).getTime() : Date.now()
                      return (
                        <tr key={log.id} className="text-ink">
                          <td className="whitespace-nowrap px-4 py-2.5 font-head font-semibold">{formatUtc(log.started_at)}</td>
                          <td className="px-3 py-2.5"><DutyPill status={log.status} /></td>
                          <td className="whitespace-nowrap px-3 py-2.5">{formatDurationMs(end - new Date(log.started_at).getTime())}{log.ended_at ? '' : ' · now'}</td>
                          <td className="px-3 py-2.5 text-muted">{log.location_name || (log.latitude ? `${log.latitude.toFixed(3)}, ${log.longitude.toFixed(3)}` : '—')}</td>
                          <td className="px-3 py-2.5 text-right">{formatNumber(log.odometer_mi, 1)}</td>
                          <td className="px-3 py-2.5 text-right">{formatNumber(log.engine_hours, 1)}</td>
                          <td className="px-3 py-2.5 capitalize text-muted">{log.origin || '—'}</td>
                          <td className="px-4 py-2.5 text-muted">{log.remarks || '—'}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </EldPanel>
        </>
      )}
    </EldPageLayout>
  )
}

function HealthMetric({ label, value, unit, tone = 'text-ink' }) {
  return (
    <div className="rounded-lg bg-dark/25 px-2.5 py-2">
      <p className="font-head text-[9px] font-bold uppercase tracking-[0.12em] text-muted">{label}</p>
      <p className={`mt-0.5 font-head text-[13px] font-semibold ${tone}`}>
        {value}{value !== '—' && unit ? <span className="ml-0.5 text-[10px] font-medium text-muted">{unit}</span> : null}
      </p>
    </div>
  )
}

function VehicleHealthPage({ token, handleLogout }) {
  const summary = useEldData(token, '/eld/summary', { refreshMs: 120000 })
  const vehicles = useEldData(token, '/eld/vehicles', { refreshMs: 120000 })
  const [faultFilter, setFaultFilter] = useState('open')
  const faults = useEldData(token, `/eld/faults?status=${faultFilter}`)
  const dvirs = useEldData(token, '/eld/dvirs?days=14')
  const [tab, setTab] = useState('faults')
  const [healthFilter, setHealthFilter] = useState('all')
  const info = summary.data
  const rows = (vehicles.data ?? []).filter((row) => healthFilter === 'all' || row.health === healthFilter)

  async function reloadAll() {
    await Promise.all([summary.reload(), vehicles.reload(), faults.reload(), dvirs.reload()])
  }

  const healthTone = { good: 'bg-green/15 text-green', attention: 'bg-accent-hot/15 text-accent-hot', critical: 'bg-red-500/15 text-red-300' }

  return (
    <EldPageLayout
      eyebrow="Engine & Diagnostics"
      title="Vehicle Health"
      handleLogout={handleLogout}
      subtitle="Odometer, engine hours, fuel, battery, and engine fault codes (DTCs) reported by each truck's ELD, plus driver vehicle inspection reports."
      actions={<EldSyncActions token={token} lastSyncAt={info?.last_sync_at} onDone={reloadAll} />}
    >
      {info && !info.connected ? <EldNotConnected /> : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <EldStatCard label="Vehicles reporting" value={info?.vehicles ?? 0} hint={`${info?.moving ?? 0} moving now`} />
            <EldStatCard label="Open fault codes" value={info?.faults_open ?? 0} tone={(info?.faults_open ?? 0) ? 'text-accent-hot' : 'text-green'} />
            <EldStatCard label="Critical faults" value={info?.faults_critical ?? 0} tone={(info?.faults_critical ?? 0) ? 'text-red-400' : 'text-green'} />
            <EldStatCard label="DVIR defects (14d)" value={info?.dvir_defects ?? 0} tone={(info?.dvir_defects ?? 0) ? 'text-accent-hot' : 'text-green'} />
          </div>

          <EldPanel
            title="Fleet diagnostics"
            subtitle="Latest engine snapshot per truck"
            actions={
              <FilterChips
                value={healthFilter}
                onChange={setHealthFilter}
                options={[
                  { id: 'all', label: 'All' },
                  { id: 'critical', label: 'Critical' },
                  { id: 'attention', label: 'Attention' },
                  { id: 'good', label: 'Good' },
                ]}
              />
            }
          >
            {vehicles.loading && !vehicles.data ? (
              <p className="px-4 py-10 text-center text-sm text-muted">Loading vehicle diagnostics…</p>
            ) : rows.length === 0 ? (
              <p className="px-4 py-10 text-center text-sm text-muted">No vehicles match this filter.</p>
            ) : (
              <div className="grid gap-3 p-4 md:grid-cols-2 2xl:grid-cols-3">
                {rows.map((vehicle) => {
                  const fuel = vehicle.fuel_level_pct
                  return (
                    <article key={vehicle.id} className="rounded-xl border border-border bg-dark/20 p-3.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate font-head text-[15px] font-semibold text-ink">{vehicle.truck_label || vehicle.external_id}</p>
                          <p className="truncate text-[11px] text-muted">{[vehicle.year, vehicle.make, vehicle.model].filter(Boolean).join(' ')}{vehicle.vin ? ` · VIN ${vehicle.vin}` : ''}</p>
                        </div>
                        <span className={`shrink-0 rounded-full px-2 py-0.5 font-head text-[10px] font-bold uppercase tracking-wide ${healthTone[vehicle.health]}`}>{vehicle.health}</span>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-muted">
                        {vehicle.duty_status && <DutyPill status={vehicle.duty_status} />}
                        {vehicle.driver_name && <span>{vehicle.driver_name}</span>}
                        <span className="capitalize">Engine {vehicle.engine_state || '—'}</span>
                      </div>
                      <p className="mt-2 truncate text-[11px] text-muted" title={vehicle.location_name || ''}>
                        {vehicle.location_name || (vehicle.latitude ? `${vehicle.latitude.toFixed(4)}, ${vehicle.longitude.toFixed(4)}` : 'No GPS fix')} · {formatUtc(vehicle.recorded_at)}
                      </p>
                      <div className="mt-3">
                        <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-muted">
                          <span>Fuel</span>
                          <span className={fuel !== null && fuel < 20 ? 'text-red-300' : 'text-ink'}>{formatNumber(fuel)}%</span>
                        </div>
                        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10">
                          <div className={`h-full rounded-full ${fuel !== null && fuel < 20 ? 'bg-red-500' : fuel !== null && fuel < 35 ? 'bg-accent-hot' : 'bg-green'}`} style={{ width: `${Math.max(0, Math.min(100, fuel ?? 0))}%` }} />
                        </div>
                      </div>
                      <div className="mt-3 grid grid-cols-3 gap-1.5">
                        <HealthMetric label="Odometer" value={formatNumber(vehicle.odometer_mi)} unit="mi" />
                        <HealthMetric label="Engine hrs" value={formatNumber(vehicle.engine_hours, 1)} unit="h" />
                        <HealthMetric label="Speed" value={formatNumber(vehicle.speed_mph)} unit="mph" />
                        <HealthMetric label="Battery" value={formatNumber(vehicle.battery_voltage, 1)} unit="V" tone={vehicle.battery_voltage !== null && vehicle.battery_voltage < 12.2 ? 'text-red-300' : 'text-ink'} />
                        <HealthMetric label="Coolant" value={formatNumber(vehicle.coolant_temp_f)} unit="°F" tone={vehicle.coolant_temp_f > 220 ? 'text-red-300' : 'text-ink'} />
                        <HealthMetric label="Oil" value={formatNumber(vehicle.oil_pressure_psi)} unit="psi" />
                        <HealthMetric label="DEF" value={formatNumber(vehicle.def_level_pct)} unit="%" tone={vehicle.def_level_pct !== null && vehicle.def_level_pct < 15 ? 'text-accent-hot' : 'text-ink'} />
                        <HealthMetric label="MPG" value={formatNumber(vehicle.mpg, 1)} />
                        <HealthMetric label="RPM" value={formatNumber(vehicle.engine_rpm)} />
                      </div>
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2.5 text-[11px]">
                        <span className={vehicle.open_faults ? (vehicle.critical_faults ? 'text-red-300' : 'text-accent-hot') : 'text-green'}>
                          {vehicle.open_faults ? `${vehicle.open_faults} active DTC${vehicle.open_faults > 1 ? 's' : ''}${vehicle.critical_faults ? ` · ${vehicle.critical_faults} critical` : ''}` : 'No active DTCs'}
                        </span>
                        <span className="text-muted">
                          DVIR {vehicle.last_dvir_status ? <strong className={vehicle.last_dvir_status === 'defects' ? 'text-accent-hot' : 'text-ink'}>{vehicle.last_dvir_status}</strong> : '—'}
                          {vehicle.last_dvir_at ? ` · ${formatRelative(vehicle.last_dvir_at)}` : ''}
                        </span>
                      </div>
                    </article>
                  )
                })}
              </div>
            )}
          </EldPanel>

          <EldPanel
            title={tab === 'faults' ? 'Engine fault codes (DTCs)' : 'Driver vehicle inspection reports'}
            subtitle={tab === 'faults' ? 'J1939 SPN/FMI and OBD-II codes reported by the ELD' : 'Pre-trip and post-trip inspections from the last 14 days'}
            actions={
              <>
                <FilterChips value={tab} onChange={setTab} options={[{ id: 'faults', label: 'Fault codes' }, { id: 'dvirs', label: 'DVIRs' }]} />
                {tab === 'faults' && (
                  <FilterChips value={faultFilter} onChange={setFaultFilter} options={[{ id: 'open', label: 'Active' }, { id: 'closed', label: 'Cleared' }, { id: 'all', label: 'All' }]} />
                )}
              </>
            }
          >
            {tab === 'faults' ? (
              (faults.data ?? []).length === 0 ? (
                <p className="px-4 py-10 text-center text-sm text-muted">{faults.loading ? 'Loading fault codes…' : 'No fault codes for this filter.'}</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[900px] text-left text-xs">
                    <thead className="bg-dark/30 font-head text-[10px] uppercase tracking-[0.12em] text-muted">
                      <tr>
                        <th className="px-4 py-2.5">Severity</th>
                        <th className="px-3 py-2.5">Truck</th>
                        <th className="px-3 py-2.5">Code</th>
                        <th className="px-3 py-2.5">Description</th>
                        <th className="px-3 py-2.5">MIL</th>
                        <th className="px-3 py-2.5">Status</th>
                        <th className="px-4 py-2.5">Observed</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/40">
                      {faults.data.map((fault) => (
                        <tr key={fault.id} className="text-ink">
                          <td className="px-4 py-2.5"><span className={`rounded-full border px-2 py-0.5 font-head text-[10px] font-bold uppercase ${SEVERITY_TONES[fault.severity] ?? SEVERITY_TONES.info}`}>{fault.severity}</span></td>
                          <td className="px-3 py-2.5 font-head font-semibold">{fault.truck_label || '—'}</td>
                          <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[11px]">{fault.code}{fault.protocol ? <span className="ml-1 text-muted">({fault.protocol})</span> : null}</td>
                          <td className="px-3 py-2.5 text-muted">{fault.description || '—'}</td>
                          <td className="px-3 py-2.5">{fault.mil_on === null ? '—' : fault.mil_on ? <span className="text-accent-hot">On</span> : 'Off'}</td>
                          <td className="px-3 py-2.5 capitalize">{fault.status}</td>
                          <td className="whitespace-nowrap px-4 py-2.5 text-muted">{formatUtc(fault.observed_at)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            ) : (dvirs.data ?? []).length === 0 ? (
              <p className="px-4 py-10 text-center text-sm text-muted">
                {dvirs.loading ? 'Loading inspections…' : 'No DVIRs in the last 14 days. Rock ELD via Terminal does not expose DVIRs; Samsara and Motive do.'}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[900px] text-left text-xs">
                  <thead className="bg-dark/30 font-head text-[10px] uppercase tracking-[0.12em] text-muted">
                    <tr>
                      <th className="px-4 py-2.5">Inspected (UTC)</th>
                      <th className="px-3 py-2.5">Truck</th>
                      <th className="px-3 py-2.5">Driver</th>
                      <th className="px-3 py-2.5">Type</th>
                      <th className="px-3 py-2.5">Result</th>
                      <th className="px-3 py-2.5">Defects</th>
                      <th className="px-3 py-2.5 text-right">Odometer</th>
                      <th className="px-4 py-2.5">Mechanic sign-off</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/40">
                    {dvirs.data.map((dvir) => (
                      <tr key={dvir.id} className="text-ink">
                        <td className="whitespace-nowrap px-4 py-2.5 font-head font-semibold">{formatUtc(dvir.inspected_at)}</td>
                        <td className="px-3 py-2.5">{dvir.truck_label || '—'}</td>
                        <td className="px-3 py-2.5">{dvir.driver_name || '—'}</td>
                        <td className="px-3 py-2.5">{dvir.inspection_type === 'pre_trip' ? 'Pre-trip' : 'Post-trip'}</td>
                        <td className="px-3 py-2.5">
                          <span className={`rounded-full px-2 py-0.5 font-head text-[10px] font-bold uppercase ${dvir.status === 'defects' ? 'bg-accent-hot/15 text-accent-hot' : dvir.status === 'corrected' ? 'bg-[#818cf8]/15 text-[#a5b4fc]' : 'bg-green/15 text-green'}`}>
                            {dvir.status === 'safe' ? 'Safe to operate' : dvir.status}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-muted">
                          {dvir.defects?.length ? dvir.defects.map((defect) => `${defect.component}: ${defect.note}`).join('; ') : 'None'}
                        </td>
                        <td className="px-3 py-2.5 text-right">{formatNumber(dvir.odometer_mi)}</td>
                        <td className="whitespace-nowrap px-4 py-2.5 text-muted">{dvir.mechanic_signed_at ? formatUtc(dvir.mechanic_signed_at) : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </EldPanel>
        </>
      )}
    </EldPageLayout>
  )
}

function SafetyPage({ token, handleLogout }) {
  const [days, setDays] = useState(30)
  const [typeFilter, setTypeFilter] = useState('all')
  const summary = useEldData(token, '/eld/summary', { refreshMs: 120000 })
  const safety = useEldData(token, `/eld/safety?days=${days}`)
  const geofence = useEldData(token, '/eld/geofence-events?days=7')
  const info = summary.data
  const data = safety.data
  const events = (data?.events ?? []).filter((event) => typeFilter === 'all' || event.event_type === typeFilter)
  const maxTypeCount = Math.max(1, ...Object.values(data?.by_type ?? {}))

  async function reloadAll() {
    await Promise.all([summary.reload(), safety.reload(), geofence.reload()])
  }

  const scoreTone = (score) => (score >= 85 ? 'text-green' : score >= 70 ? 'text-accent-hot' : 'text-red-400')

  return (
    <EldPageLayout
      eyebrow="Telematics & Safety"
      title="Safety"
      handleLogout={handleLogout}
      subtitle="Harsh braking, acceleration, cornering, and speeding events detected by the ELD, driver scorecards, and geofence activity."
      actions={<EldSyncActions token={token} lastSyncAt={info?.last_sync_at} onDone={reloadAll} />}
    >
      {info && !info.connected ? <EldNotConnected /> : (
        <>
          <div className="flex justify-end">
            <FilterChips value={days} onChange={setDays} options={[{ id: 7, label: 'Last 7 days' }, { id: 30, label: 'Last 30 days' }, { id: 90, label: 'Last 90 days' }]} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <EldStatCard label="Fleet safety score" value={data?.fleet_score ?? '—'} tone={data?.fleet_score ? scoreTone(data.fleet_score) : 'text-ink'} hint="100 = no events" />
            <EldStatCard label="Safety events" value={data?.total ?? 0} />
            <EldStatCard label="High severity" value={data?.by_severity?.high ?? 0} tone={(data?.by_severity?.high ?? 0) ? 'text-red-400' : 'text-green'} />
            <EldStatCard label="Avg over speed limit" value={data?.avg_over_limit_mph ? `+${data.avg_over_limit_mph}` : '—'} hint="mph on speeding events" tone="text-accent-hot" />
          </div>

          <div className="grid gap-5 xl:grid-cols-[380px_minmax(0,1fr)]">
            <EldPanel title="Events by type">
              <div className="space-y-3 p-4">
                {Object.keys(data?.by_type ?? {}).length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted">No safety events in this period.</p>
                ) : Object.entries(data.by_type).sort((a, b) => b[1] - a[1]).map(([type, count]) => (
                  <button type="button" key={type} className="block w-full text-left" onClick={() => setTypeFilter(typeFilter === type ? 'all' : type)}>
                    <div className="flex items-center justify-between text-xs">
                      <span className={`font-head font-semibold ${typeFilter === type ? 'text-[#FF4B2B]' : 'text-ink'}`}>{SAFETY_TYPE_LABELS[type] ?? type}</span>
                      <span className="text-muted">{count}</span>
                    </div>
                    <div className="mt-1 h-2 overflow-hidden rounded-full bg-white/10">
                      <div className="h-full rounded-full bg-[#FF4B2B]" style={{ width: `${(count / maxTypeCount) * 100}%` }} />
                    </div>
                  </button>
                ))}
              </div>
            </EldPanel>

            <EldPanel title="Driver scorecards" subtitle="Score drops with each event, weighted by severity">
              {(data?.scorecards ?? []).length === 0 ? (
                <p className="px-4 py-10 text-center text-sm text-muted">No drivers reporting yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[640px] text-left text-xs">
                    <thead className="bg-dark/30 font-head text-[10px] uppercase tracking-[0.12em] text-muted">
                      <tr>
                        <th className="px-4 py-2.5">Driver</th>
                        <th className="px-3 py-2.5">Score</th>
                        <th className="px-3 py-2.5 text-right">Events</th>
                        <th className="px-4 py-2.5">Breakdown</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/40">
                      {data.scorecards.map((card) => (
                        <tr key={card.driver_name} className="text-ink">
                          <td className="px-4 py-2.5 font-head font-semibold">{card.driver_name}</td>
                          <td className="px-3 py-2.5">
                            <div className="flex items-center gap-2">
                              <span className={`w-8 font-head text-sm font-semibold ${scoreTone(card.score)}`}>{card.score}</span>
                              <div className="h-1.5 w-24 overflow-hidden rounded-full bg-white/10">
                                <div className={`h-full rounded-full ${card.score >= 85 ? 'bg-green' : card.score >= 70 ? 'bg-accent-hot' : 'bg-red-500'}`} style={{ width: `${card.score}%` }} />
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-right">{card.events}</td>
                          <td className="px-4 py-2.5 text-muted">
                            {Object.entries(card.by_type ?? {}).map(([type, count]) => `${SAFETY_TYPE_LABELS[type] ?? type} ${count}`).join(' · ') || 'Clean'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </EldPanel>
          </div>

          <EldPanel
            title="Safety event log"
            subtitle={typeFilter === 'all' ? 'All event types' : `Filtered to ${SAFETY_TYPE_LABELS[typeFilter] ?? typeFilter}`}
            actions={typeFilter !== 'all' && (
              <button type="button" className="rounded-lg border border-border bg-dark/20 px-2.5 py-1.5 font-head text-[11px] font-semibold text-muted hover:text-ink" onClick={() => setTypeFilter('all')}>
                Clear filter
              </button>
            )}
          >
            {events.length === 0 ? (
              <p className="px-4 py-10 text-center text-sm text-muted">{safety.loading ? 'Loading events…' : 'No events for this filter.'}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[920px] text-left text-xs">
                  <thead className="bg-dark/30 font-head text-[10px] uppercase tracking-[0.12em] text-muted">
                    <tr>
                      <th className="px-4 py-2.5">Time (UTC)</th>
                      <th className="px-3 py-2.5">Event</th>
                      <th className="px-3 py-2.5">Severity</th>
                      <th className="px-3 py-2.5">Driver</th>
                      <th className="px-3 py-2.5">Truck</th>
                      <th className="px-3 py-2.5 text-right">Speed / limit</th>
                      <th className="px-3 py-2.5 text-right">G-force</th>
                      <th className="px-4 py-2.5">Location</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/40">
                    {events.map((event) => (
                      <tr key={event.id} className="text-ink">
                        <td className="whitespace-nowrap px-4 py-2.5 font-head font-semibold">{formatUtc(event.occurred_at)}</td>
                        <td className="px-3 py-2.5">{SAFETY_TYPE_LABELS[event.event_type] ?? event.event_type}</td>
                        <td className="px-3 py-2.5"><span className={`rounded-full border px-2 py-0.5 font-head text-[10px] font-bold uppercase ${SEVERITY_TONES[event.severity] ?? SEVERITY_TONES.info}`}>{event.severity || '—'}</span></td>
                        <td className="px-3 py-2.5">{event.driver_name || '—'}</td>
                        <td className="px-3 py-2.5">{event.truck_label || '—'}</td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-right">
                          {event.max_speed_mph ? `${formatNumber(event.max_speed_mph)} mph` : '—'}
                          {event.speed_limit_mph ? <span className="text-muted"> / {formatNumber(event.speed_limit_mph)}</span> : null}
                        </td>
                        <td className="px-3 py-2.5 text-right">{event.g_force ? `${formatNumber(event.g_force, 2)} g` : '—'}</td>
                        <td className="px-4 py-2.5 text-muted">{event.location_name || (event.latitude ? `${event.latitude.toFixed(3)}, ${event.longitude.toFixed(3)}` : '—')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </EldPanel>

          <EldPanel title="Geofence activity" subtitle="Arrivals and departures detected from ELD GPS positions over the last 7 days">
            {(geofence.data ?? []).length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-muted">No geofence crossings yet. Geofences you create for yards, shippers, and receivers are checked on every ELD sync.</p>
            ) : (
              <div className="divide-y divide-border/50">
                {geofence.data.map((item) => (
                  <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs">
                    <div className="flex items-center gap-2">
                      <span className={`rounded-full px-2 py-0.5 font-head text-[10px] font-bold uppercase ${item.event === 'enter' ? 'bg-green/15 text-green' : 'bg-white/10 text-muted'}`}>{item.event === 'enter' ? 'Arrived' : 'Departed'}</span>
                      <span className="font-head font-semibold text-ink">{item.truck_label || `Truck ${item.truck_id}`}</span>
                      <span className="text-muted">{item.geofence_name}</span>
                    </div>
                    <span className="text-muted">{formatUtc(item.occurred_at)}{item.dwell_minutes ? ` · dwell ${formatDurationMs(item.dwell_minutes * 60000)}` : ''}</span>
                  </div>
                ))}
              </div>
            )}
          </EldPanel>
        </>
      )}
    </EldPageLayout>
  )
}

function IftaMileagePage({ token, handleLogout }) {
  const [quarter, setQuarter] = useState('')
  const summary = useEldData(token, '/eld/summary', { refreshMs: 120000 })
  const ifta = useEldData(token, `/eld/ifta${quarter ? `?quarter=${quarter}` : ''}`)
  const info = summary.data
  const data = ifta.data
  const maxMiles = Math.max(1, ...(data?.jurisdictions ?? []).map((item) => item.miles))
  const topStates = (data?.jurisdictions ?? []).slice(0, 6).map((item) => item.jurisdiction)

  function exportCsv() {
    if (!data) return
    const lines = [['Jurisdiction', 'Miles', 'Percent', 'Taxable gallons', 'Purchased gallons', 'Net tax']]
    data.jurisdictions.forEach((item) => {
      lines.push([item.jurisdiction, item.miles, item.pct, item.taxable_gallons ?? '', item.purchased_gallons ?? '', item.net_tax ?? ''])
    })
    lines.push([])
    lines.push(['Truck', 'Total miles', ...topStates])
    data.vehicles.forEach((vehicle) => {
      lines.push([vehicle.truck_label, vehicle.total_miles, ...topStates.map((state) => vehicle.by_jurisdiction[state] ?? 0)])
    })
    const blob = new Blob([lines.map((line) => line.join(',')).join('\n')], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `ifta-mileage-${data.quarter}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  async function reloadAll() {
    await Promise.all([summary.reload(), ifta.reload()])
  }

  return (
    <EldPageLayout
      eyebrow="Fuel Tax Reporting"
      title="IFTA Mileage"
      handleLogout={handleLogout}
      subtitle="State-by-state miles calculated automatically from ELD GPS. Add fuel receipts under IFTA records to compute taxable gallons and net tax per jurisdiction."
      actions={
        <>
          <button
            type="button"
            className="rounded-xl border border-border bg-card px-3 py-2 font-head text-xs font-semibold text-ink transition hover:border-[#FF4B2B] disabled:opacity-45"
            onClick={exportCsv}
            disabled={!data?.jurisdictions?.length}
          >
            Export CSV
          </button>
          <EldSyncActions token={token} lastSyncAt={info?.last_sync_at} onDone={reloadAll} />
        </>
      }
    >
      {info && !info.connected ? <EldNotConnected /> : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <FilterChips
              value={data?.quarter ?? quarter}
              onChange={setQuarter}
              options={(data?.available_quarters ?? []).map((item) => ({ id: item, label: item.replace('-', ' ') }))}
            />
            {data && (
              <div className="flex flex-wrap gap-1.5 text-[11px] text-muted">
                {Object.entries(data.by_month).map(([month, miles]) => (
                  <span key={month} className="rounded-lg border border-border bg-dark/20 px-2.5 py-1.5">
                    {new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' })}: <strong className="text-ink">{formatNumber(miles)} mi</strong>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <EldStatCard label="Total miles" value={formatNumber(data?.total_miles)} hint={data?.quarter} />
            <EldStatCard label="Jurisdictions" value={data?.jurisdictions?.length ?? 0} />
            <EldStatCard label="Trucks reporting" value={data?.vehicles?.length ?? 0} />
            <EldStatCard label="Fleet MPG" value={data?.fleet_mpg ? formatNumber(data.fleet_mpg, 2) : '—'} hint={data?.total_gallons ? `${formatNumber(data.total_gallons)} gal purchased` : 'Needs fuel receipts'} />
          </div>

          <EldPanel title="Miles by jurisdiction" subtitle="Calculated by your ELD provider from GPS breadcrumbs">
            {(data?.jurisdictions ?? []).length === 0 ? (
              <p className="px-4 py-10 text-center text-sm text-muted">{ifta.loading ? 'Loading IFTA miles…' : 'No jurisdiction miles reported for this quarter yet.'}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-left text-xs">
                  <thead className="bg-dark/30 font-head text-[10px] uppercase tracking-[0.12em] text-muted">
                    <tr>
                      <th className="px-4 py-2.5">State</th>
                      <th className="px-3 py-2.5">Share</th>
                      <th className="px-3 py-2.5 text-right">Miles</th>
                      <th className="px-3 py-2.5 text-right">Taxable gal</th>
                      <th className="px-3 py-2.5 text-right">Purchased gal</th>
                      <th className="px-4 py-2.5 text-right">Net tax</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/40">
                    {data.jurisdictions.map((item) => (
                      <tr key={item.jurisdiction} className="text-ink">
                        <td className="px-4 py-2.5 font-head text-sm font-semibold">{item.jurisdiction}</td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-2">
                            <div className="h-2 w-40 overflow-hidden rounded-full bg-white/10">
                              <div className="h-full rounded-full bg-[#FF4B2B]" style={{ width: `${(item.miles / maxMiles) * 100}%` }} />
                            </div>
                            <span className="text-muted">{item.pct}%</span>
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-right font-head font-semibold">{formatNumber(item.miles, 1)}</td>
                        <td className="px-3 py-2.5 text-right">{formatNumber(item.taxable_gallons, 1)}</td>
                        <td className="px-3 py-2.5 text-right">{formatNumber(item.purchased_gallons, 1)}</td>
                        <td className={`px-4 py-2.5 text-right ${item.net_tax > 0 ? 'text-accent-hot' : item.net_tax < 0 ? 'text-green' : ''}`}>
                          {item.net_tax === null || item.net_tax === undefined ? '—' : `$${formatNumber(item.net_tax, 2)}`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </EldPanel>

          <EldPanel title="Miles by truck" subtitle="Per-vehicle split across the top jurisdictions this quarter">
            {(data?.vehicles ?? []).length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-muted">No vehicle mileage yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-left text-xs">
                  <thead className="bg-dark/30 font-head text-[10px] uppercase tracking-[0.12em] text-muted">
                    <tr>
                      <th className="px-4 py-2.5">Truck</th>
                      <th className="px-3 py-2.5 text-right">Total</th>
                      {topStates.map((state) => <th key={state} className="px-3 py-2.5 text-right">{state}</th>)}
                      <th className="px-4 py-2.5 text-right">Other</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/40">
                    {data.vehicles.map((vehicle) => {
                      const shown = topStates.reduce((sum, state) => sum + (vehicle.by_jurisdiction[state] ?? 0), 0)
                      return (
                        <tr key={vehicle.truck_id ?? vehicle.truck_label} className="text-ink">
                          <td className="px-4 py-2.5 font-head font-semibold">{vehicle.truck_label}</td>
                          <td className="px-3 py-2.5 text-right font-head font-semibold">{formatNumber(vehicle.total_miles)}</td>
                          {topStates.map((state) => (
                            <td key={state} className="px-3 py-2.5 text-right text-muted">{vehicle.by_jurisdiction[state] ? formatNumber(vehicle.by_jurisdiction[state]) : '—'}</td>
                          ))}
                          <td className="px-4 py-2.5 text-right text-muted">{formatNumber(Math.max(0, vehicle.total_miles - shown))}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </EldPanel>
        </>
      )}
    </EldPageLayout>
  )
}

function EldAlertsPage({ token, handleLogout }) {
  const summary = useEldData(token, '/eld/summary', { refreshMs: 60000 })
  const [category, setCategory] = useState('all')
  const info = summary.data
  const alerts = info?.alerts ?? []
  const filtered = alerts.filter((alert) => category === 'all' || alert.category === category)
  const categoryLabels = { hos: 'Hours of Service', fault: 'Engine faults', dvir: 'DVIR defects', safety: 'Safety', fuel: 'Fuel', battery: 'Battery' }
  const categories = Object.keys(categoryLabels).filter((key) => alerts.some((alert) => alert.category === key))

  return (
    <EldPageLayout
      eyebrow="Operations"
      title="Alerts"
      handleLogout={handleLogout}
      subtitle="HOS violations, critical fault codes, unresolved DVIR defects, severe driving events, and low fuel or battery — generated from ELD data."
      actions={<EldSyncActions token={token} lastSyncAt={info?.last_sync_at} onDone={summary.reload} />}
    >
      {info && !info.connected ? <EldNotConnected /> : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <EldStatCard label="Open alerts" value={alerts.length} />
            <EldStatCard label="Critical" value={alerts.filter((alert) => alert.severity === 'critical').length} tone="text-red-400" />
            <EldStatCard label="HOS violations" value={info?.hos_violations ?? 0} tone={(info?.hos_violations ?? 0) ? 'text-red-400' : 'text-green'} />
            <EldStatCard label="High-severity events (7d)" value={info?.safety_high_7d ?? 0} tone="text-accent-hot" />
          </div>
          <EldPanel
            title="Alert feed"
            subtitle="Critical items first, newest within each severity"
            actions={<FilterChips value={category} onChange={setCategory} options={[{ id: 'all', label: 'All' }, ...categories.map((key) => ({ id: key, label: categoryLabels[key] }))]} />}
          >
            {filtered.length === 0 ? (
              <p className="px-4 py-10 text-center text-sm text-muted">{summary.loading ? 'Loading alerts…' : 'No alerts. Your fleet is clear.'}</p>
            ) : (
              <div className="divide-y divide-border/50">
                {filtered.map((alert, index) => (
                  <div key={`${alert.category}-${index}`} className="flex flex-wrap items-start justify-between gap-3 px-4 py-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <span className={`mt-0.5 shrink-0 rounded-full border px-2 py-0.5 font-head text-[10px] font-bold uppercase ${SEVERITY_TONES[alert.severity] ?? SEVERITY_TONES.info}`}>{alert.severity}</span>
                      <div className="min-w-0">
                        <p className="font-head text-sm font-semibold text-ink">{alert.title}</p>
                        <p className="text-xs text-muted">{alert.detail || '—'}</p>
                      </div>
                    </div>
                    <div className="text-right text-[11px] text-muted">
                      <p className="font-head font-semibold text-ink">{alert.truck_label || '—'}</p>
                      <p>{categoryLabels[alert.category]} · {formatRelative(alert.at)}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </EldPanel>
        </>
      )}
    </EldPageLayout>
  )
}

function FeaturePlaceholderPage({ handleLogout, title, subtitle, language, setLanguage }) {
  const location = useLocation()
  const navigate = useNavigate()
  const [railCollapsed, setRailCollapsed] = useState(false)
  const railItems = STANDARD_RAIL_ITEMS

  return (
    <div className={`min-h-svh overflow-hidden bg-portal-deep text-ink grid md:grid-cols-[auto_minmax(0,1fr)]`}>
      <FleetPortalRail
        railCollapsed={railCollapsed}
        setRailCollapsed={setRailCollapsed}
        railItems={railItems}
        currentPath={location.pathname}
        navigate={navigate}
        handleLogout={handleLogout}
      />

      <section className="flex min-h-0 flex-col overflow-auto p-5 md:p-6 flex min-h-0 flex-col overflow-auto p-5 md:p-6">
        <header className="mb-5 flex flex-wrap items-center justify-between gap-4">
          <div className="[&_h1]:font-head [&_h1]:text-2xl [&_h1]:font-semibold [&_h1]:text-ink">
            <h1>{title}</h1>
            <p className="text-sm text-muted">{subtitle}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="rounded-full border border-border bg-card px-3 py-1.5 font-head text-xs font-semibold text-muted">{title} Center</button>
            <span className="ml-1 font-head text-xs font-semibold text-ink">Fleet Team</span>
          </div>
        </header>

        <div className="rounded-xl border border-border bg-card p-5">
          <div className="mb-3 flex items-center justify-between [&_h3]:font-head [&_h3]:text-sm [&_h3]:font-semibold">
            <h3>{title} Dashboard</h3>
            <span>Standalone page</span>
          </div>
          <p className="text-sm text-green">This is the dedicated {title.toLowerCase()} page. You are no longer redirected to a different section.</p>
        </div>
      </section>
    </div>
  )
}

function RoutePlannerDashboard({ handleLogout, defaultPlannerOpen = true, fleetVehicles = null }) {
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
  const [theme, setTheme] = useTheme()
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

  function createPlannerMapLayer(isLight) {
    return isLight
      ? L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap contributors', subdomains: 'abc' })
      : L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}', { maxZoom: 16, attribution: 'Tiles &copy; Esri' })
  }

  useEffect(() => {
    if (!plannerMapElRef.current || plannerMapRef.current) return undefined
    const map = L.map(plannerMapElRef.current, { zoomControl: false, worldCopyJump: true, minZoom: 2 }).setView([USA_CENTER.lat, USA_CENTER.lng], USA_DEFAULT_ZOOM)
    plannerMapLayerRef.current = createPlannerMapLayer(lightTheme).addTo(map)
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
    plannerMapLayerRef.current = createPlannerMapLayer(lightTheme).addTo(map)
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
        icon: L.divIcon({
          className: 'planner-vehicle-marker-wrap',
          html: `<span class="planner-vehicle-marker${selected ? ' selected' : ''}${vehicle.speed === 0 ? ' stopped' : ''}" style="--vehicle-heading:${vehicle.heading}deg"><i></i></span>`,
          iconSize: [30, 30],
          iconAnchor: [15, 15],
        }),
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
      <aside className="flex flex-col items-center gap-3 border-r border-border bg-[#0a101b] py-4">
        <button className="grid h-11 w-11 place-items-center rounded-xl border border-border bg-white/5 text-[#FF4B2B]" type="button" aria-label="Home" onClick={() => navigate('/')}><LogoIcon className="h-7 w-7 text-[#FF4B2B]" /></button>
        <div className="flex flex-1 flex-col gap-2">
          {STANDARD_RAIL_ITEMS.slice(0, 9).map((item) => (
            <button type="button" key={item.key} className={`grid h-10 w-10 place-items-center rounded-lg transition hover:bg-white/5 ${isRailRouteActive(location.pathname, item.to) ? 'bg-accent/15 text-accent' : 'text-muted hover:text-ink'}`} aria-label={item.title} title={item.title} onClick={() => item.to && navigate(item.to)}><RailItemIcon itemKey={item.key} /></button>
          ))}
        </div>
        <div className="mt-auto flex flex-col gap-2">
          <button type="button" className="grid h-10 w-10 place-items-center rounded-lg text-muted transition hover:bg-white/5 hover:text-ink" aria-label={lightTheme ? 'Use dark mode' : 'Use light mode'} title={lightTheme ? 'Use dark mode' : 'Use light mode'} onClick={toggleTheme}><PlannerThemeIcon light={lightTheme} /></button>
          <button type="button" className="grid h-10 w-10 place-items-center rounded-lg text-muted transition hover:bg-white/5 hover:text-ink" aria-label="Compliance" title="Compliance" onClick={() => navigate('/compliance')}><RailItemIcon itemKey="support" /></button>
          <button type="button" className="grid h-10 w-10 place-items-center rounded-lg text-muted transition hover:bg-white/5 hover:text-ink" aria-label="Logout" title="Logout" onClick={handleLogout}><RailItemIcon itemKey="logout" /></button>
        </div>
      </aside>
      <main className="relative min-h-[50vh] md:min-h-0">
        <div ref={plannerMapElRef} className="absolute inset-0 h-full w-full" />
        {selectedDemoVehicle && (
          <article className="absolute left-4 top-4 z-10 w-64 space-y-1 rounded-xl border border-border bg-card/95 p-3 text-xs text-muted shadow-float" aria-live="polite">
            <button type="button" className="absolute right-2 top-2" aria-label="Close vehicle details" onClick={() => setSelectedDemoVehicleId(null)}>&times;</button>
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
        {!routeReady && <button type="button" className="absolute bottom-4 left-1/2 z-10 -translate-x-1/2 rounded-full border border-border bg-card/95 px-4 py-2 font-head text-xs font-semibold shadow-float" onClick={() => navigate('/signup')}>Sign up to start using now</button>}
        {routeReady && <div className="absolute bottom-4 left-1/2 z-10 -translate-x-1/2 rounded-xl border border-green/30 bg-green/10 px-4 py-2 text-sm text-green">Route ready: {origin} to {destination}</div>}

        {!plannerOpen ? (
          <button
            type="button"
            className="fixed right-4 top-4 z-[9999] flex items-center gap-2.5 rounded-xl border-2 border-[#FF4B2B] bg-[#FF4B2B] px-4 py-3 font-head text-sm font-bold uppercase tracking-wide text-white shadow-[0_12px_40px_rgba(255,75,43,0.55)] transition hover:bg-[#ff6a4d]"
            aria-label="Open route planner"
            onClick={() => setPlannerOpen(true)}
          >
            <PlannerPanelIcon open={false} />
            <span>Route Planner</span>
          </button>
        ) : (
          <section
            className="fixed right-4 top-4 z-[9999] flex max-h-[min(760px,calc(100svh-2rem))] w-[min(400px,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-2xl border-2 border-[#FF4B2B] bg-[#0f1727] shadow-[0_18px_50px_rgba(0,0,0,0.65)]"
            aria-label="Route planner"
          >
            <header className="flex shrink-0 items-center gap-2 border-b border-[#FF4B2B]/40 bg-[#FF4B2B]/20 px-3 py-3">
              <AtondaWordmark className="min-w-0 flex-1 text-[17px]" textClass="text-white" />
              <strong className="shrink-0 rounded-md bg-[#FF4B2B] px-2.5 py-1 font-head text-[11px] font-bold uppercase tracking-wide text-white">Route Planner</strong>
              <button type="button" className="grid h-8 w-8 shrink-0 place-items-center rounded-md border border-white/20 bg-white/10 text-white transition hover:bg-white/20" aria-label={lightTheme ? 'Use dark mode' : 'Use light mode'} title={lightTheme ? 'Use dark mode' : 'Use light mode'} onClick={toggleTheme}><PlannerThemeIcon light={lightTheme} /></button>
              <button type="button" className="grid h-8 w-8 shrink-0 place-items-center rounded-md border border-white/20 bg-white/10 text-white transition hover:bg-white/20" aria-label="Collapse route planner" title="Collapse route planner" onClick={() => setPlannerOpen(false)}><PlannerPanelIcon open /></button>
            </header>
            <div className="flex-1 space-y-3 overflow-y-auto p-3 text-[#f5f5f2] [&_input]:w-full [&_input]:rounded-md [&_input]:border [&_input]:border-white/15 [&_input]:bg-[#17171a] [&_input]:px-3 [&_input]:py-2 [&_input]:text-sm [&_input]:text-[#f5f5f2] [&_input]:outline-none focus:[&_input]:border-[#FF4B2B] [&_select]:w-full [&_select]:rounded-md [&_select]:border [&_select]:border-white/15 [&_select]:bg-[#17171a] [&_select]:px-3 [&_select]:py-2 [&_select]:text-sm [&_select]:text-[#f5f5f2] [&_button]:rounded-md [&_button]:border [&_button]:border-white/15 [&_button]:bg-[#17171a] [&_button]:px-3 [&_button]:py-2 [&_button]:text-xs [&_button]:text-[#f5f5f2] [&_label]:text-white/60">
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
              <div className="flex items-center justify-between"><label className="font-head text-[11px] font-semibold uppercase tracking-wider" htmlFor="planner-destination">Destinations</label><button type="button" onClick={() => setDestination((value) => value ? `${value}; ` : value)}>+ Add Stop</button></div>
              <div><input id="planner-destination" value={destination} onChange={(event) => { setDestination(event.target.value); setRouteReady(false) }} placeholder="Search destination..." /></div>
              <label className="font-head text-[11px] font-semibold uppercase tracking-wider" htmlFor="planner-departure">Departure</label>
              <div className="flex gap-2"><input id="planner-departure" type="datetime-local" value={departure} onChange={(event) => setDeparture(event.target.value)} /><button type="button" onClick={() => setDeparture(new Date().toISOString().slice(0, 16))}>Now</button></div>
              <label className="font-head text-[11px] font-semibold uppercase tracking-wider" htmlFor="planner-profile">Optimization profile</label>
              <div><select id="planner-profile" value={routeProfile} onChange={(event) => setRouteProfile(event.target.value)}><option>Balanced</option><option>Lowest cost</option><option>Fastest arrival</option><option>Lowest emissions</option></select></div>
              <button type="button" onClick={() => setMoreOptions((visible) => !visible)}>⚙ {moreOptions ? 'Hide Options' : 'More Options'}</button>
              {moreOptions && <div className="space-y-2 rounded-lg border border-white/10 bg-black/30 p-3 text-xs text-white/80"><label className="flex items-center gap-2"><input type="checkbox" defaultChecked /> Prefer commercial routes</label><label className="flex items-center gap-2"><input type="checkbox" /> Avoid tolls</label></div>}
              <div className="rounded-xl border border-white/10 bg-[#17171a] p-3 text-sm"><span className="text-white/55">Estimated trip</span><strong className="mt-1 block font-head text-white">{routeProfile === 'Fastest arrival' ? '6h 18m' : routeProfile === 'Lowest cost' ? '$184.60' : '482 mi'}</strong><small className="text-white/45">{routeProfile} routing is ready when locations are added.</small></div>
              <button type="button" className="!border-0 !bg-[#FF4B2B] !py-3 font-head text-sm font-bold uppercase tracking-wide !text-white transition hover:!bg-[#ff6a4d]" disabled={!origin.trim() || !destination.trim()} onClick={optimizeRoute}>Optimize Route</button>
            </div>
          </section>
        )}
      </main>
    </div>
  )
}

function Portal({
  token, resources, fleetCount,
  refreshAllResources, handleLogout, fetchResource, isDemoSession, language, setLanguage, managerMode = false,
}) {
  const location = useLocation()
  const navigate = useNavigate()
  const [railCollapsed, setRailCollapsed] = useState(false)
  const [managerPanelOpen, setManagerPanelOpen] = useState(true)
  const [weatherOpen, setWeatherOpen] = useState(true)
  const [mapError, setMapError] = useState('')
  const [search, setSearch] = useState('')
  const [tick, setTick] = useState(0)
  const [selectedTruckId, setSelectedTruckId] = useState(null)
  const [geofenceEnabled, setGeofenceEnabled] = useState(true)
  const [geofenceRadiusKm, setGeofenceRadiusKm] = useState(25)

  const [weatherDetails, setWeatherDetails] = useState(null)
  const [weatherLoading, setWeatherLoading] = useState(false)
  const [weatherError, setWeatherError] = useState('')
  const [currentTime, setCurrentTime] = useState(() => new Date())
  const [truckTimezone, setTruckTimezone] = useState('UTC')

  const mapElRef = useRef(null)
  const mapRef = useRef(null)
  const markersRef = useRef([])
  const geofenceRef = useRef(null)
  const mapViewportInitializedRef = useRef(false)
  const lastMapSelectionRef = useRef(null)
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
    () => trucks.filter((truck) => truck.is_active !== false && Number.isFinite(Number(truck.latitude)) && Number.isFinite(Number(truck.longitude))),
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

  const railItems = STANDARD_RAIL_ITEMS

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
  }, [selectedTruckId])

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
          speedKph: Math.round((stat.speed_mph ?? 0) * 1.60934),
          statusLabel: [duty, stat.location_name].filter(Boolean).join(' · ') || 'Reporting',
        }
      }
      const speedKph = 62 + ((Number(truck.id ?? index) * 7 + tick * 3) % 26)
      return {
        ...truck,
        location,
        speedKph,
        statusLabel: truck.status === 'on_trip' ? 'On route' : truck.status,
      }
    })
  }, [localTrucks, tick, eldStatByTruckId])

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
      speed: Math.round(truck.speedKph * 0.621371),
      fuel: Math.round(truck.eld?.fuel_level_pct ?? 0),
      lat: truck.location.lat,
      lng: truck.location.lng,
      heading: truck.eld?.heading ?? 0,
    }))
  }, [useDemoFleetView, liveTrucks, driverByTruckId])

  const filteredTrucks = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return liveTrucks
    return liveTrucks.filter((truck) => {
      const text = `${truck.license_plate} ${truck.make} ${truck.model} ${truck.statusLabel}`.toLowerCase()
      return text.includes(q)
    })
  }, [liveTrucks, search])

  useEffect(() => {
    if (!mapElRef.current || mapRef.current) return

    try {
      const map = L.map(mapElRef.current, {
        zoomControl: true,
        attributionControl: true,
        worldCopyJump: true,
        minZoom: 2,
      }).setView([NEW_JERSEY_CENTER.lat, NEW_JERSEY_CENTER.lng], NEW_JERSEY_DEFAULT_ZOOM)

      const layerCandidates = [
        {
          url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
          options: { maxZoom: 19, attribution: '&copy; OpenStreetMap contributors' },
        },
        {
          url: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
          options: { maxZoom: 19, attribution: '&copy; OpenStreetMap contributors &copy; CARTO' },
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
      createUsStatesLayer(false).addTo(map)
      window.setTimeout(() => map.invalidateSize(), 0)

      mapRef.current = map
      setMapError('')
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to initialize map'
      setMapError(msg)
    }

    return () => {
      if (mapRef.current) {
        mapRef.current.remove()
        mapRef.current = null
      }
      mapViewportInitializedRef.current = false
      lastMapSelectionRef.current = null
    }
  }, [token])

  useEffect(() => {
    if (!managerMode || !mapRef.current) return undefined
    const resizeMap = window.setTimeout(() => mapRef.current?.invalidateSize({ pan: false }), 280)
    return () => window.clearTimeout(resizeMap)
  }, [managerMode, managerPanelOpen, railCollapsed])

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

    markersRef.current.forEach((marker) => marker.remove())
    markersRef.current = []
    if (geofenceRef.current) {
      geofenceRef.current.remove()
      geofenceRef.current = null
    }

    if (mapTrucks.length === 0) {
      mapRef.current.setView([NEW_JERSEY_CENTER.lat, NEW_JERSEY_CENTER.lng], NEW_JERSEY_DEFAULT_ZOOM)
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

    mapTrucks.forEach((truck) => {
      const isSelected = selectedTruckId === truck.id
      const marker = L.circleMarker([truck.location.lat, truck.location.lng], {
        radius: isSelected ? 9 : 7,
        color: '#0f1628',
        weight: 2,
        fillColor: isSelected ? '#f7dc04' : truck.eld?.duty_status ? dutyMeta(truck.eld.duty_status).color : '#2e74ff',
        fillOpacity: 1,
      })

      marker.addTo(mapRef.current)
      marker.bindTooltip(`${truck.license_plate} · ${truck.make} ${truck.model}${truck.eld ? `<br>${truck.statusLabel} · ${truck.speedKph} km/h` : ''}`, {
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
      if (mapTrucks.length === 1) {
        mapRef.current.setView([mapTrucks[0].location.lat, mapTrucks[0].location.lng], 10)
      } else {
        mapRef.current.fitBounds(bounds, { padding: [40, 40], maxZoom: 10 })
      }
      mapViewportInitializedRef.current = true
    }
    lastMapSelectionRef.current = selectedTruckId
  }, [geofenceEnabled, geofenceRadiusKm, mapTrucks, selectedGeofenceCenter, selectedGeofenceInside, selectedTruck, selectedTruckId])

  useEffect(() => {
    let mounted = true
    async function loadWeather() {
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
          setWeatherError('Weather refresh failed; showing last update')
        }
      } finally {
        if (mounted) setWeatherLoading(false)
      }
    }
    loadWeather()
    return () => { mounted = false }
  }, [selectedTruckId, selectedTruck?.location?.lat, selectedTruck?.location?.lng])

  function focusTruck(truckId) {
    setSelectedTruckId(truckId)
    const target = filteredTrucks.find((t) => t.id === truckId)
    if (!target || !mapRef.current) return
    mapRef.current.setView([target.location.lat, target.location.lng], 10, { animate: true })
  }


  useEffect(() => {
    if (filteredTrucks.length === 0) {
      setSelectedTruckId(null)
      return
    }
    if (!filteredTrucks.some((truck) => truck.id === selectedTruckId)) {
      setSelectedTruckId(filteredTrucks[0].id)
    }
  }, [filteredTrucks, selectedTruckId])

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
  const cameraFeeds = selectedTruck
    ? [
      { id: 'driver', label: 'Driver Cam', detail: currentDriver?.full_name ?? 'Unassigned driver', image: 'https://images.unsplash.com/photo-1471478331149-c72f17e33c73?auto=format&fit=crop&w=900&q=60' },
      { id: 'cargo', label: 'Cargo Cam', detail: `${selectedTruck.make} ${selectedTruck.model}`, image: 'https://images.unsplash.com/photo-1556122071-e404cb6f31d3?auto=format&fit=crop&w=900&q=60' },
    ]
    : []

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

  if (!managerMode) {
    return <RoutePlannerDashboard handleLogout={handleLogout} defaultPlannerOpen fleetVehicles={plannerFleet} />
  }

  return (
    <div className={`h-[100vh] h-svh max-h-[100vh] overflow-hidden bg-portal-deep text-ink grid ${
      managerPanelOpen
        ? 'grid-cols-[auto_400px_minmax(0,1fr)]'
        : 'grid-cols-[auto_minmax(0,1fr)]'
    }`}>
      <FleetPortalRail
        railCollapsed={railCollapsed}
        setRailCollapsed={setRailCollapsed}
        railItems={railItems}
        currentPath={location.pathname}
        navigate={navigate}
        handleLogout={handleLogout}
      />

      {managerPanelOpen ? (
      <section className="relative flex h-full min-h-0 w-[400px] min-w-[400px] max-w-[400px] shrink-0 flex-col overflow-hidden border-r border-border bg-[linear-gradient(180deg,#121826_0%,#0d1320_100%)]">
        <header className="shrink-0 space-y-4 border-b border-border/80 bg-[#121826] px-4 py-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-head text-[10px] font-bold uppercase tracking-[0.16em] text-[#FF4B2B]">Fleet Manager</p>
              <h1 className="mt-1 font-head text-[22px] font-semibold tracking-[-0.03em] text-ink">
                {selectedTruck ? selectedTruck.license_plate : 'Select a unit'}
              </h1>
              <p className="mt-1 text-xs text-muted">
                {selectedTruck ? `${selectedTruck.make} ${selectedTruck.model}` : 'Focused unit monitoring'}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <span className={`rounded-full px-2.5 py-1 font-head text-[10px] font-bold uppercase tracking-wide ${selectedTruck && selectedTruck.speedKph > 0 ? 'bg-green/15 text-green' : 'bg-white/10 text-muted'}`}>
                {selectedTruck && selectedTruck.speedKph > 0 ? 'In motion' : 'Idle'}
              </span>
              <button
                type="button"
                className="grid h-8 w-8 place-items-center rounded-md border border-border bg-card text-ink transition hover:border-[#FF4B2B]"
                aria-label="Collapse fleet manager"
                title="Collapse fleet manager"
                onClick={() => setManagerPanelOpen(false)}
              >
                <PlannerPanelIcon open />
              </button>
            </div>
          </div>

          {filteredTrucks.length > 0 && (
            <label className="block space-y-1.5" htmlFor="fleet-manager-unit">
              <span className="font-head text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">Managed fleet unit</span>
              <select
                id="fleet-manager-unit"
                className="w-full rounded-xl border border-border bg-card px-3 py-2.5 text-sm text-ink outline-none transition focus:border-[#FF4B2B]"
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

          <div className="grid grid-cols-3 gap-1 rounded-xl border border-border bg-card/60 p-1">
            <button type="button" className="rounded-lg bg-[#FF4B2B]/18 px-2 py-2 font-head text-[11px] font-semibold text-[#FF4B2B]" onClick={() => navigate('/fleet-manager')}>Live</button>
            <button type="button" className="rounded-lg px-2 py-2 font-head text-[11px] font-semibold text-muted transition hover:bg-white/5 hover:text-ink" onClick={() => navigate('/history')}>History</button>
            <button type="button" className="rounded-lg px-2 py-2 font-head text-[11px] font-semibold text-muted transition hover:bg-white/5 hover:text-ink" onClick={() => navigate('/drivers')}>Profile</button>
          </div>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">
          <div className="flex flex-col gap-4 pb-6">
          {selectedTruck ? (
            <>
              <article className="overflow-hidden rounded-2xl border border-border bg-card shadow-[0_10px_30px_rgba(0,0,0,0.18)]">
                <div className="flex items-center justify-between border-b border-border/70 px-4 py-3">
                  <h3 className="font-head text-sm font-semibold text-ink">Live status</h3>
                  <span className="font-head text-[10px] font-bold uppercase tracking-wider text-muted">Now · {truckLocalTime}</span>
                </div>
                <div className="space-y-4 p-4">
                  <div>
                    <p className="font-head text-[28px] font-semibold tracking-[-0.03em] text-ink">{speedMph} <span className="text-base text-muted">mph</span></p>
                    <p className="mt-1 text-sm text-body">In motion for {movingMinutes}m</p>
                    <p className="mt-1 text-xs text-muted">{selectedTruck.location.lat.toFixed(4)}, {selectedTruck.location.lng.toFixed(4)} · New Jersey</p>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-xl border border-border/70 bg-dark/25 px-3 py-2.5">
                      <p className="font-head text-[10px] font-semibold uppercase tracking-wider text-muted">Height</p>
                      <p className="mt-1 font-head text-sm font-semibold text-ink">{metersToFeet(selectedTruckHeightM).toFixed(1)} ft</p>
                    </div>
                    <div className="rounded-xl border border-border/70 bg-dark/25 px-3 py-2.5">
                      <p className="font-head text-[10px] font-semibold uppercase tracking-wider text-muted">Length</p>
                      <p className="mt-1 font-head text-sm font-semibold text-ink">{metersToFeet(selectedTruckLengthM).toFixed(1)} ft</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 rounded-xl border border-border/70 bg-dark/25 px-3 py-3">
                    <span className="grid h-10 w-10 place-items-center rounded-full bg-[#FF4B2B]/15 font-head text-sm font-bold text-[#FF4B2B]">
                      {(currentDriver?.full_name ?? 'U').slice(0, 1)}
                    </span>
                    <div className="min-w-0">
                      <p className="font-head text-[10px] font-semibold uppercase tracking-wider text-muted">Current driver</p>
                      <p className="truncate font-head text-sm font-semibold text-ink">{currentDriver?.full_name ?? 'Unassigned'}</p>
                    </div>
                  </div>

                  <div className="rounded-xl border border-border/70 bg-dark/25 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-head text-[10px] font-semibold uppercase tracking-wider text-muted">Geofence</p>
                      <span className={`rounded-full px-2 py-0.5 font-head text-[10px] font-bold uppercase tracking-wide ${selectedGeofenceInside ? 'bg-green/15 text-green' : 'bg-accent-hot/15 text-accent-hot'}`}>
                        {selectedGeofenceInside ? 'Inside zone' : 'Outside zone'}
                      </span>
                    </div>
                    <div className="mt-3 flex flex-wrap items-end gap-2">
                      <label className="min-w-[110px] flex-1 space-y-1 text-xs text-muted">
                        <span>Radius (km)</span>
                        <input
                          className="w-full rounded-lg border border-border bg-card px-2.5 py-2 text-sm text-ink outline-none focus:border-[#FF4B2B]"
                          type="number"
                          min="1"
                          max="500"
                          value={geofenceRadiusKm}
                          onChange={(e) => setGeofenceRadiusKm(Math.max(1, Number(e.target.value) || 1))}
                        />
                      </label>
                      <button
                        type="button"
                        className="rounded-lg border border-border bg-card px-3 py-2 font-head text-xs font-semibold text-ink transition hover:border-[#FF4B2B]"
                        onClick={() => setGeofenceEnabled((enabled) => !enabled)}
                      >
                        {geofenceEnabled ? 'Hide fence' : 'Show fence'}
                      </button>
                    </div>
                    <p className="mt-2 text-xs text-muted">{selectedGeofenceDistance.toFixed(1)} km from zone center</p>
                  </div>
                </div>
              </article>

              <article className="overflow-hidden rounded-2xl border border-border bg-card">
                <div className="flex items-center justify-between border-b border-border/70 px-4 py-3">
                  <h3 className="font-head text-sm font-semibold text-ink">Suggested routes</h3>
                  <span className="rounded-full bg-green/10 px-2 py-0.5 font-head text-[10px] font-bold uppercase tracking-wide text-green">Clearance checked</span>
                </div>
                <div className="space-y-2 p-3">
                  {routeRecommendations.map((route) => (
                    <div
                      key={route.name}
                      className={`rounded-xl border px-3 py-3 ${route.safe ? 'border-green/25 bg-green/[0.04]' : 'border-accent-hot/25 bg-accent-hot/[0.04]'}`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-head text-sm font-semibold text-ink">{route.name}</p>
                          <p className="mt-1 text-xs leading-relaxed text-muted">{route.detail}</p>
                          <p className="mt-2 text-[11px] text-body">
                            Bridge {metersToFeet(route.clearanceM).toFixed(1)} ft · Max length {metersToFeet(route.maxLengthM).toFixed(1)} ft · {route.distanceKm} km
                          </p>
                        </div>
                        <span className={`shrink-0 rounded-full px-2 py-0.5 font-head text-[10px] font-bold uppercase tracking-wide ${route.safe ? 'bg-green/15 text-green' : 'bg-accent-hot/15 text-accent-hot'}`}>
                          {route.safe ? 'Recommended' : 'Avoid'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </article>

              <article className="overflow-hidden rounded-2xl border border-border bg-card">
                <div className="flex items-start justify-between gap-3 border-b border-border/70 px-4 py-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="grid h-7 w-7 place-items-center rounded-lg bg-[#FF4B2B]/15 text-[#FF4B2B]"><AiCapabilityIcon type="ai" /></span>
                      <h3 className="font-head text-sm font-semibold text-ink">AI fleet insights</h3>
                    </div>
                    <p className="mt-1 text-[11px] text-muted">Actionable signals from synced ELD data</p>
                  </div>
                  <span className="shrink-0 rounded-full border border-border bg-dark/30 px-2 py-1 font-head text-[9px] font-bold uppercase tracking-wide text-muted">ELD</span>
                </div>
                <div className="space-y-2.5 p-3">
                  {eldStatsError ? (
                    <p className="rounded-xl border border-accent-hot/30 bg-accent-hot/10 px-3 py-2.5 text-xs text-accent-hot" role="alert">
                      ELD insights unavailable: {eldStatsError}
                    </p>
                  ) : eldInsights.length > 0 ? (
                    eldInsights.map((insight) => (
                      <div
                        key={insight.title}
                        className={`rounded-xl border px-3 py-2.5 ${
                          insight.severity === 'critical'
                            ? 'border-red-400/35 bg-red-500/[0.07]'
                            : insight.severity === 'warning'
                              ? 'border-accent-hot/30 bg-accent-hot/[0.06]'
                              : 'border-green/25 bg-green/[0.04]'
                        }`}
                      >
                        <p className={`font-head text-xs font-semibold ${
                          insight.severity === 'critical' ? 'text-red-300' : insight.severity === 'warning' ? 'text-accent-hot' : 'text-green'
                        }`}>{insight.title}</p>
                        <p className="mt-1 text-xs leading-relaxed text-body">{insight.detail}</p>
                      </div>
                    ))
                  ) : (
                    <div className="rounded-xl border border-dashed border-border px-3 py-3">
                      <p className="text-xs leading-relaxed text-muted">
                        Connect and sync an ELD provider to generate vehicle-health and HOS insights for this fleet.
                      </p>
                      <button
                        type="button"
                        className="mt-2 font-head text-[11px] font-semibold text-[#FF4B2B] hover:underline"
                        onClick={() => navigate('/integrations')}
                      >
                        Connect ELD provider
                      </button>
                    </div>
                  )}
                  {!eldStatsError && eldClockState.error && (
                    <p className="text-[10px] text-muted" role="status">HOS signal unavailable: {eldClockState.error}</p>
                  )}
                  <p className="text-[10px] leading-relaxed text-muted">
                    Explainable ELD signal analysis; review recommendations before acting.
                  </p>
                </div>
              </article>

              <article className="overflow-hidden rounded-2xl border border-border bg-card">
                <div className="flex items-center justify-between border-b border-border/70 px-4 py-3">
                  <h3 className="font-head text-sm font-semibold text-ink">Telematics</h3>
                  <span className="font-head text-[10px] font-bold uppercase tracking-wider text-muted">Updated now</span>
                </div>
                <div className="grid grid-cols-3 gap-2 p-3">
                  {[
                    { label: 'Fuel', value: `${fuelPct}%` },
                    { label: 'Engine', value: `${engineLoad}%` },
                    { label: 'Battery', value: `${batteryV}V` },
                  ].map((metric) => (
                    <div key={metric.label} className="rounded-xl border border-border/70 bg-dark/25 px-2.5 py-3 text-center">
                      <p className="font-head text-[10px] font-semibold uppercase tracking-wider text-muted">{metric.label}</p>
                      <p className="mt-1.5 font-head text-lg font-semibold text-ink">{metric.value}</p>
                    </div>
                  ))}
                </div>
              </article>

              <article className="overflow-hidden rounded-2xl border border-border bg-card">
                <div className="flex items-center justify-between border-b border-border/70 px-4 py-3">
                  <h3 className="font-head text-sm font-semibold text-ink">Cameras</h3>
                  <button
                    type="button"
                    className="rounded-lg border border-border bg-dark/30 px-2.5 py-1.5 font-head text-[11px] font-semibold text-ink transition hover:border-[#FF4B2B]"
                    onClick={() => truckResource && fetchResource(truckResource)}
                    disabled={!token || !truckResource}
                  >
                    Refresh
                  </button>
                </div>
                <div className="space-y-3 p-3">
                  <div className="overflow-hidden rounded-xl border border-border bg-dark/20">
                    <div className="flex items-center justify-between gap-2 px-3 py-2">
                      <strong className="font-head text-xs font-semibold text-ink">Google Street View</strong>
                      <a className="font-head text-[11px] font-semibold text-[#FF4B2B] hover:underline" href={streetViewMapsUrl} target="_blank" rel="noreferrer">Open full view</a>
                    </div>
                    {streetViewEmbedUrl ? (
                      <iframe
                        className="aspect-video w-full border-t border-border bg-dark"
                        title="Fleet live street view"
                        src={streetViewEmbedUrl}
                        allowFullScreen
                        loading="lazy"
                        referrerPolicy="no-referrer-when-downgrade"
                      />
                    ) : (
                      <div className="flex min-h-[160px] flex-col items-center justify-center gap-2 border-t border-border px-4 py-6 text-center text-sm text-muted">
                        <p>Add VITE_GOOGLE_MAPS_EMBED_API_KEY in frontend/.env to embed Street View here.</p>
                        <a className="font-head text-xs font-semibold text-[#FF4B2B] hover:underline" href={streetViewMapsUrl} target="_blank" rel="noreferrer">Open Street View in Google Maps</a>
                      </div>
                    )}
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {cameraFeeds.map((feed) => (
                      <div key={feed.id} className="overflow-hidden rounded-xl border border-border bg-dark/20">
                        <div
                          className="relative aspect-video bg-cover bg-center"
                          style={{ backgroundImage: `linear-gradient(180deg, rgba(8,12,20,.15) 0%, rgba(8,12,20,.7) 100%), url('${feed.image}')` }}
                        >
                          <span className="absolute left-2 top-2 rounded-full bg-[#FF4B2B] px-2 py-0.5 font-head text-[9px] font-bold uppercase tracking-wide text-white">Live</span>
                        </div>
                        <div className="space-y-0.5 px-2.5 py-2">
                          <strong className="block font-head text-xs font-semibold text-ink">{feed.label}</strong>
                          <small className="text-[11px] text-muted">{feed.detail}</small>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </article>
            </>
          ) : (
            <div className="rounded-2xl border border-dashed border-border bg-card/40 px-4 py-10 text-center">
              <p className="font-head text-sm font-semibold text-ink">No trucks yet</p>
              <p className="mt-1 text-sm text-muted">Create one and refresh trucks to start monitoring.</p>
            </div>
          )}

          <article className="overflow-hidden rounded-2xl border border-border bg-card">
            <div className="flex items-center justify-between border-b border-border/70 px-4 py-3">
              <h3 className="font-head text-sm font-semibold text-ink">Fleet units</h3>
              <span className="rounded-full bg-white/5 px-2 py-0.5 font-head text-[10px] font-bold uppercase tracking-wide text-muted">{filteredTrucks.length} active</span>
            </div>
            <div className="space-y-3 p-3">
              <input
                className="w-full rounded-xl border border-border bg-dark/20 px-3 py-2.5 text-sm text-ink outline-none placeholder:text-muted focus:border-[#FF4B2B]"
                placeholder="Search selected fleet unit"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <div className="max-h-56 space-y-1.5 overflow-auto pr-1">
                {filteredTrucks.map((truck, index) => (
                  <button
                    key={truck.id}
                    type="button"
                    className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-left transition ${selectedTruckId === truck.id ? 'border-[#FF4B2B]/50 bg-[#FF4B2B]/12' : 'border-border/60 bg-dark/15 hover:border-border hover:bg-white/[0.03]'}`}
                    onClick={() => focusTruck(truck.id)}
                  >
                    <div className="min-w-0">
                      <p className={`truncate font-head text-sm font-semibold ${selectedTruckId === truck.id ? 'text-[#FF4B2B]' : 'text-ink'}`}>{truck.license_plate}</p>
                      <p className="truncate text-xs text-muted">{truck.make} {truck.model}</p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="font-head text-xs font-semibold text-ink">{truck.speedKph} km/h</p>
                      <p className="text-[10px] uppercase tracking-wide text-muted">{selectedIndex === index ? 'Tracking' : `#${index + 1}`}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </article>
          </div>
        </div>
      </section>
      ) : null}

      <section className="relative flex h-full min-h-0 flex-col overflow-hidden bg-[#0d1218]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-[#121826]/95 py-3 pl-4 pr-16 backdrop-blur-md">
          <div className="flex flex-wrap items-center gap-2">
            {!managerPanelOpen && (
              <button
                type="button"
                className="flex items-center gap-2 rounded-xl border border-[#FF4B2B]/50 bg-[#FF4B2B]/15 px-3 py-2 font-head text-xs font-bold uppercase tracking-wide text-[#FF4B2B] transition hover:bg-[#FF4B2B]/25"
                aria-label="Open fleet manager"
                onClick={() => setManagerPanelOpen(true)}
              >
                <PlannerPanelIcon open={false} />
                <span>Fleet Manager</span>
              </button>
            )}
            <span className="rounded-full bg-[#FF4B2B]/15 px-3 py-1 font-head text-[11px] font-bold text-[#FF4B2B]">
              {mapTrucks.length} selected unit live · {localTrucks.length} company trucks
            </span>
          </div>
          <div className="flex flex-nowrap items-center gap-2">
            <button type="button" className="rounded-xl border border-border bg-card px-3 py-2 font-head text-xs font-semibold text-ink transition hover:border-[#FF4B2B]" onClick={() => truckResource && fetchResource(truckResource)} disabled={!token || !truckResource}>Refresh vehicles</button>
            <button type="button" className="rounded-xl border border-border bg-card px-3 py-2 font-head text-xs font-semibold text-ink transition hover:border-[#FF4B2B]" onClick={refreshAllResources} disabled={!token}>Sync all</button>
            <button type="button" className="rounded-xl border border-transparent bg-[#FF4B2B] px-3 py-2 font-head text-xs font-semibold text-white transition hover:bg-[#ff6a4d]" onClick={handleShareLocation} disabled={!selectedTruck}>Share location</button>
          </div>
        </div>

        <div className="relative flex min-h-0 flex-1 flex-col">
          {mapError && (
            <div className="relative h-full min-h-[240px] overflow-hidden rounded-xl border border-border bg-[#101820]" aria-label="Dummy map">
              <div className="absolute inset-0 opacity-30" />
              <div className="absolute bg-border/40 left-[10%] top-1/2 h-0.5 w-[80%]" />
              <div className="absolute bg-border/40 left-1/3 top-[15%] h-[70%] w-0.5" />
              <div className="absolute bg-border/40 left-[55%] top-[20%] h-[55%] w-0.5" />
              <div className="absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-ink left-[28%] top-[42%] bg-accent" />
              <div className="absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-ink left-[48%] top-[58%] bg-green" />
              <div className="absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-ink left-[68%] top-[35%] bg-accent-hot" />
              <div className="absolute left-3 top-3 rounded bg-dark/80 px-2 py-1 font-head text-[10px] font-bold text-ink">New Jersey Demo Map</div>
            </div>
          )}
          <div ref={mapElRef} className="relative min-h-0 flex-1" />
          {selectedTruck && (
            weatherOpen ? (
              <div className="absolute right-4 top-4 z-[500] w-[min(300px,calc(100%-2rem))] overflow-hidden rounded-2xl border border-border bg-[#121826]/95 p-4 shadow-[0_16px_40px_rgba(0,0,0,0.45)] backdrop-blur-md" aria-live="polite">
                <div className="mb-3 flex items-start justify-between gap-2">
                  <div>
                    <strong className="flex items-center gap-2 font-head text-sm font-semibold text-ink">
                      <span className="text-[#FF4B2B]"><WeatherConditionIcon weatherDetails={weatherDetails} /></span>
                      Weather
                    </strong>
                    <small className="text-[11px] text-muted">{weatherDetails?.provider ?? 'provider unavailable'}</small>
                  </div>
                  <div className="flex items-start gap-2">
                    <div className="text-right text-[11px] text-muted">
                      <p className="font-head font-semibold text-ink">{selectedTruck.license_plate}</p>
                      <p>{truckLocalTime}</p>
                      <p>{truckTimezone}</p>
                    </div>
                    <button
                      type="button"
                      className="grid h-7 w-7 shrink-0 place-items-center rounded-md border border-border bg-card text-ink transition hover:border-[#FF4B2B]"
                      aria-label="Collapse weather"
                      title="Collapse weather"
                      onClick={() => setWeatherOpen(false)}
                    >
                      <PlannerPanelIcon open />
                    </button>
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="font-head text-3xl font-bold tracking-[-0.03em] text-ink">{weatherDetails?.temp_c !== undefined ? `${Math.round(weatherDetails.temp_c)}°C` : 'N/A'}</div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-xl border border-border/60 bg-dark/30 px-2.5 py-2">
                      <strong className="flex items-center gap-1 font-head text-[10px] uppercase tracking-wider text-muted"><ThermometerIcon />Feels</strong>
                      <div className="mt-1 text-sm text-ink">{weatherDetails?.feels_like_c !== undefined ? `${Math.round(weatherDetails.feels_like_c)}°C` : 'N/A'}</div>
                    </div>
                    <div className="rounded-xl border border-border/60 bg-dark/30 px-2.5 py-2">
                      <strong className="flex items-center gap-1 font-head text-[10px] uppercase tracking-wider text-muted"><DropletIcon />Humidity</strong>
                      <div className="mt-1 text-sm text-ink">{weatherDetails?.humidity_pct ?? 'N/A'}%</div>
                    </div>
                    <div className="rounded-xl border border-border/60 bg-dark/30 px-2.5 py-2">
                      <strong className="flex items-center gap-1 font-head text-[10px] uppercase tracking-wider text-muted"><RainDropIcon />Precip</strong>
                      <div className="mt-1 text-sm text-ink">{weatherDetails?.precip_mm ?? 'N/A'} mm</div>
                    </div>
                    <div className="rounded-xl border border-border/60 bg-dark/30 px-2.5 py-2">
                      <strong className="flex items-center gap-1 font-head text-[10px] uppercase tracking-wider text-muted"><CloudsIcon />Clouds</strong>
                      <div className="mt-1 text-sm text-ink">{weatherDetails?.cloud_cover_pct ?? 'N/A'}%</div>
                    </div>
                  </div>
                </div>

                {weatherLoading && <div className="mt-3 text-sm text-muted">Refreshing weather…</div>}
                {!!weatherError && <div className="mt-3 text-sm text-accent-hot">{weatherError}</div>}
              </div>
            ) : (
              <button
                type="button"
                className="absolute right-4 top-4 z-[500] flex items-center gap-2 rounded-xl border border-border bg-[#121826]/95 px-3 py-2 font-head text-xs font-semibold text-ink shadow-[0_12px_30px_rgba(0,0,0,0.4)] backdrop-blur-md transition hover:border-[#FF4B2B]"
                aria-label="Open weather"
                onClick={() => setWeatherOpen(true)}
              >
                <span className="text-[#FF4B2B]"><WeatherConditionIcon weatherDetails={weatherDetails} /></span>
                <span>Weather</span>
                {weatherDetails?.temp_c !== undefined && (
                  <strong className="text-ink">{Math.round(weatherDetails.temp_c)}°C</strong>
                )}
                <PlannerPanelIcon open={false} />
              </button>
            )
          )}
          {mapError && (
            <div className="absolute bottom-3 left-3 z-[500] max-w-sm rounded-xl border border-border bg-card/95 p-3 text-[10px] text-muted">
              <strong className="text-ink">Fallback map active</strong>
              <p className="mt-1">{mapError}. Showing built-in dummy map until map tiles are reachable.</p>
            </div>
          )}
        </div>
      </section>
    </div>
  )
}

// ─── Auth wrapper ─────────────────────────────────────────────────────────────
function AuthPage({ title, subtitle, children, message, language = 'en' }) {
  const [showScrollCue, setShowScrollCue] = useState(false)
  const copy = getSiteCopy(language)

  useEffect(() => {
    function updateScrollCue() {
      const { scrollHeight, scrollTop, clientHeight } = document.documentElement
      setShowScrollCue(scrollHeight > clientHeight + 24 && scrollTop + clientHeight < scrollHeight - 24)
    }
    updateScrollCue()
    window.addEventListener('resize', updateScrollCue)
    window.addEventListener('scroll', updateScrollCue, { passive: true })
    return () => {
      window.removeEventListener('resize', updateScrollCue)
      window.removeEventListener('scroll', updateScrollCue)
    }
  }, [])

  function scrollToNextAuthSection() {
    window.scrollBy({ top: Math.round(window.innerHeight * 0.72), behavior: 'smooth' })
  }

  return (
    <div className="relative flex min-h-svh items-center justify-center overflow-hidden bg-[linear-gradient(120deg,rgba(8,12,18,.96),rgba(16,23,31,.9))] p-9">
      <div className="relative z-10 grid w-full max-w-[960px] min-h-[610px] grid-cols-1 overflow-hidden border border-border shadow-[0_28px_80px_rgba(0,0,0,.4)] md:grid-cols-[1.03fr_0.97fr]">
        <section className="flex flex-col justify-center bg-[rgba(12,17,23,.96)] px-7 py-11 md:px-12" aria-labelledby="auth-title">
          <a href="/" className="inline-flex items-center" aria-label="AtondaFleet home"><AtondaWordmark className="text-[24px]" textClass="text-ink" /></a>
          <div className="mt-14">
            <span className="font-head text-[10px] font-bold uppercase tracking-[0.14em] text-accent">{copy.authWorkspace}</span>
            <h2 id="auth-title" className="my-2.5 font-head text-[clamp(30px,3vw,40px)] font-bold leading-none text-ink">{title}</h2>
            <p className="mb-8 text-sm leading-relaxed text-body">{subtitle}</p>
          </div>
          {children}
          {message && <p className="mt-4 border-l-2 border-accent bg-accent-soft px-3 py-2.5 text-sm text-[#ffe5d8]">{message}</p>}
        </section>
        <aside className="relative hidden flex-col justify-end overflow-hidden bg-[linear-gradient(155deg,rgba(255,90,31,.16),rgba(19,32,42,.88)_43%,rgba(14,19,25,.96))] px-10 py-14 md:flex" aria-label="Platform overview">
          <div className="absolute right-12 top-12 text-[#FF4B2B]"><LogoIcon className="h-10 w-10 text-[#FF4B2B]" /></div>
          <p className="font-head text-[10px] font-bold uppercase tracking-[0.14em] text-accent">{copy.control}</p>
          <h1 className="relative mt-3.5 font-head text-[clamp(38px,4.3vw,58px)] leading-[0.92] text-ink [&_em]:not-italic [&_em]:text-accent">{copy.everyMile}<br /><em>{copy.inView}</em></h1>
          <p className="relative mt-4 max-w-[28ch] text-sm leading-relaxed text-body">{copy.authContext}</p>
          <div className="relative mt-9 grid grid-cols-2 gap-5 border-t border-border pt-4">
            <div className="flex flex-col gap-1"><strong className="font-head text-lg tracking-wide text-ink">24/7</strong><span className="text-[11px] text-body/80">{copy.fleetVisibility}</span></div>
            <div className="flex flex-col gap-1"><strong className="font-head text-lg tracking-wide text-ink">LIVE</strong><span className="text-[11px] text-body/80">{copy.operationalSignals}</span></div>
          </div>
        </aside>
      </div>
      {showScrollCue && (
        <button type="button" className="fixed bottom-[max(18px,env(safe-area-inset-bottom))] right-[18px] z-20 grid h-[42px] w-[42px] place-items-center rounded-full border border-border-strong bg-[rgba(12,17,23,.9)] shadow-float md:hidden" onClick={scrollToNextAuthSection} aria-label="Scroll down to continue">
          <span aria-hidden="true" />
        </button>
      )}
    </div>
  )
}

// ─── Root App ─────────────────────────────────────────────────────────────────
function App() {
  const navigate = useNavigate()
  const [token, setToken] = useState(() => localStorage.getItem('truckAppToken') ?? '')
  const [accountProfile, setAccountProfile] = useState(null)
  const [accountProfileStatus, setAccountProfileStatus] = useState('idle')
  const [accountProfileError, setAccountProfileError] = useState('')
  const [isDemoSession, setIsDemoSession] = useState(() => sessionStorage.getItem('truckAppDemoSession') === 'true')
  const [language, setLanguage] = useState(() => localStorage.getItem('truckAppLanguage') ?? 'en')
  const authResetRef = useRef(false)
  const [registerForm, setRegisterForm] = useState(DEFAULT_REGISTER)
  const [loginForm, setLoginForm] = useState(DEFAULT_LOGIN)
  const [authMessage, setAuthMessage] = useState('')
  const [authLoading, setAuthLoading] = useState(false)
  const [demoLoading, setDemoLoading] = useState(false)
  const [resources, setResources] = useState(() =>
    RESOURCE_CONFIG.reduce((a, r) => { a[r.key] = DEFAULT_RESOURCE_STATE; return a }, {}),
  )
  const [createPayloads, setCreatePayloads] = useState(() =>
    RESOURCE_CONFIG.reduce((a, r) => { a[r.key] = JSON.stringify(r.template, null, 2); return a }, {}),
  )
  const [spendingSummary, setSpendingSummary] = useState([])
  const [summaryError, setSummaryError] = useState('')
  const [apiHealth, setApiHealth] = useState({ status: 'checking', message: 'Checking API status…' })

  const fleetCount = useMemo(
    () => RESOURCE_CONFIG.reduce((n, r) => n + (resources[r.key]?.items?.length ?? 0), 0),
    [resources],
  )

  useEffect(() => {
    document.documentElement.lang = language
    localStorage.setItem('truckAppLanguage', language)
  }, [language])

  const runApiHealthCheck = useCallback(async () => {
    setApiHealth({ status: 'checking', message: 'Checking API status…' })
    try {
      const response = await fetch(`${API_BASE_URL}/legal/privacy-policy`)
      if (!response.ok) {
        setApiHealth({ status: 'offline', message: `API unavailable (${response.status}).` })
        return
      }
      setApiHealth({ status: 'online', message: 'API online.' })
    } catch {
      setApiHealth({ status: 'offline', message: 'API unavailable (network error).' })
    }
  }, [])

  useEffect(() => {
    runApiHealthCheck()
  }, [runApiHealthCheck])

  useEffect(() => {
    let active = true
    if (!token) {
      setAccountProfile(null)
      setAccountProfileStatus('idle')
      setAccountProfileError('')
      return () => { active = false }
    }

    setAccountProfileStatus('loading')
    setAccountProfileError('')
    apiRequest('/auth/me', { token })
      .then((profile) => {
        if (!active) return
        setAccountProfile(profile)
        setAccountProfileStatus('ready')
      })
      .catch((err) => {
        if (!active) return
        setAccountProfile(null)
        setAccountProfileError(err.message)
        setAccountProfileStatus('error')
      })

    return () => { active = false }
  }, [token])

  const location = useLocation()
  const [theme] = useTheme()
  const lightPortal = theme === 'light' && !PUBLIC_PATHS.includes(location.pathname)
  useEffect(() => {
    document.documentElement.classList.toggle('theme-light', lightPortal)
    document.documentElement.style.colorScheme = lightPortal ? 'light' : 'dark'
  }, [lightPortal])

  const saveToken = useCallback((t) => {
    if (!t) {
      localStorage.removeItem('truckAppToken')
      sessionStorage.removeItem('truckAppDemoSession')
      setIsDemoSession(false)
      setToken('')
      return
    }
    localStorage.setItem('truckAppToken', t); setToken(t)
  }, [])

  const updRes = useCallback((key, partial) => {
    setResources((c) => ({ ...c, [key]: { ...c[key], ...partial } }))
  }, [])

  const fetchResource = useCallback(async (r) => {
    updRes(r.key, { loading: true, error: '' })
    try {
      updRes(r.key, { items: (await apiRequest(r.path, { token })) ?? [], loading: false, error: '' })
    } catch (err) {
      updRes(r.key, { loading: false, error: err.message })
      if (err.status === 401 && !authResetRef.current) {
        authResetRef.current = true
        saveToken('')
        setAuthMessage('Your session expired. Please sign in again.')
        navigate('/login', { replace: true })
        window.setTimeout(() => { authResetRef.current = false }, 0)
      }
    }
  }, [navigate, token, updRes])

  const fetchSpendingSummary = useCallback(async () => {
    setSummaryError('')
    try { setSpendingSummary((await apiRequest('/trucks/spending/summary', { token })) ?? []) }
    catch (err) { setSummaryError(err.message) }
  }, [token])

  const refreshAllResources = useCallback(async () => {
    if (!token) return
    await Promise.all(RESOURCE_CONFIG.map(fetchResource))
    await fetchSpendingSummary()
    setAuthMessage('Data synced.')
  }, [fetchResource, fetchSpendingSummary, token])

  const startDemo = useCallback(() => {
    if (token) { navigate('/demo'); return }
    sessionStorage.setItem('truckAppDemoSession', 'true')
    setIsDemoSession(true)
    navigate('/demo')
  }, [navigate, token])

  async function handleRegister(e) {
    e.preventDefault(); setAuthLoading(true); setAuthMessage('')
    try {
      await apiRequest('/auth/register', { method: 'POST', body: registerForm })
      setAuthMessage('Registered! You can now log in.')
      setRegisterForm(DEFAULT_REGISTER); navigate('/login')
    } catch (err) { setAuthMessage(err.message) }
    finally { setAuthLoading(false) }
  }

  async function handleLogin(e) {
    e.preventDefault(); setAuthLoading(true); setAuthMessage('')
    try {
      const data = await apiRequest('/auth/login', { method: 'POST', body: loginForm })
      sessionStorage.removeItem('truckAppDemoSession'); setIsDemoSession(false)
      saveToken(data.access_token); setAuthMessage('Login successful.')
      navigate('/portal'); await refreshAllResources()
    } catch (err) { setAuthMessage(err.message) }
    finally { setAuthLoading(false) }
  }

  async function handleCreateResource(r) {
    try {
      await apiRequest(r.path, { method: 'POST', token, body: JSON.parse(createPayloads[r.key]) })
      setAuthMessage(`${r.label} record created.`); await fetchResource(r)
      if (r.key === 'maintenance' || r.key === 'ifta') await fetchSpendingSummary()
    } catch (err) { setAuthMessage(err.message) }
  }

  const handleLogout = useCallback(() => {
    saveToken(''); setAuthMessage(''); setSpendingSummary([])
    setResources(RESOURCE_CONFIG.reduce((a, r) => { a[r.key] = DEFAULT_RESOURCE_STATE; return a }, {}))
  }, [saveToken])

  const portalProps = {
    token, resources, createPayloads, setCreatePayloads,
    spendingSummary, summaryError, fleetCount,
    refreshAllResources, handleLogout, fetchResource, handleCreateResource, authMessage, isDemoSession, language, setLanguage,
  }
  const copy = getSiteCopy(language)

  return (
    <LanguageContext value={{ language, setLanguage }}>
    <AccountProfileContext value={{ profile: accountProfile, status: accountProfileStatus, error: accountProfileError }}>
    <Routes>
      <Route path="/" element={<Landing token={token} isDemoSession={isDemoSession} startDemo={startDemo} demoLoading={demoLoading} language={language} setLanguage={setLanguage} />} />
      <Route path="/fleet" element={<Landing token={token} isDemoSession={isDemoSession} startDemo={startDemo} demoLoading={demoLoading} language={language} setLanguage={setLanguage} />} />
      <Route path="/contact" element={<ContactUsPage startDemo={startDemo} />} />
      <Route path="/privacy-policy" element={<PrivacyPolicyPage startDemo={startDemo} />} />

      <Route
        path="/login"
        element={
          <AuthPage title={getSiteCopy(language).signIn} subtitle={getSiteCopy(language).signInSub} message={authMessage} language={language}>
            <form className="flex flex-col gap-4" onSubmit={handleLogin}>
              <div className="flex flex-col gap-1.5 [&_label]:font-head [&_label]:text-[11px] [&_label]:font-bold [&_label]:uppercase [&_label]:tracking-wider [&_label]:text-muted [&_input]:min-h-[50px] [&_input]:rounded [&_input]:border [&_input]:border-border-strong [&_input]:bg-white/[0.045] [&_input]:px-3.5 [&_input]:py-3 [&_input]:text-ink [&_input]:outline-none focus:[&_input]:border-accent focus:[&_input]:bg-accent-soft [&_select]:min-h-[50px] [&_select]:rounded [&_select]:border [&_select]:border-border-strong [&_select]:bg-white/[0.045] [&_select]:px-3.5 [&_select]:text-ink">
                <label htmlFor="login-email">{copy.workEmail}</label>
                <input id="login-email" required type="email" autoComplete="email" placeholder={copy.emailPlaceholder} value={loginForm.email}
                  onChange={(e) => setLoginForm((f) => ({ ...f, email: e.target.value }))} />
              </div>
              <div className="flex flex-col gap-1.5 [&_label]:font-head [&_label]:text-[11px] [&_label]:font-bold [&_label]:uppercase [&_label]:tracking-wider [&_label]:text-muted [&_input]:min-h-[50px] [&_input]:rounded [&_input]:border [&_input]:border-border-strong [&_input]:bg-white/[0.045] [&_input]:px-3.5 [&_input]:py-3 [&_input]:text-ink [&_input]:outline-none focus:[&_input]:border-accent focus:[&_input]:bg-accent-soft [&_select]:min-h-[50px] [&_select]:rounded [&_select]:border [&_select]:border-border-strong [&_select]:bg-white/[0.045] [&_select]:px-3.5 [&_select]:text-ink">
                <label htmlFor="login-password">{copy.password}</label>
                <input id="login-password" required type="password" autoComplete="current-password" placeholder={copy.passwordPlaceholder} value={loginForm.password}
                  onChange={(e) => setLoginForm((f) => ({ ...f, password: e.target.value }))} />
              </div>
              <button type="submit" className="inline-flex items-center justify-center rounded-md bg-accent px-6 py-3 font-head text-sm font-bold uppercase tracking-wide text-ink transition hover:bg-accent-hot disabled:cursor-default disabled:opacity-45 mt-1 w-full uppercase tracking-wide" disabled={authLoading}>{authLoading ? 'Signing in...' : copy.enterPortal}</button>
              <button type="button" className="self-center border-0 bg-transparent p-0.5 font-head text-xs font-semibold text-muted transition hover:text-accent" onClick={() => setLoginForm(DUMMY_LOGIN)}>{copy.testAccount}</button>
              <p className="mt-1.5 flex flex-wrap items-center justify-center gap-2 text-center text-xs text-muted [&_a]:font-semibold [&_a]:text-ink hover:[&_a]:text-accent [&_span]:text-accent">{copy.newToAtonda} <Link to="/signup">{copy.createAnAccount}</Link><span>•</span><Link to="/">{copy.home}</Link></p>
            </form>
          </AuthPage>
        }
      />

      <Route
        path="/signup"
        element={
          <AuthPage title={getSiteCopy(language).createAccount} subtitle={getSiteCopy(language).createAccountSub} message={authMessage} language={language}>
            <form className="flex flex-col gap-4" onSubmit={handleRegister}>
              <div className="flex flex-col gap-1.5 [&_label]:font-head [&_label]:text-[11px] [&_label]:font-bold [&_label]:uppercase [&_label]:tracking-wider [&_label]:text-muted [&_input]:min-h-[50px] [&_input]:rounded [&_input]:border [&_input]:border-border-strong [&_input]:bg-white/[0.045] [&_input]:px-3.5 [&_input]:py-3 [&_input]:text-ink [&_input]:outline-none focus:[&_input]:border-accent focus:[&_input]:bg-accent-soft [&_select]:min-h-[50px] [&_select]:rounded [&_select]:border [&_select]:border-border-strong [&_select]:bg-white/[0.045] [&_select]:px-3.5 [&_select]:text-ink">
                <label htmlFor="signup-email">{copy.workEmail}</label>
                <input id="signup-email" required type="email" autoComplete="email" placeholder={copy.emailPlaceholder} value={registerForm.email}
                  onChange={(e) => setRegisterForm((f) => ({ ...f, email: e.target.value }))} />
              </div>
              <div className="flex flex-col gap-1.5 [&_label]:font-head [&_label]:text-[11px] [&_label]:font-bold [&_label]:uppercase [&_label]:tracking-wider [&_label]:text-muted [&_input]:min-h-[50px] [&_input]:rounded [&_input]:border [&_input]:border-border-strong [&_input]:bg-white/[0.045] [&_input]:px-3.5 [&_input]:py-3 [&_input]:text-ink [&_input]:outline-none focus:[&_input]:border-accent focus:[&_input]:bg-accent-soft [&_select]:min-h-[50px] [&_select]:rounded [&_select]:border [&_select]:border-border-strong [&_select]:bg-white/[0.045] [&_select]:px-3.5 [&_select]:text-ink">
                <label htmlFor="signup-name">{copy.fullName}</label>
                <input id="signup-name" required autoComplete="name" placeholder={copy.namePlaceholder} value={registerForm.full_name}
                  onChange={(e) => setRegisterForm((f) => ({ ...f, full_name: e.target.value }))} />
              </div>
              <div className="flex flex-col gap-1.5 [&_label]:font-head [&_label]:text-[11px] [&_label]:font-bold [&_label]:uppercase [&_label]:tracking-wider [&_label]:text-muted [&_input]:min-h-[50px] [&_input]:rounded [&_input]:border [&_input]:border-border-strong [&_input]:bg-white/[0.045] [&_input]:px-3.5 [&_input]:py-3 [&_input]:text-ink [&_input]:outline-none focus:[&_input]:border-accent focus:[&_input]:bg-accent-soft [&_select]:min-h-[50px] [&_select]:rounded [&_select]:border [&_select]:border-border-strong [&_select]:bg-white/[0.045] [&_select]:px-3.5 [&_select]:text-ink">
                <label htmlFor="signup-password">{copy.createPassword}</label>
                <input id="signup-password" required type="password" autoComplete="new-password" placeholder={copy.newPasswordPlaceholder} value={registerForm.password}
                  onChange={(e) => setRegisterForm((f) => ({ ...f, password: e.target.value }))} />
              </div>
              <div className="flex flex-col gap-1.5 [&_label]:font-head [&_label]:text-[11px] [&_label]:font-bold [&_label]:uppercase [&_label]:tracking-wider [&_label]:text-muted [&_input]:min-h-[50px] [&_input]:rounded [&_input]:border [&_input]:border-border-strong [&_input]:bg-white/[0.045] [&_input]:px-3.5 [&_input]:py-3 [&_input]:text-ink [&_input]:outline-none focus:[&_input]:border-accent focus:[&_input]:bg-accent-soft [&_select]:min-h-[50px] [&_select]:rounded [&_select]:border [&_select]:border-border-strong [&_select]:bg-white/[0.045] [&_select]:px-3.5 [&_select]:text-ink">
                <label htmlFor="account-type">{copy.workspaceType}</label>
                <select id="account-type" value={registerForm.account_type}
                  onChange={(e) => setRegisterForm((f) => ({ ...f, account_type: e.target.value }))}>
                  <option value="individual">{copy.independentOperator}</option>
                  <option value="company">{copy.fleetCompany}</option>
                </select>
              </div>
              <div className="flex flex-col gap-1.5 [&_label]:font-head [&_label]:text-[11px] [&_label]:font-bold [&_label]:uppercase [&_label]:tracking-wider [&_label]:text-muted [&_input]:min-h-[50px] [&_input]:rounded [&_input]:border [&_input]:border-border-strong [&_input]:bg-white/[0.045] [&_input]:px-3.5 [&_input]:py-3 [&_input]:text-ink [&_input]:outline-none focus:[&_input]:border-accent focus:[&_input]:bg-accent-soft [&_select]:min-h-[50px] [&_select]:rounded [&_select]:border [&_select]:border-border-strong [&_select]:bg-white/[0.045] [&_select]:px-3.5 [&_select]:text-ink">
                <label htmlFor="company-name">{copy.companyName} {registerForm.account_type === 'company' ? '' : copy.optional}</label>
                <input id="company-name" required={registerForm.account_type === 'company'} autoComplete="organization" placeholder={copy.companyPlaceholder} value={registerForm.company_name}
                  onChange={(e) => setRegisterForm((f) => ({ ...f, company_name: e.target.value }))} />
              </div>
              <button type="submit" className="inline-flex items-center justify-center rounded-md bg-accent px-6 py-3 font-head text-sm font-bold uppercase tracking-wide text-ink transition hover:bg-accent-hot disabled:cursor-default disabled:opacity-45 mt-1 w-full uppercase tracking-wide" disabled={authLoading}>{authLoading ? 'Creating workspace...' : copy.createWorkspace}</button>
              <p className="mt-1.5 flex flex-wrap items-center justify-center gap-2 text-center text-xs text-muted [&_a]:font-semibold [&_a]:text-ink hover:[&_a]:text-accent [&_span]:text-accent">{copy.alreadyHaveAccess} <Link to="/login">{copy.signIn}</Link><span>•</span><Link to="/">{copy.home}</Link></p>
            </form>
          </AuthPage>
        }
      />

      <Route path="/demo" element={token || isDemoSession ? <Portal {...portalProps} managerMode={false} /> : <Navigate to="/login" replace />} />
      <Route path="/portal" element={token || isDemoSession ? <Portal {...portalProps} managerMode={false} /> : <Navigate to="/login" replace />} />
      <Route path="/fleet-manager" element={token ? <Portal {...portalProps} managerMode /> : <Navigate to="/login" replace />} />
      <Route path="/routes" element={token ? <RoutesPage handleLogout={handleLogout} language={language} setLanguage={setLanguage} /> : <Navigate to="/login" replace />} />
      <Route path="/safety" element={token ? <SafetyPage token={token} handleLogout={handleLogout} /> : <Navigate to="/login" replace />} />
      <Route path="/alerts" element={token ? <EldAlertsPage token={token} handleLogout={handleLogout} /> : <Navigate to="/login" replace />} />
      <Route path="/hos" element={token ? <HoursOfServicePage token={token} handleLogout={handleLogout} /> : <Navigate to="/login" replace />} />
      <Route path="/diagnostics" element={token ? <VehicleHealthPage token={token} handleLogout={handleLogout} /> : <Navigate to="/login" replace />} />
      <Route path="/ifta" element={token ? <IftaMileagePage token={token} handleLogout={handleLogout} /> : <Navigate to="/login" replace />} />
      <Route path="/cameras" element={token ? <FeaturePlaceholderPage handleLogout={handleLogout} title="Cameras" subtitle="Camera status and video feed management." language={language} setLanguage={setLanguage} /> : <Navigate to="/login" replace />} />
      <Route path="/vehicles" element={token ? <VehiclesPage token={token} resources={resources} refreshAllResources={refreshAllResources} handleLogout={handleLogout} fetchResource={fetchResource} language={language} setLanguage={setLanguage} /> : <Navigate to="/login" replace />} />
      <Route path="/integrations" element={token ? <IntegrationsPage token={token} handleLogout={handleLogout} refreshAllResources={refreshAllResources} language={language} setLanguage={setLanguage} /> : <Navigate to="/login" replace />} />
      <Route path="/drivers" element={token ? <DriversPage token={token} resources={resources} refreshAllResources={refreshAllResources} handleLogout={handleLogout} fetchResource={fetchResource} language={language} setLanguage={setLanguage} /> : <Navigate to="/login" replace />} />
      <Route path="/drivers/:driverId" element={token ? <DriverDetailsPage token={token} resources={resources} refreshAllResources={refreshAllResources} handleLogout={handleLogout} fetchResource={fetchResource} language={language} setLanguage={setLanguage} /> : <Navigate to="/login" replace />} />
      <Route path="/history" element={token ? <HistoryPage token={token} resources={resources} refreshAllResources={refreshAllResources} handleLogout={handleLogout} fetchResource={fetchResource} language={language} setLanguage={setLanguage} /> : <Navigate to="/login" replace />} />
      <Route path="/compliance" element={token ? <FleetCompliance token={token} resources={resources} refreshAllResources={refreshAllResources} handleLogout={handleLogout} language={language} setLanguage={setLanguage} /> : <Navigate to="/login" replace />} />
    </Routes>
    <div className="fixed left-3 top-3 z-40 flex items-center gap-2 rounded-full border border-border-strong bg-[rgba(12,17,23,.88)] px-3 py-1.5 text-[11px] text-ink shadow-float">
      <span
        className={`inline-block h-2 w-2 rounded-full ${apiHealth.status === 'online' ? 'bg-green-400' : apiHealth.status === 'offline' ? 'bg-red-400' : 'bg-amber-300'}`}
        aria-hidden="true"
      />
      <span>{apiHealth.message}</span>
      {apiHealth.status === 'offline' ? (
        <button
          type="button"
          className="rounded border border-border-strong px-2 py-0.5 font-head text-[10px] font-semibold uppercase tracking-wide text-muted transition hover:border-accent hover:text-ink"
          onClick={runApiHealthCheck}
        >
          Retry
        </button>
      ) : null}
    </div>
    {token && !PUBLIC_PATHS.includes(location.pathname) && <AccountProfileControl />}
    <ChatbotDemo token={token} />
    </AccountProfileContext>
    </LanguageContext>
  )
}

export default App
