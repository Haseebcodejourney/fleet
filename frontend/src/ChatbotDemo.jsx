import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { AtondaMark } from './atondaBrand'
import { answerFromSite, dangerousRiskBoard, gatherFleetSnapshot, greeting, suggestions } from './chatEngine'

function RiskBoard({ board }) {
  return (
    <section className="chat-msg-in relative overflow-hidden rounded-2xl bg-[#ffffff] p-4 shadow-[0_14px_34px_rgba(5,36,36,.09)] ring-1 ring-[#052424]/10 before:absolute before:inset-x-0 before:top-0 before:h-[3px] before:bg-[linear-gradient(90deg,#FF4B2B,#E39A12,#0E7C6B)]" aria-label="Dangerous driving risks">
      <p className="m-0 text-[10px] font-bold uppercase tracking-[.16em] text-[#FF4B2B]">Dangerous driving · last {board.days} days</p>
      <p className="m-0 mt-2 text-[14px] leading-snug text-[#052424]">
        <strong>{board.topName}</strong> committed the most: {board.topCount} high-severity events.
      </p>
      <p className="m-0 mt-1 text-[12px] leading-snug text-[#5c6563]">
        {board.high} high-severity events across {board.drivers} drivers.
      </p>
      <ol className="m-0 mt-3 list-none space-y-2.5 p-0">
        {board.rows.map((row, index) => (
          <li key={row.name} className="rounded-xl bg-[linear-gradient(135deg,#fff8f6,#fff3ec)] px-3 py-2.5 text-[12px] leading-snug ring-1 ring-[#FF4B2B]/10">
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
  const [closing, setClosing] = useState(false)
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
  const launcherRef = useRef(null)
  const closeTimerRef = useRef(null)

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

  function closePanel() {
    if (closing) return
    setClosing(true)
    closeTimerRef.current = window.setTimeout(() => {
      setOpen(false)
      setClosing(false)
      launcherRef.current?.focus()
    }, 200)
  }

  useEffect(() => {
    if (!open) return undefined
    function onKey(event) {
      if (event.key === 'Escape') closePanel()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, closing])

  useEffect(() => () => window.clearTimeout(closeTimerRef.current), [])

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
      <style>{`
        @keyframes chat-launcher-in { from { opacity: 0; transform: translateY(18px) scale(.92); } to { opacity: 1; transform: none; } }
        @keyframes chat-float { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-4px); } }
        @keyframes chat-pulse-ring { 0% { box-shadow: 0 0 0 0 rgba(255,75,43,.45); } 70% { box-shadow: 0 0 0 9px rgba(255,75,43,0); } 100% { box-shadow: 0 0 0 0 rgba(255,75,43,0); } }
        @keyframes chat-msg-in { from { opacity: 0; transform: translateY(10px) scale(.98); } to { opacity: 1; transform: none; } }
        @keyframes chat-chip-in { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
        @keyframes chat-panel-out { to { opacity: 0; transform: translateY(14px) scale(.96); } }
        @keyframes chat-dot-bounce { 0%,60%,100% { transform: translateY(0); opacity: .45; } 30% { transform: translateY(-4px); opacity: 1; } }
        @keyframes chat-shine { from { transform: translateX(-130%) skewX(-18deg); } to { transform: translateX(240%) skewX(-18deg); } }
        .chat-launcher-in { animation: chat-launcher-in .55s cubic-bezier(.34,1.56,.64,1) both; }
        .chat-float { animation: chat-float 4.5s ease-in-out 1s infinite; }
        .chat-pulse-dot { animation: chat-pulse-ring 2.4s ease-out infinite; }
        .chat-msg-in { animation: chat-msg-in .38s cubic-bezier(.22,1,.36,1) both; }
        .chat-chip-in { animation: chat-chip-in .4s cubic-bezier(.22,1,.36,1) both; }
        .chat-panel-out { animation: chat-panel-out .2s ease-in both; transform-origin: bottom right; }
        .chat-typing-dot { animation: chat-dot-bounce 1.1s ease-in-out infinite; }
        .chat-shine-host { position: relative; overflow: hidden; }
        .chat-shine-host::after { content: ''; position: absolute; top: 0; bottom: 0; width: 45%; background: linear-gradient(90deg, transparent, rgba(255,255,255,.45), transparent); transform: translateX(-130%) skewX(-18deg); pointer-events: none; }
        .chat-shine-host:hover::after { animation: chat-shine .8s ease; }
        .chat-scroll { scrollbar-width: thin; scrollbar-color: rgba(5,36,36,.28) transparent; }
        .chat-scroll::-webkit-scrollbar { width: 6px; }
        .chat-scroll::-webkit-scrollbar-thumb { background: rgba(5,36,36,.25); border-radius: 999px; }
        .chat-scroll::-webkit-scrollbar-track { background: transparent; }
        @media (prefers-reduced-motion: reduce) {
          .chat-launcher-in, .chat-float, .chat-pulse-dot, .chat-msg-in, .chat-chip-in,
          .chat-panel-out, .chat-typing-dot, .chat-shine-host:hover::after { animation: none !important; }
        }
      `}</style>
      {open ? (
        <section
          className={`${closing ? 'chat-panel-out' : 'chat-panel-in'} flex h-[min(580px,calc(100dvh-5rem))] w-[min(520px,calc(100vw-1.5rem))] origin-bottom-right flex-col overflow-hidden rounded-[22px] text-[#052424] shadow-[0_32px_90px_rgba(5,36,36,.38)] ring-1 ring-white/60`}
          aria-label="Atonda AI chatbot"
          role="dialog"
          aria-modal="false"
        >
          <header
            className="relative flex touch-none cursor-grab select-none items-center justify-between overflow-hidden bg-[linear-gradient(120deg,#052424,#0a3a36_55%,#0E7C6B)] px-5 py-4 text-white active:cursor-grabbing"
            title="Drag to move chatbot"
            onPointerDown={startDrag}
            onPointerMove={moveDrag}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
          >
            <span aria-hidden="true" className="pointer-events-none absolute -right-10 -top-16 h-40 w-40 rounded-full bg-[#FF4B2B]/30 blur-3xl" />
            <span aria-hidden="true" className="pointer-events-none absolute -left-8 -bottom-20 h-36 w-36 rounded-full bg-[#0E7C6B]/50 blur-3xl" />
            <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px] bg-[linear-gradient(90deg,#FF4B2B,#E39A12,#0E7C6B)]" />
            <div className="relative flex min-w-0 items-center gap-3">
              <span className="relative grid h-11 w-11 shrink-0 place-items-center rounded-[13px] bg-[linear-gradient(140deg,#ff7a59,#FF4B2B_55%,#e83a1e)] text-[#052424] shadow-[0_10px_24px_rgba(255,75,43,.45)] ring-1 ring-white/40">
                <AtondaMark className="h-6 w-6" />
                <span aria-hidden="true" className="chat-pulse-dot absolute -right-1 -top-1 h-3 w-3 rounded-full bg-[#2ee6a8] ring-2 ring-[#052424]" />
              </span>
              <div className="min-w-0">
                <p className="m-0 font-head text-[16px] font-bold tracking-[.01em] text-white">Atonda AI</p>
                <p className="m-0 flex items-center gap-1.5 truncate text-[11px] text-white/75">
                  <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#2ee6a8]" />
                  {status}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={closePanel}
              className="relative flex h-10 items-center gap-1.5 rounded-full bg-[#ffffff]/10 px-3 text-white ring-1 ring-white/25 backdrop-blur transition duration-300 hover:rotate-0 hover:bg-[#FF4B2B] hover:text-[#052424] active:scale-[0.96] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              aria-label="Close chatbot"
              title="Close chatbot (Esc)"
            >
              <ChatIcon close />
              <span className="hidden text-[10px] font-bold uppercase tracking-[.1em] sm:inline">Close</span>
            </button>
          </header>

          <div
            ref={scrollerRef}
            className="chat-scroll relative min-h-0 flex-1 space-y-3 overflow-y-auto bg-[#faf7f0] bg-[radial-gradient(rgba(5,36,36,.07)_1px,transparent_1px)] px-4 py-4 [background-size:18px_18px]"
            aria-live="polite"
          >
            {riskBoard ? <RiskBoard board={riskBoard} /> : null}
            {messages.map((message, index) => (
              message.role === 'user' ? (
                <div
                  key={`${message.role}-${index}`}
                  className="chat-msg-in ml-auto max-w-[86%] whitespace-pre-wrap [overflow-wrap:anywhere] rounded-2xl rounded-br-md bg-[linear-gradient(135deg,#ff7a59,#FF4B2B)] px-4 py-3 text-[14px] leading-relaxed text-[#052424] shadow-[0_10px_24px_rgba(255,75,43,.3)]"
                >
                  {message.text}
                </div>
              ) : (
                <div key={`${message.role}-${index}`} className="chat-msg-in flex max-w-[96%] items-end gap-2">
                  <span aria-hidden="true" className="mb-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-[9px] bg-[linear-gradient(140deg,#ff7a59,#FF4B2B)] text-[#052424] shadow-[0_6px_14px_rgba(255,75,43,.35)]">
                    <AtondaMark className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 rounded-2xl rounded-bl-md [overflow-wrap:anywhere] bg-[#ffffff] px-4 py-3 text-[14px] leading-relaxed text-[#052424] shadow-[0_10px_26px_rgba(5,36,36,.08)] ring-1 ring-[#052424]/5">
                    <RichText text={message.text} />
                  </div>
                </div>
              )
            ))}
            {busy || gathering ? (
              <div className="chat-msg-in flex max-w-[96%] items-end gap-2" role="status">
                <span aria-hidden="true" className="mb-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-[9px] bg-[linear-gradient(140deg,#ff7a59,#FF4B2B)] text-[#052424]">
                  <AtondaMark className="h-4 w-4" />
                </span>
                <div className="flex items-center gap-2.5 rounded-2xl rounded-bl-md bg-[#ffffff] px-4 py-3 text-[13px] text-[#43534f] shadow-[0_10px_26px_rgba(5,36,36,.08)] ring-1 ring-[#052424]/5">
                  <span aria-hidden="true" className="flex gap-1">
                    <span className="chat-typing-dot h-1.5 w-1.5 rounded-full bg-[#FF4B2B]" />
                    <span className="chat-typing-dot h-1.5 w-1.5 rounded-full bg-[#E39A12] [animation-delay:.15s]" />
                    <span className="chat-typing-dot h-1.5 w-1.5 rounded-full bg-[#0E7C6B] [animation-delay:.3s]" />
                  </span>
                  {gathering
                    ? 'Reading your account…'
                    : snapshot?.signedIn ? 'Searching site content and latest records…' : 'Searching site content…'}
                </div>
              </div>
            ) : null}

            {!busy && !gathering && messages.length <= 1 ? (
              <div className="pt-1">
                <p className="mb-2 text-[10px] font-bold uppercase tracking-[.16em] text-[#43534f]">Try a question</p>
                <div className="flex flex-wrap gap-2">
                  {prompts.map((prompt, index) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => ask(prompt)}
                      style={{ animationDelay: `${index * 70}ms` }}
                      className="chat-chip-in group flex items-center gap-1.5 rounded-full bg-[#ffffff] px-3.5 py-2.5 text-left text-[12px] font-medium leading-tight text-[#052424] shadow-[0_6px_16px_rgba(5,36,36,.07)] ring-1 ring-[#052424]/10 transition duration-300 hover:-translate-y-0.5 hover:bg-[#052424] hover:text-[#ffffff] hover:shadow-[0_12px_24px_rgba(5,36,36,.25)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF4B2B]"
                    >
                      <span aria-hidden="true" className="text-[#FF4B2B] transition group-hover:translate-x-0.5">→</span>
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>

          <form
            className="border-t border-[#052424]/8 bg-[#ffffff] px-4 py-3.5"
            onSubmit={(event) => {
              event.preventDefault()
              ask(input)
            }}
          >
            <div className="flex items-center gap-2 rounded-full bg-[#faf7f0] py-1.5 pl-2 pr-1.5 ring-1 ring-[#052424]/12 transition duration-300 focus-within:bg-[#ffffff] focus-within:shadow-[0_0_0_4px_rgba(255,75,43,.15)] focus-within:ring-[#FF4B2B]">
              <label className="sr-only" htmlFor="atonda-chat-input">Ask Atonda AI</label>
              <input
                id="atonda-chat-input"
                ref={inputRef}
                value={input}
                onChange={(event) => setInput(event.target.value)}
                placeholder="Ask about the site or your fleet…"
                className="min-w-0 flex-1 bg-transparent px-3 py-2 text-[16px] text-[#052424] sm:text-[14px] outline-none placeholder:text-[#6b7a76]"
                disabled={gathering}
              />
              <button
                type="submit"
                disabled={gathering || busy || !input.trim()}
                aria-label="Send message"
                className="chat-shine-host flex shrink-0 items-center gap-1.5 rounded-full bg-[linear-gradient(135deg,#ff7a59,#FF4B2B)] px-4 py-3 text-[11px] font-bold uppercase tracking-[.12em] text-[#052424] shadow-[0_8px_20px_rgba(255,75,43,.35)] transition duration-300 hover:-translate-y-0.5 hover:shadow-[0_12px_26px_rgba(255,75,43,.45)] active:translate-y-0 disabled:cursor-not-allowed disabled:translate-y-0 disabled:bg-none disabled:bg-[#f3e3dc] disabled:text-[#8a5c52] disabled:shadow-none disabled:hover:translate-y-0 disabled:hover:shadow-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF4B2B]"
              >
                Send
                <svg viewBox="0 0 24 24" width="13" height="13" fill="none" aria-hidden="true">
                  <path d="M4 12h15m-6-7 7 7-7 7" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            </div>
          </form>
        </section>
      ) : (
        <button
          ref={launcherRef}
          type="button"
          onClick={(event) => {
            if (!didDragRef.current || event.detail === 0) setOpen(true)
            didDragRef.current = false
          }}
          onPointerDown={startDrag}
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          className="chat-launcher-in chat-shine-host group flex touch-none cursor-grab select-none items-center gap-3 rounded-[18px] bg-[#ffffff]/95 py-2 pl-2 pr-5 text-[#052424] shadow-[0_20px_48px_rgba(5,36,36,.28)] ring-1 ring-[#052424]/10 backdrop-blur transition duration-300 hover:-translate-y-1 hover:shadow-[0_28px_60px_rgba(5,36,36,.34)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-[#FF4B2B] active:cursor-grabbing"
          aria-label="Open Atonda AI chatbot"
          aria-expanded={open}
          aria-haspopup="dialog"
          title="Click to open or drag to move"
        >
          <span aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-[18px] bg-[linear-gradient(120deg,rgba(255,75,43,.14),transparent_45%,rgba(14,124,107,.12))]" />
          <span className="chat-float relative grid h-11 w-11 shrink-0 place-items-center rounded-[13px] bg-[linear-gradient(140deg,#ff7a59,#FF4B2B_55%,#e83a1e)] text-[#052424] shadow-[0_10px_24px_rgba(255,75,43,.45)] ring-1 ring-white/50 transition duration-300 group-hover:scale-105 group-hover:-rotate-3">
            <AtondaMark className="h-6 w-6" />
            <span aria-hidden="true" className="chat-pulse-dot absolute -right-1 -top-1 h-3 w-3 rounded-full bg-[#2ee6a8] ring-2 ring-white" />
          </span>
          <span className="relative hidden text-left sm:block">
            <strong className="block font-head text-[13.5px] font-bold leading-tight">Ask Atonda AI</strong>
            <small className="mt-0.5 flex items-center gap-1.5 text-[11px] leading-tight text-[#43534f]">
              <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-[#0E7C6B]" />
              Answers from your account
            </small>
          </span>
          <span aria-hidden="true" className="relative ml-1 hidden text-[#FF4B2B] transition duration-300 group-hover:translate-x-1 sm:block">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none">
              <path d="m9 5 7 7-7 7" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
        </button>
      )}
    </div>
  )
}
