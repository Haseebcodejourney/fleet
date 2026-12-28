import { useEffect, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { apiRequest, downloadDocument } from './appShared'
import { ProfileDetails, RecordCard } from './RecordProfiles'

const field = 'min-w-0 w-full rounded-md border border-border bg-dark/40 px-3 py-2 text-sm text-ink'
const button = 'rounded-md border border-border bg-card px-3 py-2 text-sm font-semibold text-ink disabled:opacity-45'
const reportNames = {
  compliance: 'Compliance',
  'vehicle-exceptions': 'Vehicle exceptions',
  'driver-compliance': 'Driver compliance',
  maintenance: 'Maintenance',
}
const statuses = ['compliant', 'expiring_soon', 'expired', 'missing', 'missing_expiry', 'pending', 'rejected',
  'not_configured', 'open', 'acknowledged', 'completed', 'overdue', 'due', 'upcoming', 'inactive', 'unknown']
const emptyFilters = { depot_id: '', vehicle_id: '', driver_id: '', from_date: '', to_date: '', status: '' }
const label = (value) => value === 'pending' ? 'Awaiting verification'
  : value === 'not_configured' ? 'Not Configured' : String(value).replaceAll('_', ' ')
const cellValue = (key, value) => value == null ? 'Not recorded'
  : key === 'status' || key === 'kind' ? label(value) : value
const columns = [
  ['source', 'Source'], ['source_id', 'Source ID'], ['kind', 'Type'], ['record_id', 'Record ID'],
  ['record_name', 'Vehicle / driver'], ['depot', 'Depot'], ['date', 'Expiry / event / due date'], ['status', 'Status'],
  ['detail', 'Detail'], ['cost', 'Cost (raw)'],
]

function reportPath(selection, exportCsv = false) {
  const params = new URLSearchParams()
  Object.entries(selection.filters).forEach(([key, value]) => { if (value) params.set(key, value) })
  if (exportCsv) params.set('export', 'true')
  const query = params.toString()
  return `/reports/${selection.kind}${query ? `?${query}` : ''}`
}

function reportProfilePath(selection, row) {
  const params = new URLSearchParams()
  Object.entries(selection.filters).forEach(([key, value]) => { if (value) params.set(key, value) })
  params.set('profile_source', row.source)
  params.set('profile_source_id', row.source_id == null ? '' : String(row.source_id))
  params.set('profile_kind', row.kind)
  params.set('profile_record_id', String(row.record_id))
  return `/compliance/reports/${selection.kind}?${params}`
}

export function FleetReportProfile({ token }) {
  const navigate = useNavigate()
  const location = useLocation()
  const { reportType } = useParams()
  const [report, setReport] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    setReport(null); setError('')
    if (!Object.hasOwn(reportNames, reportType)) {
      setError('Unknown report type.')
      return () => { active = false }
    }
    const query = new URLSearchParams(location.search)
    const filters = Object.fromEntries(Object.keys(emptyFilters).map((key) => [key, query.get(key) ?? '']))
    apiRequest(reportPath({ kind: reportType, filters }), { token })
      .then((data) => { if (active) setReport(data) })
      .catch((err) => { if (active) setError(err.message) })
    return () => { active = false }
  }, [token, reportType, location.search])

  const query = new URLSearchParams(location.search)
  const row = report?.records.find((item) => item.source === query.get('profile_source')
    && String(item.source_id ?? '') === query.get('profile_source_id')
    && item.kind === query.get('profile_kind')
    && String(item.record_id) === query.get('profile_record_id'))

  return <section className="space-y-4">
    <button type="button" className="text-sm font-semibold text-accent" onClick={() => navigate('/compliance')}>&larr; Compliance</button>
    <h1 className="font-head text-xl font-semibold">{reportNames[reportType] ?? 'Report'} record</h1>
    {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
    {!report && !error && <p className="text-sm text-muted">Loading report record...</p>}
    {report && !row && <p role="status" className="text-sm text-muted">Record not found or no longer accessible in this report.</p>}
    {row && <>
      <ProfileDetails fields={columns.map(([key, title]) => [title, cellValue(key, row[key])])} />
      <div className="space-y-1 text-sm text-muted">{reportLines(report).map((line, index) => <p key={index}>{line}</p>)}</div>
    </>}
  </section>
}

function reportLines(report) {
  return [
    `Generated at: ${report.generated_at} (UTC)`,
    `Period: ${report.period.from || 'Unbounded'} to ${report.period.to || 'Unbounded'}`,
    `Filters: ${Object.entries(report.filters).map(([key, value]) => `${label(key)}: ${value ?? 'All accessible'}`).join('; ')}`,
    `Data sources: ${report.data_sources.join(', ')}`,
    `Detail rows: ${report.summary.records}; audit events in period: ${report.summary.audit_events_in_period}`,
    `By record type: ${Object.entries(report.summary.by_kind).map(([key, value]) => `${key}: ${value}`).join(', ') || 'None'}`,
    `By status: ${Object.entries(report.summary.by_status).map(([key, value]) => `${label(key)}: ${value}`).join(', ') || 'None'}`,
    ...(report.summary.maintenance_cost_raw === null ? [] : [`Maintenance cost (raw; currency not recorded): ${report.summary.maintenance_cost_raw}`]),
    ...report.notes,
  ]
}

function writePrintDocument(target, report) {
  const doc = target.document
  doc.title = `${reportNames[report.report]} report`
  const style = doc.createElement('style')
  style.textContent = 'body{font:12px sans-serif;margin:20px}table{border-collapse:collapse;width:100%;font-size:10px}th,td{border:1px solid #888;padding:4px;text-align:left;overflow-wrap:anywhere}thead{display:table-header-group}tr{break-inside:avoid}'
  doc.head.appendChild(style)
  const heading = doc.createElement('h1')
  heading.textContent = doc.title
  doc.body.appendChild(heading)
  reportLines(report).forEach((line) => {
    const paragraph = doc.createElement('p')
    paragraph.textContent = line
    doc.body.appendChild(paragraph)
  })
  const table = doc.createElement('table')
  const head = table.createTHead().insertRow()
  columns.forEach(([, name]) => {
    const cell = doc.createElement('th')
    cell.textContent = name
    head.appendChild(cell)
  })
  const body = table.createTBody()
  report.records.forEach((row) => {
    const tr = body.insertRow()
    columns.forEach(([key]) => { tr.insertCell().textContent = cellValue(key, row[key]) })
  })
  doc.body.appendChild(table)
}

export default function FleetReports({ token, refreshKey, initialKind = 'compliance', initialDepotId = '', standalone = false }) {
  const navigate = useNavigate()
  const initialFilters = { ...emptyFilters, depot_id: initialDepotId }
  const [kind, setKind] = useState(initialKind)
  const [filters, setFilters] = useState(initialFilters)
  const [selection, setSelection] = useState({ kind: initialKind, filters: initialFilters })
  const [report, setReport] = useState(null)
  const [depots, setDepots] = useState([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let active = true
    setReport(null); setError('')
    Promise.all([
      apiRequest(reportPath(selection), { token }),
      apiRequest('/compliance/audit/depots', { token }),
    ]).then(([data, depotList]) => {
      if (active) { setReport(data); setDepots(depotList) }
    }).catch((err) => { if (active) setError(err.message) })
    return () => { active = false }
  }, [selection, token, refreshKey])

  async function exportCsv() {
    setBusy(true); setError('')
    try { await downloadDocument(reportPath(selection, true), token, `${selection.kind}.csv`) }
    catch (err) { setError(err.message) }
    finally { setBusy(false) }
  }

  async function printPdf() {
    const target = window.open('', '_blank')
    if (!target) { setError('Allow pop-ups to print or save this report as PDF.'); return }
    target.opener = null
    setBusy(true); setError('')
    try {
      const current = await apiRequest(reportPath(selection), { token })
      writePrintDocument(target, current)
      target.onafterprint = () => target.close()
      target.focus()
      target.print()
    } catch (err) { target.close(); setError(err.message) }
    finally { setBusy(false) }
  }

  return (
    <details open={standalone} className="rounded-xl border border-border bg-card p-4">
      <summary className="cursor-pointer font-semibold">Fleet reports and exports</summary>
      <div className="mt-4 space-y-4">
        <form className="grid min-w-0 gap-3 rounded-xl border border-border p-4 sm:grid-cols-2 lg:grid-cols-3 [&_label]:min-w-0" onSubmit={(event) => {
          event.preventDefault(); setSelection({ kind, filters: { ...filters } })
        }}>
          <div className="sm:col-span-2 lg:col-span-3"><h3 className="font-semibold">Report options</h3><p className="mt-1 text-xs text-muted">Select a report and refine the records included.</p></div>
          <label className="text-sm">Report<select className={field} value={kind} onChange={(e) => setKind(e.target.value)}>
            {Object.entries(reportNames).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
          </select></label>
          <label className="text-sm">Depot<select className={field} value={filters.depot_id} onChange={(e) => setFilters({ ...filters, depot_id: e.target.value })}>
            <option value="">All accessible depots</option>{depots.map((depot) => <option key={depot.id} value={depot.id}>{depot.name}{depot.is_active ? '' : ' (inactive)'}</option>)}
          </select></label>
          <label className="text-sm">Vehicle ID<input className={field} type="number" min="1" value={filters.vehicle_id} onChange={(e) => setFilters({ ...filters, vehicle_id: e.target.value })} /></label>
          <label className="text-sm">Driver ID<input className={field} type="number" min="1" value={filters.driver_id} onChange={(e) => setFilters({ ...filters, driver_id: e.target.value })} /></label>
          <label className="text-sm">From date<input className={field} type="date" value={filters.from_date} onChange={(e) => setFilters({ ...filters, from_date: e.target.value })} /></label>
          <label className="text-sm">To date<input className={field} type="date" value={filters.to_date} onChange={(e) => setFilters({ ...filters, to_date: e.target.value })} /></label>
          <label className="text-sm">Status<select className={field} value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}>
            <option value="">All statuses</option>{statuses.map((status) => <option key={status} value={status}>{label(status)}</option>)}
          </select></label>
          <button className={button} type="submit">Run report</button>
        </form>
        {error && <p role="alert" className="text-sm text-red-300">{String(error)}</p>}
        {report && <>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="mr-auto font-semibold">{reportNames[report.report]} report</h3>
            <button type="button" className={button} disabled={busy} onClick={exportCsv}>Export CSV</button>
            <button type="button" className={button} disabled={busy} onClick={printPdf}>Print / Save as PDF</button>
          </div>
          <p className="text-sm text-muted">Exports regenerate current data and may differ from the displayed snapshot.</p>
          <div className="space-y-1 text-sm text-muted">{reportLines(report).map((line, index) => <p key={index}>{line}</p>)}</div>
          <div className="grid gap-3 sm:grid-cols-2 2xl:hidden">{report.records.map((row, index) => <RecordCard key={`${row.source}:${row.source_id ?? index}:${row.record_id}`} title={cellValue('record_name', row.record_name)} description={`${cellValue('source', row.source)} · ${cellValue('status', row.status)}`} meta={cellValue('date', row.date)} onClick={() => navigate(reportProfilePath(selection, row))} />)}</div>
          <div className="hidden overflow-x-auto rounded border border-border 2xl:block"><table className="w-full min-w-[1000px] text-left text-sm">
            <thead><tr className="border-b border-border">{columns.map(([, title]) => <th className="p-2" key={title}>{title}</th>)}</tr></thead>
            <tbody>{report.records.map((row, index) => <tr key={`${row.source}:${row.source_id ?? index}:${row.record_id}`} className="border-b border-border/50">
              {columns.map(([key]) => <td key={key} className="p-2">{cellValue(key, row[key])}</td>)}
            </tr>)}</tbody>
          </table></div>
          {!report.records.length && <p className="rounded border border-border p-3 text-sm text-muted">No records match the selected filters.</p>}
        </>}
        {!report && !error && <p className="text-sm text-muted">Loading report...</p>}
      </div>
    </details>
  )
}
