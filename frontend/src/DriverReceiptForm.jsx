import { useEffect, useRef, useState } from 'react'
import { apiRequest } from './appShared'
import ReceiptHistory from './ReceiptHistory'

const expenseTypes = ['Fuel', 'Maintenance', 'Tolls', 'Parking', 'Other']
const fieldClass = 'min-h-11 w-full rounded border border-[#b8c5cf] bg-white px-3 py-2'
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
  const [dateOrder, setDateOrder] = useState('DMY')
  const scanVersion = useRef(0)

  useEffect(() => () => { scanVersion.current += 1 }, [token])

  async function scan(selectedPhoto, order = dateOrder) {
    const version = ++scanVersion.current
    setScanMessage('')
    setError('')
    setReceiptId(null)
    setFields({ ...emptyFields })
    if (!selectedPhoto || selectedPhoto.size > 5 * 1024 * 1024 || !['image/jpeg', 'image/png', 'application/pdf'].includes(selectedPhoto.type)) {
      setError('Choose a JPEG, PNG or single-page PDF receipt up to 5 MB.')
      setScanning(false)
      return
    }
    const body = new FormData()
    body.append('photo', selectedPhoto)
    body.append('date_order', order)
    setScanning(true)
    try {
      const extracted = await apiRequest('/driver-portal/receipts/extract', { method: 'POST', token, body })
      if (version !== scanVersion.current) return
      const next = Object.fromEntries(Object.keys(emptyFields).map((name) => [name, extracted[name] ?? '']))
      setFields(next)
      const missing = Object.entries(requiredFields).filter(([name]) => !next[name]).map(([, label]) => label)
      setScanMessage(missing.length
        ? `Scan complete. Check the extracted details and enter the missing ${missing.join(', ')}.`
        : 'Scan complete. Review the extracted details, then submit the receipt.')
    } catch (err) {
      if (version === scanVersion.current) setError(typeof err.message === 'string' ? err.message : 'Scanning failed. Try another photo or enter the details manually.')
    } finally {
      if (version === scanVersion.current) setScanning(false)
    }
  }

  async function submit(event) {
    event.preventDefault()
    if (submitting || scanning) return
    const form = event.currentTarget
    const body = new FormData(form)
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
      <form onSubmit={submit} className="grid gap-4" aria-busy={scanning}>
        <p className="text-sm">Choose a receipt image or single-page PDF to scan automatically. Review the extracted details before submitting.</p>
        <label className="grid gap-1 text-sm">
          Receipt date format
          <select className={fieldClass} value={dateOrder} disabled={submitting} onChange={(event) => {
            const order = event.target.value
            setDateOrder(order)
            if (photo) scan(photo, order)
          }}>
            <option value="DMY">Day / month / year</option>
            <option value="MDY">Month / day / year (US)</option>
          </select>
        </label>
        <label className="grid min-w-0 gap-1 text-sm">
          Receipt file
          <input className={fieldClass} type="file" name="photo" accept="image/jpeg,image/png,application/pdf" required disabled={submitting} onChange={(event) => {
            const selected = event.target.files[0] ?? null
            setPhoto(selected)
            scan(selected)
          }} />
        </label>
        <fieldset disabled={submitting || scanning} className="grid min-w-0 gap-4 sm:grid-cols-2">
          <label className="grid gap-1 text-sm">Vendor
            <input className={fieldClass} name="vendor" value={fields.vendor} onChange={updateField} maxLength={160} required />
          </label>
          <label className="grid gap-1 text-sm">Amount
            <input className={fieldClass} type="number" name="amount" value={fields.amount} onChange={updateField} min="0.01" max="9999999999.99" step="0.01" required />
          </label>
          <label className="grid min-w-0 gap-1 text-sm">Receipt date
            <input className={fieldClass} type="date" name="receipt_date" value={fields.receipt_date} onChange={updateField} required />
          </label>
          <label className="grid gap-1 text-sm">Expense type
            <select className={fieldClass} name="expense_type" value={fields.expense_type} onChange={updateField} required>
              <option value="" disabled>Select an expense type</option>
              {expenseTypes.map((type) => <option key={type}>{type}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-sm">Truck number (optional)
            <input className={fieldClass} name="truck_number" value={fields.truck_number} onChange={updateField} maxLength={64} />
          </label>
        </fieldset>
        <button type="button" onClick={() => scan(photo)} disabled={!photo || submitting || scanning} className="min-h-11 justify-self-start rounded border border-[#a93620] px-4 text-sm font-semibold text-[#a93620] disabled:opacity-60">
          {scanning ? 'Scanning…' : 'Scan receipt again'}
        </button>
        {scanning && <p role="status" className="text-sm">Reading your receipt…</p>}
        {scanMessage && <p role="status" className="text-sm">{scanMessage}</p>}
        {error && <p role="alert" className="text-sm text-[#a94442]">{error}</p>}
        {receiptId && <p role="status" className="text-sm">Receipt #{receiptId} saved. Pending review.</p>}
        <button disabled={submitting || scanning} className="min-h-11 justify-self-start rounded bg-[#a93620] px-4 text-sm font-semibold text-white disabled:opacity-60">
          {submitting ? 'Submitting…' : 'Submit receipt'}
        </button>
      </form>
      <ReceiptHistory token={token} refreshKey={historyVersion} />
    </>
  )
}
