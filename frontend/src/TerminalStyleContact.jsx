import { useEffect, useRef, useState } from 'react'
import TerminalStyleNotch from './TerminalStyleNotch'
import { apiRequest } from './appShared'
import { BRAND } from './atondaBrand'

const FLEET_SIZES = ['1–5', '6–20', '21–50', '51–100', '101+']
const HELP_OPTIONS = [
  'Schedule a 30-minute meeting with a fleet expert',
  'Schedule an AtondaFleet demo',
  'Arrange ROI consultation',
  'Set up a proof of value on a live lane',
  'Something else',
]

const BULLETS = ['30-minute demo', 'Needs discovery call', 'Fleet ROI assessment']

/* Per-row accent identity, matching the Platform module palette. */
const BULLET_META = [
  { from: '#FF4B2B', to: '#E39A12', shadow: 'rgba(255,75,43,0.35)', glyph: 'calendar' },
  { from: '#E39A12', to: '#0E7C6B', shadow: 'rgba(227,154,18,0.35)', glyph: 'compass' },
  { from: '#0E7C6B', to: '#17657A', shadow: 'rgba(14,124,107,0.35)', glyph: 'chart' },
]

const FIELD =
  'w-full rounded-xl border border-white/15 bg-white/[0.06] py-3.5 pl-11 pr-10 text-[16px] text-white sm:text-[15px] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] outline-none transition duration-200 placeholder:text-white/45 hover:border-white/30 hover:bg-white/[0.08] focus:-translate-y-px focus:border-[#FF4B2B] focus:bg-white/[0.09] focus:shadow-[0_0_0_3px_rgba(255,75,43,0.25),0_10px_24px_rgba(0,0,0,0.25)]'

const LABEL = 'mb-2 block text-[13px] font-semibold tracking-[0.01em] text-white/90'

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
      { threshold: 0.12, rootMargin: '0px 0px -6% 0px' },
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

function rise(inView, delay = 0) {
  return {
    className: `transition-all duration-700 ease-out ${
      inView ? 'translate-y-0 opacity-100' : 'translate-y-7 opacity-0'
    }`,
    style: { transitionDelay: inView ? `${delay}ms` : '0ms' },
  }
}

/* Panels settle in from opposite rotateY angles for a 3D entrance. */
function settle(inView, delay, rotateY) {
  return {
    className: 'transition-all duration-[900ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform',
    style: {
      transitionDelay: inView ? `${delay}ms` : '0ms',
      opacity: inView ? 1 : 0,
      transform: inView
        ? 'perspective(1400px) rotateY(0deg) translateY(0)'
        : `perspective(1400px) rotateY(${rotateY}deg) translateY(28px)`,
    },
  }
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden="true">
      <path d="M4 12.5 9.5 18 20 6.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

const GLYPHS = {
  calendar: (
    <>
      <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
      <path d="M3.5 9.5h17M8 3v4M16 3v4" strokeLinecap="round" />
      <circle cx="12" cy="14.5" r="1.6" fill="currentColor" stroke="none" />
    </>
  ),
  compass: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="m15.5 8.5-2 5-5 2 2-5z" strokeLinejoin="round" />
    </>
  ),
  chart: (
    <>
      <path d="M4 20V10M9.5 20V4M15 20v-8M20 20H3" strokeLinecap="round" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="8" r="3.6" />
      <path d="M4.5 20c1.4-3.4 4.2-5 7.5-5s6.1 1.6 7.5 5" strokeLinecap="round" />
    </>
  ),
  briefcase: (
    <>
      <rect x="3" y="7.5" width="18" height="12" rx="2.5" />
      <path d="M9 7.5V6a3 3 0 0 1 3-3v0a3 3 0 0 1 3 3v1.5M3 13h18" strokeLinecap="round" />
    </>
  ),
  phone: (
    <path
      d="M5 4h4l1.5 4.5L8 10a12.5 12.5 0 0 0 6 6l1.5-2.5L20 15v4a2 2 0 0 1-2.2 2A17.5 17.5 0 0 1 3 6.2 2 2 0 0 1 5 4Z"
      strokeLinejoin="round"
    />
  ),
  mail: (
    <>
      <rect x="3" y="5.5" width="18" height="13" rx="2.5" />
      <path d="m4 7 8 6 8-6" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  building: (
    <>
      <path d="M5 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M15 10h2.5A1.5 1.5 0 0 1 19 11.5V21M3 21h18" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M8.5 7h.01M11.5 7h.01M8.5 11h.01M11.5 11h.01M8.5 15h.01M11.5 15h.01" strokeLinecap="round" strokeWidth="2.6" />
    </>
  ),
  help: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M9.5 9.3A2.6 2.6 0 1 1 12 12.4V14" strokeLinecap="round" />
      <path d="M12 17h.01" strokeLinecap="round" strokeWidth="2.6" />
    </>
  ),
}

function Glyph({ name, className = 'h-5 w-5' }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
      {GLYPHS[name]}
    </svg>
  )
}

/* Input shell: leading icon + visual valid-check (aria-hidden, no logic). */
function FieldShell({ icon, valid, children }) {
  return (
    <div className="group relative">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-white/45 transition duration-300 group-focus-within:scale-110 group-focus-within:text-[#FF4B2B]"
      >
        <Glyph name={icon} className="h-[18px] w-[18px]" />
      </span>
      {children}
      {valid && (
        <span
          aria-hidden="true"
          className="contact-valid pointer-events-none absolute right-3.5 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full bg-gradient-to-br from-[#0E7C6B] to-[#17657A] text-white shadow-[0_4px_10px_rgba(14,124,107,0.45)]"
        >
          <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="3.5">
            <path d="M4 12.5 9.5 18 20 6.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      )}
    </div>
  )
}

export default function TerminalStyleContact() {
  const [form, setForm] = useState({
    fleet_size: '',
    name: '',
    role: '',
    phone: '',
    email: '',
    company: '',
    help: '',
  })
  const [step, setStep] = useState(1)
  /* Prefill email handed over from the ROI calculator lead form. */
  useEffect(() => {
    try {
      const roiEmail = window.sessionStorage.getItem('atonda-roi-email')
      if (roiEmail) setForm((prev) => (prev.email ? prev : { ...prev, email: roiEmail }))
    } catch { /* private mode */ }
  }, [])
  const [submitted, setSubmitted] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [submissionError, setSubmissionError] = useState('')

  const sectionRef = useRef(null)
  const cardRef = useRef(null)
  const inView = useInView(sectionRef)

  /* Direction-aware step transitions (visual only). */
  const prevStepRef = useRef(step)
  const stepDirection = step >= prevStepRef.current ? 'forward' : 'back'
  useEffect(() => {
    prevStepRef.current = step
  }, [step])

  /* Very subtle pointer tilt on the form card (fine pointers only) so the
     inputs stay perfectly easy to use. Lerped rAF, resets on leave. */
  useEffect(() => {
    const card = cardRef.current
    if (!card || prefersReducedMotion()) return undefined
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return undefined
    let raf = 0
    let tx = 0
    let ty = 0
    let cx = 0
    let cy = 0
    const tick = () => {
      cx += (tx - cx) * 0.08
      cy += (ty - cy) * 0.08
      card.style.transform = `perspective(1400px) rotateX(${cy.toFixed(3)}deg) rotateY(${cx.toFixed(3)}deg)`
      if (Math.abs(tx - cx) > 0.001 || Math.abs(ty - cy) > 0.001) {
        raf = window.requestAnimationFrame(tick)
      } else {
        raf = 0
      }
    }
    const kick = () => {
      if (!raf) raf = window.requestAnimationFrame(tick)
    }
    const onMove = (event) => {
      const rect = card.getBoundingClientRect()
      const px = (event.clientX - rect.left) / rect.width - 0.5
      const py = (event.clientY - rect.top) / rect.height - 0.5
      tx = px * 2.4
      ty = -py * 2.4
      card.style.setProperty('--contact-gx', `${((px + 0.5) * 100).toFixed(1)}%`)
      card.style.setProperty('--contact-gy', `${((py + 0.5) * 100).toFixed(1)}%`)
      kick()
    }
    const onLeave = () => {
      tx = 0
      ty = 0
      kick()
    }
    card.addEventListener('pointermove', onMove)
    card.addEventListener('pointerleave', onLeave)
    return () => {
      card.removeEventListener('pointermove', onMove)
      card.removeEventListener('pointerleave', onLeave)
      if (raf) window.cancelAnimationFrame(raf)
      card.style.transform = ''
    }
  }, [])

  const set = (key) => (e) => setForm((prev) => ({ ...prev, [key]: e.target.value }))

  const canContinue = Boolean(
    form.name.trim() && form.role.trim() && form.email.trim() && form.company.trim() && form.help,
  )
  const canSubmit = canContinue && Boolean(form.fleet_size)

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (step === 1) {
      if (!canContinue) return
      setStep(2)
      return
    }
    if (submitting || !canSubmit) return

    setSubmitting(true)
    setSubmissionError('')
    try {
      await apiRequest('/contact-inquiries', {
        method: 'POST',
        body: { ...form, phone: form.phone.trim() || null },
      })
      setSubmitted(true)
    } catch {
      setSubmissionError("We couldn't save your inquiry. Your answers are still here; please try again.")
    } finally {
      setSubmitting(false)
    }
  }

  const headerRise = rise(inView, 0)
  const leftSettle = settle(inView, 140, 6)
  const formSettle = settle(inView, 240, -6)

  /* Visual-only validity hints for the check icons. */
  const valid = {
    name: form.name.trim().length >= 2,
    role: form.role.trim().length >= 2,
    phone: form.phone.trim().length >= 7,
    email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim()),
    company: form.company.trim().length >= 2,
    help: Boolean(form.help),
  }

  return (
    <>
      <TerminalStyleNotch />
      <section
        id="contact"
        ref={sectionRef}
        className="relative z-10 isolate overflow-hidden bg-white px-5 text-[#052424] sm:px-6 lg:px-10"
      >
        {/* Refined backdrop: dot grid + faint grid lines + brand glows, edge-faded */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 [background-image:radial-gradient(rgba(5,36,36,0.07)_1px,transparent_1px)] [background-size:26px_26px] [mask-image:radial-gradient(ellipse_75%_65%_at_50%_38%,black,transparent)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.35] [background-image:linear-gradient(rgba(5,36,36,0.045)_1px,transparent_1px),linear-gradient(90deg,rgba(5,36,36,0.045)_1px,transparent_1px)] [background-size:104px_104px] [mask-image:radial-gradient(ellipse_80%_70%_at_50%_45%,black,transparent)]"
        />
        <div aria-hidden="true" className="contact-orb pointer-events-none absolute -left-32 top-24 h-72 w-72 rounded-full bg-[#FF4B2B]/10 blur-3xl" />
        <div aria-hidden="true" className="contact-orb pointer-events-none absolute -right-32 bottom-16 h-80 w-80 rounded-full bg-[#0E7C6B]/10 blur-3xl [animation-delay:-6s]" />
        <div aria-hidden="true" className="contact-orb pointer-events-none absolute left-1/2 top-1/3 h-64 w-64 -translate-x-1/2 rounded-full bg-[#E39A12]/[0.07] blur-3xl [animation-delay:-3s]" />

        <div className="relative mx-auto max-w-[1280px] pb-16 pt-14 sm:pb-20 sm:pt-16 lg:pb-24 lg:pt-20">
          <div className="text-center">
            <div {...headerRise}>
              <p className="inline-flex items-center gap-2 rounded-full border border-[#052424]/10 bg-[#faf7f0] px-4 py-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-[#052424] shadow-[0_6px_18px_rgba(5,36,36,0.06)]">
                <span className="contact-dot h-1.5 w-1.5 rounded-full bg-[#FF4B2B]" aria-hidden="true" />
                Contact
              </p>
              <h2 className="mx-auto mt-6 max-w-4xl font-head text-[clamp(32px,5.2vw,56px)] font-semibold leading-[1.08] tracking-[-0.025em] text-[#052424]">
                Contact us and we will be in touch{' '}
                <span className="bg-gradient-to-r from-[#FF4B2B] via-[#E39A12] to-[#0E7C6B] bg-clip-text text-transparent">
                  same day, your way
                </span>
              </h2>
              <p className="mx-auto mt-5 max-w-2xl text-[16px] leading-relaxed text-[#43534f] sm:text-[17px]">
                Fill out the form, and we&apos;ll be happy to discuss how AtondaFleet can help you run cargo and fleet
                operations with confidence.
              </p>
            </div>
          </div>

          <div className="mt-12 grid items-start gap-10 lg:mt-16 lg:grid-cols-[1fr_1.15fr] lg:gap-14">
            <div className="max-w-xl">
              <div {...leftSettle} className={`${leftSettle.className} relative`}>
                {/* Layered depth: offset card behind the panel */}
                <div
                  aria-hidden="true"
                  className="absolute inset-0 translate-x-3 translate-y-3 rotate-[1.2deg] rounded-3xl border border-[#052424]/10 bg-gradient-to-br from-[#FF4B2B]/[0.08] via-[#faf7f0] to-[#0E7C6B]/[0.10]"
                />
                <div className="relative overflow-hidden rounded-3xl border border-[#052424]/10 bg-[#faf7f0] p-6 shadow-[0_24px_55px_rgba(5,36,36,0.10)] sm:p-8">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 [background-image:radial-gradient(rgba(5,36,36,0.06)_1px,transparent_1px)] [background-size:22px_22px] [mask-image:radial-gradient(ellipse_80%_70%_at_20%_0%,black,transparent)]"
                  />
                  <div aria-hidden="true" className="contact-orb pointer-events-none absolute -right-16 -top-16 h-44 w-44 rounded-full bg-[#FF4B2B]/[0.12] blur-3xl" />
                  <div aria-hidden="true" className="contact-orb pointer-events-none absolute -bottom-20 -left-12 h-44 w-44 rounded-full bg-[#0E7C6B]/[0.12] blur-3xl [animation-delay:-5s]" />
                  {/* Giant watermark glyph */}
                  <span aria-hidden="true" className="pointer-events-none absolute -right-3 top-10 select-none font-head text-[120px] font-bold leading-none text-[#052424]/[0.045]">
                    @
                  </span>

                  <div className="relative">
                    <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#FF4B2B]">What happens next</p>
                    <h3 className="mt-3 max-w-[16ch] font-head text-[28px] font-semibold leading-[1.15] tracking-[-0.015em] text-[#052424] sm:text-[34px]">
                      Start with a conversation,{' '}
                      <span className="bg-gradient-to-r from-[#FF4B2B] to-[#E39A12] bg-clip-text text-transparent">not a sales pitch.</span>
                    </h3>

                    <ul className="mt-8 space-y-3">
                      {BULLETS.map((item, index) => {
                        const meta = BULLET_META[index]
                        return (
                          <li
                            key={item}
                            className="group relative flex items-center gap-4 overflow-hidden rounded-2xl border border-[#052424]/[0.07] bg-white px-5 py-4 shadow-[0_6px_18px_rgba(5,36,36,0.05)] transition duration-300 hover:-translate-y-0.5 hover:shadow-[0_16px_34px_rgba(5,36,36,0.12)]"
                            style={{
                              opacity: inView ? 1 : 0,
                              transform: inView ? 'translateY(0)' : 'translateY(16px)',
                              transition: `opacity 0.7s ease ${320 + index * 120}ms, transform 0.7s cubic-bezier(0.22,1,0.36,1) ${320 + index * 120}ms, box-shadow 0.3s ease`,
                            }}
                          >
                            <span
                              aria-hidden="true"
                              className="absolute inset-y-0 left-0 w-[3px] origin-top scale-y-0 transition-transform duration-300 group-hover:scale-y-100"
                              style={{ background: `linear-gradient(to bottom, ${meta.from}, ${meta.to})` }}
                            />
                            <span
                              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white transition duration-300 group-hover:-rotate-6 group-hover:scale-110"
                              style={{
                                background: `linear-gradient(135deg, ${meta.from}, ${meta.to})`,
                                boxShadow: `0 10px 20px ${meta.shadow}`,
                              }}
                            >
                              <Glyph name={meta.glyph} />
                            </span>
                            <span className="min-w-0">
                              <span className="block text-[11px] font-bold uppercase tracking-[0.14em] text-[#43534f]/70">
                                {String(index + 1).padStart(2, '0')}
                              </span>
                              <span className="block text-[16px] font-medium text-[#052424]">{item}</span>
                            </span>
                            <span
                              aria-hidden="true"
                              className="ml-auto flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-white opacity-0 transition duration-300 group-hover:opacity-100"
                              style={{ background: `linear-gradient(135deg, ${meta.from}, ${meta.to})` }}
                            >
                              <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="3.5">
                                <path d="M4 12.5 9.5 18 20 6.5" strokeLinecap="round" strokeLinejoin="round" />
                              </svg>
                            </span>
                          </li>
                        )
                      })}
                    </ul>

                    {/* Animated dashed route line with sequential waypoint pulses */}
                    <svg className="mt-8 w-full" viewBox="0 0 420 44" fill="none" aria-hidden="true">
                      <path
                        className="contact-route"
                        d="M6 36 C 90 6, 170 42, 250 18 S 380 10, 408 22"
                        stroke="#FF4B2B"
                        strokeOpacity="0.55"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeDasharray="5 7"
                      />
                      <circle cx="6" cy="36" r="4" fill="#052424" />
                      <circle className="contact-node" cx="128" cy="24" r="3.5" fill="#E39A12" />
                      <circle className="contact-node" cx="250" cy="18" r="3.5" fill="#0E7C6B" style={{ animationDelay: '0.6s' }} />
                      <circle className="contact-node" cx="408" cy="22" r="5" fill="#FF4B2B" style={{ animationDelay: '1.2s' }} />
                    </svg>

                    {/* Existing BRAND contact details as glass chips */}
                    <div className="mt-6 flex flex-wrap gap-3">
                      <a
                        href={BRAND.phoneHref}
                        className="group inline-flex items-center gap-2.5 rounded-full border border-[#052424]/10 bg-white/70 py-2 pl-2 pr-4 text-[13px] font-semibold text-[#052424] shadow-[0_8px_20px_rgba(5,36,36,0.07)] backdrop-blur transition duration-300 hover:-translate-y-0.5 hover:border-[#FF4B2B]/40 hover:shadow-[0_14px_28px_rgba(255,75,43,0.16)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF4B2B]"
                      >
                        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-[#FF4B2B] to-[#E39A12] text-white transition duration-300 group-hover:scale-110">
                          <Glyph name="phone" className="h-3.5 w-3.5" />
                        </span>
                        {BRAND.phone}
                      </a>
                      <a
                        href={`mailto:${BRAND.email}`}
                        className="group inline-flex items-center gap-2.5 rounded-full border border-[#052424]/10 bg-white/70 py-2 pl-2 pr-4 text-[13px] font-semibold text-[#052424] shadow-[0_8px_20px_rgba(5,36,36,0.07)] backdrop-blur transition duration-300 hover:-translate-y-0.5 hover:border-[#0E7C6B]/40 hover:shadow-[0_14px_28px_rgba(14,124,107,0.16)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0E7C6B]"
                      >
                        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-[#0E7C6B] to-[#17657A] text-white transition duration-300 group-hover:scale-110">
                          <Glyph name="mail" className="h-3.5 w-3.5" />
                        </span>
                        {BRAND.email}
                      </a>
                    </div>
                  </div>
                </div>

                {/* Floating glass chip — copy supported by the heading */}
                <div
                  aria-hidden="true"
                  className="contact-float-chip absolute -top-4 right-5 flex items-center gap-2 rounded-full border border-white/60 bg-white/75 px-4 py-2 text-[12px] font-bold text-[#052424] shadow-[0_16px_34px_rgba(5,36,36,0.16)] backdrop-blur-md sm:right-8"
                  style={{
                    opacity: inView ? 1 : 0,
                    transition: 'opacity 0.8s ease 650ms',
                  }}
                >
                  <span className="contact-dot h-2 w-2 rounded-full bg-[#0E7C6B]" />
                  Same day response
                </div>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="relative">
              <div {...formSettle} className={`${formSettle.className} relative`}>
                {/* Floor shadow under the tilting card */}
                <div aria-hidden="true" className="absolute inset-x-8 -bottom-5 h-10 rounded-[50%] bg-[#052424]/25 blur-2xl" />
                {/* Gradient border glow wrapper */}
                <div className="relative rounded-[26px] bg-gradient-to-br from-[#FF4B2B]/70 via-white/20 to-[#0E7C6B]/70 p-[1.5px] shadow-[0_30px_70px_rgba(5,36,36,0.35),0_0_44px_rgba(255,75,43,0.14)]">
                  <div
                    ref={cardRef}
                    className="relative overflow-hidden rounded-[25px] bg-gradient-to-br from-[#07332f] via-[#052424] to-[#031716] p-6 text-white will-change-transform sm:p-8 lg:p-9"
                  >
                    {/* Card texture: dot grid, glows, pointer glare, top accent rule */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 [background-image:radial-gradient(rgba(255,255,255,0.09)_1px,transparent_1px)] [background-size:24px_24px] [mask-image:radial-gradient(ellipse_85%_70%_at_50%_0%,black,transparent)]"
                    />
                    <div aria-hidden="true" className="contact-orb pointer-events-none absolute -right-20 -top-20 h-56 w-56 rounded-full bg-[#FF4B2B]/20 blur-3xl" />
                    <div aria-hidden="true" className="contact-orb pointer-events-none absolute -bottom-24 -left-16 h-56 w-56 rounded-full bg-[#0E7C6B]/25 blur-3xl [animation-delay:-4s]" />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 opacity-70 [background:radial-gradient(420px_circle_at_var(--contact-gx,50%)_var(--contact-gy,0%),rgba(255,255,255,0.09),transparent_65%)]"
                    />
                    <div aria-hidden="true" className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-[#FF4B2B] via-[#E39A12] to-[#0E7C6B]" />
                    {/* Floating depth chips inside the card corners */}
                    <span aria-hidden="true" className="contact-float-chip pointer-events-none absolute right-6 top-14 hidden h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-white/[0.07] text-[15px] font-bold text-white/70 backdrop-blur sm:flex">
                      @
                    </span>
                    <span aria-hidden="true" className="contact-float-chip pointer-events-none absolute bottom-24 left-5 hidden h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/[0.07] text-[#0E7C6B] backdrop-blur [animation-delay:-2.4s] lg:flex">
                      <CheckIcon />
                    </span>

                    <div className="relative">
                      {submitted ? (
                        <div className="contact-step flex min-h-[340px] flex-col items-center justify-center text-center" role="status">
                          <span className="relative flex h-24 w-24 items-center justify-center">
                            <svg viewBox="0 0 96 96" className="absolute inset-0 h-full w-full -rotate-90" aria-hidden="true">
                              <circle cx="48" cy="48" r="42" fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="5" />
                              <circle
                                className="contact-ring"
                                cx="48"
                                cy="48"
                                r="42"
                                fill="none"
                                stroke="url(#contact-success-gradient)"
                                strokeWidth="5"
                                strokeLinecap="round"
                                strokeDasharray="264"
                              />
                              <defs>
                                <linearGradient id="contact-success-gradient" x1="0" y1="0" x2="96" y2="96">
                                  <stop offset="0%" stopColor="#FF4B2B" />
                                  <stop offset="55%" stopColor="#E39A12" />
                                  <stop offset="100%" stopColor="#0E7C6B" />
                                </linearGradient>
                              </defs>
                            </svg>
                            <span className="contact-success flex h-[68px] w-[68px] items-center justify-center rounded-full bg-gradient-to-br from-[#FF4B2B] to-[#E39A12] text-white shadow-[0_18px_40px_rgba(255,75,43,0.45)]">
                              <svg viewBox="0 0 24 24" className="h-8 w-8" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden="true">
                                <path className="contact-check" d="M4 12.5 9.5 18 20 6.5" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="24" />
                              </svg>
                            </span>
                            <span aria-hidden="true" className="contact-spark absolute -right-1 top-1 h-2 w-2 rounded-full bg-[#E39A12]" />
                            <span aria-hidden="true" className="contact-spark absolute -left-2 top-8 h-1.5 w-1.5 rounded-full bg-[#0E7C6B] [animation-delay:0.25s]" />
                            <span aria-hidden="true" className="contact-spark absolute bottom-0 right-4 h-1.5 w-1.5 rounded-full bg-[#FF4B2B] [animation-delay:0.5s]" />
                          </span>
                          <p className="mt-7 bg-gradient-to-r from-[#FF4B2B] via-[#E39A12] to-[#0E7C6B] bg-clip-text font-head text-[30px] font-semibold text-transparent">
                            Thank you!
                          </p>
                          <p className="mt-3 max-w-[34ch] text-[15px] leading-relaxed text-white/80">
                            A fleet expert will reach out same day — your way.
                          </p>
                        </div>
                      ) : (
                        <div>
                          {/* Step indicator + animated glowing progress */}
                          <div className="mb-7">
                            <div className="flex items-center justify-between">
                              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-white/70" aria-live="polite">
                                Step {step} of 2
                              </p>
                              <div className="flex items-center gap-2" aria-hidden="true">
                                {[1, 2].map((n) => (
                                  <span key={n} className="flex items-center gap-2">
                                    {n === 2 && (
                                      <span className={`h-px w-6 transition-colors duration-500 ${step >= 2 ? 'bg-[#E39A12]' : 'bg-white/20'}`} />
                                    )}
                                    <span
                                      className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold transition duration-300 ${
                                        step > n
                                          ? 'bg-gradient-to-br from-[#0E7C6B] to-[#17657A] text-white shadow-[0_6px_14px_rgba(14,124,107,0.45)]'
                                          : step === n
                                            ? 'scale-110 bg-gradient-to-br from-[#FF4B2B] to-[#E39A12] text-white shadow-[0_6px_14px_rgba(255,75,43,0.4)]'
                                            : 'border border-white/25 text-white/60'
                                      }`}
                                    >
                                      {step > n ? (
                                        <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="3.5">
                                          <path d="M4 12.5 9.5 18 20 6.5" strokeLinecap="round" strokeLinejoin="round" />
                                        </svg>
                                      ) : (
                                        n
                                      )}
                                    </span>
                                  </span>
                                ))}
                              </div>
                            </div>
                            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10 shadow-[inset_0_1px_2px_rgba(0,0,0,0.35)]" aria-hidden="true">
                              <div
                                className="contact-progress relative h-full overflow-hidden rounded-full bg-gradient-to-r from-[#FF4B2B] via-[#E39A12] to-[#0E7C6B] shadow-[0_0_14px_rgba(255,75,43,0.55)] transition-[width] duration-700 ease-out"
                                style={{ width: step === 1 ? '50%' : '100%' }}
                              >
                                <span aria-hidden="true" className="contact-progress-shimmer absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/45 to-transparent" />
                              </div>
                            </div>
                          </div>

                          {step === 1 ? (
                            <div key="step-1" className={`contact-step contact-step-${stepDirection}`}>
                              <h3 className="mb-6 font-head text-[20px] font-semibold text-white sm:text-[22px]">Contact details</h3>
                              <div className="grid gap-x-6 gap-y-6 sm:grid-cols-2">
                                <div>
                                  <label className={LABEL} htmlFor="f-name">
                                    Full Name <span className="text-[#FF4B2B]">*</span>
                                  </label>
                                  <FieldShell icon="user" valid={valid.name}>
                                    <input
                                      id="f-name"
                                      className={FIELD}
                                      type="text"
                                      name="name"
                                      placeholder="John Doe"
                                      minLength={2}
                                      maxLength={120}
                                      required
                                      autoComplete="name"
                                      value={form.name}
                                      onChange={set('name')}
                                    />
                                  </FieldShell>
                                </div>

                                <div>
                                  <label className={LABEL} htmlFor="f-role">
                                    Role or Position <span className="text-[#FF4B2B]">*</span>
                                  </label>
                                  <FieldShell icon="briefcase" valid={valid.role}>
                                    <input
                                      id="f-role"
                                      className={FIELD}
                                      type="text"
                                      name="role_or_position"
                                      placeholder="Project manager"
                                      minLength={2}
                                      maxLength={120}
                                      required
                                      autoComplete="organization-title"
                                      value={form.role}
                                      onChange={set('role')}
                                    />
                                  </FieldShell>
                                </div>

                                <div>
                                  <label className={LABEL} htmlFor="f-phone">
                                    Phone Number
                                  </label>
                                  <FieldShell icon="phone" valid={valid.phone}>
                                    <input
                                      id="f-phone"
                                      className={FIELD}
                                      type="tel"
                                      name="phone"
                                      placeholder="(323) 555-0147"
                                      maxLength={40}
                                      autoComplete="tel"
                                      inputMode="numeric"
                                      value={form.phone}
                                      onChange={set('phone')}
                                    />
                                  </FieldShell>
                                </div>

                                <div>
                                  <label className={LABEL} htmlFor="f-email">
                                    Email <span className="text-[#FF4B2B]">*</span>
                                  </label>
                                  <FieldShell icon="mail" valid={valid.email}>
                                    <input
                                      id="f-email"
                                      className={FIELD}
                                      type="email"
                                      name="email"
                                      placeholder="name@email.com"
                                      maxLength={320}
                                      required
                                      autoComplete="email"
                                      value={form.email}
                                      onChange={set('email')}
                                    />
                                  </FieldShell>
                                </div>

                                <div className="sm:col-span-2">
                                  <label className={LABEL} htmlFor="f-company">
                                    Company Name <span className="text-[#FF4B2B]">*</span>
                                  </label>
                                  <FieldShell icon="building" valid={valid.company}>
                                    <input
                                      id="f-company"
                                      className={FIELD}
                                      type="text"
                                      name="company"
                                      placeholder="Acme"
                                      minLength={2}
                                      maxLength={160}
                                      required
                                      autoComplete="organization"
                                      value={form.company}
                                      onChange={set('company')}
                                    />
                                  </FieldShell>
                                </div>

                                <div className="sm:col-span-2">
                                  <label className={LABEL} htmlFor="f-help">
                                    How Can We Help? <span className="text-[#FF4B2B]">*</span>
                                  </label>
                                  <div className="group relative">
                                    <span
                                      aria-hidden="true"
                                      className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-white/45 transition duration-300 group-focus-within:scale-110 group-focus-within:text-[#FF4B2B]"
                                    >
                                      <Glyph name="help" className="h-[18px] w-[18px]" />
                                    </span>
                                    <select
                                      id="f-help"
                                      className={`${FIELD} appearance-none pr-16 ${form.help ? 'text-white' : 'text-white/60'}`}
                                      name="help"
                                      required
                                      value={form.help}
                                      onChange={set('help')}
                                    >
                                      <option value="" disabled>
                                        Select options
                                      </option>
                                      {HELP_OPTIONS.map((opt) => (
                                        <option key={opt} value={opt} className="bg-[#052424] text-white">
                                          {opt}
                                        </option>
                                      ))}
                                    </select>
                                    {valid.help && (
                                      <span
                                        aria-hidden="true"
                                        className="contact-valid pointer-events-none absolute right-11 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full bg-gradient-to-br from-[#0E7C6B] to-[#17657A] text-white shadow-[0_4px_10px_rgba(14,124,107,0.45)]"
                                      >
                                        <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="3.5">
                                          <path d="M4 12.5 9.5 18 20 6.5" strokeLinecap="round" strokeLinejoin="round" />
                                        </svg>
                                      </span>
                                    )}
                                    <span
                                      className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-white/70 transition duration-300 group-focus-within:rotate-180 group-focus-within:text-[#FF4B2B]"
                                      aria-hidden="true"
                                    >
                                      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.5">
                                        <path d="m6 9 6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
                                      </svg>
                                    </span>
                                  </div>
                                </div>
                              </div>

                              <button
                                type="submit"
                                disabled={!canContinue}
                                className="group relative mt-9 w-full overflow-hidden rounded-xl bg-gradient-to-r from-[#FF4B2B] to-[#f43f1e] py-4 text-[12px] font-bold uppercase tracking-[0.14em] text-white shadow-[0_16px_36px_rgba(255,75,43,0.35)] transition duration-300 enabled:hover:-translate-y-0.5 enabled:hover:shadow-[0_22px_44px_rgba(255,75,43,0.45)] enabled:active:translate-y-0 enabled:active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF4B2B]"
                              >
                                <span aria-hidden="true" className="contact-shine absolute inset-y-0 w-1/3 -skew-x-12 bg-white/25 blur-md" />
                                <span className="relative inline-flex items-center gap-2">
                                  Continue
                                  <span aria-hidden="true" className="transition-transform duration-300 group-enabled:group-hover:translate-x-1">→</span>
                                </span>
                              </button>
                            </div>
                          ) : (
                            <div key="step-2" className={`contact-step contact-step-${stepDirection}`}>
                              <fieldset className="border-0 p-0">
                                <legend className="mb-5 font-head text-[20px] font-semibold leading-snug text-white sm:text-[22px]">
                                  How many vehicles do you operate?
                                </legend>
                                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                  {FLEET_SIZES.map((size, index) => {
                                    const selected = form.fleet_size === size
                                    return (
                                      <label
                                        key={size}
                                        className={`group relative flex min-h-[56px] cursor-pointer items-center gap-3 overflow-hidden rounded-xl border px-4 py-3 text-[15px] transition duration-300 hover:-translate-y-0.5 focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#FF4B2B] ${
                                          selected
                                            ? 'scale-[1.02] border-[#FF4B2B] bg-gradient-to-r from-[#FF4B2B]/30 via-[#E39A12]/18 to-[#0E7C6B]/15 text-white shadow-[0_16px_34px_rgba(255,75,43,0.30)]'
                                            : 'border-white/20 bg-white/[0.04] text-white/85 hover:border-white/50 hover:bg-white/[0.08]'
                                        }`}
                                      >
                                        <input
                                          className="sr-only"
                                          type="radio"
                                          name="fleet_size"
                                          value={size}
                                          required={index === 0}
                                          checked={form.fleet_size === size}
                                          onChange={set('fleet_size')}
                                        />
                                        {/* Fleet-size bars: taller with each size tier */}
                                        <span aria-hidden="true" className="flex h-6 shrink-0 items-end gap-[3px]">
                                          {[0, 1, 2, 3, 4].map((bar) => (
                                            <span
                                              key={bar}
                                              className={`w-[3.5px] rounded-full transition-all duration-300 ${
                                                bar <= index
                                                  ? selected
                                                    ? 'bg-gradient-to-t from-[#FF4B2B] to-[#E39A12]'
                                                    : 'bg-white/70 group-hover:bg-[#E39A12]'
                                                  : 'bg-white/15'
                                              }`}
                                              style={{ height: `${7 + bar * 4.5}px` }}
                                            />
                                          ))}
                                        </span>
                                        <span className="font-semibold">{size}</span>
                                        <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-white/50">vehicles</span>
                                        <span
                                          aria-hidden="true"
                                          className={`ml-auto flex h-5 w-5 shrink-0 items-center justify-center rounded-full transition duration-300 ${
                                            selected
                                              ? 'contact-valid bg-gradient-to-br from-[#FF4B2B] to-[#E39A12] text-white shadow-[0_6px_14px_rgba(255,75,43,0.45)]'
                                              : 'border border-white/40 text-transparent'
                                          }`}
                                        >
                                          <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="3.5">
                                            <path d="M4 12.5 9.5 18 20 6.5" strokeLinecap="round" strokeLinejoin="round" />
                                          </svg>
                                        </span>
                                      </label>
                                    )
                                  })}
                                </div>
                              </fieldset>

                              {submissionError && (
                                <p
                                  role="alert"
                                  className="contact-step mt-6 flex items-start gap-3 rounded-xl border border-red-300/40 bg-red-950/50 p-4 text-sm leading-relaxed text-red-100"
                                >
                                  <span aria-hidden="true" className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-red-400/25 text-[12px] font-bold">!</span>
                                  {submissionError}
                                </p>
                              )}

                              <div className="mt-8 flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
                                <button
                                  type="button"
                                  onClick={() => setStep(1)}
                                  className="group w-full rounded-xl border border-white/30 px-6 py-4 text-[12px] font-bold uppercase tracking-[0.14em] text-white transition duration-300 hover:-translate-y-0.5 hover:border-white hover:bg-white/5 active:translate-y-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:w-auto"
                                >
                                  <span className="inline-flex items-center gap-2">
                                    <span aria-hidden="true" className="transition-transform duration-300 group-hover:-translate-x-1">←</span>
                                    Back
                                  </span>
                                </button>
                                <button
                                  type="submit"
                                  disabled={submitting || !form.fleet_size}
                                  className="group relative w-full overflow-hidden rounded-xl bg-gradient-to-r from-[#FF4B2B] to-[#f43f1e] px-8 py-4 text-[12px] font-bold uppercase tracking-[0.14em] text-white shadow-[0_16px_36px_rgba(255,75,43,0.35)] transition duration-300 enabled:hover:-translate-y-0.5 enabled:hover:shadow-[0_22px_44px_rgba(255,75,43,0.45)] enabled:active:translate-y-0 enabled:active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF4B2B] sm:w-auto sm:min-w-44"
                                >
                                  <span aria-hidden="true" className="contact-shine absolute inset-y-0 w-1/3 -skew-x-12 bg-white/25 blur-md" />
                                  <span className="relative inline-flex items-center gap-2">
                                    {submitting && (
                                      <svg viewBox="0 0 24 24" className="h-4 w-4 animate-spin" fill="none" aria-hidden="true">
                                        <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.3" strokeWidth="3" />
                                        <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
                                      </svg>
                                    )}
                                    {submitting ? 'Submitting…' : submissionError ? 'Retry' : 'Submit'}
                                    {!submitting && (
                                      <span aria-hidden="true" className="transition-transform duration-300 group-enabled:group-hover:translate-x-1">→</span>
                                    )}
                                  </span>
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </form>
          </div>
        </div>

        <style>{`
          @keyframes contact-step-forward {
            from { opacity: 0; transform: translateX(26px) rotateY(-4deg); }
            to { opacity: 1; transform: translateX(0) rotateY(0); }
          }
          @keyframes contact-step-back {
            from { opacity: 0; transform: translateX(-26px) rotateY(4deg); }
            to { opacity: 1; transform: translateX(0) rotateY(0); }
          }
          .contact-step { transform-origin: center; }
          .contact-step-forward { animation: contact-step-forward 0.45s cubic-bezier(0.22, 1, 0.36, 1) both; }
          .contact-step-back { animation: contact-step-back 0.45s cubic-bezier(0.22, 1, 0.36, 1) both; }
          @keyframes contact-orb-drift {
            0%, 100% { transform: translate3d(0, 0, 0) scale(1); }
            50% { transform: translate3d(18px, -14px, 0) scale(1.08); }
          }
          .contact-orb { animation: contact-orb-drift 11s ease-in-out infinite; }
          @keyframes contact-dot-pulse {
            0%, 100% { box-shadow: 0 0 0 0 rgba(255, 75, 43, 0.45); }
            50% { box-shadow: 0 0 0 5px rgba(255, 75, 43, 0); }
          }
          .contact-dot { animation: contact-dot-pulse 2.2s ease-in-out infinite; }
          @keyframes contact-route-flow { to { stroke-dashoffset: -48; } }
          .contact-route { animation: contact-route-flow 2.6s linear infinite; }
          @keyframes contact-node-pulse {
            0%, 100% { opacity: 1; }
            50% { opacity: 0.4; }
          }
          .contact-node { animation: contact-node-pulse 1.8s ease-in-out infinite; }
          @keyframes contact-shine-sweep {
            0% { left: -45%; }
            55%, 100% { left: 125%; }
          }
          .contact-shine { animation: contact-shine-sweep 3.4s ease-in-out infinite; }
          @keyframes contact-float {
            0%, 100% { transform: translateY(0); }
            50% { transform: translateY(-6px); }
          }
          .contact-float-chip { animation: contact-float 4.6s ease-in-out infinite; }
          @keyframes contact-valid-pop {
            0% { transform: translateY(-50%) scale(0.3); opacity: 0; }
            65% { transform: translateY(-50%) scale(1.18); opacity: 1; }
            100% { transform: translateY(-50%) scale(1); opacity: 1; }
          }
          .contact-valid { animation: contact-valid-pop 0.35s cubic-bezier(0.22, 1, 0.36, 1) both; }
          label .contact-valid { animation-name: contact-valid-pop-flat; }
          @keyframes contact-valid-pop-flat {
            0% { transform: scale(0.3); opacity: 0; }
            65% { transform: scale(1.18); opacity: 1; }
            100% { transform: scale(1); opacity: 1; }
          }
          @keyframes contact-progress-shimmer {
            0% { left: -55%; }
            100% { left: 110%; }
          }
          .contact-progress-shimmer { animation: contact-progress-shimmer 1.9s ease-in-out infinite; }
          @keyframes contact-success-pop {
            0% { transform: scale(0.4); opacity: 0; }
            60% { transform: scale(1.12); opacity: 1; }
            100% { transform: scale(1); opacity: 1; }
          }
          .contact-success { animation: contact-success-pop 0.6s cubic-bezier(0.22, 1, 0.36, 1) both; }
          @keyframes contact-ring-draw {
            from { stroke-dashoffset: 264; }
            to { stroke-dashoffset: 0; }
          }
          .contact-ring { animation: contact-ring-draw 0.9s cubic-bezier(0.22, 1, 0.36, 1) 0.1s both; }
          @keyframes contact-check-draw {
            from { stroke-dashoffset: 24; }
            to { stroke-dashoffset: 0; }
          }
          .contact-check { animation: contact-check-draw 0.45s ease-out 0.55s both; }
          @keyframes contact-spark {
            0% { transform: translateY(4px) scale(0.4); opacity: 0; }
            45% { opacity: 1; }
            100% { transform: translateY(-12px) scale(1); opacity: 0; }
          }
          .contact-spark { animation: contact-spark 1.5s ease-out 0.5s both; }
          @media (prefers-reduced-motion: reduce) {
            .contact-step-forward, .contact-step-back, .contact-orb, .contact-dot,
            .contact-route, .contact-node, .contact-shine, .contact-float-chip,
            .contact-valid, .contact-progress-shimmer, .contact-success,
            .contact-ring, .contact-check, .contact-spark { animation: none !important; }
          }
        `}</style>
      </section>
    </>
  )
}
