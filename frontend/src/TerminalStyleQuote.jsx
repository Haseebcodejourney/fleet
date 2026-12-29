import { useEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

gsap.registerPlugin(ScrollTrigger)

const QUOTE_IMG =
  'https://a.storyblok.com/f/337048/5112x3410/74c4e40128/quote-image.jpg/m/1920x0/filters:format(webp):quality(85)'

const QUOTE_TEXT =
  '“One operating picture changes the conversation. We can see the exception, understand the cause, and act before it becomes a missed delivery.”'

/* Words stagger in on entrance; `tone` marks the highlighted phrases. */
const QUOTE_WORDS = [
  { text: '“One', tone: 'gradient' },
  { text: 'operating', tone: 'gradient' },
  { text: 'picture', tone: 'gradient' },
  { text: 'changes' },
  { text: 'the' },
  { text: 'conversation.' },
  { text: 'We' },
  { text: 'can' },
  { text: 'see' },
  { text: 'the' },
  { text: 'exception,' },
  { text: 'understand' },
  { text: 'the' },
  { text: 'cause,' },
  { text: 'and' },
  { text: 'act' },
  { text: 'before', tone: 'underline' },
  { text: 'it', tone: 'underline' },
  { text: 'becomes', tone: 'underline' },
  { text: 'a', tone: 'underline' },
  { text: 'missed', tone: 'underline' },
  { text: 'delivery.”', tone: 'underline' },
]

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function CradleMask({ side }) {
  const isTop = side === 'top'

  const topTongue = [
    'M215.84,0',
    'A65.13,65.13 0 0 1 239.6,4.52',
    'L292.75,25.48',
    'A64.74,64.74 0 0 0 316.51,30',
    'L1204.49,30',
    'A64.74,64.74 0 0 0 1228.25,25.48',
    'L1281.4,4.52',
    'A65.13,65.13 0 0 1 1305.16,0',
    'Z',
  ].join(' ')

  const bottomTongue = [
    'M215.84,31',
    'A65.13,65.13 0 0 0 239.6,26.48',
    'L292.75,5.52',
    'A64.74,64.74 0 0 1 316.51,1',
    'L1204.49,1',
    'A64.74,64.74 0 0 1 1228.25,5.52',
    'L1281.4,26.48',
    'A65.13,65.13 0 0 0 1305.16,31',
    'Z',
  ].join(' ')

  return (
    <svg
      className={`pointer-events-none absolute inset-x-0 z-20 block w-full ${isTop ? 'top-0' : 'bottom-0'}`}
      viewBox="0 0 1521 31"
      preserveAspectRatio="none"
      aria-hidden="true"
      style={{ height: 'clamp(32px, 4.2vw, 52px)' }}
    >
      <path fill="#ffffff" d={isTop ? topTongue : bottomTongue} />
    </svg>
  )
}

export default function TerminalStyleQuote() {
  const sectionRef = useRef(null)
  const imageRef = useRef(null)

  /* ---- Entrance choreography: animate in once when scrolled into view ---- */
  const [inView, setInView] = useState(
    () => prefersReducedMotion() || typeof IntersectionObserver === 'undefined',
  )
  const [visible, setVisible] = useState(false)
  const [animReady] = useState(
    () => !prefersReducedMotion() && typeof IntersectionObserver !== 'undefined',
  )

  useEffect(() => {
    const el = sectionRef.current
    if (!el || typeof IntersectionObserver === 'undefined') {
      setInView(true)
      setVisible(true)
      return undefined
    }
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          setVisible(entry.isIntersecting)
          if (entry.isIntersecting) setInView(true)
        })
      },
      { threshold: 0.12, rootMargin: '0px 0px -6% 0px' },
    )
    observer.observe(el)
    /* Safety fallback: content can never stay hidden. */
    const fallback = window.setTimeout(() => setInView(true), 3000)
    return () => {
      observer.disconnect()
      window.clearTimeout(fallback)
    }
  }, [])

  /* ---- Scroll parallax on the background image (GSAP scrub) ---- */
  useEffect(() => {
    const section = sectionRef.current
    const image = imageRef.current
    if (!section || !image) return undefined
    if (prefersReducedMotion()) return undefined

    const ctx = gsap.context(() => {
      gsap.fromTo(
        image,
        { yPercent: -8, scale: 1.06 },
        {
          yPercent: 8,
          scale: 1,
          ease: 'none',
          scrollTrigger: {
            trigger: section,
            start: 'top bottom',
            end: 'bottom top',
            scrub: true,
          },
        },
      )
    }, section)

    return () => ctx.revert()
  }, [])

  /* ---- Pointer parallax layers (fine pointers only, lerped rAF) ---- */
  const parallaxTarget = useRef({ x: 0, y: 0 })
  const parallaxCurrent = useRef({ x: 0, y: 0 })
  const parallaxRaf = useRef(0)

  useEffect(() => () => cancelAnimationFrame(parallaxRaf.current), [])

  const runParallax = () => {
    const el = sectionRef.current
    if (!el) return
    const current = parallaxCurrent.current
    const target = parallaxTarget.current
    current.x += (target.x - current.x) * 0.08
    current.y += (target.y - current.y) * 0.08
    el.style.setProperty('--quote-px', current.x.toFixed(4))
    el.style.setProperty('--quote-py', current.y.toFixed(4))
    if (Math.abs(target.x - current.x) > 0.001 || Math.abs(target.y - current.y) > 0.001) {
      parallaxRaf.current = requestAnimationFrame(runParallax)
    } else {
      parallaxRaf.current = 0
    }
  }

  const kickParallax = () => {
    if (!parallaxRaf.current) parallaxRaf.current = requestAnimationFrame(runParallax)
  }

  const handlePointerMove = (event) => {
    if (prefersReducedMotion()) return
    if (!window.matchMedia('(pointer: fine)').matches) return
    const rect = event.currentTarget.getBoundingClientRect()
    parallaxTarget.current = {
      x: ((event.clientX - rect.left) / rect.width - 0.5) * 2,
      y: ((event.clientY - rect.top) / rect.height - 0.5) * 2,
    }
    kickParallax()
  }

  const handlePointerLeave = () => {
    parallaxTarget.current = { x: 0, y: 0 }
    kickParallax()
  }

  return (
    <section
      id="testimonials"
      ref={sectionRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`quote-section relative z-10 isolate bg-white ${animReady ? 'quote-anim-ready' : ''} ${
        inView ? 'quote-inview' : ''
      } ${visible ? 'quote-visible' : ''}`}
      aria-label="Customer quote"
    >
      <div className="relative overflow-hidden bg-[#052424]">
        <div className="relative min-h-[480px] sm:min-h-[540px] lg:min-h-[640px]">
          {/* Background image: GSAP scroll parallax wrapper + Ken Burns img */}
          <div ref={imageRef} className="absolute inset-[-12%] will-change-transform" aria-hidden="true">
            <img
              src={QUOTE_IMG}
              srcSet={`${QUOTE_IMG.replace('/m/1920x0/','/m/960x0/')} 960w, ${QUOTE_IMG} 1920w`}
              sizes="100vw"
              width={1920}
              height={1280}
              loading="lazy"
              alt=""
              className="quote-kenburns h-full w-full object-cover object-[center_40%]"
              decoding="async"
              draggable={false}
            />
          </div>

          {/* Cinematic layered overlay: brand-green duotone, glows, vignette */}
          <div
            className="absolute inset-0"
            aria-hidden="true"
            style={{
              background:
                'linear-gradient(180deg, rgba(5,36,36,0.84) 0%, rgba(5,36,36,0.62) 38%, rgba(5,36,36,0.66) 62%, rgba(3,24,24,0.9) 100%)',
            }}
          />
          <div
            className="absolute inset-0 mix-blend-multiply"
            aria-hidden="true"
            style={{
              background:
                'linear-gradient(115deg, rgba(5,36,36,0.55) 0%, rgba(14,124,107,0.28) 55%, rgba(5,36,36,0.5) 100%)',
            }}
          />
          <div
            className="absolute inset-0"
            aria-hidden="true"
            style={{
              background:
                'radial-gradient(ellipse 70% 55% at 82% 8%, rgba(255,75,43,0.32) 0%, transparent 60%), radial-gradient(ellipse 60% 50% at 12% 96%, rgba(14,124,107,0.4) 0%, transparent 62%), radial-gradient(ellipse 90% 80% at 50% 45%, transparent 52%, rgba(2,16,16,0.55) 100%)',
            }}
          />
          <div className="quote-dots pointer-events-none absolute inset-0" aria-hidden="true" />

          {/* Drifting ambient orbs (deep parallax layer) */}
          <div className="quote-layer pointer-events-none absolute inset-0" style={{ '--quote-depth': -18 }} aria-hidden="true">
            <div className="quote-orb absolute -right-24 -top-28 h-80 w-80 rounded-full bg-[#FF4B2B]/25 blur-3xl" />
            <div className="quote-orb quote-orb-slow absolute -bottom-32 -left-24 h-96 w-96 rounded-full bg-[#0E7C6B]/35 blur-3xl" />
          </div>

          {/* Animated dashed route line (fleet motif) */}
          <svg
            className="pointer-events-none absolute inset-x-0 bottom-[9%] z-[1] h-24 w-full opacity-70"
            viewBox="0 0 1520 120"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path
              className="quote-route"
              d="M-20,84 C260,26 520,112 800,62 C1080,12 1300,88 1540,44"
              fill="none"
              stroke="rgba(255,255,255,0.35)"
              strokeWidth="2"
              strokeDasharray="7 11"
              strokeLinecap="round"
            />
            <circle cx="800" cy="62" r="5" fill="#FF4B2B" />
            <circle cx="800" cy="62" r="11" fill="none" stroke="rgba(255,75,43,0.55)" strokeWidth="2" />
          </svg>

          {/* Sheen sweep, once on entrance */}
          <div className="pointer-events-none absolute inset-0 z-[2] overflow-hidden" aria-hidden="true">
            <div className="quote-sheen absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/10 to-transparent" />
          </div>

          <CradleMask side="top" />
          <CradleMask side="bottom" />

          {/* Content */}
          <div className="relative z-10 flex min-h-[480px] items-center justify-center px-5 py-20 text-center sm:min-h-[540px] sm:px-6 sm:py-24 lg:min-h-[640px] lg:px-10 lg:py-28">
            <div className="mx-auto w-full max-w-[1280px]">
              <div className="relative mx-auto max-w-[980px]">
                {/* Giant decorative quote mark (deep parallax, scales in) */}
                <div
                  className="quote-layer pointer-events-none absolute inset-x-0 top-[-0.55em] select-none"
                  style={{ '--quote-depth': -14 }}
                  aria-hidden="true"
                >
                  <span className="quote-mark block font-head text-[clamp(150px,22vw,260px)] font-semibold leading-none text-white/[0.09]">
                    &ldquo;
                  </span>
                </div>

                <div className="relative">
                  {/* Eyebrow pill */}
                  <div className="quote-layer" style={{ '--quote-depth': 6 }}>
                    <p
                      className="quote-enter inline-flex items-center gap-2.5 rounded-full border border-white/25 bg-white/10 px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.22em] text-white/90 shadow-[0_8px_28px_rgba(0,0,0,0.25)] backdrop-blur-md sm:text-[12px]"
                      style={{ '--quote-delay': '60ms' }}
                    >
                      <span className="quote-dot h-2 w-2 rounded-full bg-[#FF4B2B]" aria-hidden="true" />
                      Customer Story
                    </p>
                  </div>

                  {/* Quote with word-by-word stagger */}
                  <div className="quote-layer mt-8 sm:mt-10" style={{ '--quote-depth': 8 }}>
                    <blockquote className="m-0">
                      <p className="font-head text-[clamp(26px,4.2vw,46px)] font-semibold leading-[1.3] tracking-[-0.02em] text-white [text-shadow:0_2px_30px_rgba(0,0,0,0.35)]">
                        <span className="sr-only">{QUOTE_TEXT}</span>
                        <span aria-hidden="true">
                          {QUOTE_WORDS.map((word, index) => (
                            <span key={`${word.text}-${index}`}>
                              <span
                                className={`quote-word inline-block ${
                                  word.tone === 'gradient'
                                    ? 'bg-gradient-to-r from-[#FF6A3D] via-[#FF8A3D] to-[#E39A12] bg-clip-text text-transparent'
                                    : word.tone === 'underline'
                                      ? 'underline decoration-[#FF4B2B] decoration-[3px] underline-offset-[10px]'
                                      : ''
                                }`}
                                style={{ '--quote-delay': `${180 + index * 42}ms` }}
                              >
                                {word.text}
                              </span>{' '}
                            </span>
                          ))}
                        </span>
                      </p>
                    </blockquote>
                  </div>

                  {/* Animated accent rule */}
                  <div
                    className="quote-rule mx-auto mt-9 h-[3px] w-24 rounded-full bg-gradient-to-r from-[#FF4B2B] to-[#E39A12] shadow-[0_0_18px_rgba(255,75,43,0.65)] sm:mt-11"
                    aria-hidden="true"
                  />

                  {/* Attribution glass chip (front parallax layer) */}
                  <div className="quote-layer mt-8 sm:mt-10" style={{ '--quote-depth': 13 }}>
                    <footer
                      className="quote-enter inline-flex max-w-full items-center gap-4 rounded-[28px] border border-white/20 bg-white/10 py-3.5 pl-4 pr-6 text-left shadow-[0_18px_44px_rgba(0,0,0,0.35)] backdrop-blur-xl sm:rounded-full sm:py-3"
                      style={{ '--quote-delay': '1150ms' }}
                    >
                      <span
                        className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#FF4B2B] to-[#E39A12] font-head text-[15px] font-semibold tracking-wide text-white shadow-lg ring-1 ring-white/40"
                        aria-hidden="true"
                      >
                        FO
                      </span>
                      <span className="min-w-0">
                        <span className="block text-[15px] font-semibold leading-snug text-white sm:text-[16px]">
                          Fleet operations leader
                        </span>
                        <span className="mt-0.5 block text-[13.5px] leading-snug text-white/80 sm:text-[14px]">
                          Regional transportation network
                        </span>
                      </span>
                    </footer>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <style>{`
        .quote-section ::selection { background: #FF4B2B; color: #fff; }

        /* Fine dot texture, fading toward the edges */
        .quote-dots {
          background-image: radial-gradient(rgba(255,255,255,0.13) 1px, transparent 1.4px);
          background-size: 22px 22px;
          -webkit-mask-image: radial-gradient(ellipse 75% 70% at 50% 50%, black 0%, transparent 78%);
          mask-image: radial-gradient(ellipse 75% 70% at 50% 50%, black 0%, transparent 78%);
        }

        /* Slow Ken Burns zoom on the background image */
        @keyframes quote-kenburns {
          from { transform: scale(1.08) translate(0.6%, 0.4%); }
          to { transform: scale(1.17) translate(-0.8%, -0.6%); }
        }
        .quote-kenburns {
          animation: quote-kenburns 26s ease-in-out infinite alternate;
          will-change: transform;
        }

        /* Pointer parallax depth layers (driven by --quote-px / --quote-py) */
        .quote-layer {
          transform: translate3d(calc(var(--quote-px, 0) * var(--quote-depth, 0) * 1px), calc(var(--quote-py, 0) * var(--quote-depth, 0) * 0.7px), 0);
        }

        /* ---- Entrance choreography (only when JS armed it) ---- */
        .quote-anim-ready:not(.quote-inview) .quote-enter,
        .quote-anim-ready:not(.quote-inview) .quote-word,
        .quote-anim-ready:not(.quote-inview) .quote-mark,
        .quote-anim-ready:not(.quote-inview) .quote-rule {
          opacity: 0;
        }
        .quote-anim-ready.quote-inview .quote-enter {
          animation: quote-rise 0.9s cubic-bezier(0.22, 1, 0.36, 1) both;
          animation-delay: var(--quote-delay, 0ms);
        }
        .quote-anim-ready.quote-inview .quote-word {
          animation: quote-word-in 0.85s cubic-bezier(0.22, 1, 0.36, 1) both;
          animation-delay: var(--quote-delay, 0ms);
        }
        .quote-anim-ready.quote-inview .quote-mark {
          animation: quote-mark-in 1.4s cubic-bezier(0.22, 1, 0.36, 1) both;
        }
        .quote-anim-ready.quote-inview .quote-rule {
          animation: quote-rule-in 1s cubic-bezier(0.22, 1, 0.36, 1) both;
          animation-delay: 1020ms;
        }
        @keyframes quote-rise {
          from { opacity: 0; transform: translateY(26px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes quote-word-in {
          from { opacity: 0; transform: translateY(22px) rotateX(38deg); }
          to { opacity: 1; transform: translateY(0) rotateX(0deg); }
        }
        @keyframes quote-mark-in {
          from { opacity: 0; transform: scale(0.72); }
          to { opacity: 1; transform: scale(1); }
        }
        @keyframes quote-rule-in {
          from { opacity: 0; transform: scaleX(0); }
          to { opacity: 1; transform: scaleX(1); }
        }

        /* ---- Ambient motion ---- */
        @keyframes quote-orb-drift {
          0%, 100% { transform: translate(0, 0) scale(1); }
          50% { transform: translate(-28px, 18px) scale(1.14); }
        }
        .quote-orb { animation: quote-orb-drift 12s ease-in-out infinite; }
        .quote-orb-slow { animation-duration: 16s; animation-direction: reverse; }

        @keyframes quote-dot-pulse {
          0%, 100% { box-shadow: 0 0 0 0 rgba(255,75,43,0.55); }
          50% { box-shadow: 0 0 0 6px rgba(255,75,43,0); }
        }
        .quote-dot { animation: quote-dot-pulse 2.6s ease-in-out infinite; }

        @keyframes quote-route-dash {
          to { stroke-dashoffset: -180; }
        }
        .quote-route { animation: quote-route-dash 9s linear infinite; }

        /* Sheen sweeps once when the section enters */
        .quote-sheen { transform: translateX(-220%) skewX(-14deg); opacity: 0; }
        .quote-anim-ready.quote-inview .quote-sheen {
          animation: quote-sheen-sweep 1.9s cubic-bezier(0.22, 1, 0.36, 1) 550ms both;
        }
        @keyframes quote-sheen-sweep {
          0% { transform: translateX(-220%) skewX(-14deg); opacity: 0; }
          18% { opacity: 1; }
          100% { transform: translateX(460%) skewX(-14deg); opacity: 0; }
        }

        /* Pause ambient loops while the section is off-screen */
        .quote-anim-ready:not(.quote-visible) .quote-kenburns,
        .quote-anim-ready:not(.quote-visible) .quote-orb,
        .quote-anim-ready:not(.quote-visible) .quote-dot,
        .quote-anim-ready:not(.quote-visible) .quote-route {
          animation-play-state: paused;
        }

        @media (prefers-reduced-motion: reduce) {
          .quote-kenburns, .quote-enter, .quote-word, .quote-mark, .quote-rule,
          .quote-orb, .quote-dot, .quote-route, .quote-sheen {
            animation: none !important;
            opacity: 1 !important;
            transform: none !important;
          }
          .quote-layer { transform: none !important; }
        }
      `}</style>
    </section>
  )
}
