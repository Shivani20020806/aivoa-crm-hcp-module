/**
 * Root layout — split-screen Log Interaction screen.
 * Left: structured form | Right: AI Assistant chat
 */

import { useEffect } from 'react'
import { useDispatch } from 'react-redux'
import InteractionForm from './components/InteractionForm'
import AIChat from './components/AIChat'
import { fetchHcps, fetchSamples, fetchFollowups, fetchInteractions } from './store/crmSlice'

export default function App() {
  const dispatch = useDispatch()

  useEffect(() => {
    dispatch(fetchHcps())
    dispatch(fetchSamples())
    dispatch(fetchFollowups())
    dispatch(fetchInteractions())
  }, [dispatch])

  return (
    <div className="flex min-h-full flex-col">
      {/* Top bar */}
      <nav className="shrink-0 border-b border-slate-200/80 bg-white/80 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-[1400px] items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-sm font-bold text-white">
              A
            </div>
            <span className="text-sm font-semibold tracking-tight text-slate-900">
              Aivoa CRM
            </span>
            <span className="hidden text-slate-300 sm:inline">/</span>
            <span className="hidden text-sm text-slate-500 sm:inline">
              Log Interaction
            </span>
          </div>
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-500">
            Life Sciences
          </span>
        </div>
      </nav>

      {/* Split screen: form LEFT | chat RIGHT — always side-by-side from md up */}
      <main className="mx-auto grid w-full max-w-[1400px] flex-1 grid-cols-1 gap-4 p-4 md:grid-cols-2 md:gap-5 md:p-6 lg:gap-6 lg:p-8">
        {/* LEFT — Structured CRM form */}
        <section className="flex min-h-0 flex-col rounded-2xl border border-slate-200/80 bg-white p-5 shadow-panel sm:p-6 md:max-h-[calc(100vh-5.5rem)] md:overflow-hidden">
          <div className="mb-3 flex items-center gap-2 border-b border-slate-100 pb-3 md:hidden">
            <span className="rounded bg-brand-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-brand-700">
              Left · Form
            </span>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            <InteractionForm />
          </div>
        </section>

        {/* RIGHT — AI Assistant chat */}
        <section className="flex min-h-[420px] flex-col rounded-2xl border border-brand-200 bg-gradient-to-b from-brand-50/40 to-white p-5 shadow-panel sm:p-6 md:sticky md:top-4 md:h-[calc(100vh-5.5rem)] md:min-h-0 md:overflow-hidden">
          <div className="mb-3 flex items-center gap-2 border-b border-brand-100 pb-3 md:hidden">
            <span className="rounded bg-brand-600 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
              Right · AI Chat
            </span>
          </div>
          <AIChat />
        </section>
      </main>
    </div>
  )
}
