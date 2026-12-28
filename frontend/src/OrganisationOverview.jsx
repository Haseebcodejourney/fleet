import { useEffect, useState } from 'react'
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { apiRequest } from './appShared'
import { useT } from './appContexts'
import { FleetPortalRail } from './AppShellComponents'
import { RailItemIcon } from './AppIcons'
import FleetReports from './FleetReports'

const reportNames = {
  compliance: 'Compliance',
  'vehicle-exceptions': 'Vehicle exceptions',
  'driver-compliance': 'Driver compliance',
  maintenance: 'Maintenance',
}

export default function OrganisationOverview({ token, handleLogout }) {
  const [railCollapsed, setRailCollapsed] = useState(false)
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)
  const location = useLocation()
  const navigate = useNavigate()
  const t = useT()

  useEffect(() => {
    let active = true
    setData(null)
    setError('')
    apiRequest('/reports/overview', { token })
      .then((result) => { if (active) setData(result) })
      .catch((err) => { if (active) setError(err.message || t('Unable to load organisation overview')) })
    return () => { active = false }
  }, [token, reload, t])

  return (
    <div className="grid h-svh min-h-0 grid-cols-[auto_minmax(0,1fr)] overflow-hidden bg-portal-deep text-ink">
      <FleetPortalRail railCollapsed={railCollapsed} setRailCollapsed={setRailCollapsed} currentPath={location.pathname} navigate={navigate} handleLogout={handleLogout} />
      <main className="min-h-0 overflow-y-auto p-4 sm:p-6">
        <div className="mx-auto max-w-7xl space-y-5 pb-10">
          <header className="flex flex-wrap items-start justify-between gap-3 pr-24">
            <div>
              <p className="font-head text-[10px] font-bold uppercase tracking-[0.16em] text-[#FF4B2B]">{t('Organisation')}</p>
              <h1 className="mt-1 flex items-center gap-2 font-head text-2xl font-semibold"><span className="text-accent"><RailItemIcon itemKey="organisation" /></span>{t('Organisation overview')}</h1>
              <p className="mt-1 max-w-2xl text-sm text-muted">{t('Fleet and compliance status grouped by accessible depot.')}</p>
            </div>
            <button type="button" className="rounded-lg border border-border px-3 py-2 text-sm font-semibold" onClick={() => setReload((value) => value + 1)}>{t('Refresh')}</button>
          </header>

          {data?.read_only && <p className="rounded-xl border border-accent/30 bg-accent/5 p-3 text-sm text-muted">{t('Read-only compliance and reporting permission. Other fleet modules continue to use their existing permissions.')}</p>}
          {error && <p role="alert" className="rounded-xl border border-red-400/40 bg-red-500/10 p-3 text-sm text-red-300">{error}</p>}
          {!data && !error && <p className="rounded-xl border border-border bg-card p-5 text-sm text-muted">{t('Loading organisation overview…')}</p>}

          {data && <>
            <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5" aria-label="Organisation totals">
              {[
                ['Accessible depots', data.summary.depots],
                ['Fleet vehicles', data.summary.vehicles],
                ['Active vehicles', data.summary.active_vehicles],
                ['Drivers', data.summary.drivers],
                ['Records needing attention', data.summary.records_needing_attention],
              ].map(([label, count]) => (
                <article key={label} className="rounded-xl border border-border bg-card p-4">
                  <p className="text-xs uppercase tracking-wide text-muted">{t(label)}</p>
                  <strong className="mt-2 block font-head text-2xl">{count}</strong>
                </article>
              ))}
            </section>

            {data.depots.length === 0 && <p className="rounded-xl border border-border bg-card p-5 text-sm text-muted">{t('No active depots are available in your assigned scope.')}</p>}
            <section className="space-y-4" aria-label="Depot summaries">
              {data.depots.map((depot) => (
                <article key={depot.id} className="overflow-hidden rounded-2xl border border-border bg-card">
                  <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-4">
                    <div><h2 className="font-head text-lg font-semibold">{depot.name}</h2><p className="text-xs text-muted">{t('{v} vehicles · {d} drivers', { v: depot.fleet.vehicles, d: depot.fleet.drivers })}</p></div>
                    <button type="button" className="rounded-lg border border-border px-3 py-2 text-xs font-semibold hover:border-[#FF4B2B]" onClick={() => navigate(`/compliance/reports/compliance?depot_id=${depot.id}`)}>{t('Open depot report')}</button>
                  </header>
                  <div className="grid gap-4 p-4 lg:grid-cols-2">
                    <section>
                      <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">{t('Fleet')}</h3>
                      {depot.vehicles.length ? <ul className="divide-y divide-border/60">
                        {depot.vehicles.map((vehicle) => <li key={vehicle.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                          <button type="button" className="font-semibold text-accent hover:underline" onClick={() => navigate(`/vehicles/${vehicle.id}`)}>{vehicle.name}</button>
                          <span className="text-xs capitalize text-muted">{t(vehicle.status.replaceAll('_', ' '))}</span>
                        </li>)}
                      </ul> : <p className="text-sm text-muted">{t('No vehicles assigned to this depot.')}</p>}
                      {depot.drivers.length > 0 && <div className="mt-3 border-t border-border/60 pt-3">
                        <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">{t('Drivers')}</h4>
                        <ul className="flex flex-wrap gap-2">{depot.drivers.map((driver) => <li key={driver.id}>
                          <button type="button" className="rounded-full border border-border px-3 py-1 text-xs hover:border-[#FF4B2B]" onClick={() => navigate(`/drivers/${driver.id}`)}>{driver.name}</button>
                        </li>)}</ul>
                      </div>}
                    </section>
                    <section>
                      <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">{t('Compliance')}</h3>
                      <p className="mb-2 text-sm">{t('{n} records need attention', { n: depot.compliance.records_needing_attention })}</p>
                      <div className="flex flex-wrap gap-2">
                        {Object.entries(depot.compliance.documents_by_status).map(([status, count]) => (
                          <span key={status} className={`rounded-full border px-2.5 py-1 text-xs ${['expired', 'missing', 'missing_expiry', 'rejected', 'pending'].includes(status) ? 'border-red-400/30 text-red-300' : 'border-border text-muted'}`}>{t(status.replaceAll('_', ' '))}: {count}</span>
                        ))}
                        {!Object.keys(depot.compliance.documents_by_status).length && <span className="text-sm text-muted">{t('No compliance requirements or documents recorded.')}</span>}
                      </div>
                      <h3 className="mb-2 mt-4 text-xs font-bold uppercase tracking-wide text-muted">{t('Reports')}</h3>
                      <div className="flex flex-wrap gap-2">{depot.reports.map((report) => (
                        <button key={report.kind} type="button" className="rounded-lg border border-border px-3 py-2 text-xs font-semibold hover:border-[#FF4B2B]" onClick={() => navigate(`/organisation/reports/${report.kind}?depot_id=${depot.id}`)}>{t(reportNames[report.kind])}</button>
                      ))}</div>
                    </section>
                  </div>
                </article>
              ))}
            </section>
            <p className="text-xs text-muted">{data.notes.join(' ')}</p>
          </>}
        </div>
      </main>
    </div>
  )
}

export function OrganisationReportPage({ token }) {
  const { reportType } = useParams()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  return (
    <main className="min-h-svh bg-portal-deep p-4 text-ink sm:p-6">
      <section className="mx-auto max-w-7xl space-y-4">
        <button type="button" className="text-sm font-semibold text-accent" onClick={() => navigate('/organisation')}>&larr; Organisation overview</button>
        <h1 className="font-head text-2xl font-semibold">{reportNames[reportType] ?? 'Report'}</h1>
        <FleetReports token={token} initialKind={reportType} initialDepotId={searchParams.get('depot_id') ?? ''} standalone />
      </section>
    </main>
  )
}
