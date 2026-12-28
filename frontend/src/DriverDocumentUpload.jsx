import { useEffect, useState } from 'react'
import { apiRequest } from './appShared'

export default function DriverDocumentUpload({ token, onUploaded }) {
  const [requirements, setRequirements] = useState([])
  const [type, setType] = useState('license')
  const [expiry, setExpiry] = useState('')
  const [file, setFile] = useState(null)
  const [fileKey, setFileKey] = useState(0)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    apiRequest('/driver-portal/document-requirements', { token })
      .then((items) => { if (active) setRequirements(items) })
      .catch((err) => { if (active) setError(err.message) })
    return () => { active = false }
  }, [token])

  async function upload(event) {
    event.preventDefault()
    if (!file) return
    setBusy(true); setError(''); setMessage('')
    try {
      const body = new FormData()
      body.append('doc_type', type)
      if (expiry) body.append('expiry_date', expiry)
      body.append('file', file)
      await apiRequest('/driver-portal/documents', { method: 'POST', token, body })
      await onUploaded()
      setFile(null); setFileKey((current) => current + 1); setExpiry('')
      setMessage('Document uploaded. It awaits verification by your fleet.')
    } catch (err) {
      setError(err.message)
    } finally { setBusy(false) }
  }

  const types = [...new Set(['license', 'passport', 'medical_report', 'health_report', 'drug_test', 'other', ...requirements.map((item) => item.doc_type)])]
  return (
    <form className="mt-4 grid gap-2 border-t border-[#edf1f3] pt-4 text-xs" onSubmit={upload}>
      <p className="font-semibold">Upload or replace a document</p>
      {requirements.length > 0 && <p>Required: {requirements.map((item) => item.doc_type.replaceAll('_', ' ')).join(', ')}</p>}
      <label>Document type<select className="mt-1 w-full rounded border border-[#dce5eb] p-2" value={type} onChange={(event) => setType(event.target.value)}>{types.map((item) => <option key={item} value={item}>{item.replaceAll('_', ' ')}</option>)}</select></label>
      <label>Expiry date<input className="mt-1 w-full rounded border border-[#dce5eb] p-2" type="date" value={expiry} onChange={(event) => setExpiry(event.target.value)} /></label>
      <label>PDF (maximum 10 MB)<input key={fileKey} className="mt-1 w-full" type="file" accept=".pdf,application/pdf" required onChange={(event) => setFile(event.target.files[0] ?? null)} /></label>
      <button className="rounded bg-[#d83c21] p-2 font-semibold text-white disabled:opacity-50" disabled={busy}>Upload document</button>
      {message && <p role="status">{message}</p>}
      {error && <p role="alert" className="text-red-700">{String(error)}</p>}
    </form>
  )
}
