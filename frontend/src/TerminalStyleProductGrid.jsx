import TerminalStyleNotch from './TerminalStyleNotch'

const CARDS = [
  {
    number: '01',
    eyebrow: 'ELD Fleet Visibility',
    title: 'Know What Is Happening Now',
    description:
      'Unify live ELD location, duty status, and vehicle health so dispatch can see exceptions and act from one reliable fleet view.',
    image: 'https://a.storyblok.com/f/337048/768x432/ce73b10067/gate-entry.jpg/m/1200x0/filters:format(webp):quality(85)',
    imageAlt: 'Truck arriving at a fleet facility gate',
    cta: 'Fix Now',
    href: '#contact',
  },
  {
    number: '02',
    eyebrow: 'AI-Assisted Safety',
    title: 'Turn Driver Signals Into Safer Decisions',
    description:
      'Use ELD hours-of-service and safety signals to surface risk earlier, focus coaching, and support safer decisions on every route.',
    image: 'https://a.storyblok.com/f/337048/1272x1196/29dcba4210/yard.png/m/1200x0/filters:format(webp):quality(85)',
    imageAlt: 'Aerial view of trucks parked in a fleet yard',
    cta: 'Learn More',
    href: '#platform',
  },
  {
    number: '03',
    eyebrow: 'Predictive Operations',
    title: 'Put Vehicle Health Data to Work',
    description:
      'Turn engine diagnostics, fault codes, fuel, and utilization data into explainable fleet insights that help protect uptime as you scale.',
    image: 'https://a.storyblok.com/f/337048/2034x1150/c561abc6ba/r.webp/m/1200x0/filters:format(webp):quality(85)',
    imageAlt: 'Fleet vehicles lined up in a depot',
    cta: 'One System for All',
    href: '#contact',
  },
]

export default function TerminalStyleProductGrid() {
  return (
    <>
      <TerminalStyleNotch />
      <section
        id="product-grid"
        aria-labelledby="product-grid-heading"
        className="relative z-20 bg-white px-5 py-16 text-[#052424] sm:px-6 sm:py-20 lg:px-10 lg:py-24"
      >
        <div className="mx-auto max-w-[1280px]">
          <div data-animate="up" className="mx-auto max-w-[820px] text-center">
            <p className="inline-flex items-center gap-2.5 rounded-full border border-[#052424]/10 bg-[#faf7f0] px-4 py-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#5f6f6f] shadow-[0_1px_2px_rgba(5,36,36,0.05)]">
              <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-[#FF4B2B]" />
              ELD Intelligence
            </p>
            <h2
              id="product-grid-heading"
              className="mx-auto mt-5 max-w-[18ch] font-head text-[clamp(32px,5vw,56px)] font-semibold leading-[1.08] tracking-[-0.03em] text-[#052424]"
            >
              Turn ELD data into smarter fleet decisions.
            </h2>
            <p className="mx-auto mt-5 max-w-[62ch] text-[15px] leading-relaxed text-[#43534f] sm:text-[17px]">
              Live location, duty status, safety signals, and vehicle health — brought
              together in one operating picture, so your team can spot exceptions early
              and act with confidence.
            </p>
          </div>

          <div className="mt-12 grid gap-5 sm:mt-14 sm:gap-6 md:grid-cols-2 lg:mt-16 lg:grid-cols-3 lg:gap-7">
            {CARDS.map((card, index) => (
              <article
                key={card.number}
                data-animate="up"
                className={`group relative flex h-full flex-col overflow-hidden rounded-[20px] border border-[#052424]/10 bg-white p-6 shadow-[0_2px_10px_rgba(5,36,36,0.05),0_18px_40px_-24px_rgba(5,36,36,0.25)] transition duration-300 hover:-translate-y-1.5 hover:border-[#FF4B2B]/40 hover:shadow-[0_4px_14px_rgba(5,36,36,0.06),0_28px_56px_-24px_rgba(5,36,36,0.35)] sm:p-7 ${index === 2 ? 'md:col-span-2 lg:col-span-1' : ''}`}
                style={{ transitionDelay: `${index * 80}ms` }}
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
                    {card.number}
                  </span>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#5f6f6f]">
                    {card.eyebrow}
                  </p>
                </div>

                <div className="flex flex-1 flex-col">
                  <h3 className="mt-6 font-head text-[23px] font-semibold leading-[1.22] tracking-[-0.02em] text-[#052424] sm:text-[25px]">
                    {card.title}
                  </h3>
                  <p className="mt-3.5 text-[15px] leading-[1.65] text-[#43534f] sm:text-[16px]">
                    {card.description}
                  </p>
                </div>

                <div className="relative mt-7 overflow-hidden rounded-[14px] bg-[#e8e4da]">
                  <img
                    src={card.image}
                    srcSet={`${card.image.replace('/m/1200x0/','/m/480x0/')} 480w, ${card.image.replace('/m/1200x0/','/m/800x0/')} 800w, ${card.image} 1200w`}
                    sizes="(min-width:1024px) 400px, (min-width:640px) 50vw, 100vw"
                    width={1200}
                    height={750}
                    alt={card.imageAlt}
                    className="aspect-[16/10] w-full object-cover transition duration-500 ease-out group-hover:scale-[1.05]"
                    loading="lazy"
                    decoding="async"
                    draggable={false}
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,transparent_55%,rgba(5,36,36,0.28)_100%)] opacity-70 transition-opacity duration-300 group-hover:opacity-100"
                  />
                </div>

                <div className="mt-6 border-t border-[#052424]/10 pt-6">
                  <a
                    href={card.href}
                    aria-label={`${card.cta} — ${card.title}`}
                    className="inline-flex items-center gap-2.5 rounded-[6px] bg-[#052424] px-6 py-3.5 text-[11px] font-bold uppercase tracking-[0.12em] text-white transition duration-200 hover:bg-[#FF4B2B] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-[#FF4B2B]"
                  >
                    {card.cta}
                    <span
                      aria-hidden="true"
                      className="text-[13px] leading-none transition-transform duration-200 group-hover:translate-x-0.5"
                    >
                      →
                    </span>
                  </a>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>
    </>
  )
}
