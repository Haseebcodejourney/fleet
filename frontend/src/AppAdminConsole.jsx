import { useCallback, useEffect, useState } from 'react'
import { apiRequest } from './appShared'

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

export function AdminConsole({ token, profile, handleLogout }) {
  const [companies, setCompanies] = useState([])
  const [companyId, setCompanyId] = useState('')
  const [resourceKey, setResourceKey] = useState(ADMIN_RESOURCES[0].key)
  const [records, setRecords] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(null)
  const [editJson, setEditJson] = useState('')
  const selectedResource = ADMIN_RESOURCES.find((resource) => resource.key === resourceKey) ?? ADMIN_RESOURCES[0]
  const selectedCompany = companies.find((company) => String(company.id) === companyId)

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
    if (!companyId) {
      setRecords([])
      setLoading(false)
      return
    }
    setLoading(true)
    setError('')
    try {
      const items = await apiRequest(`/admin/companies/${companyId}/records/${resourceKey}`, { token })
      setRecords(items)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [companyId, resourceKey, token])

  useEffect(() => {
    loadRecords()
  }, [loadRecords])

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

        <section className="mb-6 grid gap-3 sm:grid-cols-3">
          {[
            ['Companies', companies.length],
            ['Trucks', companies.reduce((sum, company) => sum + company.truck_count, 0)],
            ['Drivers', companies.reduce((sum, company) => sum + company.driver_count, 0)],
            ['Trips', companies.reduce((sum, company) => sum + company.trip_count, 0)],
            ['Maintenance', companies.reduce((sum, company) => sum + company.maintenance_count, 0)],
            ['IFTA records', companies.reduce((sum, company) => sum + company.ifta_count, 0)],
            ['Geofences', companies.reduce((sum, company) => sum + company.geofence_count, 0)],
          ].map(([label, count]) => (
            <div key={label} className="rounded-xl border border-white/10 bg-white/[0.035] p-4">
              <p className="text-xs uppercase tracking-wider text-slate-400">{label}</p>
              <p className="mt-2 font-head text-2xl font-semibold">{count}</p>
            </div>
          ))}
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
                        <button type="button" onClick={() => beginEdit(record)} className="shrink-0 rounded-md border border-[#ff6845]/50 px-3 py-1.5 text-xs font-semibold text-[#ff9a7d] hover:bg-[#ff6845]/10">Edit</button>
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
