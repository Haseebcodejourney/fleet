import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import dashboardImage from './assets/dashboardimage.png'
import { HERO_VIDEO_URL } from './appShared'
import { useT } from './appContexts'
import { FleetPortalRail, EyebrowRow, ComplianceStatusPill } from './AppShellComponents'
import { RailItemIcon } from './AppIcons'
import { AtondaWordmark } from './atondaBrand'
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

export function Landing({ token, isDemoSession, startDemo, demoLoading, language, setLanguage }) {
  const landingRef = useRef(null)
  const videoRef = useRef(null)
  useLandingMotion(landingRef)

  useEffect(() => {
    const video = videoRef.current
    if (!video) return undefined
    video.muted = true
    const play = video.play()
    if (play?.catch) play.catch(() => {})
    return undefined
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
          preload="auto"
          poster={dashboardImage}
        >
          <source src={HERO_VIDEO_URL} type="video/mp4" />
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
        <TerminalStyleFooter />
      </div>
    </div>
  )
}

export function FleetCompliance({ token, resources, refreshAllResources, handleLogout, language, setLanguage }) {
  const navigate = useNavigate()
  const location = useLocation()
  const [railCollapsed, setRailCollapsed] = useState(false)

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
    <div className="min-h-svh overflow-hidden bg-portal-deep text-ink grid md:grid-cols-[auto_minmax(0,1fr)]">
      <FleetPortalRail
        railCollapsed={railCollapsed}
        setRailCollapsed={setRailCollapsed}
        currentPath={location.pathname}
        navigate={navigate}
        handleLogout={handleLogout}
      />
      <div className="flex min-h-0 flex-col overflow-auto">
        <header className="border-b border-border bg-portal">
          <div className="flex flex-wrap items-center justify-between gap-4 px-6 py-4 pr-[7.5rem]">
            <a href="/" className="inline-flex items-center" aria-label="AtondaFleet home"><AtondaWordmark className="text-[22px]" textClass="text-ink" /></a>
            <div className="flex items-center gap-2.5">
              <button className="rounded-md bg-accent px-[18px] py-2 font-head text-[13px] font-semibold text-ink transition hover:-translate-y-px disabled:cursor-default disabled:opacity-45" onClick={refreshAllResources} disabled={!token}>{t('Sync Compliance Data')}</button>
              <button className="rounded-md bg-accent px-[18px] py-2 font-head text-[13px] font-semibold text-ink transition hover:-translate-y-px disabled:cursor-default disabled:opacity-45 border border-border-strong bg-white/10 text-ink" onClick={() => navigate('/portal')}>{t('Back to Portal')}</button>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl space-y-6 p-6 md:p-8">
          <section className="rounded-2xl border border-border bg-card/60 p-6 md:p-8">
            <EyebrowRow label={t('FLEET COMPLIANCE')} />
            <h1 className="flex items-center gap-2"><span className="text-accent"><RailItemIcon itemKey="safety" /></span>{t('Stay audit-ready with a clear compliance command center')}</h1>
            <p>{t('Track driver license status, maintenance risk, and IFTA record coverage in one place.')}</p>
          </section>

          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <article className="rounded-xl border border-border bg-card p-5 [&_p]:text-xs [&_p]:uppercase [&_p]:tracking-wider [&_p]:text-muted [&_strong]:mt-2 [&_strong]:block [&_strong]:font-head [&_strong]:text-2xl [&_strong]:text-ink">
              <p>{t('Fleet Units')}</p>
              <strong>{trucks.length}</strong>
              <ComplianceStatusPill
                status={trucks.length > 0 ? 'ok' : 'warn'}
                label={t(trucks.length > 0 ? 'Active' : 'No vehicles')}
              />
            </article>

            <article className="rounded-xl border border-border bg-card p-5 [&_p]:text-xs [&_p]:uppercase [&_p]:tracking-wider [&_p]:text-muted [&_strong]:mt-2 [&_strong]:block [&_strong]:font-head [&_strong]:text-2xl [&_strong]:text-ink">
              <p>{t('Driver Licensing')}</p>
              <strong>{drivers.length}</strong>
              <ComplianceStatusPill
                status={expiredDrivers.length === 0 ? 'ok' : 'risk'}
                label={expiredDrivers.length === 0 ? t('Valid') : t('{n} expired', { n: expiredDrivers.length })}
              />
            </article>

            <article className="rounded-xl border border-border bg-card p-5 [&_p]:text-xs [&_p]:uppercase [&_p]:tracking-wider [&_p]:text-muted [&_strong]:mt-2 [&_strong]:block [&_strong]:font-head [&_strong]:text-2xl [&_strong]:text-ink">
              <p>{t('IFTA Record Coverage')}</p>
              <strong>{iftaCoverage}%</strong>
              <ComplianceStatusPill
                status={iftaCoverage >= 80 ? 'ok' : 'warn'}
                label={t(iftaCoverage >= 80 ? 'Healthy' : 'Needs attention')}
              />
            </article>

            <article className="rounded-xl border border-border bg-card p-5 [&_p]:text-xs [&_p]:uppercase [&_p]:tracking-wider [&_p]:text-muted [&_strong]:mt-2 [&_strong]:block [&_strong]:font-head [&_strong]:text-2xl [&_strong]:text-ink">
              <p>{t('Open Risks')}</p>
              <strong>{totalRiskItems}</strong>
              <ComplianceStatusPill
                status={totalRiskItems === 0 ? 'ok' : 'risk'}
                label={t(totalRiskItems === 0 ? 'No blockers' : 'Action required')}
              />
            </article>
          </section>

          <section className="grid gap-4 lg:grid-cols-2">
            <article className="rounded-xl border border-border bg-card p-5">
              <div className="mb-4 flex items-center justify-between gap-3 [&_h3]:font-head [&_h3]:text-base [&_h3]:font-semibold [&_h3]:text-ink">
                <h3>{t('Driver License Watchlist')}</h3>
                <button className="font-head text-xs font-semibold text-accent transition hover:text-accent-hot" onClick={() => navigate('/portal')}>{t('Open Drivers')}</button>
              </div>
              <div className="space-y-3">
                {drivers.length === 0 && <p className="text-sm text-muted">{t('No driver records yet.')}</p>}

                {expiredDrivers.map((driver) => (
                  <div className="flex items-center justify-between gap-3 rounded-lg border border-border/60 bg-dark/40 px-3 py-3 [&_strong]:font-head [&_strong]:text-sm [&_strong]:text-ink [&_p]:text-xs [&_p]:text-muted" key={`expired-${driver.id}`}>
                    <div>
                      <strong>{driver.full_name ?? t('Unknown Driver')}</strong>
                      <p>{driver.license_number ?? t('No license number')}</p>
                    </div>
                    <ComplianceStatusPill status="risk" label={t('Expired')} />
                  </div>
                ))}

                {expiringDrivers.map((driver) => (
                  <div className="flex items-center justify-between gap-3 rounded-lg border border-border/60 bg-dark/40 px-3 py-3 [&_strong]:font-head [&_strong]:text-sm [&_strong]:text-ink [&_p]:text-xs [&_p]:text-muted" key={`expiring-${driver.id}`}>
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

            <article className="rounded-xl border border-border bg-card p-5">
              <div className="mb-4 flex items-center justify-between gap-3 [&_h3]:font-head [&_h3]:text-base [&_h3]:font-semibold [&_h3]:text-ink">
                <h3>{t('Maintenance + IFTA Health')}</h3>
                <button className="font-head text-xs font-semibold text-accent transition hover:text-accent-hot" onClick={() => navigate('/portal')}>{t('Open Records')}</button>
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
        </main>
      </div>
    </div>
  )
}
