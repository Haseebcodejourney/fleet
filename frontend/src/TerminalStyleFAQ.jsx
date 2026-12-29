import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { BRAND } from './atondaBrand'

const TABS = [
  {
    id: 'core',
    label: 'Core Technology',
    items: [
      {
        q: 'What does AtondaFleet actually do?',
        a: (
          <>
            AtondaFleet is an AI-native Fleet Operating System that connects trucks, drivers, and cargo in real time. It
            replaces scattered radio calls and spreadsheets with a system that tracks assets, supports dispatch, and
            flags the next best action across your network.
          </>
        ),
      },
      {
        q: 'How is this different from a traditional TMS?',
        a: (
          <>
            A traditional TMS records orders and plans; AtondaFleet is an <em>operating</em> system that sees what is
            happening on the road now and helps you orchestrate what needs to happen next — live tracking, exceptions,
            and compliance in one place.
          </>
        ),
      },
      {
        q: 'What is "Agentic AI" for fleet operations?',
        a: (
          <>
            It acts as a 24/7 assistant that surfaces exceptions and reprioritizes work based on live conditions — for
            example reassigning a load when a driver calls out or a truck goes down mid-route.
          </>
        ),
      },
      {
        q: 'How accurate is the data captured by your system?',
        a: (
          <>
            Telemetry and structured workflows reduce the human error common with manual status updates — so ops teams
            trust locations, ETAs, and compliance status instead of chasing radio confirmations.
          </>
        ),
      },
      {
        q: 'Can we manage multiple regions from a single login?',
        a: (
          <>
            Yes. AtondaFleet provides a control-tower view so you can compare KPIs, exceptions, and performance across
            terminals and lanes from one workspace.
          </>
        ),
      },
    ],
  },
  {
    id: 'value',
    label: 'Value',
    items: [
      {
        q: 'What ROI can we expect?',
        a: (
          <>
            Customers typically see measurable payback in months through fewer idle hours, tighter delivery windows,
            lower overtime, and less time spent on manual status chasing.
          </>
        ),
      },
      {
        q: 'Where do the savings come from?',
        a: (
          <>
            Primary levers include dispatch efficiency, driver and asset utilization, reduced late-delivery penalties,
            and faster compliance workflows across the fleet.
          </>
        ),
      },
      {
        q: 'Do we need a large capital project to start?',
        a: (
          <>
            No. AtondaFleet is priced as a service with modular deployment — start with the module that fixes your
            biggest pain, then expand without a rip-and-replace project.
          </>
        ),
      },
      {
        q: 'How quickly can we prove value on one lane or region?',
        a: (
          <>
            Many teams go live in days on a single workflow (tracking, dispatch, or compliance), prove the uplift, then
            roll the same platform to additional regions on their own timeline.
          </>
        ),
      },
      {
        q: 'Is this only for large enterprise fleets?',
        a: (
          <>
            No. The same platform works for a growing regional carrier or a national cargo network — sized to your
            operation, without enterprise-only complexity.
          </>
        ),
      },
    ],
  },
  {
    id: 'implementation',
    label: 'Implementation',
    items: [
      {
        q: 'How long does implementation take?',
        a: (
          <>
            Core workflows can go live in days. AtondaFleet is cloud-based, so you avoid heavy construction and keep IT
            lift low while you connect vehicles and users.
          </>
        ),
      },
      {
        q: 'Do we need special hardware on every truck?',
        a: (
          <>
            You can start with the tracking and devices you already run. AtondaFleet layers dispatch, visibility, and
            compliance on top — without forcing a forklift upgrade of your entire stack.
          </>
        ),
      },
      {
        q: 'How much IT involvement is required?',
        a: (
          <>
            Minimal. The platform is cloud-based — no on-prem servers to buy, and no heavy infrastructure to manage after
            connectivity and user access are in place.
          </>
        ),
      },
      {
        q: 'Can we start with one module and expand later?',
        a: (
          <>
            Yes. Begin with tracking, dispatch, or compliance — then add modules as value is proven without re-implementing
            the whole system.
          </>
        ),
      },
      {
        q: 'Will this disrupt current fleet operations?',
        a: (
          <>
            Deployment is designed for low disruption: phased rollout, parallel running where needed, and go-live scoped to
            the workflow you choose first.
          </>
        ),
      },
    ],
  },
  {
    id: 'ops',
    label: 'Fleet Operations',
    items: [
      {
        q: 'How does AtondaFleet help dispatch?',
        a: (
          <>
            Dispatchers see live vehicle and load status, reassign routes quickly, and keep ETAs aligned with what is
            actually happening on the road — not what was planned yesterday.
          </>
        ),
      },
      {
        q: 'How does cargo visibility work?',
        a: (
          <>
            You get a shared picture of trucks, trailers, and loads — location, status, and exceptions — so customer service
            and ops stop relying on phone trees for updates.
          </>
        ),
      },
      {
        q: 'What about driver compliance?',
        a: (
          <>
            License, document, and readiness alerts fire before they become violations, so safety and ops share one view of
            who can haul what today.
          </>
        ),
      },
      {
        q: 'Can operations run overnight and across regions?',
        a: (
          <>
            Yes. The platform is built for 24/7 fleet ops — night shifts, peak season, and multi-region networks — so
            visibility holds when volume spikes.
          </>
        ),
      },
      {
        q: 'How do multi-site teams run day-to-day?',
        a: (
          <>
            A unified control tower rolls up KPIs and exceptions across terminals so network leaders can compare regions and
            act from one place.
          </>
        ),
      },
    ],
  },
]

/* Per-category accent identity, harmonious with the Platform modules. */
const TAB_ACCENTS = [
  { main: '#FF4B2B', deep: '#C9341B', soft: 'rgba(255,75,43,0.10)' },
  { main: '#E39A12', deep: '#9A6708', soft: 'rgba(227,154,18,0.12)' },
  { main: '#0E7C6B', deep: '#0A5C50', soft: 'rgba(14,124,107,0.10)' },
  { main: '#17657A', deep: '#114D5D', soft: 'rgba(23,101,122,0.10)' },
]

/* Category glyphs, matching the Platform module language. */
const TAB_GLYPHS = ['◎', '↗', '⬣', '➤']

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/*
 * Entrance reveal — defense in depth so content can NEVER stay hidden
 * (round 18 bug: whole FAQ invisible in Hamza's screenshot).
 * Root cause was double-hiding: GSAP's gsap.from() on [data-animate]
 * (useLandingMotion) writes inline opacity:0 immediately and only a
 * ScrollTrigger reveals it; that inline style beats this hook's classes,
 * and ScrollTrigger start positions go stale when layout above shifts
 * (hero scroll track / video / fonts). So this section no longer uses
 * data-animate at all — this hook is the only reveal mechanism, and it
 * reveals via ANY of: already-in-viewport check on mount, scroll check,
 * IntersectionObserver (threshold 0 — a tall section may never reach a
 * fractional threshold), or a 1.2s absolute fallback timer.
 */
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
    let done = false
    const reveal = () => {
      if (!done) {
        done = true
        setInView(true)
      }
    }
    const check = () => {
      const rect = el.getBoundingClientRect()
      if (rect.top < window.innerHeight * 0.92 && rect.bottom > 0) reveal()
    }
    check()
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) reveal()
        })
      },
      { threshold: 0, rootMargin: '0px 0px -10% 0px' },
    )
    observer.observe(el)
    window.addEventListener('scroll', check, { passive: true })
    const fallback = window.setTimeout(reveal, 1200)
    return () => {
      observer.disconnect()
      window.removeEventListener('scroll', check)
      window.clearTimeout(fallback)
    }
  }, [ref])
  return inView
}

/* Plain text of a JSX answer, for search matching only (copy untouched). */
function textOf(node) {
  if (node == null || typeof node === 'boolean') return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(textOf).join(' ')
  if (typeof node === 'object' && node.props) return textOf(node.props.children)
  return ''
}

const SEARCH_INDEX = TABS.flatMap((tab, catIndex) =>
  tab.items.map((item, index) => ({
    tab,
    catIndex,
    item,
    index,
    key: `${tab.id}-${index}`,
    haystack: `${item.q} ${textOf(item.a)}`.toLowerCase(),
  })),
)

/* Highlight the matched phrase in a question — split rendering, no HTML injection. */
function Highlighted({ text, query }) {
  const phrase = query.trim()
  if (!phrase) return text
  const at = text.toLowerCase().indexOf(phrase.toLowerCase())
  if (at === -1) return text
  return (
    <>
      {text.slice(0, at)}
      <mark className="rounded-[4px] bg-[#E39A12]/30 px-0.5 text-inherit">{text.slice(at, at + phrase.length)}</mark>
      {text.slice(at + phrase.length)}
    </>
  )
}

function PlusIcon({ open, accent }) {
  return (
    <span
      aria-hidden="true"
      className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full border transition-all duration-300 ${
        open
          ? 'border-transparent text-white'
          : 'border-[#052424]/15 bg-[#faf7f0] text-[#43534f] group-hover:border-[#FF4B2B]/50 group-hover:text-[#FF4B2B]'
      }`}
      style={
        open
          ? {
              background: `linear-gradient(135deg, ${accent.main}, ${accent.deep})`,
              boxShadow: `0 10px 22px ${accent.main}59`,
            }
          : undefined
      }
    >
      {/* Plus morphs to minus: the vertical bar collapses when open. */}
      <span className="absolute h-[2.5px] w-4 rounded-full bg-current" />
      <span
        className={`absolute h-4 w-[2.5px] rounded-full bg-current transition-transform duration-300 [transition-timing-function:cubic-bezier(0.34,1.56,0.64,1)] ${
          open ? 'scale-y-0' : 'scale-y-100'
        }`}
      />
    </span>
  )
}

function StillQuestionsCard({ className = '' }) {
  return (
    <div
      className={`group/cta relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#07332f] via-[#052424] to-[#031413] p-6 text-white shadow-[0_24px_52px_rgba(5,36,36,0.30)] sm:p-7 ${className}`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 [background-image:radial-gradient(rgba(255,255,255,0.10)_1px,transparent_1px)] [background-size:22px_22px] [mask-image:radial-gradient(ellipse_80%_70%_at_80%_0%,black,transparent)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-16 -top-16 h-44 w-44 rounded-full bg-[#FF4B2B]/25 blur-3xl transition-transform duration-700 group-hover/cta:scale-125"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-7 right-3 select-none font-head text-[104px] font-semibold leading-none text-white/[0.06]"
      >
        ?
      </span>
      <div className="relative">
        <p className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.08] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-white/85 backdrop-blur">
          <span className="faq-dot h-1.5 w-1.5 rounded-full bg-[#FF4B2B]" aria-hidden="true" />
          Talk to us
        </p>
        <h3 className="mt-4 font-head text-[24px] font-semibold leading-tight tracking-[-0.02em]">
          Still have{' '}
          <span className="bg-gradient-to-r from-[#FF4B2B] to-[#E39A12] bg-clip-text text-transparent">questions?</span>
        </h3>
        <p className="mt-2 text-[14px] leading-relaxed text-white/70">
          Tell us about your operation and we will be in touch — same day, your way.
        </p>
        <a
          href="#contact"
          className="group/btn relative mt-5 inline-flex items-center gap-2 overflow-hidden rounded-full bg-gradient-to-r from-[#FF4B2B] to-[#E39A12] px-5 py-2.5 text-[12px] font-bold uppercase tracking-[0.08em] text-white shadow-[0_14px_30px_rgba(255,75,43,0.38)] transition-transform duration-300 hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          <span
            aria-hidden="true"
            className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/35 to-transparent transition-transform duration-700 group-hover/btn:translate-x-full"
          />
          <span className="relative">Contact us</span>
          <span aria-hidden="true" className="relative transition-transform duration-300 group-hover/btn:translate-x-1">
            →
          </span>
        </a>
        <div className="mt-5 flex flex-wrap gap-2 border-t border-white/10 pt-4 text-[13px]">
          <a
            href={BRAND.phoneHref}
            className="rounded-full border border-white/15 bg-white/[0.06] px-3.5 py-2.5 font-semibold text-white/85 backdrop-blur transition-colors duration-300 hover:border-white/35 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            {BRAND.phone}
          </a>
          <a
            href={`mailto:${BRAND.email}`}
            className="rounded-full border border-white/15 bg-white/[0.06] px-3.5 py-2.5 font-semibold text-white/85 backdrop-blur transition-colors duration-300 hover:border-white/35 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            {BRAND.email}
          </a>
        </div>
      </div>
    </div>
  )
}

export default function TerminalStyleFAQ() {
  const baseId = useId()
  const [activeTab, setActiveTab] = useState(0)
  const [openKeys, setOpenKeys] = useState(['core-0'])
  const [query, setQuery] = useState('')
  const tab = TABS[activeTab]
  const accent = TAB_ACCENTS[activeTab]
  const searching = query.trim().length > 0

  const sectionRef = useRef(null)
  const inView = useInView(sectionRef)
  const searchRef = useRef(null)

  const results = useMemo(() => {
    if (!searching) {
      return tab.items.map((item, index) => ({
        tab,
        catIndex: activeTab,
        item,
        index,
        key: `${tab.id}-${index}`,
      }))
    }
    const terms = query.trim().toLowerCase().split(/\s+/)
    return SEARCH_INDEX.filter((entry) => terms.every((term) => entry.haystack.includes(term)))
  }, [searching, query, tab, activeTab])

  const visibleKeys = results.map((entry) => entry.key)
  const allOpen = visibleKeys.length > 0 && visibleKeys.every((key) => openKeys.includes(key))

  /* Sliding indicator for the category tabs (horizontal on mobile, vertical on lg). */
  const tabRefs = useRef([])
  const [indicator, setIndicator] = useState(null)

  const measure = () => {
    const btn = tabRefs.current[activeTab]
    if (!btn) return
    setIndicator({
      left: btn.offsetLeft,
      top: btn.offsetTop,
      width: btn.offsetWidth,
      height: btn.offsetHeight,
    })
  }

  useLayoutEffect(measure, [activeTab, inView])

  useEffect(() => {
    measure()
    window.addEventListener('resize', measure)
    const fontsReady = document.fonts?.ready?.then(measure)
    return () => {
      window.removeEventListener('resize', measure)
      void fontsReady
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab])

  /* "/" focuses search from anywhere outside a field, like a help centre. */
  useEffect(() => {
    const onKey = (event) => {
      const target = event.target
      const typing =
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      if (event.key === '/' && !typing) {
        event.preventDefault()
        searchRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const selectTab = (index, focus = false) => {
    setActiveTab(index)
    setQuery('')
    setOpenKeys([])
    if (focus) tabRefs.current[index]?.focus()
  }

  const onTabKeyDown = (event) => {
    const last = TABS.length - 1
    let next = null
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = activeTab === last ? 0 : activeTab + 1
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = activeTab === 0 ? last : activeTab - 1
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = last
    if (next !== null) {
      event.preventDefault()
      selectTab(next, true)
    }
  }

  const onQueryChange = (value) => {
    setQuery(value)
    const phrase = value.trim().toLowerCase()
    if (!phrase) {
      setOpenKeys([`${TABS[activeTab].id}-0`])
      return
    }
    const terms = phrase.split(/\s+/)
    const first = SEARCH_INDEX.find((entry) => terms.every((term) => entry.haystack.includes(term)))
    setOpenKeys(first ? [first.key] : [])
  }

  const toggleItem = (key) =>
    setOpenKeys((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]))

  const rise = (delay = 0, extra = '') => ({
    className: `${extra} transition-all duration-700 ease-out ${
      inView ? 'translate-y-0 opacity-100' : 'translate-y-7 opacity-0'
    }`,
    style: { transitionDelay: inView ? `${delay}ms` : '0ms' },
  })

  return (
    <section
      id="faqs"
      ref={sectionRef}
      className="faq-section relative z-10 isolate overflow-hidden bg-[#faf7f0] px-5 text-[#1f1f1f] sm:px-6 lg:px-10"
      aria-labelledby="faq-heading"
    >
      {/* Backdrop: masked dot grid, category-coloured glow, faint "?" watermarks */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 [background-image:radial-gradient(rgba(5,36,36,0.07)_1px,transparent_1px)] [background-size:26px_26px] [mask-image:radial-gradient(ellipse_75%_60%_at_50%_30%,black,transparent)]"
      />
      <div
        aria-hidden="true"
        className="faq-orb pointer-events-none absolute -top-24 left-1/2 h-80 w-[36rem] -translate-x-1/2 rounded-full blur-3xl transition-colors duration-700"
        style={{ backgroundColor: searching ? 'rgba(255,75,43,0.10)' : accent.soft }}
      />
      <div
        aria-hidden="true"
        className="faq-orb2 pointer-events-none absolute -bottom-32 -right-24 h-72 w-72 rounded-full blur-3xl transition-colors duration-700 [animation-delay:-5s]"
        style={{ backgroundColor: searching ? 'rgba(227,154,18,0.10)' : accent.soft }}
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -left-6 top-10 hidden select-none font-head text-[240px] font-semibold leading-none text-[#052424]/[0.035] lg:block"
      >
        ?
      </span>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-4 bottom-6 hidden select-none font-head text-[180px] font-semibold leading-none text-[#052424]/[0.03] lg:block"
      >
        ?
      </span>

      <div className="relative mx-auto max-w-[1280px] py-16 sm:py-20 lg:py-24">
        <div className="grid items-start gap-10 lg:grid-cols-[400px_minmax(0,1fr)] lg:gap-14 xl:gap-[72px]">
          {/* Left: sticky header panel */}
          <div
            className="transition-all duration-[900ms] ease-out lg:sticky lg:top-28"
            style={{
              opacity: inView ? 1 : 0,
              transform: inView
                ? 'perspective(1200px) rotateY(0deg) translateY(0)'
                : 'perspective(1200px) rotateY(6deg) translateY(28px)',
            }}
          >
            <p className="inline-flex items-center gap-2 rounded-full border border-[#052424]/10 bg-white px-4 py-2.5 text-[11px] font-bold uppercase tracking-[0.16em] text-[#052424] shadow-[0_6px_18px_rgba(5,36,36,0.06)]">
              <span className="faq-dot h-1.5 w-1.5 rounded-full bg-[#FF4B2B]" aria-hidden="true" />
              FAQs
            </p>
            <h2
              id="faq-heading"
              className="mt-6 font-head text-[clamp(34px,4.6vw,54px)] font-semibold leading-[1.06] tracking-[-0.025em] text-[#052424]"
            >
              Questions,{' '}
              <span className="bg-gradient-to-r from-[#FF4B2B] via-[#E39A12] to-[#0E7C6B] bg-clip-text text-transparent">
                answered.
              </span>
            </h2>
            <p className="mt-5 max-w-md text-[16px] leading-relaxed text-[#43534f] sm:text-[17px]">
              Here are the most common questions teams have before getting started with AtondaFleet.
            </p>

            {/* Live search across every category */}
            <div {...rise(160, 'mt-7')}>
              <form
                role="search"
                onSubmit={(event) => event.preventDefault()}
                className={`group/search relative rounded-2xl border bg-white shadow-[0_14px_36px_rgba(5,36,36,0.08)] transition-all duration-300 focus-within:-translate-y-0.5 focus-within:shadow-[0_20px_44px_rgba(5,36,36,0.13)] ${
                  searching ? 'border-[#FF4B2B]/50' : 'border-[#052424]/10 focus-within:border-[#FF4B2B]/50'
                }`}
              >
                <label htmlFor={`${baseId}-search`} className="sr-only">
                  Search frequently asked questions
                </label>
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  className={`pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 transition-colors duration-300 ${
                    searching ? 'text-[#FF4B2B]' : 'text-[#43534f] group-focus-within/search:text-[#FF4B2B]'
                  }`}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                >
                  <circle cx="11" cy="11" r="7" />
                  <path d="m20 20-3.5-3.5" strokeLinecap="round" />
                </svg>
                <input
                  ref={searchRef}
                  id={`${baseId}-search`}
                  type="search"
                  value={query}
                  onChange={(event) => onQueryChange(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Escape' && query) onQueryChange('')
                  }}
                  placeholder="Search questions…"
                  autoComplete="off"
                  className="w-full rounded-2xl bg-transparent py-3.5 pl-12 pr-16 text-[16px] sm:text-[15px] font-medium text-[#052424] outline-none placeholder:text-[#43534f]/70 [&::-webkit-search-cancel-button]:hidden"
                />
                {searching ? (
                  <button
                    type="button"
                    onClick={() => {
                      onQueryChange('')
                      searchRef.current?.focus()
                    }}
                    aria-label="Clear search"
                    className="absolute right-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-[#faf7f0] text-[#43534f] transition-all duration-300 hover:rotate-90 hover:bg-[#FF4B2B] hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF4B2B]"
                  >
                    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.6">
                      <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
                    </svg>
                  </button>
                ) : (
                  <kbd
                    aria-hidden="true"
                    className="pointer-events-none absolute right-4 top-1/2 hidden -translate-y-1/2 rounded-md border border-[#052424]/15 bg-[#faf7f0] px-1.5 py-0.5 text-[11px] font-bold text-[#43534f] sm:block"
                  >
                    /
                  </kbd>
                )}
              </form>
              <p aria-live="polite" className="mt-2.5 min-h-[18px] text-[12.5px] font-medium text-[#43534f]">
                {searching
                  ? results.length === 1
                    ? `1 result for “${query.trim()}” across all categories`
                    : `${results.length} results for “${query.trim()}” across all categories`
                  : ''}
              </p>
            </div>

            {/* Category tabs: horizontal pill on mobile, vertical list on desktop */}
            <div {...rise(240)}>
              <div
                className={`-mx-5 overflow-x-auto px-5 pb-2 transition-opacity duration-300 [scrollbar-width:none] sm:mx-0 sm:px-0 lg:overflow-visible lg:pb-0 [&::-webkit-scrollbar]:hidden ${
                  searching ? 'opacity-55' : 'opacity-100'
                }`}
              >
                <div
                  role="tablist"
                  aria-label="FAQ categories"
                  aria-orientation="vertical"
                  onKeyDown={onTabKeyDown}
                  className="relative inline-flex gap-1 rounded-full border border-[#052424]/10 bg-white p-1.5 shadow-[inset_0_2px_8px_rgba(5,36,36,0.06),0_14px_34px_rgba(5,36,36,0.08)] lg:flex lg:w-full lg:flex-col lg:gap-1.5 lg:rounded-3xl lg:p-2"
                >
                  {indicator && (
                    <span
                      aria-hidden="true"
                      className="absolute rounded-full bg-gradient-to-br from-[#07332f] to-[#052424] shadow-[0_10px_24px_rgba(5,36,36,0.35)] transition-all duration-500 [transition-timing-function:cubic-bezier(0.22,1,0.36,1)] lg:rounded-2xl"
                      style={{
                        left: indicator.left,
                        top: indicator.top,
                        width: indicator.width,
                        height: indicator.height,
                      }}
                    >
                      <span
                        className="absolute inset-x-5 bottom-1 h-[2px] rounded-full transition-colors duration-500 lg:inset-x-auto lg:bottom-auto lg:left-0 lg:top-1/2 lg:h-6 lg:w-[3px] lg:-translate-y-1/2"
                        style={{ backgroundColor: accent.main }}
                      />
                    </span>
                  )}
                  {TABS.map((item, index) => {
                    const selected = index === activeTab && !searching
                    const itemAccent = TAB_ACCENTS[index]
                    return (
                      <button
                        key={item.id}
                        ref={(el) => {
                          tabRefs.current[index] = el
                        }}
                        type="button"
                        role="tab"
                        id={`${baseId}-tab-${item.id}`}
                        aria-selected={index === activeTab}
                        aria-controls={`${baseId}-tabpanel`}
                        tabIndex={index === activeTab ? 0 : -1}
                        onClick={() => selectTab(index)}
                        className={`relative z-10 inline-flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded-full px-4 py-2.5 text-[11px] font-bold uppercase tracking-[0.08em] transition-colors duration-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF4B2B] sm:px-5 lg:w-full lg:justify-between lg:rounded-2xl lg:px-4 lg:py-3.5 lg:text-[12px] ${
                          selected ? 'text-white' : 'text-[#4d5c5c] hover:text-[#052424]'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2.5">
                          <span
                            aria-hidden="true"
                            className="flex h-6 w-6 items-center justify-center rounded-full text-[12px] transition-all duration-300"
                            style={{
                              backgroundColor: selected ? 'rgba(255,255,255,0.14)' : itemAccent.soft,
                              color: selected ? '#fff' : itemAccent.deep,
                              boxShadow: selected ? `0 0 0 1px ${itemAccent.main}88, 0 0 12px ${itemAccent.main}66` : 'none',
                            }}
                          >
                            {TAB_GLYPHS[index]}
                          </span>
                          {item.label}
                        </span>
                        <span
                          aria-hidden="true"
                          className={`hidden rounded-full px-2 py-0.5 text-[10px] font-bold tracking-normal transition-colors duration-300 lg:inline-block ${
                            selected ? 'bg-white/15 text-white' : 'bg-[#faf7f0] text-[#43534f]'
                          }`}
                        >
                          {item.items.length}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
              {searching && (
                <p className="mt-2 text-[12.5px] font-medium text-[#43534f]">
                  Searching all categories — pick a category to browse instead.
                </p>
              )}
            </div>

            <div {...rise(340, 'mt-6 hidden lg:block')}>
              <StillQuestionsCard />
            </div>
          </div>

          {/* Right: toolbar + accordion */}
          <div {...rise(200)}>
            <div className="flex items-center justify-between gap-4 px-1">
              <p className="inline-flex items-center gap-2 text-[12px] font-bold uppercase tracking-[0.12em] text-[#43534f]">
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 rounded-full transition-colors duration-500"
                  style={{ backgroundColor: searching ? '#FF4B2B' : accent.main }}
                />
                {searching ? 'Search results' : `${tab.label} · ${tab.items.length} questions`}
              </p>
              {results.length > 1 && (
                <button
                  type="button"
                  onClick={() => setOpenKeys(allOpen ? [] : visibleKeys)}
                  aria-expanded={allOpen}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#052424]/12 bg-white px-3.5 py-2.5 text-[11px] font-bold uppercase tracking-[0.08em] text-[#43534f] shadow-[0_6px_16px_rgba(5,36,36,0.06)] transition-all duration-300 hover:-translate-y-px hover:border-[#FF4B2B]/45 hover:text-[#052424] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF4B2B]"
                >
                  {allOpen ? 'Collapse all' : 'Expand all'}
                  <span
                    aria-hidden="true"
                    className={`inline-block transition-transform duration-300 ${allOpen ? 'rotate-180' : ''}`}
                  >
                    ▾
                  </span>
                </button>
              )}
            </div>

            <div
              id={`${baseId}-tabpanel`}
              role="tabpanel"
              aria-labelledby={`${baseId}-tab-${tab.id}`}
              className="mt-4 space-y-3.5 [perspective:1200px]"
            >
              {results.length === 0 ? (
                <div className="faq-item relative overflow-hidden rounded-3xl border border-dashed border-[#052424]/20 bg-white/70 px-6 py-12 text-center">
                  <span
                    aria-hidden="true"
                    className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#FF4B2B]/10 font-head text-[26px] font-semibold text-[#FF4B2B]"
                  >
                    ?
                  </span>
                  <p className="mt-4 font-head text-[19px] font-semibold text-[#052424]">
                    No matches for “{query.trim()}”
                  </p>
                  <p className="mx-auto mt-1.5 max-w-sm text-[14px] leading-relaxed text-[#43534f]">
                    Try a shorter word — for example “dispatch”, “compliance” or “ROI” — or browse a category.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      onQueryChange('')
                      searchRef.current?.focus()
                    }}
                    className="mt-5 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#FF4B2B] to-[#E39A12] px-5 py-2.5 text-[12px] font-bold uppercase tracking-[0.08em] text-white shadow-[0_12px_26px_rgba(255,75,43,0.35)] transition-transform duration-300 hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF4B2B]"
                  >
                    Clear search
                  </button>
                </div>
              ) : (
                results.map((entry, position) => {
                  const entryAccent = TAB_ACCENTS[entry.catIndex]
                  const panelId = `${baseId}-panel-${entry.key}`
                  const buttonId = `${baseId}-btn-${entry.key}`
                  const open = openKeys.includes(entry.key)
                  const questionMatches =
                    !searching || entry.item.q.toLowerCase().includes(query.trim().toLowerCase())
                  return (
                    <div
                      key={entry.key}
                      className="faq-item"
                      style={{ animationDelay: `${Math.min(position, 6) * 65}ms` }}
                    >
                      <div
                        className={`group relative overflow-hidden rounded-2xl border bg-white transition-all duration-300 ${
                          open
                            ? '-translate-y-0.5'
                            : 'border-[#052424]/[0.08] shadow-[0_6px_20px_rgba(5,36,36,0.05)] hover:-translate-y-1 hover:shadow-[0_18px_38px_rgba(5,36,36,0.11)]'
                        }`}
                        style={
                          open
                            ? {
                                borderColor: `${entryAccent.main}73`,
                                boxShadow: `0 24px 50px rgba(5,36,36,0.13), 0 0 0 1px ${entryAccent.main}40, 0 14px 36px ${entryAccent.main}26`,
                              }
                            : undefined
                        }
                      >
                        {/* Gradient edge that sweeps in when open */}
                        <span
                          aria-hidden="true"
                          className={`absolute inset-y-0 left-0 w-[3px] origin-top transition-transform duration-500 [transition-timing-function:cubic-bezier(0.22,1,0.36,1)] ${
                            open ? 'scale-y-100' : 'scale-y-0'
                          }`}
                          style={{
                            backgroundImage: `linear-gradient(to bottom, ${entryAccent.main}, ${entryAccent.deep})`,
                          }}
                        />
                        {/* Giant watermark, tinted by category, wakes up when open */}
                        <span
                          aria-hidden="true"
                          className={`pointer-events-none absolute -right-2 -top-6 select-none font-head text-[104px] font-semibold leading-none transition-all duration-500 ${
                            open ? 'translate-y-1 opacity-100' : 'opacity-60 group-hover:opacity-100'
                          }`}
                          style={{ color: entryAccent.soft }}
                        >
                          ?
                        </span>
                        <button
                          type="button"
                          id={buttonId}
                          aria-expanded={open}
                          aria-controls={panelId}
                          onClick={() => toggleItem(entry.key)}
                          className="relative flex w-full items-center gap-4 px-5 py-5 text-left transition-colors duration-200 hover:bg-[#052424]/[0.035] active:bg-[#052424]/[0.06] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#FF4B2B] sm:gap-5 sm:px-7 sm:py-6"
                        >
                          <span
                            aria-hidden="true"
                            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[12px] font-bold transition-all duration-300 ${
                              open ? 'scale-105 text-white' : 'text-[#43534f] group-hover:text-[#052424]'
                            }`}
                            style={{
                              background: open
                                ? `linear-gradient(135deg, ${entryAccent.main}, ${entryAccent.deep})`
                                : entryAccent.soft,
                              boxShadow: open ? `0 10px 22px ${entryAccent.main}4d` : 'none',
                            }}
                          >
                            {String(entry.index + 1).padStart(2, '0')}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span
                              className={`block text-[15px] font-semibold leading-snug tracking-[-0.01em] transition-colors duration-300 sm:text-[17px] ${
                                open ? 'text-[#052424]' : 'text-[#1f1f1f] group-hover:text-[#052424]'
                              }`}
                            >
                              <Highlighted text={entry.item.q} query={searching ? query : ''} />
                            </span>
                            {searching && (
                              <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
                                <span
                                  className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.08em]"
                                  style={{ backgroundColor: entryAccent.soft, color: entryAccent.deep }}
                                >
                                  <span aria-hidden="true">{TAB_GLYPHS[entry.catIndex]}</span>
                                  {entry.tab.label}
                                </span>
                                {!questionMatches && (
                                  <span className="text-[11px] font-medium text-[#43534f]">match in answer</span>
                                )}
                              </span>
                            )}
                          </span>
                          <PlusIcon open={open} accent={entryAccent} />
                        </button>
                        <div
                          id={panelId}
                          role="region"
                          aria-labelledby={buttonId}
                          className={`grid transition-[grid-template-rows] duration-500 [transition-timing-function:cubic-bezier(0.22,1,0.36,1)] ${
                            open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
                          }`}
                        >
                          <div className="overflow-hidden">
                            <div
                              className={`relative pb-6 pl-[76px] pr-6 transition-all duration-500 sm:pl-[88px] sm:pr-10 ${
                                open ? 'translate-y-0 opacity-100' : 'translate-y-2 opacity-0'
                              }`}
                            >
                              <p
                                className="max-w-[68ch] border-l-2 pl-4 text-[14px] leading-[1.75] text-[#43534f] sm:pl-5 sm:text-[15px] [&_em]:italic [&_sup]:text-[10px]"
                                style={{ borderColor: `${entryAccent.main}59` }}
                              >
                                {entry.item.a}
                              </p>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  )
                })
              )}
            </div>

            {/* Mobile / tablet CTA (desktop has it in the sticky panel) */}
            <div className="mt-8 lg:hidden">
              <StillQuestionsCard />
            </div>
          </div>
        </div>
      </div>

      <style>{`
        @keyframes faq-item-in {
          from { opacity: 0; transform: translateY(18px) rotateX(5deg); }
          to { opacity: 1; transform: translateY(0) rotateX(0); }
        }
        .faq-item { animation: faq-item-in 0.55s cubic-bezier(0.22, 1, 0.36, 1) both; transform-origin: top center; }
        @keyframes faq-orb-drift {
          0%, 100% { transform: translate3d(-50%, 0, 0) scale(1); }
          50% { transform: translate3d(calc(-50% + 22px), 14px, 0) scale(1.07); }
        }
        .faq-orb { animation: faq-orb-drift 12s ease-in-out infinite; }
        @keyframes faq-orb2-drift {
          0%, 100% { transform: translate3d(0, 0, 0) scale(1); }
          50% { transform: translate3d(-18px, -14px, 0) scale(1.08); }
        }
        .faq-orb2 { animation: faq-orb2-drift 12s ease-in-out infinite; }
        @keyframes faq-dot-pulse {
          0%, 100% { box-shadow: 0 0 0 0 rgba(255, 75, 43, 0.45); }
          50% { box-shadow: 0 0 0 5px rgba(255, 75, 43, 0); }
        }
        .faq-dot { animation: faq-dot-pulse 2.2s ease-in-out infinite; }
        @media (prefers-reduced-motion: reduce) {
          .faq-section *, .faq-section *::before, .faq-section *::after {
            animation: none !important;
            transition-duration: 0.01ms !important;
            transition-delay: 0ms !important;
          }
        }
      `}</style>
    </section>
  )
}
