import { useEffect, useState } from 'react'
import { apiRequest } from './appShared'

export default function DriverAccess({ token, driverId }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [existingUsername, setExistingUsername] = useState(null)
  const [loading, setLoading] = useState(true)
  const [available, setAvailable] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [legacy, setLegacy] = useState(false)
  useEffect(() => {
    let active = true
    setLoading(true)
    apiRequest(`/drivers/${driverId}/access`, { token })
      .then((result) => {
        if (!active) return
        setExistingUsername(result.username)
        setUsername(result.username ?? '')
        setPassword(result.password ?? '')
        setLegacy(Boolean(result.username) && !result.password)
        setAvailable(true)
      })
      .catch((error) => { if (active) setMessage(error.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [driverId, token])

  async function save(event) {
    event.preventDefault()
    setBusy(true)
    setMessage('')
    try {
      const result = await apiRequest(`/drivers/${driverId}/access`, { method: 'PUT', token, body: { username, password } })
      setExistingUsername(result.username)
      setUsername(result.username)
      setPassword(result.password ?? password)
      setLegacy(false)
      setMessage('Driver access saved. Share the username and password securely with the driver. Existing driver sessions have been signed out.')
    } catch (error) {
      setMessage(error.status === 422 ? 'Check the username and password requirements.' : error.message)
    } finally {
      setBusy(false)
    }
  }

  async function revoke() {
    setBusy(true)
    setMessage('')
    try {
      await apiRequest(`/drivers/${driverId}/access`, { method: 'DELETE', token })
      setExistingUsername(null)
      setUsername('')
      setPassword('')
      setMessage('Driver access revoked.')
    } catch (error) {
      setMessage(error.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="mb-5 rounded-xl border border-border bg-card p-5">
      <h3 className="font-head text-base font-semibold">Driver dashboard access</h3>
      <p className="mt-2 text-sm text-muted">Create, view, or edit this driver's login. Changing it signs the driver out of any active session.</p>
      {legacy && <p className="mt-2 text-sm text-amber-300">This login was created before passwords could be viewed. Enter a new password and save to make it visible here.</p>}
      {loading ? <p className="mt-3 text-sm text-muted">Loading access...</p> : available && (
        <form onSubmit={save} className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1 text-sm">Username
            <input required minLength={3} maxLength={64} pattern="[A-Za-z0-9]([A-Za-z0-9._]|-){2,63}" autoComplete="off" value={username} onChange={(event) => setUsername(event.target.value)} className="rounded-md border border-border bg-dark/40 px-3 py-2 text-ink" />
          </label>
          <label className="grid gap-1 text-sm">Password
            <span className="flex gap-2">
              <input required minLength={8} type={showPassword ? 'text' : 'password'} autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} className="min-w-0 flex-1 rounded-md border border-border bg-dark/40 px-3 py-2 text-ink" />
              <button type="button" onClick={() => setShowPassword((v) => !v)} className="rounded-md border border-border px-3 text-xs">{showPassword ? 'Hide' : 'Show'}</button>
              <button type="button" onClick={() => navigator.clipboard?.writeText(`${username} / ${password}`).then(() => setMessage('Username and password copied.'))} className="rounded-md border border-border px-3 text-xs">Copy</button>
            </span>
          </label>
          <p className="text-xs text-muted sm:col-span-2">Use at least 8 characters, including letters and numbers.</p>
          <div className="flex flex-wrap gap-2 sm:col-span-2">
            <button disabled={busy} className="rounded-md bg-accent px-3 py-2 text-sm font-semibold text-ink disabled:opacity-45">{busy ? 'Saving...' : existingUsername ? 'Save changes' : 'Create login'}</button>
            {existingUsername && <button type="button" disabled={busy} onClick={revoke} className="rounded-md border border-border px-3 py-2 text-sm disabled:opacity-45">Revoke access</button>}
          </div>
        </form>
      )}
      {message && <p role="status" className="mt-3 text-sm text-ink">{message}</p>}
    </section>
  )
}
