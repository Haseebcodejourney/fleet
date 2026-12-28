import { useEffect, useState } from 'react'
import { API_BASE_URL, apiRequest } from './appShared'

const statusLabels = { pending: 'Pending review', verified: 'Verified', rejected: 'Rejected' }
const actionClass = 'min-h-11 rounded border border-current px-3 py-2 text-sm font-medium disabled:opacity-60'

export default function ReceiptHistory({ token, driverId, refreshKey }) {
  const canReview = driverId != null
  const path = canReview ? `/drivers/${driverId}/receipts` : '/driver-portal/receipts'
  const [receipts, setReceipts] = useState(null)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let active = true
    apiRequest(path, { token })
      .then((rows) => {
        if (!active) return
        setReceipts(rows)
        setError('')
      })
      .catch((err) => {
        if (active) setError(err.message)
      })
    return () => { active = false }
  }, [path, token, refreshKey, reload])

  useEffect(() => {
    const timer = window.setInterval(() => setReload((value) => value + 1), 15000)
    return () => window.clearInterval(timer)
  }, [])

  return (
    <section className="mt-5 grid gap-3" aria-label={canReview ? 'Review receipts' : 'My receipts'}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">{canReview ? 'Review receipts' : 'My receipts'}</h3>
        <button type="button" className={actionClass} onClick={() => setReload((value) => value + 1)}>Refresh receipts</button>
      </div>
      {error && <p role="alert" className="text-sm">{error}</p>}
      {!error && !receipts && <p role="status" className="text-sm">Loading receipts…</p>}
      {receipts?.length === 0 && <p className="text-sm">No receipts submitted.</p>}
      {receipts?.map((receipt) => (
        <article key={receipt.id} className="grid min-w-0 gap-2 rounded border border-[#b8c5cf] p-3 text-sm">
          <p className="break-words font-semibold">{receipt.vendor} · {receipt.amount}</p>
          <p>{receipt.receipt_date} · {receipt.expense_type}{receipt.created_at ? ` · submitted ${new Date(receipt.created_at + 'Z').toLocaleString()}` : ''}</p>
          {receipt.truck_number && <p className="break-words">Truck {receipt.truck_number}</p>}
          <ExtractionDiff receipt={receipt} />
          <p className="font-medium">{statusLabels[receipt.status]}</p>
          {receipt.reason && <p className="break-words">Reason: {receipt.reason}</p>}
          {canReview && (
            <ReceiptReview
              receipt={receipt}
              path={`${path}/${receipt.id}`}
              token={token}
              onReviewed={() => setReload((value) => value + 1)}
            />
          )}
        </article>
      ))}
    </section>
  )
}

const diffLabels = { vendor: 'Vendor', amount: 'Amount', receipt_date: 'Date', expense_type: 'Type' }

function ExtractionDiff({ receipt }) {
  if (!receipt.extracted) return <p className="text-xs">Entered manually (no AI scan).</p>
  const changes = Object.entries(diffLabels).filter(([key]) => (receipt.extracted[key] ?? '') !== (receipt[key] ?? ''))
  if (!changes.length) return <p className="text-xs">AI-extracted details accepted without changes.</p>
  return (
    <div className="text-xs">
      <p className="font-medium">Corrected by driver after AI scan:</p>
      <ul className="list-disc pl-5">
        {changes.map(([key, label]) => <li key={key}>{label}: {receipt.extracted[key] || 'not read'} → {receipt[key]}</li>)}
      </ul>
    </div>
  )
}

function ReceiptReview({ receipt, path, token, onReviewed }) {
  const [showPhoto, setShowPhoto] = useState(false)
  const [photoUrl, setPhotoUrl] = useState('')
  const [photoError, setPhotoError] = useState('')
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!showPhoto) return undefined
    let active = true
    let url
    fetch(`${API_BASE_URL}${path}/photo`, { headers: { Authorization: `Bearer ${token}` } })
      .then((response) => {
        if (!response.ok) throw new Error('Could not load the receipt photo.')
        return response.blob()
      })
      .then((photo) => {
        if (!active) return
        url = URL.createObjectURL(photo)
        setPhotoUrl(url)
      })
      .catch(() => {
        if (active) setPhotoError('Could not load the receipt photo.')
      })
    return () => {
      active = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [path, showPhoto, token])

  async function review(status) {
    setSaving(true)
    setError('')
    try {
      await apiRequest(path, { method: 'PATCH', token, body: { status, reason } })
      onReviewed()
    } catch (err) {
      setError(err.message)
      if (err.status === 409) onReviewed()
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="grid gap-3">
      <button type="button" className={`${actionClass} justify-self-start`} onClick={() => {
        setPhotoUrl('')
        setPhotoError('')
        setShowPhoto(!showPhoto)
      }}>
        {showPhoto ? 'Hide photo' : 'View photo'}
      </button>
      {showPhoto && (photoUrl
        ? <img src={photoUrl} alt="Uploaded receipt" className="max-h-96 w-full object-contain" />
        : <p role="status">{photoError || 'Loading photo…'}</p>)}
      {receipt.status === 'pending' && (
        <>
          <label className="grid gap-1">
            Rejection reason
            <textarea className="rounded border border-current bg-transparent p-2" maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} />
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={actionClass} disabled={saving} onClick={() => review('verified')}>Verify</button>
            <button type="button" className={actionClass} disabled={saving || !reason.trim()} onClick={() => review('rejected')}>Reject</button>
          </div>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  )
}