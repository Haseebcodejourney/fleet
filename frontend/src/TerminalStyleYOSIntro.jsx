import TerminalStyleNotch from './TerminalStyleNotch'
import { BRAND } from './atondaBrand'

const BENEFITS = [
  {
    number: '01',
    label: 'Visibility',
    title: 'ELD-Powered Fleet Intelligence',
    body: 'Connect ELD location, duty status, diagnostics, fuel, and utilization signals to surface the exceptions that need a dispatcher’s attention.',
  },
  {
    number: '02',
    label: 'Safety',
    title: 'AI-Assisted Safety Decisions',
    body: 'Analyze hours-of-service and safety signals to prioritize coaching and help teams address risk before it disrupts a route.',
  },
  {
    number: '03',
    label: 'Explainability',
    title: 'Explainable ELD Insights',
    body: 'Translate vehicle-health, fuel, battery, and HOS records into evidence-linked recommendations that dispatchers can review and act on.',
  },
  {
    number: '04',
    label: 'Unified Operations',
    title: 'One Fleet Operating Picture',
    body: 'Bring live fleet status, safety, compliance, and vehicle-health data together so leaders can make decisions with the full operational context.',
  },
]

export default function TerminalStyleYOSIntro() {
  return (
    <>
      <TerminalStyleNotch />
      <section
        id="yos-intro"
        aria-labelledby="yos-intro-heading"
        className="relative z-20 bg-[#faf7f0] px-5 py-16 text-[#052424] sm:px-6 sm:py-20 lg:px-10 lg:py-24"
      >
        <div className="mx-auto max-w-[1280px]">
          <div data-animate="up" className="mx-auto max-w-[860px] text-center">
            <p className="inline-flex items-center gap-2.5 rounded-full border border-[#052424]/10 bg-white px-4 py-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#5f6f6f] shadow-[0_1px_2px_rgba(5,36,36,0.05)]">
              <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-[#FF4B2B]" />
              {BRAND.name} {BRAND.productShort}
            </p>
            <h2
              id="yos-intro-heading"
              className="mx-auto mt-5 max-w-[22ch] font-head text-[clamp(32px,5vw,56px)] font-semibold leading-[1.08] tracking-[-0.03em] text-[#052424]"
            >
              Introducing the {BRAND.name} {BRAND.product}
            </h2>
            <p className="mx-auto mt-5 max-w-[62ch] text-[15px] leading-relaxed text-[#43534f] sm:text-[17px]">
              The {BRAND.name} {BRAND.product} ({BRAND.productShort}) connects your fleet’s ELD, vehicle, driver, and dispatch data.
              AI-assisted insights help teams spot operational risk early, understand the signals behind it, and decide what to do next.
            </p>
          </div>

          <ul className="mt-12 grid list-none gap-5 p-0 sm:mt-14 sm:grid-cols-2 sm:gap-6 lg:mt-16 lg:gap-7">
            {BENEFITS.map((item, index) => (
              <li
                key={item.title}
                data-animate="up"
                className="group relative flex h-full flex-col overflow-hidden rounded-[20px] border border-[#052424]/10 bg-white p-6 shadow-[0_2px_10px_rgba(5,36,36,0.05),0_18px_40px_-24px_rgba(5,36,36,0.25)] transition duration-300 hover:-translate-y-1.5 hover:border-[#FF4B2B]/40 hover:shadow-[0_4px_14px_rgba(5,36,36,0.06),0_28px_56px_-24px_rgba(5,36,36,0.35)] sm:p-7 lg:p-8"
                style={{ transitionDelay: `${index * 60}ms` }}
              >
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 top-0 h-[3px] origin-left scale-x-0 bg-[#FF4B2B] transition-transform duration-300 group-hover:scale-x-100"
                />

                <div className="flex items-center gap-3.5">
                  <span
                    aria-hidden="true"
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#052424] text-[12px] font-bold tracking-[0.08em] text-white transition-colors duration-300 group-hover:bg-[#FF4B2B]"
                  >
                    {item.number}
                  </span>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#5f6f6f]">
                    {item.label}
                  </p>
                </div>

                <h3 className="mt-6 font-head text-[21px] font-semibold leading-[1.25] tracking-[-0.02em] text-[#052424] sm:text-[23px]">
                  {item.title}
                </h3>
                <p className="mt-3.5 text-[15px] leading-[1.65] text-[#43534f] sm:text-[16px]">
                  {item.body}
                </p>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </>
  )
}
