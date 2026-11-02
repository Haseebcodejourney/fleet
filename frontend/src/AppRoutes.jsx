import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import ContactUsPage from './ContactUsPage'
import PrivacyPolicyPage from './PrivacyPolicyPage'
import ChatbotDemo from './ChatbotDemo'
import { getSiteCopy, PUBLIC_PATHS, DUMMY_LOGIN } from './appShared'
import { AccountProfileControl } from './AppShellComponents'
import { Landing, FleetCompliance } from './AppPagesPrimary'
import { VehiclesPage, HistoryPage } from './AppPagesOperations'
import { DriversPage, DriverDetailsPage } from './AppPagesDrivers'
import { RoutesPage, IntegrationsPage, FeaturePlaceholderPage, AuthPage } from './AppPagesExtra'
import { SafetyPage, EldAlertsPage, HoursOfServicePage, VehicleHealthPage, IftaMileagePage } from './AppPagesEld'
import { Portal } from './AppFleetViews'
import { AdminConsole } from './AppAdminConsole'

export default function AppRoutes({
  token, accountProfile, accountProfileStatus, isDemoSession, startDemo, demoLoading, language, setLanguage, authMessage,
  handleLogin, loginForm, setLoginForm, authLoading, handleRegister, registerForm,
  setRegisterForm, registrationEmail, registrationCode, setRegistrationEmail, setRegistrationCode,
  handleVerifyRegistration, handleResendRegistrationCode, portalProps, handleLogout,
  refreshAllResources, resources, fetchResource,
}) {
  const location = useLocation()
  const copy = getSiteCopy(language)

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
            <form className="flex flex-col gap-4" onSubmit={handleLogin}>
              <div className="flex flex-col gap-1.5 [&_label]:font-head [&_label]:text-[11px] [&_label]:font-bold [&_label]:uppercase [&_label]:tracking-wider [&_label]:text-muted [&_input]:min-h-[50px] [&_input]:rounded [&_input]:border [&_input]:border-border-strong [&_input]:bg-white/[0.045] [&_input]:px-3.5 [&_input]:py-3 [&_input]:text-ink [&_input]:outline-none focus:[&_input]:border-accent focus:[&_input]:bg-accent-soft [&_select]:min-h-[50px] [&_select]:rounded [&_select]:border [&_select]:border-border-strong [&_select]:bg-white/[0.045] [&_select]:px-3.5 [&_select]:text-ink">
                <label htmlFor="login-email">{copy.workEmail}</label>
                <input id="login-email" required type="email" autoComplete="email" placeholder={copy.emailPlaceholder} value={loginForm.email}
                  onChange={(e) => setLoginForm((f) => ({ ...f, email: e.target.value }))} />
              </div>
              <div className="flex flex-col gap-1.5 [&_label]:font-head [&_label]:text-[11px] [&_label]:font-bold [&_label]:uppercase [&_label]:tracking-wider [&_label]:text-muted [&_input]:min-h-[50px] [&_input]:rounded [&_input]:border [&_input]:border-border-strong [&_input]:bg-white/[0.045] [&_input]:px-3.5 [&_input]:py-3 [&_input]:text-ink [&_input]:outline-none focus:[&_input]:border-accent focus:[&_input]:bg-accent-soft [&_select]:min-h-[50px] [&_select]:rounded [&_select]:border [&_select]:border-border-strong [&_select]:bg-white/[0.045] [&_select]:px-3.5 [&_select]:text-ink">
                <label htmlFor="login-password">{copy.password}</label>
                <input id="login-password" required type="password" autoComplete="current-password" placeholder={copy.passwordPlaceholder} value={loginForm.password}
                  onChange={(e) => setLoginForm((f) => ({ ...f, password: e.target.value }))} />
              </div>
              <button type="submit" className="inline-flex items-center justify-center rounded-md bg-accent px-6 py-3 font-head text-sm font-bold uppercase tracking-wide text-ink transition hover:bg-accent-hot disabled:cursor-default disabled:opacity-45 mt-1 w-full uppercase tracking-wide" disabled={authLoading}>{authLoading ? 'Signing in...' : copy.enterPortal}</button>
              <button type="button" className="self-center border-0 bg-transparent p-0.5 font-head text-xs font-semibold text-muted transition hover:text-accent" onClick={() => setLoginForm(DUMMY_LOGIN)}>{copy.testAccount}</button>
              <p className="mt-1.5 flex flex-wrap items-center justify-center gap-2 text-center text-xs text-muted [&_a]:font-semibold [&_a]:text-ink hover:[&_a]:text-accent [&_span]:text-accent">{copy.newToAtonda} <Link to="/signup">{copy.createAnAccount}</Link><span>•</span><Link to="/">{copy.home}</Link></p>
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
              <div className="flex flex-col gap-1.5 [&_label]:font-head [&_label]:text-[11px] [&_label]:font-bold [&_label]:uppercase [&_label]:tracking-wider [&_label]:text-muted [&_input]:min-h-[50px] [&_input]:rounded [&_input]:border [&_input]:border-border-strong [&_input]:bg-white/[0.045] [&_input]:px-3.5 [&_input]:py-3 [&_input]:text-ink [&_input]:outline-none focus:[&_input]:border-accent focus:[&_input]:bg-accent-soft [&_select]:min-h-[50px] [&_select]:rounded [&_select]:border [&_select]:border-border-strong [&_select]:bg-white/[0.045] [&_select]:px-3.5 [&_select]:text-ink">
                <label htmlFor="signup-password">{copy.createPassword}</label>
                <input id="signup-password" required type="password" autoComplete="new-password" placeholder={copy.newPasswordPlaceholder} value={registerForm.password}
                  onChange={(e) => setRegisterForm((f) => ({ ...f, password: e.target.value }))} />
              </div>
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
      {token && !PUBLIC_PATHS.includes(location.pathname) && location.pathname !== '/admin' && <AccountProfileControl />}
      <ChatbotDemo token={token} />
    </>
  )
}
