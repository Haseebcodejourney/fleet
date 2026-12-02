import { useContext, useEffect, useId, useRef, useState } from 'react'
import { Bars3Icon, CheckIcon, LanguageIcon, UserIcon, XMarkIcon } from '@heroicons/react/24/outline'
import { AtondaWordmark } from './atondaBrand'
import { AccountProfileContext, LanguageContext, useT } from './appContexts'
import { getRailSections, getSiteCopy, isRailRouteActive } from './appShared'
import { PlannerThemeIcon, LogoIcon, RailChevronIcon, RailItemIcon, WeatherCloudIcon, WeatherRainIcon, WeatherSunIcon } from './AppIcons'
import { useAppTheme } from './useAppTheme'

function ThemeToggle() {
  const [theme, setTheme] = useAppTheme()
  const t = useT()
  const isLight = theme === 'light'
  const label = t(isLight ? 'Dark mode' : 'Light mode')
  return (
    <button
      type="button"
      className="flex h-9 w-9 items-center justify-center rounded text-muted transition hover:bg-white/5 hover:text-ink"
      title={label}
      aria-label={label}
      onClick={() => setTheme(isLight ? 'dark' : 'light')}
    >
      <span className="grid h-4 w-4 shrink-0 place-items-center [&_svg]:h-4 [&_svg]:w-4"><PlannerThemeIcon light={!isLight} /></span>
    </button>
  )
}

export function FleetPortalRail({ railCollapsed, setRailCollapsed, currentPath, navigate, handleLogout, mobileDrawer = true }) {
  const { language } = useContext(LanguageContext)
  const t = useT()
  const copy = getSiteCopy(language)
  const { primary, more } = getRailSections(language)
  const [moreOpen, setMoreOpen] = useState(() => more.some((item) => isRailRouteActive(currentPath, item.to)))
  const [mobileOpen, setMobileOpen] = useState(false)

  function renderRailItem(item) {
    const isActive = isRailRouteActive(currentPath, item.to)
    return (
      <button
        type="button"
        key={item.key}
        className={`flex shrink-0 items-center rounded text-left transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent ${
          railCollapsed
            ? `h-9 w-9 justify-center ${isActive ? 'bg-accent text-white' : 'text-muted hover:bg-white/5 hover:text-ink'}`
            : `h-9 w-full gap-3 px-3 ${isActive ? 'bg-accent text-white' : 'text-muted hover:bg-white/5 hover:text-ink'}`
        }`}
        title={item.title}
        aria-label={item.title}
        aria-current={isActive ? 'page' : undefined}
        onClick={() => { setMobileOpen(false); navigate(item.to) }}
      >
        <span className="grid h-[18px] w-[18px] shrink-0 place-items-center [&_svg]:h-[18px] [&_svg]:w-[18px]"><RailItemIcon itemKey={item.key} /></span>
        {!railCollapsed && <span className={`truncate text-[13px] ${isActive ? 'font-semibold' : 'font-medium'}`}>{item.title}</span>}
      </button>
    )
  }

  return (
    <>
    {mobileDrawer && (
      <>
        <button type="button" className="absolute left-4 top-4 z-[999] grid h-9 w-9 place-items-center rounded border border-border bg-card text-ink md:hidden" aria-label="Open navigation" aria-expanded={mobileOpen} onClick={() => setMobileOpen(true)}>
          <Bars3Icon className="h-5 w-5" aria-hidden="true" />
        </button>
        {mobileOpen && <button type="button" className="fixed inset-0 z-[1000] bg-black/50 md:hidden" aria-label="Close navigation" onClick={() => setMobileOpen(false)} />}
      </>
    )}
    <aside
      className={`fleet-portal-rail flex h-full min-h-0 shrink-0 flex-col overflow-hidden border-r border-border bg-[#171717] ${mobileDrawer ? `max-md:fixed max-md:inset-y-0 max-md:left-0 max-md:z-[1001] max-md:transition-transform ${mobileOpen ? 'max-md:visible max-md:translate-x-0' : 'max-md:invisible max-md:-translate-x-full'}` : ''} ${
        railCollapsed ? 'w-[64px]' : 'w-[208px]'
      }`}
    >
      <div className={`flex shrink-0 items-center border-b border-border ${railCollapsed ? 'flex-col gap-2 px-2 py-3' : 'h-[64px] gap-2 px-4'}`}>
        {railCollapsed ? (
          <button type="button" className="grid h-9 w-9 shrink-0 place-items-center rounded text-[#FF4B2B] transition hover:bg-white/5" aria-label="Home" onClick={() => navigate('/')}>
            <LogoIcon className="h-6 w-6 text-[#FF4B2B]" />
          </button>
        ) : (
          <button type="button" className="flex min-w-0 flex-1 items-center text-left" aria-label="Home" onClick={() => navigate('/')}>
            <AtondaWordmark className="min-w-0 text-[15px]" textClass="text-ink" />
          </button>
        )}
        <button
          type="button"
          className="grid h-9 w-9 shrink-0 place-items-center rounded-md border border-white/30 bg-white/10 text-white transition hover:border-accent hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          aria-label={railCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          title={railCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-expanded={!railCollapsed}
          onClick={() => setRailCollapsed((collapsed) => !collapsed)}
        >
          <RailChevronIcon collapsed={railCollapsed} />
        </button>
        {mobileDrawer && <button type="button" className="grid h-9 w-9 shrink-0 place-items-center rounded text-white md:hidden" aria-label="Close navigation" onClick={() => setMobileOpen(false)}><XMarkIcon className="h-5 w-5" aria-hidden="true" /></button>}
      </div>

      <nav className={`flex min-h-0 flex-1 flex-col overflow-y-auto ${railCollapsed ? 'items-center gap-0.5 px-2 py-2' : 'gap-0.5 px-2 py-2'}`} aria-label="Fleet navigation">
        {primary.map(renderRailItem)}
        <button
          type="button"
          className={`flex h-9 shrink-0 items-center rounded text-muted transition hover:bg-white/5 hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent ${railCollapsed ? 'w-9 justify-center' : 'w-full gap-3 px-3'}`}
          title={t('More')}
          aria-label={t('More')}
          aria-expanded={moreOpen}
          onClick={() => setMoreOpen((open) => !open)}
        >
          <span className="grid h-[18px] w-[18px] shrink-0 place-items-center"><RailItemIcon itemKey="more" /></span>
          {!railCollapsed && <span className="text-[13px] font-medium">{t('More')}</span>}
        </button>
        {moreOpen && more.map(renderRailItem)}
      </nav>

      <div className={`mt-auto flex shrink-0 items-center gap-0.5 border-t border-border px-2 py-2 ${railCollapsed ? 'flex-col' : 'justify-around'}`}>
        <ThemeToggle />
        <button
          type="button"
          className="flex h-9 w-9 items-center justify-center rounded text-muted transition hover:bg-white/5 hover:text-ink"
          title={copy.compliance}
          aria-label={copy.compliance}
          onClick={() => navigate('/compliance')}
        >
          <span className="grid h-4 w-4 shrink-0 place-items-center [&_svg]:h-4 [&_svg]:w-4"><RailItemIcon itemKey="support" /></span>
        </button>
        <button
          type="button"
          className="flex h-9 w-9 items-center justify-center rounded text-muted transition hover:bg-white/5 hover:text-ink"
          title={t('Logout')}
          aria-label={t('Logout')}
          onClick={handleLogout}
        >
          <span className="grid h-4 w-4 shrink-0 place-items-center [&_svg]:h-4 [&_svg]:w-4"><RailItemIcon itemKey="logout" /></span>
        </button>
      </div>
    </aside>
    </>
  )
}

export function LanguageControl() {
  const { language, setLanguage } = useContext(LanguageContext)
  const [open, setOpen] = useState(false)
  const controlRef = useRef(null)
  const buttonRef = useRef(null)
  const menuId = useId()
  const label = getSiteCopy(language).language
  const options = [
    { code: 'en', label: 'English' },
    { code: 'fr', label: 'Français' },
    { code: 'es', label: 'Español' },
  ]

  useEffect(() => {
    if (!open) return undefined
    function handlePointerDown(event) {
      if (!controlRef.current?.contains(event.target)) setOpen(false)
    }
    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setOpen(false)
        buttonRef.current?.focus()
      }
    }
    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  return (
    <div ref={controlRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        className="grid h-9 w-9 place-items-center rounded border border-border bg-card text-muted transition hover:border-accent hover:text-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        aria-label={label}
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        title={label}
        onClick={() => setOpen((current) => !current)}
      >
        <LanguageIcon className="h-[18px] w-[18px]" aria-hidden="true" />
      </button>
      {open && (
        <div id={menuId} className="absolute right-0 top-[calc(100%+10px)] w-44 rounded-xl border border-border-strong bg-card p-2 text-ink shadow-[0_16px_48px_rgba(0,0,0,.2)]" aria-label={label}>
          {options.map((option) => (
            <button
              type="button"
              key={option.code}
              lang={option.code}
              aria-pressed={language === option.code}
              className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm transition ${language === option.code ? 'bg-accent/10 font-semibold text-accent' : 'text-ink hover:bg-white/5'}`}
              onClick={() => {
                setLanguage(option.code)
                setOpen(false)
                buttonRef.current?.focus()
              }}
            >
              {option.label}
              {language === option.code && <CheckIcon className="h-4 w-4" aria-hidden="true" />}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export function AccountProfileControl() {
  const { profile, status, error } = useContext(AccountProfileContext)
  const [open, setOpen] = useState(false)
  const controlRef = useRef(null)
  const buttonRef = useRef(null)
  const isCompany = profile?.account_type === 'company'
  const profileName = status === 'ready'
    ? isCompany
      ? profile.company_name || 'Company workspace'
      : profile.company_name || profile.full_name || 'Personal account'
    : status === 'error' ? 'Profile unavailable' : 'Loading account'

  useEffect(() => {
    if (!open) return undefined
    function handlePointerDown(event) {
      if (!controlRef.current?.contains(event.target)) setOpen(false)
    }
    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setOpen(false)
        buttonRef.current?.focus()
      }
    }
    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  return (
    <div ref={controlRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        className="grid h-9 w-9 place-items-center rounded border border-border bg-card text-muted transition hover:border-accent hover:text-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        aria-label={`Account profile: ${profileName}`}
        aria-expanded={open}
        aria-controls="account-profile-popover"
        title={status === 'error' ? error : profileName}
        onClick={() => setOpen((current) => !current)}
      >
        <UserIcon className="h-[18px] w-[18px]" aria-hidden="true" />
      </button>
      {open && (
        <section
          id="account-profile-popover"
          className="absolute right-0 top-[calc(100%+10px)] w-64 rounded-xl border border-border-strong bg-card p-4 text-ink shadow-[0_16px_48px_rgba(0,0,0,.2)]"
          aria-label="Account profile"
        >
          <p className="font-head text-[10px] font-bold uppercase tracking-[0.14em] text-accent">
            {status === 'ready' ? isCompany ? 'Company account' : 'Personal account' : status === 'error' ? 'Account profile' : 'Loading account'}
          </p>
          <p className="mt-1 truncate font-head text-sm font-semibold" title={profileName}>{profileName}</p>
          {status === 'ready' && <p className="mt-1 truncate text-xs text-muted">{profile.email}</p>}
          {status === 'error' && <p className="mt-1 text-xs text-muted">{error}</p>}
        </section>
      )}
    </div>
  )
}

export function EyebrowRow({ label = 'ATONDA' }) {
  return (
    <div className="flex items-center gap-3">
      <span className="h-px w-8 bg-accent" />
      <span className="font-head text-[11px] font-bold uppercase tracking-[0.14em] text-accent">{label}</span>
    </div>
  )
}

export function WeatherConditionIcon({ weatherDetails }) {
  const precip = Number(weatherDetails?.precip_mm ?? 0)
  const clouds = Number(weatherDetails?.cloud_cover_pct ?? 0)

  if (Number.isFinite(precip) && precip > 1) return <WeatherRainIcon />
  if (Number.isFinite(clouds) && clouds >= 65) return <WeatherCloudIcon />
  return <WeatherSunIcon />
}

export function FeatureOrbitItem({ number, icon, title, desc, align = 'left' }) {
  return (
    <div className={`rounded-2xl border border-border bg-gradient-to-br from-card/70 to-dark/60 p-5 shadow-card backdrop-blur-sm ${align === 'right' ? 'text-right' : ''}`}>
      <div className={`mb-3 flex items-center gap-3 ${align === 'right' ? 'flex-row-reverse' : ''}`}>
        <span className="font-head text-xs font-bold tracking-wider text-accent">{number}</span>
        <span className="h-px flex-1 bg-border" />
      </div>
      <div className={`mb-3 grid h-12 w-12 place-items-center rounded-lg border border-accent/30 bg-accent-soft text-accent ${align === 'right' ? 'ml-auto' : ''}`}>{icon}</div>
      <h4 className="font-head text-lg font-semibold text-ink">{title}</h4>
      <p className="mt-2 text-sm leading-relaxed text-muted">{desc}</p>
    </div>
  )
}

export function AiCapabilityIcon({ type }) {
  const common = { width: 24, height: 24, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true }
  if (type === 'fuel') return <svg {...common}><path d="M7 21h10V4H7z" /><path d="M10 8h4M17 8h2l1 2v7a2 2 0 0 1-2 2h-1" /><path d="M10 15c1.3-1.4 2-2.5 2-3.4A2 2 0 0 0 8 11.6c0 .9.7 2 2 3.4Z" /></svg>
  if (type === 'route') return <svg {...common}><circle cx="6" cy="6" r="2" /><circle cx="18" cy="18" r="2" /><path d="M8 6h3a3 3 0 0 1 3 3v3a3 3 0 0 0 3 3h1" /><path d="m14 5 2-2 2 2M10 19l-2 2-2-2" /></svg>
  return <svg {...common}><path d="M5 15v-4a7 7 0 0 1 14 0v4" /><path d="M5 15H3v3a2 2 0 0 0 2 2h2v-5ZM19 15h2v3a2 2 0 0 1-2 2h-2v-5Z" /><path d="M12 18h3" /></svg>
}

export function AiAnalyticsVisual({ type }) {
  if (type === 'fuel') return (
    <div className="mt-5 rounded-md border border-border/80 bg-dark/50 p-3" aria-label="Fuel efficiency forecast visualization">
      <div className="mb-2 flex items-center justify-between gap-2 font-head text-[10px] font-bold uppercase tracking-wider text-muted [&_strong]:text-green [&_em]:not-italic [&_em]:text-muted"><span>FUEL EFFICIENCY FORECAST</span><strong>+8.4% <em>potential</em></strong></div>
      <svg viewBox="0 0 300 92" role="img" aria-label="Fuel efficiency trend over seven days">
        <defs><linearGradient id="fuelArea" x1="0" x2="0" y1="0" y2="1"><stop stopColor="#57d994" stopOpacity=".32" /><stop offset="1" stopColor="#57d994" stopOpacity="0" /></linearGradient></defs>
        <path className="stroke-border stroke-[0.5]" d="M0 20H300M0 46H300M0 72H300" />
        <path className="fill-[url(#fuelArea)]" d="M0 72 C25 64 31 69 53 59 S88 65 110 48 S140 54 160 40 S194 47 217 26 S251 36 272 18 S290 21 300 12 V92H0Z" />
        <path className="fill-none stroke-green stroke-2" d="M0 72 C25 64 31 69 53 59 S88 65 110 48 S140 54 160 40 S194 47 217 26 S251 36 272 18 S290 21 300 12" />
        <circle cx="217" cy="26" r="4" className="fill-accent" /><circle cx="300" cy="12" r="4" className="fill-green" />
      </svg>
      <div className="mt-2 flex gap-4 text-[10px] text-muted [&_i]:mr-1.5 [&_i]:inline-block [&_i]:h-2 [&_i]:w-2 [&_i]:rounded-full"><span><i className="bg-green" />Projected MPG</span><span><i className="bg-accent" />Idle anomaly</span></div>
    </div>
  )
  if (type === 'route') return (
    <div className="mt-5 rounded-md border border-border/80 bg-dark/50 p-3" aria-label="Route savings comparison visualization">
      <div className="mb-2 flex items-center justify-between gap-2 font-head text-[10px] font-bold uppercase tracking-wider text-muted [&_strong]:text-green [&_em]:not-italic [&_em]:text-muted"><span>ROUTE OPTIMIZER</span><strong>$28 <em>saved</em></strong></div>
      <div className="mt-3 space-y-2 text-xs text-body [&_i]:mx-2 [&_i]:inline-flex [&_i]:h-2 [&_i]:w-28 [&_i]:overflow-hidden [&_i]:rounded-full [&_i]:bg-border [&_b]:block [&_b]:h-full [&_b]:rounded-full [&_b]:bg-accent [&_em]:not-italic [&_em]:text-ink"><span>Current <i><b style={{ width: '92%' }} /></i><em>$286</em></span><span>AI route <i><b style={{ width: '76%' }} /></i><em>$258</em></span></div>
      <div className="mt-3 flex flex-wrap gap-3 text-[11px] text-muted [&_b]:text-ink"><span><b>14</b> min earlier</span><span><b>3.4%</b> less fuel</span><span><b>14</b> mi avoided</span></div>
    </div>
  )
  return (
    <div className="mt-5 rounded-md border border-border/80 bg-dark/50 p-3" aria-label="AI operations recommendation visualization">
      <div className="rounded bg-border/30 px-3 py-2 text-sm text-ink">Why is fuel spend up today?</div>
      <div className="mt-2 flex gap-2 text-sm text-body [&_i]:mt-1.5 [&_i]:h-2 [&_i]:w-2 [&_i]:shrink-0 [&_i]:rounded-full [&_i]:bg-accent"><i />3 vehicles exceeded idle baseline near Newark. Prioritize ATD-101 before its next dispatch.</div>
      <div className="mt-3 flex items-center justify-between border-t border-border pt-3 text-[10px] uppercase tracking-wider text-muted [&_strong]:font-head [&_strong]:text-sm [&_strong]:normal-case [&_strong]:tracking-normal [&_strong]:text-green"><span>RECOMMENDED ACTION</span><strong>Save est. $46 today</strong></div>
    </div>
  )
}

export function BenefitCard({ title, desc }) {
  return (
    <div className="flex gap-4 rounded-2xl border border-border bg-gradient-to-br from-card/70 to-dark/60 p-5 shadow-card backdrop-blur-sm">
      <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-green-deep/30 text-green">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
          <polyline points="20 6 9 17 4 12" />
        </svg>
      </div>
      <div>
        <h4 className="font-head text-base font-semibold text-ink">{title}</h4>
        <p className="mt-1 text-[13px] leading-relaxed text-muted">{desc}</p>
      </div>
    </div>
  )
}

export function ComplianceStatusPill({ label, status }) {
  const tone = status === 'ok'
    ? 'bg-green/15 text-green'
    : status === 'warn'
      ? 'bg-accent-hot/15 text-accent-hot'
      : 'bg-red-500/15 text-red-400'
  return (
    <span className={`inline-flex rounded-full px-2.5 py-1 font-head text-[10px] font-bold uppercase tracking-wide ${tone}`}>
      {label}
    </span>
  )
}

export function UseCaseCard({ q, a }) {
  return (
    <div className="rounded-2xl border border-border bg-gradient-to-br from-card/70 to-dark/60 p-5 shadow-card backdrop-blur-sm">
      <p className="font-head text-base font-semibold text-ink">{q}</p>
      <p className="mt-2 text-sm text-muted">{a}</p>
    </div>
  )
}
