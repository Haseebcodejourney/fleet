import { Component, lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { getSiteCopy, PUBLIC_PATHS, DUMMY_LOGIN, GOOGLE_CLIENT_ID } from './appShared'
import { AccountProfileControl, LanguageControl } from './AppShellComponents'
import { Landing, FleetCompliance } from './AppPagesPrimary'

/* Code-split everything that is not the landing page: portal, admin, auth,
   driver and chat code no longer ship in the landing (LCP) bundle. */

/* A stale tab (or a dev server that was not restarted after files changed)
   can request a lazy chunk that no longer exists. Without recovery that
   rejection blanks the whole app ("page close ho gaya"). Reload once to
   pick up fresh chunks; the sessionStorage guard prevents reload loops,
   and RouteErrorBoundary below is the final safety net. */
const CHUNK_RELOAD_KEY = 'atonda-chunk-reload'
function isChunkLoadError(error) {
  const message = String(error?.message ?? error ?? '')
  return /dynamically imported module|importing a module script failed|chunkloaderror|loading chunk|failed to fetch/i.test(message)
}
function reloadOnceForStaleChunk() {
  try {
    if (sessionStorage.getItem(CHUNK_RELOAD_KEY)) return false
    sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now()))
  } catch {
    return false
  }
  window.location.reload()
  return true
}
const lazyWithRetry = (loader) => lazy(() => loader().catch((error) => {
  if (isChunkLoadError(error) && reloadOnceForStaleChunk()) {
    return new Promise(() => {}) // page is reloading; never resolve
  }
  throw error
}))
const named = (loader, name) => lazyWithRetry(() => loader().then((m) => ({ default: m[name] })))
const ContactUsPage = lazyWithRetry(() => import('./ContactUsPage'))
const PrivacyPolicyPage = lazyWithRetry(() => import('./PrivacyPolicyPage'))
const ChatbotDemo = lazyWithRetry(() => import('./ChatbotDemo'))
const VehiclesPage = named(() => import('./AppPagesOperations'), 'VehiclesPage')
const HistoryPage = named(() => import('./AppPagesOperations'), 'HistoryPage')
const DriversPage = named(() => import('./AppPagesDrivers'), 'DriversPage')
const DriverDetailsPage = named(() => import('./AppPagesDrivers'), 'DriverDetailsPage')
const RoutesPage = named(() => import('./AppPagesExtra'), 'RoutesPage')
const IntegrationsPage = named(() => import('./AppPagesExtra'), 'IntegrationsPage')
const FeaturePlaceholderPage = named(() => import('./AppPagesExtra'), 'FeaturePlaceholderPage')
const AuthPage = named(() => import('./AppPagesExtra'), 'AuthPage')
const SafetyPage = named(() => import('./AppPagesEld'), 'SafetyPage')
const EldAlertsPage = named(() => import('./AppPagesEld'), 'EldAlertsPage')
const HoursOfServicePage = named(() => import('./AppPagesEld'), 'HoursOfServicePage')
const VehicleHealthPage = named(() => import('./AppPagesEld'), 'VehicleHealthPage')
const IftaMileagePage = named(() => import('./AppPagesEld'), 'IftaMileagePage')
const EldRecordProfile = named(() => import('./AppPagesEld'), 'EldRecordProfile')
const Portal = named(() => import('./AppFleetViews'), 'Portal')
const AdminConsole = named(() => import('./AppAdminConsole'), 'AdminConsole')
const SignupOnboarding = lazyWithRetry(() => import('./SignupOnboarding'))
const SignupIndustry = lazyWithRetry(() => import('./SignupIndustry'))
const DriverPortal = lazyWithRetry(() => import('./DriverPortal'))
const OrganisationOverview = lazyWithRetry(() => import('./OrganisationOverview'))
const OrganisationReportPage = named(() => import('./OrganisationOverview'), 'OrganisationReportPage')

/* Never show a blank/closed page: any render or chunk error lands here
   with a clear recovery action instead of unmounting the whole app. */
class RouteErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
  }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error) {
    if (isChunkLoadError(error)) reloadOnceForStaleChunk()
  }

  render() {
    if (!this.state.error) return this.props.children
    if (this.props.fallback === null) return null
    return (
      <div className="grid min-h-[70svh] place-items-center bg-[#faf7f0] px-5 py-16" role="alert">
        <div className="w-full max-w-md rounded-3xl border border-[#052424]/10 bg-white p-8 text-center shadow-[0_24px_60px_-24px_rgba(5,36,36,0.35)]">
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-[#FF4B2B] to-[#E39A12] text-2xl font-bold text-white" aria-hidden="true">!</div>
          <h1 className="mt-5 font-head text-2xl font-semibold text-[#052424]">This page didn’t load</h1>
          <p className="mt-2 text-sm leading-6 text-[#43534f]">
            The app may have been updated while this tab was open. Reload to get the latest version — your sign-in is kept.
          </p>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
            <button
              type="button"
              onClick={() => { try { sessionStorage.removeItem(CHUNK_RELOAD_KEY) } catch { /* ignore */ } window.location.reload() }}
              className="min-h-[48px] rounded-full bg-gradient-to-r from-[#FF4B2B] to-[#E39A12] px-6 font-head text-sm font-bold text-white shadow-lg transition hover:-translate-y-0.5"
            >
              Reload page
            </button>
            <a
              href={import.meta.env.BASE_URL || '/'}
              className="inline-flex min-h-[48px] items-center justify-center rounded-full border border-[#052424]/15 px-6 font-head text-sm font-bold text-[#052424] transition hover:bg-[#052424]/5"
            >
              Go to homepage
            </a>
          </div>
        </div>
      </div>
    )
  }
}

const PAGE_TITLES = {
  '/': 'AtondaFleet — AI-Native Cargo & Fleet Management',
  '/fleet': 'AtondaFleet — AI-Native Cargo & Fleet Management',
  '/contact': 'Contact AtondaFleet — Talk to a Fleet Expert',
  '/privacy-policy': 'Privacy Policy — AtondaFleet',
  '/login': 'Log in — AtondaFleet',
  '/signup': 'Get Started — AtondaFleet',
  '/signup/create': 'Create your account — AtondaFleet',
  '/forgot-password': 'Reset password — AtondaFleet',
}

function GoogleSignInButton({ onCredential, onUnavailable, disabled, label }) {
  const buttonRef = useRef(null)
  const credentialHandler = useRef(onCredential)

  useEffect(() => {
    credentialHandler.current = onCredential
  }, [onCredential])

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID || !buttonRef.current) return undefined
    let active = true
    const renderGoogleButton = () => {
      const googleIdentity = window.google?.accounts?.id
      if (!active || !googleIdentity || !buttonRef.current) return false
      buttonRef.current.innerHTML = ''
      googleIdentity.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: (response) => {
          if (response.credential) credentialHandler.current(response.credential)
        },
      })
      googleIdentity.renderButton(buttonRef.current, {
        theme: 'filled_black',
        size: 'large',
        text: 'continue_with',
        shape: 'rectangular',
        width: Math.min(400, Math.max(180, buttonRef.current.clientWidth)),
      })
      return true
    }

    if (renderGoogleButton()) return () => { active = false }
    let script = document.querySelector('script[data-google-identity]')
    if (!script) {
      script = document.createElement('script')
      script.src = 'https://accounts.google.com/gsi/client'
      script.async = true
      script.defer = true
      script.dataset.googleIdentity = 'true'
      document.head.appendChild(script)
    }
    script.addEventListener('load', renderGoogleButton)
    return () => {
      active = false
      script.removeEventListener('load', renderGoogleButton)
    }
  }, [])

  if (!GOOGLE_CLIENT_ID) {
    return (
      <button
        type="button"
        className="auth-secondary"
        disabled={disabled}
        onClick={onUnavailable}
      >
        <svg aria-hidden="true" viewBox="0 0 48 48" className="h-5 w-5">
          <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
          <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
          <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
          <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
        </svg>
        {label}
      </button>
    )
  }

  return <div ref={buttonRef} className={`flex min-h-[44px] w-full justify-center ${disabled ? 'pointer-events-none opacity-50' : ''}`} />
}

function PasswordVisibilityIcon({ visible }) {
  if (visible) {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M2.5 12s3.5-5 9.5-5 9.5 5 9.5 5-3.5 5-9.5 5-9.5-5-9.5-5Z" />
        <circle cx="12" cy="12" r="2.5" />
        <path d="m4 4 16 16" />
      </svg>
    )
  }

  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2.5 12s3.5-5 9.5-5 9.5 5 9.5 5-3.5 5-9.5 5-9.5-5-9.5-5Z" />
      <circle cx="12" cy="12" r="2.5" />
    </svg>
  )
}

function PasswordField({ id, label, placeholder, value, onChange, autoComplete, visible, onVisibilityChange }) {
  return (
    <div className="auth-field">
      <label htmlFor={id}>{label}</label>
      <div className="auth-password">
        <input
          id={id}
          required
          type={visible ? 'text' : 'password'}
          autoComplete={autoComplete}
          placeholder={placeholder}
          value={value}
          onChange={onChange}
        />
        <button
          type="button"
          onClick={onVisibilityChange}
          aria-label={visible ? 'Hide password' : 'Show password'}
          aria-pressed={visible}
        >
          <PasswordVisibilityIcon visible={visible} />
        </button>
      </div>
    </div>
  )
}

export default function AppRoutes({
  token, accountProfile, accountProfileStatus, accountProfileError, retryAccountProfile, isDemoSession, startDemo, demoLoading, language, setLanguage, authMessage, setAuthMessage,
  handleLogin, loginForm, setLoginForm, rememberMe, setRememberMe, authLoading,
  googleLoginEmail, setGoogleLoginEmail, googleLoginCode, setGoogleLoginCode,
  handleGoogleLogin, handleVerifyGoogleLogin, handleRegister, registerForm,
  setRegisterForm, registrationEmail, registrationCode, setRegistrationEmail, setRegistrationCode,
  handleVerifyRegistration, handleResendRegistrationCode, portalProps, handleLogout,
  refreshAllResources, resources, fetchResource,
  forgotPasswordEmail, setForgotPasswordEmail, passwordResetCode, setPasswordResetCode,
  newPassword, setNewPassword, handleForgotPassword, handleResetPassword,
}) {
  const location = useLocation()
  useEffect(() => {
    document.title = PAGE_TITLES[location.pathname] ?? 'AtondaFleet — AI-Native Cargo & Fleet Management'
  }, [location.pathname])
  /* App booted fine: allow one future stale-chunk auto-reload again. */
  useEffect(() => {
    const id = window.setTimeout(() => {
      try { sessionStorage.removeItem(CHUNK_RELOAD_KEY) } catch { /* ignore */ }
    }, 10000)
    return () => window.clearTimeout(id)
  }, [])
  const [loginPasswordVisible, setLoginPasswordVisible] = useState(false)
  const [signupPasswordVisible, setSignupPasswordVisible] = useState(false)
  const copy = getSiteCopy(language)
  const isFleetWorkspace = ['/demo', '/portal', '/route-planner', '/fleet-manager', '/routes', '/safety', '/alerts', '/hos', '/diagnostics', '/ifta', '/cameras', '/vehicles', '/integrations', '/drivers', '/history', '/compliance', '/eld-records', '/organisation'].some(
    (path) => location.pathname === path || (['/drivers', '/vehicles', '/organisation'].includes(path) && location.pathname.startsWith(`${path}/`)),
  )
  const authLabels = {
    en: { remember: 'Remember me', forgot: 'Forgot password?', divider: 'OR CONTINUE WITH', google: 'Continue with Google' },
    fr: { remember: 'Se souvenir de moi', forgot: 'Mot de passe oublie ?', divider: 'OU CONTINUER AVEC', google: 'Continuer avec Google' },
    es: { remember: 'Recordarme', forgot: 'Olvidaste tu contrasena?', divider: 'O CONTINUAR CON', google: 'Continuar con Google' },
  }[language] ?? { remember: 'Remember me', forgot: 'Forgot password?', divider: 'OR CONTINUE WITH', google: 'Continue with Google' }

  return (
    <>
    <div className={isFleetWorkspace ? 'fleet-workspace' : undefined}>
    <RouteErrorBoundary key={location.pathname}>
    <Suspense fallback={<div className="grid min-h-[60svh] place-items-center text-sm text-[#43534f]" role="status">Loading…</div>}>
    <Routes>
      <Route path="/" element={<Landing token={token} isDemoSession={isDemoSession} startDemo={startDemo} demoLoading={demoLoading} language={language} setLanguage={setLanguage} />} />
      <Route path="/fleet" element={<Landing token={token} isDemoSession={isDemoSession} startDemo={startDemo} demoLoading={demoLoading} language={language} setLanguage={setLanguage} />} />
      <Route path="/contact" element={<ContactUsPage startDemo={startDemo} />} />
      <Route path="/privacy-policy" element={<PrivacyPolicyPage startDemo={startDemo} />} />

      <Route
        path="/login"
        element={
          <AuthPage title={getSiteCopy(language).signIn} subtitle={getSiteCopy(language).signInSub} message={authMessage} language={language} showIntelligence>
            {googleLoginEmail ? (
              <form className="flex flex-col gap-4" onSubmit={handleVerifyGoogleLogin}>
                <label className="font-head text-[11px] font-bold uppercase tracking-wider text-muted" htmlFor="google-login-code">Verification code sent to {googleLoginEmail}</label>
                <input id="google-login-code" required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={googleLoginCode} onChange={(e) => setGoogleLoginCode(e.target.value)} className="min-h-[54px] rounded-[14px] border border-border-strong bg-white/[0.045] px-3.5 py-3 text-center font-mono text-lg tracking-[0.35em] text-ink outline-none transition focus:border-accent focus:ring-4 focus:ring-accent/15" />
                <button type="submit" disabled={authLoading} className="auth-primary">{authLoading && <span className="auth-spinner" aria-hidden="true" />}{authLoading ? 'Verifying...' : 'Verify and continue'}</button>
                <button type="button" onClick={() => { setGoogleLoginEmail(''); setGoogleLoginCode('') }} className="self-center border-0 bg-transparent p-0.5 font-head text-xs font-semibold text-muted hover:text-accent">Use another sign-in method</button>
              </form>
            ) : (
              <form className="auth-login-form" onSubmit={handleLogin}>
                <div className="auth-field">
                  <label htmlFor="login-email">{copy.workEmail}</label>
                  <input id="login-email" required type="email" autoComplete="email" placeholder={copy.emailPlaceholder} value={loginForm.email}
                    onChange={(e) => setLoginForm((f) => ({ ...f, email: e.target.value }))} />
                </div>
                <PasswordField
                  id="login-password"
                  label={copy.password}
                  placeholder={copy.passwordPlaceholder}
                  value={loginForm.password}
                  onChange={(e) => setLoginForm((f) => ({ ...f, password: e.target.value }))}
                  autoComplete="current-password"
                  visible={loginPasswordVisible}
                  onVisibilityChange={() => setLoginPasswordVisible((visible) => !visible)}
                />
                <div className="flex items-center justify-between gap-3 text-sm">
                  <label className="flex cursor-pointer items-center gap-2 text-muted">
                    <input type="checkbox" checked={rememberMe} onChange={(e) => setRememberMe(e.target.checked)} className="h-4 w-4 accent-accent" />
                    {authLabels.remember}
                  </label>
                  <Link to="/forgot-password" className="text-accent transition hover:text-accent-hot">{authLabels.forgot}</Link>
                </div>
                <button type="submit" className="auth-primary" disabled={authLoading}>{authLoading && <span className="auth-spinner" aria-hidden="true" />}{authLoading ? 'Signing in...' : copy.enterPortal}</button>
                <div className="flex items-center gap-4 text-xs text-muted"><span className="h-px flex-1 bg-border-strong" />{authLabels.divider}<span className="h-px flex-1 bg-border-strong" /></div>
                <GoogleSignInButton label={authLabels.google} onCredential={handleGoogleLogin} onUnavailable={() => setAuthMessage('Google sign-in is not configured. Set VITE_GOOGLE_CLIENT_ID in the frontend environment.')} disabled={authLoading} />
                <button type="button" className="self-center border-0 bg-transparent p-0.5 font-head text-sm text-muted transition hover:text-accent" onClick={() => setLoginForm(DUMMY_LOGIN)}>{copy.testAccount}</button>
              </form>
            )}
            <p className="auth-footer"><Link to="/driver-login" className="transition hover:text-[#8f2712] hover:underline hover:underline-offset-2">Driver sign in</Link><span aria-hidden="true">·</span><Link to="/" className="transition hover:text-[#8f2712] hover:underline hover:underline-offset-2">{copy.home}</Link></p>
          </AuthPage>
        }
      />

      <Route
        path="/forgot-password"
        element={
          <AuthPage title="Reset password" subtitle="Request a secure reset code by email." message={authMessage} language={language}>
            <form className="flex flex-col gap-4" onSubmit={passwordResetCode ? handleResetPassword : handleForgotPassword}>
              <div className="flex flex-col gap-1.5 [&_label]:font-head [&_label]:text-[11px] [&_label]:font-bold [&_label]:uppercase [&_label]:tracking-wider [&_label]:text-muted [&_input]:min-h-[50px] [&_input]:rounded [&_input]:border [&_input]:border-border-strong [&_input]:bg-white/[0.045] [&_input]:px-3.5 [&_input]:py-3 [&_input]:text-ink [&_input]:outline-none focus:[&_input]:border-accent">
                <label htmlFor="reset-email">{copy.workEmail}</label>
                <input id="reset-email" required type="email" autoComplete="email" value={forgotPasswordEmail} onChange={(e) => setForgotPasswordEmail(e.target.value)} />
              </div>
              {authMessage.includes('reset code') || passwordResetCode ? (
                <>
                  <div className="flex flex-col gap-1.5 [&_label]:font-head [&_label]:text-[11px] [&_label]:font-bold [&_label]:uppercase [&_label]:tracking-wider [&_label]:text-muted [&_input]:min-h-[50px] [&_input]:rounded [&_input]:border [&_input]:border-border-strong [&_input]:bg-white/[0.045] [&_input]:px-3.5 [&_input]:py-3 [&_input]:text-ink [&_input]:outline-none focus:[&_input]:border-accent">
                    <label htmlFor="reset-code">Reset code</label>
                    <input id="reset-code" required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={passwordResetCode} onChange={(e) => setPasswordResetCode(e.target.value)} />
                  </div>
                  <PasswordField
                    id="reset-password"
                    label="New password"
                    placeholder="Enter a strong new password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    autoComplete="new-password"
                    visible={signupPasswordVisible}
                    onVisibilityChange={() => setSignupPasswordVisible((visible) => !visible)}
                  />
                </>
              ) : null}
              <button type="submit" disabled={authLoading} className="auth-primary">
                {authLoading && <span className="auth-spinner" aria-hidden="true" />}{authLoading ? 'Please wait...' : authMessage.includes('reset code') || passwordResetCode ? 'Reset password' : 'Send reset code'}
              </button>
              <Link to="/login" className="self-center text-xs font-semibold text-muted hover:text-accent">Back to sign in</Link>
            </form>
          </AuthPage>
        }
      />

      <Route
        path="/signup"
        element={registrationEmail ? <Navigate to="/signup/create" replace /> : <SignupIndustry language={language} />}
      />

      <Route
        path="/signup/create"
        element={
          <AuthPage
            title={registrationEmail ? 'Verify your email' : getSiteCopy(language).createAccount}
            subtitle={registrationEmail ? `Enter the verification code sent to ${registrationEmail}.` : getSiteCopy(language).createAccountSub}
            message={authMessage}
            language={language}
            variant="signup"
            headingAction={!registrationEmail && <Link className="signup-change-industry" to="/signup">{language === 'fr' ? 'Changer de secteur' : language === 'es' ? 'Cambiar de sector' : 'Change industry'}</Link>}
          >
            {registrationEmail ? (
              <form className="flex flex-col gap-4" onSubmit={handleVerifyRegistration}>
                <div className="flex flex-col gap-1.5 [&_label]:font-head [&_label]:text-[11px] [&_label]:font-bold [&_label]:uppercase [&_label]:tracking-wider [&_label]:text-muted [&_input]:min-h-[50px] [&_input]:rounded [&_input]:border [&_input]:border-border-strong [&_input]:bg-white/[0.045] [&_input]:px-3.5 [&_input]:py-3 [&_input]:text-ink [&_input]:outline-none focus:[&_input]:border-accent">
                  <label htmlFor="registration-code">Email verification code</label>
                  <input
                    id="registration-code"
                    required
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    placeholder="Enter 6-digit code"
                    value={registrationCode}
                    onChange={(e) => setRegistrationCode(e.target.value)}
                  />
                </div>
                <button type="submit" className="auth-primary" disabled={authLoading}>
                  {authLoading && <span className="auth-spinner" aria-hidden="true" />}{authLoading ? 'Verifying...' : 'Verify email'}
                </button>
                <button type="button" className="self-center border-0 bg-transparent p-0.5 font-head text-xs font-semibold text-muted transition hover:text-accent disabled:opacity-50" disabled={authLoading} onClick={handleResendRegistrationCode}>
                  Resend verification code
                </button>
                <button
                  type="button"
                  className="self-center border-0 bg-transparent p-0.5 font-head text-xs font-semibold text-muted transition hover:text-accent"
                  onClick={() => {
                    sessionStorage.removeItem('registrationEmail')
                    setRegistrationEmail('')
                    setAuthMessage('')
                  }}
                >
                  Use a different email
                </button>
              </form>
            ) : (
            <SignupOnboarding language={language} copy={copy} registerForm={registerForm} setRegisterForm={setRegisterForm} handleRegister={handleRegister} authLoading={authLoading} />
            )}
          </AuthPage>
        }
      />

      <Route path="/driver-login" element={<DriverPortal />} />
      <Route path="/driver-dashboard" element={<DriverPortal />} />
      <Route path="/demo" element={token || isDemoSession ? <Portal {...portalProps} managerMode={false} /> : <Navigate to="/login" replace />} />
      <Route path="/portal" element={token || isDemoSession ? <Portal {...portalProps} managerMode={false} /> : <Navigate to="/login" replace />} />
      <Route path="/route-planner" element={token || isDemoSession ? <Portal {...portalProps} plannerMode /> : <Navigate to="/login" replace />} />
      <Route path="/admin" element={
        !token ? <Navigate to="/login" replace /> :
          accountProfileStatus === 'error' ? (
            <div className="grid min-h-screen place-items-center bg-[#0b1017] p-6 text-slate-300">
              <div className="text-center">
                <p role="alert">Unable to load your administrator profile: {accountProfileError}</p>
                <div className="mt-4 flex justify-center gap-4">
                  <button type="button" onClick={retryAccountProfile} className="rounded-md border border-white/15 px-4 py-2 transition hover:-translate-y-px hover:border-[#FF4B2B]/70 hover:bg-white/10 hover:text-white active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">Try again</button>
                  <button type="button" onClick={handleLogout} className="rounded-md border border-white/15 px-4 py-2 transition hover:-translate-y-px hover:border-[#FF4B2B]/70 hover:bg-white/10 hover:text-white active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">Sign out</button>
                </div>
              </div>
            </div>
          ) :
          accountProfileStatus !== 'ready' ? <div className="grid min-h-screen place-items-center bg-[#0b1017] text-sm text-slate-300">Loading administrator profile...</div> :
            accountProfile?.is_admin ? <AdminConsole token={token} profile={accountProfile} handleLogout={handleLogout} /> :
              <Navigate to="/portal" replace />
      } />
      <Route path="/fleet-manager" element={token ? <Portal {...portalProps} managerMode /> : <Navigate to="/login" replace />} />
      <Route path="/routes" element={token ? <RoutesPage handleLogout={handleLogout} language={language} setLanguage={setLanguage} /> : <Navigate to="/login" replace />} />
      <Route path="/routes/:routeId" element={token ? <RoutesPage handleLogout={handleLogout} language={language} setLanguage={setLanguage} /> : <Navigate to="/login" replace />} />
      <Route path="/safety" element={token ? <SafetyPage token={token} handleLogout={handleLogout} /> : <Navigate to="/login" replace />} />
      <Route path="/alerts" element={token ? <EldAlertsPage token={token} handleLogout={handleLogout} /> : <Navigate to="/login" replace />} />
      <Route path="/hos" element={token ? <HoursOfServicePage token={token} handleLogout={handleLogout} /> : <Navigate to="/login" replace />} />
      <Route path="/diagnostics" element={token ? <VehicleHealthPage token={token} handleLogout={handleLogout} /> : <Navigate to="/login" replace />} />
      <Route path="/ifta" element={token ? <IftaMileagePage token={token} handleLogout={handleLogout} /> : <Navigate to="/login" replace />} />
      <Route path="/eld-records/:recordType" element={token ? <EldRecordProfile token={token} handleLogout={handleLogout} /> : <Navigate to="/login" replace />} />
      <Route path="/cameras" element={token ? <FeaturePlaceholderPage handleLogout={handleLogout} title="Cameras" subtitle="Camera status and video feed management." language={language} setLanguage={setLanguage} /> : <Navigate to="/login" replace />} />
      <Route path="/vehicles" element={token ? <VehiclesPage token={token} resources={resources} refreshAllResources={refreshAllResources} handleLogout={handleLogout} fetchResource={fetchResource} language={language} setLanguage={setLanguage} /> : <Navigate to="/login" replace />} />
      <Route path="/vehicles/:vehicleId" element={token ? <VehiclesPage token={token} resources={resources} refreshAllResources={refreshAllResources} handleLogout={handleLogout} fetchResource={fetchResource} language={language} setLanguage={setLanguage} /> : <Navigate to="/login" replace />} />
      <Route path="/integrations" element={token ? <IntegrationsPage token={token} handleLogout={handleLogout} refreshAllResources={refreshAllResources} language={language} setLanguage={setLanguage} /> : <Navigate to="/login" replace />} />
      <Route path="/organisation" element={token ? <OrganisationOverview token={token} handleLogout={handleLogout} /> : <Navigate to="/login" replace />} />
      <Route path="/organisation/reports/:reportType" element={token ? <OrganisationReportPage token={token} /> : <Navigate to="/login" replace />} />
      <Route path="/drivers" element={token ? <DriversPage token={token} resources={resources} refreshAllResources={refreshAllResources} handleLogout={handleLogout} fetchResource={fetchResource} language={language} setLanguage={setLanguage} /> : <Navigate to="/login" replace />} />
      <Route path="/drivers/:driverId" element={token ? <DriverDetailsPage token={token} resources={resources} refreshAllResources={refreshAllResources} handleLogout={handleLogout} fetchResource={fetchResource} language={language} setLanguage={setLanguage} /> : <Navigate to="/login" replace />} />
      <Route path="/history" element={token ? <HistoryPage token={token} resources={resources} refreshAllResources={refreshAllResources} handleLogout={handleLogout} fetchResource={fetchResource} language={language} setLanguage={setLanguage} /> : <Navigate to="/login" replace />} />
      <Route path="/history/:historyId" element={token ? <HistoryPage token={token} resources={resources} refreshAllResources={refreshAllResources} handleLogout={handleLogout} fetchResource={fetchResource} language={language} setLanguage={setLanguage} /> : <Navigate to="/login" replace />} />
      <Route path="/compliance" element={token ? <FleetCompliance token={token} resources={resources} refreshAllResources={refreshAllResources} handleLogout={handleLogout} language={language} setLanguage={setLanguage} /> : <Navigate to="/login" replace />} />
      <Route path="/compliance/documents/:kind/:recordId/:docType" element={token ? <FleetCompliance token={token} resources={resources} refreshAllResources={refreshAllResources} handleLogout={handleLogout} language={language} setLanguage={setLanguage} /> : <Navigate to="/login" replace />} />
      <Route path="/compliance/reports/:reportType" element={token ? <FleetCompliance token={token} resources={resources} refreshAllResources={refreshAllResources} handleLogout={handleLogout} language={language} setLanguage={setLanguage} /> : <Navigate to="/login" replace />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </Suspense>
    </RouteErrorBoundary>
    </div>
      {/* Portal/demo render these inside the FleetOverview header (aligned);
          every other workspace page keeps the fixed controls. */}
      {(token || isDemoSession) && !PUBLIC_PATHS.includes(location.pathname) && !['/admin', '/privacy-policy', '/portal', '/demo'].includes(location.pathname) && (
        <div className={`${isFleetWorkspace ? 'fleet-workspace ' : ''}fixed right-4 top-2 z-[10000] flex items-center gap-2 sm:top-4`}>
          <LanguageControl />
          {token && <AccountProfileControl />}
        </div>
      )}
      {!['/driver-login', '/driver-dashboard'].includes(location.pathname) && (
        <RouteErrorBoundary fallback={null}><Suspense fallback={null}><ChatbotDemo token={token} /></Suspense></RouteErrorBoundary>
      )}
    </>
  )
}
