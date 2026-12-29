const LOGOS = [
  { name: 'DSV', src: 'https://a.storyblok.com/f/337048/1280x395/5d869ff961/dsv-b-w.svg', scale: 0.7 },
  { name: 'Lineage', src: 'https://a.storyblok.com/f/337048/170x44/9386c9fae8/lineage.svg', scale: 0.85 },
  { name: 'Goodyear', src: 'https://a.storyblok.com/f/337048/160x120/90aa0c203e/goodyear2.svg', scale: 1.15 },
  { name: 'Mile Hi', src: 'https://a.storyblok.com/f/337048/3105x2321/a78fb6a73e/mile-hi.png', scale: 0.85 },
  { name: 'Honda', src: 'https://a.storyblok.com/f/337048/3840x2160/a5610b2e1d/honda-logo-2000.png', scale: 0.85 },
  { name: 'NFI', src: 'https://a.storyblok.com/f/337048/161x62/44ea74f049/nfi.svg', scale: 0.85 },
  { name: 'Ryder', src: 'https://a.storyblok.com/f/337048/176x49/27affef2ea/ryder-green.svg', scale: 0.85 },
  { name: 'HP', src: 'https://a.storyblok.com/f/337048/2500x2500/6c9f6434ea/hp.svg', scale: 0.7 },
  { name: 'T.J. Maxx', src: 'https://a.storyblok.com/f/337048/1280x319/621d5efa86/tjx-b-w.svg', scale: 1 },
  { name: 'Prologis', src: 'https://a.storyblok.com/f/337048/249x47/15a7349d4e/prologis.svg', scale: 1 },
  { name: 'Vince', src: 'https://a.storyblok.com/f/337048/900x500/fe6a1384ae/vince-logo-vector.png', scale: 1 },
  { name: 'Stanley', src: 'https://a.storyblok.com/f/337048/1366x768/f672774b7b/untitled-design-2.svg', scale: 0.85 },
  { name: 'R&C', src: 'https://a.storyblok.com/f/337048/1366x768/3b2ae6c538/rac-b-w-website.svg', scale: 1.75 },
  { name: 'Marc Jacobs', src: 'https://a.storyblok.com/f/337048/1366x768/802a86b588/marc-jacobs2.svg', scale: 1 },
  { name: 'PODS', src: 'https://a.storyblok.com/f/337048/1280x302/92b80c4809/pods-b-w-1.svg', scale: 1 },
  { name: 'Foxconn', src: 'https://a.storyblok.com/f/337048/1280x142/4da4eb329e/foxconn-b-w.svg', scale: 1 },
  { name: 'Nine West', src: 'https://a.storyblok.com/f/337048/200x100/3cd9d313bd/nine-west-b-w-200-x-100-px-1.svg', scale: 0.85 },
  { name: 'Kirkland Signature', src: 'https://a.storyblok.com/f/337048/3840x1181/df7256d5e0/kirkland-b-w.svg', scale: 1 },
  { name: 'DB Schenker', src: 'https://a.storyblok.com/f/337048/869x147/26858fd378/db-schenker-2.svg', scale: 1 },
  { name: 'Kasper', src: 'https://a.storyblok.com/f/337048/225x225/fc77667383/kasper-logo.png', scale: 1 },
]

import { useEffect, useRef, useState } from 'react'

/* Per-cell accent identities, cycling the Platform palette
   (orange / amber / teal / blue-green) for hover tints and glows. */
const ACCENTS = [
  { soft: 'rgba(255,75,43,0.07)', glow: 'rgba(255,75,43,0.20)', dot: '#FF4B2B' },
  { soft: 'rgba(227,154,18,0.09)', glow: 'rgba(227,154,18,0.22)', dot: '#E39A12' },
  { soft: 'rgba(14,124,107,0.08)', glow: 'rgba(14,124,107,0.20)', dot: '#0E7C6B' },
  { soft: 'rgba(23,101,122,0.08)', glow: 'rgba(23,101,122,0.20)', dot: '#17657A' },
]

function Cross({ className, delay = '0s' }) {
  return (
    <div className={`pointer-events-none absolute z-20 ${className}`} aria-hidden="true">
      <div className="logo-grid-cross relative h-[11px] w-[11px]">
        <span
          className="logo-grid-cross__v absolute left-1/2 top-0 h-full w-px -translate-x-1/2 bg-[#052424]/30"
          style={{ animationDelay: delay }}
        />
        <span
          className="logo-grid-cross__h absolute left-0 top-1/2 h-px w-full -translate-y-1/2 bg-[#052424]/30"
          style={{ animationDelay: delay }}
        />
      </div>
    </div>
  )
}

function prefersReducedMotion() {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

export default function TerminalStyleLogoGrid() {
  const sectionRef = useRef(null)
  const panelRef = useRef(null)
  const [inView, setInView] = useState(false)
  const [visible, setVisible] = useState(false)
  const [settled, setSettled] = useState(false)

  /* Entrance choreography — defense in depth so content can NEVER stay
     hidden (round 18: same double-hide bug as FAQ — GSAP gsap.from() on
     [data-animate] writes inline opacity:0 that only a ScrollTrigger
     clears; header no longer uses data-animate). Reveal via ANY of:
     already-in-viewport check on mount, scroll check, IntersectionObserver
     (threshold 0 — tall sections may never reach a fractional threshold),
     or a 1.2s absolute fallback. Ambient loops only run on screen. */
  useEffect(() => {
    const el = sectionRef.current
    if (!el || typeof IntersectionObserver === 'undefined' || prefersReducedMotion()) {
      setInView(true)
      setVisible(true)
      return undefined
    }
    let done = false
    const reveal = () => {
      if (!done) {
        done = true
        setInView(true)
      }
    }
    const check = () => {
      const rect = el.getBoundingClientRect()
      setVisible(rect.top < window.innerHeight && rect.bottom > 0)
      if (rect.top < window.innerHeight * 0.92 && rect.bottom > 0) reveal()
    }
    check()
    const fallback = window.setTimeout(reveal, 1200)
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          setVisible(entry.isIntersecting)
          if (entry.isIntersecting) reveal()
        })
      },
      { threshold: 0, rootMargin: '0px 0px -10% 0px' },
    )
    observer.observe(el)
    window.addEventListener('scroll', check, { passive: true })
    return () => {
      window.clearTimeout(fallback)
      window.removeEventListener('scroll', check)
      observer.disconnect()
    }
  }, [])

  /* Drop entrance stagger delays once settled so hover is instant. */
  useEffect(() => {
    if (!inView) return undefined
    const timer = window.setTimeout(() => setSettled(true), 2000)
    return () => window.clearTimeout(timer)
  }, [inView])

  /* Subtle pointer tilt + glare on the panel (fine pointers only),
     lerped through rAF; parallax layers read --lw-px / --lw-py. */
  useEffect(() => {
    const panel = panelRef.current
    if (!panel || prefersReducedMotion()) return undefined
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return undefined

    let raf = 0
    let targetX = 0
    let targetY = 0
    let currentX = 0
    let currentY = 0

    const tick = () => {
      currentX += (targetX - currentX) * 0.08
      currentY += (targetY - currentY) * 0.08
      panel.style.setProperty('--lw-px', currentX.toFixed(4))
      panel.style.setProperty('--lw-py', currentY.toFixed(4))
      panel.style.transform =
        `perspective(1400px) rotateX(${(-currentY * 1.6).toFixed(3)}deg) ` +
        `rotateY(${(currentX * 1.6).toFixed(3)}deg)`
      if (Math.abs(targetX - currentX) > 0.001 || Math.abs(targetY - currentY) > 0.001) {
        raf = window.requestAnimationFrame(tick)
      } else {
        raf = 0
      }
    }
    const kick = () => {
      if (!raf) raf = window.requestAnimationFrame(tick)
    }
    const onMove = (event) => {
      const rect = panel.getBoundingClientRect()
      targetX = ((event.clientX - rect.left) / rect.width) * 2 - 1
      targetY = ((event.clientY - rect.top) / rect.height) * 2 - 1
      panel.style.setProperty('--lw-gx', `${(((event.clientX - rect.left) / rect.width) * 100).toFixed(2)}%`)
      panel.style.setProperty('--lw-gy', `${(((event.clientY - rect.top) / rect.height) * 100).toFixed(2)}%`)
      kick()
    }
    const onLeave = () => {
      targetX = 0
      targetY = 0
      kick()
    }

    panel.addEventListener('pointermove', onMove)
    panel.addEventListener('pointerleave', onLeave)
    return () => {
      panel.removeEventListener('pointermove', onMove)
      panel.removeEventListener('pointerleave', onLeave)
      if (raf) window.cancelAnimationFrame(raf)
    }
  }, [])

  return (
    <section
      id="logo-wall"
      ref={sectionRef}
      aria-labelledby="logo-wall-heading"
      className={`logo-wall relative z-10 isolate overflow-hidden bg-[#faf7f0] px-5 py-16 text-[#052424] sm:px-6 sm:py-20 lg:px-10 lg:py-24 ${
        inView ? 'logo-wall-inview' : ''
      } ${visible ? 'logo-wall-visible' : ''} ${settled ? 'logo-wall-settled' : ''}`}
    >
      {/* Backdrop: masked dot grid + soft drifting glows. Cream base matches
          the FAQ above and the footer notch shoulders below. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="logo-wall-dots absolute inset-0" />
        <div className="logo-wall-orb logo-wall-orb-a absolute -left-24 top-10 h-72 w-72 rounded-full bg-[#FF4B2B]/10 blur-3xl" />
        <div className="logo-wall-orb logo-wall-orb-b absolute -right-20 bottom-0 h-80 w-80 rounded-full bg-[#0E7C6B]/10 blur-3xl" />
        <div className="absolute left-1/2 top-24 h-56 w-[36rem] -translate-x-1/2 rounded-full bg-[#E39A12]/10 blur-3xl" />
      </div>

      <div className="relative mx-auto max-w-[1280px]">
        <div className="mx-auto max-w-[860px] text-center">
          <p className="logo-wall-rise inline-flex items-center gap-2.5 rounded-full border border-[#052424]/10 bg-white px-4 py-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#5f6f6f] shadow-[0_1px_2px_rgba(5,36,36,0.05)]">
            <span aria-hidden="true" className="logo-wall-pulse h-1.5 w-1.5 rounded-full bg-[#FF4B2B]" />
            Trusted by
          </p>
          <h2
            id="logo-wall-heading"
            className="logo-wall-rise mx-auto mt-5 max-w-[20ch] font-head text-[clamp(32px,5.2vw,56px)] font-semibold leading-[1.08] tracking-[-0.03em] text-[#052424]"
            style={{ transitionDelay: '90ms' }}
          >
            Powering the fleets behind the{' '}
            <span className="bg-gradient-to-r from-[#FF4B2B] via-[#E39A12] to-[#0E7C6B] bg-clip-text text-transparent">
              brands you trust
            </span>
          </h2>
          <p
            className="logo-wall-rise mt-5 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[13px] font-medium text-[#43534f] sm:text-sm"
            style={{ transitionDelay: '180ms' }}
          >
            <span>{LOGOS.length} brands</span>
            <span aria-hidden="true" className="flex items-center gap-1.5">
              {ACCENTS.map((accent) => (
                <span
                  key={accent.dot}
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: accent.dot }}
                />
              ))}
            </span>
            <span>One connected platform</span>
          </p>
        </div>

        {/* Premium logo panel: gradient border glow, tilt + glare,
            parallax dot grid / orbs, sheen sweep on entrance. */}
        <div className="logo-wall-panel-wrap relative mt-12 sm:mt-14 lg:mt-16">
          <div
            aria-hidden="true"
            className="absolute -inset-px rounded-[29px] bg-gradient-to-br from-[#FF4B2B]/50 via-white to-[#0E7C6B]/50"
          />
          <div
            ref={panelRef}
            className="logo-wall-panel relative overflow-hidden rounded-[28px] bg-white shadow-[0_2px_10px_rgba(5,36,36,0.05),0_32px_72px_-32px_rgba(5,36,36,0.35)] will-change-transform"
          >
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-10">
              <div className="logo-wall-panel-dots absolute inset-0" />
              <div className="logo-wall-orb logo-wall-orb-a absolute -right-16 -top-16 h-56 w-56 rounded-full bg-[#FF4B2B]/10 blur-3xl" />
              <div className="logo-wall-orb logo-wall-orb-b absolute -bottom-20 -left-16 h-56 w-56 rounded-full bg-[#0E7C6B]/10 blur-3xl" />
              <div className="logo-wall-glare absolute inset-0" />
              <div className="logo-wall-sheen absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/50 to-transparent" />
            </div>

            <Cross className="left-3 top-3" />
            <Cross className="right-3 top-3" delay="0.3s" />
            <Cross className="bottom-3 left-3" delay="0.6s" />
            <Cross className="bottom-3 right-3" delay="0.9s" />

            <ul className="relative grid list-none grid-cols-2 gap-px bg-[#052424]/[0.08] p-0 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
              {LOGOS.map((logo, index) => {
                const accent = ACCENTS[index % ACCENTS.length]
                return (
                  <li
                    key={logo.name}
                    className="logo-wall-cell group relative flex min-h-[104px] items-center justify-center overflow-hidden bg-white px-4 py-7 sm:min-h-[124px] sm:px-5 sm:py-9 lg:min-h-[144px]"
                    style={{
                      transitionDelay: `${220 + index * 45}ms`,
                      '--lw-cell-soft': accent.soft,
                      '--lw-cell-glow': accent.glow,
                      '--lw-logo-scale': logo.scale,
                    }}
                  >
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 top-0 h-[3px] origin-left scale-x-0 transition-transform duration-300 group-hover:scale-x-100"
                      style={{ backgroundColor: accent.dot }}
                    />
                    <span
                      aria-hidden="true"
                      className="logo-wall-cell-glow pointer-events-none absolute left-1/2 top-1/2 h-24 w-24 -translate-x-1/2 -translate-y-1/2 rounded-full opacity-0 blur-2xl transition-opacity duration-300 group-hover:opacity-100"
                    />
                    <img
                      src={logo.src.includes('a.storyblok.com') && !logo.src.includes('/m/') ? `${logo.src}/m/320x0/filters:format(webp):quality(85)` : logo.src}
                      width={320}
                      height={80}
                      alt={logo.name}
                      loading="lazy"
                      decoding="async"
                      className="logo-wall-logo relative h-8 w-auto max-w-[80%] object-contain opacity-55 grayscale transition duration-300 group-hover:opacity-100 group-hover:grayscale-0 sm:h-9 lg:h-10"
                    />
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 bottom-2.5 translate-y-1 text-center text-[10px] font-semibold uppercase tracking-[0.16em] text-[#5f6f6f] opacity-0 transition duration-300 group-hover:translate-y-0 group-hover:opacity-100"
                    >
                      {logo.name}
                    </span>
                  </li>
                )
              })}
            </ul>
          </div>
        </div>
      </div>

      <style>{`
        .logo-wall-dots {
          background-image: radial-gradient(rgba(5,36,36,0.09) 1px, transparent 1px);
          background-size: 26px 26px;
          -webkit-mask-image: radial-gradient(ellipse 75% 70% at 50% 40%, black 30%, transparent 78%);
          mask-image: radial-gradient(ellipse 75% 70% at 50% 40%, black 30%, transparent 78%);
        }
        .logo-wall-panel-dots {
          background-image: radial-gradient(rgba(5,36,36,0.07) 1px, transparent 1px);
          background-size: 22px 22px;
          transform: translate(calc(var(--lw-px, 0) * -7px), calc(var(--lw-py, 0) * -7px));
        }
        .logo-wall-glare {
          background: radial-gradient(560px circle at var(--lw-gx, 50%) var(--lw-gy, 50%), rgba(255,255,255,0.55), transparent 65%);
          opacity: 0;
          transition: opacity 0.35s ease;
        }
        .logo-wall-panel:hover .logo-wall-glare { opacity: 1; }
        .logo-wall-sheen {
          left: -40%;
          transform: skewX(-18deg);
          opacity: 0;
        }
        .logo-wall-inview .logo-wall-sheen {
          animation: logo-wall-sheen 1.4s ease 0.55s 1 both;
        }
        @keyframes logo-wall-sheen {
          0% { left: -40%; opacity: 0; }
          25% { opacity: 1; }
          100% { left: 115%; opacity: 0; }
        }
        .logo-wall-pulse { animation: logo-wall-pulse 2.2s ease-in-out infinite; }
        @keyframes logo-wall-pulse {
          0%, 100% { box-shadow: 0 0 0 0 rgba(255,75,43,0.45); }
          50% { box-shadow: 0 0 0 5px rgba(255,75,43,0); }
        }
        .logo-wall-orb { animation-play-state: paused; }
        .logo-wall-visible .logo-wall-orb { animation-play-state: running; }
        .logo-wall-orb-a { animation: logo-wall-drift-a 14s ease-in-out infinite alternate; }
        .logo-wall-orb-b { animation: logo-wall-drift-b 18s ease-in-out infinite alternate; }
        @keyframes logo-wall-drift-a {
          from { transform: translate(0, 0); }
          to { transform: translate(28px, 18px); }
        }
        @keyframes logo-wall-drift-b {
          from { transform: translate(0, 0); }
          to { transform: translate(-24px, -20px); }
        }
        /* Entrance: header rises, panel settles, cells stagger in. */
        .logo-wall-rise {
          opacity: 0;
          transform: translateY(22px);
          transition: opacity 0.7s cubic-bezier(0.22,1,0.36,1), transform 0.7s cubic-bezier(0.22,1,0.36,1);
        }
        .logo-wall-panel-wrap {
          opacity: 0;
          transform: perspective(1400px) rotateX(6deg) translateY(34px) scale(0.985);
          transition: opacity 0.9s cubic-bezier(0.22,1,0.36,1) 160ms, transform 0.9s cubic-bezier(0.22,1,0.36,1) 160ms;
        }
        .logo-wall-cell {
          opacity: 0;
          transform: translateY(18px) rotateX(8deg);
          transition: opacity 0.65s cubic-bezier(0.22,1,0.36,1), transform 0.65s cubic-bezier(0.22,1,0.36,1), background-color 0.3s ease;
        }
        .logo-wall-inview .logo-wall-rise,
        .logo-wall-inview .logo-wall-panel-wrap,
        .logo-wall-inview .logo-wall-cell {
          opacity: 1;
          transform: none;
        }
        .logo-wall-settled .logo-wall-rise,
        .logo-wall-settled .logo-wall-panel-wrap,
        .logo-wall-settled .logo-wall-cell { transition-delay: 0ms !important; }
        .logo-wall-cell:hover { background-color: var(--lw-cell-soft); }
        .logo-wall-cell-glow { background: var(--lw-cell-glow); }
        .logo-wall-logo { transform: scale(var(--lw-logo-scale, 1)); }
        .logo-wall-cell:hover .logo-wall-logo {
          transform: scale(calc(var(--lw-logo-scale, 1) * 1.07));
        }
        @media (prefers-reduced-motion: reduce) {
          .logo-wall *, .logo-wall *::before, .logo-wall *::after {
            animation: none !important;
            transition: none !important;
          }
          .logo-wall-rise, .logo-wall-panel-wrap, .logo-wall-cell {
            opacity: 1 !important;
            transform: none !important;
          }
          .logo-wall-panel { transform: none !important; }
          .logo-wall-sheen, .logo-wall-glare { display: none !important; }
        }
      `}</style>
    </section>
  )
}
