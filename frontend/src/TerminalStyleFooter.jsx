import { useEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { Link, useLocation } from 'react-router-dom'
import { AtondaWordmark, BRAND } from './atondaBrand'

gsap.registerPlugin(ScrollTrigger)

/* Anchors exist only on landing; route home first from other pages. */
function FooterAnchor({ href, className, children }) {
  const { pathname } = useLocation()
  const onLanding = pathname === '/' || pathname === '/fleet'
  if (href.startsWith('#') && !onLanding) {
    return <Link to={`/${href}`} className={className}>{children}</Link>
  }
  return <a href={href} className={className}>{children}</a>
}

const TECH_LINKS = [
  { label: 'Homepage', href: '/' },
  { label: 'Fleet Operating System', href: '#platform' },
  { label: 'AI Dispatch & Tracking', href: '#yos-intro' },
  { label: 'Fleet Cost Calculator', href: '#calculator' },
]

const COMPANY_LINKS = [
  { label: 'About', href: '#yos-intro' },
  { label: 'Resources', href: '#faqs' },
  { label: 'Contact', href: '/contact' },
]

/* Social profile URLs don't exist yet — icons removed rather than linking to homepage. Re-add SOCIALS with real URLs when available. */

const FOOTER_BG = '#052623'
/** Terminal Industries top edge: high shoulders, recessed center cradle */
function FooterNotchEdge() {
  return (
    <svg
      className="block w-full"
      viewBox="0 0 1521 31"
      preserveAspectRatio="none"
      aria-hidden="true"
      style={{ height: 'clamp(28px, 4vw, 48px)', marginBottom: '-1px' }}
    >
      <path
        fill={FOOTER_BG}
        d="M0,0 L215.84,0 A65.13,65.13 0 0 1 239.6,4.52 L292.75,25.48 A64.74,64.74 0 0 0 316.51,30 L1204.49,30 A64.74,64.74 0 0 0 1228.25,25.48 L1281.4,4.52 A65.13,65.13 0 0 1 1305.16,0 L1521,0 L1521,31 L0,31 Z"
      />
    </svg>
  )
}

function CircuitBackground() {
  const svgRef = useRef(null)

  const traces = [
    {
      id: 'c1',
      d: 'M 608.4,0 L 608.4,114.7 A 50,50 0 0 1 558.4,164.7 L 430.25,164.7 L 202.1,164.7 A 50,50 0 0 0 152.1,214.7 L 152.1,528.9 A 25.52,25.52 0 0 1 106.36,544.46 L 0,406.26',
      travel: -2.2,
    },
    {
      id: 'c2',
      d: 'M 912.6,0 L 912.6,202.54 A 50,50 0 0 0 962.6,252.54 L 1318.9,252.54 A 50,50 0 0 1 1368.9,302.54 L 1368.9,444.1 A 50,50 0 0 0 1418.9,494.1 L 1521,494.1',
      travel: -1.8,
    },
    {
      id: 'c3',
      d: 'M 1521,878.4 L 1382.47,728.39 A 45.69,45.69 0 0 0 1348.9,713.7 L 1038.65,713.7 A 50,50 0 0 0 988.65,763.7 L 988.65,1098',
      travel: -2.4,
    },
    {
      id: 'c4',
      d: 'M 0,713.7 L 336.3,713.7 A 58.06,58.06 0 0 1 381.82,807.79 L 152.1,1098',
      travel: -1.6,
    },
  ]

  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return undefined
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined

    const trigger = svg.closest('[data-footer-scroll]') || svg
    const flows = svg.querySelectorAll('.circuit-flow')

    const ctx = gsap.context(() => {
      flows.forEach((el) => {
        const travel = Number(el.getAttribute('data-travel') || -2)
        gsap.fromTo(
          el,
          { attr: { 'stroke-dashoffset': 0 } },
          {
            attr: { 'stroke-dashoffset': travel },
            ease: 'none',
            scrollTrigger: {
              trigger,
              start: 'top bottom',
              end: 'bottom top',
              scrub: 0.65,
            },
          },
        )
      })

      gsap.to(svg.querySelectorAll('.circuit-node'), {
        opacity: 0.7,
        ease: 'none',
        scrollTrigger: {
          trigger,
          start: 'top 80%',
          end: 'center center',
          scrub: 0.5,
        },
      })
    }, svg)

    return () => ctx.revert()
  }, [])

  return (
    <svg
      ref={svgRef}
      className="pointer-events-none absolute inset-0 h-full w-full"
      viewBox="0 0 1521 1098"
      fill="none"
      aria-hidden="true"
      preserveAspectRatio="xMidYMid slice"
    >
      <defs>
        <filter id="circuit-glow" x="-60%" y="-60%" width="220%" height="220%" colorInterpolationFilters="sRGB">
          <feGaussianBlur in="SourceGraphic" stdDeviation="3" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <filter id="circuit-soft" x="-100%" y="-100%" width="300%" height="300%" colorInterpolationFilters="sRGB">
          <feGaussianBlur in="SourceGraphic" stdDeviation="12" />
        </filter>
      </defs>

      {traces.map((trace) => (
        <g key={trace.id}>
          <path d={trace.d} stroke="#A2A2A2" strokeOpacity="0.16" strokeWidth="1" pathLength="1" />

          <path
            className="circuit-flow circuit-flow--bloom"
            d={trace.d}
            stroke="#FFFFFF"
            strokeWidth="16"
            strokeLinecap="round"
            pathLength="1"
            strokeDasharray="0.1 0.9"
            strokeDashoffset="0"
            data-travel={trace.travel}
            filter="url(#circuit-soft)"
          />

          <path
            className="circuit-flow circuit-flow--head"
            d={trace.d}
            stroke="#FFFFFF"
            strokeWidth="1.5"
            strokeLinecap="round"
            pathLength="1"
            strokeDasharray="0.045 0.955"
            strokeDashoffset="0"
            data-travel={trace.travel}
            filter="url(#circuit-glow)"
          />
        </g>
      ))}

      <rect className="circuit-node" x="933" y="248" width="7" height="7" rx="1" fill="#FFFFFF" opacity="0.25" />
      <rect className="circuit-node" x="188" y="709" width="7" height="7" rx="1" fill="#FFFFFF" opacity="0.25" />
      <rect className="circuit-node" x="984" y="759" width="7" height="7" rx="1" fill="#FFFFFF" opacity="0.25" />
    </svg>
  )
}

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/* Entrance reveal: once, on scroll into view, with a safety fallback. */
function useInView(ref) {
  const [inView, setInView] = useState(
    () => prefersReducedMotion() || typeof IntersectionObserver === 'undefined',
  )
  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') {
      setInView(true)
      return undefined
    }
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) setInView(true)
        })
      },
      { threshold: 0.08, rootMargin: '0px 0px -4% 0px' },
    )
    observer.observe(el)
    const fallback = window.setTimeout(() => setInView(true), 3000)
    return () => {
      observer.disconnect()
      window.clearTimeout(fallback)
    }
  }, [ref])
  return inView
}

function FooterHeading({ children }) {
  return (
    <p className="mb-5 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-white/60">
      <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-gradient-to-br from-[#FF4B2B] to-[#E39A12] shadow-[0_0_10px_rgba(255,75,43,0.7)]" />
      {children}
      <span aria-hidden="true" className="h-px flex-1 bg-gradient-to-r from-white/15 to-transparent" />
    </p>
  )
}

const LINK_CLASS =
  'group/link relative inline-flex items-center gap-1.5 py-2 text-[14px] text-white/75 transition-all duration-300 hover:translate-x-1 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FF4B2B]'

function FooterLinkLabel({ label }) {
  return (
    <>
      <span className="relative">
        {label}
        <span
          aria-hidden="true"
          className="absolute -bottom-0.5 left-0 h-[2px] w-full origin-left scale-x-0 rounded-full bg-gradient-to-r from-[#FF4B2B] to-[#E39A12] transition-transform duration-300 group-hover/link:scale-x-100"
        />
      </span>
      <span aria-hidden="true" className="text-[#FF4B2B] opacity-0 transition-all duration-300 group-hover/link:translate-x-0.5 group-hover/link:opacity-100">
        →
      </span>
    </>
  )
}

/* Keyword chips: existing site copy (safety / efficiency / maintenance /
   compliance), coloured with the Platform module palette. */
const CTA_CHIPS = [
  { label: 'Safety', glyph: '⬢', color: '#E39A12', pos: 'left-8 top-10', delay: '0s' },
  { label: 'Efficiency', glyph: '➤', color: '#2FBF9B', pos: 'bottom-12 left-10', delay: '-2.4s' },
  { label: 'Maintenance', glyph: '⬣', color: '#3E9DB8', pos: 'right-8 top-10', delay: '-4.1s' },
  { label: 'Compliance', glyph: '◎', color: '#FF7A5C', pos: 'bottom-12 right-10', delay: '-1.2s' },
]

const HEADING_WORDS = ['The', 'fleet', 'of', 'the', 'future']

export default function TerminalStyleFooter() {
  const footerRef = useRef(null)
  const panelRef = useRef(null)
  const magnetRef = useRef(null)
  const watermarkRef = useRef(null)
  const ringRef = useRef(null)
  const inView = useInView(footerRef)

  const rise = (delay = 0, base = '') => ({
    className: `${base} transition-all duration-700 ease-out ${
      inView ? 'translate-y-0 opacity-100' : 'translate-y-8 opacity-0'
    }`,
    style: { transitionDelay: inView ? `${delay}ms` : '0ms' },
  })

  /* CTA panel pointer tilt + glare + parallax layers (fine pointers only). */
  useEffect(() => {
    const panel = panelRef.current
    if (!panel || prefersReducedMotion()) return undefined
    if (!window.matchMedia('(pointer: fine)').matches) return undefined
    let raf = 0
    let tx = 0
    let ty = 0
    let cx = 0
    let cy = 0
    let hovering = false
    const loop = () => {
      cx += (tx - cx) * 0.08
      cy += (ty - cy) * 0.08
      panel.style.transform = `rotateY(${(cx * 3.4).toFixed(3)}deg) rotateX(${(-cy * 2.8).toFixed(3)}deg)`
      panel.style.setProperty('--foot-px', cx.toFixed(3))
      panel.style.setProperty('--foot-py', cy.toFixed(3))
      if (hovering || Math.abs(tx - cx) > 0.001 || Math.abs(ty - cy) > 0.001) {
        raf = window.requestAnimationFrame(loop)
      } else {
        raf = 0
      }
    }
    const start = () => {
      if (!raf) raf = window.requestAnimationFrame(loop)
    }
    const onMove = (event) => {
      const rect = panel.getBoundingClientRect()
      tx = ((event.clientX - rect.left) / rect.width) * 2 - 1
      ty = ((event.clientY - rect.top) / rect.height) * 2 - 1
      panel.style.setProperty('--foot-gx', `${(((event.clientX - rect.left) / rect.width) * 100).toFixed(1)}%`)
      panel.style.setProperty('--foot-gy', `${(((event.clientY - rect.top) / rect.height) * 100).toFixed(1)}%`)
      panel.style.setProperty('--foot-glare', '1')
      hovering = true
      start()
    }
    const onLeave = () => {
      tx = 0
      ty = 0
      hovering = false
      panel.style.setProperty('--foot-glare', '0')
      start()
    }
    panel.addEventListener('pointermove', onMove)
    panel.addEventListener('pointerleave', onLeave)
    return () => {
      panel.removeEventListener('pointermove', onMove)
      panel.removeEventListener('pointerleave', onLeave)
      if (raf) window.cancelAnimationFrame(raf)
    }
  }, [])

  /* Watermark scroll parallax + back-to-top progress ring (rAF-throttled,
     direct style writes so scrolling never re-renders the footer). */
  useEffect(() => {
    if (prefersReducedMotion()) return undefined
    let raf = 0
    const update = () => {
      raf = 0
      const footer = footerRef.current
      const mark = watermarkRef.current
      if (footer && mark) {
        const rect = footer.getBoundingClientRect()
        const shift = Math.max(-26, Math.min(26, rect.top * -0.045))
        mark.style.transform = `translate3d(0, ${shift.toFixed(1)}px, 0)`
      }
      const ring = ringRef.current
      if (ring) {
        const max = document.documentElement.scrollHeight - window.innerHeight
        const progress = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0
        ring.style.strokeDashoffset = `${(94.25 * (1 - progress)).toFixed(2)}`
      }
    }
    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      if (raf) window.cancelAnimationFrame(raf)
    }
  }, [])

  const backToTop = () => {
    window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
  }

  /* Magnetic pull on the primary CTA (fine pointers only). */
  const magnetMove = (event) => {
    const el = magnetRef.current
    if (!el || prefersReducedMotion()) return
    if (!window.matchMedia('(pointer: fine)').matches) return
    const rect = el.getBoundingClientRect()
    const dx = event.clientX - (rect.left + rect.width / 2)
    const dy = event.clientY - (rect.top + rect.height / 2)
    el.style.transform = `translate3d(${(dx * 0.16).toFixed(1)}px, ${(dy * 0.28 - 2).toFixed(1)}px, 0)`
  }
  const magnetLeave = () => {
    const el = magnetRef.current
    if (el) el.style.transform = ''
  }

  const layer = (depth) => ({
    transform: `translate3d(calc(var(--foot-px, 0) * ${depth}px), calc(var(--foot-py, 0) * ${depth}px), 0)`,
  })

  return (
    <div className="relative z-10 isolate bg-[#faf7f0]" data-footer-scroll>
      <FooterNotchEdge />

      <footer
        ref={footerRef}
        className="relative overflow-hidden px-5 text-white sm:px-6 lg:px-10"
        style={{
          backgroundColor: FOOTER_BG,
          backgroundImage:
            'linear-gradient(180deg, #07332f 0%, #052623 34%, #041d1b 68%, #031413 100%)',
        }}
      >
        {/* Texture + ambient glows above the circuit traces */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 [background-image:radial-gradient(rgba(255,255,255,0.07)_1px,transparent_1px)] [background-size:26px_26px] [mask-image:radial-gradient(ellipse_80%_55%_at_50%_0%,black,transparent)]"
        />
        <div aria-hidden="true" className="footer-orb pointer-events-none absolute -top-28 left-1/2 h-80 w-[38rem] -translate-x-1/2 rounded-full bg-[#FF4B2B]/[0.13] blur-3xl" />
        <div aria-hidden="true" className="footer-orb2 pointer-events-none absolute -bottom-36 -left-24 h-80 w-80 rounded-full bg-[#0E7C6B]/20 blur-3xl [animation-delay:-5s]" />
        <div aria-hidden="true" className="footer-orb2 pointer-events-none absolute -right-24 top-1/3 h-64 w-64 rounded-full bg-[#E39A12]/[0.08] blur-3xl [animation-delay:-8s]" />
        <div aria-hidden="true" className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-transparent via-[#FF4B2B]/70 to-transparent" />

        <div className="relative mx-auto max-w-[1280px] pb-10 pt-12 sm:pt-14 lg:pt-16">
          <CircuitBackground />

          {/* CTA band — inset premium panel */}
          <div
            className="relative z-10 [perspective:1200px]"
            style={{
              opacity: inView ? 1 : 0,
              transform: inView ? 'rotateX(0deg) translateY(0)' : 'rotateX(7deg) translateY(36px)',
              transformOrigin: '50% 100%',
              transition: 'opacity 900ms ease-out, transform 900ms cubic-bezier(0.22,1,0.36,1)',
            }}
          >
            <div
              ref={panelRef}
              className="relative rounded-[30px] bg-gradient-to-br from-[#FF4B2B]/70 via-white/15 to-[#0E7C6B]/60 p-px shadow-[0_40px_90px_rgba(0,0,0,0.45),0_0_70px_rgba(255,75,43,0.14)] will-change-transform"
            >
              <div className="relative overflow-hidden rounded-[29px] bg-[linear-gradient(160deg,#0a3d38_0%,#052623_52%,#031816_100%)] px-6 py-14 text-center sm:px-10 sm:py-16 lg:py-20">
                {/* Panel layers */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 [background-image:radial-gradient(rgba(255,255,255,0.09)_1px,transparent_1px)] [background-size:24px_24px] [mask-image:radial-gradient(ellipse_75%_80%_at_50%_45%,black,transparent)]"
                  style={layer(-7)}
                />
                <div aria-hidden="true" className="footer-orb2 pointer-events-none absolute -top-24 left-[12%] h-56 w-56 rounded-full bg-[#FF4B2B]/20 blur-3xl" style={layer(-13)} />
                <div aria-hidden="true" className="footer-orb2 pointer-events-none absolute -bottom-28 right-[10%] h-60 w-60 rounded-full bg-[#0E7C6B]/25 blur-3xl [animation-delay:-6s]" style={layer(-11)} />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 transition-opacity duration-500"
                  style={{
                    opacity: 'var(--foot-glare, 0)',
                    background:
                      'radial-gradient(560px circle at var(--foot-gx, 50%) var(--foot-gy, 50%), rgba(255,255,255,0.1), transparent 46%)',
                  }}
                />
                {/* Animated dashed route line with a travelling node */}
                <svg
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-5 h-24 w-full opacity-70"
                  viewBox="0 0 1200 120"
                  fill="none"
                  preserveAspectRatio="none"
                  style={layer(-5)}
                >
                  <path
                    className="footer-route"
                    d="M-20 96 C 220 96, 300 30, 540 44 S 920 96, 1220 34"
                    stroke="rgba(255,255,255,0.28)"
                    strokeWidth="1.6"
                    strokeDasharray="7 9"
                    strokeLinecap="round"
                  />
                  <circle className="footer-route-node" r="4.5" fill="#FF4B2B">
                    <animateMotion dur="10s" repeatCount="indefinite" path="M-20 96 C 220 96, 300 30, 540 44 S 920 96, 1220 34" />
                  </circle>
                  <circle cx="540" cy="44" r="3" fill="rgba(255,255,255,0.5)" />
                </svg>
                {/* Sheen sweep on entrance */}
                <div aria-hidden="true" className={`footer-panel-sheen pointer-events-none absolute inset-y-0 w-1/3 -skew-x-12 bg-white/[0.07] blur-xl ${inView ? 'footer-panel-sheen--run' : ''}`} />

                {/* Floating keyword chips */}
                {CTA_CHIPS.map((chip) => (
                  <div
                    key={chip.label}
                    aria-hidden="true"
                    className={`pointer-events-none absolute z-10 hidden xl:block ${chip.pos}`}
                    style={layer(15)}
                  >
                    <span
                      className="footer-chip inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.07] px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-white/85 shadow-[0_16px_36px_rgba(0,0,0,0.35)] backdrop-blur"
                      style={{ animationDelay: chip.delay }}
                    >
                      <span style={{ color: chip.color }}>{chip.glyph}</span>
                      {chip.label}
                    </span>
                  </div>
                ))}

                <div className="relative z-10 mx-auto max-w-4xl" style={layer(7)}>
                  <p className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-4 py-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-white/85 backdrop-blur">
                    <span className="footer-dot h-1.5 w-1.5 rounded-full bg-[#FF4B2B]" aria-hidden="true" />
                    Get started
                  </p>
                  <h2
                    aria-label="The fleet of the future starts today."
                    className="mt-7 text-balance font-head text-[clamp(38px,6.2vw,76px)] font-semibold leading-[1.04] tracking-[-0.025em] text-white"
                  >
                    <span aria-hidden="true">
                      {HEADING_WORDS.map((word, i) => (
                        <span
                          key={word + i}
                          className="inline-block transition-all duration-700 ease-out"
                          style={{
                            opacity: inView ? 1 : 0,
                            transform: inView ? 'translateY(0) rotateX(0deg)' : 'translateY(26px) rotateX(48deg)',
                            transitionDelay: inView ? `${180 + i * 90}ms` : '0ms',
                          }}
                        >
                          {word}
                          {'\u00A0'}
                        </span>
                      ))}
                      <span
                        className="relative inline-block transition-all duration-700 ease-out"
                        style={{
                          opacity: inView ? 1 : 0,
                          transform: inView ? 'translateY(0) rotateX(0deg)' : 'translateY(26px) rotateX(48deg)',
                          transitionDelay: inView ? '640ms' : '0ms',
                        }}
                      >
                        <span className="bg-gradient-to-r from-[#FF4B2B] via-[#E39A12] to-[#2FBF9B] bg-clip-text text-transparent">
                          starts today.
                        </span>
                        <span
                          className="absolute -bottom-1 left-0 h-[3px] w-full origin-left rounded-full bg-gradient-to-r from-[#FF4B2B] via-[#E39A12] to-[#2FBF9B] transition-transform duration-1000 ease-out"
                          style={{
                            transform: inView ? 'scaleX(1)' : 'scaleX(0)',
                            transitionDelay: inView ? '1050ms' : '0ms',
                          }}
                        />
                      </span>
                    </span>
                  </h2>
                  <div
                    className="mt-10 flex flex-col items-center justify-center gap-3.5 transition-all duration-700 ease-out sm:flex-row"
                    style={{
                      opacity: inView ? 1 : 0,
                      transform: inView ? 'translateY(0)' : 'translateY(22px)',
                      transitionDelay: inView ? '820ms' : '0ms',
                    }}
                  >
                    <Link
                      ref={magnetRef}
                      to="/contact"
                      onPointerMove={magnetMove}
                      onPointerLeave={magnetLeave}
                      className="group relative inline-flex items-center justify-center overflow-hidden rounded-xl bg-gradient-to-r from-[#FF4B2B] to-[#f43f1e] px-8 py-4 text-[12px] font-bold uppercase tracking-[0.1em] text-white shadow-[0_18px_42px_rgba(255,75,43,0.4)] transition-[box-shadow,transform] duration-200 ease-out hover:shadow-[0_26px_56px_rgba(255,75,43,0.55)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-[#FF4B2B]"
                    >
                      <span aria-hidden="true" className="footer-shine absolute inset-y-0 w-1/3 -skew-x-12 bg-white/25 blur-md" />
                      <span className="relative inline-flex items-center gap-2">
                        Take charge of your fleet
                        <span aria-hidden="true" className="transition-transform duration-300 group-hover:translate-x-1">→</span>
                      </span>
                    </Link>
                    <a
                      href={BRAND.phoneHref}
                      className="group inline-flex items-center justify-center gap-2.5 rounded-xl border border-white/25 bg-white/[0.04] py-3 pl-3 pr-8 text-[12px] font-bold uppercase tracking-[0.1em] text-white backdrop-blur transition duration-300 hover:-translate-y-0.5 hover:border-white/60 hover:bg-white/[0.08] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-white"
                    >
                      <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#FF4B2B]/40 bg-[#FF4B2B]/15 text-[#FF7A5C] transition duration-300 group-hover:shadow-[0_10px_24px_rgba(255,75,43,0.35)]">
                        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                          <path
                            d="M5 4h4l2 5-2.5 1.5a12 12 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"
                            strokeLinejoin="round"
                          />
                        </svg>
                      </span>
                      {BRAND.phone}
                    </a>
                  </div>
                  <p
                    className="mt-7 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-[12.5px] font-medium text-white/65 transition-all duration-700 ease-out"
                    style={{
                      opacity: inView ? 1 : 0,
                      transform: inView ? 'translateY(0)' : 'translateY(16px)',
                      transitionDelay: inView ? '960ms' : '0ms',
                    }}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <span aria-hidden="true" className="text-[#2FBF9B]">✓</span> Same day, your way
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span aria-hidden="true" className="text-[#2FBF9B]">✓</span> One connected platform
                    </span>
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Link columns */}
          <div className="relative z-10 mt-14 grid gap-12 lg:grid-cols-[1.1fr_1fr_1fr] lg:gap-10">
            <div aria-hidden="true" className="absolute inset-x-0 -top-7 h-px bg-gradient-to-r from-transparent via-white/25 to-transparent" />
            <div {...rise(160)}>
              <Link
                to="/"
                aria-label={`${BRAND.name} home`}
                onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                className="inline-block rounded-md transition duration-300 hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FF4B2B]"
              >
                <AtondaWordmark className="text-[30px]" textClass="text-white" />
              </Link>
              <div className="mt-8 flex items-start gap-4">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#FF4B2B]/40 bg-gradient-to-br from-[#FF4B2B]/25 to-[#E39A12]/10 font-head text-[12px] font-bold tracking-wide text-[#FF7A5C] shadow-[0_12px_28px_rgba(255,75,43,0.2),0_0_24px_rgba(255,75,43,0.18)]">
                  AF
                </div>
                <p className="text-[13px] leading-relaxed text-white/70">
                  AI-native cargo &amp; fleet
                  <br />
                  management platform
                  <br />
                  Built for modern trucking
                </p>
              </div>
            </div>

            <div {...rise(260, 'grid grid-cols-2 gap-8')}>
              <div>
                <FooterHeading>Technology</FooterHeading>
                <ul className="space-y-1">
                  {TECH_LINKS.map((link) => (
                    <li key={`${link.label}-${link.href}`}>
                      {link.href.startsWith('/') ? (
                        <Link to={link.href} className={LINK_CLASS}>
                          <FooterLinkLabel label={link.label} />
                        </Link>
                      ) : (
                        <FooterAnchor href={link.href} className={LINK_CLASS}>
                          <FooterLinkLabel label={link.label} />
                        </FooterAnchor>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <FooterHeading>Company</FooterHeading>
                <ul className="space-y-1">
                  {COMPANY_LINKS.map((link) => (
                    <li key={`${link.label}-${link.href}`}>
                      {link.href.startsWith('/') ? (
                        <Link to={link.href} className={LINK_CLASS}>
                          <FooterLinkLabel label={link.label} />
                        </Link>
                      ) : (
                        <FooterAnchor href={link.href} className={LINK_CLASS}>
                          <FooterLinkLabel label={link.label} />
                        </FooterAnchor>
                      )}
                    </li>
                  ))}
                  <li>
                    <Link to="/privacy-policy" className={LINK_CLASS}>
                      <FooterLinkLabel label="Privacy Policy" />
                    </Link>
                  </li>
                </ul>
              </div>
            </div>

            <div {...rise(360, 'flex flex-col justify-between gap-8')}>
              <div>
                <FooterHeading>Reach us</FooterHeading>
                <Link
                  to="/contact"
                  className="block text-[15px] font-medium text-white/90 transition duration-300 hover:translate-x-1 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FF4B2B]"
                >
                  Ready for your fleet of the future?
                </Link>
                <a
                  href={BRAND.phoneHref}
                  className="group mt-4 flex items-center gap-3 text-[15px] text-white transition duration-300 hover:translate-x-1 hover:text-[#FF7A5C] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FF4B2B]"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/[0.06] text-[#FF4B2B] backdrop-blur transition duration-300 group-hover:border-[#FF4B2B]/60 group-hover:shadow-[0_10px_24px_rgba(255,75,43,0.3)]">
                    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                      <path
                        d="M5 4h4l2 5-2.5 1.5a12 12 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </span>
                  {BRAND.phone}
                </a>
                <a
                  href={`mailto:${BRAND.email}`}
                  className="group mt-3 flex items-center gap-3 text-[14px] text-white/75 transition duration-300 hover:translate-x-1 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FF4B2B]"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/[0.06] text-[#FF4B2B] backdrop-blur transition duration-300 group-hover:border-[#FF4B2B]/60 group-hover:shadow-[0_10px_24px_rgba(255,75,43,0.3)]">
                    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                      <rect x="3" y="5" width="18" height="14" rx="2" />
                      <path d="m3 7 9 6 9-6" strokeLinejoin="round" />
                    </svg>
                  </span>
                  {BRAND.email}
                </a>
              </div>

              {/* Social links removed until real profile URLs exist (were placeholder links to homepage) */}
            </div>
          </div>

          {/* Giant watermark wordmark — gradient outline + scroll parallax */}
          <div aria-hidden="true" {...rise(440, 'pointer-events-none relative z-0 mt-10 select-none overflow-hidden')}>
            <p
              ref={watermarkRef}
              className="whitespace-nowrap bg-gradient-to-b from-white/[0.09] via-white/[0.045] to-transparent bg-clip-text text-center font-head text-[clamp(52px,11.5vw,168px)] font-bold leading-[0.85] tracking-[-0.04em] text-transparent will-change-transform [-webkit-text-stroke:1px_rgba(255,255,255,0.07)]"
            >
              {BRAND.name}
            </p>
            <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-[#031413] to-transparent" />
          </div>

          {/* Bottom bar */}
          <div
            {...rise(500, 'relative z-10 mt-2 flex flex-col gap-4 pt-6 text-[12px] text-white/60 sm:flex-row sm:items-center sm:justify-between')}
          >
            <div aria-hidden="true" className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/25 to-transparent" />
            <p>Copyright {BRAND.name} © {BRAND.year} All Rights Reserved</p>
            <div className="flex items-center gap-5">
              <Link
                to="/"
                className="py-2 transition duration-300 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FF4B2B]"
              >
                atondafleet.com
              </Link>
              <button
                type="button"
                onClick={backToTop}
                aria-label="Back to top"
                className="group flex items-center gap-2.5 rounded-full border border-white/15 bg-white/[0.06] py-1.5 pl-4 pr-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-white/80 backdrop-blur transition duration-300 hover:-translate-y-0.5 hover:border-[#FF4B2B]/70 hover:text-white hover:shadow-[0_14px_30px_rgba(255,75,43,0.3)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-[#FF4B2B]"
              >
                Top
                <span className="relative flex h-9 w-9 items-center justify-center">
                  <svg viewBox="0 0 36 36" className="absolute inset-0 h-full w-full -rotate-90" aria-hidden="true">
                    <circle cx="18" cy="18" r="15" fill="rgba(255,75,43,0.14)" stroke="rgba(255,255,255,0.16)" strokeWidth="2.5" />
                    <circle
                      ref={ringRef}
                      cx="18"
                      cy="18"
                      r="15"
                      fill="none"
                      stroke="url(#footer-ring-gradient)"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeDasharray="94.25"
                      strokeDashoffset="94.25"
                    />
                    <defs>
                      <linearGradient id="footer-ring-gradient" x1="0" y1="0" x2="36" y2="36">
                        <stop offset="0%" stopColor="#FF4B2B" />
                        <stop offset="100%" stopColor="#E39A12" />
                      </linearGradient>
                    </defs>
                  </svg>
                  <svg viewBox="0 0 24 24" className="relative h-3.5 w-3.5 text-white transition-transform duration-300 group-hover:-translate-y-0.5" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden="true">
                    <path d="M12 19V5m-7 7 7-7 7 7" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </span>
              </button>
            </div>
          </div>
        </div>

        <style>{`
          @keyframes footer-orb-drift {
            0%, 100% { transform: translate3d(-50%, 0, 0) scale(1); }
            50% { transform: translate3d(calc(-50% + 26px), 16px, 0) scale(1.08); }
          }
          .footer-orb { animation: footer-orb-drift 13s ease-in-out infinite; }
          @keyframes footer-orb2-drift {
            0%, 100% { transform: translate3d(0, 0, 0) scale(1); }
            50% { transform: translate3d(20px, -16px, 0) scale(1.08); }
          }
          .footer-orb2 { animation: footer-orb2-drift 12s ease-in-out infinite; }
          @keyframes footer-dot-pulse {
            0%, 100% { box-shadow: 0 0 0 0 rgba(255, 75, 43, 0.5); }
            50% { box-shadow: 0 0 0 5px rgba(255, 75, 43, 0); }
          }
          .footer-dot { animation: footer-dot-pulse 2.2s ease-in-out infinite; }
          @keyframes footer-shine-sweep {
            0% { left: -45%; }
            55%, 100% { left: 125%; }
          }
          .footer-shine { animation: footer-shine-sweep 3.4s ease-in-out infinite; }
          @keyframes footer-chip-float {
            0%, 100% { transform: translate3d(0, 0, 0); }
            50% { transform: translate3d(0, -9px, 0); }
          }
          .footer-chip { animation: footer-chip-float 5.5s ease-in-out infinite; }
          @keyframes footer-route-dash {
            to { stroke-dashoffset: -160; }
          }
          .footer-route { animation: footer-route-dash 9s linear infinite; }
          .footer-panel-sheen { left: -45%; opacity: 0; }
          .footer-panel-sheen--run { animation: footer-panel-sheen-run 1.6s ease-out 0.45s 1 both; }
          @keyframes footer-panel-sheen-run {
            0% { left: -45%; opacity: 0; }
            25% { opacity: 1; }
            100% { left: 125%; opacity: 0; }
          }
          @keyframes footer-circuit-pulse {
            0%, 100% { opacity: 0.55; }
            50% { opacity: 1; }
          }
          .circuit-flow--head { animation: footer-circuit-pulse 3.6s ease-in-out infinite; }
          .footer-social--linkedin:hover { border-color: rgba(10, 102, 194, 0.85); background: rgba(10, 102, 194, 0.22); box-shadow: 0 14px 30px rgba(10, 102, 194, 0.4); }
          .footer-social--x:hover { border-color: rgba(255, 255, 255, 0.85); background: rgba(255, 255, 255, 0.16); box-shadow: 0 14px 30px rgba(255, 255, 255, 0.22); }
          .footer-social--youtube:hover { border-color: rgba(255, 0, 0, 0.8); background: rgba(255, 0, 0, 0.18); box-shadow: 0 14px 30px rgba(255, 0, 0, 0.35); }
          @media (prefers-reduced-motion: reduce) {
            .footer-orb, .footer-orb2, .footer-dot, .footer-shine, .footer-chip,
            .footer-route, .footer-panel-sheen--run, .circuit-flow--head { animation: none !important; }
            .footer-route-node { display: none; }
          }
        `}</style>
      </footer>
    </div>
  )
}
