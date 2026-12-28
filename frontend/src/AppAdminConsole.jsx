import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { apiRequest, downloadDocument } from './appShared'
import { ProfileDetails } from './RecordProfiles'

const ADMIN_RESOURCES = [
  {
    key: 'trucks',
    label: 'Trucks',
    fields: ['license_plate', 'make', 'model', 'year', 'capacity_tons', 'height_m', 'length_m', 'status', 'mileage_km', 'latitude', 'longitude', 'is_active'],
    summary: ['license_plate', 'make', 'model', 'year', 'status'],
  },
  {
    key: 'drivers',
    label: 'Drivers',
    fields: ['full_name', 'email', 'phone', 'license_number', 'license_class', 'license_state', 'license_issue_date', 'license_expiry', 'date_of_birth', 'address', 'emergency_contact_name', 'emergency_contact_phone', 'notes', 'assigned_truck_id', 'license_document_url', 'medical_card_document_url', 'additional_document_notes', 'is_active'],
    summary: ['full_name', 'email', 'phone', 'license_number', 'license_expiry'],
  },
  {
    key: 'trips',
    label: 'Trips',
    fields: ['truck_id', 'driver_id', 'origin', 'destination', 'cargo_description', 'cargo_weight_tons', 'status', 'scheduled_departure', 'actual_departure', 'actual_arrival', 'notes'],
    summary: ['origin', 'destination', 'status', 'scheduled_departure'],
  },
  {
    key: 'maintenance',
    label: 'Maintenance',
    fields: ['truck_id', 'service_date', 'service_type', 'vendor', 'mileage_km', 'cost', 'notes'],
    summary: ['service_type', 'service_date', 'vendor', 'cost'],
  },
  {
    key: 'ifta',
    label: 'IFTA',
    fields: ['truck_id', 'period_start', 'period_end', 'jurisdiction', 'miles_driven', 'gallons_purchased', 'tax_rate_per_gallon', 'fleet_mpg'],
    summary: ['jurisdiction', 'period_start', 'period_end', 'miles_driven'],
  },
  {
    key: 'geofences',
    label: 'Geofences',
    fields: ['name', 'truck_id', 'center_latitude', 'center_longitude', 'radius_meters', 'is_active'],
    summary: ['name', 'center_latitude', 'center_longitude', 'radius_meters'],
  },
]

function DriverLogins({ token, companyId, companyName, profileId, openProfile }) {
  const [rows, setRows] = useState([])
  const [busyId, setBusyId] = useState(null)
  const [error, setError] = useState('')
  const [issued, setIssued] = useState(null)
  const [usernames, setUsernames] = useState({})

  const load = useCallback(async () => {
    if (!companyId) return
    try {
      setRows(await apiRequest(`/admin/companies/${companyId}/driver-access`, { token }))
      setError('')
    } catch (err) {
      setError(err.message)
    }
  }, [companyId, token])

  useEffect(() => {
    setIssued(null)
    load()
    const timer = setInterval(load, 15000)
    return () => clearInterval(timer)
  }, [load])

  async function reset(row) {
    setBusyId(row.driver_id)
    setError('')
    try {
      const username = (usernames[row.driver_id] ?? '').trim()
      const result = await apiRequest(`/admin/companies/${companyId}/drivers/${row.driver_id}/access`, {
        method: 'PUT',
        token,
        body: username ? { username } : {},
      })
      setIssued({ name: row.full_name, username: result.username, password: result.password })
      setUsernames((current) => ({ ...current, [row.driver_id]: '' }))
      await load()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusyId(null)
    }
  }

  async function revoke(row) {
    setBusyId(row.driver_id)
    setError('')
    try {
      await apiRequest(`/admin/companies/${companyId}/drivers/${row.driver_id}/access`, { method: 'DELETE', token })
      setIssued(null)
      await load()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusyId(null)
    }
  }

  const selected = rows.find((row) => String(row.driver_id) === profileId)
  return (
    <section className="mt-6 rounded-xl border border-white/10 bg-white/[0.035] p-4 sm:p-6">
      <h2 className="font-head text-lg font-semibold">{companyName ?? 'Company'} · Driver dashboard logins</h2>
      <p className="mt-1 text-sm text-slate-400">Current passwords are shown for support. Resetting issues a new temporary password and signs the driver out.</p>
      {error && <p role="alert" className="mt-3 rounded-lg border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-200">{error}</p>}
      {issued && (
        <div role="status" className="mt-3 rounded-lg border border-emerald-400/30 bg-emerald-400/10 px-4 py-3 text-sm text-emerald-100">
          New login for <strong>{issued.name}</strong> — username <code className="rounded bg-black/30 px-1.5 py-0.5">{issued.username}</code> password <code className="rounded bg-black/30 px-1.5 py-0.5">{issued.password}</code>. Share securely; it will not be shown again.
        </div>
      )}
      {profileId ? selected ? <div className="mt-4 space-y-4">
        <ProfileDetails fields={[
          ['Driver', selected.full_name], ['Truck', selected.truck], ['Username', selected.username],
          ['Password', selected.username ? (selected.password ?? 'Reset to view') : 'No access'],
          ['Status', selected.is_active ? 'Active' : 'Inactive'],
        ]} />
        <label className="block text-sm">New username (optional)<input value={usernames[selected.driver_id] ?? ''} onChange={(e) => setUsernames((c) => ({ ...c, [selected.driver_id]: e.target.value }))} placeholder={selected.username ?? 'auto from email'} className="mt-1 block w-full max-w-sm rounded-md border border-white/15 bg-[#0b1017] px-3 py-2 text-sm text-white" /></label>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busyId === selected.driver_id} onClick={() => reset(selected)} className="rounded-md bg-[#ff6845] px-3 py-2 text-xs font-bold text-[#10151c] disabled:opacity-50">{selected.username ? 'Reset password' : 'Create login'}</button>
          {selected.username && <button type="button" disabled={busyId === selected.driver_id} onClick={() => revoke(selected)} className="rounded-md border border-white/15 px-3 py-2 text-xs text-slate-200 disabled:opacity-50">Revoke</button>}
        </div>
      </div> : <p className="mt-4 text-sm text-slate-400">{error ? 'Unable to load driver access.' : 'Driver access not found or still loading.'}</p> : <>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 2xl:hidden">
        {rows.map((row) => <button key={row.driver_id} type="button" onClick={() => openProfile('driver-access', row.driver_id)} className="rounded-xl border border-white/10 bg-[#0d141d] p-4 text-left hover:border-[#ff6845]"><span className="block font-semibold">{row.full_name}</span><span className="mt-1 block text-sm text-slate-400">{row.truck ?? 'No truck'} · {row.username ?? 'No access'}</span><span className="mt-4 block text-xs font-semibold text-[#ff9a7d]">View profile &rarr;</span></button>)}
        {!rows.length && <p className="text-sm text-slate-400">No drivers in this company.</p>}
      </div>
      <div className="mt-4 hidden overflow-x-auto 2xl:block">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="text-[11px] uppercase tracking-wider text-slate-400">
            <tr><th className="py-2 pr-3">Driver</th><th className="pr-3">Truck</th><th className="pr-3">Login username</th><th className="pr-3">Password</th><th className="pr-3">New username (optional)</th><th>Actions</th></tr>
          </thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={6} className="py-6 text-center text-slate-400">No drivers in this company.</td></tr>}
            {rows.map((row) => (
              <tr key={row.driver_id} className="border-t border-white/10">
                <td className="py-2 pr-3">{row.full_name}{!row.is_active && <span className="ml-2 text-xs text-red-300">inactive</span>}</td>
                <td className="pr-3">{row.truck ?? '—'}</td>
                <td className="pr-3">{row.username ?? <span className="text-slate-500">No access</span>}</td>
                <td className="pr-3 font-mono text-xs">{row.username ? (row.password ?? <span className="font-sans text-slate-500">Reset to view</span>) : '—'}</td>
                <td className="pr-3">
                  <input value={usernames[row.driver_id] ?? ''} onChange={(e) => setUsernames((c) => ({ ...c, [row.driver_id]: e.target.value }))} placeholder={row.username ?? 'auto from email'} className="w-44 rounded-md border border-white/15 bg-[#0b1017] px-2 py-1 text-xs text-white" />
                </td>
                <td className="whitespace-nowrap">
                  <button type="button" disabled={busyId === row.driver_id} onClick={() => reset(row)} className="mr-2 rounded-md bg-[#ff6845] px-3 py-1.5 text-xs font-bold text-[#10151c] disabled:opacity-50">{row.username ? 'Reset password' : 'Create login'}</button>
                  {row.username && <button type="button" disabled={busyId === row.driver_id} onClick={() => revoke(row)} className="rounded-md border border-white/15 px-3 py-1.5 text-xs text-slate-200 disabled:opacity-50">Revoke</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      </>}
    </section>
  )
}

export function AdminConsole({ token, profile, handleLogout }) {
  const navigate = useNavigate()
  const location = useLocation()
  const params = new URLSearchParams(location.search)
  const profileView = params.get('view')
  const profileId = params.get('id')
  const [companies, setCompanies] = useState([])
  const [companyId, setCompanyId] = useState(() => params.get('company') ?? '')
  const [companyAccounts, setCompanyAccounts] = useState([])
  const [companyReceipts, setCompanyReceipts] = useState([])
  const [resourceKey, setResourceKey] = useState(() => ADMIN_RESOURCES.some((resource) => resource.key === params.get('resource')) ? params.get('resource') : ADMIN_RESOURCES[0].key)
  const [records, setRecords] = useState([])
  const [recordsFor, setRecordsFor] = useState('')
  const [detailsFor, setDetailsFor] = useState('')
  const recordsRequest = useRef(0)
  const detailsRequest = useRef(0)
  const [loading, setLoading] = useState(true)
  const [detailsLoading, setDetailsLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(null)
  const [editJson, setEditJson] = useState('')
  const selectedResource = ADMIN_RESOURCES.find((resource) => resource.key === resourceKey) ?? ADMIN_RESOURCES[0]
  const selectedCompany = companies.find((company) => String(company.id) === companyId)
  function openProfile(view, id, company = companyId) {
    const query = new URLSearchParams({ view, id: String(id), company: String(company), resource: resourceKey })
    navigate(`/admin?${query}`)
  }
  useEffect(() => {
    const query = new URLSearchParams(location.search)
    if (query.get('company')) setCompanyId(query.get('company'))
    if (ADMIN_RESOURCES.some((resource) => resource.key === query.get('resource'))) setResourceKey(query.get('resource'))
  }, [location.search])

  useEffect(() => {
    let active = true
    apiRequest('/admin/companies', { token })
      .then((items) => {
        if (!active) return
        setCompanies(items)
        setCompanyId((current) => current || (items[0] ? String(items[0].id) : ''))
        setError('')
      })
      .catch((err) => {
        if (active) setError(err.message)
      })
    return () => { active = false }
  }, [token])

  const loadRecords = useCallback(async () => {
    const request = ++recordsRequest.current
    if (!companyId) {
      setRecords([])
      setRecordsFor('')
      setLoading(false)
      return
    }
    setLoading(true)
    setError('')
    try {
      const items = await apiRequest(`/admin/companies/${companyId}/records/${resourceKey}`, { token })
      if (request === recordsRequest.current) {
        setRecords(items)
        setRecordsFor(`${companyId}:${resourceKey}`)
      }
    } catch (err) {
      if (request === recordsRequest.current) setError(err.message)
    } finally {
      if (request === recordsRequest.current) setLoading(false)
    }
  }, [companyId, resourceKey, token])

  useEffect(() => {
    loadRecords()
    return () => { recordsRequest.current += 1 }
  }, [loadRecords])

  const loadCompanyDetails = useCallback(async () => {
    const request = ++detailsRequest.current
    if (!companyId) {
      setCompanyAccounts([])
      setCompanyReceipts([])
      setDetailsFor('')
      return
    }
    setDetailsLoading(true)
    setError('')
    try {
      const [accounts, receipts] = await Promise.all([
        apiRequest(`/admin/companies/${companyId}/accounts`, { token }),
        apiRequest(`/admin/companies/${companyId}/receipts`, { token }),
      ])
      if (request === detailsRequest.current) {
        setCompanyAccounts(accounts)
        setCompanyReceipts(receipts)
        setDetailsFor(companyId)
      }
    } catch (err) {
      if (request === detailsRequest.current) setError(err.message)
    } finally {
      if (request === detailsRequest.current) setDetailsLoading(false)
    }
  }, [companyId, token])

  useEffect(() => {
    loadCompanyDetails()
    return () => { detailsRequest.current += 1 }
  }, [loadCompanyDetails])

  useEffect(() => {
    if (!companyId || editing) return undefined
    let active = true
    const timer = setInterval(() => {
      apiRequest(`/admin/companies/${companyId}/records/${resourceKey}`, { token })
        .then((items) => { if (active) setRecords(items) })
        .catch((err) => { if (active) setError(err.message) })
    }, 15000)
    return () => { active = false; clearInterval(timer) }
  }, [companyId, resourceKey, token, editing])

  function beginEdit(record) {
    setEditing(record)
    setEditJson(JSON.stringify(
      Object.fromEntries(selectedResource.fields.map((field) => [field, record[field]])),
      null,
      2,
    ))
  }

  async function saveEdit(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      const updated = await apiRequest(
        `/admin/companies/${companyId}/records/${resourceKey}/${editing.id}`,
        { method: 'PATCH', token, body: JSON.parse(editJson) },
      )
      setRecords((current) => current.map((record) => record.id === updated.id ? updated : record))
      setEditing(null)
    } catch (err) {
      setError(err instanceof SyntaxError ? 'The edit form must contain valid JSON.' : err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <main className="min-h-screen bg-[#0b1017] px-4 py-6 text-[#e8edf5] sm:px-8">
      <div className="mx-auto max-w-7xl">
        <header className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
          <div>
            <p className="font-head text-xs font-bold uppercase tracking-[0.22em] text-[#ff6845]">ATONDA CONTROL</p>
            <h1 className="mt-2 font-head text-2xl font-semibold">Global fleet administration</h1>
            <p className="mt-1 text-sm text-slate-400">Signed in as {profile?.email}. Company records are isolated in each selected workspace.</p>
          </div>
          <button type="button" onClick={handleLogout} className="rounded-md border border-white/15 px-4 py-2 text-sm font-semibold text-slate-200 hover:border-[#ff6845]">Sign out</button>
        </header>

        {error && <p role="alert" className="mb-5 rounded-lg border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-200">{error}</p>}

        {profileView ? <>
          <button type="button" onClick={() => navigate('/admin')} className="mb-5 text-sm font-semibold text-[#ff9a7d]">&larr; Administration</button>
          {profileView === 'driver-access' ? (companyId === params.get('company')
            ? <DriverLogins key={companyId} token={token} companyId={companyId} companyName={selectedCompany?.name} profileId={profileId} openProfile={openProfile} />
            : <p className="text-sm text-slate-400">Loading workspace...</p>) : (() => {
            const record = profileView === 'company' ? companies.find((item) => String(item.id) === profileId)
              : profileView === 'account' && detailsFor === params.get('company') ? companyAccounts.find((item) => String(item.id) === profileId)
                : profileView === 'receipt' && detailsFor === params.get('company') ? companyReceipts.find((item) => String(item.id) === profileId)
                  : profileView === 'resource' && recordsFor === `${params.get('company')}:${params.get('resource')}` ? records.find((item) => String(item.id) === profileId) : null
            return record ? <section className="space-y-4">
              <h2 className="font-head text-xl font-semibold">{profileView === 'resource' ? selectedResource.label : profileView.charAt(0).toUpperCase() + profileView.slice(1)} profile</h2>
              <ProfileDetails fields={Object.entries(record).map(([name, value]) => [name.replaceAll('_', ' '), value])} />
              {profileView === 'company' && <button type="button" onClick={() => navigate(`/admin?company=${record.id}`)} className="rounded-md border border-white/15 px-4 py-2 text-sm">Open workspace</button>}
              {profileView === 'resource' && <button type="button" onClick={() => beginEdit(record)} className="rounded-md border border-white/15 px-4 py-2 text-sm">Edit record</button>}
              {profileView === 'receipt' && <button type="button" onClick={() => downloadDocument(`/admin/companies/${companyId}/receipts/${record.id}/photo`, token, `receipt-${record.id}.${record.photo_type === 'image/png' ? 'png' : 'jpg'}`).catch((err) => setError(err.message))} className="rounded-md border border-white/15 px-4 py-2 text-sm">Download image</button>}
            </section> : <p role="status" className="text-sm text-slate-400">{loading || detailsLoading ? 'Loading record...' : 'Record not found or no longer accessible.'}</p>
          })()}
        </> : <>
        <section className="mb-6 grid gap-3 sm:grid-cols-3">
          {[
            ['Companies', companies.length],
            ['Trucks', companies.reduce((sum, company) => sum + company.truck_count, 0)],
            ['Drivers', companies.reduce((sum, company) => sum + company.driver_count, 0)],
            ['Trips', companies.reduce((sum, company) => sum + company.trip_count, 0)],
            ['Maintenance', companies.reduce((sum, company) => sum + company.maintenance_count, 0)],
            ['IFTA records', companies.reduce((sum, company) => sum + company.ifta_count, 0)],
            ['Geofences', companies.reduce((sum, company) => sum + company.geofence_count, 0)],
            ['Receipts', companies.reduce((sum, company) => sum + company.receipt_count, 0)],
            ['Company accounts', companies.reduce((sum, company) => sum + company.user_count, 0)],
          ].map(([label, count]) => (
            <div key={label} className="rounded-xl border border-white/10 bg-white/[0.035] p-4">
              <p className="text-xs uppercase tracking-wider text-slate-400">{label}</p>
              <p className="mt-2 font-head text-2xl font-semibold">{count}</p>
            </div>
          ))}
        </section>

        <section className="mb-6 rounded-xl border border-white/10 bg-white/[0.035] p-4 sm:p-6">
          <div className="mb-4">
            <h2 className="font-head text-lg font-semibold">All company workspaces</h2>
            <p className="mt-1 text-sm text-slate-400">Owner sign-ins and current record totals across registered companies.</p>
          </div>
          {!companies.length ? <p className="py-6 text-center text-sm text-slate-400">No company workspaces are registered yet.</p> : (
            <>
            <div className="grid gap-3 sm:grid-cols-2 2xl:hidden">{companies.map((company) => <button key={company.id} type="button" onClick={() => openProfile('company', company.id, company.id)} className="rounded-xl border border-white/10 bg-[#0d141d] p-4 text-left hover:border-[#ff6845]"><span className="block font-semibold">{company.name}</span><span className="mt-1 block text-sm text-slate-400">{company.owner_email ?? 'No owner linked'}</span><span className="mt-4 block text-xs font-semibold text-[#ff9a7d]">View profile &rarr;</span></button>)}</div>
            <div className="hidden overflow-x-auto 2xl:block">
              <table className="w-full min-w-[1050px] text-left text-sm">
                <thead className="text-[10px] uppercase tracking-wider text-slate-400">
                  <tr>
                    <th className="py-2 pr-3">Company</th><th className="pr-3">Owner login</th><th className="pr-3">Accounts</th>
                    <th className="pr-3">Trucks</th><th className="pr-3">Drivers</th><th className="pr-3">Trips</th>
                    <th className="pr-3">Receipts</th><th className="pr-3">Maintenance</th><th className="pr-3">IFTA</th>
                    <th className="pr-3">Geofences</th><th>Workspace</th>
                  </tr>
                </thead>
                <tbody>
                  {companies.map((company) => (
                    <tr key={company.id} className="border-t border-white/10">
                      <td className="py-3 pr-3">
                        <p className="font-semibold">{company.name}</p>
                        <p className="mt-0.5 text-xs text-slate-500">Created {company.created_at ? new Date(company.created_at).toLocaleDateString() : '—'}</p>
                      </td>
                      <td className="pr-3">
                        {company.owner_email ? <><p>{company.owner_email}</p><p className="mt-0.5 text-xs text-slate-500">{company.owner_name}</p></> : <span className="text-slate-500">No owner linked</span>}
                        {company.owner_email && <p className={`mt-0.5 text-xs ${company.owner_is_active && !company.owner_is_suspended ? 'text-emerald-300' : 'text-red-300'}`}>{company.owner_is_suspended ? 'Suspended' : company.owner_is_active ? 'Active' : 'Inactive'} · {company.owner_email_verified ? 'Email verified' : 'Email unverified'}</p>}
                      </td>
                      <td className="pr-3">{company.user_count}</td>
                      <td className="pr-3">{company.truck_count}</td>
                      <td className="pr-3">{company.driver_count}</td>
                      <td className="pr-3">{company.trip_count}</td>
                      <td className="pr-3">{company.receipt_count}</td>
                      <td className="pr-3">{company.maintenance_count}</td>
                      <td className="pr-3">{company.ifta_count}</td>
                      <td className="pr-3">{company.geofence_count}</td>
                      <td><button type="button" onClick={() => setCompanyId(String(company.id))} className="rounded-md border border-[#ff6845]/50 px-3 py-1.5 text-xs font-semibold text-[#ff9a7d] hover:bg-[#ff6845]/10">View</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            </>
          )}
        </section>

        <section className="mb-6 rounded-xl border border-white/10 bg-white/[0.035] p-4 sm:p-6">
          <div className="mb-4">
            <h2 className="font-head text-lg font-semibold">{selectedCompany?.name ?? 'Company'} · Company account logins</h2>
            <p className="mt-1 text-sm text-slate-400">Account emails, roles, and status. Passwords are not retrievable; use account recovery to reset them.</p>
          </div>
          {detailsLoading ? <p className="py-6 text-center text-sm text-slate-400">Loading company accounts...</p> :
            !companyAccounts.length ? <p className="py-6 text-center text-sm text-slate-400">No company accounts are linked to this workspace.</p> : (
              <>
              <div className="grid gap-3 sm:grid-cols-2 2xl:hidden">{companyAccounts.map((account) => <button key={account.id} type="button" onClick={() => openProfile('account', account.id)} className="rounded-xl border border-white/10 bg-[#0d141d] p-4 text-left hover:border-[#ff6845]"><span className="block font-semibold">{account.full_name}</span><span className="mt-1 block text-sm text-slate-400">{account.email} · {account.role}</span><span className="mt-4 block text-xs font-semibold text-[#ff9a7d]">View profile &rarr;</span></button>)}</div>
              <div className="hidden overflow-x-auto 2xl:block">
                <table className="w-full min-w-[700px] text-left text-sm">
                  <thead className="text-[10px] uppercase tracking-wider text-slate-400">
                    <tr><th className="py-2 pr-3">Account</th><th className="pr-3">Login email</th><th className="pr-3">Role</th><th className="pr-3">Status</th><th className="pr-3">Email</th><th>Expires</th></tr>
                  </thead>
                  <tbody>
                    {companyAccounts.map((account) => (
                      <tr key={account.id} className="border-t border-white/10">
                        <td className="py-2 pr-3">{account.full_name}</td>
                        <td className="pr-3">{account.email}</td>
                        <td className="pr-3 capitalize">{account.role}</td>
                        <td className={account.is_active && !account.is_suspended ? 'pr-3 text-emerald-300' : 'pr-3 text-red-300'}>{account.is_suspended ? 'Suspended' : account.is_active ? 'Active' : 'Inactive'}</td>
                        <td className="pr-3">{account.email_verified ? 'Verified' : 'Unverified'}</td>
                        <td>{account.account_expires_at ? new Date(account.account_expires_at).toLocaleDateString() : 'No expiry'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              </>
            )}
        </section>

        <section className="rounded-xl border border-white/10 bg-white/[0.035] p-4 sm:p-6">
          <div className="mb-5 flex flex-wrap items-end gap-4">
            <label className="grid min-w-60 flex-1 gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
              Company workspace
              <select value={companyId} onChange={(event) => setCompanyId(event.target.value)} className="min-h-11 rounded-md border border-white/15 bg-[#111923] px-3 text-sm normal-case tracking-normal text-white">
                {companies.map((company) => <option key={company.id} value={company.id}>{company.name}</option>)}
              </select>
            </label>
            <label className="grid min-w-48 flex-1 gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
              Fleet records
              <select value={resourceKey} onChange={(event) => setResourceKey(event.target.value)} className="min-h-11 rounded-md border border-white/15 bg-[#111923] px-3 text-sm normal-case tracking-normal text-white">
                {ADMIN_RESOURCES.map((resource) => <option key={resource.key} value={resource.key}>{resource.label}</option>)}
              </select>
            </label>
            <button type="button" onClick={loadRecords} disabled={loading || !companyId} className="min-h-11 rounded-md bg-[#ff6845] px-4 text-sm font-bold text-[#10151c] disabled:opacity-50">Refresh</button>
          </div>

          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-head text-lg font-semibold">{selectedCompany?.name ?? 'Company records'} · {selectedResource.label}</h2>
              <p className="mt-1 text-sm text-slate-400">{records.length} records · Updates are saved immediately and remain scoped to this company.</p>
            </div>
          </div>

          {loading ? <p className="py-10 text-center text-sm text-slate-400">Loading company records...</p> :
            !companies.length ? <p className="py-10 text-center text-sm text-slate-400">No company workspaces are registered yet.</p> :
              !records.length ? <p className="py-10 text-center text-sm text-slate-400">No {selectedResource.label.toLowerCase()} records for this company.</p> : (
                <div className="grid gap-3 lg:grid-cols-2">
                  {records.map((record) => (
                    <article key={record.id} className="rounded-lg border border-white/10 bg-[#0d141d] p-4">
                      <div className="mb-3 flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="truncate font-semibold">{record.license_plate ?? record.full_name ?? `${selectedResource.label.slice(0, -1)} #${record.id}`}</h3>
                          <p className="mt-0.5 text-xs text-slate-500">Record #{record.id}</p>
                        </div>
                        <div className="flex gap-2"><button type="button" onClick={() => openProfile('resource', record.id)} className="shrink-0 rounded-md border border-white/15 px-3 py-1.5 text-xs font-semibold">View</button><button type="button" onClick={() => beginEdit(record)} className="shrink-0 rounded-md border border-[#ff6845]/50 px-3 py-1.5 text-xs font-semibold text-[#ff9a7d] hover:bg-[#ff6845]/10">Edit</button></div>
                      </div>
                      <dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-2">
                        {selectedResource.summary.map((field) => (
                          <div key={field} className="min-w-0">
                            <dt className="text-[10px] uppercase tracking-wider text-slate-500">{field.replaceAll('_', ' ')}</dt>
                            <dd className="truncate text-slate-200">{record[field] === null || record[field] === undefined ? '—' : String(record[field])}</dd>
                          </div>
                        ))}
                      </dl>
                    </article>
                  ))}
                </div>
              )}
        </section>

        <section className="mt-6 rounded-xl border border-white/10 bg-white/[0.035] p-4 sm:p-6">
          <div className="mb-4">
            <h2 className="font-head text-lg font-semibold">{selectedCompany?.name ?? 'Company'} · Expense receipts</h2>
            <p className="mt-1 text-sm text-slate-400">Receipt submissions with driver, truck, review status, and supporting image.</p>
          </div>
          {detailsLoading ? <p className="py-6 text-center text-sm text-slate-400">Loading receipts...</p> :
            !companyReceipts.length ? <p className="py-6 text-center text-sm text-slate-400">No receipts have been submitted for this company.</p> : (
              <>
              <div className="grid gap-3 sm:grid-cols-2 2xl:hidden">{companyReceipts.map((receipt) => <button key={receipt.id} type="button" onClick={() => openProfile('receipt', receipt.id)} className="rounded-xl border border-white/10 bg-[#0d141d] p-4 text-left hover:border-[#ff6845]"><span className="block font-semibold">{receipt.vendor}</span><span className="mt-1 block text-sm text-slate-400">{receipt.receipt_date} · {receipt.amount} · {receipt.status}</span><span className="mt-4 block text-xs font-semibold text-[#ff9a7d]">View profile &rarr;</span></button>)}</div>
              <div className="hidden overflow-x-auto 2xl:block">
                <table className="w-full min-w-[900px] text-left text-sm">
                  <thead className="text-[10px] uppercase tracking-wider text-slate-400">
                    <tr><th className="py-2 pr-3">Date</th><th className="pr-3">Vendor</th><th className="pr-3">Amount</th><th className="pr-3">Expense</th><th className="pr-3">Driver</th><th className="pr-3">Truck</th><th className="pr-3">Review status</th><th className="pr-3">Review note</th><th>Image</th></tr>
                  </thead>
                  <tbody>
                    {companyReceipts.map((receipt) => (
                      <tr key={receipt.id} className="border-t border-white/10">
                        <td className="py-2 pr-3">{receipt.receipt_date}</td>
                        <td className="pr-3">{receipt.vendor}</td>
                        <td className="pr-3">{receipt.amount}</td>
                        <td className="pr-3">{receipt.expense_type}</td>
                        <td className="pr-3">{receipt.driver_name}</td>
                        <td className="pr-3">{receipt.truck_license_plate ?? receipt.truck_number ?? '—'}</td>
                        <td className="pr-3 capitalize">{receipt.status}</td>
                        <td className="max-w-48 truncate pr-3" title={receipt.review_reason ?? ''}>{receipt.review_reason ?? '—'}</td>
                        <td>
                          <button
                            type="button"
                            onClick={() => downloadDocument(
                              `/admin/companies/${companyId}/receipts/${receipt.id}/photo`,
                              token,
                              `receipt-${receipt.id}.${receipt.photo_type === 'image/png' ? 'png' : 'jpg'}`,
                            ).catch((err) => setError(err.message))}
                            className="rounded-md border border-white/15 px-2.5 py-1 text-xs text-slate-200 hover:border-[#ff6845]"
                          >
                            Download
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              </>
            )}
        </section>

        <section className="mt-6 rounded-xl border border-amber-300/20 bg-amber-300/[0.04] p-4 sm:p-6">
          <h2 className="font-head text-lg font-semibold">Billing and subscriptions</h2>
          <p className="mt-1 text-sm text-slate-400">This installation does not currently store company plans, subscription status, invoices, or payments. Expense receipts are shown above; billing data will appear here only after a billing provider or billing records are connected.</p>
        </section>

        {companyId && <DriverLogins key={companyId} token={token} companyId={companyId} companyName={selectedCompany?.name} openProfile={openProfile} />}
        </>}
      </div>

      {editing && (
        <div className="fixed inset-0 z-[1000] grid place-items-center overflow-y-auto bg-black/75 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) setEditing(null) }}>
          <form onSubmit={saveEdit} className="w-full max-w-2xl rounded-xl border border-white/15 bg-[#111923] p-5 shadow-2xl sm:p-6">
            <div className="mb-4 flex items-start justify-between gap-4">
              <div>
                <h2 className="font-head text-lg font-semibold">Edit {selectedResource.label.toLowerCase()} record</h2>
                <p className="mt-1 text-xs text-slate-400">{selectedCompany?.name} · #{editing.id}</p>
              </div>
              <button type="button" disabled={saving} onClick={() => setEditing(null)} className="rounded-md px-2 py-1 text-slate-400 hover:text-white">Close</button>
            </div>
            <label className="grid gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
              Editable record fields (JSON)
              <textarea value={editJson} onChange={(event) => setEditJson(event.target.value)} rows={16} spellCheck="false" className="w-full rounded-lg border border-white/15 bg-[#0b1017] p-3 font-mono text-xs leading-5 text-slate-100 outline-none focus:border-[#ff6845]" />
            </label>
            <p className="mt-2 text-xs text-slate-500">Only fields for this record type can be changed. Company ownership and integration secrets are not editable here.</p>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" disabled={saving} onClick={() => setEditing(null)} className="rounded-md border border-white/15 px-4 py-2 text-sm text-slate-300">Cancel</button>
              <button type="submit" disabled={saving} className="rounded-md bg-[#ff6845] px-4 py-2 text-sm font-bold text-[#10151c] disabled:opacity-50">{saving ? 'Saving...' : 'Save changes'}</button>
            </div>
          </form>
        </div>
      )}
    </main>
  )
}

// ─── Root App ─────────────────────────────────────────────────────────────────
