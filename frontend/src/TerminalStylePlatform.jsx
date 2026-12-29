import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import TerminalStyleNotch from './TerminalStyleNotch'

const FEATURES = [
  {
    id: 'dispatch',
    tab: 'FLEET INTELLIGENCE',
    chip: 'Live fleet view',
    title: 'See More. Act Faster.',
    description:
      'Live GPS, vehicle diagnostics, fuel data, and utilization signals give operators the context to act before a small exception becomes a costly delay.',
    href: '#contact',
    image: 'https://a.storyblok.com/f/337048/768x432/ce73b10067/gate-entry.jpg/m/1200x0/filters:format(webp):quality(85)',
    alt: 'Truck arriving at a fleet facility gate',
    accent: '#FF4B2B',
    accentDeep: '#C22E10',
    accentSoft: 'rgba(255,75,43,0.14)',
    tintFrom: '#FFF4EF',
    tintTo: '#FFE2D6',
    glyph: '◎',
    keywords: ['Live GPS', 'Diagnostics', 'Fuel data'],
  },
  {
    id: 'cargo',
    tab: 'SAFETY',
    chip: 'Driver coaching',
    title: 'Build a Safer Fleet.',
    description:
      'Surface risky driving, coach in the moment, and turn every incident into a measurable safety improvement across the fleet.',
    href: '#contact',
    image: 'https://a.storyblok.com/f/337048/1272x1196/29dcba4210/yard.png/m/1200x0/filters:format(webp):quality(85)',
    alt: 'Fleet yard with parked trucks',
    accent: '#E39A12',
    accentDeep: '#9A6405',
    accentSoft: 'rgba(227,154,18,0.16)',
    tintFrom: '#FFFAEC',
    tintTo: '#FFEFC4',
    glyph: '⬢',
    keywords: ['Risky driving', 'In-the-moment coaching', 'Safety improvement'],
  },
  {
    id: 'compliance',
    tab: 'OPERATIONS',
    chip: 'Live ETAs',
    title: 'Keep Every Route Moving.',
    description:
      'Combine GPS, routing, utilization, and live ETAs so dispatchers can resolve exceptions before they become missed deliveries.',
    href: '#contact',
    image: 'https://a.storyblok.com/f/337048/565x336/e5f3b11568/dock-doors.png/m/1200x0/filters:format(webp):quality(85)',
    alt: 'Loading dock doors at a distribution facility',
    accent: '#0E7C6B',
    accentDeep: '#08594D',
    accentSoft: 'rgba(14,124,107,0.14)',
    tintFrom: '#EDF7F3',
    tintTo: '#D2ECE3',
    glyph: '➤',
    keywords: ['GPS routing', 'Live ETAs', 'Exception handling'],
  },
  {
    id: 'ops',
    tab: 'MAINTENANCE & COMPLIANCE',
    chip: 'One operating picture',
    title: 'Turn Vehicle Data Into Uptime.',
    description:
      'Automate inspections, maintenance workflows, HOS checks, and compliance reporting from one connected operating picture.',
    href: '#contact',
    image: 'https://a.storyblok.com/f/337048/2034x1150/c561abc6ba/r.webp/m/1200x0/filters:format(webp):quality(85)',
    alt: 'Aerial view of a large truck fleet',
    accent: '#17657A',
    accentDeep: '#0D4657',
    accentSoft: 'rgba(23,101,122,0.14)',
    tintFrom: '#EEF5F8',
    tintTo: '#D6E8EE',
    glyph: '⬣',
    keywords: ['Inspections', 'HOS checks', 'Compliance reporting'],
  },
]

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** White puzzle-style edge tab between platform cards (Terminal inlay). */
function PlatformEdgeTab() {
  return (
    <span className="platform-edge-tab hidden lg:block" aria-hidden="true">
      <svg viewBox="0 0 20 72" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path
          fill="currentColor"
          d="M0 10c0 0 0 8 8 14 5 4 8 7 8 12s-3 8-8 12C0 54 0 62 0 62V10z"
        />
      </svg>
    </span>
  )
}

function NavArrow({ direction, disabled, onClick, accent = '#FF4B2B' }) {
  return (
    <button
      type="button"
      disabled={disabled}
      aria-label={direction === 'left' ? 'Previous feature' : 'Next feature'}
      onClick={onClick}
      style={{ '--plat-accent': accent }}
      className="plat-arrow grid h-10 w-10 place-items-center rounded-full border border-[#052424]/15 bg-white text-[#052424] shadow-[0_2px_10px_rgba(5,36,36,0.06)] transition duration-300 enabled:hover:-translate-y-0.5 enabled:hover:border-[#052424] enabled:hover:bg-[#052424] disabled:cursor-default disabled:opacity-35"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width="12"
        height="13"
        fill="none"
        viewBox="0 0 12 13"
        className={direction === 'right' ? 'rotate-90' : '-rotate-90'}
        aria-hidden="true"
      >
        <path
          stroke="currentColor"
          strokeLinecap="square"
          strokeLinejoin="round"
          strokeWidth="2"
          d="m10.997 2.004-9.849-.142v9.85"
        />
      </svg>
    </button>
  )
}

export default function TerminalStylePlatform() {
  const [active, setActive] = useState(0)

  const go = useCallback((index) => {
    setActive(Math.max(0, Math.min(FEATURES.length - 1, index)))
  }, [])

  /* ---- Entrance choreography: animate in once when scrolled into view ---- */
  const sectionRef = useRef(null)
  const [inView, setInView] = useState(
    () => prefersReducedMotion() || typeof IntersectionObserver === 'undefined',
  )
  const [animReady] = useState(
    () => !prefersReducedMotion() && typeof IntersectionObserver !== 'undefined',
  )

  useEffect(() => {
    if (inView) return undefined
    const el = sectionRef.current
    if (!el) {
      setInView(true)
      return undefined
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setInView(true)
          observer.disconnect()
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -6% 0px' },
    )
    observer.observe(el)
    // Safety net: never leave content hidden if the observer never fires.
    const fallback = window.setTimeout(() => setInView(true), 3000)
    return () => {
      observer.disconnect()
      window.clearTimeout(fallback)
    }
  }, [inView])

  /* ---- Sliding tab indicator (measured, animated transform/width) ---- */
  const tabTrackRef = useRef(null)
  const tabRefs = useRef([])
  const [indicator, setIndicator] = useState({ left: 0, width: 0, ready: false })

  const measureIndicator = useCallback(() => {
    const btn = tabRefs.current[active]
    if (!btn) return
    setIndicator({ left: btn.offsetLeft, width: btn.offsetWidth, ready: true })
  }, [active])

  useLayoutEffect(() => {
    measureIndicator()
  }, [measureIndicator])

  useEffect(() => {
    const track = tabTrackRef.current
    if (!track) return undefined
    const onResize = () => measureIndicator()
    window.addEventListener('resize', onResize)
    let observer
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(onResize)
      observer.observe(track)
    }
    if (document.fonts?.ready) document.fonts.ready.then(onResize).catch(() => {})
    return () => {
      window.removeEventListener('resize', onResize)
      if (observer) observer.disconnect()
    }
  }, [measureIndicator])

  /* ---- Keyboard: arrows scoped to the section, roving focus on tabs ---- */
  useEffect(() => {
    const onKey = (e) => {
      if (!e.target?.closest?.('#platform')) return
      let next = null
      if (e.key === 'ArrowLeft') next = Math.max(0, active - 1)
      if (e.key === 'ArrowRight') next = Math.min(FEATURES.length - 1, active + 1)
      if (e.key === 'Home') next = 0
      if (e.key === 'End') next = FEATURES.length - 1
      if (next === null) return
      e.preventDefault()
      go(next)
      if (e.target?.getAttribute?.('role') === 'tab') {
        requestAnimationFrame(() => tabRefs.current[next]?.focus())
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [active, go])

  /* ---- 3D tilt + parallax on the expanded card (fine pointers only) ---- */
  const tiltRef = useRef(null)
  const glareRef = useRef(null)
  const tiltFrameRef = useRef(null)
  const tiltTargetRef = useRef({ rx: 0, ry: 0 })
  const tiltCurrentRef = useRef({ rx: 0, ry: 0 })

  useEffect(
    () => () => {
      if (tiltFrameRef.current) cancelAnimationFrame(tiltFrameRef.current)
    },
    [],
  )

  // Reset tilt cleanly whenever a different card expands.
  useEffect(() => {
    tiltTargetRef.current = { rx: 0, ry: 0 }
    tiltCurrentRef.current = { rx: 0, ry: 0 }
    if (tiltRef.current) {
      tiltRef.current.style.transform = ''
      tiltRef.current.style.setProperty('--plat-px', '0')
      tiltRef.current.style.setProperty('--plat-py', '0')
    }
    if (glareRef.current) glareRef.current.style.opacity = '0'
  }, [active])

  const runTiltLoop = () => {
    const el = tiltRef.current
    if (!el) return
    const current = tiltCurrentRef.current
    const target = tiltTargetRef.current
    current.rx += (target.rx - current.rx) * 0.12
    current.ry += (target.ry - current.ry) * 0.12
    el.style.transform = `perspective(1400px) rotateX(${current.rx.toFixed(3)}deg) rotateY(${current.ry.toFixed(3)}deg)`
    el.style.setProperty('--plat-px', (current.ry / 3.2).toFixed(3))
    el.style.setProperty('--plat-py', (-current.rx / 3.2).toFixed(3))
    if (Math.abs(target.rx - current.rx) > 0.01 || Math.abs(target.ry - current.ry) > 0.01) {
      tiltFrameRef.current = requestAnimationFrame(runTiltLoop)
    } else {
      tiltFrameRef.current = null
    }
  }

  const handleTiltMove = (event) => {
    if (prefersReducedMotion()) return
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return
    const el = tiltRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const px = (event.clientX - rect.left) / rect.width
    const py = (event.clientY - rect.top) / rect.height
    tiltTargetRef.current = {
      rx: (0.5 - py) * 6.4,
      ry: (px - 0.5) * 6.4,
    }
    if (glareRef.current) {
      glareRef.current.style.background = `radial-gradient(ellipse 55% 45% at ${(px * 100).toFixed(1)}% ${(py * 100).toFixed(1)}%, rgba(255,255,255,0.16) 0%, rgba(255,255,255,0.05) 45%, transparent 70%)`
      glareRef.current.style.opacity = '1'
    }
    if (!tiltFrameRef.current) tiltFrameRef.current = requestAnimationFrame(runTiltLoop)
  }

  const handleTiltLeave = () => {
    tiltTargetRef.current = { rx: 0, ry: 0 }
    if (glareRef.current) glareRef.current.style.opacity = '0'
    if (!tiltFrameRef.current) tiltFrameRef.current = requestAnimationFrame(runTiltLoop)
  }

  return (
    <>
      <TerminalStyleNotch />
      <section
        ref={sectionRef}
        id="platform"
        className={`relative z-20 overflow-x-clip bg-white px-5 py-16 text-[#052424] sm:px-6 sm:py-20 lg:px-10 lg:py-24 ${animReady ? 'plat-anim-ready' : ''} ${inView ? 'plat-inview' : ''}`}
        aria-labelledby="platform-heading"
      >
        {/* Ambient depth backdrop: fine dot grid fading at the edges + very
            soft module-colour glows on a near-white base */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="plat-dotgrid absolute inset-0" />
          <div className="plat-orb absolute -top-32 right-[6%] h-72 w-72 rounded-full bg-[#FF4B2B]/[0.06] blur-3xl" />
          <div className="plat-orb plat-orb-slow absolute -bottom-40 left-[3%] h-80 w-80 rounded-full bg-[#0E7C6B]/[0.05] blur-3xl" />
          <div
            className="absolute left-1/2 top-[46%] h-[420px] w-[min(900px,90vw)] -translate-x-1/2 rounded-full blur-3xl transition-colors duration-1000"
            style={{ backgroundColor: FEATURES[active].accentSoft, opacity: 0.55 }}
          />
        </div>

        <div className="relative mx-auto max-w-[1280px] text-center">
          <div>
            <p className="plat-enter inline-flex items-center gap-2.5 rounded-full border border-[#052424]/10 bg-[#faf7f0] px-4 py-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#5f6f6f] shadow-[0_1px_2px_rgba(5,36,36,0.05)]">
              <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-[#FF4B2B]" />
              Platform
            </p>
            <h2
              id="platform-heading"
              style={{ '--plat-delay': '90ms' }}
              className="plat-enter mx-auto mt-5 max-w-[22ch] font-head text-[clamp(34px,5.4vw,58px)] font-semibold leading-[1.04] tracking-[-0.035em]"
            >
              <span className="text-[#052424]">One Connected Platform.</span>{' '}
              <span className="plat-grad-text">Every Operation.</span>
            </h2>
            <p
              style={{ '--plat-delay': '180ms' }}
              className="plat-enter mx-auto mt-5 max-w-[62ch] text-[15px] leading-[1.65] text-[#43534f] sm:text-[17px]"
            >
              Connect vehicles, drivers, assets, and workflows in one operating picture. Start with the problem that matters most,
              then expand across safety, efficiency, maintenance, and compliance as your operation grows.
            </p>
          </div>
        </div>

        <div className="relative mx-auto mt-10 max-w-[1280px] sm:mt-12">
          <div
            style={{ '--plat-delay': '240ms' }}
            className="plat-enter mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="-mx-5 overflow-x-auto px-5 pb-1 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
              <div
                ref={tabTrackRef}
                className="relative inline-flex w-max max-w-none items-center gap-1 rounded-full border border-[#052424]/10 bg-[#faf7f0] p-1.5 shadow-[inset_0_1px_3px_rgba(5,36,36,0.06),0_2px_10px_rgba(5,36,36,0.05)]"
                role="tablist"
                aria-label="Platform modules"
              >
                <span
                  aria-hidden="true"
                  className="plat-tab-indicator absolute top-1.5 bottom-1.5 left-0 overflow-hidden rounded-full bg-gradient-to-b from-[#0a3636] to-[#052424] shadow-[0_8px_20px_rgba(5,36,36,0.28)]"
                  style={{
                    width: indicator.width,
                    transform: `translateX(${indicator.left}px)`,
                    opacity: indicator.ready ? 1 : 0,
                  }}
                >
                  <span
                    className="absolute inset-x-5 bottom-[5px] h-[3px] rounded-full transition-colors duration-500"
                    style={{ backgroundColor: FEATURES[active].accent }}
                  />
                </span>
                {FEATURES.map((feature, index) => {
                  const isActive = index === active
                  return (
                    <button
                      key={feature.id}
                      ref={(el) => {
                        tabRefs.current[index] = el
                      }}
                      id={`platform-tab-${feature.id}`}
                      type="button"
                      role="tab"
                      tabIndex={isActive ? 0 : -1}
                      aria-selected={isActive}
                      aria-controls={`platform-panel-${feature.id}`}
                      onClick={() => go(index)}
                      style={{ '--plat-accent': feature.accent }}
                      className={`plat-tab relative z-10 inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-4 py-3 text-[11px] font-bold uppercase tracking-[0.06em] transition-colors duration-300 ${
                        isActive ? 'text-white' : 'text-[#5f6f6f] hover:text-[#052424]'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className="h-1.5 w-1.5 shrink-0 rounded-full transition duration-300"
                        style={{
                          backgroundColor: feature.accent,
                          boxShadow: isActive ? `0 0 0 3px ${feature.accentSoft}, 0 0 10px ${feature.accent}` : 'none',
                          opacity: isActive ? 1 : 0.55,
                        }}
                      />
                      {feature.tab}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="hidden items-center gap-2 sm:flex">
              <NavArrow direction="left" accent={FEATURES[active].accent} disabled={active === 0} onClick={() => go(active - 1)} />
              <NavArrow direction="right" accent={FEATURES[active].accent} disabled={active === FEATURES.length - 1} onClick={() => go(active + 1)} />
            </div>
          </div>

          <ul className="m-0 flex list-none flex-col gap-3 p-0 [perspective:1500px] lg:flex-row lg:items-stretch">
            {FEATURES.map((feature, index) => {
              const expanded = index === active
              const showEdgeTab = index < FEATURES.length - 1
              const number = String(index + 1).padStart(2, '0')

              if (expanded) {
                return (
                  <li
                    key={feature.id}
                    id={`platform-panel-${feature.id}`}
                    role="tabpanel"
                    aria-labelledby={`platform-tab-${feature.id}`}
                    style={{ '--plat-delay': `${300 + index * 90}ms` }}
                    className="plat-card-enter platform-card-item relative min-h-[400px] transition-[flex] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] sm:min-h-[460px] lg:min-h-[540px] lg:min-w-0 lg:flex-[2.05]"
                  >
                    {showEdgeTab ? <PlatformEdgeTab /> : null}
                    <div
                      ref={tiltRef}
                      onPointerMove={handleTiltMove}
                      onPointerLeave={handleTiltLeave}
                      className="h-full will-change-transform [transform-style:preserve-3d]"
                    >
                      <article
                        key={`expanded-${feature.id}`}
                        style={{ boxShadow: `0 34px 80px -20px ${feature.accentSoft}, 0 30px 70px -18px rgba(5,36,36,0.45)` }}
                        className="relative flex h-full min-h-[400px] overflow-hidden rounded-[24px] ring-1 ring-black/10 sm:min-h-[460px] lg:min-h-[540px]"
                      >
                        <div aria-hidden="true" className="absolute inset-0 overflow-hidden bg-[#052424]">
                          <div
                            className="plat-layer absolute -inset-5"
                            style={{ '--plat-depth': -8 }}
                          >
                            <img
                              key={feature.id}
                              src={feature.image}
                              srcSet={`${feature.image.replace('/m/1200x0/','/m/640x0/')} 640w, ${feature.image} 1200w`}
                              sizes="(min-width:1024px) 700px, 100vw"
                              width={1200}
                              height={800}
                              alt=""
                              className="plat-img-in h-full w-full object-cover"
                              loading="lazy"
                              decoding="async"
                              draggable={false}
                            />
                          </div>
                          {/* Cinematic duotone: module colour washes the image, vignette deepens edges */}
                          <div
                            className="absolute inset-0 mix-blend-multiply"
                            style={{ background: `linear-gradient(155deg, ${feature.accent}55 0%, transparent 46%, ${feature.accentDeep}66 100%)` }}
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/88 via-black/40 to-black/10" />
                          <div className="plat-vignette absolute inset-0" />
                          <div
                            className="plat-orb absolute -right-16 -top-16 h-56 w-56 rounded-full blur-3xl"
                            style={{ backgroundColor: `${feature.accent}40` }}
                          />
                          <div className="plat-sheen pointer-events-none absolute inset-y-0 w-1/4 bg-gradient-to-r from-transparent via-white/10 to-transparent" />
                          <div
                            ref={glareRef}
                            className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-500"
                          />
                        </div>

                        <div
                          key={`content-${feature.id}`}
                          className="plat-content-in relative z-10 flex h-full w-full flex-col p-6 text-white sm:p-8 lg:p-10"
                        >
                          <div
                            className="plat-layer flex items-center gap-3"
                            style={{ '--plat-depth': 14 }}
                          >
                            <span
                              className="grid h-10 w-10 shrink-0 place-items-center rounded-full font-head text-[13px] font-semibold text-white shadow-lg ring-1 ring-white/30"
                              style={{ background: `linear-gradient(145deg, ${feature.accent}, ${feature.accentDeep})` }}
                            >
                              {number}
                            </span>
                            <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/85">
                              {feature.tab}
                            </span>
                            <span className="plat-chip ml-auto hidden items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-white backdrop-blur-md sm:inline-flex">
                              <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: feature.accent }} />
                              {feature.chip}
                            </span>
                          </div>

                          <div
                            className="plat-layer mt-auto pt-24"
                            style={{ '--plat-depth': 9 }}
                          >
                           <div className="rounded-[18px] border border-white/15 bg-black/25 p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] backdrop-blur-md sm:p-6">
                            <span
                              aria-hidden="true"
                              className="mb-4 block h-[3px] w-12 rounded-full"
                              style={{ background: `linear-gradient(90deg, ${feature.accent}, transparent)` }}
                            />
                            <h3 className="max-w-[16ch] font-head text-[clamp(30px,3.6vw,44px)] font-semibold leading-[1.08] tracking-[-0.025em]">
                              {feature.title}
                            </h3>
                            <p className="mt-3 max-w-[46ch] text-[14px] leading-[1.65] text-white/92 sm:text-[15px]">
                              {feature.description}
                            </p>
                            <ul className="mt-4 flex flex-wrap gap-2" aria-label={`${feature.tab} highlights`}>
                              {feature.keywords.map((kw) => (
                                <li
                                  key={kw}
                                  className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-semibold tracking-[0.04em] text-white backdrop-blur-sm"
                                >
                                  <span aria-hidden="true" className="h-1 w-1 rounded-full" style={{ backgroundColor: feature.accent }} />
                                  {kw}
                                </li>
                              ))}
                            </ul>
                            <div className="mt-6 flex items-center justify-between gap-4 border-t border-white/15 pt-5">
                              <span aria-hidden="true" className="font-head text-[13px] font-medium tracking-[0.18em] text-white/60">
                                {number} / {String(FEATURES.length).padStart(2, '0')}
                              </span>
                              <a
                                href={feature.href}
                                aria-label={`More about ${feature.tab.toLowerCase()}`}
                                style={{ '--plat-accent': feature.accent }}
                                className="plat-more group inline-flex items-center gap-2 rounded-full bg-white px-5 py-3 text-[11px] font-bold uppercase tracking-[0.1em] text-[#052424] shadow-[0_10px_24px_rgba(0,0,0,0.25)] transition duration-300 hover:-translate-y-0.5 hover:text-white"
                              >
                                More
                                <span aria-hidden="true" className="transition-transform duration-300 group-hover:translate-x-1">
                                  →
                                </span>
                              </a>
                            </div>
                           </div>
                          </div>
                        </div>
                      </article>
                    </div>
                  </li>
                )
              }

              return (
                <li
                  key={feature.id}
                  style={{ '--plat-delay': `${300 + index * 90}ms` }}
                  className="plat-card-enter platform-card-item relative transition-[flex] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] lg:min-h-[540px] lg:min-w-0 lg:flex-[0.68]"
                >
                  {showEdgeTab ? <PlatformEdgeTab /> : null}
                  <button
                    type="button"
                    onClick={() => go(index)}
                    aria-expanded="false"
                    aria-controls={`platform-panel-${feature.id}`}
                    aria-label={`Expand ${feature.tab}`}
                    className="plat-collapsed group relative z-10 flex min-h-[196px] w-full flex-col overflow-hidden rounded-[24px] p-5 text-left text-[#052424] ring-1 ring-black/[0.06] transition duration-500 hover:-translate-y-1.5 sm:min-h-[210px] lg:h-full lg:min-h-[540px] lg:p-6"
                    style={{
                      '--plat-accent': feature.accent,
                      background: `linear-gradient(165deg, ${feature.tintFrom} 0%, ${feature.tintTo} 100%)`,
                      boxShadow: `0 16px 38px -16px ${feature.accentSoft}, 0 10px 28px -14px rgba(5,36,36,0.28)`,
                    }}
                  >
                    <span aria-hidden="true" className="plat-card-dots pointer-events-none absolute inset-0" />
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -right-14 -top-14 h-36 w-36 rounded-full blur-2xl transition-opacity duration-500 group-hover:opacity-100"
                      style={{ backgroundColor: feature.accentSoft, opacity: 0.7 }}
                    />
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 top-0 h-[3px] origin-left scale-x-0 transition-transform duration-500 ease-out group-hover:scale-x-100"
                      style={{ background: `linear-gradient(90deg, ${feature.accent}, ${feature.accentDeep})` }}
                    />
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -bottom-7 -right-2 select-none font-head text-[120px] font-semibold leading-none"
                      style={{ color: feature.accent, opacity: 0.13 }}
                    >
                      {number}
                    </span>
                    <span className="relative flex items-center gap-3">
                      <span
                        className="grid h-10 w-10 shrink-0 place-items-center rounded-full font-head text-[12px] font-semibold text-white shadow-md ring-1 ring-white/40 transition duration-300 group-hover:scale-110"
                        style={{ background: `linear-gradient(145deg, ${feature.accent}, ${feature.accentDeep})` }}
                      >
                        {number}
                      </span>
                      <span
                        className="text-[11px] font-bold uppercase leading-snug tracking-[0.12em]"
                        style={{ color: feature.accentDeep }}
                      >
                        {feature.tab}
                      </span>
                      <span aria-hidden="true" className="ml-auto text-[17px] leading-none" style={{ color: feature.accent }}>
                        {feature.glyph}
                      </span>
                    </span>
                    <span className="relative mt-auto block pt-10 lg:pt-16">
                      <span className="block font-head text-[clamp(21px,2.1vw,27px)] font-semibold leading-[1.18] tracking-[-0.015em] text-[#052424]">
                        {feature.title}
                      </span>
                      <span className="mt-3 line-clamp-3 block text-[13.5px] leading-[1.62] text-[#43534f] lg:line-clamp-5">
                        {feature.description}
                      </span>
                      <span
                        className="mt-5 inline-flex items-center gap-2.5 text-[11px] font-bold uppercase tracking-[0.12em]"
                        style={{ color: feature.accentDeep }}
                      >
                        Expand
                        <span
                          aria-hidden="true"
                          className="plat-expand-plus grid h-7 w-7 place-items-center rounded-full border text-[15px] leading-none transition duration-500 group-hover:rotate-90 group-hover:text-white"
                          style={{ borderColor: feature.accent, color: feature.accentDeep }}
                        >
                          +
                        </span>
                      </span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>

          <div
            style={{ '--plat-delay': '680ms' }}
            className="plat-enter mt-6 flex items-center gap-4"
          >
            <span aria-hidden="true" className="font-head text-[13px] font-medium tracking-[0.18em] text-[#5f6f6f]">
              <span className="font-semibold transition-colors duration-500" style={{ color: FEATURES[active].accentDeep }}>
                {String(active + 1).padStart(2, '0')}
              </span>{' '}
              / {String(FEATURES.length).padStart(2, '0')}
            </span>
            <div className="flex flex-1 items-center gap-2" role="group" aria-label="Choose platform module">
              {FEATURES.map((feature, index) => (
                <button
                  key={feature.id}
                  type="button"
                  onClick={() => go(index)}
                  aria-label={`Show ${feature.tab}`}
                  aria-current={index === active ? 'true' : undefined}
                  style={{ '--plat-accent': feature.accent }}
                  className="plat-progress group relative h-6 flex-1 rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF4B2B]"
                >
                  <span className="absolute inset-x-0 top-1/2 h-[3px] -translate-y-1/2 overflow-hidden rounded-full bg-[#052424]/12 transition-all duration-200 group-hover:h-[5px] group-hover:bg-[#052424]/25 group-active:h-[5px]">
                    {index === active ? (
                      <span
                        key={`fill-${active}`}
                        className="plat-progress-fill block h-full w-full origin-left rounded-full"
                        style={{ background: `linear-gradient(90deg, ${feature.accent}, ${feature.accentDeep})` }}
                      />
                    ) : (
                      <span
                        className="block h-full w-full origin-left scale-x-0 rounded-full opacity-40 transition-transform duration-500 group-hover:scale-x-100"
                        style={{ backgroundColor: feature.accent }}
                      />
                    )}
                  </span>
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2 sm:hidden">
              <NavArrow direction="left" accent={FEATURES[active].accent} disabled={active === 0} onClick={() => go(active - 1)} />
              <NavArrow direction="right" accent={FEATURES[active].accent} disabled={active === FEATURES.length - 1} onClick={() => go(active + 1)} />
            </div>
          </div>
        </div>

        <style>{`
          /* ---- Round 11 style pass ---- */
          #platform ::selection { background: #FF4B2B; color: #fff; }
          .plat-grad-text {
            background: linear-gradient(92deg, #FF4B2B 0%, #E39A12 55%, #0E7C6B 115%);
            -webkit-background-clip: text;
            background-clip: text;
            color: transparent;
          }
          .plat-dotgrid {
            background-image: radial-gradient(rgba(5,36,36,0.09) 1px, transparent 1.4px);
            background-size: 26px 26px;
            -webkit-mask-image: radial-gradient(ellipse 75% 62% at 50% 42%, black 30%, transparent 78%);
            mask-image: radial-gradient(ellipse 75% 62% at 50% 42%, black 30%, transparent 78%);
          }
          .plat-card-dots {
            background-image: radial-gradient(rgba(5,36,36,0.07) 1px, transparent 1.3px);
            background-size: 18px 18px;
            -webkit-mask-image: linear-gradient(200deg, black 0%, transparent 55%);
            mask-image: linear-gradient(200deg, black 0%, transparent 55%);
          }
          .plat-vignette {
            background: radial-gradient(ellipse 90% 80% at 50% 42%, transparent 55%, rgba(0,0,0,0.38) 100%);
          }
          .plat-tab:focus-visible, .plat-arrow:focus-visible,
          .plat-progress:focus-visible, .plat-collapsed:focus-visible,
          .plat-more:focus-visible {
            outline: 2px solid var(--plat-accent, #FF4B2B);
            outline-offset: 2px;
          }
          .plat-arrow:enabled:hover { color: var(--plat-accent, #FF4B2B); }
          .plat-more:hover { background-color: var(--plat-accent, #FF4B2B); }
          .plat-collapsed:hover {
            box-shadow: 0 28px 54px -18px color-mix(in srgb, var(--plat-accent) 45%, transparent), 0 18px 36px -16px rgba(5,36,36,0.35);
          }
          .plat-collapsed:hover .plat-expand-plus { background-color: var(--plat-accent); }

          /* ---- Sliding tab indicator ---- */
          .plat-tab-indicator {
            transition: transform 0.55s cubic-bezier(0.22, 1, 0.36, 1), width 0.55s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.3s ease;
          }

          /* ---- Entrance choreography (only when JS armed it) ---- */
          .plat-anim-ready:not(.plat-inview) .plat-enter,
          .plat-anim-ready:not(.plat-inview) .plat-card-enter {
            opacity: 0;
          }
          .plat-anim-ready.plat-inview .plat-enter {
            animation: plat-rise 0.9s cubic-bezier(0.22, 1, 0.36, 1) both;
            animation-delay: var(--plat-delay, 0ms);
          }
          .plat-anim-ready.plat-inview .plat-card-enter {
            animation: plat-card-in 1s cubic-bezier(0.22, 1, 0.36, 1) both;
            animation-delay: var(--plat-delay, 0ms);
          }
          @keyframes plat-rise {
            from { opacity: 0; transform: translateY(24px); }
            to { opacity: 1; transform: translateY(0); }
          }
          @keyframes plat-card-in {
            from { opacity: 0; transform: translateY(36px) rotateY(6deg) scale(0.98); }
            to { opacity: 1; transform: translateY(0) rotateY(0deg) scale(1); }
          }

          /* ---- Expanded card content crossfade on switch ---- */
          .plat-content-in > * {
            /* backwards (not both) so parallax transform applies after entrance */
            animation: plat-fade-up 0.7s cubic-bezier(0.22, 1, 0.36, 1) backwards;
          }
          .plat-content-in > *:nth-child(2) { animation-delay: 110ms; }
          @keyframes plat-fade-up {
            from { opacity: 0; transform: translateY(18px); }
            to { opacity: 1; transform: translateY(0); }
          }
          .plat-img-in {
            animation: plat-img-settle 1.3s cubic-bezier(0.22, 1, 0.36, 1) both;
          }
          @keyframes plat-img-settle {
            from { opacity: 0.4; transform: scale(1.1); }
            to { opacity: 1; transform: scale(1.02); }
          }

          /* ---- Parallax depth layers (driven by --plat-px / --plat-py) ---- */
          .plat-layer {
            transform: translate3d(calc(var(--plat-px, 0) * var(--plat-depth, 0) * 1px), calc(var(--plat-py, 0) * var(--plat-depth, 0) * 0.7px), 0);
          }
          /* Content entrance animation must win over parallax on the same node */
          .plat-content-in > .plat-layer { animation-name: plat-fade-up; }

          /* ---- Ambient motion ---- */
          @keyframes plat-chip-float {
            0%, 100% { margin-top: 0; }
            50% { margin-top: -6px; }
          }
          .plat-chip { animation: plat-chip-float 4.8s ease-in-out infinite; }
          @keyframes plat-orb-drift {
            0%, 100% { transform: translate(0, 0) scale(1); }
            50% { transform: translate(-24px, 16px) scale(1.12); }
          }
          .plat-orb { animation: plat-orb-drift 11s ease-in-out infinite; }
          .plat-orb-slow { animation-duration: 15s; animation-direction: reverse; }
          @keyframes plat-sheen-sweep {
            0% { transform: translateX(-180%) skewX(-14deg); }
            55%, 100% { transform: translateX(520%) skewX(-14deg); }
          }
          .plat-sheen { animation: plat-sheen-sweep 7.5s ease-in-out infinite; }
          @keyframes plat-progress-grow {
            from { transform: scaleX(0); }
            to { transform: scaleX(1); }
          }
          .plat-progress-fill { animation: plat-progress-grow 0.65s cubic-bezier(0.22, 1, 0.36, 1) both; }

          /* Pause ambient loops until the section is on screen */
          .plat-anim-ready:not(.plat-inview) .plat-chip,
          .plat-anim-ready:not(.plat-inview) .plat-orb,
          .plat-anim-ready:not(.plat-inview) .plat-sheen {
            animation-play-state: paused;
          }

          @media (prefers-reduced-motion: reduce) {
            .plat-enter, .plat-card-enter, .plat-content-in > *, .plat-img-in,
            .plat-chip, .plat-orb, .plat-sheen, .plat-progress-fill {
              animation: none !important;
            }
            .plat-tab-indicator { transition: none !important; }
            .plat-layer { transform: none !important; }
            .platform-card-item { transition: none !important; }
          }
        `}</style>
      </section>
    </>
  )
}
