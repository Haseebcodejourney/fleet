import TerminalStyleContact from './TerminalStyleContact'
import TerminalStyleFooter from './TerminalStyleFooter'
import TerminalStyleHeader from './TerminalStyleHeader'
import ChatbotDemo from './ChatbotDemo'

export default function ContactUsPage({ startDemo }) {
  return (
    <div className="min-h-screen bg-white text-[#052424]">
      <TerminalStyleHeader onRequestDemo={startDemo} />
      <main className="pt-20 sm:pt-24">
        <TerminalStyleContact />
      </main>
      <TerminalStyleFooter />
      <ChatbotDemo />
    </div>
  )
}
