/**
 * Right column — sticky AI Assistant chat pane.
 * Includes speak-aloud (TTS) for AI messages and mic input (STT).
 */

import { useEffect, useRef, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { sendChatMessage } from '../store/crmSlice'

export default function AIChat() {
  const dispatch = useDispatch()
  const { chatHistory, status } = useSelector((s) => s.crm)
  const [input, setInput] = useState('')
  const [speaking, setSpeaking] = useState(false)
  const [listening, setListening] = useState(false)
  const [autoSpeak, setAutoSpeak] = useState(true)
  const bottomRef = useRef(null)
  const lastSpokenLen = useRef(chatHistory.length)
  const recognitionRef = useRef(null)
  const chatting = status === 'chatting'

  const speechSupported =
    typeof window !== 'undefined' &&
    ('speechSynthesis' in window ||
      'SpeechRecognition' in window ||
      'webkitSpeechRecognition' in window)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [chatHistory, chatting])

  // Auto-speak the latest AI reply
  useEffect(() => {
    if (!autoSpeak || !('speechSynthesis' in window)) return
    if (chatHistory.length <= lastSpokenLen.current) {
      lastSpokenLen.current = Math.max(lastSpokenLen.current, chatHistory.length)
      return
    }
    const latest = chatHistory[chatHistory.length - 1]
    lastSpokenLen.current = chatHistory.length
    if (latest?.role === 'assistant' && latest.content) {
      speakText(latest.content, setSpeaking)
    }
  }, [chatHistory, autoSpeak])

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && window.speechSynthesis) {
        window.speechSynthesis.cancel()
      }
      recognitionRef.current?.stop?.()
    }
  }, [])

  const onSubmit = (e) => {
    e.preventDefault()
    const text = input.trim()
    if (!text || chatting) return
    window.speechSynthesis?.cancel()
    setSpeaking(false)
    setInput('')
    dispatch(sendChatMessage(text))
  }

  const toggleListen = () => {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SpeechRecognition) {
      alert('Voice input is not supported in this browser. Try Chrome.')
      return
    }

    if (listening) {
      recognitionRef.current?.stop()
      setListening(false)
      return
    }

    const recognition = new SpeechRecognition()
    recognition.lang = 'en-US'
    recognition.interimResults = true
    recognition.continuous = false
    recognitionRef.current = recognition

    recognition.onstart = () => setListening(true)
    recognition.onend = () => setListening(false)
    recognition.onerror = () => setListening(false)
    recognition.onresult = (event) => {
      let transcript = ''
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        transcript += event.results[i][0].transcript
      }
      if (transcript.trim()) {
        setInput((prev) => (prev ? `${prev} ${transcript.trim()}` : transcript.trim()))
      }
    }
    recognition.start()
  }

  const stopSpeaking = () => {
    window.speechSynthesis?.cancel()
    setSpeaking(false)
  }

  return (
    <div className="flex h-full flex-col">
      <header className="mb-4 flex shrink-0 items-center justify-between gap-3 border-b border-brand-100 pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600 text-white shadow-sm">
            <SparkIcon />
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-brand-600">
              Right panel
            </p>
            <h2 className="text-base font-semibold text-slate-900">AI Assistant</h2>
            <p className="text-xs text-slate-500">
              Describe the interaction — I&apos;ll fill the left form.
            </p>
          </div>
        </div>
        {speechSupported && (
          <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-slate-500">
            <input
              type="checkbox"
              className="rounded border-slate-300 text-brand-600 focus:ring-brand-500"
              checked={autoSpeak}
              onChange={(e) => {
                setAutoSpeak(e.target.checked)
                if (!e.target.checked) stopSpeaking()
              }}
            />
            Speak replies
          </label>
        )}
      </header>

      <div className="chat-scroll flex-1 space-y-3 overflow-y-auto pr-1">
        {chatHistory.map((msg, idx) => (
          <MessageBubble
            key={idx}
            role={msg.role}
            content={msg.content}
            onSpeak={() => speakText(msg.content, setSpeaking)}
            onStop={stopSpeaking}
            isSpeaking={speaking}
          />
        ))}
        {chatting && (
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span className="inline-flex gap-1">
              <Dot delay="0ms" />
              <Dot delay="150ms" />
              <Dot delay="300ms" />
            </span>
            Agent is thinking…
          </div>
        )}
        {speaking && (
          <div className="flex items-center gap-2 text-xs text-brand-600">
            <SpeakerWave />
            Speaking…
            <button
              type="button"
              className="underline"
              onClick={stopSpeaking}
            >
              Stop
            </button>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      <form onSubmit={onSubmit} className="mt-4 border-t border-slate-100 pt-4">
        <div className="flex gap-2">
          <button
            type="button"
            className={`btn-secondary shrink-0 !px-2.5 ${
              listening ? '!border-rose-300 !bg-rose-50 !text-rose-700' : ''
            }`}
            onClick={toggleListen}
            disabled={chatting}
            title="Speak to type your message"
          >
            <MicIcon active={listening} />
          </button>
          <input
            className="field-input flex-1"
            placeholder={listening ? 'Listening… speak now' : 'Describe interaction…'}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={chatting}
          />
          <button type="submit" className="btn-primary shrink-0 px-5" disabled={chatting || !input.trim()}>
            Send
          </button>
        </div>
        <p className="mt-2 text-[11px] text-slate-400">
          Mic = voice input · Speak replies = AI reads answers aloud · Try: &quot;Met with Dr. Sarah Chen about Cardiozol, positive meeting&quot;
        </p>
      </form>
    </div>
  )
}

function speakText(text, setSpeaking) {
  if (!('speechSynthesis' in window) || !text) return
  window.speechSynthesis.cancel()
  const utter = new SpeechSynthesisUtterance(text)
  utter.rate = 1
  utter.pitch = 1
  utter.lang = 'en-US'
  utter.onstart = () => setSpeaking(true)
  utter.onend = () => setSpeaking(false)
  utter.onerror = () => setSpeaking(false)
  window.speechSynthesis.speak(utter)
}

function MessageBubble({ role, content, onSpeak, onStop, isSpeaking }) {
  const isUser = role === 'user'
  return (
    <div className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
      <div
        className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap ${
          isUser
            ? 'rounded-br-md bg-brand-600 text-white'
            : 'rounded-bl-md border border-slate-100 bg-slate-50 text-slate-700'
        }`}
      >
        {content}
        {!isUser && typeof window !== 'undefined' && 'speechSynthesis' in window && (
          <div className="mt-2 flex justify-end border-t border-slate-200/60 pt-1.5">
            <button
              type="button"
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-brand-700 hover:bg-brand-50"
              onClick={isSpeaking ? onStop : onSpeak}
              title={isSpeaking ? 'Stop speaking' : 'Speak this message'}
            >
              {isSpeaking ? <SpeakerOff /> : <SpeakerWave />}
              {isSpeaking ? 'Stop' : 'Speak'}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

function Dot({ delay }) {
  return (
    <span
      className="inline-block h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400"
      style={{ animationDelay: delay }}
    />
  )
}

function SparkIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
      <path d="M12 2l1.5 6.5L20 10l-6.5 1.5L12 18l-1.5-6.5L4 10l6.5-1.5L12 2z" />
    </svg>
  )
}

function MicIcon({ active }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      {active ? (
        <rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor" />
      ) : (
        <>
          <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
          <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
          <line x1="12" y1="19" x2="12" y2="23" />
          <line x1="8" y1="23" x2="16" y2="23" />
        </>
      )}
    </svg>
  )
}

function SpeakerWave() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
      <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
      <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
    </svg>
  )
}

function SpeakerOff() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
      <line x1="23" y1="9" x2="17" y2="15" />
      <line x1="17" y1="9" x2="23" y2="15" />
    </svg>
  )
}
