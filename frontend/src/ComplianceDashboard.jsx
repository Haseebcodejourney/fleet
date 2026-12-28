import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { apiRequest, downloadDocument } from './appShared'
import ComplianceAuditCentre from './ComplianceAuditCentre'
import FleetReports from './FleetReports'
import { ProfileDetails, RecordCard } from './RecordProfiles'

const field = 'min-w-0 w-full rounded-md border border-border bg-dark/40 px-3 py-2 text-sm text-ink'
const button = 'rounded-md border border-border bg-card px-3 py-2 text-sm font-semibold text-ink disabled:opacity-45'
const label = (value) => value === 'pending' ? 'awaiting verification' : String(value ?? '').replaceAll('_', ' ')
const reviewDate = (value) => new Date(/(Z|[+-]\d\d:\d\d)$/.test(value) ? value : `${value}Z`)
  .toLocaleString(undefined, { timeZone: 'UTC', timeZoneName: 'short' })
const recordKey = (record) => `${record.kind}:${record.id}`
const rowKey = (row) => `${row.kind}:${row.record_id}:${row.doc_type}`

function DepotSelect({ depots, value, onChange, single = false }) {
  return (
    <select className={field} multiple={!single} value={single ? (value[0] ?? '') : value.map(String)}
      onChange={(event) => onChange(single ? (event.target.value ? [Number(event.target.value)] : []) : Array.from(event.target.selectedOptions, (option) => Number(option.value)))}>
      {single && <option value="">No depot</option>}
      {depots.filter((depot) => depot.is_active).map((depot) => <option key={depot.id} value={depot.id}>{depot.name}</option>)}
    </select>
  )
}

function RequirementEditor({ items, setItems }) {
  function change(index, patch) {
    setItems((current) => current.map((item, i) => i === index ? { ...item, ...patch } : item))
  }
  return (
    <div className="space-y-2">
      {items.map((item, index) => (
        <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_120px_auto_auto]" key={index}>
          <label className="text-xs">Document type<input className={field} required maxLength={80} value={item.doc_type} onChange={(event) => change(index, { doc_type: event.target.value })} /></label>
          <label className="text-xs">Warning days<input className={field} type="number" min="0" max="3650" required value={item.warning_days} onChange={(event) => change(index, { warning_days: event.target.value })} /></label>
          <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={item.expiry_required} onChange={(event) => change(index, { expiry_required: event.target.checked })} />Expiry required</label>
          <button type="button" className={button} onClick={() => setItems((current) => current.filter((_, i) => i !== index))}>Remove</button>
        </div>
      ))}
      <button type="button" className={button} onClick={() => setItems((current) => [...current, { doc_type: '', warning_days: 30, expiry_required: true }])}>Add document type</button>
      {!items.length && <p className="text-xs text-muted">No requirements means Not Configured, not compliant.</p>}
    </div>
  )
}

function DocumentActions({ row, permissions, token, run }) {
  const [file, setFile] = useState(null)
  const [expiry, setExpiry] = useState(row.expiry_date ?? '')
  const [note, setNote] = useState('')
  async function upload(event) {
    event.preventDefault()
    if (!file) return
    const body = new FormData()
    body.append('doc_type', row.doc_type)
    if (expiry) body.append('expiry_date', expiry)
    body.append('file', file)
    const path = row.kind === 'driver' ? `/drivers/${row.record_id}/documents` : `/compliance/documents/vehicle/${row.record_id}`
    const form = event.target
    const saved = await run(() => apiRequest(path, { method: 'POST', token, body }), 'Document uploaded and awaiting verification.')
    if (saved) { setFile(null); form.reset() }
  }
  return (
    <section className="space-y-3 rounded-xl border border-border bg-card p-4">
      <h3 className="font-semibold">{row.name} · {label(row.doc_type)}</h3>
      <p className="text-sm text-muted">Status: {label(row.status)}{row.document_id ? ` · Verification: ${label(row.verification_status)}` : ''}</p>
      <p className="text-sm text-muted">Expiry: {row.expiry_date || 'Not recorded'} · {row.required ? 'Required' : 'Optional'}</p>
      {row.review_note && <p className="text-sm text-muted">Review note: {row.review_note}</p>}
      {row.reviewed_by_user_id && row.reviewed_at && <p className="text-sm text-muted">Reviewed by user #{row.reviewed_by_user_id} · {reviewDate(row.reviewed_at)}</p>}
      {row.document_id && <button className={button} type="button" onClick={() => run(
        () => downloadDocument(`/compliance/documents/${row.kind}/${row.document_id}/file`, token, row.filename),
        'Document downloaded.',
      )}>Open / download PDF</button>}
      {!permissions.read_only && <>
        <form className="grid gap-2 sm:grid-cols-2" onSubmit={upload}>
          <label className="text-sm">Expiry date<input className={field} type="date" value={expiry} onChange={(event) => setExpiry(event.target.value)} /></label>
          <label className="text-sm">PDF file (maximum 10 MB)<input className={field} required type="file" accept=".pdf,application/pdf" onChange={(event) => setFile(event.target.files[0] ?? null)} /></label>
          <button className={button} type="submit">{row.document_id ? 'Replace document' : 'Upload document'}</button>
        </form>
        <p className="text-xs text-muted">Uploading a replacement requires a new review.</p>
      </>}
      {row.document_id && permissions.manage && !permissions.read_only && <button className={button} type="button" onClick={() => run(
        () => apiRequest(`/compliance/documents/${row.kind}/${row.document_id}`, { method: 'PATCH', token, body: { expiry_date: expiry || null } }),
        'Document information saved; verification reset.',
      )}>Update expiry date</button>}
      {row.document_id && row.can_review && !permissions.read_only && <div className="space-y-2 border-t border-border pt-3">
        <label className="block text-sm">Review note (required to reject)<input className={field} maxLength={1000} value={note} onChange={(event) => setNote(event.target.value)} /></label>
        <div className="flex flex-wrap gap-2">
          {['verified', 'rejected'].map((status) => <button key={status} className={button} type="button" disabled={status === 'rejected' && !note.trim()} onClick={async () => {
            const saved = await run(
            () => apiRequest(`/compliance/documents/${row.kind}/${row.document_id}/review`, { method: 'POST', token, body: { status, note: note || null, revision: row.revision } }),
            `Document ${status}.`,
            )
            if (saved) setNote('')
          }}>{status === 'verified' ? 'Verify' : 'Reject'}</button>)}
        </div>
      </div>}
    </section>
  )
}

function ComplianceAdmin({ data, depots, users, templates, token, run }) {
  const [section, setSection] = useState('')
  const [record, setRecord] = useState('')
  const [requirements, setRequirements] = useState([])
  const [recordDepots, setRecordDepots] = useState([])
  const [depotName, setDepotName] = useState('')
  const [editingDepot, setEditingDepot] = useState('')
  const [userId, setUserId] = useState('')
  const [userRole, setUserRole] = useState('')
  const [userRoleExpiresAt, setUserRoleExpiresAt] = useState('')
  const [userDepots, setUserDepots] = useState([])
  const [templateId, setTemplateId] = useState('')
  const [templateName, setTemplateName] = useState('')
  const [templateKind, setTemplateKind] = useState('vehicle')
  const [templateItems, setTemplateItems] = useState([])
  const [applyIds, setApplyIds] = useState([])
  const selectedRecord = data.records.find((item) => recordKey(item) === record)

  useEffect(() => {
    const current = data.records.find((item) => recordKey(item) === record)
    if (!current) { setRequirements([]); setRecordDepots([]); return }
    setRequirements(data.documents.filter((item) => item.required && item.kind === current.kind && item.record_id === current.id)
      .map((item) => ({ doc_type: item.doc_type, warning_days: item.warning_days, expiry_required: item.expiry_required })))
    setRecordDepots(current.depot_ids)
  }, [record, data])

  function chooseUser(id) {
    setUserId(id)
    const user = users.find((item) => String(item.id) === id)
    setUserRole(user?.compliance_role ?? '')
    const expiresAt = user?.compliance_role_expires_at
    const localExpiry = expiresAt ? new Date(new Date(expiresAt).getTime() - new Date(expiresAt).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : ''
    setUserRoleExpiresAt(localExpiry)
    setUserDepots(user?.depots.filter((depot) => depot.is_active).map((depot) => depot.id) ?? [])
  }
  function chooseTemplate(id) {
    setTemplateId(id)
    const template = templates.find((item) => String(item.id) === id)
    setTemplateName(template?.name ?? '')
    setTemplateKind(template?.kind ?? 'vehicle')
    setTemplateItems(template?.requirements.map((item) => ({ ...item })) ?? [])
    setApplyIds([])
  }
  const requirementPayload = (items) => items.map((item) => ({ ...item, warning_days: Number(item.warning_days) }))
  return (
    <details className="rounded-xl border border-border bg-card p-4">
      <summary className="cursor-pointer font-semibold">Compliance administration</summary>
      <div className="mt-4 grid gap-6">
        <div className="grid gap-3 sm:grid-cols-2" aria-label="Administration forms">
          {[
            ['depots', 'Depots', 'Create and manage depot locations.'],
            ['access', 'User compliance permissions', 'Set reviewer roles and depot access.'],
            ['requirements', 'Record depots and requirements', 'Configure documents for a vehicle or driver.'],
            ['templates', 'Requirement templates', 'Create reusable document requirements.'],
          ].map(([id, title, description]) => <button key={id} type="button" aria-pressed={section === id} onClick={() => setSection(section === id ? '' : id)} className={`min-w-0 rounded-xl border p-4 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${section === id ? 'border-accent bg-accent/5' : 'border-border bg-card hover:border-accent'}`}>
            <span className="block font-semibold text-ink">{title}</span><span className="mt-1 block text-sm text-muted">{description}</span>
          </button>)}
        </div>
        <section hidden={section !== 'depots'} className="space-y-3 border-b border-border pb-5">
          <h3 className="font-semibold">Depots</h3>
          <form className="flex flex-wrap gap-2" onSubmit={(event) => {
            event.preventDefault()
            const path = editingDepot ? `/compliance-access/depots/${editingDepot}` : '/compliance-access/depots'
            run(() => apiRequest(path, { method: editingDepot ? 'PATCH' : 'POST', token, body: { name: depotName } }), 'Depot saved.')
          }}>
            <label className="min-w-0 flex-1 text-sm sm:min-w-48">Depot name<input className={field} required maxLength={120} value={depotName} onChange={(event) => setDepotName(event.target.value)} /></label>
            <button className={button} type="submit">{editingDepot ? 'Rename depot' : 'Create depot'}</button>
            {editingDepot && <button className={button} type="button" onClick={() => { setEditingDepot(''); setDepotName('') }}>New depot</button>}
          </form>
          <div className="space-y-2">{depots.map((depot) => <div key={depot.id} className="flex flex-wrap items-center gap-2 text-sm">
            <span className="flex-1">{depot.name} ({depot.is_active ? 'Active' : 'Inactive'})</span>
            <button className={button} type="button" onClick={() => { setEditingDepot(String(depot.id)); setDepotName(depot.name) }}>Edit</button>
            <button className={button} type="button" disabled={userRole === 'auditor' && (!userRoleExpiresAt || !userDepots.length)} onClick={() => run(
              () => apiRequest(`/compliance-access/depots/${depot.id}`, { method: 'PATCH', token, body: { is_active: !depot.is_active } }),
              'Depot status updated.',
            )}>{depot.is_active ? 'Deactivate' : 'Reactivate'}</button>
          </div>)}</div>
        </section>

        <section hidden={section !== 'access'} className="space-y-3 border-b border-border pb-5">
          <h3 className="font-semibold">User compliance permissions</h3>
          <label className="block text-sm">Workspace user<select className={field} value={userId} onChange={(event) => chooseUser(event.target.value)}>
            <option value="">Select a user</option>{users.map((user) => <option key={user.id} value={user.id}>{user.full_name} · {user.email} · {user.role}</option>)}
          </select></label>
          {userId && <>
            <label className="block text-sm">Additional compliance role<select className={field} value={userRole} onChange={(event) => setUserRole(event.target.value)}>
              <option value="">None</option><option value="officer">Compliance Officer</option><option value="supervisor">Depot Supervisor</option><option value="executive">Executive (read-only workspace)</option><option value="auditor">External auditor (read-only, depot scoped)</option>
            </select></label>
            <label className="block text-sm">Assigned depots (select multiple)<DepotSelect depots={depots} value={userDepots} onChange={setUserDepots} /></label>
            {userRole === 'auditor' && <label className="block text-sm">Auditor access expires<input className={field} type="datetime-local" required value={userRoleExpiresAt} onChange={(event) => setUserRoleExpiresAt(event.target.value)} /></label>}
            <button className={button} type="button" onClick={() => run(
              () => apiRequest(`/compliance-access/users/${userId}`, { method: 'PUT', token, body: {
                compliance_role: userRole || null, depot_ids: userDepots,
                expires_at: userRole === 'auditor' ? new Date(userRoleExpiresAt).toISOString() : null,
              } }),
              'User access updated.',
            )}>Save user access</button>
          </>}
        </section>

        <section hidden={section !== 'requirements'} className="space-y-3 border-b border-border pb-5">
          <h3 className="font-semibold">Record depots and requirements</h3>
          <label className="block text-sm">Vehicle or driver<select className={field} value={record} onChange={(event) => setRecord(event.target.value)}>
            <option value="">Select a record</option>{data.records.map((item) => <option key={recordKey(item)} value={recordKey(item)}>{label(item.kind)} · {item.name} · {label(item.status)}</option>)}
          </select></label>
          {selectedRecord && <>
            <label className="block text-sm">{selectedRecord.kind === 'vehicle' ? 'Primary depot' : 'Assigned depots (select multiple)'}
              <DepotSelect depots={depots} value={recordDepots} onChange={setRecordDepots} single={selectedRecord.kind === 'vehicle'} />
            </label>
            <button className={button} type="button" onClick={() => run(
              () => apiRequest(`/compliance-access/${selectedRecord.kind}/${selectedRecord.id}/depots`, { method: 'PUT', token, body: { depot_ids: recordDepots } }),
              'Record depots saved.',
            )}>Save depot assignment</button>
            <form className="space-y-3" onSubmit={(event) => {
              event.preventDefault()
              run(() => apiRequest(`/compliance/requirements/${selectedRecord.kind}/${selectedRecord.id}`, { method: 'PUT', token, body: { requirements: requirementPayload(requirements) } }), 'Requirements saved.')
            }}>
              <RequirementEditor items={requirements} setItems={setRequirements} />
              <button className={button} type="submit">Save requirements</button>
            </form>
          </>}
        </section>

        <section hidden={section !== 'templates'} className="space-y-3">
          <h3 className="font-semibold">Requirement templates</h3>
          <label className="block text-sm">Template<select className={field} value={templateId} onChange={(event) => chooseTemplate(event.target.value)}>
            <option value="">New template</option>{templates.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.kind}</option>)}
          </select></label>
          <form className="space-y-3" onSubmit={(event) => {
            event.preventDefault()
            run(() => apiRequest(templateId ? `/compliance/templates/${templateId}` : '/compliance/templates', {
              method: templateId ? 'PUT' : 'POST', token,
              body: { name: templateName, kind: templateKind, requirements: requirementPayload(templateItems) },
            }), 'Template saved.')
          }}>
            <label className="block text-sm">Name<input className={field} required maxLength={120} value={templateName} onChange={(event) => setTemplateName(event.target.value)} /></label>
            <label className="block text-sm">Record type<select className={field} disabled={Boolean(templateId)} value={templateKind} onChange={(event) => { setTemplateKind(event.target.value); setApplyIds([]) }}>
              <option value="vehicle">Vehicle</option><option value="driver">Driver</option>
            </select></label>
            <RequirementEditor items={templateItems} setItems={setTemplateItems} />
            <button className={button} type="submit">Save template</button>
          </form>
          {templateId && <>
            <label className="block text-sm">Apply to records (select multiple; replaces current requirements)
              <select className={field} multiple value={applyIds} onChange={(event) => setApplyIds(Array.from(event.target.selectedOptions, (option) => option.value))}>
                {data.records.filter((item) => item.kind === templateKind).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>
            <button className={button} type="button" disabled={!applyIds.length} onClick={() => run(
              () => apiRequest(`/compliance/templates/${templateId}/apply`, { method: 'POST', token, body: { record_ids: applyIds.map(Number) } }),
              'Template applied.',
            )}>Apply saved template</button>
          </>}
        </section>
      </div>
    </details>
  )
}

export default function ComplianceDashboard({ token, onPermissions }) {
  const navigate = useNavigate()
  const { kind: profileKind, recordId: profileRecordId, docType: profileDocType } = useParams()
  const [data, setData] = useState(null)
  const [depots, setDepots] = useState([])
  const [users, setUsers] = useState([])
  const [templates, setTemplates] = useState([])
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [auditVersion, setAuditVersion] = useState(0)
  const [filters, setFilters] = useState({ vehicle: '', driver: '', type: '', status: '' })
  const requestId = useRef(0)
  const load = useCallback(async () => {
    const request = ++requestId.current
    const next = await apiRequest('/compliance/dashboard', { token })
    let adminData = [[], [], []]
    if (next.permissions.admin) {
      adminData = await Promise.all(['/compliance-access/depots', '/compliance-access/users', '/compliance/templates'].map((path) => apiRequest(path, { token })))
    }
    if (request !== requestId.current) return
    setData(next); setDepots(adminData[0]); setUsers(adminData[1]); setTemplates(adminData[2])
    onPermissions(next.permissions)
  }, [token, onPermissions])
  useEffect(() => {
    let active = true
    setData(null)
    setError('')
    onPermissions(null)
    load().catch((err) => { if (active) setError(err.message) })
    return () => { active = false; requestId.current += 1 }
  }, [load, onPermissions])
  const run = async (action, success) => {
    setBusy(true); setError(''); setMessage('')
    try { await action(); await load(); setAuditVersion((version) => version + 1); setMessage(success); return true }
    catch (err) { setError(err.message); return false }
    finally { setBusy(false) }
  }
  const rows = useMemo(() => (data?.documents ?? []).filter((row) => (
    (!filters.vehicle || (row.kind === 'vehicle' && String(row.record_id) === filters.vehicle))
    && (!filters.driver || (row.kind === 'driver' && String(row.record_id) === filters.driver))
    && (!filters.type || row.doc_type === filters.type)
    && (!filters.status || (
      ['pending', 'rejected'].includes(filters.status) ? row.verification_status === filters.status
        : ['expired', 'expiring_soon'].includes(filters.status) ? row.expiry_status === filters.status
          : row.status === filters.status
    ))
  )), [data, filters])
  const selectedRow = data?.documents.find((row) => row.kind === profileKind && String(row.record_id) === profileRecordId && row.doc_type === profileDocType)
  const openDocument = (row) => navigate(`/compliance/documents/${encodeURIComponent(row.kind)}/${encodeURIComponent(row.record_id)}/${encodeURIComponent(row.doc_type)}`)
  const metrics = data ? [
    ['Total vehicles', data.summary.total_vehicles], ['Compliant vehicles', data.summary.compliant_vehicles],
    ['Expiring soon', data.summary.expiring_soon], ['Expired', data.summary.expired],
    ['Missing', data.summary.missing], ['Awaiting verification', data.summary.awaiting_verification],
  ] : []
  if (profileKind) {
    return <section className="min-w-0 space-y-4" aria-label="Document profile">
      <button type="button" className="text-sm font-semibold text-accent" onClick={() => navigate('/compliance')}>&larr; Compliance</button>
      {error && <p role="alert" className="rounded border border-red-400/40 p-3 text-sm text-red-300">{String(error)}</p>}
      {message && <p role="status" className="text-sm text-green">{message}</p>}
      {!data && !error && <p className="text-sm text-muted">Loading document...</p>}
      {data && (selectedRow
        ? <fieldset disabled={busy} className="space-y-4">
          <h1 className="font-head text-xl font-semibold">{selectedRow.name} · {label(selectedRow.doc_type)}</h1>
          <ProfileDetails fields={[
            ['Record type', label(selectedRow.kind)], ['Document type', label(selectedRow.doc_type)],
            ['Requirement', selectedRow.required ? 'Required' : 'Optional'], ['Status', label(selectedRow.status)],
            ['Expiry', selectedRow.expiry_date], ['Expiry status', selectedRow.expiry_status ? label(selectedRow.expiry_status) : null],
            ['Verification', selectedRow.verification_status ? label(selectedRow.verification_status) : null], ['Filename', selectedRow.filename],
            ['Expiry required', selectedRow.expiry_required === null || selectedRow.expiry_required === undefined ? null : selectedRow.expiry_required ? 'Yes' : 'No'],
            ['Warning days', selectedRow.warning_days], ['Reviewed by', selectedRow.reviewed_by_user_id ? `User #${selectedRow.reviewed_by_user_id}` : null],
            ['Reviewed at', selectedRow.reviewed_at ? reviewDate(selectedRow.reviewed_at) : null], ['Review note', selectedRow.review_note],
          ]} />
          <DocumentActions key={`${rowKey(selectedRow)}:${selectedRow.document_id ?? 'missing'}`} row={selectedRow} permissions={data.permissions} token={token} run={run} />
        </fieldset>
        : <p role="status" className="text-sm text-muted">Document not found or no longer accessible.</p>)}
    </section>
  }
  return (
    <section className="min-w-0 space-y-4" aria-label="Document compliance dashboard">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-head text-xl font-semibold">Document compliance</h2><p className="text-sm text-muted">Vehicle and driver requirements are assessed separately. A verified document expiring soon is still counted as compliant until it expires.</p></div>
        <button className={button} disabled={busy} type="button" onClick={() => run(async () => {}, 'Compliance data refreshed.')}>Refresh</button></div>
      {error && <p role="alert" className="rounded border border-red-400/40 p-3 text-sm text-red-300">{String(error)}</p>}
      {message && <p role="status" className="text-sm text-green">{message}</p>}
      {!data && !error && <p className="text-sm text-muted">Loading compliance records...</p>}
      {data && <fieldset disabled={busy} className="min-w-0 space-y-4">
        {data.permissions.read_only && <p className="rounded-lg border border-accent/30 bg-accent/5 p-3 text-sm text-muted">Read-only compliance and reporting access. Other fleet modules continue to use their existing permissions.</p>}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">{metrics.map(([name, count]) => <article key={name} className="min-w-0 rounded-xl border border-border bg-card p-3 sm:p-4"><p className="text-xs uppercase text-muted">{name}</p><strong className="mt-2 block text-2xl">{count}</strong></article>)}</div>
        <div className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-4 [&_label]:min-w-0">
          {['vehicle', 'driver'].map((kind) => <label key={kind} className="text-sm capitalize">{kind}<select className={field} value={filters[kind]} onChange={(event) => setFilters((current) => ({ ...current, [kind]: event.target.value, [kind === 'vehicle' ? 'driver' : 'vehicle']: '' }))}>
            <option value="">All {kind}s</option>{data.records.filter((item) => item.kind === kind).map((item) => <option key={item.id} value={item.id}>{item.name} · {label(item.status)}</option>)}
          </select></label>)}
          <label className="text-sm">Document type<select className={field} value={filters.type} onChange={(event) => setFilters((current) => ({ ...current, type: event.target.value }))}>
            <option value="">All types</option>{[...new Set(data.documents.map((row) => row.doc_type))].sort().map((type) => <option key={type} value={type}>{label(type)}</option>)}
          </select></label>
          <label className="text-sm">Status<select className={field} value={filters.status} onChange={(event) => setFilters((current) => ({ ...current, status: event.target.value }))}>
            <option value="">All statuses</option>{['compliant', 'expiring_soon', 'expired', 'missing', 'missing_expiry', 'pending', 'rejected'].map((status) => <option key={status} value={status}>{status === 'pending' ? 'Awaiting verification' : label(status)}</option>)}
          </select></label>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 2xl:hidden">{rows.map((row) => <RecordCard key={rowKey(row)} title={`${row.name} (${row.kind})`} description={`${label(row.doc_type)}${!row.required ? ' (optional)' : ''}`} meta={`${label(row.status)} · ${row.expiry_date || 'No expiry recorded'}`} onClick={() => openDocument(row)} />)}</div>
        <div className="hidden overflow-x-auto rounded-xl border border-border 2xl:block"><table className="w-full min-w-[700px] text-left text-sm"><thead><tr className="border-b border-border">{['Vehicle or driver', 'Document type', 'Expiry', 'Status', 'Verification', ''].map((heading, index) => <th key={index} className="p-3">{heading}</th>)}</tr></thead>
          <tbody>{rows.map((row) => <tr key={rowKey(row)} className="border-b border-border/50"><td className="p-3">{row.name} <span className="text-muted">({row.kind})</span></td><td className="p-3">{label(row.doc_type)}{!row.required && ' (optional)'}</td><td className="p-3">{row.expiry_date || '—'}</td><td className="p-3 capitalize">{label(row.status)}{row.expiry_status === 'expiring_soon' && row.status !== 'expiring_soon' ? ' · expiring soon' : ''}</td><td className="p-3 capitalize">{row.verification_status ? label(row.verification_status) : '—'}</td><td className="p-3"><button className={button} type="button" onClick={() => openDocument(row)}>Open</button></td></tr>)}</tbody>
        </table></div>
        {!rows.length && <p className="rounded-xl border border-border p-4 text-sm text-muted">No document records match. Unconfigured records are listed below.</p>}
        <details className="rounded-xl border border-border p-4"><summary className="cursor-pointer font-semibold">Vehicle and driver assessment</summary><ul className="mt-3 space-y-1 text-sm">{data.records.map((item) => <li key={recordKey(item)}>{item.name} ({item.kind}): <span className="capitalize">{label(item.status)}</span></li>)}</ul>{!data.records.length && <p className="text-sm text-muted">No accessible records.</p>}</details>
        <ComplianceAuditCentre token={token} refreshKey={auditVersion} canCorrect={data.permissions.verify} />
        <FleetReports token={token} refreshKey={auditVersion} />
        {data.permissions.admin && <ComplianceAdmin data={data} depots={depots} users={users} templates={templates} token={token} run={run} />}
      </fieldset>}
    </section>
  )
}
