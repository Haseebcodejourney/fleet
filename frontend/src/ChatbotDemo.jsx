import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { AtondaMark } from './atondaBrand'
import { answerFromSite, dangerousRiskBoard, gatherFleetSnapshot, greeting, suggestions } from './chatEngine'

function RiskBoard({ board }) {
  return (
    <section className="rounded-2xl bg-[#ffffff] p-4 shadow-[0_10px_30px_rgba(5,36,36,.06)] ring-1 ring-[#052424]/8" aria-label="Dangerous driving risks">
      <p className="m-0 text-[10px] font-bold uppercase tracking-[.16em] text-[#FF4B2B]">Dangerous driving · last {board.days} days</p>
      <p className="m-0 mt-2 text-[14px] leading-snug text-[#052424]">
        <strong>{board.topName}</strong> committed the most: {board.topCount} high-severity events.
      </p>
      <p className="m-0 mt-1 text-[12px] leading-snug text-[#5c6563]">
        {board.high} high-severity events across {board.drivers} drivers.
      </p>
      <ol className="m-0 mt-3 list-none space-y-2.5 p-0">
        {board.rows.map((row, index) => (
          <li key={row.name} className="rounded-xl bg-[#fff8f6] px-3 py-2.5 text-[12px] leading-snug">
            <p className="m-0 font-semibold text-[#052424]">{index + 1}. {row.name} · {row.count} events</p>
            <p className="m-0 mt-0.5 text-[#24302e]">{row.breakdown}</p>
            <p className="m-0 mt-0.5 text-[#3d4543]">{row.latest}</p>
          </li>
        ))}
      </ol>
    </section>
  )
}

function renderInline(line) {
  return String(line).split(/(\*\*[^*]+\*\*)/g).map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={index} className="font-semibold">{part.slice(2, -2)}</strong>
    }
    return <span key={index}>{part}</span>
  })
}

function RichText({ text }) {
  const lines = String(text || '').split('\n')
  return (
    <div className="space-y-1">
      {lines.map((line, index) => {
        if (!line.trim()) return <div key={index} className="h-2" />
        const bullet = /^\s*•\s*/.test(line)
        const body = bullet ? line.replace(/^\s*•\s*/, '') : line
        return (
          <p key={index} className={`m-0 leading-relaxed ${bullet ? 'pl-1' : ''}`}>
            {bullet ? <span className="mr-1.5 font-bold text-[#FF4B2B]">•</span> : null}
            {renderInline(body)}
          </p>
        )
      })}
    </div>
  )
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

export default function ChatbotDemo({ token = '' }) {
  const [open, setOpen] = useState(false)
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [gathering, setGathering] = useState(false)
  const [snapshot, setSnapshot] = useState(null)
  const [messages, setMessages] = useState([])
  const [position, setPosition] = useState(null)
  const widgetRef = useRef(null)
  const dragRef = useRef(null)
  const didDragRef = useRef(false)
  const scrollerRef = useRef(null)
  const inputRef = useRef(null)

  useLayoutEffect(() => {
    function keepInView() {
      const rect = widgetRef.current?.getBoundingClientRect()
      if (!rect) return
      const left = Math.max(0, Math.min(rect.left, window.innerWidth - rect.width))
      const top = Math.max(0, Math.min(rect.top, window.innerHeight - rect.height))
      if (left !== rect.left || top !== rect.top) {
        setPosition({ right: window.innerWidth - left - rect.width, bottom: window.innerHeight - top - rect.height })
      }
    }

    keepInView()
    window.addEventListener('resize', keepInView)
    return () => window.removeEventListener('resize', keepInView)
  }, [open])

  function startDrag(event) {
    if (!event.isPrimary || event.button !== 0 || event.target.closest('button') && event.currentTarget !== event.target.closest('button')) return
    const rect = widgetRef.current.getBoundingClientRect()
    dragRef.current = { x: event.clientX, y: event.clientY, left: rect.left, top: rect.top, width: rect.width, height: rect.height }
    didDragRef.current = false
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function moveDrag(event) {
    const drag = dragRef.current
    if (!drag) return
    const dx = event.clientX - drag.x
    const dy = event.clientY - drag.y
    if (!didDragRef.current && Math.hypot(dx, dy) < 5) return
    didDragRef.current = true
    const left = Math.max(0, Math.min(drag.left + dx, window.innerWidth - drag.width))
    const top = Math.max(0, Math.min(drag.top + dy, window.innerHeight - drag.height))
    setPosition({ right: window.innerWidth - left - drag.width, bottom: window.innerHeight - top - drag.height })
  }

  function endDrag() {
    dragRef.current = null
  }

  useEffect(() => {
    if (!open) return undefined
    let cancelled = false
    setGathering(true)
    setMessages([])
    gatherFleetSnapshot(token).then((next) => {
      if (cancelled) return
      setSnapshot(next)
      setMessages([{ role: 'assistant', text: greeting(next) }])
      setGathering(false)
    })
    return () => {
      cancelled = true
    }
  }, [open, token])

  const riskBoard = dangerousRiskBoard(snapshot)
  const riskKey = riskBoard ? `${riskBoard.topName}:${riskBoard.topCount}:${riskBoard.high}` : ''

  useEffect(() => {
    const node = scrollerRef.current
    if (!node) return
    const hasQuestion = messages.some((message) => message.role === 'user')
    node.scrollTop = hasQuestion ? node.scrollHeight : 0
  }, [messages, busy, gathering, riskKey])

  useEffect(() => {
    if (open) inputRef.current?.focus()
  }, [open])

  async function ask(raw) {
    const question = String(raw ?? input).trim()
    if (!question || busy || gathering) return
    setInput('')
    setMessages((current) => [...current, { role: 'user', text: question }])
    setBusy(true)
    let currentSnapshot = snapshot
    if (!currentSnapshot || Date.now() - currentSnapshot.gatheredAt > 20000) {
      currentSnapshot = await gatherFleetSnapshot(token)
      setSnapshot(currentSnapshot)
    }
    const text = answerFromSite(question, currentSnapshot)
    setMessages((current) => [...current, { role: 'assistant', text }])
    setBusy(false)
  }

  const prompts = suggestions(snapshot)
  const status = gathering
    ? 'Reading your account…'
    : snapshot?.signedIn
      ? `Account loaded · ${Array.isArray(snapshot.trucks) ? snapshot.trucks.length : 0} trucks · ${Array.isArray(snapshot.drivers) ? snapshot.drivers.length : 0} drivers`
      : 'Using the public site'

  return (
    <div
      ref={widgetRef}
      className="fixed bottom-[1.25rem] right-[1.25rem] z-[10000] sm:bottom-[1.75rem] sm:right-[1.75rem]"
      style={position || undefined}
    >
      {open ? (
        <section
          className="chat-panel-in flex h-[min(560px,calc(100vh-5rem))] w-[min(520px,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-xl text-[#052424] shadow-[0_24px_70px_rgba(5,36,36,.28)] ring-1 ring-white/70"
          aria-label="Atonda AI chatbot"
        >
          <header
            className="flex touch-none cursor-grab select-none items-center justify-between border-b border-[#f0e6e1] bg-[#ffffff] px-5 py-4 text-[#052424] active:cursor-grabbing"
            title="Drag to move chatbot"
            onPointerDown={startDrag}
            onPointerMove={moveDrag}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
          >
            <div className="flex min-w-0 items-center gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-[#FF4B2B] text-[#052424]">
                <AtondaMark className="h-6 w-6" />
              </span>
              <div className="min-w-0">
                <p className="m-0 font-head text-[16px] font-bold tracking-[.01em] text-[#052424]">Atonda AI</p>
                <p className="m-0 truncate text-[11px] text-[#3d4543]">{status}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="flex h-9 items-center gap-1.5 rounded-full bg-[#fff1ec] px-3 text-[#052424] transition hover:bg-[#ffe4dc]"
              aria-label="Close chatbot"
              title="Close chatbot"
            >
              <ChatIcon close />
              <span className="hidden text-[10px] font-bold uppercase tracking-[.1em] sm:inline">Close</span>
            </button>
          </header>

          <div
            ref={scrollerRef}
            className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-[#fffaf8] px-4 py-4"
            aria-live="polite"
          >
            {riskBoard ? <RiskBoard board={riskBoard} /> : null}
            {messages.map((message, index) => (
              <div
                key={`${message.role}-${index}`}
                className={
                  message.role === 'user'
                    ? 'ml-auto max-w-[86%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-[#FF4B2B] px-4 py-3 text-[14px] leading-relaxed text-[#052424] shadow-[0_8px_20px_rgba(255,75,43,.22)]'
                    : 'max-w-[94%] rounded-2xl rounded-bl-md bg-[#ffffff] px-4 py-3 text-[14px] leading-relaxed text-[#052424] shadow-[0_8px_24px_rgba(5,36,36,.06)]'
                }
              >
                {message.role === 'assistant' ? <RichText text={message.text} /> : message.text}
              </div>
            ))}
            {busy ? (
              <div className="max-w-[92%] rounded-2xl rounded-bl-md bg-[#ffffff] px-4 py-3 text-[14px] text-[#24302e]">
                {snapshot?.signedIn ? 'Searching site content and latest records…' : 'Searching site content…'}
              </div>
            ) : null}

            {!busy && !gathering && messages.length <= 1 ? (
              <div className="pt-1">
                <p className="mb-2 text-[10px] font-bold uppercase tracking-[.16em] text-[#3d4543]">Try a question</p>
                <div className="flex flex-wrap gap-2">
                  {prompts.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => ask(prompt)}
                      className="rounded-full bg-[#ffffff] px-3 py-2 text-left text-[12px] leading-tight text-[#052424] shadow-[0_4px_14px_rgba(5,36,36,.05)] transition hover:-translate-y-0.5 hover:bg-[#fff1ec]"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>

          <form
            className="border-t border-[#f0e6e1] bg-[#ffffff] px-4 py-3.5"
            onSubmit={(event) => {
              event.preventDefault()
              ask(input)
            }}
          >
            <div className="flex items-center gap-2 rounded-full bg-[#fffaf8] px-2 py-1.5 ring-1 ring-[#f0e6e1]">
              <label className="sr-only" htmlFor="atonda-chat-input">Ask Atonda AI</label>
              <input
                id="atonda-chat-input"
                ref={inputRef}
                value={input}
                onChange={(event) => setInput(event.target.value)}
                placeholder="Ask about the site or your fleet…"
                className="min-w-0 flex-1 bg-transparent px-3 py-2 text-[14px] text-[#052424] outline-none placeholder:text-[#8d9694]"
                disabled={gathering}
              />
              <button
                type="submit"
                disabled={gathering || busy || !input.trim()}
                className="rounded-full bg-[#FF4B2B] px-4 py-2 text-[11px] font-bold uppercase tracking-[.12em] text-[#052424] transition hover:bg-[#ff6a4d] disabled:bg-[#ffe4dc] disabled:text-[#8a5c52]"
              >
                Send
              </button>
            </div>
          </form>
        </section>
      ) : (
        <button
          type="button"
          onClick={(event) => {
            if (!didDragRef.current || event.detail === 0) setOpen(true)
            didDragRef.current = false
          }}
          onPointerDown={startDrag}
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          className="group flex touch-none cursor-grab select-none items-center gap-3 rounded-xl bg-[#ffffff] py-2 pl-2 pr-5 text-[#052424] shadow-[0_16px_40px_rgba(5,36,36,.18)] ring-1 ring-[#f0e6e1] transition hover:-translate-y-0.5 active:cursor-grabbing"
          aria-label="Open Atonda AI chatbot"
          title="Click to open or drag to move"
        >
          <span className="grid h-11 w-11 place-items-center rounded-lg bg-[#FF4B2B] text-[#052424] transition group-hover:scale-105">
            <AtondaMark className="h-6 w-6" />
          </span>
          <span className="hidden text-left sm:block">
            <strong className="block font-head text-[13px] font-bold">Ask Atonda AI</strong>
            <small className="block text-[11px] text-[#3d4543]">Answers from your account</small>
          </span>
        </button>
      )}
    </div>
  )
}
