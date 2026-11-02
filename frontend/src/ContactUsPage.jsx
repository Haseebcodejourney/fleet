import { useLayoutEffect } from 'react'
import TerminalStyleContact from './TerminalStyleContact'
import TerminalStyleFooter from './TerminalStyleFooter'
import TerminalStyleHeader from './TerminalStyleHeader'
export default function ContactUsPage({ startDemo }) {
  useLayoutEffect(() => {
    window.scrollTo(0, 0)
  }, [])

  return (
    <div className="min-h-screen bg-white text-[#052424]">
      <TerminalStyleHeader onRequestDemo={startDemo} />
      <main className="pt-20 sm:pt-24">
        <TerminalStyleContact />
      </main>
      <TerminalStyleFooter />
    </div>
  )
}
