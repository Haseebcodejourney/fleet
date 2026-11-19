import { useEffect, useMemo, useState } from 'react'
import { useLayoutEffect } from 'react'
import { apiRequest } from './appShared'
import TerminalStyleFooter from './TerminalStyleFooter'
import TerminalStyleHeader from './TerminalStyleHeader'

export default function PrivacyPolicyPage({ startDemo }) {
  const [policyMeta, setPolicyMeta] = useState(null)
  const [policyMetaError, setPolicyMetaError] = useState('')

  useEffect(() => {
    let cancelled = false
    const loadPolicyMeta = async () => {
      try {
        const response = await apiRequest('/legal/privacy-policy')
        if (!cancelled) {
          setPolicyMeta(response)
          setPolicyMetaError('')
        }
      } catch (error) {
        if (!cancelled) {
          setPolicyMetaError(error?.message || 'Could not load privacy policy metadata.')
        }
      }
    }
    loadPolicyMeta()
    return () => {
      cancelled = true
    }
  }, [])

  const effectiveDate = useMemo(() => {
    if (!policyMeta?.effective_date) return 'October 27, 2026'
    const parsed = new Date(policyMeta.effective_date)
    return Number.isNaN(parsed.getTime())
      ? policyMeta.effective_date
      : parsed.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
  }, [policyMeta])

  const lastUpdated = useMemo(() => {
    if (!policyMeta?.last_updated) return 'October 28, 2026'
    const parsed = new Date(policyMeta.last_updated)
    return Number.isNaN(parsed.getTime())
      ? policyMeta.last_updated
      : parsed.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
  }, [policyMeta])
  useLayoutEffect(() => {
    window.scrollTo(0, 0)
  }, [])
  return (
    <div className="min-h-screen bg-white text-[#052424]">
      <TerminalStyleHeader onRequestDemo={startDemo} />

      <main className="pt-24 pb-16">
        <section className="mx-auto w-full max-w-5xl px-6 sm:px-8">
          <header className="mb-8 border-b border-[#052424]/10 pb-6">
            <p className="mb-2 font-head text-xs font-semibold uppercase tracking-[0.22em] text-[#0E5D5D]">Legal</p>
            <h1 className="font-head text-3xl font-semibold tracking-tight text-[#052424] sm:text-4xl">{policyMeta?.title || 'AtondaFleet Privacy Policy'}</h1>
            <div className="mt-3 space-y-1 text-sm text-[#052424]/70">
              <p><strong>Effective Date:</strong> {effectiveDate}</p>
              <p><strong>Last Updated:</strong> {lastUpdated}</p>
            </div>
            {policyMetaError ? (
              <p className="mt-3 rounded border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800">
                Privacy policy API is currently unavailable: {policyMetaError}. Displaying the local policy copy.
              </p>
            ) : null}
          </header>

          <div className="space-y-8 text-[15px] leading-7 text-[#052424]/90">
            <section>
              <p>
                This Privacy Policy explains how AtondaFleet (&quot;AtondaFleet,&quot; &quot;we,&quot; &quot;us,&quot; or &quot;our&quot;), a company based in the United States,
                collects, uses, shares, and protects personal information when you visit our website or use our fleet management,
                driver compliance, and logistics platform (together, the &quot;Services&quot;).
              </p>
              <p className="mt-3">If you do not agree with this Policy, please do not use the Services.</p>
            </section>

            <section>
              <h2 className="mb-2 font-head text-xl font-semibold text-[#052424]">1. Our Role: Customers and Drivers</h2>
              <p className="mb-3">AtondaFleet serves businesses (&quot;Customers&quot;) that operate vehicles and manage drivers. This affects how your information is handled:</p>
              <ul className="list-disc space-y-2 pl-6">
                <li><strong>Customer account holders and website visitors.</strong> For information about you as a user of our website or account, AtondaFleet acts as the business responsible for that information.</li>
                <li><strong>Drivers and other individuals whose data is entered by a Customer.</strong> Customers decide what driver, vehicle, route, and compliance data to put into the Services. For this data, AtondaFleet generally acts as a <strong>service provider (processor)</strong> on the Customer&apos;s behalf and handles it under our agreement with that Customer.</li>
              </ul>
              <p className="mt-3">
                If you are a driver and have questions about your data, your employer or the fleet operator that uses AtondaFleet is
                usually the best first contact. We will help them respond to your request where we can (see Section 9).
              </p>
            </section>

            <section>
              <h2 className="mb-2 font-head text-xl font-semibold text-[#052424]">2. Information We Collect</h2>
              <h3 className="mb-2 mt-4 font-head text-lg font-semibold text-[#052424]">2.1 Information you provide directly</h3>
              <ul className="list-disc space-y-2 pl-6">
                <li><strong>Account information:</strong> name, email address, company name, role, password (stored only as a hash), login and verification codes, and email verification status.</li>
                <li><strong>Sign-in with Google:</strong> if you choose Google sign-in, we receive your Google account identifier, name, and email address.</li>
                <li><strong>Driver and employee records (entered by Customers):</strong> full name, email, phone number, date of birth, address, driver&apos;s license number, class, state, and issue and expiry dates, emergency contact name and phone number, notes, and truck assignment.</li>
                <li><strong>Uploaded documents:</strong> driver documents such as licenses, medical certificates, and other compliance files, along with file names, document types, and expiry dates.</li>
                <li><strong>Vehicle information:</strong> license plate, make, model, year, capacity, dimensions, mileage, and status.</li>
                <li><strong>Trip and route information:</strong> origin, destination, cargo descriptions, schedules, and route notes.</li>
                <li><strong>Maintenance and compliance records:</strong> maintenance history, vendors, costs, fuel and tax data, and IFTA reporting information.</li>
                <li><strong>Communications:</strong> messages you send to us, including support requests.</li>
                <li><strong>Subscription inquiries:</strong> if you ask about a plan or quote, we may use the company, fleet-size, plan, billing-frequency, and contact details you provide to respond and prepare pricing. Plans may be monthly or annual, and pricing depends on fleet size.</li>
              </ul>
              <p className="mt-3">
                We do not currently process subscription payments through the Services or collect payment card or bank account
                details through the Services. Payment providers and payment-data handling will be identified before any online
                payment feature is offered.
              </p>

              <h3 className="mb-2 mt-6 font-head text-lg font-semibold text-[#052424]">2.2 Information collected automatically</h3>
              <ul className="list-disc space-y-2 pl-6">
                <li><strong>Location and telematics data:</strong> GPS coordinates, speed, heading, odometer readings, ignition status, timestamps, route history, and geofence, idle, and hazard alerts. This data may come from ELD or telematics devices, connected vehicles, or Customer-provided data feeds.</li>
                <li><strong>Usage and device data:</strong> login activity, IP address, browser type, device information, pages and features used, and error logs.</li>
                <li><strong>Notification metadata:</strong> delivery status of emails and webhook notifications.</li>
              </ul>

              <h3 className="mb-2 mt-6 font-head text-lg font-semibold text-[#052424]">2.3 Information from third parties</h3>
              <ul className="list-disc space-y-2 pl-6">
                <li><strong>Weather, mapping, and route hazard providers,</strong> which return conditions and hazard information for locations along a route.</li>
                <li><strong>Google,</strong> if you use Google sign-in.</li>
                <li><strong>Customers,</strong> who provide information about their drivers, vehicles, and operations.</li>
              </ul>

              <h3 className="mb-2 mt-6 font-head text-lg font-semibold text-[#052424]">2.4 Sensitive personal information</h3>
              <p>
                Some information we handle is considered sensitive under U.S. state privacy laws, including <strong>driver&apos;s license
                numbers, precise geolocation, account log-in credentials, and health-related information</strong> that may appear in
                uploaded medical certificates. We use this information only to provide the Services and as described in this Policy,
                and we do not use it to infer characteristics about individuals.
              </p>
            </section>

            <section>
              <h2 className="mb-2 font-head text-xl font-semibold text-[#052424]">3. How We Use Information</h2>
              <p className="mb-3">We use information to:</p>
              <ul className="list-disc space-y-2 pl-6">
                <li>create and manage accounts, and authenticate and secure access;</li>
                <li>provide fleet, driver, vehicle, dispatch, route, and compliance management features;</li>
                <li>track vehicle location and status, and generate geofence, idle, hazard, and expiry alerts;</li>
                <li>maintain maintenance and IFTA records and support regulatory compliance workflows;</li>
                <li>send verification codes, security notices, service messages, and notifications;</li>
                <li>provide customer support and respond to requests;</li>
                <li>monitor, maintain, troubleshoot, and improve the Services;</li>
                <li>detect, prevent, and investigate fraud, abuse, and security incidents;</li>
                <li>comply with legal obligations and enforce our terms.</li>
              </ul>
              <p className="mt-3">
                We may also create aggregated or de-identified data that does not reasonably identify any person, and use it for
                analytics and product improvement. We will not try to re-identify that data.
              </p>
            </section>

            <section>
              <h2 className="mb-2 font-head text-xl font-semibold text-[#052424]">4. How We Share Information</h2>
              <p className="mb-3"><strong>We do not sell personal information, and we do not share it for cross-context behavioral advertising.</strong></p>
              <p className="mb-3">We may disclose information to:</p>
              <ul className="list-disc space-y-2 pl-6">
                <li><strong>Service providers</strong> that help us operate the Services, such as cloud hosting, file storage, email delivery, mapping, weather, and hazard data providers, and support tools. They may use the data only to perform services for us.</li>
                <li><strong>Your Customer organization.</strong> If you use the Services through an employer or fleet operator, their authorized users can see the data relating to their fleet, including driver and location data.</li>
                <li><strong>Legal and safety recipients,</strong> such as courts, regulators, insurers, or law enforcement, when we believe disclosure is required by law or needed to protect rights, safety, or property.</li>
                <li><strong>Successors,</strong> in connection with a merger, acquisition, financing, or sale of assets. We will provide notice if your information becomes subject to a different privacy policy.</li>
                <li><strong>Others with your direction or consent,</strong> such as when you enable a webhook or integration.</li>
              </ul>
            </section>

            <section>
              <h2 className="mb-2 font-head text-xl font-semibold text-[#052424]">5. Location Data</h2>
              <p>
                Location and telematics data is central to the Services. It is collected from vehicles and devices configured by or
                for a Customer. AtondaFleet does not collect location data from drivers&apos; personal phones unless a Customer
                configures that feature. Customers are responsible for giving their drivers any required notices and obtaining any
                consents required by law for vehicle tracking and monitoring. We use location data to provide the Services and not
                for advertising.
              </p>
            </section>

            <section>
              <h2 className="mb-2 font-head text-xl font-semibold text-[#052424]">6. Cookies and Similar Technologies</h2>
              <p>
                We use cookies and similar technologies that are necessary for login, session management, security, and basic
                functionality. We do not currently use third-party advertising cookies. If we add analytics or advertising tools, we
                will update this Policy and, where required, provide choices.
              </p>
              <p className="mt-3">
                <strong>Do Not Track / Global Privacy Control.</strong> Because we do not sell or share personal information for
                targeted advertising, we do not change our practices in response to these signals. We honor opt-out preference
                signals where required by law.
              </p>
            </section>

            <section>
              <h2 className="mb-2 font-head text-xl font-semibold text-[#052424]">7. Data Retention</h2>
              <p className="mb-3">We keep personal information only as long as needed for the purposes described in this Policy.</p>
              <ul className="list-disc space-y-2 pl-6">
                <li><strong>Account data:</strong> while your account is active and for a reasonable period afterward for legal, tax, and dispute-resolution purposes.</li>
                <li><strong>Customer-entered driver, vehicle, telematics, and compliance records:</strong> for as long as the Customer&apos;s account is active or the Customer instructs, and then for up to 6 months after termination unless a longer period is required by law. Customers can delete records within the Services or ask us to do so.</li>
                <li><strong>Backups and logs:</strong> for a limited period, after which they are overwritten or deleted.</li>
              </ul>
              <p className="mt-3">
                Some records, such as those related to IFTA, driver qualification, or hours of service, may be subject to legal
                retention requirements that Customers must follow. When data is no longer needed, we delete it or de-identify it.
              </p>
            </section>

            <section>
              <h2 className="mb-2 font-head text-xl font-semibold text-[#052424]">8. Security</h2>
              <p>
                We use administrative, technical, and physical safeguards designed to protect personal information, including hashed
                passwords, access controls, restricted internal access, and secure handling of uploaded files. No system is
                completely secure, so we cannot guarantee absolute security. Please use a strong, unique password and notify us
                immediately of any suspected unauthorized access.
              </p>
              <p className="mt-3">
                If we learn of a security breach affecting your personal information, we will notify affected users and regulators
                as required by applicable law.
              </p>
            </section>

            <section>
              <h2 className="mb-2 font-head text-xl font-semibold text-[#052424]">9. Your Privacy Rights</h2>
              <h3 className="mb-2 mt-4 font-head text-lg font-semibold text-[#052424]">9.1 All users</h3>
              <p>You may ask us to access, correct, or delete your account information by contacting us at the address in Section 14.</p>

              <h3 className="mb-2 mt-6 font-head text-lg font-semibold text-[#052424]">9.2 State privacy rights</h3>
              <p className="mb-3">Residents of California, Colorado, Connecticut, Virginia, Texas, Oregon, and other states with privacy laws may have the right to:</p>
              <ul className="list-disc space-y-2 pl-6">
                <li><strong>know</strong> what personal information we collect, use, and disclose, and receive a copy;</li>
                <li><strong>correct</strong> inaccurate personal information;</li>
                <li><strong>delete</strong> personal information, subject to legal exceptions;</li>
                <li><strong>opt out</strong> of the sale or sharing of personal information or targeted advertising (we do neither);</li>
                <li><strong>limit</strong> the use of sensitive personal information (we use it only for purposes permitted by law, such as providing the Services);</li>
                <li><strong>not be discriminated against</strong> for exercising these rights.</li>
              </ul>
              <p className="mt-3">
                <strong>California:</strong> In the past 12 months, we have collected the categories of information listed in Section 2
                (identifiers, personal records, protected characteristics such as date of birth, geolocation data, professional and
                employment-related information, and sensitive personal information). We disclosed them only to service providers for
                business purposes as described in Section 4. We have not sold or shared personal information.
              </p>

              <h3 className="mb-2 mt-6 font-head text-lg font-semibold text-[#052424]">9.3 How to make a request</h3>
              <p>
                Email us at <a className="underline" href="mailto:hello@atondafleet.com">hello@atondafleet.com</a> with your name, email address, and a description of your request. We may need to
                verify your identity, and you may use an authorized agent, who we may require to provide proof of authority. We will
                respond within the time required by law, generally 45 days. If we deny your request, you may appeal by replying to our
                response, and you may contact your state attorney general.
              </p>

              <h3 className="mb-2 mt-6 font-head text-lg font-semibold text-[#052424]">9.4 Requests from drivers</h3>
              <p>
                If your information was entered by a Customer, we may direct you to that Customer, who controls the data. We will
                assist the Customer in responding to your request as required by our agreement.
              </p>
            </section>

            <section>
              <h2 className="mb-2 font-head text-xl font-semibold text-[#052424]">10. Third-Party Services and Links</h2>
              <p>
                The Services may link to or integrate with third-party services, including Google sign-in and mapping and weather
                providers. Their handling of information is governed by their own privacy policies, and we are not responsible for
                their practices.
              </p>
            </section>

            <section>
              <h2 className="mb-2 font-head text-xl font-semibold text-[#052424]">11. Children&apos;s Privacy</h2>
              <p>
                The Services are intended for businesses and are not directed to anyone under 18. We do not knowingly collect
                personal information from children. If you believe a child has provided us information, contact us and we will
                delete it.
              </p>
            </section>

            <section>
              <h2 className="mb-2 font-head text-xl font-semibold text-[#052424]">12. International Users and Data Location</h2>
              <p>
                We operate in the United States, and information is processed and stored in the United States. If you access the
                Services from outside the U.S., you understand your information will be transferred to and processed in the U.S.,
                where privacy laws may differ from those in your country.
              </p>
            </section>

            <section>
              <h2 className="mb-2 font-head text-xl font-semibold text-[#052424]">13. Changes to This Policy</h2>
              <p>
                We may update this Policy from time to time. We will post the updated version with a new &quot;Last Updated&quot; date and,
                for material changes, notify you through the Services or by email. Continued use after changes take effect means
                you accept the updated Policy.
              </p>
            </section>

            <section>
              <h2 className="mb-2 font-head text-xl font-semibold text-[#052424]">14. Contact Us</h2>
              <p><strong>AtondaFleet</strong></p>
              <p>Attn: Privacy</p>
              <p> 8356 scenic view drive,Breinigsville PA 18031</p>
              <p>8356 scenic view drive, Breinigsville PA 18031</p>
              <p>Email: <a className="underline" href="mailto:info@atondafleet.com">info@atondafleet.com</a></p>
              <p>Phone: <a className="underline" href="tel:+19177536653">+1 (917) 753 6653</a></p>
            </section>
          </div>
        </section>
      </main>

      <TerminalStyleFooter />
    </div>
  )
}
