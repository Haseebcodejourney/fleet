import { useId, useState } from 'react'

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

function PlusIcon({ open }) {
  return (
    <svg
      className={`mt-0.5 h-5 w-5 shrink-0 text-[#a3a3a3] transition-transform duration-300 ${open ? 'rotate-45 text-[#052424]' : ''}`}
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path d="M12 5v14M5 12h14" strokeLinecap="round" />
    </svg>
  )
}

export default function TerminalStyleFAQ() {
  const baseId = useId()
  const [activeTab, setActiveTab] = useState(0)
  const [openKey, setOpenKey] = useState(null)
  const tab = TABS[activeTab]

  return (
    <section id="faqs" className="relative z-10 isolate bg-white text-[#1f1f1f]" aria-labelledby="faq-heading">
      <div className="mx-auto max-w-[900px] px-5 py-16 sm:px-6 sm:py-20 lg:px-8 lg:py-24">
        <div data-animate="up" className="text-center">
          <h2 id="faq-heading" className="font-head text-[clamp(32px,5vw,48px)] font-semibold tracking-[-0.03em] text-[#052424]">
            FAQs
          </h2>
          <p className="mt-6 text-[16px] leading-[1.65] text-[#1f1f1f] sm:text-[17px]">
            Here are the most common questions teams have before getting started with AtondaFleet.
          </p>
        </div>

        <div
          data-animate="up"
          className="-mx-2 mt-10 flex gap-2 overflow-x-auto px-2 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:justify-center sm:overflow-visible sm:px-0 [&::-webkit-scrollbar]:hidden"
          role="tablist"
          aria-label="FAQ categories"
        >
          {TABS.map((item, index) => {
            const selected = index === activeTab
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => {
                  setActiveTab(index)
                  setOpenKey(null)
                }}
                className={`shrink-0 rounded-[4px] px-3.5 py-2.5 text-[11px] font-bold uppercase tracking-[0.06em] transition duration-200 ${
                  selected
                    ? 'border border-[#052424] bg-[#052424] text-[#FF4B2B]'
                    : 'border border-[#d6d6d6] bg-transparent text-[#8c8c8c] hover:border-[#052424] hover:text-[#052424]'
                }`}
              >
                {item.label}
              </button>
            )
          })}
        </div>

        <div className="mt-3" role="tabpanel">
          {tab.items.map((item, index) => {
            const panelId = `${baseId}-panel-${tab.id}-${index}`
            const buttonId = `${baseId}-btn-${tab.id}-${index}`
            const open = openKey === `${tab.id}-${index}`
            return (
              <div key={item.q} className="border-b border-[#e8e2d4]">
                <button
                  type="button"
                  id={buttonId}
                  aria-expanded={open}
                  aria-controls={panelId}
                  onClick={() => setOpenKey(open ? null : `${tab.id}-${index}`)}
                  className="flex w-full items-start justify-between gap-4 py-5 text-left transition hover:text-[#052424] sm:items-center sm:gap-8 sm:py-[22px]"
                >
                  <span className={`min-w-0 text-[15px] font-medium leading-snug sm:text-[16px] md:text-[17px] ${open ? 'text-[#052424]' : 'text-black'}`}>
                    {item.q}
                  </span>
                  <PlusIcon open={open} />
                </button>
                <div
                  id={panelId}
                  role="region"
                  aria-labelledby={buttonId}
                  className={`grid transition-[grid-template-rows] duration-300 ease-out ${open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}
                >
                  <div className="overflow-hidden">
                    <p className="pb-5 pr-2 text-[14px] leading-relaxed text-[#1f1f1f] sm:pb-6 sm:pr-8 sm:text-[15px] lg:pr-12 [&_em]:italic [&_sup]:text-[10px]">
                      {item.a}
                    </p>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
