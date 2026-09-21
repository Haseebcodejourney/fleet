import { useState } from 'react'

const PROMPTS = [
  'What needs attention now?',
  'Show fleet efficiency',
  'How can I reduce idle time?',
]

const ANSWERS = {
  'What needs attention now?': '3 alerts need review: one delayed route, one idle vehicle, and one maintenance check due today.',
  'Show fleet efficiency': 'Your demo fleet is 90% on time with 42 vehicles connected and 38 currently moving to plan.',
  'How can I reduce idle time?': 'Start with ATD-101 near Newark. A route handoff and driver coaching reminder could prevent the next idle window.',
}

function ChatIcon({ close = false }) {
  return close ? (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true">
      <path d="m6 6 12 12M18 6 6 18" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  ) : (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" aria-hidden="true">
      <path d="M5 6.5A2.5 2.5 0 0 1 7.5 4h9A2.5 2.5 0 0 1 19 6.5v6a2.5 2.5 0 0 1-2.5 2.5H12l-4.5 4v-4h-.0A2.5 2.5 0 0 1 5 12.5v-6Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M8.5 9h7M8.5 12h4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  )
}

export default function ChatbotDemo() {
  const [open, setOpen] = useState(false)
  const [selectedPrompt, setSelectedPrompt] = useState('')

  const choosePrompt = (prompt) => setSelectedPrompt(prompt)

  return (
    <div className="fixed bottom-[1.5rem] right-[1.5rem] z-50 sm:bottom-[2rem] sm:right-[2rem]">
      {open ? (
        <section
          className="w-[min(480px,calc(100vw-2rem))] overflow-hidden border border-[#d9d9d4] bg-[#f8f8f5] text-[#052424] shadow-[0_28px_90px_rgba(5,36,36,.2)]"
          aria-label="Atonda AI chatbot demo"
        >
          <header className="flex items-center justify-between border-b border-[#e5e5df] bg-[#f8f8f5] px-5 py-4">
            <div className="flex items-center gap-3">
              <span className="grid h-9 w-9 place-items-center bg-[#FF4B2B] text-[#052424]">
                <ChatIcon />
              </span>
              <div>
                <p className="m-0 font-head text-[15px] font-bold tracking-[.01em] text-[#052424]">Atonda AI</p>
                <p className="m-0 text-[10px] uppercase tracking-[.14em] text-[#7f7f7f]">Fleet operations copilot</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="flex h-9 items-center gap-1.5 border border-[#d9d9d4] px-2.5 text-[#6f6f68] transition hover:border-[#FF4B2B] hover:bg-[#fff1ed] hover:text-[#052424]"
              aria-label="Close chatbot"
              title="Close chatbot"
            >
              <ChatIcon close />
              <span className="hidden text-[10px] font-bold uppercase tracking-[.1em] sm:inline">Close</span>
            </button>
          </header>

          <div className="max-h-[min(600px,calc(100vh-9rem))] space-y-4 overflow-y-auto px-5 py-5">
            <div className="max-w-[88%] bg-[#f2f2ed] px-4 py-3.5 text-[14px] leading-relaxed text-[#1f1f1f]">
              I can help you understand fleet status, route risk, and operational priorities.
            </div>

            {selectedPrompt ? (
              <>
                <div className="ml-auto max-w-[88%] bg-[#FF4B2B] px-4 py-3.5 text-[14px] leading-relaxed text-[#052424]">
                  {selectedPrompt}
                </div>
                <div className="max-w-[94%] border border-[#e5e5df] bg-[#fbfbf8] px-4 py-3.5 text-[14px] leading-relaxed text-[#1f1f1f]">
                  {ANSWERS[selectedPrompt]}
                </div>
              </>
            ) : null}

            <div className="pt-1">
              <p className="mb-2 text-[10px] font-bold uppercase tracking-[.14em] text-[#8a8a8a]">Try a question</p>
              <div className="flex flex-wrap gap-2">
                {PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => choosePrompt(prompt)}
                    className="border border-[#d9d9d4] px-2.5 py-2 text-left text-[11px] leading-tight text-[#4b4b4b] transition hover:border-[#FF4B2B]/70 hover:text-[#052424]"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="border-t border-[#e5e5df] px-5 py-4">
            <div className="flex items-center gap-2 border border-[#d9d9d4] bg-[#fbfbf8] px-3.5 py-3">
              <span className="flex-1 text-[13px] text-[#999991]">Ask about your operation...</span>
              <span className="text-[10px] uppercase tracking-[.1em] text-[#999991]">Demo</span>
            </div>
          </div>
        </section>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="group flex items-center gap-3 border border-[#d9d9d4] bg-[#f8f8f5] py-2 pl-2 pr-4 text-[#052424] shadow-[0_14px_34px_rgba(5,36,36,.16)] transition hover:border-[#FF4B2B]"
          aria-label="Open Atonda AI chatbot demo"
        >
          <span className="grid h-11 w-11 place-items-center bg-[#FF4B2B] text-[#052424] shadow-[0_0_0_0_rgba(255,75,43,.35)] transition group-hover:shadow-[0_0_0_8px_rgba(255,75,43,.12)]">
            <ChatIcon />
          </span>
          <span className="hidden text-left sm:block">
            <strong className="block font-head text-[12px] font-bold">Ask Atonda AI</strong>
            <small className="block text-[10px] text-[#7f7f7f]">Fleet answers, at a glance</small>
          </span>
        </button>
      )}
    </div>
  )
}
