import { useCallback, useContext, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { Bars3Icon, CheckIcon, ChevronDoubleLeftIcon, ChevronDownIcon, ChevronRightIcon, LanguageIcon, UserIcon, XMarkIcon } from '@heroicons/react/24/outline'
import { AtondaWordmark } from './atondaBrand'
import { AccountProfileContext, LanguageContext, useT } from './appContexts'
import { getRailSections, getSiteCopy, isRailRouteActive } from './appShared'
import { PlannerThemeIcon, LogoIcon, RailItemIcon, WeatherCloudIcon, WeatherRainIcon, WeatherSunIcon } from './AppIcons'
import { useAppTheme } from './useAppTheme'

const RAIL_STORAGE_KEY = 'atondaRailCollapsed'

function ThemeToggle({ showLabel = false, tooltipHandlers }) {
  const [theme, setTheme] = useAppTheme()
  const t = useT()
  const isLight = theme === 'light'
  const label = t(isLight ? 'Dark mode' : 'Light mode')
  return (
    <button
      type="button"
      className="rail-footer-btn group flex h-10 min-w-0 flex-1 basis-10 items-center justify-center rounded-xl px-2 text-white/65 hover:bg-white/10 hover:text-white"
      aria-label={label}
      aria-pressed={!isLight}
      onClick={() => setTheme(isLight ? 'dark' : 'light')}
      {...(tooltipHandlers ? tooltipHandlers(label) : {})}
    >
      <span key={theme} className="rail-theme-icon grid h-4 w-4 shrink-0 place-items-center [&_svg]:h-4 [&_svg]:w-4"><PlannerThemeIcon light={!isLight} /></span>
      {showLabel && <span className="rail-collapse-label truncate text-[12.5px] font-medium">{label}</span>}
    </button>
  )
}

export function FleetPortalRail({ railCollapsed, setRailCollapsed, currentPath, navigate, handleLogout, mobileDrawer = true, onMobileClose }) {
  const { language } = useContext(LanguageContext)
  const { profile, status: profileStatus } = useContext(AccountProfileContext)
  const profileName = profileStatus === 'ready' ? (profile?.company_name || profile?.full_name || 'Fleet workspace') : 'Fleet workspace'
  const profileInitials = profileName.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('') || 'AF'
  const t = useT()
  const { primary, more } = getRailSections(language)
  const [moreOpen, setMoreOpen] = useState(() => more.some((item) => isRailRouteActive(currentPath, item.to)))
  const [mobileOpen, setMobileOpen] = useState(false)
  const [railReady, setRailReady] = useState(false)
  const [tooltip, setTooltip] = useState(null)
  const [indicator, setIndicator] = useState({ top: 0, left: 10, width: 220, height: 40, visible: false })
  const [scrollHints, setScrollHints] = useState({ top: false, bottom: false })
  const navRef = useRef(null)
  const itemRefs = useRef(new Map())
  const mobileOpenButtonRef = useRef(null)
  const navId = useId()
  const submenuId = useId()

  const moreChildActive = more.some((item) => isRailRouteActive(currentPath, item.to))
  const activeItem = [...primary, ...more].find((item) => isRailRouteActive(currentPath, item.to))
  const indicatorTargetKey = activeItem ? (moreChildActive && !moreOpen ? 'more' : activeItem.key) : null

  // Restore the persisted collapsed state before first paint (transitions are
  // disabled until railReady, so there is no expand/collapse flash on load),
  // then enable motion on the next frame.
  useLayoutEffect(() => {
    try {
      const stored = window.localStorage.getItem(RAIL_STORAGE_KEY)
      if (stored !== null && (stored === '1') !== railCollapsed) setRailCollapsed(stored === '1')
    } catch { /* storage unavailable: keep the prop value */ }
    const frame = window.requestAnimationFrame(() => setRailReady(true))
    return () => window.cancelAnimationFrame(frame)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Keep the More group open whenever one of its children is the active page.
  useEffect(() => {
    if (moreChildActive) setMoreOpen(true)
  }, [moreChildActive])

  useEffect(() => { setTooltip(null) }, [railCollapsed, currentPath])

  const updateScrollHints = useCallback(() => {
    const nav = navRef.current
    if (!nav) return
    const top = nav.scrollTop > 4
    const bottom = nav.scrollTop + nav.clientHeight < nav.scrollHeight - 4
    setScrollHints((prev) => (prev.top === top && prev.bottom === bottom ? prev : { top, bottom }))
  }, [])

  // Position the sliding active pill behind the active item. Geometry is
  // computed for the *settled* rail width so the pill animates in sync with
  // the width transition instead of chasing intermediate layout values.
  const measureIndicator = useCallback(() => {
    const nav = navRef.current
    const button = indicatorTargetKey ? itemRefs.current.get(indicatorTargetKey) : null
    if (!nav || !button || button.offsetHeight === 0) {
      setIndicator((prev) => (prev.visible ? { ...prev, visible: false } : prev))
      return
    }
    const isDesktop = window.matchMedia('(min-width: 768px)').matches
    let left
    let width
    if (isDesktop && railCollapsed) {
      left = 16
      width = 40
    } else if (isDesktop && button.dataset.indent === 'true') {
      left = 45
      width = 185
    } else if (isDesktop) {
      left = 10
      width = 220
    } else {
      left = button.offsetLeft
      width = button.offsetWidth
    }
    let top = button.offsetTop
    // While the More accordion animates, a submenu item's offsetTop is still
    // moving; aim the pill at its final resting position instead.
    const moreIndex = more.findIndex((item) => item.key === indicatorTargetKey)
    if (moreOpen && moreIndex >= 0) {
      const moreButton = itemRefs.current.get('more')
      if (moreButton) top = moreButton.offsetTop + moreButton.offsetHeight + 4 + moreIndex * (button.offsetHeight + 4)
    }
    const next = { top, left, width, height: button.offsetHeight, visible: true }
    setIndicator((prev) => (
      prev.top === next.top && prev.left === next.left && prev.width === next.width
      && prev.height === next.height && prev.visible === next.visible ? prev : next
    ))
  }, [indicatorTargetKey, more, moreOpen, railCollapsed])

  useLayoutEffect(() => {
    // Bring the active item into the nav viewport (nav scroll only, never
    // the page) before measuring the pill.
    const nav = navRef.current
    const button = indicatorTargetKey ? itemRefs.current.get(indicatorTargetKey) : null
    if (nav && button && button.offsetHeight > 0) {
      const navRect = nav.getBoundingClientRect()
      const buttonRect = button.getBoundingClientRect()
      if (buttonRect.top < navRect.top) nav.scrollTop -= navRect.top - buttonRect.top + 8
      else if (buttonRect.bottom > navRect.bottom) nav.scrollTop += buttonRect.bottom - navRect.bottom + 8
    }
    measureIndicator()
    updateScrollHints()
  }, [measureIndicator, updateScrollHints, indicatorTargetKey, language])

  useEffect(() => {
    const nav = navRef.current
    if (!nav) return undefined
    const observer = new ResizeObserver(() => { measureIndicator(); updateScrollHints() })
    observer.observe(nav)
    window.addEventListener('resize', measureIndicator)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', measureIndicator)
    }
  }, [measureIndicator, updateScrollHints])

  // Mobile drawer: Escape to close, body scroll lock, auto-close at desktop.
  useEffect(() => {
    if (!mobileOpen) return undefined
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setMobileOpen(false)
        mobileOpenButtonRef.current?.focus()
      }
    }
    const desktopQuery = window.matchMedia('(min-width: 768px)')
    function handleBreakpoint(event) {
      if (event.matches) setMobileOpen(false)
    }
    document.addEventListener('keydown', handleKeyDown)
    desktopQuery.addEventListener('change', handleBreakpoint)
    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', handleKeyDown)
      desktopQuery.removeEventListener('change', handleBreakpoint)
    }
  }, [mobileOpen])

  function toggleRail() {
    const next = !railCollapsed
    try { window.localStorage.setItem(RAIL_STORAGE_KEY, next ? '1' : '0') } catch { /* ignore */ }
    setTooltip(null)
    setRailCollapsed(next)
    // Let Leaflet (and anything else size-aware) settle once the width
    // transition finishes; onTransitionEnd on the aside does the same.
    window.setTimeout(() => window.dispatchEvent(new Event('resize')), 400)
  }

  function tooltipHandlers(text) {
    return {
      onMouseEnter: (event) => {
        if (!railCollapsed || !window.matchMedia('(min-width: 768px)').matches) return
        const rect = event.currentTarget.getBoundingClientRect()
        setTooltip({ text, top: rect.top + rect.height / 2 })
      },
      onMouseLeave: () => setTooltip(null),
      onFocus: (event) => {
        if (!railCollapsed || !window.matchMedia('(min-width: 768px)').matches) return
        const rect = event.currentTarget.getBoundingClientRect()
        setTooltip({ text, top: rect.top + rect.height / 2 })
      },
      onBlur: () => setTooltip(null),
    }
  }

  function setItemRef(key) {
    return (node) => {
      if (node) itemRefs.current.set(key, node)
      else itemRefs.current.delete(key)
    }
  }

  function renderRailItem(item, { indent = false, tabIndex } = {}) {
    const isActive = isRailRouteActive(currentPath, item.to)
    return (
      <button
        type="button"
        key={item.key}
        ref={setItemRef(item.key)}
        data-indent={indent || undefined}
        tabIndex={tabIndex}
        className={`rail-item group ${isActive ? 'rail-item-active' : ''}`}
        aria-label={item.title}
        aria-current={isActive ? 'page' : undefined}
        onClick={() => { setMobileOpen(false); setTooltip(null); navigate(item.to) }}
        {...tooltipHandlers(item.title)}
      >
        <span className="rail-item-icon"><RailItemIcon itemKey={item.key} /></span>
        <span className="rail-item-label rail-collapse-label" title={item.title}>{item.title}</span>
        <ChevronRightIcon className="rail-item-arrow" aria-hidden="true" />
        <span className="rail-item-dot" aria-hidden="true" />
      </button>
    )
  }

  function renderSectionLabel(text) {
    return (
      <p className="rail-section-label" aria-hidden="true">
        <span className="rail-collapse-label">{text}</span>
        <span className="rail-section-line" />
      </p>
    )
  }

  return (
    <>
    {mobileDrawer && (
      <>
        <button
          type="button"
          ref={mobileOpenButtonRef}
          className="absolute left-4 top-4 z-[999] grid h-10 w-10 place-items-center rounded-xl border border-border bg-card text-ink shadow-lg transition hover:border-accent/50 hover:text-accent active:scale-95 md:hidden"
          aria-label="Open navigation"
          aria-expanded={mobileOpen}
          aria-controls={navId}
          onClick={() => setMobileOpen(true)}
        >
          <Bars3Icon className="h-5 w-5" aria-hidden="true" />
        </button>
        <button
          type="button"
          tabIndex={mobileOpen ? 0 : -1}
          aria-hidden={!mobileOpen}
          className={`fixed inset-0 z-[11000] cursor-pointer bg-black/55 backdrop-blur-sm transition-opacity duration-300 hover:brightness-100 md:hidden ${mobileOpen ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
          aria-label="Close navigation"
          onClick={() => setMobileOpen(false)}
        />
      </>
    )}
    <aside
      data-collapsed={railCollapsed}
      data-ready={railReady}
      onTransitionEnd={(event) => {
        if (event.propertyName === 'width') window.dispatchEvent(new Event('resize'))
      }}
      className={`fleet-portal-rail relative flex h-full min-h-0 shrink-0 flex-col border-r border-white/10 bg-[linear-gradient(180deg,#06302C_0%,#052424_34%,#031A1A_72%,#021212_100%)] shadow-[12px_0_32px_rgba(3,26,26,0.18)] ${mobileDrawer ? `max-md:fixed max-md:inset-y-0 max-md:left-0 max-md:z-[11001] ${mobileOpen ? 'max-md:visible max-md:translate-x-0' : 'max-md:invisible max-md:-translate-x-full'}` : ''} w-[min(18rem,calc(100vw-3rem))] ${
        railCollapsed ? 'md:w-[72px]' : 'md:w-[240px]'
      }`}
    >
      <div className="flex h-full min-h-0 flex-col overflow-hidden">
        <div className="rail-header relative flex h-[68px] shrink-0 items-center border-b border-white/10 px-4">
          <span className="pointer-events-none absolute -left-10 -top-16 h-36 w-36 rounded-full bg-[#FF4B2B]/25 blur-3xl" aria-hidden="true" />
          <button type="button" className="rail-logo-mark grid shrink-0 place-items-center rounded-xl text-[#FF4B2B] transition-colors hover:bg-white/5" aria-label="Home" onClick={() => navigate('/')}>
            <LogoIcon className="h-6 w-6 text-[#FF4B2B]" />
          </button>
          <button type="button" className="rail-wordmark flex min-w-0 items-center rounded-lg text-left transition hover:opacity-85 active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF4B2B]" aria-label="Home" onClick={() => navigate('/')}>
            <AtondaWordmark className="min-w-0 whitespace-nowrap text-[15px]" textClass="text-ink" />
          </button>
          {(mobileDrawer || onMobileClose) && <button type="button" className="ml-auto grid h-10 w-10 shrink-0 place-items-center rounded-lg text-white transition hover:bg-white/10 active:scale-95 md:hidden" aria-label="Close navigation" onClick={mobileDrawer ? () => setMobileOpen(false) : onMobileClose}><XMarkIcon className="h-5 w-5" aria-hidden="true" /></button>}
        </div>

        <div className="relative flex min-h-0 flex-1 flex-col">
          <nav
            ref={navRef}
            id={navId}
            className="fleet-manager-scroll rail-nav relative flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto overflow-x-hidden overscroll-contain px-2.5 py-3"
            aria-label="Fleet navigation"
            onScroll={() => { updateScrollHints(); setTooltip(null) }}
          >
            <span
              aria-hidden="true"
              className="rail-active-indicator"
              style={{
                width: indicator.width,
                height: indicator.height,
                opacity: indicator.visible ? 1 : 0,
                transform: `translate(${indicator.left}px, ${indicator.top}px)`,
              }}
            >
              <span className="rail-active-bar" />
            </span>
            {renderSectionLabel('Operations')}
            {primary.map((item) => renderRailItem(item))}
            {renderSectionLabel('More tools')}
            <button
              type="button"
              ref={setItemRef('more')}
              className={`rail-item group ${moreChildActive && !moreOpen ? 'rail-item-active' : ''} ${moreChildActive && moreOpen ? 'rail-item-child-active' : ''}`}
              aria-label={t('More')}
              aria-expanded={moreOpen}
              aria-controls={submenuId}
              onClick={() => setMoreOpen((open) => !open)}
              {...tooltipHandlers(t('More'))}
            >
              <span className="rail-item-icon"><RailItemIcon itemKey="more" /></span>
              <span className="rail-item-label rail-collapse-label">{t('More')}</span>
              <ChevronDownIcon className={`rail-more-chevron ${moreOpen ? 'rail-more-chevron-open' : ''}`} aria-hidden="true" />
              <span className="rail-item-dot" aria-hidden="true" />
            </button>
            <div
              id={submenuId}
              data-open={moreOpen}
              className="rail-submenu"
              onTransitionEnd={(event) => {
                if (event.propertyName === 'grid-template-rows') { measureIndicator(); updateScrollHints() }
              }}
            >
              <div className="rail-submenu-inner">
                {more.map((item, index) => (
                  <div key={item.key} className="rail-sub-item" style={{ '--rail-stagger': `${index * 28}ms` }}>
                    {renderRailItem(item, { indent: true, tabIndex: moreOpen ? 0 : -1 })}
                  </div>
                ))}
              </div>
            </div>
          </nav>
          <span aria-hidden="true" className={`rail-scroll-hint rail-scroll-hint-top ${scrollHints.top ? 'opacity-100' : 'opacity-0'}`} />
          <span aria-hidden="true" className={`rail-scroll-hint rail-scroll-hint-bottom ${scrollHints.bottom ? 'opacity-100' : 'opacity-0'}`} />
        </div>

        <div className="rail-footer mt-auto shrink-0 space-y-2 border-t border-white/10 p-2.5">
          <div
            className="rail-user-card group flex min-w-0 items-center gap-2.5 rounded-2xl bg-white/[0.05] px-2.5 py-2 ring-1 ring-inset ring-white/10 transition-colors duration-200 hover:bg-white/[0.09]"
            {...tooltipHandlers(profileName)}
          >
            <span className="relative grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[linear-gradient(135deg,#FF4B2B,#E39A12)] font-head text-[11px] font-bold text-white shadow-[0_6px_14px_rgba(255,75,43,0.35)] transition-transform duration-200 group-hover:scale-105" aria-hidden="true">
              {profileInitials}
              <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#052424] bg-emerald-400" />
            </span>
            <span className="rail-user-text min-w-0 flex-1">
              <span className="block truncate text-[12.5px] font-semibold leading-tight text-white">{profileName}</span>
              <span className="mt-0.5 block truncate text-[11px] leading-tight text-white/45">{profileStatus === 'ready' ? (profile?.account_type === 'company' ? 'Company workspace' : 'Personal account') : 'Operations workspace'}</span>
            </span>
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-1 rounded-2xl bg-white/[0.05] p-1 ring-1 ring-inset ring-white/10">
            <ThemeToggle showLabel tooltipHandlers={tooltipHandlers} />
            <button
              type="button"
              className="rail-footer-btn group flex h-10 min-w-0 flex-1 basis-10 items-center justify-center rounded-xl px-2 text-white/60 hover:bg-red-500/15 hover:text-red-300"
              aria-label={t('Logout')}
              onClick={handleLogout}
              {...tooltipHandlers(t('Logout'))}
            >
              <span className="grid h-4 w-4 shrink-0 place-items-center transition-transform duration-200 group-hover:translate-x-0.5 [&_svg]:h-4 [&_svg]:w-4"><RailItemIcon itemKey="logout" /></span>
              <span className="rail-collapse-label truncate text-[12.5px] font-medium">{t('Logout')}</span>
            </button>
          </div>
        </div>
      </div>

      <button
        type="button"
        className="rail-toggle absolute -right-3.5 top-[54px] z-30 hidden h-7 w-7 place-items-center rounded-full border border-white/25 bg-[#07332F] text-white/85 shadow-[0_6px_16px_rgba(3,26,26,0.4)] transition hover:border-[#FF4B2B]/80 hover:bg-[#0A423C] hover:text-white active:scale-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent md:grid"
        aria-label={railCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        title={railCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        aria-expanded={!railCollapsed}
        aria-controls={navId}
        onClick={toggleRail}
      >
        <span className={`grid place-items-center transition-transform duration-[340ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${railCollapsed ? 'rotate-180' : ''}`}>
          <ChevronDoubleLeftIcon className="h-4 w-4" aria-hidden="true" />
        </span>
      </button>

      {tooltip && (
        <span
          aria-hidden="true"
          className="rail-tooltip pointer-events-none fixed left-[5.25rem] z-[12000] hidden -translate-y-1/2 whitespace-nowrap rounded-lg bg-[#0A2E2A] px-2.5 py-1.5 text-[12px] font-semibold text-white shadow-[0_10px_28px_rgba(3,26,26,0.45)] ring-1 ring-white/15 md:block"
          style={{ top: tooltip.top }}
        >
          {tooltip.text}
        </span>
      )}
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
        className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-border bg-card text-muted shadow-sm transition hover:-translate-y-px hover:border-accent/60 hover:text-accent active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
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
              className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm transition active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${language === option.code ? 'bg-accent/10 font-semibold text-accent hover:bg-accent/20' : 'text-ink hover:translate-x-0.5 hover:bg-white/5'}`}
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
        className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-border bg-card text-muted shadow-sm transition hover:-translate-y-px hover:border-accent/60 hover:text-accent active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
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
