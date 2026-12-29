import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import dashboardImage from './assets/dashboardimage.png'
import heroVideo from './assets/Hailuo_Video_A cinematic realistic fleet of_554063152114913281.mp4'
import { useT } from './appContexts'
import { FleetPortalRail, EyebrowRow, ComplianceStatusPill } from './AppShellComponents'
import { RailItemIcon } from './AppIcons'
import { useLandingMotion } from './useLandingMotion'
import TerminalStyleHeader from './TerminalStyleHeader'
import TerminalStyleFooter from './TerminalStyleFooter'
import TerminalStyleFAQ from './TerminalStyleFAQ'
import TerminalStyleContact from './TerminalStyleContact'
import TerminalStyleQuote from './TerminalStyleQuote'
import TerminalStylePlatform from './TerminalStylePlatform'
import TerminalStyleCalculator, { IFTACalculator } from './TerminalStyleCalculator'
import TerminalStyleProductGrid from './TerminalStyleProductGrid'
import TerminalStyleHero from './TerminalStyleHero'
import TerminalStyleYOSIntro from './TerminalStyleYOSIntro'
import TerminalStyleLogoGrid from './TerminalStyleLogoGrid'

/* Compliance-only code: split out of the landing bundle. */
const ComplianceDashboard = lazy(() => import('./ComplianceDashboard'))
const FleetReportProfile = lazy(() => import('./FleetReports').then((m) => ({ default: m.FleetReportProfile })))

export function Landing({ token, isDemoSession, startDemo, demoLoading, language, setLanguage }) {
  const landingRef = useRef(null)
  const videoRef = useRef(null)
  useLandingMotion(landingRef)

  const location = useLocation()

  /* Hash deep-links (/#platform from /contact etc.): scroll after paint. */
  useEffect(() => {
    if (!location.hash) return undefined
    const id = location.hash.slice(1)
    const timers = [60, 350, 900].map((ms) =>
      window.setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' }), ms),
    )
    return () => timers.forEach((t) => window.clearTimeout(t))
  }, [location.hash])

  useEffect(() => {
    const video = videoRef.current
    if (!video) return undefined
    video.muted = true
    /* Respect reduced-motion / data-saver: poster only, no autoplay. */
    const saveData = navigator.connection?.saveData
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (saveData || reduced) return undefined
    const play = video.play()
    if (play?.catch) play.catch(() => {})
    /* Pause the fixed background video once the hero is scrolled past
       (it is fully covered by opaque sections) to save CPU/battery. */
    const onScroll = () => {
      const past = window.scrollY > window.innerHeight * 1.6
      if (past && !video.paused) video.pause()
      else if (!past && video.paused) video.play().catch(() => {})
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  // Only overflow-x-clip — overflow-x-hidden creates a containing block and breaks hero sticky.
  return (
    <div ref={landingRef} className="relative isolate min-h-screen min-h-[100svh] overflow-x-clip text-body font-body">
      <div className="pointer-events-none fixed inset-0 -z-20 overflow-hidden" aria-hidden="true">
        <video
          ref={videoRef}
          className="h-full w-full object-cover brightness-[1.14] contrast-[1.08] saturate-[1.08]"
          autoPlay
          muted
          loop
          playsInline
          preload="metadata"
          poster={dashboardImage}
        >
          <source src={heroVideo} type="video/mp4" />
        </video>
      </div>
      <div
        className="pointer-events-none fixed inset-0 -z-10"
        aria-hidden="true"
        style={{
          background: 'linear-gradient(180deg, rgba(4,4,6,.42) 0%, rgba(4,4,6,.28) 38%, rgba(4,4,6,.55) 100%), radial-gradient(1000px 500px at 20% 8%, rgba(255,75,43,.1), transparent 62%)',
        }}
      />

      <TerminalStyleHeader onRequestDemo={startDemo} />
      <h1 className="sr-only">AtondaFleet — AI-native cargo and fleet management</h1>

      <TerminalStyleHero />
      <TerminalStyleProductGrid />
      <TerminalStyleYOSIntro />
      <TerminalStyleCalculator />
      <IFTACalculator />
      <TerminalStylePlatform />

      <TerminalStyleQuote />

      <div className="relative z-10">
        <TerminalStyleContact />
        <TerminalStyleFAQ />
        <TerminalStyleLogoGrid />
        <TerminalStyleFooter />
      </div>
    </div>
  )
}

export function FleetCompliance({ token, resources, refreshAllResources, handleLogout, language, setLanguage }) {
  const navigate = useNavigate()
  const location = useLocation()
  const [railCollapsed, setRailCollapsed] = useState(false)
  const [compliancePermissions, setCompliancePermissions] = useState(null)

  const trucks = resources.trucks?.items ?? []
  const drivers = resources.drivers?.items ?? []
  const maintenance = resources.maintenance?.items ?? []
  const ifta = resources.ifta?.items ?? []

  const now = new Date()
  const msPerDay = 24 * 60 * 60 * 1000

  const expiringDrivers = drivers.filter((driver) => {
    if (!driver.license_expiry) return false
    const expiry = new Date(driver.license_expiry)
    const diff = (expiry.getTime() - now.getTime()) / msPerDay
    return diff >= 0 && diff <= 30
  })

  const expiredDrivers = drivers.filter((driver) => {
    if (!driver.license_expiry) return false
    const expiry = new Date(driver.license_expiry)
    return expiry.getTime() < now.getTime()
  })

  const overdueMaintenance = maintenance.filter((entry) => {
    if (!entry.service_date) return false
    const serviceDate = new Date(entry.service_date)
    const diff = (now.getTime() - serviceDate.getTime()) / msPerDay
    return diff > 120
  })

  const totalRiskItems = expiredDrivers.length + expiringDrivers.length + overdueMaintenance.length

  const iftaCoverage = trucks.length === 0
    ? 0
    : Math.round((Math.min(ifta.length, trucks.length) / trucks.length) * 100)
  const t = useT()

  return (
    <div className="fm-shell relative grid h-svh min-h-0 grid-rows-[minmax(0,1fr)] overflow-hidden text-ink md:grid-cols-[auto_minmax(0,1fr)]">
      <FleetPortalRail
        railCollapsed={railCollapsed}
        setRailCollapsed={setRailCollapsed}
        currentPath={location.pathname}
        navigate={navigate}
        handleLogout={handleLogout}
      />
      <div className="fleet-manager-scroll flex min-h-0 min-w-0 flex-col overflow-y-auto overscroll-contain">
        <header className="fm-topbar z-10 shrink-0 border-b border-border px-4 py-3 pl-16 pr-[7.5rem] sm:px-6 sm:pl-16 sm:pr-[8rem] md:pl-6 xl:px-8 xl:pr-[8rem] max-md:sticky max-md:top-0 max-md:z-[998]">
          <div className="compliance-header mx-auto flex w-full max-w-[1680px] flex-wrap items-center justify-between gap-4">
            <div className="flex min-w-0 items-center gap-3">
              <a href="/" className="fm-logo-tile grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-white transition hover:-translate-y-px focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" aria-label="AtondaFleet home"><RailItemIcon itemKey="safety" /></a>
              <div className="min-w-0">
                <p className="font-head text-[10px] font-bold uppercase tracking-[0.16em] text-muted">{t('Operations')} <span className="text-accent">/</span> {t('Compliance')}</p>
                <h1 className="flex items-center gap-2 font-head text-[20px] font-semibold leading-tight tracking-[-0.01em] text-ink">{t('Fleet Compliance')}</h1>
                <p className="hidden truncate text-[12px] text-muted lg:block">{t('Document compliance, audits and reports across the fleet.')}</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button className="h-10 rounded-xl bg-gradient-to-br from-[#ff6a4d] to-[#ff4b2b] px-4 font-head text-xs font-bold text-white shadow-[0_10px_24px_rgba(255,75,43,0.3)] transition hover:-translate-y-px hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:translate-y-0" onClick={refreshAllResources} disabled={!token}>{t('Sync Compliance Data')}</button>
              <button className="h-10 rounded-xl border border-border bg-card px-3.5 font-head text-xs font-semibold text-ink transition hover:-translate-y-px hover:border-border-strong focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent active:translate-y-0" onClick={() => navigate('/portal')}>{t('Back to Portal')}</button>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full min-w-0 max-w-[1680px] space-y-5 break-words px-4 py-5 pb-28 sm:px-6 xl:px-8">
          <Suspense fallback={<div role="status">Loading…</div>}>{location.pathname.startsWith('/compliance/reports/') ? <FleetReportProfile token={token} /> : <ComplianceDashboard token={token} onPermissions={setCompliancePermissions} />}</Suspense>
          {location.pathname === '/compliance' && compliancePermissions?.manage && <>
          <div className="flex items-center gap-3 pt-2">
            <span className="fm-head-tile !h-10 !w-10 !rounded-xl"><RailItemIcon itemKey="fleet-view" /></span>
            <div>
              <p className="font-head text-[10px] font-bold uppercase tracking-[0.16em] text-muted">{t('Operations')} <span className="text-accent">/</span> {t('Overview')}</p>
              <h2 className="font-head text-xl font-semibold tracking-[-0.01em] text-ink">{t('Existing fleet overview')}</h2>
            </div>
          </div>
          <section className="fm-hero relative overflow-hidden rounded-3xl p-6 text-white md:p-8">
            <EyebrowRow label={t('FLEET COMPLIANCE')} />
            <h3 className="mt-2 flex max-w-2xl items-start gap-2.5 font-head text-2xl font-semibold leading-tight tracking-[-0.01em] md:text-[28px]"><span className="mt-1 shrink-0 text-accent"><RailItemIcon itemKey="safety" /></span>{t('Stay audit-ready with a clear compliance command center')}</h3>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-white/70">{t('Track driver license status, maintenance risk, and IFTA record coverage in one place.')}</p>
          </section>

          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <article className="fm-card fm-stat p-5 [&_p]:text-xs [&_p]:uppercase [&_p]:tracking-wider [&_p]:text-muted [&_strong]:mt-2 [&_strong]:mb-3 [&_strong]:block [&_strong]:font-head [&_strong]:text-[32px] [&_strong]:leading-none [&_strong]:tracking-[-0.03em] [&_strong]:tabular-nums [&_strong]:text-ink">
              <p>{t('Fleet Units')}</p>
              <strong>{trucks.length}</strong>
              <ComplianceStatusPill
                status={trucks.length > 0 ? 'ok' : 'warn'}
                label={t(trucks.length > 0 ? 'Active' : 'No vehicles')}
              />
            </article>

            <article className="fm-card fm-stat p-5 [&_p]:text-xs [&_p]:uppercase [&_p]:tracking-wider [&_p]:text-muted [&_strong]:mt-2 [&_strong]:mb-3 [&_strong]:block [&_strong]:font-head [&_strong]:text-[32px] [&_strong]:leading-none [&_strong]:tracking-[-0.03em] [&_strong]:tabular-nums [&_strong]:text-ink">
              <p>{t('Driver Licensing')}</p>
              <strong>{drivers.length}</strong>
              <ComplianceStatusPill
                status={expiredDrivers.length === 0 ? 'ok' : 'risk'}
                label={expiredDrivers.length === 0 ? t('Valid') : t('{n} expired', { n: expiredDrivers.length })}
              />
            </article>

            <article className="fm-card fm-stat p-5 [&_p]:text-xs [&_p]:uppercase [&_p]:tracking-wider [&_p]:text-muted [&_strong]:mt-2 [&_strong]:mb-3 [&_strong]:block [&_strong]:font-head [&_strong]:text-[32px] [&_strong]:leading-none [&_strong]:tracking-[-0.03em] [&_strong]:tabular-nums [&_strong]:text-ink">
              <p>{t('IFTA Record Coverage')}</p>
              <strong>{iftaCoverage}%</strong>
              <ComplianceStatusPill
                status={iftaCoverage >= 80 ? 'ok' : 'warn'}
                label={t(iftaCoverage >= 80 ? 'Healthy' : 'Needs attention')}
              />
            </article>

            <article className="fm-card fm-stat p-5 [&_p]:text-xs [&_p]:uppercase [&_p]:tracking-wider [&_p]:text-muted [&_strong]:mt-2 [&_strong]:mb-3 [&_strong]:block [&_strong]:font-head [&_strong]:text-[32px] [&_strong]:leading-none [&_strong]:tracking-[-0.03em] [&_strong]:tabular-nums [&_strong]:text-ink">
              <p>{t('Open Risks')}</p>
              <strong>{totalRiskItems}</strong>
              <ComplianceStatusPill
                status={totalRiskItems === 0 ? 'ok' : 'risk'}
                label={t(totalRiskItems === 0 ? 'No blockers' : 'Action required')}
              />
            </article>
          </section>

          <section className="grid gap-4 lg:grid-cols-2">
            <article className="fm-card p-5">
              <div className="mb-4 flex items-center justify-between gap-3 [&_h3]:font-head [&_h3]:text-base [&_h3]:font-semibold [&_h3]:text-ink">
                <h3>{t('Driver License Watchlist')}</h3>
                <button className="rounded font-head text-xs font-semibold text-accent transition hover:text-accent-hot hover:underline hover:underline-offset-2 active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" onClick={() => navigate('/portal')}>{t('Open Drivers')}</button>
              </div>
              <div className="space-y-3">
                {drivers.length === 0 && <p className="text-sm text-muted">{t('No driver records yet.')}</p>}

                {expiredDrivers.map((driver) => (
                  <div className="fm-tile flex items-center justify-between gap-3 rounded-2xl px-4 py-3 [&_strong]:font-head [&_strong]:text-sm [&_strong]:text-ink [&_p]:text-xs [&_p]:text-muted" key={`expired-${driver.id}`}>
                    <div>
                      <strong>{driver.full_name ?? t('Unknown Driver')}</strong>
                      <p>{driver.license_number ?? t('No license number')}</p>
                    </div>
                    <ComplianceStatusPill status="risk" label={t('Expired')} />
                  </div>
                ))}

                {expiringDrivers.map((driver) => (
                  <div className="fm-tile flex items-center justify-between gap-3 rounded-2xl px-4 py-3 [&_strong]:font-head [&_strong]:text-sm [&_strong]:text-ink [&_p]:text-xs [&_p]:text-muted" key={`expiring-${driver.id}`}>
                    <div>
                      <strong>{driver.full_name ?? t('Unknown Driver')}</strong>
                      <p>{t('Expires {date}', { date: driver.license_expiry })}</p>
                    </div>
                    <ComplianceStatusPill status="warn" label={t('Expiring soon')} />
                  </div>
                ))}

                {expiredDrivers.length === 0 && expiringDrivers.length === 0 && drivers.length > 0 && (
                  <p className="text-sm text-green">{t('All tracked licenses are currently in good standing.')}</p>
                )}
              </div>
            </article>

            <article className="fm-card p-5">
              <div className="mb-4 flex items-center justify-between gap-3 [&_h3]:font-head [&_h3]:text-base [&_h3]:font-semibold [&_h3]:text-ink">
                <h3>{t('Maintenance + IFTA Health')}</h3>
                <button className="rounded font-head text-xs font-semibold text-accent transition hover:text-accent-hot hover:underline hover:underline-offset-2 active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" onClick={() => navigate('/portal')}>{t('Open Records')}</button>
              </div>
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3 border-b border-border/50 py-3 text-sm text-body last:border-0">
                  <span>{t('Overdue maintenance items')}</span>
                  <ComplianceStatusPill
                    status={overdueMaintenance.length === 0 ? 'ok' : 'risk'}
                    label={t('{n} open', { n: overdueMaintenance.length })}
                  />
                </div>
                <div className="flex items-center justify-between gap-3 border-b border-border/50 py-3 text-sm text-body last:border-0">
                  <span>{t('IFTA records logged')}</span>
                  <ComplianceStatusPill
                    status={ifta.length >= trucks.length && trucks.length > 0 ? 'ok' : 'warn'}
                    label={t('{n} entries', { n: ifta.length })}
                  />
                </div>
                <div className="flex items-center justify-between gap-3 border-b border-border/50 py-3 text-sm text-body last:border-0">
                  <span>{t('Total maintenance logs')}</span>
                  <ComplianceStatusPill status={maintenance.length > 0 ? 'ok' : 'warn'} label={t('{n} logs', { n: maintenance.length })} />
                </div>
              </div>
            </article>
          </section>
          </>}
        </main>
      </div>
    </div>
  )
}
