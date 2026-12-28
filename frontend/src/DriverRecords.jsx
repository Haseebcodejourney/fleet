import { useEffect, useState } from 'react'
import { apiRequest, downloadDocument } from './appShared'

export default function DriverRecords({ token, driver, fetchResource, truckResource }) {
  const [documents, setDocuments] = useState([])
  const [trips, setTrips] = useState([])
  const [documentType, setDocumentType] = useState('license')
  const [expiry, setExpiry] = useState('')
  const [file, setFile] = useState(null)
  const [fileKey, setFileKey] = useState(0)
  const [trip, setTrip] = useState({ origin: '', destination: '', scheduled_departure: '', cargo_description: '', notes: '' })
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let active = true
    setDocuments([])
    apiRequest(`/drivers/${driver.id}/documents`, { token })
      .then((items) => { if (active) setDocuments(items) })
      .catch((error) => { if (active) setMessage(error.message) })
    apiRequest(`/drivers/${driver.id}/trips`, { token })
      .then((items) => { if (active) setTrips(items) })
      .catch((error) => { if (active) setMessage(error.message) })
    return () => { active = false }
  }, [driver.id, token])

  async function upload(event) {
    event.preventDefault()
    if (!file) return
    setBusy(true); setMessage('')
    try {
      const body = new FormData()
      body.append('doc_type', documentType)
      if (expiry) body.append('expiry_date', expiry)
      body.append('file', file)
      const saved = await apiRequest(`/drivers/${driver.id}/documents`, { method: 'POST', token, body })
      setDocuments((items) => [saved, ...items.filter((item) => item.doc_type !== saved.doc_type)])
      setFile(null); setFileKey((key) => key + 1); setExpiry('')
      setMessage('Document saved. The driver can download it from their dashboard.')
    } catch (error) {
      setMessage(error.message)
    } finally { setBusy(false) }
  }

  async function createTrip(event) {
    event.preventDefault()
    setBusy(true); setMessage('')
    try {
      const saved = await apiRequest('/trips/', { method: 'POST', token, body: {
        ...trip, driver_id: driver.id, truck_id: driver.assigned_truck_id,
        scheduled_departure: new Date(trip.scheduled_departure).toISOString(),
        cargo_description: trip.cargo_description || null, notes: trip.notes || null,
      } })
      setTrips((items) => [saved, ...items])
      setTrip({ origin: '', destination: '', scheduled_departure: '', cargo_description: '', notes: '' })
      setMessage('Trip created. It is now visible on the driver dashboard.')
      if (truckResource) await fetchResource(truckResource)
    } catch (error) {
      setMessage(error.message)
    } finally { setBusy(false) }
  }

  async function updateTrip(item, status) {
    setBusy(true); setMessage('')
    try {
      const updated = await apiRequest(`/trips/${item.id}`, { method: 'PATCH', token, body: { status } })
      setTrips((items) => items.map((tripItem) => tripItem.id === updated.id ? updated : tripItem))
      setMessage('Trip status updated.')
      if (truckResource) await fetchResource(truckResource)
    } catch (error) { setMessage(error.message) }
    finally { setBusy(false) }
  }

  async function download(item) {
    try {
      await downloadDocument(`/drivers/${driver.id}/documents/${item.id}/file`, token, item.original_filename)
    } catch (error) { setMessage(error.message) }
  }

  const field = 'w-full rounded-md border border-border bg-dark/40 px-3 py-2 text-sm text-ink'
  return (
    <section className="mb-5 space-y-5 rounded-xl border border-border bg-card p-5">
      <form className="grid gap-3" onSubmit={createTrip}>
        <h3 className="font-head text-base font-semibold">Assign a trip</h3>
        <p className="text-sm text-muted">{driver.assigned_truck_id ? `Truck: ${driver.assigned_truck_label}` : 'Assign a truck to this driver before creating a trip.'}</p>
        <input className={field} required placeholder="Pickup / origin" value={trip.origin} onChange={(e) => setTrip((current) => ({ ...current, origin: e.target.value }))} />
        <input className={field} required placeholder="Delivery / destination" value={trip.destination} onChange={(e) => setTrip((current) => ({ ...current, destination: e.target.value }))} />
        <label className="grid gap-1 text-sm">Scheduled departure<input className={field} required type="datetime-local" value={trip.scheduled_departure} onChange={(e) => setTrip((current) => ({ ...current, scheduled_departure: e.target.value }))} /></label>
        <input className={field} placeholder="Cargo description" value={trip.cargo_description} onChange={(e) => setTrip((current) => ({ ...current, cargo_description: e.target.value }))} />
        <textarea className={field} placeholder="Instructions for driver" value={trip.notes} onChange={(e) => setTrip((current) => ({ ...current, notes: e.target.value }))} />
        <button className="rounded-md bg-accent px-3 py-2 text-sm font-semibold text-ink disabled:opacity-45" disabled={busy || !driver.assigned_truck_id}>Create trip</button>
      </form>
      <div className="space-y-3">
        <h3 className="font-head text-sm font-semibold">Trips for this driver</h3>
        {!trips.length && <p className="text-sm text-muted">No trips assigned.</p>}
        {trips.map((item) => <div key={item.id} className="grid gap-2 border-t border-border pt-3 text-sm">
          <span>{item.origin} → {item.destination} · {new Date(item.scheduled_departure).toLocaleString()}</span>
          <label className="grid gap-1">Status
            <select className={field} disabled={busy} value={item.status} onChange={(event) => updateTrip(item, event.target.value)}>
              <option value="scheduled">Scheduled</option><option value="in_progress">In progress</option>
              <option value="completed">Completed</option><option value="cancelled">Cancelled</option>
            </select>
          </label>
        </div>)}
      </div>
      <form className="grid gap-3 border-t border-border pt-5" onSubmit={upload}>
        <h3 className="font-head text-base font-semibold">Driver documents</h3>
        <p className="text-sm text-muted">Upload a PDF for this driver. Uploading the same document type replaces the previous file.</p>
        <label className="grid gap-1 text-sm">Document type
          <select className={field} value={documentType} onChange={(e) => setDocumentType(e.target.value)}>
            <option value="license">License</option><option value="passport">Passport</option>
            <option value="medical_report">Medical report</option><option value="health_report">Health report</option>
            <option value="drug_test">Drug test</option><option value="other">Other</option>
          </select>
        </label>
        <label className="grid gap-1 text-sm">Expiry date (optional)<input className={field} type="date" value={expiry} onChange={(e) => setExpiry(e.target.value)} /></label>
        <label className="grid gap-1 text-sm">PDF file<input key={fileKey} className={field} required type="file" accept=".pdf,application/pdf" onChange={(e) => setFile(e.target.files[0] ?? null)} /></label>
        <button className="rounded-md bg-accent px-3 py-2 text-sm font-semibold text-ink disabled:opacity-45" disabled={busy}>Upload document</button>
        {documents.map((item) => <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 text-sm"><span>{item.doc_type.replaceAll('_', ' ')} · {item.original_filename}{item.expiry_date ? ` · expires ${item.expiry_date}` : ''} · {item.verification_status === 'pending' ? 'Awaiting verification' : item.verification_status}</span><button type="button" className="text-accent hover:underline" onClick={() => download(item)}>Download</button></div>)}
      </form>
      {message && <p role="status" className="text-sm text-ink">{message}</p>}
    </section>
  )
}
