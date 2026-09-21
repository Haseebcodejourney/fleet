import TerminalStyleNotch from './TerminalStyleNotch'
import { BRAND } from './atondaBrand'

const BENEFITS = [
  {
    title: 'Orchestrate Cargo Operations',
    body: 'Live tracking and AI dispatch keep every truck, trailer, and load moving — fewer idle hours, tighter ETAs, and clearer handoffs across your network.',
  },
  {
    title: 'Build the System You Need',
    body: 'Start with the modules you need most — tracking, dispatch, compliance — and expand as your fleet grows. Live fast, low IT lift, cloud-first.',
  },
  {
    title: 'Cut Unnecessary Labor',
    body: 'Automated workflows reduce radio chase, paper logs, and manual status checks so dispatchers and drivers focus on moving freight.',
  },
  {
    title: 'Fast Payback',
    body: 'All-inclusive, priced as a service. Measurable payback in months from fuel, idle time, and missed-window savings — without a capital project.',
  },
]

export default function TerminalStyleYOSIntro() {
  return (
    <>
      <TerminalStyleNotch />
      <section className="relative z-20 bg-white px-5 py-16 text-[#052424] sm:px-6 sm:py-20 lg:px-10 lg:py-24" id="yos-intro">
        <div className="mx-auto max-w-[1280px]">
          <div data-animate="up" className="mx-auto max-w-[900px] text-center">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#8a8a8a]">{BRAND.name}</p>
            <h2 className="mt-3 font-head text-[clamp(28px,4.5vw,48px)] font-semibold leading-[1.12] tracking-[-0.03em] text-[#052424]">
              Introducing the {BRAND.name} {BRAND.product}
            </h2>
            <p className="mx-auto mt-5 max-w-[62ch] text-[15px] leading-relaxed text-[#1f1f1f] sm:text-[16px]">
              The {BRAND.name} {BRAND.product} ({BRAND.productShort}) uses live telemetry and autonomous decision
              intelligence to turn chaotic, manually run fleets into connected cargo operations. Its key benefits
              include:
            </p>
          </div>

          <ul className="mt-10 grid list-none gap-5 p-0 sm:mt-14 sm:grid-cols-2 sm:gap-8 lg:mt-16 lg:gap-10">
            {BENEFITS.map((item, index) => (
              <li
                key={item.title}
                data-animate="up"
                className="border-t border-[#e0e0e0] pt-6 sm:pt-7"
                style={{ transitionDelay: `${index * 60}ms` }}
              >
                <h3 className="font-head text-[18px] font-semibold leading-snug tracking-[-0.02em] text-[#052424] sm:text-[20px]">
                  {item.title}
                </h3>
                <p className="mt-3 text-[15px] leading-relaxed text-[#1f1f1f]">{item.body}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </>
  )
}
