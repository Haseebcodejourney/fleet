import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import ContactUsPage from './ContactUsPage'
import PrivacyPolicyPage from './PrivacyPolicyPage'
import ChatbotDemo from './ChatbotDemo'
import { getSiteCopy, PUBLIC_PATHS, DUMMY_LOGIN, GOOGLE_CLIENT_ID } from './appShared'
import { AccountProfileControl, LanguageControl } from './AppShellComponents'
import { Landing, FleetCompliance } from './AppPagesPrimary'
import { VehiclesPage, HistoryPage } from './AppPagesOperations'
import { DriversPage, DriverDetailsPage } from './AppPagesDrivers'
import { RoutesPage, IntegrationsPage, FeaturePlaceholderPage, AuthPage } from './AppPagesExtra'
import { SafetyPage, EldAlertsPage, HoursOfServicePage, VehicleHealthPage, IftaMileagePage } from './AppPagesEld'
import { Portal } from './AppFleetViews'
import { AdminConsole } from './AppAdminConsole'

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
        className="flex min-h-[64px] w-full items-center justify-center gap-3 rounded-xl border border-border-strong bg-white/[0.045] font-head text-lg font-bold text-ink transition hover:bg-white/[0.08] disabled:opacity-50"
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

  return <div ref={buttonRef} className={`flex min-h-[64px] w-full justify-center ${disabled ? 'pointer-events-none opacity-50' : ''}`} />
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
    <div className="flex flex-col gap-1.5 [&_label]:font-head [&_label]:text-[11px] [&_label]:font-bold [&_label]:uppercase [&_label]:tracking-wider [&_label]:text-muted [&_input]:min-h-[50px] [&_input]:w-full [&_input]:rounded [&_input]:border [&_input]:border-border-strong [&_input]:bg-white/[0.045] [&_input]:px-3.5 [&_input]:py-3 [&_input]:pr-12 [&_input]:text-ink [&_input]:outline-none focus:[&_input]:border-accent focus:[&_input]:bg-accent-soft">
      <label htmlFor={id}>{label}</label>
      <div className="relative">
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
          className="absolute right-1 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded text-body transition hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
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
  token, accountProfile, accountProfileStatus, isDemoSession, startDemo, demoLoading, language, setLanguage, authMessage, setAuthMessage,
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
  const [loginPasswordVisible, setLoginPasswordVisible] = useState(false)
  const [signupPasswordVisible, setSignupPasswordVisible] = useState(false)
  const copy = getSiteCopy(language)
  const authLabels = {
    en: { remember: 'Remember me', forgot: 'Forgot password?', divider: 'OR CONTINUE WITH', google: 'Continue with Google' },
    fr: { remember: 'Se souvenir de moi', forgot: 'Mot de passe oublie ?', divider: 'OU CONTINUER AVEC', google: 'Continuer avec Google' },
    es: { remember: 'Recordarme', forgot: 'Olvidaste tu contrasena?', divider: 'O CONTINUAR CON', google: 'Continuar con Google' },
  }[language] ?? { remember: 'Remember me', forgot: 'Forgot password?', divider: 'OR CONTINUE WITH', google: 'Continue with Google' }

  return (
    <>
    <Routes>
      <Route path="/" element={<Landing token={token} isDemoSession={isDemoSession} startDemo={startDemo} demoLoading={demoLoading} language={language} setLanguage={setLanguage} />} />
      <Route path="/fleet" element={<Landing token={token} isDemoSession={isDemoSession} startDemo={startDemo} demoLoading={demoLoading} language={language} setLanguage={setLanguage} />} />
      <Route path="/contact" element={<ContactUsPage startDemo={startDemo} />} />
      <Route path="/privacy-policy" element={<PrivacyPolicyPage startDemo={startDemo} />} />

      <Route
        path="/login"
        element={
          <AuthPage title={getSiteCopy(language).signIn} subtitle={getSiteCopy(language).signInSub} message={authMessage} language={language}>
            {googleLoginEmail ? (
              <form className="flex flex-col gap-4" onSubmit={handleVerifyGoogleLogin}>
                <label className="font-head text-[11px] font-bold uppercase tracking-wider text-muted" htmlFor="google-login-code">Verification code sent to {googleLoginEmail}</label>
                <input id="google-login-code" required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={googleLoginCode} onChange={(e) => setGoogleLoginCode(e.target.value)} className="min-h-[50px] rounded border border-border-strong bg-white/[0.045] px-3.5 py-3 text-ink outline-none focus:border-accent" />
                <button type="submit" disabled={authLoading} className="min-h-[54px] rounded-md bg-accent px-6 py-3 font-head text-sm font-bold uppercase text-ink transition hover:bg-accent-hot disabled:opacity-45">{authLoading ? 'Verifying...' : 'Verify and continue'}</button>
                <button type="button" onClick={() => { setGoogleLoginEmail(''); setGoogleLoginCode('') }} className="self-center border-0 bg-transparent p-0.5 font-head text-xs font-semibold text-muted hover:text-accent">Use another sign-in method</button>
              </form>
            ) : (
              <form className="flex flex-col gap-4" onSubmit={handleLogin}>
                <div className="flex flex-col gap-1.5 [&_label]:font-head [&_label]:text-[11px] [&_label]:font-bold [&_label]:uppercase [&_label]:tracking-wider [&_label]:text-muted [&_input]:min-h-[50px] [&_input]:rounded [&_input]:border [&_input]:border-border-strong [&_input]:bg-white/[0.045] [&_input]:px-3.5 [&_input]:py-3 [&_input]:text-ink [&_input]:outline-none focus:[&_input]:border-accent focus:[&_input]:bg-accent-soft">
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
                <button type="submit" className="inline-flex min-h-[64px] w-full items-center justify-center rounded-xl bg-accent px-6 py-3 font-head text-lg font-bold uppercase text-ink transition hover:bg-accent-hot disabled:cursor-default disabled:opacity-45" disabled={authLoading}>{authLoading ? 'Signing in...' : copy.enterPortal}</button>
                <div className="flex items-center gap-4 text-xs text-muted"><span className="h-px flex-1 bg-border-strong" />{authLabels.divider}<span className="h-px flex-1 bg-border-strong" /></div>
                <GoogleSignInButton label={authLabels.google} onCredential={handleGoogleLogin} onUnavailable={() => setAuthMessage('Google sign-in is not configured. Set VITE_GOOGLE_CLIENT_ID in the frontend environment.')} disabled={authLoading} />
                <button type="button" className="self-center border-0 bg-transparent p-0.5 font-head text-sm text-muted transition hover:text-accent" onClick={() => setLoginForm(DUMMY_LOGIN)}>{copy.testAccount}</button>
              </form>
            )}
            <p className="mt-5 flex flex-wrap items-center justify-center gap-2 text-center text-xs text-muted [&_a]:font-semibold [&_a]:text-ink hover:[&_a]:text-accent [&_span]:text-accent">{copy.newToAtonda} <Link to="/signup">{copy.createAnAccount}</Link><span>•</span><Link to="/">{copy.home}</Link></p>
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
              <button type="submit" disabled={authLoading} className="min-h-[54px] rounded-md bg-accent px-6 py-3 font-head text-sm font-bold uppercase text-ink transition hover:bg-accent-hot disabled:opacity-45">
                {authLoading ? 'Please wait...' : authMessage.includes('reset code') || passwordResetCode ? 'Reset password' : 'Send reset code'}
              </button>
              <Link to="/login" className="self-center text-xs font-semibold text-muted hover:text-accent">Back to sign in</Link>
            </form>
          </AuthPage>
        }
      />

      <Route
        path="/signup"
        element={
          <AuthPage
            title={registrationEmail ? 'Verify your email' : getSiteCopy(language).createAccount}
            subtitle={registrationEmail ? `Enter the verification code sent to ${registrationEmail}.` : getSiteCopy(language).createAccountSub}
            message={authMessage}
            language={language}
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
                <button type="submit" className="inline-flex items-center justify-center rounded-md bg-accent px-6 py-3 font-head text-sm font-bold uppercase tracking-wide text-ink transition hover:bg-accent-hot disabled:cursor-default disabled:opacity-45" disabled={authLoading}>
                  {authLoading ? 'Verifying...' : 'Verify email'}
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
            <form className="flex flex-col gap-4" onSubmit={handleRegister}>
              <div className="flex flex-col gap-1.5 [&_label]:font-head [&_label]:text-[11px] [&_label]:font-bold [&_label]:uppercase [&_label]:tracking-wider [&_label]:text-muted [&_input]:min-h-[50px] [&_input]:rounded [&_input]:border [&_input]:border-border-strong [&_input]:bg-white/[0.045] [&_input]:px-3.5 [&_input]:py-3 [&_input]:text-ink [&_input]:outline-none focus:[&_input]:border-accent focus:[&_input]:bg-accent-soft [&_select]:min-h-[50px] [&_select]:rounded [&_select]:border [&_select]:border-border-strong [&_select]:bg-white/[0.045] [&_select]:px-3.5 [&_select]:text-ink">
                <label htmlFor="signup-email">{copy.workEmail}</label>
                <input id="signup-email" required type="email" autoComplete="email" placeholder={copy.emailPlaceholder} value={registerForm.email}
                  onChange={(e) => setRegisterForm((f) => ({ ...f, email: e.target.value }))} />
              </div>
              <div className="flex flex-col gap-1.5 [&_label]:font-head [&_label]:text-[11px] [&_label]:font-bold [&_label]:uppercase [&_label]:tracking-wider [&_label]:text-muted [&_input]:min-h-[50px] [&_input]:rounded [&_input]:border [&_input]:border-border-strong [&_input]:bg-white/[0.045] [&_input]:px-3.5 [&_input]:py-3 [&_input]:text-ink [&_input]:outline-none focus:[&_input]:border-accent focus:[&_input]:bg-accent-soft [&_select]:min-h-[50px] [&_select]:rounded [&_select]:border [&_select]:border-border-strong [&_select]:bg-white/[0.045] [&_select]:px-3.5 [&_select]:text-ink">
                <label htmlFor="signup-name">{copy.fullName}</label>
                <input id="signup-name" required autoComplete="name" placeholder={copy.namePlaceholder} value={registerForm.full_name}
                  onChange={(e) => setRegisterForm((f) => ({ ...f, full_name: e.target.value }))} />
              </div>
              <PasswordField
                id="signup-password"
                label={copy.createPassword}
                placeholder={copy.newPasswordPlaceholder}
                value={registerForm.password}
                onChange={(e) => setRegisterForm((f) => ({ ...f, password: e.target.value }))}
                autoComplete="new-password"
                visible={signupPasswordVisible}
                onVisibilityChange={() => setSignupPasswordVisible((visible) => !visible)}
              />
              <div className="flex flex-col gap-1.5 [&_label]:font-head [&_label]:text-[11px] [&_label]:font-bold [&_label]:uppercase [&_label]:tracking-wider [&_label]:text-muted [&_input]:min-h-[50px] [&_input]:rounded [&_input]:border [&_input]:border-border-strong [&_input]:bg-white/[0.045] [&_input]:px-3.5 [&_input]:py-3 [&_input]:text-ink [&_input]:outline-none focus:[&_input]:border-accent focus:[&_input]:bg-accent-soft [&_select]:min-h-[50px] [&_select]:rounded [&_select]:border [&_select]:border-border-strong [&_select]:bg-white/[0.045] [&_select]:px-3.5 [&_select]:text-ink">
                <label htmlFor="account-type">{copy.workspaceType}</label>
                <select id="account-type" value={registerForm.account_type}
                  onChange={(e) => setRegisterForm((f) => ({ ...f, account_type: e.target.value }))}>
                  <option value="individual">{copy.independentOperator}</option>
                  <option value="company">{copy.fleetCompany}</option>
                </select>
              </div>
              <div className="flex flex-col gap-1.5 [&_label]:font-head [&_label]:text-[11px] [&_label]:font-bold [&_label]:uppercase [&_label]:tracking-wider [&_label]:text-muted [&_input]:min-h-[50px] [&_input]:rounded [&_input]:border [&_input]:border-border-strong [&_input]:bg-white/[0.045] [&_input]:px-3.5 [&_input]:py-3 [&_input]:text-ink [&_input]:outline-none focus:[&_input]:border-accent focus:[&_input]:bg-accent-soft [&_select]:min-h-[50px] [&_select]:rounded [&_select]:border [&_select]:border-border-strong [&_select]:bg-white/[0.045] [&_select]:px-3.5 [&_select]:text-ink">
                <label htmlFor="company-name">{copy.companyName} {registerForm.account_type === 'company' ? '' : copy.optional}</label>
                <input id="company-name" required={registerForm.account_type === 'company'} autoComplete="organization" placeholder={copy.companyPlaceholder} value={registerForm.company_name}
                  onChange={(e) => setRegisterForm((f) => ({ ...f, company_name: e.target.value }))} />
              </div>
              <button type="submit" className="inline-flex items-center justify-center rounded-md bg-accent px-6 py-3 font-head text-sm font-bold uppercase tracking-wide text-ink transition hover:bg-accent-hot disabled:cursor-default disabled:opacity-45 mt-1 w-full uppercase tracking-wide" disabled={authLoading}>{authLoading ? 'Creating workspace...' : copy.createWorkspace}</button>
              <p className="mt-1.5 flex flex-wrap items-center justify-center gap-2 text-center text-xs text-muted [&_a]:font-semibold [&_a]:text-ink hover:[&_a]:text-accent [&_span]:text-accent">{copy.alreadyHaveAccess} <Link to="/login">{copy.signIn}</Link><span>•</span><Link to="/">{copy.home}</Link></p>
            </form>
            )}
          </AuthPage>
        }
      />

      <Route path="/demo" element={token || isDemoSession ? <Portal {...portalProps} managerMode={false} /> : <Navigate to="/login" replace />} />
      <Route path="/portal" element={token || isDemoSession ? <Portal {...portalProps} managerMode={false} /> : <Navigate to="/login" replace />} />
      <Route path="/route-planner" element={token || isDemoSession ? <Portal {...portalProps} plannerMode /> : <Navigate to="/login" replace />} />
      <Route path="/admin" element={
        !token ? <Navigate to="/login" replace /> :
          accountProfileStatus !== 'ready' ? <div className="grid min-h-screen place-items-center bg-[#0b1017] text-sm text-slate-300">Loading administrator profile...</div> :
            accountProfile?.is_admin ? <AdminConsole token={token} profile={accountProfile} handleLogout={handleLogout} /> :
              <Navigate to="/portal" replace />
      } />
      <Route path="/fleet-manager" element={token ? <Portal {...portalProps} managerMode /> : <Navigate to="/login" replace />} />
      <Route path="/routes" element={token ? <RoutesPage handleLogout={handleLogout} language={language} setLanguage={setLanguage} /> : <Navigate to="/login" replace />} />
      <Route path="/safety" element={token ? <SafetyPage token={token} handleLogout={handleLogout} /> : <Navigate to="/login" replace />} />
      <Route path="/alerts" element={token ? <EldAlertsPage token={token} handleLogout={handleLogout} /> : <Navigate to="/login" replace />} />
      <Route path="/hos" element={token ? <HoursOfServicePage token={token} handleLogout={handleLogout} /> : <Navigate to="/login" replace />} />
      <Route path="/diagnostics" element={token ? <VehicleHealthPage token={token} handleLogout={handleLogout} /> : <Navigate to="/login" replace />} />
      <Route path="/ifta" element={token ? <IftaMileagePage token={token} handleLogout={handleLogout} /> : <Navigate to="/login" replace />} />
      <Route path="/cameras" element={token ? <FeaturePlaceholderPage handleLogout={handleLogout} title="Cameras" subtitle="Camera status and video feed management." language={language} setLanguage={setLanguage} /> : <Navigate to="/login" replace />} />
      <Route path="/vehicles" element={token ? <VehiclesPage token={token} resources={resources} refreshAllResources={refreshAllResources} handleLogout={handleLogout} fetchResource={fetchResource} language={language} setLanguage={setLanguage} /> : <Navigate to="/login" replace />} />
      <Route path="/integrations" element={token ? <IntegrationsPage token={token} handleLogout={handleLogout} refreshAllResources={refreshAllResources} language={language} setLanguage={setLanguage} /> : <Navigate to="/login" replace />} />
      <Route path="/drivers" element={token ? <DriversPage token={token} resources={resources} refreshAllResources={refreshAllResources} handleLogout={handleLogout} fetchResource={fetchResource} language={language} setLanguage={setLanguage} /> : <Navigate to="/login" replace />} />
      <Route path="/drivers/:driverId" element={token ? <DriverDetailsPage token={token} resources={resources} refreshAllResources={refreshAllResources} handleLogout={handleLogout} fetchResource={fetchResource} language={language} setLanguage={setLanguage} /> : <Navigate to="/login" replace />} />
      <Route path="/history" element={token ? <HistoryPage token={token} resources={resources} refreshAllResources={refreshAllResources} handleLogout={handleLogout} fetchResource={fetchResource} language={language} setLanguage={setLanguage} /> : <Navigate to="/login" replace />} />
      <Route path="/compliance" element={token ? <FleetCompliance token={token} resources={resources} refreshAllResources={refreshAllResources} handleLogout={handleLogout} language={language} setLanguage={setLanguage} /> : <Navigate to="/login" replace />} />
    </Routes>
      {(token || isDemoSession) && !PUBLIC_PATHS.includes(location.pathname) && !['/admin', '/privacy-policy'].includes(location.pathname) && (
        <div className="fixed right-4 top-2 z-[10000] flex items-center gap-2 sm:top-4">
          <LanguageControl />
          {token && <AccountProfileControl />}
        </div>
      )}
      <ChatbotDemo token={token} />
    </>
  )
}
