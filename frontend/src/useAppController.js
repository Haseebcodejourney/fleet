import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { RESOURCE_CONFIG, DEFAULT_REGISTER, DEFAULT_LOGIN, DEFAULT_RESOURCE_STATE, PUBLIC_PATHS, apiRequest } from './appShared'
import { useAppTheme } from './useAppTheme'

export function useAppController() {
  const navigate = useNavigate()
  const [token, setToken] = useState(() => localStorage.getItem('truckAppToken') ?? sessionStorage.getItem('truckAppToken') ?? '')
  const [accountProfile, setAccountProfile] = useState(null)
  const [accountProfileStatus, setAccountProfileStatus] = useState('idle')
  const [accountProfileError, setAccountProfileError] = useState('')
  const [profileRetry, setProfileRetry] = useState(0)
  const [isDemoSession, setIsDemoSession] = useState(() => sessionStorage.getItem('truckAppDemoSession') === 'true')
  const [language, setLanguage] = useState(() => localStorage.getItem('truckAppLanguage') ?? 'en')
  const authResetRef = useRef(false)
  const [registerForm, setRegisterForm] = useState(DEFAULT_REGISTER)
  const [registrationEmail, setRegistrationEmail] = useState(() => sessionStorage.getItem('registrationEmail') ?? '')
  const [registrationCode, setRegistrationCode] = useState('')
  const [loginForm, setLoginForm] = useState(DEFAULT_LOGIN)
  const [rememberMe, setRememberMe] = useState(() => !sessionStorage.getItem('truckAppToken'))
  const [googleLoginEmail, setGoogleLoginEmail] = useState('')
  const [googleLoginCode, setGoogleLoginCode] = useState('')
  const [forgotPasswordEmail, setForgotPasswordEmail] = useState('')
  const [passwordResetCode, setPasswordResetCode] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [authMessage, setAuthMessage] = useState('')
  const [authLoading, setAuthLoading] = useState(false)
  const demoLoading = false
  const [resources, setResources] = useState(() =>
    RESOURCE_CONFIG.reduce((a, r) => { a[r.key] = DEFAULT_RESOURCE_STATE; return a }, {}),
  )
  const [createPayloads, setCreatePayloads] = useState(() =>
    RESOURCE_CONFIG.reduce((a, r) => { a[r.key] = JSON.stringify(r.template, null, 2); return a }, {}),
  )
  const [spendingSummary, setSpendingSummary] = useState([])
  const [summaryError, setSummaryError] = useState('')
  const tokenRef = useRef(token)

  const saveToken = useCallback((t) => {
    tokenRef.current = t
    if (!t) {
      localStorage.removeItem('truckAppToken')
      sessionStorage.removeItem('truckAppToken')
      sessionStorage.removeItem('truckAppDemoSession')
      setIsDemoSession(false)
      setToken('')
      return
    }
    localStorage.removeItem('truckAppToken')
    sessionStorage.removeItem('truckAppToken')
    ;(rememberMe ? localStorage : sessionStorage).setItem('truckAppToken', t)
    setToken(t)
  }, [rememberMe])

  const fleetCount = useMemo(
    () => RESOURCE_CONFIG.reduce((n, r) => n + (resources[r.key]?.items?.length ?? 0), 0),
    [resources],
  )

  useEffect(() => {
    document.documentElement.lang = language
    localStorage.setItem('truckAppLanguage', language)
  }, [language])

  useEffect(() => {
    let active = true
    if (!token) {
      setAccountProfile(null)
      setAccountProfileStatus('idle')
      setAccountProfileError('')
      return () => { active = false }
    }

    setAccountProfileStatus('loading')
    setAccountProfileError('')
    apiRequest('/auth/me', { token })
      .then((profile) => {
        if (!active || token !== tokenRef.current) return
        setAccountProfile(profile)
        setAccountProfileStatus('ready')
      })
      .catch((err) => {
        if (!active || token !== tokenRef.current) return
        setAccountProfile(null)
        if (err.status === 401) {
          saveToken('')
          setAuthMessage('Your session expired. Please sign in again.')
          navigate('/login', { replace: true })
          return
        }
        setAccountProfileError(err.message)
        setAccountProfileStatus('error')
      })

    return () => { active = false }
  }, [token, profileRetry, navigate, saveToken])

  const location = useLocation()

  useEffect(() => {
    if (accountProfileStatus === 'ready' && accountProfile?.is_admin && ['/portal', '/fleet-manager', '/demo'].includes(location.pathname)) {
      navigate('/admin', { replace: true })
    }
  }, [accountProfile, accountProfileStatus, location.pathname, navigate])
  const [theme] = useAppTheme()
  const lightPortal = theme === 'light' && !PUBLIC_PATHS.includes(location.pathname) && !['/admin', '/privacy-policy'].includes(location.pathname)
  useEffect(() => {
    document.documentElement.classList.toggle('theme-light', lightPortal)
    document.documentElement.style.colorScheme = lightPortal ? 'light' : ''
    return () => {
      document.documentElement.classList.remove('theme-light')
      document.documentElement.style.colorScheme = ''
    }
  }, [lightPortal])

  const updRes = useCallback((key, partial) => {
    setResources((c) => ({ ...c, [key]: { ...c[key], ...partial } }))
  }, [])

  const fetchResource = useCallback(async (r, requestToken = token) => {
    updRes(r.key, { loading: true, error: '' })
    try {
      const items = await apiRequest(r.path, { token: requestToken })
      if (requestToken === tokenRef.current) updRes(r.key, { items: items ?? [], loading: false, error: '' })
    } catch (err) {
      if (requestToken !== tokenRef.current) return
      updRes(r.key, { loading: false, error: err.message })
      if (err.status === 401 && !authResetRef.current) {
        authResetRef.current = true
        saveToken('')
        setAuthMessage('Your session expired. Please sign in again.')
        navigate('/login', { replace: true })
        window.setTimeout(() => { authResetRef.current = false }, 0)
      }
    }
  }, [navigate, saveToken, token, updRes])

  const fetchSpendingSummary = useCallback(async (requestToken = token) => {
    setSummaryError('')
    try {
      const summary = await apiRequest('/trucks/spending/summary', { token: requestToken })
      if (requestToken === tokenRef.current) setSpendingSummary(summary ?? [])
    } catch (err) {
      if (requestToken === tokenRef.current) setSummaryError(err.message)
    }
  }, [token])

  const syncResources = useCallback(async (requestToken) => {
    if (!requestToken) return
    await Promise.all(RESOURCE_CONFIG.map((resource) => fetchResource(resource, requestToken)))
    await fetchSpendingSummary(requestToken)
    if (requestToken === tokenRef.current) setAuthMessage('Data synced.')
  }, [fetchResource, fetchSpendingSummary])

  const refreshAllResources = useCallback(() => syncResources(token), [syncResources, token])

  const startDemo = useCallback(() => {
    if (token) { navigate('/demo'); return }
    sessionStorage.setItem('truckAppDemoSession', 'true')
    setIsDemoSession(true)
    navigate('/demo')
  }, [navigate, token])

  async function handleRegister(e, overrides = {}) {
    e.preventDefault(); setAuthLoading(true); setAuthMessage('')
    try {
      const email = registerForm.email.trim().toLowerCase()
      const account = await apiRequest('/auth/register', { method: 'POST', body: { ...registerForm, ...overrides, email } })
      if (account.is_active) {
        setLoginForm((form) => ({ ...form, email }))
        setRegisterForm(DEFAULT_REGISTER)
        setAuthMessage('Workspace created. Email verification was unavailable, so you can sign in now.')
        navigate('/login')
        return
      }

      sessionStorage.setItem('registrationEmail', email)
      setRegistrationEmail(email)
      setRegistrationCode('')
      setAuthMessage('Enter the verification code sent to your email to activate your account.')
    } catch (err) { setAuthMessage(err.message) }
    finally { setAuthLoading(false) }
  }

  async function handleVerifyRegistration(e) {
    e.preventDefault(); setAuthLoading(true); setAuthMessage('')
    try {
      await apiRequest('/auth/verify-registration-code', {
        method: 'POST',
        body: { email: registrationEmail, code: registrationCode.trim() },
      })
      sessionStorage.removeItem('registrationEmail')
      setRegistrationEmail('')
      setRegistrationCode('')
      setLoginForm((form) => ({ ...form, email: registrationEmail }))
      setAuthMessage('Email verified. Sign in to open your workspace.')
      navigate('/login')
    } catch (err) { setAuthMessage(err.message) }
    finally { setAuthLoading(false) }
  }

  async function handleResendRegistrationCode() {
    setAuthLoading(true); setAuthMessage('')
    try {
      await apiRequest('/auth/resend-verification', {
        method: 'POST',
        body: { email: registrationEmail },
      })
      setAuthMessage('If the account needs verification, a new code has been sent.')
    } catch (err) { setAuthMessage(err.message) }
    finally { setAuthLoading(false) }
  }

  async function completeLogin(accessToken) {
    const profile = await apiRequest('/auth/me', { token: accessToken })
    setAccountProfile(profile)
    setAccountProfileStatus('ready')
    sessionStorage.removeItem('truckAppDemoSession'); setIsDemoSession(false)
    setResources(RESOURCE_CONFIG.reduce((a, r) => { a[r.key] = DEFAULT_RESOURCE_STATE; return a }, {}))
    setSpendingSummary([])
    setSummaryError('')
    saveToken(accessToken); setAuthMessage('Login successful.')
    navigate(profile.is_admin ? '/admin' : '/portal')
    if (!profile.is_admin) await syncResources(accessToken)
  }

  async function handleLogin(e) {
    e.preventDefault(); setAuthLoading(true); setAuthMessage('')
    try {
      const data = await apiRequest('/auth/login', {
        method: 'POST',
        body: { ...loginForm, email: loginForm.email.trim().toLowerCase() },
      })
      await completeLogin(data.access_token)
    } catch (err) { setAuthMessage(err.message) }
    finally { setAuthLoading(false) }
  }

  async function handleGoogleLogin(idToken) {
    setAuthLoading(true); setAuthMessage('')
    try {
      const result = await apiRequest('/auth/google-login', {
        method: 'POST',
        body: { id_token: idToken },
      })
      setGoogleLoginEmail(result.email)
      setGoogleLoginCode('')
      setAuthMessage('Enter the verification code sent to your email.')
    } catch (err) { setAuthMessage(err.message) }
    finally { setAuthLoading(false) }
  }

  async function handleVerifyGoogleLogin(e) {
    e.preventDefault(); setAuthLoading(true); setAuthMessage('')
    try {
      const data = await apiRequest('/auth/verify-login-code', {
        method: 'POST',
        body: { email: googleLoginEmail, code: googleLoginCode.trim() },
      })
      await completeLogin(data.access_token)
    } catch (err) { setAuthMessage(err.message) }
    finally { setAuthLoading(false) }
  }

  async function handleForgotPassword(e) {
    e.preventDefault(); setAuthLoading(true); setAuthMessage('')
    try {
      await apiRequest('/auth/forgot-password', {
        method: 'POST',
        body: { email: forgotPasswordEmail.trim().toLowerCase() },
      })
      setAuthMessage('If an account exists for that email, a password reset code has been sent.')
    } catch (err) { setAuthMessage(err.message) }
    finally { setAuthLoading(false) }
  }

  async function handleResetPassword(e) {
    e.preventDefault(); setAuthLoading(true); setAuthMessage('')
    try {
      await apiRequest('/auth/reset-password', {
        method: 'POST',
        body: {
          email: forgotPasswordEmail.trim().toLowerCase(),
          code: passwordResetCode.trim(),
          password: newPassword,
        },
      })
      setPasswordResetCode('')
      setNewPassword('')
      setLoginForm((form) => ({ ...form, email: forgotPasswordEmail.trim().toLowerCase() }))
      setAuthMessage('Password reset successfully. Sign in with your new password.')
      navigate('/login')
    } catch (err) { setAuthMessage(err.message) }
    finally { setAuthLoading(false) }
  }

  async function handleCreateResource(r) {
    try {
      await apiRequest(r.path, { method: 'POST', token, body: JSON.parse(createPayloads[r.key]) })
      setAuthMessage(`${r.label} record created.`); await fetchResource(r)
      if (r.key === 'maintenance' || r.key === 'ifta') await fetchSpendingSummary()
    } catch (err) { setAuthMessage(err.message) }
  }

  const handleLogout = useCallback(() => {
    saveToken(''); setAuthMessage(''); setSpendingSummary([])
    setResources(RESOURCE_CONFIG.reduce((a, r) => { a[r.key] = DEFAULT_RESOURCE_STATE; return a }, {}))
  }, [saveToken])

  const portalProps = {
    token, resources, createPayloads, setCreatePayloads,
    spendingSummary, summaryError, fleetCount,
    refreshAllResources, handleLogout, fetchResource, handleCreateResource, authMessage, isDemoSession, language, setLanguage,
  }


  return {
    token, accountProfile, accountProfileStatus, accountProfileError, retryAccountProfile: () => setProfileRetry((value) => value + 1), isDemoSession, language, setLanguage,
    loginForm, setLoginForm, rememberMe, setRememberMe, googleLoginEmail, setGoogleLoginEmail,
    googleLoginCode, setGoogleLoginCode, handleGoogleLogin, handleVerifyGoogleLogin,
    forgotPasswordEmail, setForgotPasswordEmail, passwordResetCode, setPasswordResetCode,
    newPassword, setNewPassword, handleForgotPassword, handleResetPassword,
    registerForm, setRegisterForm, registrationEmail, registrationCode,
    setRegistrationEmail, setRegistrationCode, authMessage, setAuthMessage, authLoading, demoLoading, resources,
    fetchResource, refreshAllResources, handleRegister, handleVerifyRegistration,
    handleResendRegistrationCode, handleLogin, handleLogout, portalProps, startDemo,
  }
}
