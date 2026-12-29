import { useEffect, useId, useMemo, useRef, useState } from 'react'
import TerminalStyleNotch from './TerminalStyleNotch'

const DEFAULTS = {
  gates: '2',
  shifts: '3',
  days: '6',
  spotters: '3',
  checkins: '45',
  wage: '28',
  demurrage: 4,
}

function num(v) {
  if (v === '' || Number.isNaN(Number(v))) return 0
  return Number(v)
}

/** Fleet ROI model for labor, utilization, and delivery-efficiency savings. */
function computeSavings(inputs) {
  const gates = num(inputs.gates)
  const shifts = num(inputs.shifts)
  const days = num(inputs.days)
  const spotters = num(inputs.spotters)
  const checkins = num(inputs.checkins)
  const wage = num(inputs.wage)
  const demurrage = inputs.demurrage

  const annualHours = 8 * shifts * days * 52
  const gateLabor = gates * 2 * wage * annualHours
  const trafficLabor = (checkins > 50 ? 2 : 1) * 6 * shifts * days * 52 * wage
  const dispatchLabor = 1 * 8 * shifts * days * 52 * wage
  const spotterLeases = spotters * 4000 * 12
  const spotterWages = spotters * wage * annualHours
  const checkinDetention = checkins * 0.1 * 2 * 50 * 365
  const demurrageBase = 200000 + (demurrage - 1) * (1800000 / 9)

  const labor = (gateLabor + trafficLabor + dispatchLabor) * 0.25
  const spotter = (spotterLeases + spotterWages) * 0.25
  const detention = (checkinDetention + demurrageBase) * 0.2
  const total = labor + spotter + detention
  const costBase =
    gateLabor + trafficLabor + dispatchLabor + spotterLeases + spotterWages + checkinDetention + demurrageBase
  const pct = costBase === 0 ? 0 : Math.round((total / costBase) * 100)

  return {
    labor: Math.round(labor),
    spotter: Math.round(spotter),
    detention: Math.round(detention),
    total: Math.round(total),
    pct,
  }
}

function money(n) {
  const value = Number(n)
  return (Number.isFinite(value) ? value : 0).toLocaleString('en-US')
}

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/**
 * Smoothly tweens a displayed number toward its target value whenever the
 * target changes (ease-out, rAF-driven). Instant under reduced motion.
 * Always returns a finite number, so the UI can never show NaN.
 */
function useAnimatedNumber(target, duration = 650, active = true) {
  const safeTarget = Number.isFinite(Number(target)) ? Number(target) : 0
  const [display, setDisplay] = useState(active ? safeTarget : 0)
  const displayRef = useRef(active ? safeTarget : 0)
  const frameRef = useRef(null)

  useEffect(() => {
    if (!active) return undefined
    const from = displayRef.current
    if (from === safeTarget) return undefined
    if (prefersReducedMotion()) {
      displayRef.current = safeTarget
      setDisplay(safeTarget)
      return undefined
    }
    let start = null
    const tick = (now) => {
      if (start === null) start = now
      const progress = Math.min((now - start) / duration, 1)
      const eased = 1 - Math.pow(1 - progress, 3)
      const value = from + (safeTarget - from) * eased
      displayRef.current = value
      setDisplay(value)
      if (progress < 1) frameRef.current = requestAnimationFrame(tick)
    }
    frameRef.current = requestAnimationFrame(tick)
    return () => {
      if (frameRef.current) cancelAnimationFrame(frameRef.current)
    }
  }, [safeTarget, duration, active])

  return display
}

function SavingsRow({ label, detail, value, total, active = true, delay = 0 }) {
  const animated = useAnimatedNumber(value, 750, active)
  const share = total > 0 ? Math.min(100, Math.max(0, (value / total) * 100)) : 0
  return (
    <div
      className="group/row roi-layer -mx-3 rounded-[14px] px-3 py-2 transition duration-300 hover:bg-white/[0.06] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] motion-reduce:transition-none "
      style={{ '--roi-depth': 5, '--roi-delay': `${delay}ms` }}
    >
      <div className="flex items-baseline justify-between gap-4">
        <p className="m-0 min-w-0 text-[13px] leading-[1.4] text-white sm:text-[14px] lg:text-[15px]">
          {label}
          {detail ? <span className="text-white/50"> {detail}</span> : null}
        </p>
        <p className="m-0 shrink-0 font-head text-[17px] leading-none tabular-nums text-white sm:text-[19px] lg:text-[21px]">
          $ {money(Math.round(animated))}
        </p>
      </div>
      <div
        className="mt-2.5 h-[6px] overflow-hidden rounded-full bg-white/10 shadow-[inset_0_1px_2px_rgba(0,0,0,0.35)]"
        role="presentation"
        aria-hidden="true"
      >
        <div
          className="roi-bar relative h-full origin-left overflow-hidden rounded-full bg-gradient-to-r from-[#FF4B2B] via-[#ff6a3d] to-[#ffa25e] shadow-[0_0_12px_rgba(255,75,43,0.45)] transition-[width] duration-700 ease-out motion-reduce:transition-none"
          style={{ width: `${share}%`, '--roi-delay': `${delay}ms` }}
        />
      </div>
    </div>
  )
}

function onlyDigits(raw, maxLen) {
  return raw.replace(/\D/g, '').slice(0, maxLen)
}

function onlyDecimal(raw, maxLen) {
  const cleaned = raw.replace(/[^\d.]/g, '')
  const parts = cleaned.split('.')
  const next = parts.length > 1 ? `${parts[0]}.${parts.slice(1).join('')}` : parts[0]
  return next.slice(0, maxLen)
}

/** Terminal results notch — objectBoundingBox units so it scales with the card. */
const RESULTS_CLIP =
  'M0 0 L0.47596 0 A0.02261 0.0266 0 0 1 0.49426 0.01102 L0.50574 0.02974 A0.02258 0.02656 0 0 0 0.52404 0.04076 L0.87596 0.04076 A0.02258 0.02656 0 0 0 0.89426 0.02974 L0.90574 0.01102 A0.02276 0.02678 0 0 1 0.92404 0 L1 0 L1 1 L0 1 L0 0.77376 A0.0151 0.01777 0 0 1 0.00625 0.7594 L0.02839 0.7406 A0.01505 0.0177 0 0 0 0.03464 0.72624 L0.03464 0.47376 A0.01505 0.0177 0 0 0 0.02839 0.4594 L0.00625 0.4406 A0.01508 0.01774 0 0 1 0 0.42624 Z'

const FIELD_LABEL = 'mb-2 block text-[13px] font-medium text-[#052424]/75 transition-colors duration-200 group-focus-within:text-[#052424] md:text-[14px]'
const FIELD_BOX =
  'flex items-baseline gap-2 rounded-[12px] border border-[#052424]/12 bg-[#faf7f0] px-3.5 shadow-[inset_0_1px_2px_rgba(5,36,36,0.04)] transition duration-200 hover:border-[#052424]/30 hover:bg-white group-focus-within:-translate-y-0.5 group-focus-within:border-[#FF4B2B]/70 group-focus-within:bg-white group-focus-within:shadow-[0_10px_24px_-12px_rgba(255,75,43,0.45),0_0_0_3px_rgba(255,75,43,0.14)] motion-reduce:group-focus-within:translate-y-0'
const FIELD_INPUT =
  'w-full min-w-0 appearance-none border-0 bg-transparent py-3 text-[16px] font-medium tabular-nums tracking-[0.01em] text-[#052424] outline-none placeholder:font-normal placeholder:text-[#052424]/40 md:text-[16px]'

function Field({ id, label, value, onChange, placeholder, maxLength, inputMode = 'numeric', prefix, suffix }) {
  return (
    <div className="group relative flex min-w-0 flex-1 flex-col">
      <label className={FIELD_LABEL} htmlFor={id}>
        {label}
      </label>
      <div className={FIELD_BOX}>
        {prefix ? <span className="shrink-0 text-[14px] text-[#052424]/45 md:text-[15px]">{prefix}</span> : null}
        <input
          id={id}
          className={FIELD_INPUT}
          type="text"
          inputMode={inputMode}
          maxLength={maxLength}
          placeholder={placeholder}
          value={value}
          onChange={onChange}
        />
        {suffix ? (
          <span className="shrink-0 text-[12px] font-medium uppercase tracking-[0.06em] text-[#052424]/40">{suffix}</span>
        ) : null}
      </div>
    </div>
  )
}

function GroupHeading({ number, title }) {
  return (
    <div className="flex items-center gap-3">
      <span
        aria-hidden="true"
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#052424] text-[11px] font-bold tabular-nums text-white"
      >
        {number}
      </span>
      <h4 className="m-0 text-[12px] font-semibold uppercase tracking-[0.16em] text-[#052424]/70">{title}</h4>
      <span aria-hidden="true" className="h-px flex-1 bg-gradient-to-r from-[#052424]/15 to-transparent" />
    </div>
  )
}

const US_STATE_RATES = {
  AL: 0.16, AK: 0.082, AZ: 0.18, AR: 0.214, CA: 0.539, CO: 0.226, CT: 0.504, DE: 0.23, FL: 0.306,
  GA: 0.318, HI: 0.161, ID: 0.24, IL: 0.43, IN: 0.289, IA: 0.305, KS: 0.25, KY: 0.229, LA: 0.2,
  ME: 0.306, MD: 0.365, MA: 0.253, MI: 0.266, MN: 0.28, MS: 0.184, MO: 0.17, MT: 0.285, NE: 0.277,
  NV: 0.225, NH: 0.235, NJ: 0.236, NM: 0.22, NY: 0.216, NC: 0.332, ND: 0.236, OH: 0.283, OK: 0.21,
  OR: 0.36, PA: 0.578, RI: 0.33, SC: 0.18, SD: 0.28, TN: 0.27, TX: 0.2, UT: 0.247, VT: 0.305,
  VA: 0.28, WA: 0.494, WV: 0.328, WI: 0.313, WY: 0.24,
}

const US_STATES = Object.entries(US_STATE_RATES).sort(([a], [b]) => a.localeCompare(b))

function computeIFTA(inputs) {
  const selectedState = inputs.selectedState || 'PA'
  const rate = US_STATE_RATES[selectedState] || 0
  const miles = num(inputs.miles)
  const gallons = num(inputs.gallons)
  const avgMpg = num(inputs.avgMpg) || 1

  const fuelUsed = miles === 0 ? 0 : miles / avgMpg
  const stateTax = fuelUsed * rate
  const taxPerMile = miles === 0 ? 0 : stateTax / miles

  return {
    selectedState,
    rate,
    miles,
    gallons,
    avgMpg,
    fuelUsed,
    stateTax,
    taxPerMile,
    // Aliases the results panel reads — keep in sync with stateTax/miles above.
    totalTax: stateTax,
    totalMiles: miles,
  }
}

export default function TerminalStyleCalculator() {
  const clipId = useId().replace(/:/g, '')
  const glowId = `roi-glow-${clipId}`
  const resultsClipId = `roi-results-clip-${clipId}`

  const [gates, setGates] = useState(DEFAULTS.gates)
  const [shifts, setShifts] = useState(DEFAULTS.shifts)
  const [days, setDays] = useState(DEFAULTS.days)
  const [spotters, setSpotters] = useState(DEFAULTS.spotters)
  const [checkins, setCheckins] = useState(DEFAULTS.checkins)
  const [wage, setWage] = useState(DEFAULTS.wage)
  const [demurrage, setDemurrage] = useState(DEFAULTS.demurrage)
  const [email, setEmail] = useState('')
  const [submitted, setSubmitted] = useState(false)

  const results = useMemo(
    () => computeSavings({ gates, shifts, days, spotters, checkins, wage, demurrage }),
    [gates, shifts, days, spotters, checkins, wage, demurrage],
  )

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

  // After the entrance settles, drop entrance delays so parallax/hover stay snappy.
  const [settled, setSettled] = useState(false)
  useEffect(() => {
    if (!inView) return undefined
    const t = window.setTimeout(() => setSettled(true), 1900)
    return () => window.clearTimeout(t)
  }, [inView])

  const animatedTotal = useAnimatedNumber(results.total, 1100, inView)
  const animatedPct = useAnimatedNumber(results.pct, 1100, inView)

  /* Subtle scale pulse on the total when it changes significantly */
  const [totalPulse, setTotalPulse] = useState(0)
  const lastPulseValueRef = useRef(results.total)
  useEffect(() => {
    const last = lastPulseValueRef.current
    if (last > 0 && Math.abs(results.total - last) / last >= 0.02) {
      lastPulseValueRef.current = results.total
      if (!prefersReducedMotion()) setTotalPulse((n) => n + 1)
    }
  }, [results.total])

  const sliderPct = ((demurrage - 1) / 9) * 100
  const canSubmit = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
  const demurrageText = demurrage <= 3 ? `${demurrage}, Low` : demurrage <= 6 ? `${demurrage}, Medium` : `${demurrage}, High`

  /* ---- 3D tilt for the results panel (fine pointers only, motion-safe) ---- */
  const tiltRef = useRef(null)
  const formTiltRef = useRef(null)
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

  const runTiltLoop = () => {
    const el = tiltRef.current
    if (!el) return
    const current = tiltCurrentRef.current
    const target = tiltTargetRef.current
    current.rx += (target.rx - current.rx) * 0.12
    current.ry += (target.ry - current.ry) * 0.12
    el.style.transform = `perspective(1300px) rotateX(${current.rx.toFixed(3)}deg) rotateY(${current.ry.toFixed(3)}deg)`
    // Normalized pointer (-1..1) drives the inner parallax layers.
    el.style.setProperty('--roi-px', (current.ry / 3.5).toFixed(3))
    el.style.setProperty('--roi-py', (-current.rx / 3.5).toFixed(3))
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
    const MAX_TILT = 5
    tiltTargetRef.current = {
      rx: (0.5 - py) * MAX_TILT * 2 * 0.7,
      ry: (px - 0.5) * MAX_TILT * 2 * 0.7,
    }
    if (glareRef.current) {
      glareRef.current.style.background = `radial-gradient(ellipse 55% 45% at ${(px * 100).toFixed(1)}% ${(py * 100).toFixed(1)}%, rgba(255,255,255,0.13) 0%, rgba(255,255,255,0.04) 45%, transparent 70%)`
      glareRef.current.style.opacity = '1'
    }
    if (!tiltFrameRef.current) tiltFrameRef.current = requestAnimationFrame(runTiltLoop)
  }

  const handleTiltLeave = () => {
    tiltTargetRef.current = { rx: 0, ry: 0 }
    if (glareRef.current) glareRef.current.style.opacity = '0'
    if (!tiltFrameRef.current) tiltFrameRef.current = requestAnimationFrame(runTiltLoop)
  }

  /* Very subtle counter-tilt on the form card (desktop, fine pointers only)
     so the two columns feel like separate planes in 3D space. */
  const handleFormTiltMove = (event) => {
    if (prefersReducedMotion()) return
    if (!window.matchMedia('(hover: hover) and (pointer: fine) and (min-width: 1024px)').matches) return
    const el = formTiltRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const px = (event.clientX - rect.left) / rect.width
    const py = (event.clientY - rect.top) / rect.height
    el.style.transform = `perspective(1400px) rotateY(${((0.5 - px) * 2.4).toFixed(3)}deg) rotateX(${((py - 0.5) * 1.6).toFixed(3)}deg) translateY(-2px)`
  }

  const handleFormTiltLeave = () => {
    if (formTiltRef.current) formTiltRef.current.style.transform = ''
  }

  return (
    <>
      <TerminalStyleNotch />
      <section
        ref={sectionRef}
        id="calculator"
        aria-labelledby="calculator-heading"
        className={`relative z-20 overflow-x-clip bg-white px-5 text-[#052424] sm:px-6 lg:px-10 ${animReady ? 'roi-anim-ready' : ''} ${inView ? 'roi-inview' : ''} ${settled ? 'roi-settled' : ''}`}
      >
        <div className="mx-auto max-w-[1280px] pb-2 pt-16 sm:pt-20 lg:pt-24">
          <div className="mx-auto max-w-[820px] text-center">
            <p className="roi-enter inline-flex items-center gap-2.5 rounded-full border border-[#052424]/10 bg-[#faf7f0] px-4 py-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#5f6f6f] shadow-[0_1px_2px_rgba(5,36,36,0.05)]">
              <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-[#FF4B2B]" />
              Fleet Cost Calculator
            </p>
            <h2
              id="calculator-heading"
              style={{ '--roi-delay': '90ms' }}
              className="roi-enter mx-auto mt-5 max-w-[18ch] font-head text-[clamp(32px,5.2vw,56px)] font-semibold leading-[1.05] tracking-[-0.03em] text-[#052424]"
            >
              What&apos;s your fleet costing you?
            </h2>
            <p style={{ '--roi-delay': '180ms' }} className="roi-enter mx-auto mt-5 max-w-[62ch] text-[15px] leading-relaxed text-[#43534f] sm:text-[17px]">
              Tell us a little about your operation and see an estimate of what
              AtondaFleet could save your fleet each year — the numbers update as you type.
            </p>
          </div>
        </div>

        <div className="mx-auto flex max-w-[1280px] flex-col gap-8 pb-16 pt-10 sm:gap-10 sm:pb-20 sm:pt-12 lg:flex-row lg:items-stretch lg:gap-8 lg:pb-24 lg:pt-14 xl:gap-10">
          {/* Form */}
          <div className="flex min-w-0 flex-1 xl:min-w-[17.5rem]">
          <div
            ref={formTiltRef}
            onPointerMove={handleFormTiltMove}
            onPointerLeave={handleFormTiltLeave}
            className="roi-form-enter relative flex h-full w-full min-w-0 flex-col gap-7 overflow-hidden rounded-[22px] border border-[#052424]/10 bg-white p-6 shadow-[0_2px_10px_rgba(5,36,36,0.05),0_24px_50px_-28px_rgba(5,36,36,0.3)] transition-transform duration-300 ease-out will-change-transform motion-reduce:transition-none sm:p-8"
          >
            <span aria-hidden="true" className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-[#FF4B2B] via-[#ff8a5e] to-transparent" />
            <div>
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#5f6f6f]">Calculator</p>
              <h3 className="font-head text-[26px] font-semibold leading-tight tracking-[-0.02em] text-[#052424] sm:text-[30px] md:text-[34px]">
                Tell us about your fleet:
              </h3>
            </div>

            <div className="flex flex-col gap-7">
              <div className="roi-enter flex flex-col gap-5" style={{ '--roi-delay': '140ms' }}>
                <GroupHeading number="01" title="Your operation" />
                <div className="flex flex-col gap-5 md:flex-row md:gap-6">
                  <Field
                    id="roi-gates"
                    label="Number of terminals / depots"
                    value={gates}
                    placeholder="e.g. 2"
                    maxLength={3}
                    onChange={(e) => setGates(onlyDigits(e.target.value, 3))}
                  />
                  <Field
                    id="roi-shifts"
                    label="Shifts per day"
                    value={shifts}
                    placeholder="e.g. 3"
                    maxLength={2}
                    suffix="/ day"
                    onChange={(e) => setShifts(onlyDigits(e.target.value, 2))}
                  />
                </div>
                <div className="flex flex-col gap-5 md:flex-row md:gap-6">
                  <Field
                    id="roi-days"
                    label="Operating days per week"
                    value={days}
                    placeholder="e.g. 6"
                    maxLength={1}
                    suffix="/ week"
                    onChange={(e) => setDays(onlyDigits(e.target.value, 1))}
                  />
                  <Field
                    id="roi-spotters"
                    label="Drivers per shift"
                    value={spotters}
                    placeholder="e.g. 3"
                    maxLength={3}
                    suffix="/ shift"
                    onChange={(e) => setSpotters(onlyDigits(e.target.value, 3))}
                  />
                </div>
              </div>

              <div className="roi-enter flex flex-col gap-5" style={{ '--roi-delay': '250ms' }}>
                <GroupHeading number="02" title="Volume & cost" />
                <div className="flex flex-col gap-5 md:flex-row md:gap-6">
                  <Field
                    id="roi-checkins"
                    label="Loads / trips per day"
                    value={checkins}
                    placeholder="e.g. 45"
                    maxLength={5}
                    suffix="/ day"
                    onChange={(e) => setCheckins(onlyDigits(e.target.value, 5))}
                  />
                  <Field
                    id="roi-wage"
                    label="Blended hourly wage"
                    value={wage}
                    placeholder="Please Enter"
                    maxLength={6}
                    inputMode="decimal"
                    prefix="$"
                    suffix="/ hr"
                    onChange={(e) => setWage(onlyDecimal(e.target.value, 6))}
                  />
                </div>
              </div>

              <div className="roi-enter flex flex-col gap-5" style={{ '--roi-delay': '360ms' }}>
                <GroupHeading number="03" title="Idle time & late delivery" />
                <div className="flex flex-col gap-2">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <label className={FIELD_LABEL} htmlFor="roi-demurrage">
                      How significant are your annual idle-time and late-delivery costs?
                    </label>
                    <span className="rounded-full bg-[#052424] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.08em] tabular-nums text-white shadow-[0_6px_16px_-6px_rgba(5,36,36,0.6)]">
                      {demurrageText}
                    </span>
                  </div>
                  <div className="flex flex-col gap-2.5 py-3">
                    <input
                      id="roi-demurrage"
                      type="range"
                      min={1}
                      max={10}
                      step={1}
                      value={demurrage}
                      aria-valuemin={1}
                      aria-valuemax={10}
                      aria-valuenow={demurrage}
                      aria-valuetext={demurrageText}
                      aria-label="Demurrage volume from low to high"
                      onChange={(e) => setDemurrage(Number(e.target.value))}
                      className="roi-slider -my-3 h-11 w-full cursor-pointer appearance-none rounded-full"
                      style={{
                        background: `linear-gradient(to right, #FF4B2B 0%, #ff7a45 ${sliderPct}%, rgba(5,36,36,0.14) ${sliderPct}%, rgba(5,36,36,0.14) 100%)`,
                        backgroundSize: '100% 6px',
                        backgroundRepeat: 'no-repeat',
                        backgroundPosition: 'center',
                      }}
                    />
                    <div className="flex justify-between pt-1 text-[11px] tracking-[0.18em]">
                      <span className="text-[#7F7F7F]">1 - LOW</span>
                      <span className="text-[#052424]">5 - MEDIUM</span>
                      <span className="text-[#7F7F7F]">10 - HIGH</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
          </div>

          {/* Results — 3D tilting notch card */}
          <div
           
            className="min-w-0 flex-1 lg:min-w-[20rem] -mx-5 w-[calc(100%+2.5rem)] sm:-mx-6 sm:w-[calc(100%+3rem)] lg:mx-0 lg:w-full"
            onPointerMove={handleTiltMove}
            onPointerLeave={handleTiltLeave}
          >
            <div className="roi-panel-enter relative h-full">
            <div
              ref={tiltRef}
              className="relative h-full will-change-transform"
              style={{ transformStyle: 'preserve-3d', '--roi-px': 0, '--roi-py': 0 }}
            >
              {/* Soft floor shadow that sits behind the panel in 3D space */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-6 bottom-2 top-10 rounded-[28px] bg-[#052424]/35 blur-2xl"
                style={{ transform: 'translateZ(-60px) translateY(22px)' }}
              />
              <svg width="0" height="0" className="absolute" aria-hidden="true">
                <defs>
                  <clipPath id={resultsClipId} clipPathUnits="objectBoundingBox">
                    <path d={RESULTS_CLIP} />
                  </clipPath>
                </defs>
              </svg>
              <div
                className="relative h-full overflow-hidden text-white"
                style={{
                  clipPath: `url(#${resultsClipId})`,
                  WebkitClipPath: `url(#${resultsClipId})`,
                  background: 'linear-gradient(160deg, #0a2e2e 0%, #052424 42%, #031616 100%)',
                }}
              >
                <div
                  className="pointer-events-none absolute inset-0"
                  aria-hidden="true"
                  style={{
                    background:
                      'radial-gradient(ellipse 80% 40% at 72% 8%, rgba(255,75,43,0.2) 0%, transparent 70%), radial-gradient(ellipse 60% 50% at 10% 90%, rgba(255,75,43,0.07) 0%, transparent 60%)',
                  }}
                />
                {/* Fine dot grid for depth */}
                <div
                  className="roi-layer pointer-events-none absolute inset-0 opacity-[0.16]"
                  style={{ '--roi-depth': -8 }}
                  aria-hidden="true"
                  style={{
                    backgroundImage: 'radial-gradient(rgba(255,255,255,0.5) 1px, transparent 1px)',
                    backgroundSize: '26px 26px',
                    maskImage: 'linear-gradient(200deg, black 0%, transparent 55%)',
                    WebkitMaskImage: 'linear-gradient(200deg, black 0%, transparent 55%)',
                  }}
                />
                {/* Pointer-tracking glare */}
                <div
                  ref={glareRef}
                  className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 motion-reduce:hidden"
                  aria-hidden="true"
                />
                {/* Ambient depth: drifting gradient orbs (deepest parallax layer) */}
                <div aria-hidden="true" className="roi-layer pointer-events-none absolute inset-0" style={{ '--roi-depth': -14 }}>
                  <div className="roi-orb absolute -right-16 top-6 h-56 w-56 rounded-full bg-[#FF4B2B]/20 blur-3xl" />
                  <div className="roi-orb roi-orb-slow absolute -left-20 bottom-10 h-64 w-64 rounded-full bg-[#1d6a5f]/35 blur-3xl" />
                </div>
                {/* Slow sheen sweep across the panel */}
                <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
                  <div className="roi-sheen absolute inset-y-[-20%] left-0 w-1/3 bg-gradient-to-r from-transparent via-white/[0.07] to-transparent" />
                </div>
                {/* Floating glass chips at different depths */}
                <div aria-hidden="true" className="roi-layer pointer-events-none absolute inset-0 z-[1]" style={{ '--roi-depth': 16 }}>
                  <span className="roi-chip absolute left-5 top-[21%] hidden h-10 w-10 items-center justify-center rounded-[12px] border border-white/20 bg-white/10 font-head text-[16px] text-white/85 shadow-[0_14px_30px_-12px_rgba(0,0,0,0.55)] backdrop-blur-md sm:flex">$</span>
                  <span className="roi-chip roi-chip-b absolute bottom-[30%] right-5 hidden h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-white/10 text-[13px] font-bold text-white/85 shadow-[0_14px_30px_-12px_rgba(0,0,0,0.55)] backdrop-blur-md lg:flex">%</span>
                  <span className="roi-chip roi-chip-c absolute right-[16%] top-[13%] hidden h-8 w-8 items-center justify-center rounded-[10px] border border-[#FF4B2B]/40 bg-[#FF4B2B]/20 text-[14px] font-bold text-[#ffb59f] shadow-[0_14px_30px_-12px_rgba(255,75,43,0.7)] backdrop-blur-md lg:flex">↗</span>
                </div>
                {/* Animated dashed route line */}
                <svg aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full opacity-70" viewBox="0 0 866 736" preserveAspectRatio="none">
                  <path
                    className="roi-route"
                    d="M-20 640 C 180 560, 300 680, 470 590 S 760 470, 900 520"
                    fill="none"
                    stroke="#FF4B2B"
                    strokeOpacity="0.28"
                    strokeWidth="1.5"
                    strokeDasharray="7 9"
                    strokeLinecap="round"
                  />
                </svg>
                <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 866 736" preserveAspectRatio="none" aria-hidden="true">
                  <defs>
                    <filter id={glowId} x="0" y="0" width="155" height="89" filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
                      <feGaussianBlur stdDeviation="17" />
                    </filter>
                  </defs>
                  <path
                    fillOpacity="0.35"
                    filter={`url(#${glowId})`}
                    d="M55.1257 34C40.6277 34 34 36.52 34 44.5C34 54.16 38.9708 55 55.1257 55C78.4606 55 121.817 45.34 120.988 44.5C119.817 43.312 78.4606 34 55.1257 34Z"
                    fill="#FF4B2B"
                    transform="translate(752 145)"
                  />
                  <path
                    d="M 0,221.4 L 22.5,205.4 A 86.47,86.47 0 0 1 72.61,189.4 L 866,189.4"
                    stroke="#FF4B2B"
                    fill="none"
                    strokeOpacity="0.22"
                    strokeWidth="1"
                  />
                </svg>

                <div className="relative z-[2] flex h-full flex-col gap-7 px-5 pb-8 pt-12 sm:gap-8 sm:px-7 sm:pb-9 sm:pt-16 lg:px-9 lg:pb-10 lg:pt-[4.5rem] xl:px-10">
                  {/* Header — title left, total right */}
                  <div className="roi-layer roi-enter flex flex-col gap-4 sm:flex-row lg:flex-col xl:flex-row sm:items-start sm:justify-between sm:gap-6" style={{ '--roi-depth': 9, '--roi-delay': '160ms' }}>
                    <div className="font-head text-[22px] leading-[1.15] tracking-[-0.02em] sm:text-[28px] lg:text-[34px] xl:text-[38px]">
                      <span className="block text-white">With AtondaFleet</span>
                      <span className="mt-1 block text-white/55">your fleet saves</span>
                    </div>
                    <div className="relative shrink-0 sm:text-right">
                      <span aria-hidden="true" className="roi-total-glow pointer-events-none absolute left-1/2 top-1/2 h-24 w-56 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#FF4B2B]/25 blur-2xl" />
                      <p
                        aria-live="polite"
                        aria-label={`Estimated annual savings: $${money(results.total)}`}
                        className="m-0 font-head text-[34px] leading-none tracking-[-0.02em] tabular-nums text-white [text-shadow:0_10px_30px_rgba(255,75,43,0.25)] sm:text-[42px] lg:text-[48px] xl:text-[54px]"
                      >
                        <span key={totalPulse} className={totalPulse ? 'roi-total-pulse inline-block' : 'inline-block'}>
                          $ {money(Math.round(animatedTotal))}
                        </span>
                      </p>
                      <p className="mt-2 text-[13px] uppercase tracking-[0.14em] text-white/55 sm:text-[14px]">
                        estimated per year
                      </p>
                    </div>
                  </div>

                  {/* Category breakdown with proportional bars */}
                  <div className="roi-enter flex flex-col gap-4" style={{ '--roi-delay': '280ms' }}>
                    <p className="m-0 font-head text-[14px] text-white sm:text-[15px] lg:text-[17px]">
                      Estimated annual savings by category:
                    </p>
                    <div className="flex flex-col gap-5">
                      <SavingsRow label="Labor Savings" detail="(Dispatch, Ops, Compliance)" value={results.labor} total={results.total} active={inView} delay={380} />
                      <SavingsRow label="Driver & Asset Savings" detail="(Wages and Unit Leases)" value={results.spotter} total={results.total} active={inView} delay={500} />
                      <SavingsRow label="Idle & Late-Delivery Savings" value={results.detention} total={results.total} active={inView} delay={620} />
                    </div>
                  </div>

                  {/* Lead form */}
                  <div className="roi-layer roi-enter mt-auto rounded-[16px] border border-white/10 bg-white/[0.05] p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-sm sm:p-6 lg:p-7" style={{ '--roi-depth': 3, '--roi-delay': '720ms' }}>
                    {submitted ? (
                      <p className="m-0 text-center text-[14px] text-[#FF4B2B] sm:text-[15px]">
                        Thanks — we've prefilled your email in the contact form below. Complete it and a fleet expert will follow up.
                      </p>
                    ) : (
                      <>
                        <div className="mb-5 grid gap-3 sm:mb-6 md:grid-cols-[minmax(0,11rem)_1fr] md:items-start md:gap-8 lg:gap-10">
                          <p className="m-0 font-head text-[16px] leading-snug text-white sm:text-[17px] lg:text-[18px]">
                            Want to know more?
                          </p>
                          <p className="m-0 max-w-[42ch] text-[12px] leading-[1.55] text-white/55 sm:text-[13px] lg:text-[14px]">
                            Enter your work email below if you would like to run a custom ROI analysis with one of our
                            fleet experts.
                          </p>
                        </div>

                        <form
                          className="flex flex-col gap-4 sm:flex-row sm:items-end sm:gap-5"
                          onSubmit={(e) => {
                            e.preventDefault()
                            if (!canSubmit) return
                            /* No ROI-lead endpoint exists: hand the email to the
                               real contact form (prefilled) instead of faking success. */
                            try { window.sessionStorage.setItem('atonda-roi-email', email.trim()) } catch { /* private mode */ }
                            setSubmitted(true)
                            document.getElementById('contact')?.scrollIntoView({ behavior: 'smooth' })
                          }}
                        >
                          <div className="min-w-0 flex-1">
                            <label className="mb-1.5 block text-[12px] text-white/80 sm:text-[13px]" htmlFor="roi-email">
                              Work Email
                            </label>
                            <input
                              id="roi-email"
                              type="email"
                              required
                              autoComplete="email"
                              placeholder="name@email.com"
                              value={email}
                              onChange={(e) => setEmail(e.target.value)}
                              className="w-full rounded-[10px] border border-white/15 bg-white/[0.06] px-3.5 py-3 text-[16px] text-white sm:text-[14px] outline-none transition placeholder:text-white/45 hover:border-white/35 hover:bg-white/[0.09] focus:border-[#FF4B2B] focus:bg-white/[0.09] focus:shadow-[0_0_0_3px_rgba(255,75,43,0.22)]"
                            />
                          </div>
                          <button
                            type="submit"
                            disabled={!canSubmit}
                            className="group/submit relative h-[48px] w-full shrink-0 overflow-hidden rounded-[10px] bg-[#FF4B2B] px-8 font-mono text-[11px] font-semibold uppercase tracking-[0.22em] text-white shadow-[0_12px_28px_-10px_rgba(255,75,43,0.75)] transition enabled:hover:-translate-y-0.5 enabled:hover:bg-[#ff5c3a] enabled:active:translate-y-0 enabled:active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none sm:w-auto sm:min-w-[9.5rem]"
                          >
                            <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 w-1/2 -translate-x-[220%] -skew-x-[20deg] bg-gradient-to-r from-transparent via-white/35 to-transparent transition-transform duration-700 ease-out group-hover/submit:translate-x-[320%] motion-reduce:hidden" />
                            <span className="relative">SUBMIT</span>
                          </button>
                        </form>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* Floating savings badge — sits in front of the panel in 3D space */}
              <div
                aria-hidden="true"
                className="roi-float-badge pointer-events-none absolute -top-4 right-5 z-10 sm:right-7 lg:right-9"
                style={{ transform: 'translate3d(calc(var(--roi-px, 0) * 10px), calc(var(--roi-py, 0) * 7px), 56px)' }}
              >
                <div className="flex items-center gap-2.5 rounded-full border border-white/25 bg-gradient-to-br from-[#FF4B2B] to-[#e83a1d] py-2 pl-3 pr-4 shadow-[0_18px_36px_-12px_rgba(255,75,43,0.8)]">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white/20 text-[13px] font-bold text-white">
                    ↓
                  </span>
                  <span className="text-[12px] font-semibold uppercase tracking-[0.1em] text-white/85">
                    Est. savings
                  </span>
                  <span className="font-head text-[18px] leading-none tabular-nums text-white">
                    {Math.round(animatedPct)}%
                  </span>
                </div>
              </div>
            </div>
            </div>
          </div>
        </div>

        <style>{`
          @keyframes roi-badge-float {
            0%, 100% { margin-top: 0; }
            50% { margin-top: -7px; }
          }
          .roi-float-badge {
            animation: roi-badge-float 4.5s ease-in-out infinite;
          }
          @media (prefers-reduced-motion: reduce) {
            .roi-float-badge { animation: none; }
          }
          .roi-slider::-webkit-slider-thumb {
            -webkit-appearance: none;
            appearance: none;
            width: 22px;
            height: 22px;
            border-radius: 50%;
            background: #052424;
            border: 3px solid #fff;
            box-shadow: 0 2px 8px rgba(5, 36, 36, 0.35), 0 0 0 1px rgba(5, 36, 36, 0.25);
            cursor: pointer;
            margin-top: -8px;
            transition: transform 0.15s ease, box-shadow 0.15s ease;
          }
          .roi-slider::-webkit-slider-runnable-track {
            height: 6px;
            border-radius: 999px;
          }
          .roi-slider::-moz-range-thumb {
            width: 16px;
            height: 16px;
            border-radius: 50%;
            background: #052424;
            border: 3px solid #fff;
            box-shadow: 0 2px 8px rgba(5, 36, 36, 0.35);
            cursor: pointer;
          }
          .roi-slider::-moz-range-track {
            height: 6px;
            border-radius: 999px;
            background: rgba(5, 36, 36, 0.14);
          }
          .roi-slider:hover::-webkit-slider-thumb,
          .roi-slider:focus-visible::-webkit-slider-thumb {
            transform: scale(1.12);
            box-shadow: 0 4px 14px rgba(255, 75, 43, 0.45), 0 0 0 1px rgba(5, 36, 36, 0.25);
          }
          .roi-slider:focus-visible {
            outline: 2px solid #FF4B2B;
            outline-offset: 6px;
            border-radius: 999px;
          }
          @media (prefers-reduced-motion: reduce) {
            .roi-slider::-webkit-slider-thumb { transition: none; }
          }
          .roi-slider:active::-webkit-slider-thumb { transform: scale(1.28); }
          .roi-slider:active::-moz-range-thumb { transform: scale(1.2); }

          /* ---- Round 8: entrance choreography (only when JS armed it) ---- */
          .roi-anim-ready .roi-enter {
            transition: opacity 0.85s cubic-bezier(0.22, 1, 0.36, 1), transform 0.85s cubic-bezier(0.22, 1, 0.36, 1);
            transition-delay: var(--roi-delay, 0ms);
          }
          .roi-anim-ready:not(.roi-inview) .roi-enter {
            opacity: 0;
            transform: translateY(22px);
          }
          .roi-anim-ready .roi-panel-enter {
            transition: opacity 1.1s cubic-bezier(0.22, 1, 0.36, 1) 120ms, transform 1.1s cubic-bezier(0.22, 1, 0.36, 1) 120ms;
          }
          .roi-anim-ready:not(.roi-inview) .roi-panel-enter {
            opacity: 0.3;
            transform: perspective(1300px) rotateY(-9deg) rotateX(5deg) translateY(30px) scale(0.97);
          }
          .roi-anim-ready .roi-form-enter {
            transition: transform 1s cubic-bezier(0.22, 1, 0.36, 1) 60ms, opacity 1s ease 60ms;
          }
          .roi-anim-ready:not(.roi-inview) .roi-form-enter {
            opacity: 0.35;
            transform: perspective(1400px) rotateY(5deg) translateX(-26px) translateY(18px);
          }
          /* Breakdown bars grow in, staggered via --roi-delay */
          .roi-anim-ready:not(.roi-inview) .roi-bar { transform: scaleX(0); }
          .roi-anim-ready.roi-inview .roi-bar {
            animation: roi-bar-grow 0.95s cubic-bezier(0.22, 1, 0.36, 1) both;
            animation-delay: var(--roi-delay, 0ms);
          }
          @keyframes roi-bar-grow {
            from { transform: scaleX(0); }
            to { transform: scaleX(1); }
          }
          /* Bar shimmer on row hover */
          .roi-bar::after {
            content: '';
            position: absolute;
            inset: 0;
            background: linear-gradient(100deg, transparent 20%, rgba(255,255,255,0.55) 50%, transparent 80%);
            transform: translateX(-110%);
          }
          .group\/row:hover .roi-bar::after {
            transition: transform 0.8s ease;
            transform: translateX(110%);
          }

          /* ---- Parallax depth layers (driven by --roi-px / --roi-py) ---- */
          .roi-layer {
            transform: translate3d(calc(var(--roi-px, 0) * var(--roi-depth, 0) * 1px), calc(var(--roi-py, 0) * var(--roi-depth, 0) * 0.7px), 0);
          }
          /* Entrance transform must win over parallax until settled */
          .roi-anim-ready:not(.roi-inview) .roi-enter.roi-layer { transform: translateY(22px); }

          /* ---- Ambient motion ---- */
          @keyframes roi-chip-float {
            0%, 100% { transform: translateY(0) rotate(-2deg); }
            50% { transform: translateY(-10px) rotate(3deg); }
          }
          .roi-chip { animation: roi-chip-float 5.5s ease-in-out infinite; }
          .roi-chip-b { animation-duration: 6.8s; animation-delay: -2s; }
          .roi-chip-c { animation-duration: 4.6s; animation-delay: -1.2s; }
          @keyframes roi-orb-drift {
            0%, 100% { transform: translate(0, 0) scale(1); }
            50% { transform: translate(-26px, 18px) scale(1.12); }
          }
          .roi-orb { animation: roi-orb-drift 11s ease-in-out infinite; }
          .roi-orb-slow { animation-duration: 15s; animation-direction: reverse; }
          @keyframes roi-sheen-sweep {
            0% { transform: translateX(-160%) skewX(-14deg); }
            55%, 100% { transform: translateX(460%) skewX(-14deg); }
          }
          .roi-sheen { animation: roi-sheen-sweep 7.5s ease-in-out infinite; }
          @keyframes roi-glow-pulse {
            0%, 100% { opacity: 0.55; transform: translate(-50%, -50%) scale(1); }
            50% { opacity: 0.95; transform: translate(-50%, -50%) scale(1.14); }
          }
          .roi-total-glow { animation: roi-glow-pulse 4.2s ease-in-out infinite; }
          @keyframes roi-route-dash {
            to { stroke-dashoffset: -320; }
          }
          .roi-route { animation: roi-route-dash 14s linear infinite; }
          @keyframes roi-total-pulse {
            0% { transform: scale(1); }
            35% { transform: scale(1.045); }
            100% { transform: scale(1); }
          }
          .roi-total-pulse { animation: roi-total-pulse 0.55s cubic-bezier(0.22, 1, 0.36, 1); }
          /* Entrance done: remove delays so parallax + counter-tilt are instant */
          .roi-settled .roi-enter { transition-delay: 0ms; transition-duration: 0.35s; }
          .roi-settled .roi-enter.roi-layer { transition: opacity 0.35s ease, background-color 0.3s ease; }
          .roi-settled .roi-panel-enter { transition: none; }
          .roi-settled .roi-form-enter { transition: transform 0.3s ease-out; }
          /* Pause ambient loops until the section is on screen */
          .roi-anim-ready:not(.roi-inview) .roi-chip,
          .roi-anim-ready:not(.roi-inview) .roi-orb,
          .roi-anim-ready:not(.roi-inview) .roi-sheen,
          .roi-anim-ready:not(.roi-inview) .roi-route,
          .roi-anim-ready:not(.roi-inview) .roi-total-glow,
          .roi-anim-ready:not(.roi-inview) .roi-float-badge {
            animation-play-state: paused;
          }
          @media (prefers-reduced-motion: reduce) {
            .roi-enter, .roi-panel-enter, .roi-form-enter, .roi-bar { transition: none !important; animation: none !important; }
            .roi-chip, .roi-orb, .roi-sheen, .roi-route, .roi-total-glow, .roi-total-pulse { animation: none !important; }
            .roi-layer { transform: none !important; }
            .roi-bar::after { display: none; }
          }
        `}</style>
      </section>
    </>
  )
}

function IFTAFormCard() {
  const [selectedState, setSelectedState] = useState('PA')
  const [stateMiles, setStateMiles] = useState('3100')
  const [gallons, setGallons] = useState('4400')
  const [avgMpg, setAvgMpg] = useState('7.5')

  const ifta = useMemo(
    () => computeIFTA({ selectedState, miles: stateMiles, gallons, avgMpg }),
    [selectedState, stateMiles, gallons, avgMpg],
  )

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

  const [settled, setSettled] = useState(false)
  useEffect(() => {
    if (!inView) return undefined
    const t = window.setTimeout(() => setSettled(true), 1900)
    return () => window.clearTimeout(t)
  }, [inView])

  /* Animated numbers — count up on first view, tween on input change */
  const animatedTax = useAnimatedNumber(ifta.totalTax, 1100, inView)
  const animatedMiles = useAnimatedNumber(ifta.totalMiles, 1100, inView)
  const animatedPerMile = useAnimatedNumber(ifta.taxPerMile * 1000, 900, inView) / 1000
  const animatedRate = useAnimatedNumber(ifta.rate * 1000, 900, inView) / 1000
  const animatedFuelUsed = useAnimatedNumber(ifta.fuelUsed, 900, inView)
  const animatedGallons = useAnimatedNumber(ifta.gallons, 900, inView)

  /* Subtle scale pulse on the tax total when it changes significantly */
  const [taxPulse, setTaxPulse] = useState(0)
  const lastTaxRef = useRef(ifta.totalTax)
  useEffect(() => {
    const last = lastTaxRef.current
    if (last > 0 && Math.abs(ifta.totalTax - last) / last >= 0.02) {
      lastTaxRef.current = ifta.totalTax
      if (!prefersReducedMotion()) setTaxPulse((n) => n + 1)
    }
  }, [ifta.totalTax])

  /* Fuel used as a share of fuel purchased (visual only, from existing values) */
  const fuelShare = ifta.gallons > 0 ? Math.min(100, Math.max(0, (ifta.fuelUsed / ifta.gallons) * 100)) : 0

  /* ---- 3D tilt for the results panel (fine pointers only, motion-safe) ---- */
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

  const runTiltLoop = () => {
    const el = tiltRef.current
    if (!el) return
    const current = tiltCurrentRef.current
    const target = tiltTargetRef.current
    current.rx += (target.rx - current.rx) * 0.12
    current.ry += (target.ry - current.ry) * 0.12
    el.style.transform = `perspective(1300px) rotateX(${current.rx.toFixed(3)}deg) rotateY(${current.ry.toFixed(3)}deg)`
    el.style.setProperty('--ifta-px', (current.ry / 3.5).toFixed(3))
    el.style.setProperty('--ifta-py', (-current.rx / 3.5).toFixed(3))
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
      rx: (0.5 - py) * 7,
      ry: (px - 0.5) * 7,
    }
    if (glareRef.current) {
      glareRef.current.style.background = `radial-gradient(ellipse 55% 45% at ${(px * 100).toFixed(1)}% ${(py * 100).toFixed(1)}%, rgba(255,255,255,0.13) 0%, rgba(255,255,255,0.04) 45%, transparent 70%)`
      glareRef.current.style.opacity = '1'
    }
    if (!tiltFrameRef.current) tiltFrameRef.current = requestAnimationFrame(runTiltLoop)
  }

  const handleTiltLeave = () => {
    tiltTargetRef.current = { rx: 0, ry: 0 }
    if (glareRef.current) glareRef.current.style.opacity = '0'
    if (!tiltFrameRef.current) tiltFrameRef.current = requestAnimationFrame(runTiltLoop)
  }

  const summaryRows = [
    ['Selected rate', `$${animatedRate.toFixed(3)} / gallon`],
    ['Estimated fuel use', `${money(Math.round(animatedFuelUsed))} gallons`],
    ['Fuel purchased', `${money(Math.round(animatedGallons))} gallons`],
    ['Per-mile tax estimate', `$${animatedPerMile.toFixed(3)}`],
  ]

  return (
    <section
      ref={sectionRef}
      id="ifta-calculator"
      aria-labelledby="ifta-heading"
      className={`relative z-20 overflow-x-clip bg-[#f7f5f1] px-5 text-[#052424] sm:px-6 lg:px-10 ${animReady ? 'ifta-anim-ready' : ''} ${inView ? 'ifta-inview' : ''} ${settled ? 'ifta-settled' : ''}`}
    >
      <div className="mx-auto max-w-[1280px] pb-16 pt-16 sm:pb-20 sm:pt-20 lg:pb-24 lg:pt-24">
        <div className="mx-auto max-w-[820px] text-center">
          <p className="ifta-enter inline-flex items-center gap-2.5 rounded-full border border-[#052424]/10 bg-white px-4 py-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#5f6f6f] shadow-[0_1px_2px_rgba(5,36,36,0.05)]">
            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-[#FF4B2B]" />
            Standard IFTA Calculator
          </p>
          <h2
            id="ifta-heading"
            style={{ '--ifta-delay': '90ms' }}
            className="ifta-enter mx-auto mt-5 max-w-[20ch] font-head text-[clamp(32px,5.2vw,56px)] font-semibold leading-[1.05] tracking-[-0.03em] text-[#052424]"
          >
            Estimate fuel tax by jurisdiction using the U.S. IFTA method.
          </h2>
          <p style={{ '--ifta-delay': '180ms' }} className="ifta-enter mx-auto mt-5 max-w-[62ch] text-[15px] leading-relaxed text-[#43534f] sm:text-[17px]">
            Pick a state, enter the miles you drove there and your fuel figures —
            the estimated tax updates as you type.
          </p>
        </div>

        <div className="mt-10 grid gap-8 sm:mt-12 lg:mt-14 lg:grid-cols-[0.95fr_1.05fr] lg:items-stretch lg:gap-8 xl:gap-10">
          {/* Form */}
          <div className="flex min-w-0">
            <div className="ifta-form-enter relative flex h-full w-full min-w-0 flex-col gap-7 overflow-hidden rounded-[22px] border border-[#052424]/10 bg-white p-6 shadow-[0_2px_10px_rgba(5,36,36,0.05),0_24px_50px_-28px_rgba(5,36,36,0.3)] sm:p-8">
              <span aria-hidden="true" className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-[#FF4B2B] via-[#ff8a5e] to-transparent" />
              <div>
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#5f6f6f]">Calculator</p>
                <h3 className="font-head text-[26px] font-semibold leading-tight tracking-[-0.02em] text-[#052424] sm:text-[30px] md:text-[34px]">
                  Your route, your numbers:
                </h3>
              </div>

              <div className="ifta-enter flex flex-col gap-5" style={{ '--ifta-delay': '140ms' }}>
                <GroupHeading number="01" title="Jurisdiction" />
                <div>
                  <label className={FIELD_LABEL} htmlFor="ifta-state-select">
                    Select state
                  </label>
                  <div className="group relative">
                    <div className={FIELD_BOX}>
                      <select
                        id="ifta-state-select"
                        value={selectedState}
                        onChange={(e) => setSelectedState(e.target.value)}
                        className="w-full cursor-pointer appearance-none border-0 bg-transparent py-3 pr-8 text-[16px] font-medium text-[#052424] outline-none md:text-[16px]"
                      >
                        {US_STATES.map(([state]) => (
                          <option key={state} value={state}>{state}</option>
                        ))}
                      </select>
                      <span
                        className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-[#052424]/60 transition duration-200 group-hover:text-[#FF4B2B] group-focus-within:rotate-180 group-focus-within:text-[#FF4B2B] motion-reduce:transition-none"
                        aria-hidden="true"
                      >
                        ▾
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="ifta-enter flex flex-col gap-5" style={{ '--ifta-delay': '250ms' }}>
                <GroupHeading number="02" title="Miles & fuel" />
                <div className="grid gap-5 md:grid-cols-2 md:gap-6">
                  <Field
                    id="ifta-state-miles"
                    label={`${selectedState} miles`}
                    value={stateMiles}
                    placeholder="e.g. 3100"
                    maxLength={6}
                    suffix="mi"
                    onChange={(e) => setStateMiles(onlyDigits(e.target.value, 6))}
                  />
                  <Field
                    id="ifta-gallons"
                    label="Fuel gallons"
                    value={gallons}
                    placeholder="e.g. 4400"
                    maxLength={7}
                    suffix="gal"
                    onChange={(e) => setGallons(onlyDigits(e.target.value, 7))}
                  />
                  <Field
                    id="ifta-mpg"
                    label="Avg. MPG"
                    value={avgMpg}
                    placeholder="e.g. 7.5"
                    maxLength={5}
                    inputMode="decimal"
                    suffix="mpg"
                    onChange={(e) => setAvgMpg(onlyDecimal(e.target.value, 5))}
                  />
                  <div className="flex flex-col">
                    <p className={FIELD_LABEL}>Estimated fuel use</p>
                    <div className="flex flex-1 items-baseline gap-2 rounded-[12px] border border-dashed border-[#052424]/15 bg-[#faf7f0] px-3.5 py-3">
                      <p className="m-0 text-[15px] font-medium tabular-nums text-[#052424] md:text-[16px]">
                        {money(Math.round(animatedFuelUsed))} <span className="font-normal text-[#052424]/55">gallons</span>
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div
                className="ifta-enter mt-auto flex gap-3 rounded-[14px] border border-[#052424]/8 bg-[#faf7f0] px-4 py-3.5 text-[12.5px] leading-relaxed text-[#43534f]"
                style={{ '--ifta-delay': '360ms' }}
              >
                <span aria-hidden="true" className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#052424] text-[11px] font-bold text-white">
                  i
                </span>
                <p className="m-0">
                  Standard IFTA approach: choose the state, enter miles traveled there, and the calculator estimates the tax due using that jurisdiction’s rate.
                </p>
              </div>
            </div>
          </div>

          {/* Results — 3D tilting dark panel */}
          <div
           
            className="min-w-0"
            onPointerMove={handleTiltMove}
            onPointerLeave={handleTiltLeave}
          >
            <div className="ifta-panel-enter relative h-full">
              <div
                ref={tiltRef}
                className="relative h-full will-change-transform"
                style={{ transformStyle: 'preserve-3d', '--ifta-px': 0, '--ifta-py': 0 }}
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-6 bottom-2 top-10 rounded-[28px] bg-[#052424]/35 blur-2xl"
                  style={{ transform: 'translateZ(-60px) translateY(22px)' }}
                />
                <div
                  className="relative h-full overflow-hidden rounded-[22px] text-white"
                  style={{ background: 'linear-gradient(160deg, #0a2e2e 0%, #052424 42%, #031616 100%)' }}
                >
                  <div
                    className="pointer-events-none absolute inset-0"
                    aria-hidden="true"
                    style={{
                      background:
                        'radial-gradient(ellipse 80% 40% at 72% 8%, rgba(255,75,43,0.2) 0%, transparent 70%), radial-gradient(ellipse 60% 50% at 10% 90%, rgba(255,75,43,0.07) 0%, transparent 60%)',
                    }}
                  />
                  <div
                    className="ifta-layer pointer-events-none absolute inset-0 opacity-[0.16]"
                    aria-hidden="true"
                    style={{
                      '--ifta-depth': -8,
                      backgroundImage: 'radial-gradient(rgba(255,255,255,0.5) 1px, transparent 1px)',
                      backgroundSize: '26px 26px',
                      maskImage: 'linear-gradient(200deg, black 0%, transparent 55%)',
                      WebkitMaskImage: 'linear-gradient(200deg, black 0%, transparent 55%)',
                    }}
                  />
                  <div
                    ref={glareRef}
                    className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 motion-reduce:hidden"
                    aria-hidden="true"
                  />
                  <div aria-hidden="true" className="ifta-layer pointer-events-none absolute inset-0" style={{ '--ifta-depth': -14 }}>
                    <div className="ifta-orb absolute -right-16 top-6 h-56 w-56 rounded-full bg-[#FF4B2B]/20 blur-3xl" />
                    <div className="ifta-orb ifta-orb-slow absolute -left-20 bottom-10 h-64 w-64 rounded-full bg-[#1d6a5f]/35 blur-3xl" />
                  </div>
                  <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
                    <div className="ifta-sheen absolute inset-y-[-20%] left-0 w-1/3 bg-gradient-to-r from-transparent via-white/[0.07] to-transparent" />
                  </div>
                  <div aria-hidden="true" className="ifta-layer pointer-events-none absolute inset-0 z-[1]" style={{ '--ifta-depth': 16 }}>
                    <span className="ifta-chip absolute bottom-[34%] right-5 hidden h-10 min-w-10 items-center justify-center rounded-[12px] border border-white/20 bg-white/10 px-2 font-head text-[14px] font-bold tracking-[0.06em] text-white/85 shadow-[0_14px_30px_-12px_rgba(0,0,0,0.55)] backdrop-blur-md sm:flex">
                      {ifta.selectedState}
                    </span>
                    <span className="ifta-chip ifta-chip-b absolute left-5 top-[24%] hidden h-9 w-9 items-center justify-center rounded-full border border-[#FF4B2B]/40 bg-[#FF4B2B]/20 text-[14px] font-bold text-[#ffb59f] shadow-[0_14px_30px_-12px_rgba(255,75,43,0.7)] backdrop-blur-md lg:flex">
                      $
                    </span>
                  </div>
                  <svg aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full opacity-70" viewBox="0 0 866 736" preserveAspectRatio="none">
                    <path
                      className="ifta-route"
                      d="M-20 640 C 180 560, 300 680, 470 590 S 760 470, 900 520"
                      fill="none"
                      stroke="#FF4B2B"
                      strokeOpacity="0.28"
                      strokeWidth="1.5"
                      strokeDasharray="7 9"
                      strokeLinecap="round"
                    />
                  </svg>

                  <div className="relative z-[2] flex h-full flex-col gap-6 p-6 sm:gap-7 sm:p-8 lg:p-9 xl:p-10">
                    <div
                      className="ifta-layer ifta-enter flex flex-col gap-4 sm:flex-row lg:flex-col xl:flex-row sm:items-start sm:justify-between sm:gap-6"
                      style={{ '--ifta-depth': 9, '--ifta-delay': '160ms' }}
                    >
                      <div>
                        <p className="m-0 text-[12px] font-semibold uppercase tracking-[0.18em] text-white/60">
                          Estimated IFTA
                        </p>
                        <div className="relative mt-2">
                          <span aria-hidden="true" className="ifta-total-glow pointer-events-none absolute left-1/2 top-1/2 h-20 w-48 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#FF4B2B]/25 blur-2xl" />
                          <p
                            aria-live="polite"
                            aria-label={`Estimated IFTA tax: $${money(Math.round(ifta.totalTax))}`}
                            className="relative m-0 font-head text-[38px] leading-none tracking-[-0.02em] tabular-nums text-white [text-shadow:0_10px_30px_rgba(255,75,43,0.25)] sm:text-[46px] lg:text-[52px]"
                          >
                            <span key={taxPulse} className={taxPulse ? 'ifta-total-pulse inline-block' : 'inline-block'}>
                              $ {money(Math.round(animatedTax))}
                            </span>
                          </p>
                        </div>
                        <p className="mt-2 text-[12px] uppercase tracking-[0.14em] text-white/55">
                          estimated tax due
                        </p>
                      </div>
                      <div className="shrink-0 rounded-full border border-white/15 bg-white/[0.06] px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] tabular-nums text-white/75 backdrop-blur-sm">
                        {money(Math.round(animatedMiles))} miles
                      </div>
                    </div>

                    <div
                      className="ifta-layer ifta-enter rounded-[16px] border border-white/10 bg-white/[0.05] p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-sm transition duration-300 hover:bg-white/[0.08] motion-reduce:transition-none"
                      style={{ '--ifta-depth': 5, '--ifta-delay': '300ms' }}
                    >
                      <p className="m-0 text-[12px] font-semibold uppercase tracking-[0.14em] text-white/55">
                        Selected state
                      </p>
                      <div className="mt-3 flex items-end justify-between gap-4">
                        <div>
                          <p className="m-0 font-head text-[30px] leading-none text-white">{ifta.selectedState}</p>
                          <p className="mt-1.5 text-[12px] uppercase tracking-[0.1em] tabular-nums text-white/55">
                            {money(Math.round(animatedMiles))} miles
                          </p>
                        </div>
                        <p className="m-0 font-head text-[26px] leading-none tabular-nums text-[#FF4B2B] sm:text-[30px]">
                          $ {money(Math.round(animatedTax))}
                        </p>
                      </div>
                      <div className="mt-4">
                        <div className="flex items-baseline justify-between gap-4 text-[11px] uppercase tracking-[0.1em] text-white/50">
                          <span>Fuel used vs purchased</span>
                          <span className="tabular-nums text-white/70">{Math.round(fuelShare)}%</span>
                        </div>
                        <div
                          className="mt-2 h-[6px] overflow-hidden rounded-full bg-white/10 shadow-[inset_0_1px_2px_rgba(0,0,0,0.35)]"
                          role="presentation"
                          aria-hidden="true"
                        >
                          <div
                            className="ifta-bar relative h-full origin-left overflow-hidden rounded-full bg-gradient-to-r from-[#FF4B2B] via-[#ff6a3d] to-[#ffa25e] shadow-[0_0_12px_rgba(255,75,43,0.45)] transition-[width] duration-700 ease-out motion-reduce:transition-none"
                            style={{ width: `${fuelShare}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    <div
                      className="ifta-layer ifta-enter mt-auto rounded-[16px] border border-white/10 bg-white/[0.05] p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-sm sm:p-6"
                      style={{ '--ifta-depth': 3, '--ifta-delay': '440ms' }}
                    >
                      <p className="m-0 text-[12px] font-semibold uppercase tracking-[0.14em] text-white/55">
                        Summary
                      </p>
                      <dl className="mt-2 text-[14px] leading-6 text-white/80">
                        {summaryRows.map(([label, value]) => (
                          <div
                            key={label}
                            className="-mx-2 flex items-baseline justify-between gap-4 rounded-[10px] border-b border-white/10 px-2 py-2.5 transition duration-200 last:border-0 hover:bg-white/[0.06] motion-reduce:transition-none"
                          >
                            <dt className="text-white/60">{label}</dt>
                            <dd className="m-0 font-medium tabular-nums text-white">{value}</dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  </div>
                </div>

                {/* Floating per-mile badge — sits in front of the panel in 3D space */}
                <div
                  aria-hidden="true"
                  className="ifta-float-badge pointer-events-none absolute -top-4 right-5 z-10 sm:right-7 lg:right-9"
                  style={{ transform: 'translate3d(calc(var(--ifta-px, 0) * 10px), calc(var(--ifta-py, 0) * 7px), 56px)' }}
                >
                  <div className="flex items-center gap-2.5 rounded-full border border-white/25 bg-gradient-to-br from-[#FF4B2B] to-[#e83a1d] py-2 pl-3 pr-4 shadow-[0_18px_36px_-12px_rgba(255,75,43,0.8)]">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white/20 text-[12px] font-bold text-white">
                      {ifta.selectedState}
                    </span>
                    <span className="text-[12px] font-semibold uppercase tracking-[0.1em] text-white/85">
                      Per mile
                    </span>
                    <span className="font-head text-[18px] leading-none tabular-nums text-white">
                      ${animatedPerMile.toFixed(3)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <style>{`
        @keyframes ifta-badge-float {
          0%, 100% { margin-top: 0; }
          50% { margin-top: -7px; }
        }
        .ifta-float-badge { animation: ifta-badge-float 4.5s ease-in-out infinite; }

        /* Entrance choreography (only when JS armed it) */
        .ifta-anim-ready .ifta-enter {
          transition: opacity 0.85s cubic-bezier(0.22, 1, 0.36, 1), transform 0.85s cubic-bezier(0.22, 1, 0.36, 1);
          transition-delay: var(--ifta-delay, 0ms);
        }
        .ifta-anim-ready:not(.ifta-inview) .ifta-enter {
          opacity: 0;
          transform: translateY(22px);
        }
        .ifta-anim-ready .ifta-panel-enter {
          transition: opacity 1.1s cubic-bezier(0.22, 1, 0.36, 1) 120ms, transform 1.1s cubic-bezier(0.22, 1, 0.36, 1) 120ms;
        }
        .ifta-anim-ready:not(.ifta-inview) .ifta-panel-enter {
          opacity: 0.3;
          transform: perspective(1300px) rotateY(-9deg) rotateX(5deg) translateY(30px) scale(0.97);
        }
        .ifta-anim-ready .ifta-form-enter {
          transition: transform 1s cubic-bezier(0.22, 1, 0.36, 1) 60ms, opacity 1s ease 60ms;
        }
        .ifta-anim-ready:not(.ifta-inview) .ifta-form-enter {
          opacity: 0.35;
          transform: perspective(1400px) rotateY(5deg) translateX(-26px) translateY(18px);
        }
        .ifta-anim-ready:not(.ifta-inview) .ifta-bar { transform: scaleX(0); }
        .ifta-anim-ready.ifta-inview .ifta-bar {
          animation: ifta-bar-grow 0.95s cubic-bezier(0.22, 1, 0.36, 1) 520ms both;
        }
        @keyframes ifta-bar-grow {
          from { transform: scaleX(0); }
          to { transform: scaleX(1); }
        }
        .ifta-bar::after {
          content: '';
          position: absolute;
          inset: 0;
          background: linear-gradient(100deg, transparent 20%, rgba(255,255,255,0.55) 50%, transparent 80%);
          transform: translateX(-110%);
        }

        /* Parallax depth layers (driven by --ifta-px / --ifta-py) */
        .ifta-layer {
          transform: translate3d(calc(var(--ifta-px, 0) * var(--ifta-depth, 0) * 1px), calc(var(--ifta-py, 0) * var(--ifta-depth, 0) * 0.7px), 0);
        }
        .ifta-anim-ready:not(.ifta-inview) .ifta-enter.ifta-layer { transform: translateY(22px); }

        /* Ambient motion */
        @keyframes ifta-chip-float {
          0%, 100% { transform: translateY(0) rotate(-2deg); }
          50% { transform: translateY(-10px) rotate(3deg); }
        }
        .ifta-chip { animation: ifta-chip-float 5.5s ease-in-out infinite; }
        .ifta-chip-b { animation-duration: 6.8s; animation-delay: -2s; }
        @keyframes ifta-orb-drift {
          0%, 100% { transform: translate(0, 0) scale(1); }
          50% { transform: translate(-26px, 18px) scale(1.12); }
        }
        .ifta-orb { animation: ifta-orb-drift 11s ease-in-out infinite; }
        .ifta-orb-slow { animation-duration: 15s; animation-direction: reverse; }
        @keyframes ifta-sheen-sweep {
          0% { transform: translateX(-160%) skewX(-14deg); }
          55%, 100% { transform: translateX(460%) skewX(-14deg); }
        }
        .ifta-sheen { animation: ifta-sheen-sweep 7.5s ease-in-out infinite; }
        @keyframes ifta-glow-pulse {
          0%, 100% { opacity: 0.55; transform: translate(-50%, -50%) scale(1); }
          50% { opacity: 0.95; transform: translate(-50%, -50%) scale(1.14); }
        }
        .ifta-total-glow { animation: ifta-glow-pulse 4.2s ease-in-out infinite; }
        @keyframes ifta-route-dash {
          to { stroke-dashoffset: -320; }
        }
        .ifta-route { animation: ifta-route-dash 14s linear infinite; }
        @keyframes ifta-total-pulse {
          0% { transform: scale(1); }
          35% { transform: scale(1.045); }
          100% { transform: scale(1); }
        }
        .ifta-total-pulse { animation: ifta-total-pulse 0.55s cubic-bezier(0.22, 1, 0.36, 1); }

        /* Entrance done: remove delays so parallax/hover stay instant */
        .ifta-settled .ifta-enter { transition-delay: 0ms; transition-duration: 0.35s; }
        .ifta-settled .ifta-enter.ifta-layer { transition: opacity 0.35s ease, background-color 0.3s ease; }
        .ifta-settled .ifta-panel-enter { transition: none; }
        .ifta-settled .ifta-form-enter { transition: none; }

        /* Pause ambient loops until the section is on screen */
        .ifta-anim-ready:not(.ifta-inview) .ifta-chip,
        .ifta-anim-ready:not(.ifta-inview) .ifta-orb,
        .ifta-anim-ready:not(.ifta-inview) .ifta-sheen,
        .ifta-anim-ready:not(.ifta-inview) .ifta-route,
        .ifta-anim-ready:not(.ifta-inview) .ifta-total-glow,
        .ifta-anim-ready:not(.ifta-inview) .ifta-float-badge {
          animation-play-state: paused;
        }
        @media (prefers-reduced-motion: reduce) {
          .ifta-enter, .ifta-panel-enter, .ifta-form-enter, .ifta-bar { transition: none !important; animation: none !important; }
          .ifta-chip, .ifta-orb, .ifta-sheen, .ifta-route, .ifta-total-glow, .ifta-total-pulse, .ifta-float-badge { animation: none !important; }
          .ifta-layer { transform: none !important; }
          .ifta-bar::after { display: none; }
        }
      `}</style>
    </section>
  )
}

export function IFTACalculator() {
  return <IFTAFormCard />
}

export function IFTASection() {
  return <IFTAFormCard />
}

export function AppCalculator() {
  return (
    <>
      <TerminalStyleCalculator />
      <IFTAFormCard />
    </>
  )
}
