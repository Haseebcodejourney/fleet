import { useEffect, useRef, useState } from 'react'
import { apiRequest } from './appShared'
import ReceiptHistory from './ReceiptHistory'

const expenseTypes = ['Fuel', 'Maintenance', 'Tolls', 'Parking', 'Other']
const fieldClass = 'min-h-11 w-full rounded-lg border border-[#cbd6de] bg-white px-3.5 py-2 text-sm text-[#243747] shadow-sm outline-none transition placeholder:text-[#a3b0ba] hover:border-[#9fb1be] focus:border-[#d83c21] focus:ring-2 focus:ring-[#d83c21]/20 disabled:bg-[#f2f5f7] disabled:text-[#7b8b98]'
const labelClass = 'grid gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#526675]'
const emptyFields = { vendor: '', amount: '', receipt_date: '', expense_type: '', truck_number: '' }
const requiredFields = { vendor: 'vendor', amount: 'amount', receipt_date: 'receipt date', expense_type: 'expense type' }

export default function DriverReceiptForm({ token }) {
  const [submitting, setSubmitting] = useState(false)
  const [scanning, setScanning] = useState(false)
  const [scanMessage, setScanMessage] = useState('')
  const [receiptId, setReceiptId] = useState(null)
  const [historyVersion, setHistoryVersion] = useState(0)
  const [error, setError] = useState('')
  const [fields, setFields] = useState(emptyFields)
  const [photo, setPhoto] = useState(null)
  const [extractionToken, setExtractionToken] = useState('')
  const [previewUrl, setPreviewUrl] = useState('')
  const scanVersion = useRef(0)

  useEffect(() => () => { scanVersion.current += 1 }, [token])

  useEffect(() => {
    if (!photo || photo.type === 'application/pdf') { setPreviewUrl(''); return undefined }
    const url = URL.createObjectURL(photo)
    setPreviewUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [photo])

  async function scan(selectedPhoto) {
    const version = ++scanVersion.current
    setScanMessage('')
    setError('')
    setReceiptId(null)
    setExtractionToken('')
    setFields({ ...emptyFields })
    if (!selectedPhoto || selectedPhoto.size > 5 * 1024 * 1024 || !['image/jpeg', 'image/png', 'application/pdf'].includes(selectedPhoto.type)) {
      setError('Choose a JPEG, PNG or single-page PDF receipt up to 5 MB.')
      setScanning(false)
      return
    }
    const body = new FormData()
    body.append('photo', selectedPhoto)
    body.append('date_order', 'DMY')
    setScanning(true)
    try {
      const extracted = await apiRequest('/driver-portal/receipts/extract', { method: 'POST', token, body })
      if (version !== scanVersion.current) return
      const next = Object.fromEntries(Object.keys(emptyFields).map((name) => [name, extracted[name] ?? '']))
      setFields(next)
      setExtractionToken(extracted.extraction_token ?? '')
      const missing = Object.entries(requiredFields).filter(([name]) => !next[name]).map(([, label]) => label)
      setScanMessage(missing.length
        ? `Scan complete. Check the extracted details and enter the missing ${missing.join(', ')}.`
        : 'Scan complete. Review the extracted details, then submit the receipt.')
    } catch (err) {
      if (version === scanVersion.current) setError(typeof err.message === 'string' ? err.message : 'Scanning failed. Try another photo.')
    } finally {
      if (version === scanVersion.current) setScanning(false)
    }
  }

  async function submit(event) {
    event.preventDefault()
    if (submitting || scanning) return
    const form = event.currentTarget
    const body = new FormData(form)
    if (extractionToken) body.append('extraction_token', extractionToken)
    setError('')
    setReceiptId(null)
    if (!photo || photo.size > 5 * 1024 * 1024) {
      setError('Choose a receipt photo up to 5 MB.')
      return
    }
    setSubmitting(true)
    try {
      const receipt = await apiRequest('/driver-portal/receipts', { method: 'POST', token, body })
      scanVersion.current += 1
      form.reset()
      setFields({ ...emptyFields })
      setPhoto(null)
      setExtractionToken('')
      setScanMessage('')
      setReceiptId(receipt.id)
      setHistoryVersion((version) => version + 1)
    } catch (err) {
      setError(typeof err.message === 'string' && !err.message.includes('[object Object]')
        ? err.message : 'Check your receipt details and try again.')
    } finally {
      setSubmitting(false)
    }
  }

  function updateField(event) {
    const { name, value } = event.target
    setFields((current) => ({ ...current, [name]: value }))
  }

  return (
    <>
      <form onSubmit={submit} className="grid gap-6" aria-busy={scanning}>
        <div className="grid gap-3">
          <div className="min-w-0">
            <label htmlFor="receipt-file" className={`group flex cursor-pointer items-center gap-4 rounded-xl border-2 border-dashed px-5 py-5 transition focus-within:ring-2 focus-within:ring-[#d83c21]/40 ${photo ? 'border-[#d83c21]/40 bg-[#fff7f5]' : 'border-[#cbd6de] bg-[#f8fafb] hover:border-[#d83c21]/60 hover:bg-[#fff7f5]'} ${submitting ? 'pointer-events-none opacity-60' : ''}`}>
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#d83c21]/10 text-[#d83c21]">
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 16V4m0 0L7.5 8.5M12 4l4.5 4.5M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" /></svg>
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-[#243747]">{photo ? photo.name : 'Upload a receipt'}</span>
                <span className="block text-xs text-[#7b8b98]">{photo ? 'Click to choose a different file' : 'JPEG, PNG or single-page PDF · up to 5 MB'}</span>
              </span>
              <input id="receipt-file" aria-label="Receipt file" className="sr-only" type="file" name="photo" accept="image/jpeg,image/png,application/pdf" required disabled={submitting} onChange={(event) => {
                const selected = event.target.files[0] ?? null
                setPhoto(selected)
                scan(selected)
              }} />
            </label>
          </div>
        </div>
        {scanning && (
          <div role="status" className="flex items-center gap-3 rounded-lg bg-[#eef4f8] px-4 py-3 text-sm font-medium text-[#34536b]">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#34536b]/30 border-t-[#34536b]" aria-hidden="true" />
            Reading your receipt…
          </div>
        )}
        <div className="grid min-w-0 gap-6 md:grid-cols-[minmax(0,280px)_minmax(0,1fr)]">
          {photo && (
            <figure className="grid content-start gap-2">
              {previewUrl
                ? <img src={previewUrl} alt="Selected receipt" className="max-h-96 w-full rounded-lg border border-[#e1e6eb] bg-[#f8fafb] object-contain p-1" />
                : <p className="rounded-lg border border-[#e1e6eb] bg-[#f8fafb] p-4 text-sm break-all text-[#526675]">{photo.name}</p>}
              <figcaption className="text-xs leading-5 text-[#7b8b98]">Original receipt — saved exactly as uploaded and visible to your fleet admin.</figcaption>
            </figure>
          )}
          {extractionToken && <fieldset disabled={submitting || scanning} className="grid min-w-0 content-start gap-4 sm:grid-cols-2">
            <label className={`${labelClass} sm:col-span-2`}>Vendor
              <input className={fieldClass} name="vendor" placeholder="e.g. Total Energies, Harare" autoComplete="off" value={fields.vendor} onChange={updateField} maxLength={160} required />
            </label>
            <label className={labelClass}>Amount
              <input className={`${fieldClass} tabular-nums`} type="number" inputMode="decimal" name="amount" placeholder="0.00" value={fields.amount} onChange={updateField} min="0.01" max="9999999999.99" step="0.01" required />
            </label>
            <label className={`${labelClass} min-w-0`}>Receipt date
              <input className={fieldClass} type="date" name="receipt_date" value={fields.receipt_date} onChange={updateField} required />
            </label>
            <label className={labelClass}>Expense type
              <select className={fieldClass} name="expense_type" value={fields.expense_type} onChange={updateField} required>
                <option value="" disabled>Select an expense type</option>
                {expenseTypes.map((type) => <option key={type}>{type}</option>)}
              </select>
            </label>
            <label className={labelClass}>Truck number (optional)
              <input className={`${fieldClass} uppercase`} name="truck_number" placeholder="e.g. ABC 1234" autoComplete="off" value={fields.truck_number} onChange={(event) => setFields((current) => ({ ...current, truck_number: event.target.value.toUpperCase() }))} maxLength={64} />
              <span className="text-xs font-normal normal-case tracking-normal text-[#7b8b98]">Your assigned truck is used automatically when you have one.</span>
            </label>
          </fieldset>}
        </div>
        {scanMessage && <p role="status" className="rounded-lg bg-[#eef4f8] px-4 py-3 text-sm text-[#34536b]">{scanMessage}</p>}
        {error && <p role="alert" className="rounded-lg bg-[#fdecea] px-4 py-3 text-sm text-[#a94442]">{error}</p>}
        {receiptId && <p role="status" className="rounded-lg bg-[#e8f5ec] px-4 py-3 text-sm text-[#2e6b45]">Receipt #{receiptId} saved. Pending review.</p>}
        <div className="flex flex-wrap gap-3 border-t border-[#e1e6eb] pt-5">
          <button disabled={submitting || scanning || !extractionToken} className="min-h-11 rounded-lg bg-[#d83c21] px-6 text-sm font-semibold text-white shadow-sm transition hover:bg-[#a93620] disabled:opacity-60">
            {submitting ? 'Submitting…' : 'Submit receipt'}
          </button>
          <button type="button" onClick={() => scan(photo)} disabled={!photo || submitting || scanning} className="min-h-11 rounded-lg border border-[#cbd6de] bg-white px-5 text-sm font-semibold text-[#34536b] transition hover:bg-[#f2f5f7] disabled:opacity-60">
            {scanning ? 'Scanning…' : 'Scan again'}
          </button>
        </div>
      </form>
      <ReceiptHistory token={token} refreshKey={historyVersion} />
    </>
  )
}
