import { useState } from 'react'
import TerminalStyleNotch from './TerminalStyleNotch'
import { apiRequest } from './appShared'

const FLEET_SIZES = ['1–5', '6–20', '21–50', '51–100', '101+']
const HELP_OPTIONS = [
  'Schedule a 30-minute meeting with a fleet expert',
  'Schedule an AtondaFleet demo',
  'Arrange ROI consultation',
  'Set up a proof of value on a live lane',
  'Something else',
]

const BULLETS = ['30-minute demo', 'Needs discovery call', 'Fleet ROI assessment']

const FIELD =
  'w-full border-0 border-b border-white/35 bg-transparent pb-2.5 pt-1 text-[15px] text-white outline-none transition placeholder:text-white/35 focus:border-[#FF4B2B]'

const LABEL = 'mb-2 block text-[12px] font-medium text-white/90'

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
  const [submitted, setSubmitted] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [submissionError, setSubmissionError] = useState('')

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

  return (
    <>
      <TerminalStyleNotch />
      <section id="contact" className="relative z-10 isolate bg-white text-[#052424]">
        <div className="mx-auto max-w-[1280px] px-6 pb-6 pt-16 sm:px-8 sm:pt-20 lg:px-10 lg:pt-24">
          <h2
            data-animate="up"
            className="mx-auto max-w-4xl text-center font-head text-[clamp(32px,4.6vw,52px)] font-semibold leading-[1.12] tracking-[-0.02em] text-[#052424]"
          >
            Contact us and we will be in touch
            <br className="hidden sm:block" />
            <span className="sm:hidden"> </span>
            same day, your way
          </h2>

          <div className="mt-12 grid items-start gap-10 lg:mt-16 lg:grid-cols-[1fr_1.15fr] lg:gap-14">
            <div data-animate="left" className="max-w-xl pt-1">
              <p className="text-[16px] leading-relaxed text-[#1f1f1f]">
                Fill out the form, and we&apos;ll be happy to discuss how AtondaFleet can help you run cargo and fleet
                operations with confidence:
              </p>

              <ul className="mt-6 space-y-3">
                {BULLETS.map((item) => (
                  <li key={item} className="flex items-start gap-3 text-[16px] text-[#1f1f1f]">
                    <span className="mt-[7px] h-2 w-2 shrink-0 rounded-full bg-[#FF4B2B]" aria-hidden="true" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>

            </div>

            <form
              data-animate="right"
              className="rounded-[18px] bg-[#052424] p-6 text-white shadow-[0_20px_60px_rgba(5,36,36,0.12)] sm:p-8 lg:p-9"
              onSubmit={handleSubmit}
            >
              {submitted ? (
                <div className="flex min-h-[320px] flex-col items-center justify-center text-center">
                  <p className="font-head text-[22px] font-semibold text-[#FF4B2B]">Thank you!</p>
                  <p className="mt-3 max-w-[32ch] text-[15px] leading-relaxed text-white/80">
                    A fleet expert will reach out same day — your way.
                  </p>
                </div>
              ) : (
                <div>
                  <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.16em] text-white/55">
                    Step {step} of 2
                  </p>
                  {step === 1 ? (
                    <>
                      <h3 className="mb-6 text-[18px] font-semibold text-white sm:text-[20px]">Contact details</h3>
                      <div className="grid gap-x-8 gap-y-7 sm:grid-cols-2">
                        <div>
                          <label className={LABEL} htmlFor="f-name">
                            Full Name <span>*</span>
                          </label>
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
                        </div>

                        <div>
                          <label className={LABEL} htmlFor="f-role">
                            Role or Position <span>*</span>
                          </label>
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
                        </div>

                        <div>
                          <label className={LABEL} htmlFor="f-phone">
                            Phone Number
                          </label>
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
                        </div>

                        <div>
                          <label className={LABEL} htmlFor="f-email">
                            Email <span>*</span>
                          </label>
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
                        </div>

                        <div className="sm:col-span-2">
                          <label className={LABEL} htmlFor="f-company">
                            Company Name <span>*</span>
                          </label>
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
                        </div>

                        <div className="sm:col-span-2">
                          <label className={LABEL} htmlFor="f-help">
                            How Can We Help? <span>*</span>
                          </label>
                          <div className="relative">
                            <select
                              id="f-help"
                              className={`${FIELD} appearance-none pr-8 ${form.help ? 'text-white' : 'text-white/35'}`}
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
                            <span
                              className="pointer-events-none absolute right-0 top-1/2 -translate-y-1/2 text-white/50"
                              aria-hidden="true"
                            >
                              ▾
                            </span>
                          </div>
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={!canContinue}
                        className="mt-9 w-full rounded-[4px] bg-[#1a3333] py-4 text-[12px] font-bold uppercase tracking-[0.14em] text-white transition duration-200 enabled:hover:bg-[#FF4B2B] enabled:hover:text-[#052424] disabled:cursor-default disabled:opacity-55 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF4B2B]"
                      >
                        Continue
                      </button>
                    </>
                  ) : (
                    <>
                      <fieldset className="border-0 p-0">
                        <legend className="mb-5 text-[18px] font-semibold leading-snug text-white sm:text-[20px]">
                          How many vehicles do you operate?
                        </legend>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          {FLEET_SIZES.map((size, index) => {
                            const selected = form.fleet_size === size
                            return (
                              <label
                                key={size}
                                className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-md border px-4 py-3 text-[15px] transition focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#FF4B2B] ${
                                  selected
                                    ? 'border-[#FF4B2B] bg-white/10 text-white'
                                    : 'border-white/25 text-white/85 hover:border-white/55'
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
                                <span
                                  aria-hidden="true"
                                  className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                                    selected ? 'border-[#FF4B2B]' : 'border-white/55'
                                  }`}
                                >
                                  {selected && <span className="h-2 w-2 rounded-full bg-[#FF4B2B]" />}
                                </span>
                                <span>{size}</span>
                              </label>
                            )
                          })}
                        </div>
                      </fieldset>

                      {submissionError && (
                        <p role="alert" className="mt-6 rounded-md border border-red-300/40 bg-red-950/40 p-3 text-sm text-red-100">
                          {submissionError}
                        </p>
                      )}

                      <div className="mt-8 flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
                        <button
                          type="button"
                          onClick={() => setStep(1)}
                          className="w-full rounded-[4px] border border-white/30 px-5 py-4 text-[12px] font-bold uppercase tracking-[0.14em] text-white transition hover:border-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:w-auto"
                        >
                          Back
                        </button>
                        <button
                          type="submit"
                          disabled={submitting || !form.fleet_size}
                          className="w-full rounded-[4px] bg-[#1a3333] py-4 text-[12px] font-bold uppercase tracking-[0.14em] text-white transition duration-200 enabled:hover:bg-[#FF4B2B] enabled:hover:text-[#052424] disabled:cursor-default disabled:opacity-55 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF4B2B] sm:w-auto sm:min-w-40"
                        >
                          {submitting ? 'Submitting…' : submissionError ? 'Retry' : 'Submit'}
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}
            </form>
          </div>
        </div>
      </section>
    </>
  )
}
