import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { ArrowRightOnRectangleIcon, UserPlusIcon } from '@heroicons/react/24/outline'
import { AtondaWordmark } from './atondaBrand'
import { getSiteCopy, DEMO_ROUTES, apiRequest, getRailItems } from './appShared'
import { RailItemIcon } from './AppIcons'
import { useLocale, useT } from './appContexts'
import { FleetPortalRail } from './AppShellComponents'
import { ProfileDetails, RecordCard } from './RecordProfiles'

export function RoutesPage({ handleLogout, language, setLanguage }) {
  const location = useLocation()
  const navigate = useNavigate()
  const { routeId } = useParams()
  const [railCollapsed, setRailCollapsed] = useState(false)
  const [statusFilter, setStatusFilter] = useState('all')
  const [query, setQuery] = useState('')
  const t = useT()

  const railItems = getRailItems(language)
  const selectedRoute = DEMO_ROUTES.find((route) => String(route.id) === routeId)

  const filteredRoutes = DEMO_ROUTES.filter((route) => {
    const statusMatch = statusFilter === 'all' || route.status === statusFilter
    const queryMatch = !query.trim() || `${route.reference} ${route.origin} ${route.destination} ${route.truck} ${route.driver} ${route.cargo}`.toLowerCase().includes(query.trim().toLowerCase())
    return statusMatch && queryMatch
  })

  return (
    <div className="grid h-svh overflow-hidden bg-portal-deep text-ink md:grid-cols-[auto_minmax(0,1fr)]">
      <FleetPortalRail
        railCollapsed={railCollapsed}
        setRailCollapsed={setRailCollapsed}
        railItems={railItems}
        currentPath={location.pathname}
        navigate={navigate}
        handleLogout={handleLogout}
      />

      <section className="flex min-h-0 min-w-0 flex-col overflow-auto p-5 md:p-6" tabIndex={0} aria-label={t('Routes')}>
        {routeId ? <>
          <button type="button" onClick={() => navigate('/routes')} className="mb-5 self-start text-sm font-semibold text-accent">&larr; {t('Routes')}</button>
          {selectedRoute ? <>
            <header className="mb-5 pr-24"><p className="text-xs font-semibold uppercase tracking-wide text-muted">{t('Demo data')}</p><h1 className="mt-1 font-head text-2xl font-semibold">{selectedRoute.reference}</h1></header>
            <ProfileDetails fields={[
              [t('Status'), t(selectedRoute.status)], [t('Origin'), selectedRoute.origin], [t('Destination'), selectedRoute.destination],
              [t('Departure'), selectedRoute.departure], [t('ETA'), selectedRoute.eta], [t('Distance'), selectedRoute.distance],
              [t('Truck'), selectedRoute.truck], [t('Driver'), selectedRoute.driver], [t('Cargo'), selectedRoute.cargo],
            ]} />
          </> : <p role="status">{t('Route not found.')}</p>}
        </> : <>
        <header className="mb-5 flex flex-wrap items-center justify-between gap-4 pr-24">
          <div className="[&_h1]:font-head [&_h1]:text-2xl [&_h1]:font-semibold [&_h1]:text-ink">
            <h1 className="flex items-center gap-2"><span className="text-accent"><RailItemIcon itemKey="routes" /></span>{t('Routes')} ({filteredRoutes.length})</h1>
            <p className="text-sm text-muted">{t('Plan, monitor, and review active fleet routes.')}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="rounded-full border border-border bg-card px-3 py-1.5 font-head text-xs font-semibold text-muted">{t('Route Center')}</button>
            <button type="button" className="grid h-8 w-8 place-items-center rounded-md border border-border bg-card text-ink" aria-label={t('Routes')}><RailItemIcon itemKey="routes" /></button>
            <span className="ml-1 font-head text-xs font-semibold text-ink">{t('Fleet Team')}</span>
          </div>
        </header>

        <div className="mb-4 flex flex-wrap items-center gap-3">
          <input className="min-w-0 flex-1 basis-[200px] rounded-md border border-border bg-card px-3 py-2 text-sm text-ink outline-none placeholder:text-muted focus:border-accent" placeholder={t('Search route, location, truck, driver, or cargo')} value={query} onChange={(e) => setQuery(e.target.value)} />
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
          <div className="grid gap-3 sm:grid-cols-2 2xl:hidden">
            {filteredRoutes.map((route) => <RecordCard key={route.id} title={route.reference} description={`${route.origin} → ${route.destination}`} meta={`${t(route.status)} · ${route.truck}`} actionLabel={t('View profile')} onClick={() => navigate(`/routes/${route.id}`)} />)}
            {!filteredRoutes.length && <p className="py-6 text-sm text-muted">{t('No routes match the current filters.')}</p>}
          </div>
          <div className="hidden overflow-auto rounded-xl border border-border bg-card 2xl:block">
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
        </>}
      </section>
    </div>
  )
}

export function IntegrationsPage({ token, handleLogout, refreshAllResources, language, setLanguage }) {
  const location = useLocation()
  const navigate = useNavigate()
  const [railCollapsed, setRailCollapsed] = useState(false)
  const [providers, setProviders] = useState([])
  const [connections, setConnections] = useState([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState('')
  const [mappingConnectionId, setMappingConnectionId] = useState(null)
  const [providerVehicles, setProviderVehicles] = useState([])
  const [fleetVehicles, setFleetVehicles] = useState([])
  const [mappingTruckIds, setMappingTruckIds] = useState({})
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
      if (connection.status !== 'disconnected' && connection.truck_id == null) map.set(connection.provider, connection)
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

  async function toggleVehicleMapping(connectionId) {
    if (mappingConnectionId === connectionId) {
      setMappingConnectionId(null)
      return
    }
    setBusyId(`vehicles-${connectionId}`)
    setError('')
    try {
      const [providerList, fleetList] = await Promise.all([
        apiRequest(`/integrations/${connectionId}/vehicles`, { token }),
        apiRequest('/trucks/', { token }),
      ])
      setProviderVehicles(providerList ?? [])
      setFleetVehicles((fleetList ?? []).filter((truck) => truck.is_active !== false))
      setMappingTruckIds(Object.fromEntries(
        (providerList ?? []).map((vehicle) => [
          vehicle.external_vehicle_id,
          String(vehicle.mapped_truck_id ?? vehicle.suggested_truck_id ?? ''),
        ]),
      ))
      setMappingConnectionId(connectionId)
    } catch (err) {
      setError(err.message || t('Unable to load provider vehicles'))
    } finally {
      setBusyId('')
    }
  }

  async function mapProviderVehicle(connectionId, vehicle) {
    const truckId = mappingTruckIds[vehicle.external_vehicle_id]
    if (!truckId) {
      setError(t('Choose a fleet vehicle before mapping.'))
      return
    }
    setBusyId(`map-${connectionId}-${vehicle.external_vehicle_id}`)
    setMessage('')
    setError('')
    try {
      await apiRequest(`/integrations/${connectionId}/map`, {
        method: 'PUT',
        token,
        body: { external_vehicle_id: vehicle.external_vehicle_id, truck_id: Number(truckId) },
      })
      setMessage(t('Provider vehicle mapped. Sync the connection to import its supported data.'))
      await loadIntegrations()
      if (refreshAllResources) await refreshAllResources()
      await toggleVehicleMapping(connectionId)
    } catch (err) {
      setError(err.message || t('Unable to map provider vehicle'))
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
        <header className="shrink-0 border-b border-border/80 bg-[#121826]/95 px-5 py-4 pr-[7.5rem] backdrop-blur-md md:px-6 md:pr-[7.5rem]">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="font-head text-[10px] font-bold uppercase tracking-[0.16em] text-[#FF4B2B]">{t('Company ELD')}</p>
              <h1 className="mt-1 flex items-center gap-2 font-head text-[26px] font-semibold tracking-[-0.03em] text-ink"><span className="text-accent"><RailItemIcon itemKey="integrations" /></span>{t('ELD Integrations')}</h1>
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
                            {connection.provider} · {connection.truck_id != null ? `${t('Vehicle')} #${connection.truck_id} · ${connection.external_vehicle_id}` : t('{v} vehicles · {d} drivers', { v: connection.vehicle_count, d: connection.driver_count ?? 0 })}{connection.auth_method === 'sandbox' ? '' : ` · ${connection.token_hint || '••••'}`}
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
                          {connection.truck_id == null && connection.provider !== 'sandbox' && (
                            <button
                              type="button"
                              className="mt-2 rounded-lg border border-border px-3 py-1.5 font-head text-[11px] font-semibold text-ink transition hover:border-[#FF4B2B] disabled:opacity-45"
                              onClick={() => toggleVehicleMapping(connection.id)}
                              disabled={!!busyId}
                            >
                              {busyId === `vehicles-${connection.id}`
                                ? t('Loading vehicles…')
                                : mappingConnectionId === connection.id
                                  ? t('Hide vehicle mapping')
                                  : t('Map provider vehicles')}
                            </button>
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
                        {mappingConnectionId === connection.id && (
                          <div className="w-full border-t border-border/60 pt-3">
                            {providerVehicles.length === 0 ? (
                              <p className="text-xs text-muted">{t('No provider vehicles are available to map.')}</p>
                            ) : (
                              <div className="space-y-2">
                                {providerVehicles.map((vehicle) => {
                                  const mappedTruck = fleetVehicles.find((truck) => String(truck.id) === String(vehicle.mapped_truck_id))
                                  return (
                                    <div key={vehicle.external_vehicle_id} className="grid gap-2 rounded-xl border border-border/60 bg-dark/15 p-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-center">
                                      <div className="min-w-0">
                                        <p className="truncate text-xs font-semibold text-ink">{vehicle.license_plate || vehicle.external_vehicle_id}</p>
                                        <p className="truncate text-[10px] text-muted">{t('Provider ID')}: {vehicle.external_vehicle_id}{vehicle.vin ? ` · VIN ${vehicle.vin}` : ''}</p>
                                        {mappedTruck && <p className="mt-0.5 text-[10px] text-green">{t('Mapped to {vehicle}', { vehicle: mappedTruck.license_plate })}</p>}
                                      </div>
                                      <select
                                        className="min-w-0 rounded-lg border border-border bg-dark/25 px-2 py-2 text-xs text-ink"
                                        value={mappingTruckIds[vehicle.external_vehicle_id] ?? ''}
                                        onChange={(event) => setMappingTruckIds((current) => ({
                                          ...current,
                                          [vehicle.external_vehicle_id]: event.target.value,
                                        }))}
                                      >
                                        <option value="">{t('Choose existing fleet vehicle')}</option>
                                        {fleetVehicles.map((truck) => (
                                          <option key={truck.id} value={truck.id}>{truck.license_plate} · {truck.make} {truck.model}</option>
                                        ))}
                                      </select>
                                      <button
                                        type="button"
                                        className="rounded-lg bg-[#FF4B2B] px-3 py-2 font-head text-[11px] font-semibold text-white disabled:opacity-45"
                                        onClick={() => mapProviderVehicle(connection.id, vehicle)}
                                        disabled={!!busyId || !mappingTruckIds[vehicle.external_vehicle_id]}
                                      >
                                        {busyId === `map-${connection.id}-${vehicle.external_vehicle_id}` ? t('Mapping…') : t('Map vehicle')}
                                      </button>
                                    </div>
                                  )
                                })}
                              </div>
                            )}
                          </div>
                        )}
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

export function FeaturePlaceholderPage({ handleLogout, title, subtitle, language, setLanguage }) {
  const location = useLocation()
  const navigate = useNavigate()
  const [railCollapsed, setRailCollapsed] = useState(false)
  const railItems = getRailItems(language)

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
        <header className="mb-5 flex flex-wrap items-center justify-between gap-4 pr-24">
          <div className="[&_h1]:font-head [&_h1]:text-2xl [&_h1]:font-semibold [&_h1]:text-ink">
            <h1 className="flex items-center gap-2"><span className="text-accent"><RailItemIcon itemKey="cameras" /></span>{title}</h1>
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


const AUTH_INTELLIGENCE_COPY = {
  en: {
    label: 'Fleet intelligence',
    title: 'A clearer picture for every decision.',
    intro: 'Bring your fleet information together and focus on what needs attention.',
    steps: [
      ['Connect your fleet', 'Bring vehicle, driver and dispatch records together, with supported provider data when connected.'],
      ['See the signals', 'Review fleet status, compliance, maintenance and alerts in one place.'],
      ['Ask Atonda', 'Ask questions about available vehicles, drivers, trips and alerts in your workspace.'],
      ['Decide with context', 'Use AI-assisted insights to help prioritize your next action.'],
    ],
    note: 'Insights depend on available data and connected providers.',
    mobile: 'How fleet intelligence works',
  },
  fr: {
    label: 'Intelligence de flotte',
    title: 'Une vision plus claire pour chaque decision.',
    intro: "Rassemblez les informations de votre flotte et concentrez-vous sur l'essentiel.",
    steps: [
      ['Connectez votre flotte', 'Rassemblez les dossiers des vehicules, des conducteurs et de la repartition, ainsi que les donnees des fournisseurs connectes.'],
      ['Consultez les signaux', "Suivez l'etat de la flotte, la conformite, la maintenance et les alertes au meme endroit."],
      ['Interrogez Atonda', 'Posez des questions sur les vehicules, conducteurs, trajets et alertes disponibles dans votre espace.'],
      ['Decidez en contexte', "Utilisez les analyses assistees par l'IA pour definir vos priorites."],
    ],
    note: 'Les analyses dependent des donnees disponibles et des fournisseurs connectes.',
    mobile: "Comment fonctionne l'intelligence de flotte",
  },
  es: {
    label: 'Inteligencia de flota',
    title: 'Una vision mas clara para cada decision.',
    intro: 'Reuna la informacion de su flota y concentrese en lo que necesita atencion.',
    steps: [
      ['Conecte su flota', 'Reuna los registros de vehiculos, conductores y despacho, junto con los datos de proveedores conectados.'],
      ['Observe las senales', 'Consulte el estado de la flota, el cumplimiento, el mantenimiento y las alertas en un solo lugar.'],
      ['Pregunte a Atonda', 'Haga preguntas sobre los vehiculos, conductores, viajes y alertas disponibles en su espacio.'],
      ['Decida con contexto', 'Use informacion asistida por IA para priorizar su siguiente accion.'],
    ],
    note: 'La informacion depende de los datos disponibles y los proveedores conectados.',
    mobile: 'Como funciona la inteligencia de flota',
  },
}

function AuthIntelligenceContent({ copy }) {
  return (
    <>
      <span className="auth-intelligence-eyebrow">{copy.label}</span>
      <h2>{copy.title}</h2>
      <p className="auth-intelligence-intro">{copy.intro}</p>
      <ol className="auth-intelligence-steps">
        {copy.steps.map(([title, description], index) => (
          <li key={title}>
            <span className="auth-intelligence-number" aria-hidden="true">0{index + 1}</span>
            <div><h3>{title}</h3><p>{description}</p></div>
          </li>
        ))}
      </ol>
      <p className="auth-intelligence-note">{copy.note}</p>
    </>
  )
}

export function AuthPage({ title, subtitle, children, message, language = 'en', variant = 'login', showIntelligence = false, headingAction }) {
  const copy = getSiteCopy(language)
  const intelligenceCopy = AUTH_INTELLIGENCE_COPY[language] ?? AUTH_INTELLIGENCE_COPY.en
  const headerAction = variant === 'signup' ? copy.signIn : copy.createAnAccount
  const HeaderIcon = variant === 'signup' ? ArrowRightOnRectangleIcon : UserPlusIcon

  return (
    <div className="auth-page">
      <header className="auth-header">
        <Link to="/" className="inline-flex items-center" aria-label="AtondaFleet home">
          <AtondaWordmark className="text-[24px]" textClass="text-[#17262b]" />
        </Link>
        <div className="auth-header-link">
          <span className="auth-header-prompt">{variant === 'signup' ? copy.alreadyHaveAccess : copy.newToAtonda}{' '}</span>
          <Link to={variant === 'signup' ? '/login' : '/signup'} aria-label={headerAction} title={headerAction}>
            <span className="auth-header-action-text">{headerAction}</span>
            <HeaderIcon className="auth-header-icon" aria-hidden="true" />
          </Link>
        </div>
      </header>
      <main className="auth-main">
        <div className={showIntelligence ? 'auth-login-layout' : 'auth-single-layout'}>
          <section className={`auth-card ${variant === 'signup' ? 'auth-card-signup' : ''}`} aria-labelledby="auth-title">
            <div className="auth-card-heading">
              <div>
                <div className="auth-heading-topline">
                  <span className="auth-eyebrow">{copy.authWorkspace}</span>
                  {headingAction}
                </div>
                <h1 id="auth-title">{title}</h1>
                <p>{subtitle}</p>
              </div>
            </div>
            <div className="auth-card-body">
              {children}
              {message && <p role="status" className="auth-message">{message}</p>}
            </div>
          </section>
          {showIntelligence && <>
            <aside className="auth-intelligence" aria-label={intelligenceCopy.label}>
              <AuthIntelligenceContent copy={intelligenceCopy} />
            </aside>
            <details className="auth-intelligence-mobile">
              <summary>{intelligenceCopy.mobile}</summary>
              <div className="auth-intelligence-mobile-content"><AuthIntelligenceContent copy={intelligenceCopy} /></div>
            </details>
          </>}
        </div>
      </main>
    </div>
  )
}

// ─── Root App ─────────────────────────────────────────────────────────────────
