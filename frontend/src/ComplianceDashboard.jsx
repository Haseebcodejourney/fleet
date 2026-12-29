import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { apiRequest, downloadDocument } from './appShared'
import ComplianceAuditCentre from './ComplianceAuditCentre'
import FleetReports from './FleetReports'
import { ProfileDetails } from './RecordProfiles'
import { RailItemIcon } from './AppIcons'

const field = 'mt-1.5 min-h-11 min-w-0 w-full rounded-xl border border-border bg-dark/40 px-3.5 py-2.5 text-sm text-ink transition hover:border-border-strong focus:border-accent/60 focus:outline-none focus:ring-2 focus:ring-accent/25'
const button = 'inline-flex min-h-10 items-center justify-center rounded-xl border border-border bg-card px-3.5 py-2 font-head text-xs font-semibold text-ink transition hover:-translate-y-px hover:border-border-strong focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:translate-y-0'
const primaryButton = 'inline-flex min-h-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#ff6a4d] to-[#ff4b2b] px-4 py-2 font-head text-xs font-bold text-white shadow-[0_10px_24px_rgba(255,75,43,0.3)] transition hover:-translate-y-px hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:translate-y-0'
const label = (value) => value === 'pending' ? 'awaiting verification' : String(value ?? '').replaceAll('_', ' ')
const reviewDate = (value) => new Date(/(Z|[+-]\d\d:\d\d)$/.test(value) ? value : `${value}Z`)
  .toLocaleString(undefined, { timeZone: 'UTC', timeZoneName: 'short' })
const recordKey = (record) => `${record.kind}:${record.id}`
const rowKey = (row) => `${row.kind}:${row.record_id}:${row.doc_type}`
function AnimatedNumber({ value }) {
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
  return <>{Math.round(display)}</>
}

function HealthDonut({ pct }) {
  const clamped = Math.max(0, Math.min(100, pct))
  const circumference = 2 * Math.PI * 30
  const color = clamped >= 90 ? '#33d17a' : clamped >= 70 ? '#e39a12' : '#f87171'
  return (
    <div className="relative h-[96px] w-[96px] shrink-0">
      <svg viewBox="0 0 76 76" className="h-full w-full -rotate-90" aria-hidden="true">
        <circle cx="38" cy="38" r="30" fill="none" strokeWidth="8" className="stroke-border/60" />
        <circle cx="38" cy="38" r="30" fill="none" strokeWidth="8" strokeLinecap="round" stroke={color}
          strokeDasharray={circumference} strokeDashoffset={circumference * (1 - clamped / 100)}
          style={{ transition: 'stroke-dashoffset 800ms cubic-bezier(0.22,1,0.36,1), stroke 300ms ease' }} />
      </svg>
      <div className="absolute inset-0 grid place-items-center">
        <span className="font-head text-xl font-semibold tabular-nums text-ink"><AnimatedNumber value={Math.round(clamped)} />%</span>
      </div>
    </div>
  )
}

const STATUS_META = {
  compliant: { color: '#33d17a', pill: 'bg-green/15 text-green ring-green/25' },
  verified: { color: '#33d17a', pill: 'bg-green/15 text-green ring-green/25' },
  expiring_soon: { color: '#e39a12', pill: 'bg-accent-hot/15 text-accent-hot ring-accent-hot/25' },
  pending: { color: '#38bdf8', pill: 'bg-sky-500/15 text-sky-400 ring-sky-400/25' },
  expired: { color: '#f87171', pill: 'bg-red-500/15 text-red-400 ring-red-400/25' },
  rejected: { color: '#f87171', pill: 'bg-red-500/15 text-red-400 ring-red-400/25' },
  missing: { color: '#94a3b8', pill: 'bg-slate-500/15 text-slate-400 ring-slate-400/25' },
  missing_expiry: { color: '#94a3b8', pill: 'bg-slate-500/15 text-slate-400 ring-slate-400/25' },
  not_configured: { color: '#94a3b8', pill: 'bg-slate-500/15 text-slate-400 ring-slate-400/25' },
}
const statusMeta = (status) => STATUS_META[status] ?? STATUS_META.missing
function StatusPill({ status, text }) {
  const meta = statusMeta(status)
  return <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold capitalize ring-1 ring-inset ${meta.pill}`}><span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: meta.color }} />{text ?? label(status)}</span>
}
function daysLeft(expiry) {
  if (!expiry) return null
  const diff = Math.ceil((new Date(`${expiry}T00:00:00`).getTime() - new Date(new Date().toDateString()).getTime()) / 86400000)
  return Number.isFinite(diff) ? diff : null
}
function ExpiryCell({ row }) {
  const days = daysLeft(row.expiry_date)
  if (!row.expiry_date) return <span className="text-muted">—</span>
  const tone = days < 0 ? 'bg-red-500/15 text-red-400 ring-red-400/25' : days <= 30 ? 'bg-accent-hot/15 text-accent-hot ring-accent-hot/25' : 'bg-green/15 text-green ring-green/25'
  const text = days < 0 ? `${Math.abs(days)}d overdue` : days === 0 ? 'Expires today' : `${days}d left`
  return <span className="inline-flex flex-wrap items-center gap-2"><span className="tabular-nums">{row.expiry_date}</span><span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${tone}`}>{text}</span></span>
}
const initials = (name) => (name ?? '?').trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('') || '?'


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
    <section className="fm-card space-y-3 p-5">
      <h3 className="font-head text-base font-semibold text-ink">{row.name} · {label(row.doc_type)}</h3>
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
          <button className={primaryButton} type="submit">{row.document_id ? 'Replace document' : 'Upload document'}</button>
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
          {['verified', 'rejected'].map((status) => <button key={status} className={status === 'verified' ? 'inline-flex min-h-10 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-700 px-4 py-2 font-head text-xs font-bold text-white shadow-[0_10px_24px_rgba(16,185,129,0.28)] transition hover:-translate-y-px hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45' : 'inline-flex min-h-10 items-center justify-center rounded-xl border border-red-400/40 bg-red-500/10 px-4 py-2 font-head text-xs font-bold text-red-400 transition hover:-translate-y-px hover:bg-red-500/20 disabled:cursor-not-allowed disabled:opacity-45'} type="button" disabled={status === 'rejected' && !note.trim()} onClick={async () => {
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
    <details className="cmp-accordion fm-card">
      <summary><span className="fm-head-tile"><RailItemIcon itemKey="safety" /></span><span className="min-w-0 flex-1"><span className="block font-head text-[15px] font-semibold text-ink">Compliance administration</span><span className="block text-xs font-normal text-muted">Depots, permissions, requirements and templates</span></span><span className="cmp-badge">{depots.length} depots</span></summary>
      <div className="mt-4 grid gap-6">
        <div className="grid gap-3 sm:grid-cols-2" aria-label="Administration forms">
          {[
            ['depots', 'Depots', 'Create and manage depot locations.'],
            ['access', 'User compliance permissions', 'Set reviewer roles and depot access.'],
            ['requirements', 'Record depots and requirements', 'Configure documents for a vehicle or driver.'],
            ['templates', 'Requirement templates', 'Create reusable document requirements.'],
          ].map(([id, title, description]) => <button key={id} type="button" aria-pressed={section === id} onClick={() => setSection(section === id ? '' : id)} className={`fm-tile min-w-0 rounded-2xl p-4 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${section === id ? '!border-accent/60 bg-accent/5' : ''}`}>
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
  const summary = data?.summary ?? {}
  const healthPct = summary.total_vehicles ? Math.round((summary.compliant_vehicles / summary.total_vehicles) * 100) : 0
  const shareOfTotal = (value) => summary.total_vehicles ? Math.min(100, Math.round((value / summary.total_vehicles) * 100)) : 0
  const metrics = data ? [
    { name: 'Total vehicles', count: summary.total_vehicles, color: '#38bdf8', share: summary.total_vehicles ? 100 : 0, sub: 'Vehicles in scope', icon: 'M3 7h11v8H3zM14 10h4l3 3v2h-7zM7 18a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17 18a2 2 0 1 0 0-4 2 2 0 0 0 0 4z' },
    { name: 'Compliant vehicles', count: summary.compliant_vehicles, color: '#33d17a', share: shareOfTotal(summary.compliant_vehicles), sub: `${healthPct}% of all vehicles`, icon: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10zM9 12l2 2 4-4' },
    { name: 'Expiring soon', count: summary.expiring_soon, color: '#e39a12', share: shareOfTotal(summary.expiring_soon), sub: 'Renew before they lapse', icon: 'M12 8v4l3 3M12 22a10 10 0 1 1 0-20 10 10 0 0 1 0 20z' },
    { name: 'Expired', count: summary.expired, color: '#f87171', share: shareOfTotal(summary.expired), sub: 'Needs attention first', icon: 'M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0zM12 9v4M12 17h.01' },
    { name: 'Missing', count: summary.missing, color: '#94a3b8', share: shareOfTotal(summary.missing), sub: 'Documents not on file', icon: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M9 15h6' },
    { name: 'Awaiting verification', count: summary.awaiting_verification, color: '#38bdf8', share: shareOfTotal(summary.awaiting_verification), sub: 'Waiting for review', icon: 'M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1' },
  ] : []
  const filtersActive = Object.values(filters).some(Boolean)
  const clearFilters = () => setFilters({ vehicle: '', driver: '', type: '', status: '' })
  if (profileKind) {
    return <section className="min-w-0 space-y-4" aria-label="Document profile">
      <button type="button" className={button} onClick={() => navigate('/compliance')}>&larr; Compliance</button>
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="fm-head-tile mt-0.5 !h-10 !w-10 !rounded-xl"><RailItemIcon itemKey="safety" /></span>
          <div className="min-w-0">
            <h2 className="flex flex-wrap items-center gap-2 font-head text-xl font-semibold tracking-[-0.01em] text-ink">Document compliance
              {data && <span className={`rounded-full px-2.5 py-0.5 font-head text-[11px] font-bold tabular-nums ring-1 ring-inset ${healthPct >= 90 ? 'bg-green/15 text-green ring-green/25' : healthPct >= 70 ? 'bg-accent-hot/15 text-accent-hot ring-accent-hot/25' : 'bg-red-500/15 text-red-400 ring-red-400/25'}`}>{healthPct}% compliant</span>}
            </h2>
            <p className="mt-0.5 max-w-3xl text-[13px] leading-relaxed text-muted">Vehicle and driver requirements are assessed separately. A verified document expiring soon is still counted as compliant until it expires.</p>
          </div>
        </div>
        <button className={button} disabled={busy} type="button" onClick={() => run(async () => {}, 'Compliance data refreshed.')}>Refresh</button>
      </div>
      {error && <p role="alert" className="fm-rise rounded-2xl border border-red-400/40 bg-red-500/10 px-4 py-3 text-sm text-red-300">{String(error)}</p>}
      {message && <p role="status" className="fm-rise rounded-2xl border border-green/30 bg-green/10 px-4 py-3 text-sm text-green">{message}</p>}
      {!data && !error && <div className="fm-card grid place-items-center px-4 py-14 text-center"><div><span className="drv-empty-ring mx-auto grid h-16 w-16 place-items-center rounded-full text-accent"><RailItemIcon itemKey="safety" /></span><p className="mt-4 text-sm text-muted">Loading compliance records...</p></div></div>}
      {data && <fieldset disabled={busy} className="min-w-0 space-y-4">
        {data.permissions.read_only && <p className="flex items-start gap-2.5 rounded-2xl border border-sky-400/30 bg-sky-500/10 px-4 py-3 text-sm text-muted"><span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-sky-400" />Read-only compliance and reporting access. Other fleet modules continue to use their existing permissions.</p>}
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <article className="fm-card fm-stat flex items-center gap-4 px-5 py-4 sm:col-span-2 xl:row-span-2" aria-label="Compliance health">
            <HealthDonut pct={healthPct} />
            <div className="min-w-0">
              <p className="font-head text-sm font-semibold text-ink">Compliance health</p>
              <p className="mt-0.5 text-xs text-muted">{summary.total_vehicles ? `${summary.compliant_vehicles} of ${summary.total_vehicles} vehicles compliant` : 'No vehicles yet'}</p>
              <ul className="mt-2.5 space-y-1 text-xs text-muted">
                <li className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-green" />Compliant · <span className="tabular-nums text-ink">{summary.compliant_vehicles}</span></li>
                <li className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-accent-hot" />Expiring soon · <span className="tabular-nums text-ink">{summary.expiring_soon}</span></li>
                <li className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-red-400" />Expired · <span className="tabular-nums text-ink">{summary.expired}</span></li>
                <li className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-sky-400" />Awaiting verification · <span className="tabular-nums text-ink">{summary.awaiting_verification}</span></li>
              </ul>
            </div>
          </article>
          {metrics.map((metric, i) => (
            <article key={metric.name} className="fm-card fm-stat px-5 py-4" style={{ '--fm-delay': `${i * 60}ms` }}>
              <div className="flex items-center justify-between gap-2">
                <p className="flex items-center gap-2 text-[13px] font-medium text-muted"><span className="h-2 w-2 rounded-full" style={{ backgroundColor: metric.color }} />{metric.name}</p>
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl" style={{ backgroundColor: `${metric.color}1f`, color: metric.color }}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-[18px] w-[18px]" aria-hidden="true"><path d={metric.icon} /></svg>
                </span>
              </div>
              <p className="mt-2 font-head text-[32px] font-semibold leading-none tracking-[-0.03em] tabular-nums text-ink"><AnimatedNumber value={metric.count ?? 0} /></p>
              <div className="fm-bar mt-3" aria-hidden="true"><span style={{ width: `${metric.share}%`, background: `linear-gradient(90deg, ${metric.color}, ${metric.color}99)` }} /></div>
              <p className="mt-2 text-xs text-muted">{metric.sub}</p>
            </article>
          ))}
        </div>
        <div className="fm-card px-5 py-4" style={{ '--fm-delay': '120ms' }}>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-2.5 font-head text-sm font-semibold text-ink"><span className="fm-head-tile"><RailItemIcon itemKey="routes" /></span>Filter documents</p>
            <span className="flex items-center gap-3 text-xs text-muted"><span className="tabular-nums">{rows.length} of {data.documents.length} records</span>{filtersActive && <button type="button" className="font-head font-semibold text-accent transition hover:text-accent-hot hover:underline hover:underline-offset-2" onClick={clearFilters}>Clear filters</button>}</span>
          </div>
        <div className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-4 [&_label]:min-w-0">
          {['vehicle', 'driver'].map((kind) => <label key={kind} className="text-[13px] font-medium capitalize text-muted">{kind}<select className={field} value={filters[kind]} onChange={(event) => setFilters((current) => ({ ...current, [kind]: event.target.value, [kind === 'vehicle' ? 'driver' : 'vehicle']: '' }))}>
            <option value="">All {kind}s</option>{data.records.filter((item) => item.kind === kind).map((item) => <option key={item.id} value={item.id}>{item.name} · {label(item.status)}</option>)}
          </select></label>)}
          <label className="text-[13px] font-medium text-muted">Document type<select className={field} value={filters.type} onChange={(event) => setFilters((current) => ({ ...current, type: event.target.value }))}>
            <option value="">All types</option>{[...new Set(data.documents.map((row) => row.doc_type))].sort().map((type) => <option key={type} value={type}>{label(type)}</option>)}
          </select></label>
          <label className="text-[13px] font-medium text-muted">Status<select className={field} value={filters.status} onChange={(event) => setFilters((current) => ({ ...current, status: event.target.value }))}>
            <option value="">All statuses</option>{['compliant', 'expiring_soon', 'expired', 'missing', 'missing_expiry', 'pending', 'rejected'].map((status) => <option key={status} value={status}>{status === 'pending' ? 'Awaiting verification' : label(status)}</option>)}
          </select></label>
        </div>
        </div>
        {rows.length > 0 && <>
        <div className="grid gap-3 sm:grid-cols-2 2xl:hidden">{rows.map((row, i) => (
          <button key={rowKey(row)} type="button" onClick={() => openDocument(row)} className="fm-card drv-row p-4 text-left transition hover:-translate-y-0.5" style={{ '--drv-delay': `${Math.min(i, 12) * 35}ms` }}>
            <span className="flex items-center gap-3">
              <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br font-head text-[13px] font-bold ${row.kind === 'vehicle' ? 'from-teal-500/35 to-emerald-800/35 text-teal-300' : 'from-sky-500/35 to-blue-800/35 text-sky-300'}`}>{initials(row.name)}</span>
              <span className="min-w-0 flex-1"><span className="block truncate font-head text-sm font-semibold text-ink">{row.name}</span><span className="block text-xs capitalize text-muted">{row.kind} · {label(row.doc_type)}{!row.required ? ' (optional)' : ''}</span></span>
              <StatusPill status={row.status} />
            </span>
            <span className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted"><ExpiryCell row={row} />{row.verification_status && <StatusPill status={row.verification_status} />}</span>
          </button>
        ))}</div>
        <div className="fm-card fleet-manager-scroll hidden overflow-x-auto 2xl:block" tabIndex={0} aria-label="Document records"><table className="w-full min-w-[820px] text-left text-sm">
          <thead><tr>{['Vehicle or driver', 'Document type', 'Expiry', 'Status', 'Verification', ''].map((heading, index) => <th key={index} className="drv-th px-4 py-3 font-head text-[11px] font-bold uppercase tracking-[0.08em] text-muted">{heading}</th>)}</tr></thead>
          <tbody>{rows.map((row, i) => (
            <tr key={rowKey(row)} className="drv-row border-b border-border/50 transition last:border-0 hover:bg-white/[0.03]" style={{ '--drv-delay': `${Math.min(i, 12) * 35}ms`, backgroundColor: i % 2 ? 'color-mix(in srgb, var(--color-ink) 2%, transparent)' : undefined }}>
              <td className="px-4 py-3"><span className="flex items-center gap-3"><span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br font-head text-xs font-bold ${row.kind === 'vehicle' ? 'from-teal-500/35 to-emerald-800/35 text-teal-300' : 'from-sky-500/35 to-blue-800/35 text-sky-300'}`}>{initials(row.name)}</span><span className="min-w-0"><span className="block truncate font-head font-semibold text-ink">{row.name}</span><span className="block text-xs capitalize text-muted">{row.kind}</span></span></span></td>
              <td className="px-4 py-3"><span className="fm-chip inline-flex rounded-full px-2.5 py-1 text-xs font-semibold capitalize text-ink">{label(row.doc_type)}</span>{!row.required && <span className="ml-2 text-xs text-muted">optional</span>}</td>
              <td className="px-4 py-3"><ExpiryCell row={row} /></td>
              <td className="px-4 py-3"><StatusPill status={row.status} />{row.expiry_status === 'expiring_soon' && row.status !== 'expiring_soon' && <span className="ml-2"><StatusPill status="expiring_soon" text="expiring soon" /></span>}</td>
              <td className="px-4 py-3">{row.verification_status ? <StatusPill status={row.verification_status} /> : <span className="text-muted">—</span>}</td>
              <td className="px-4 py-3 text-right"><button className={button} type="button" onClick={() => openDocument(row)}>Open</button></td>
            </tr>
          ))}</tbody>
        </table></div>
        </>}
        {!rows.length && (
          <div className="fm-card drv-empty grid place-items-center px-4 py-14 text-center">
            <div className="max-w-md">
              <span className="drv-empty-ring mx-auto grid h-[72px] w-[72px] place-items-center rounded-full text-accent"><RailItemIcon itemKey="safety" /></span>
              <h3 className="mt-5 font-head text-lg font-semibold text-ink">{data.documents.length ? 'No documents match these filters' : 'No document records yet'}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">No document records match. Unconfigured records are listed below.</p>
              {filtersActive && <button type="button" className={`${primaryButton} mt-5`} onClick={clearFilters}>Clear search and filters</button>}
            </div>
          </div>
        )}
        <details className="cmp-accordion fm-card">
          <summary><span className="fm-head-tile"><RailItemIcon itemKey="vehicles" /></span><span className="min-w-0 flex-1"><span className="block font-head text-[15px] font-semibold text-ink">Vehicle and driver assessment</span><span className="block text-xs font-normal text-muted">Overall status per vehicle and driver</span></span><span className="cmp-badge">{data.records.length} records</span></summary>
          <div className="cmp-accordion-body">
            {data.records.length > 0
              ? <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{data.records.map((item) => (
                <li key={recordKey(item)} className="fm-tile flex items-center gap-3 rounded-2xl px-4 py-3">
                  <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br font-head text-xs font-bold ${item.kind === 'vehicle' ? 'from-teal-500/35 to-emerald-800/35 text-teal-300' : 'from-sky-500/35 to-blue-800/35 text-sky-300'}`}>{initials(item.name)}</span>
                  <span className="min-w-0 flex-1"><span className="block truncate font-head text-sm font-semibold text-ink">{item.name}</span><span className="block text-xs capitalize text-muted">{item.kind}</span></span>
                  <StatusPill status={item.status} />
                </li>
              ))}</ul>
              : <p className="py-2 text-center text-sm text-muted">No accessible records.</p>}
          </div>
        </details>
        <div className="cmp-accordions space-y-4">
          <ComplianceAuditCentre token={token} refreshKey={auditVersion} canCorrect={data.permissions.verify} />
          <FleetReports token={token} refreshKey={auditVersion} />
          {data.permissions.admin && <ComplianceAdmin data={data} depots={depots} users={users} templates={templates} token={token} run={run} />}
        </div>
      </fieldset>}
    </section>
  )
}
