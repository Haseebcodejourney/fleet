import { useEffect, useId, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { AtondaWordmark, BRAND } from './atondaBrand'

/* Section anchors only exist on the landing page. On other routes
   (/contact, /privacy-policy) route home first, then Landing scrolls to
   the hash. On landing, plain anchor = native smooth scroll. */
function AnchorLink({ href, onClick, className, children, ...rest }) {
  const { pathname } = useLocation()
  const onLanding = pathname === '/' || pathname === '/fleet'
  if (href.startsWith('#') && !onLanding) {
    return (
      <Link to={`/${href}`} onClick={onClick} className={className} {...rest}>
        {children}
      </Link>
    )
  }
  return (
    <a href={href} onClick={onClick} className={className} {...rest}>
      {children}
    </a>
  )
}

const NAV_MENUS = [
  {
    key: 'system',
    label: 'System',
    columns: [
      {
        title: 'Platform',
        items: [
          { label: `What is ${BRAND.productShort}`, href: '#platform' },
          { label: 'Live Fleet Tracking', href: '#platform' },
          { label: 'AI Dispatch Assistant', href: '#platform' },
          { label: `Why ${BRAND.name}`, href: '#yos-intro' },
          { label: 'Fleet OS vs TMS', href: '#faqs' },
        ],
      },
      {
        title: 'Across the haul',
        items: [
          { label: 'Dispatch & Routing', href: '#platform' },
          { label: 'Cargo Visibility', href: '#platform' },
          { label: 'Driver & Compliance', href: '#platform' },
          { label: 'Across Your Network', href: '#platform' },
          { label: 'Real-Time Alerts', href: '#yos-intro' },
        ],
      },
      {
        title: 'Top fleet problems',
        items: [
          { label: 'Real-Time Visibility', href: '#product-grid' },
          { label: 'Missed Delivery Windows', href: '#calculator' },
          { label: 'High Operating Costs', href: '#calculator' },
          { label: 'Safety & Compliance', href: '#faqs' },
          { label: 'Driver Shortages', href: '#faqs' },
        ],
      },
    ],
  },
  {
    key: 'markets',
    label: 'Markets',
    columns: [
      {
        title: 'By size',
        items: [
          { label: 'Enterprise Fleets', href: '#product-grid' },
          { label: 'Growing Carriers', href: '#product-grid' },
        ],
      },
      {
        title: 'Modules',
        items: [
          { label: 'Fleet Tracking', href: '#platform' },
          { label: 'Dispatch & Routing', href: '#platform' },
          { label: 'Cargo Management', href: '#platform' },
          { label: 'Driver Compliance', href: '#platform' },
          { label: 'Book a Demo', href: '#contact' },
        ],
      },
      {
        title: 'By industry',
        items: [
          { label: 'Third Party Logistics', href: '#logo-wall' },
          { label: 'Retail & Grocery', href: '#logo-wall' },
          { label: 'Manufacturing Freight', href: '#logo-wall' },
          { label: 'Regional Trucking', href: '#logo-wall' },
        ],
      },
    ],
  },
  {
    key: 'featured',
    label: 'Featured',
    columns: [
      {
        title: 'Featured',
        items: [
          { label: 'Fleet Cost Calculator', href: '#calculator' },
          { label: 'Platform modules', href: '#platform' },
          { label: 'Customer stories', href: '#testimonials' },
          { label: 'FAQs', href: '#faqs' },
        ],
      },
    ],
  },
  {
    key: 'resources',
    label: 'Resources',
    columns: [
      {
        title: 'Learn',
        items: [
          { label: 'FAQs', href: '#faqs' },
          { label: 'ROI Calculator', href: '#calculator' },
          { label: 'Contact our team', href: '#contact' },
        ],
      },
    ],
  },
]

const CTAS = [
  {
    variant: 'primary',
    line1: 'Get',
    line2: 'Started',
    href: '/signup',
  },
  {
    variant: 'primary',
    line1: 'Explore',
    line2: 'Product',
    href: '#platform',
  },
  {
    variant: 'secondary',
    line1: 'Request',
    line2: 'Demo',
    action: 'demo',
  },
  {
    variant: 'tertiary',
    line1: 'Contact',
    line2: 'Us',
    href: '/contact',
  },
]

const HEADER_CSS = `
@keyframes hdr-in { from { opacity: 0; transform: translateY(-18px); } to { opacity: 1; transform: translateY(0); } }
@keyframes hdr-panel-in { from { opacity: 0; transform: translateY(8px) scale(0.985); } to { opacity: 1; transform: translateY(0) scale(1); } }
@keyframes hdr-mobile-in { from { opacity: 0; } to { opacity: 1; } }
@keyframes hdr-item-in { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: translateY(0); } }
@keyframes hdr-shine { from { transform: translateX(-130%) skewX(-18deg); } to { transform: translateX(240%) skewX(-18deg); } }
.hdr-shell { animation: hdr-in 0.7s cubic-bezier(0.22,1,0.36,1) both; padding-top: calc(1rem + env(safe-area-inset-top, 0px)); padding-left: max(1.25rem, env(safe-area-inset-left, 0px)); padding-right: max(1.25rem, env(safe-area-inset-right, 0px)); transition: padding-top 0.3s cubic-bezier(0.22,1,0.36,1); -webkit-tap-highlight-color: transparent; }
.hdr-shell[data-scrolled="true"] { padding-top: calc(0.625rem + env(safe-area-inset-top, 0px)); }
@media (min-width: 640px) { .hdr-shell { padding-left: max(1.5rem, env(safe-area-inset-left, 0px)); padding-right: max(1.5rem, env(safe-area-inset-right, 0px)); } }
@media (min-width: 1024px) { .hdr-shell { padding-left: max(2.5rem, env(safe-area-inset-left, 0px)); padding-right: max(2.5rem, env(safe-area-inset-right, 0px)); } }
.hdr-mobile { -webkit-tap-highlight-color: transparent; }
@keyframes hdr-sheet-in { from { opacity: 0; transform: translateY(16px) scale(0.99); } to { opacity: 1; transform: translateY(0) scale(1); } }
.hdr-sheet { animation: hdr-sheet-in 0.35s cubic-bezier(0.22,1,0.36,1) both; }
.hdr-acc { display: grid; grid-template-rows: 0fr; transition: grid-template-rows 0.35s cubic-bezier(0.22,1,0.36,1); }
.hdr-acc[data-open="true"] { grid-template-rows: 1fr; }
.hdr-acc > div { overflow: hidden; min-height: 0; }
.hdr-menu-scroll { overscroll-behavior: contain; -webkit-overflow-scrolling: touch; scrollbar-width: thin; }
.hdr-bar { transition: height 0.35s cubic-bezier(0.22,1,0.36,1), background-color 0.35s ease, border-color 0.35s ease, box-shadow 0.35s ease; }
.hdr-panel-in { animation: hdr-panel-in 0.28s cubic-bezier(0.22,1,0.36,1) both; transform-origin: top left; }
.hdr-pop-in { animation: hdr-panel-in 0.28s cubic-bezier(0.22,1,0.36,1) both; transform-origin: top right; }
.hdr-mobile { animation: hdr-mobile-in 0.3s ease both; }
.hdr-mobile-item { animation: hdr-item-in 0.5s cubic-bezier(0.22,1,0.36,1) both; }
.hdr-cta { position: relative; overflow: hidden; }
.hdr-cta::after { content: ''; position: absolute; top: 0; bottom: 0; width: 45%; background: linear-gradient(90deg, transparent, rgba(255,255,255,0.45), transparent); transform: translateX(-130%) skewX(-18deg); pointer-events: none; }
.hdr-cta:hover::after { animation: hdr-shine 0.7s ease; }
.hdr-navlink { position: relative; }
.hdr-navlink::after { content: ''; position: absolute; left: 12px; right: 12px; bottom: 4px; height: 2px; border-radius: 2px; background: linear-gradient(90deg,#FF4B2B,#E39A12,#0E7C6B); transform: scaleX(0); transform-origin: left; transition: transform 0.3s cubic-bezier(0.22,1,0.36,1); }
.hdr-navlink:hover::after, .hdr-navlink[data-open="true"]::after { transform: scaleX(1); }
@media (prefers-reduced-motion: reduce) {
  .hdr-shell, .hdr-panel-in, .hdr-pop-in, .hdr-mobile, .hdr-mobile-item, .hdr-sheet { animation: none !important; }
  .hdr-bar, .hdr-navlink::after, .hdr-acc, .hdr-shell { transition: none !important; }
  .hdr-cta::after { display: none; }
}
`

function Chevron({ className = '' }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 12 12" fill="none" className={className} aria-hidden="true">
      <path d="M3 4.5L6 7.5L9 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function PhoneIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
    </svg>
  )
}

function ProfileIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="8" r="4" />
      <path d="M4.5 20a7.5 7.5 0 0 1 15 0" />
    </svg>
  )
}

function CtaButton({ variant, line1, line2, href, onClick }) {
  const styles = {
    primary: 'bg-[linear-gradient(120deg,#FF4B2B,#ff6a3d)] text-[#111111] shadow-[0_8px_22px_rgba(255,75,43,0.35)] hover:shadow-[0_12px_28px_rgba(255,75,43,0.45)]',
    secondary: 'bg-[linear-gradient(120deg,#FF4B2B,#E39A12)] text-[#111111] shadow-[0_8px_22px_rgba(255,75,43,0.35)] hover:shadow-[0_12px_28px_rgba(227,154,18,0.45)]',
    tertiary: 'border border-white/25 bg-white/10 text-white backdrop-blur hover:bg-white/20',
  }
  const className = `hdr-cta inline-flex h-[42px] w-[112px] shrink-0 flex-col items-center justify-center rounded-[10px] text-center text-[11px] font-extrabold uppercase leading-[1.05] tracking-[0.02em] transition duration-300 hover:-translate-y-px active:translate-y-0 select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4B2B] focus-visible:ring-offset-2 focus-visible:ring-offset-transparent lg:w-[80px] min-[1400px]:w-[88px] ${variant !== 'secondary' ? 'hidden min-[1400px]:inline-flex' : ''} ${styles[variant]}`

  if (onClick && !href) {
    return (
      <button type="button" className={className} onClick={onClick}>
        <span>{line1}</span>
        <span>{line2}</span>
      </button>
    )
  }

  const content = (
    <>
      <span>{line1}</span>
      <span>{line2}</span>
    </>
  )

  return href.startsWith('/') ? (
    <Link to={href} className={className} onClick={onClick}>{content}</Link>
  ) : (
    <AnchorLink href={href} className={className} onClick={onClick}>{content}</AnchorLink>
  )
}

/* Full-width CTA for the mobile sheet footer. Separate from CtaButton,
   whose non-secondary variants are hidden below 1400px for the desktop bar
   (that rule also hid them in the old mobile menu — only Request Demo showed). */
function MobileCta({ variant, line1, line2, href, onClick, className = '' }) {
  const styles = {
    primary: 'bg-[linear-gradient(120deg,#FF4B2B,#ff6a3d)] text-[#111111] shadow-[0_10px_26px_rgba(255,75,43,0.35)] hover:shadow-[0_14px_32px_rgba(255,75,43,0.5)] hover:brightness-105',
    secondary: 'bg-[linear-gradient(120deg,#FF4B2B,#E39A12)] text-[#111111] shadow-[0_10px_26px_rgba(255,75,43,0.35)] hover:shadow-[0_14px_32px_rgba(227,154,18,0.5)] hover:brightness-105',
    tertiary: 'border border-white/25 bg-white/10 text-white backdrop-blur hover:border-white/45 hover:bg-white/20',
  }
  const cls = `hdr-cta inline-flex h-[52px] w-full items-center justify-center gap-1.5 rounded-[12px] text-[14px] font-extrabold uppercase tracking-[0.02em] transition duration-200 hover:-translate-y-px active:translate-y-0 active:scale-[0.98] select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4B2B] ${styles[variant]} ${className}`
  const content = (
    <>
      <span>{line1} {line2}</span>
      <span aria-hidden="true">→</span>
    </>
  )
  if (onClick && !href) {
    return <button type="button" className={cls} onClick={onClick}>{content}</button>
  }
  return href.startsWith('/') ? (
    <Link to={href} className={cls} onClick={onClick}>{content}</Link>
  ) : (
    <AnchorLink href={href} className={cls} onClick={onClick}>{content}</AnchorLink>
  )
}

function MegaPanel({ menu, onNavigate }) {
  const wide = menu.columns.length > 2
  return (
    <div
      className={`hdr-panel-in relative overflow-hidden rounded-[18px] border border-white/12 bg-[linear-gradient(160deg,rgba(10,42,40,0.97),rgba(28,26,24,0.97))] p-5 shadow-[0_28px_70px_rgba(0,0,0,0.5)] backdrop-blur-xl [-webkit-backdrop-filter:blur(24px)] ${wide ? 'min-w-0 w-[min(720px,calc(100vw-2rem))]' : 'min-w-[280px] max-w-[calc(100vw-2rem)]'}`}
    >
      <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-px bg-[linear-gradient(90deg,transparent,#FF4B2B,#E39A12,#0E7C6B,transparent)]" />
      <span aria-hidden="true" className="pointer-events-none absolute -right-16 -top-16 h-40 w-40 rounded-full bg-[#FF4B2B]/15 blur-3xl" />
      <div className={`relative grid gap-6 ${wide ? 'grid-cols-2 lg:grid-cols-3' : menu.columns.length === 2 ? 'grid-cols-2' : 'grid-cols-1'}`}>
        {menu.columns.map((column) => (
          <div key={column.title}>
            <p className="mb-2 flex items-center gap-1.5 px-2 text-[10px] font-bold uppercase tracking-[0.16em] text-[#FF4B2B]">
              <span aria-hidden="true" className="h-1 w-1 rounded-full bg-[#FF4B2B]" />
              {column.title}
            </p>
            <ul className="space-y-0.5">
              {column.items.map((item) => (
                <li key={item.href + item.label}>
                  {item.href === '#contact' ? (
                    <Link
                      to="/contact"
                      className="group flex items-center justify-between rounded-lg px-2 py-2.5 text-[13px] font-medium text-white/90 transition hover:bg-white/[0.07] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4B2B]"
                      onClick={onNavigate}
                    >
                      {item.label}
                      <span aria-hidden="true" className="text-[#FF4B2B] opacity-0 transition group-hover:translate-x-0.5 group-hover:opacity-100">→</span>
                    </Link>
                  ) : (
                    <AnchorLink
                      href={item.href}
                      className="group flex items-center justify-between rounded-lg px-2 py-2.5 text-[13px] font-medium text-white/90 transition hover:bg-white/[0.07] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4B2B]"
                      onClick={onNavigate}
                    >
                      {item.label}
                      <span aria-hidden="true" className="text-[#FF4B2B] opacity-0 transition group-hover:translate-x-0.5 group-hover:opacity-100">→</span>
                    </AnchorLink>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  )
}

export default function TerminalStyleHeader({ onRequestDemo }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [openMenu, setOpenMenu] = useState(null)
  const [phoneOpen, setPhoneOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const [openSection, setOpenSection] = useState(null)
  const profileRef = useRef(null)
  const profileButtonRef = useRef(null)
  const progressRef = useRef(null)
  const hamburgerRef = useRef(null)
  const menuRef = useRef(null)
  const profileMenuId = useId()
  const mobileMenuId = useId()

  useEffect(() => {
    if (!menuOpen) return undefined
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previousOverflow
    }
  }, [menuOpen])

  /* Auto-close the mobile sheet when the viewport reaches desktop nav. */
  useEffect(() => {
    if (!menuOpen) return undefined
    const query = window.matchMedia('(min-width: 1024px)')
    function onChange(event) {
      if (event.matches) setMenuOpen(false)
    }
    onChange(query)
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [menuOpen])

  /* Focus first control on open; keep Tab cycling inside the sheet. */
  useEffect(() => {
    if (!menuOpen) return undefined
    const timer = window.setTimeout(() => {
      menuRef.current?.querySelector('[data-menu-first]')?.focus()
    }, 60)
    return () => window.clearTimeout(timer)
  }, [menuOpen])

  useEffect(() => {
    let ticking = false
    function update() {
      ticking = false
      const y = window.scrollY || 0
      setScrolled((current) => {
        const next = y > 24
        return current === next ? current : next
      })
      const max = document.documentElement.scrollHeight - window.innerHeight
      const ratio = max > 0 ? Math.min(1, Math.max(0, y / max)) : 0
      if (progressRef.current) {
        progressRef.current.style.transform = `scaleX(${ratio})`
        progressRef.current.style.opacity = ratio > 0.002 ? '1' : '0'
      }
    }
    function onScroll() {
      if (!ticking) {
        ticking = true
        window.requestAnimationFrame(update)
      }
    }
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [])

  useEffect(() => {
    if (!menuOpen) return undefined
    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setMenuOpen(false)
        hamburgerRef.current?.focus()
        return
      }
      if (event.key === 'Tab' && menuRef.current) {
        const focusable = Array.from(
          menuRef.current.querySelectorAll('a[href], button:not([disabled])'),
        ).filter((el) => el.offsetParent !== null)
        if (!focusable.length) return
        const first = focusable[0]
        const last = focusable[focusable.length - 1]
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault()
          last.focus()
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault()
          first.focus()
        }
      }
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [menuOpen])

  useEffect(() => {
    if (!profileOpen) return undefined
    function handlePointerDown(event) {
      if (!profileRef.current?.contains(event.target)) setProfileOpen(false)
    }
    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setProfileOpen(false)
        profileButtonRef.current?.focus()
      }
    }
    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [profileOpen])

  function closeAll() {
    setMenuOpen(false)
    setOpenMenu(null)
    setPhoneOpen(false)
    setProfileOpen(false)
  }

  function handleCta(cta) {
    if (cta.action === 'demo' && onRequestDemo) {
      closeAll()
      onRequestDemo()
      return
    }
    closeAll()
  }

  const iconBtn = 'grid h-11 w-11 shrink-0 place-items-center rounded-[10px] border border-white/20 bg-white/[0.04] text-white transition duration-300 hover:-translate-y-px hover:border-white/35 hover:bg-white/12 active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4B2B] lg:h-[42px] lg:w-[42px]'

  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-50" id="top">
      <style>{HEADER_CSS}</style>
      <div className="hdr-shell pointer-events-auto relative z-50" data-header-shell data-scrolled={scrolled}>
        <div
          className={`hdr-bar relative mx-auto flex max-w-[1280px] items-center justify-between gap-3 rounded-[18px] px-3.5 backdrop-blur-[18px] [-webkit-backdrop-filter:blur(18px)] sm:gap-4 sm:px-5 lg:px-6 ${
            scrolled
              ? 'h-[56px] border border-white/15 bg-[rgba(5,36,36,0.82)] shadow-[0_18px_50px_rgba(5,36,36,0.45)] sm:h-[58px]'
              : 'h-[64px] border border-white/15 bg-[rgba(42,38,35,0.52)] shadow-[0_12px_40px_rgba(0,0,0,0.28)] sm:h-[68px]'
          }`}
        >
          <span
            ref={progressRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-5 bottom-0 h-[2px] origin-left rounded-full bg-[linear-gradient(90deg,#FF4B2B,#E39A12,#0E7C6B)] opacity-0 transition-opacity duration-300"
            style={{ transform: 'scaleX(0)' }}
          />
          <div className="flex min-w-0 items-center gap-6 lg:gap-8">
            <Link
              to="/"
              className="group flex shrink-0 items-center rounded-lg text-white transition duration-300 hover:drop-shadow-[0_0_14px_rgba(255,75,43,0.55)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4B2B]"
              aria-label={`${BRAND.name} home`}
              onClick={() => { closeAll(); window.scrollTo({ top: 0, behavior: 'smooth' }) }}
            >
              <AtondaWordmark className="text-[20px] transition duration-300 group-hover:scale-[1.03] min-[400px]:text-[22px] sm:text-[24px]" />
            </Link>

            <nav className="hidden items-center gap-1 xl:gap-1.5 lg:flex" aria-label="Main">
              {NAV_MENUS.map((menu) => (
                <div
                  key={menu.key}
                  className="relative"
                  onMouseEnter={() => setOpenMenu(menu.key)}
                  onMouseLeave={() => setOpenMenu((current) => (current === menu.key ? null : current))}
                >
                  <button
                    type="button"
                    data-open={openMenu === menu.key}
                    className={`hdr-navlink nav-dropdown-trigger inline-flex items-center gap-1.5 rounded-full px-3 py-2.5 text-[15px] font-medium text-white transition duration-300 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4B2B] ${openMenu === menu.key ? 'bg-white/10' : ''}`}
                    aria-expanded={openMenu === menu.key}
                    onClick={() => setOpenMenu((current) => (current === menu.key ? null : menu.key))}
                  >
                    {menu.label}
                    <Chevron className={`arrow-icon opacity-90 transition duration-300 ${openMenu === menu.key ? 'rotate-180 text-[#FF4B2B]' : ''}`} />
                  </button>

                  <div
                    className={`absolute top-full left-0 z-50 pt-4 transition duration-300 ${openMenu === menu.key ? 'visible translate-y-0 opacity-100' : 'invisible pointer-events-none translate-y-1.5 opacity-0'} ${menu.columns.length > 2 ? 'left-0 lg:-left-24' : ''}`}
                    aria-hidden={openMenu !== menu.key}
                  >
                    {openMenu === menu.key ? <MegaPanel menu={menu} onNavigate={closeAll} /> : null}
                  </div>
                </div>
              ))}
              <AnchorLink
                href="#yos-intro"
                className="hdr-navlink rounded-full px-3 py-2.5 text-[15px] font-medium text-white transition duration-300 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4B2B]"
              >
                About
              </AnchorLink>
            </nav>
          </div>

          <div className="header-actions flex shrink-0 items-center gap-2 sm:gap-2.5">
            {/* Compact essential CTA: only where the width math fits
                (430-767px; below that logo + hamburger only, CTA is in menu). */}
            <Link
              to="/signup"
              onClick={closeAll}
              className="hdr-cta hidden h-11 shrink-0 items-center justify-center rounded-[10px] bg-[linear-gradient(120deg,#FF4B2B,#ff6a3d)] px-4 text-[13px] font-extrabold uppercase tracking-[0.02em] text-[#111111] shadow-[0_8px_22px_rgba(255,75,43,0.35)] transition duration-200 hover:-translate-y-px hover:shadow-[0_12px_28px_rgba(255,75,43,0.5)] hover:brightness-105 active:translate-y-0 active:scale-[0.97] min-[430px]:inline-flex md:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              Get Started
            </Link>
            <div className="phone-popdown relative hidden sm:block">
              <button
                type="button"
                className={`${iconBtn} ${phoneOpen ? 'border-white/35 bg-white/12' : ''}`}
                aria-label="Call us"
                aria-expanded={phoneOpen}
                onClick={() => setPhoneOpen((v) => !v)}
              >
                <PhoneIcon />
              </button>
              {phoneOpen ? (
                <div className="absolute right-0 top-full z-50 pt-3">
                  <div className="hdr-pop-in relative min-w-[230px] overflow-hidden rounded-[16px] border border-white/12 bg-[linear-gradient(160deg,rgba(10,42,40,0.97),rgba(28,26,24,0.97))] p-4 shadow-[0_24px_60px_rgba(0,0,0,0.45)] backdrop-blur-xl">
                    <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-px bg-[linear-gradient(90deg,transparent,#FF4B2B,#E39A12,transparent)]" />
                    <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-white/50">
                      <span aria-hidden="true" className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                      Talk to AtondaFleet
                    </p>
                    <a href={BRAND.phoneHref} className="mt-2 block font-head text-[18px] font-semibold text-[#FF4B2B] transition hover:text-[#ff7a52]">
                      {BRAND.phone}
                    </a>
                    <p className="mt-1 text-[12px] text-white/55">24/7 dispatch support</p>
                  </div>
                </div>
              ) : null}
            </div>

            <div className="hidden items-center gap-2 md:flex">
              {CTAS.map((cta) => (
                <CtaButton
                  key={cta.line1}
                  {...cta}
                  onClick={cta.action === 'demo' ? () => handleCta(cta) : closeAll}
                />
              ))}
            </div>

            {/* Profile lives in the mobile sheet below sm so the bar never squeezes. */}
            <div ref={profileRef} className="relative hidden sm:block">
              <button
                ref={profileButtonRef}
                type="button"
                className="grid h-11 w-11 shrink-0 place-items-center rounded-[10px] bg-[linear-gradient(135deg,#FF4B2B,#ff6a3d)] text-[#111111] shadow-[0_8px_22px_rgba(255,75,43,0.35)] transition duration-300 hover:-translate-y-px hover:shadow-[0_12px_28px_rgba(255,75,43,0.45)] active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white lg:h-[42px] lg:w-[42px]"
                aria-label="Account"
                aria-expanded={profileOpen}
                aria-controls={profileOpen ? profileMenuId : undefined}
                onClick={() => {
                  setMenuOpen(false)
                  setOpenMenu(null)
                  setPhoneOpen(false)
                  setProfileOpen((current) => !current)
                }}
              >
                <ProfileIcon />
              </button>
              {profileOpen ? (
                <div id={profileMenuId} className="absolute right-0 top-full z-50 w-[230px] pt-3">
                  <div className="hdr-pop-in relative overflow-hidden rounded-[16px] border border-white/12 bg-[linear-gradient(160deg,rgba(10,42,40,0.97),rgba(28,26,24,0.97))] p-4 shadow-[0_24px_60px_rgba(0,0,0,0.45)] backdrop-blur-xl">
                    <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-px bg-[linear-gradient(90deg,transparent,#FF4B2B,#E39A12,transparent)]" />
                    <Link to="/login" onClick={closeAll} className="hdr-cta block rounded-[10px] bg-[linear-gradient(120deg,#FF4B2B,#ff6a3d)] px-4 py-2.5 text-center text-sm font-semibold text-[#111111] shadow-[0_8px_22px_rgba(255,75,43,0.35)] transition duration-300 hover:-translate-y-px">
                      Log in
                    </Link>
                    <p className="mb-0 mt-4 text-center text-xs text-white/70">
                      Don&apos;t have an account?{' '}
                      <Link to="/signup" onClick={closeAll} className="inline-block py-2 font-semibold text-[#FF4B2B] hover:text-[#ff7a52]">Register</Link>
                    </p>
                  </div>
                </div>
              ) : null}
            </div>

            <button
              ref={hamburgerRef}
              type="button"
              className={`${iconBtn} lg:hidden`}
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={menuOpen}
              aria-controls={mobileMenuId}
              onClick={() => {
                setProfileOpen(false)
                setMenuOpen((v) => !v)
              }}
            >
              <span className="sr-only">Menu</span>
              <span className="flex flex-col gap-1.5">
                <span className={`block h-0.5 w-5 rounded bg-white transition duration-300 ${menuOpen ? 'translate-y-[8px] rotate-45' : ''}`} />
                <span className={`block h-0.5 w-5 rounded bg-white transition duration-300 ${menuOpen ? 'scale-x-0 opacity-0' : ''}`} />
                <span className={`block h-0.5 w-5 rounded bg-white transition duration-300 ${menuOpen ? '-translate-y-[8px] -rotate-45' : ''}`} />
              </span>
            </button>
          </div>
        </div>
      </div>

      {menuOpen ? (
        <div className="hdr-mobile pointer-events-auto fixed inset-0 z-40 lg:hidden">
          {/* Backdrop: tap outside the sheet to close */}
          <button
            type="button"
            aria-label="Close menu"
            className="absolute inset-0 h-full w-full cursor-default bg-[rgba(3,20,20,0.55)] backdrop-blur-[6px] [-webkit-backdrop-filter:blur(6px)]"
            onClick={() => { setMenuOpen(false); hamburgerRef.current?.focus() }}
          />
          <div
            ref={menuRef}
            id={mobileMenuId}
            role="dialog"
            aria-modal="true"
            aria-label="Menu"
            className="hdr-sheet absolute inset-x-3 bottom-3 flex max-h-[calc(100dvh-6.5rem-env(safe-area-inset-top,0px))] flex-col overflow-hidden rounded-[24px] border border-white/12 bg-[linear-gradient(170deg,rgba(5,36,36,0.98),rgba(12,14,14,0.98))] shadow-[0_32px_80px_rgba(0,0,0,0.55)] backdrop-blur-xl [-webkit-backdrop-filter:blur(24px)] sm:inset-x-6"
            style={{ top: 'calc(env(safe-area-inset-top, 0px) + 5.75rem)' }}
          >
            <span aria-hidden="true" className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-[#FF4B2B]/15 blur-3xl" />
            <span aria-hidden="true" className="pointer-events-none absolute -left-24 bottom-24 h-64 w-64 rounded-full bg-[#0E7C6B]/20 blur-3xl" />
            <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-px bg-[linear-gradient(90deg,transparent,#FF4B2B,#E39A12,#0E7C6B,transparent)]" />

            <div className="hdr-menu-scroll relative min-h-0 flex-1 overflow-y-auto px-5 pb-4 pt-5">
              <Link
                to="/"
                data-menu-first
                className="hdr-mobile-item mb-4 flex min-h-[48px] w-fit items-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4B2B]"
                style={{ animationDelay: '0ms' }}
                onClick={() => { closeAll(); window.scrollTo({ top: 0, behavior: 'smooth' }) }}
              >
                <AtondaWordmark className="text-[24px]" />
              </Link>

              <nav aria-label="Mobile">
                {NAV_MENUS.map((menu, menuIndex) => {
                  const expanded = openSection === menu.key
                  return (
                    <div
                      key={menu.key}
                      className="hdr-mobile-item border-b border-white/10"
                      style={{ animationDelay: `${50 + menuIndex * 60}ms` }}
                    >
                      <button
                        type="button"
                        aria-expanded={expanded}
                        onClick={() => setOpenSection(expanded ? null : menu.key)}
                        className="flex min-h-[56px] w-full items-center justify-between gap-3 rounded-lg px-2 text-left transition hover:bg-white/[0.06] active:bg-white/[0.1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4B2B]"
                      >
                        <span className="flex items-center gap-2 text-[17px] font-semibold text-white">
                          <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-[#FF4B2B]" />
                          {menu.label}
                        </span>
                        <Chevron className={`h-4 w-4 shrink-0 text-[#FF4B2B] transition duration-300 ${expanded ? 'rotate-180' : ''}`} />
                      </button>
                      <div className="hdr-acc" data-open={expanded} aria-hidden={!expanded}>
                        <div>
                          <div className="pb-3 pl-2 pr-1">
                            {menu.columns.map((column) => (
                              <div key={column.title} className="mt-1">
                                <p className="px-2 pb-1 pt-2 text-[10px] font-bold uppercase tracking-[0.16em] text-[#FF4B2B]/90">
                                  {column.title}
                                </p>
                                {column.items.map((item) => (
                                  item.href === '#contact' ? (
                                    <Link
                                      key={item.label}
                                      to="/contact"
                                      tabIndex={expanded ? undefined : -1}
                                      className="flex min-h-[48px] items-center justify-between rounded-lg px-2 text-[15px] text-white/90 transition hover:translate-x-0.5 hover:bg-white/[0.06] hover:text-white active:bg-white/[0.1] active:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4B2B]"
                                      onClick={closeAll}
                                    >
                                      {item.label}
                                      <span aria-hidden="true" className="text-[#FF4B2B]">→</span>
                                    </Link>
                                  ) : (
                                    <AnchorLink
                                      key={item.label}
                                      href={item.href}
                                      tabIndex={expanded ? undefined : -1}
                                      className="flex min-h-[48px] items-center justify-between rounded-lg px-2 text-[15px] text-white/90 transition hover:translate-x-0.5 hover:bg-white/[0.06] hover:text-white active:bg-white/[0.1] active:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4B2B]"
                                      onClick={closeAll}
                                    >
                                      {item.label}
                                      <span aria-hidden="true" className="text-[#FF4B2B]">→</span>
                                    </AnchorLink>
                                  )
                                ))}
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  )
                })}
                <AnchorLink
                  href="#yos-intro"
                  className="hdr-mobile-item flex min-h-[56px] items-center justify-between rounded-lg border-b border-white/10 px-2 text-[17px] font-semibold text-white transition hover:bg-white/[0.06] active:bg-white/[0.1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4B2B]"
                  style={{ animationDelay: '290ms' }}
                  onClick={closeAll}
                >
                  <span className="flex items-center gap-2">
                    <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-[#FF4B2B]" />
                    About
                  </span>
                  <span aria-hidden="true" className="text-[#FF4B2B]">→</span>
                </AnchorLink>
              </nav>

              <div className="hdr-mobile-item mt-4 grid grid-cols-2 gap-2.5" style={{ animationDelay: '350ms' }}>
                <a
                  href={BRAND.phoneHref}
                  onClick={closeAll}
                  className="flex min-h-[52px] items-center justify-center gap-2 rounded-[12px] border border-white/20 bg-white/[0.06] px-3 text-[14px] font-semibold text-white transition hover:-translate-y-px hover:border-white/40 hover:bg-white/[0.12] active:scale-[0.98] active:bg-white/[0.16] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4B2B]"
                >
                  <PhoneIcon />
                  {BRAND.phone}
                </a>
                <Link
                  to="/login"
                  onClick={closeAll}
                  className="flex min-h-[52px] items-center justify-center gap-2 rounded-[12px] border border-white/20 bg-white/[0.06] px-3 text-[14px] font-semibold text-white transition hover:-translate-y-px hover:border-white/40 hover:bg-white/[0.12] active:scale-[0.98] active:bg-white/[0.16] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4B2B]"
                >
                  <ProfileIcon />
                  Log in
                </Link>
              </div>
              <p className="hdr-mobile-item mt-2 text-center text-[13px] text-white/60" style={{ animationDelay: '380ms' }}>
                Don&apos;t have an account?{' '}
                <Link to="/signup" onClick={closeAll} className="inline-flex min-h-[44px] items-center rounded px-1 font-semibold text-[#FF4B2B] transition hover:text-[#ff7a52] hover:underline hover:underline-offset-4 active:text-[#ff7a52] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4B2B]">
                  Register
                </Link>
              </p>
            </div>

            {/* Sticky CTA footer inside the sheet */}
            <div
              className="relative shrink-0 border-t border-white/10 bg-[rgba(5,36,36,0.72)] px-5 pt-3 backdrop-blur-xl"
              style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom, 0px))' }}
            >
              <div className="flex flex-col gap-2.5">
                <MobileCta {...CTAS[0]} onClick={closeAll} />
                <MobileCta {...CTAS[2]} onClick={() => handleCta(CTAS[2])} />
                <div className="grid grid-cols-2 gap-2.5">
                  <MobileCta {...CTAS[1]} onClick={closeAll} className="text-[12px]" />
                  <MobileCta {...CTAS[3]} onClick={closeAll} className="text-[12px]" />
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </header>
  )
}
