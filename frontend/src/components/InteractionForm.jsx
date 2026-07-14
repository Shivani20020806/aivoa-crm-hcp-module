/**
 * Left column — structured Log Interaction form.
 */

import { useDispatch, useSelector } from 'react-redux'
import {
  updateFormField,
  saveInteraction,
  resetForm,
  setVoiceBusy,
  fillFromVoiceNote,
  clearSaveMessage,
} from '../store/crmSlice'

const VOICE_MOCK =
  'Discussed Cardiozol 20mg efficacy data from the recent phase III trial. ' +
  'Physician expressed interest in comparing outcomes versus current standard of care. ' +
  'Shared the clinical reprint and left two Cardiozol 20mg samples. ' +
  'Agreed to schedule a lunch-and-learn for the cardiology department next month.'

export default function InteractionForm() {
  const dispatch = useDispatch()
  const {
    form,
    hcps,
    samples,
    interactions,
    suggestedFollowups,
    status,
    error,
    saveMessage,
    voiceBusy,
    activeInteractionId,
  } = useSelector((s) => s.crm)

  const set = (field) => (e) =>
    dispatch(updateFormField({ field, value: e.target.value }))

  const onSubmit = (e) => {
    e.preventDefault()
    dispatch(clearSaveMessage())
    dispatch(saveInteraction())
  }

  const onVoiceSummarize = () => {
    dispatch(setVoiceBusy(true))
    // Mock voice transcription delay
    setTimeout(() => {
      dispatch(fillFromVoiceNote(VOICE_MOCK))
    }, 1200)
  }

  const toggleSample = (name) => {
    const current = (form.samples_distributed || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
    const next = current.includes(name)
      ? current.filter((s) => s !== name)
      : [...current, name]
    dispatch(updateFormField({ field: 'samples_distributed', value: next.join(', ') }))
  }

  const selectedSamples = (form.samples_distributed || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)

  return (
    <form onSubmit={onSubmit} className="flex h-full flex-col">
      <header className="mb-5 flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-brand-600">
            Left panel · HCP Module
          </p>
          <h1 className="mt-0.5 text-xl font-semibold text-slate-900">
            Log Interaction
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Structured form. AI chat on the right can auto-fill these fields.
          </p>
        </div>
        {activeInteractionId && (
          <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
            Saved
          </span>
        )}
      </header>

      <div className="flex-1 space-y-4 overflow-y-auto pr-1">
        {/* HCP + Type */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="field-label" htmlFor="hcp_id">
              HCP Name
            </label>
            <select
              id="hcp_id"
              className="field-input"
              value={form.hcp_id}
              onChange={set('hcp_id')}
              required
            >
              <option value="">Search / select HCP…</option>
              {hcps.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name} — {h.specialty}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="field-label" htmlFor="interaction_type">
              Interaction Type
            </label>
            <select
              id="interaction_type"
              className="field-input"
              value={form.interaction_type}
              onChange={set('interaction_type')}
            >
              <option value="Meeting">Meeting</option>
              <option value="Call">Call</option>
            </select>
          </div>
        </div>

        {/* Date & Time */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="field-label" htmlFor="date">
              Date
            </label>
            <input
              id="date"
              type="date"
              className="field-input"
              value={form.date}
              onChange={set('date')}
            />
          </div>
          <div>
            <label className="field-label" htmlFor="time">
              Time
            </label>
            <input
              id="time"
              type="time"
              className="field-input"
              value={form.time}
              onChange={set('time')}
            />
          </div>
        </div>

        {/* Attendees */}
        <div>
          <label className="field-label" htmlFor="attendees">
            Attendees
          </label>
          <input
            id="attendees"
            className="field-input"
            placeholder="Comma-separated names"
            value={form.attendees}
            onChange={set('attendees')}
          />
        </div>

        {/* Topics + Voice */}
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label className="field-label mb-0" htmlFor="topics">
              Topics Discussed
            </label>
            <button
              type="button"
              className="btn-secondary !py-1 !text-xs"
              onClick={onVoiceSummarize}
              disabled={voiceBusy}
              title="Demo only — pastes sample text. For real AI, use the chat panel on the right."
            >
              {voiceBusy ? (
                <>
                  <Spinner />
                  Transcribing…
                </>
              ) : (
                <>
                  <MicIcon />
                  Summarize from Voice Note (Demo)
                </>
              )}
            </button>
          </div>
          <p className="mb-1.5 text-[11px] text-slate-400">
            Demo button fills sample text. Real AI extraction happens in the AI Assistant panel →
          </p>
          <textarea
            id="topics"
            className="field-textarea"
            placeholder="Key discussion points…"
            value={form.topics_discussed}
            onChange={set('topics_discussed')}
          />
        </div>

        {/* Materials */}
        <div>
          <label className="field-label" htmlFor="materials">
            Materials Shared
          </label>
          <input
            id="materials"
            className="field-input"
            placeholder="e.g. Clinical reprint, dosing guide"
            value={form.materials_shared}
            onChange={set('materials_shared')}
          />
        </div>

        {/* Samples */}
        <div>
          <label className="field-label">Samples Distributed</label>
          <div className="flex flex-wrap gap-2">
            {samples.map((s) => {
              const active = selectedSamples.some(
                (sel) => sel.toLowerCase() === s.name.toLowerCase() ||
                  s.name.toLowerCase().includes(sel.toLowerCase())
              )
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => toggleSample(s.name)}
                  className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                    active
                      ? 'border-brand-500 bg-brand-50 text-brand-800'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                  }`}
                  title={`Stock: ${s.stock_quantity}`}
                >
                  {s.name}
                  <span className="ml-1 opacity-60">({s.stock_quantity})</span>
                </button>
              )
            })}
          </div>
          <input
            className="field-input mt-2"
            placeholder="Or type sample names…"
            value={form.samples_distributed}
            onChange={set('samples_distributed')}
          />
        </div>

        {/* Sentiment */}
        <div>
          <label className="field-label">Sentiment</label>
          <div className="flex flex-wrap gap-3">
            {['Positive', 'Neutral', 'Negative'].map((option) => (
              <label
                key={option}
                className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm transition ${
                  form.sentiment === option
                    ? option === 'Positive'
                      ? 'border-emerald-400 bg-emerald-50 text-emerald-800'
                      : option === 'Negative'
                        ? 'border-rose-400 bg-rose-50 text-rose-800'
                        : 'border-slate-400 bg-slate-100 text-slate-800'
                    : 'border-slate-200 bg-white text-slate-600'
                }`}
              >
                <input
                  type="radio"
                  name="sentiment"
                  value={option}
                  checked={form.sentiment === option}
                  onChange={set('sentiment')}
                  className="sr-only"
                />
                <SentimentDot sentiment={option} />
                {option}
              </label>
            ))}
          </div>
        </div>

        {/* Outcomes */}
        <div>
          <label className="field-label" htmlFor="outcomes">
            Outcomes
          </label>
          <textarea
            id="outcomes"
            className="field-textarea min-h-[64px]"
            placeholder="Agreements, commitments, next steps…"
            value={form.outcomes}
            onChange={set('outcomes')}
          />
        </div>

        {/* Follow-up actions */}
        <div>
          <label className="field-label" htmlFor="followups">
            Follow-up Actions
          </label>
          <textarea
            id="followups"
            className="field-textarea min-h-[64px]"
            placeholder="Actions the rep will take…"
            value={form.follow_up_actions}
            onChange={set('follow_up_actions')}
          />
        </div>

        {/* AI Suggested Follow-ups */}
        <div className="rounded-xl border border-brand-100 bg-brand-50/60 p-3">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-brand-700">
            AI Suggested Follow-ups
          </h3>
          {suggestedFollowups.length === 0 ? (
            <p className="mt-2 text-sm text-slate-500">
              Suggestions will appear here after the AI logs or schedules follow-ups.
            </p>
          ) : (
            <ul className="mt-2 space-y-1.5">
              {suggestedFollowups.map((item, i) => (
                <li
                  key={`${item}-${i}`}
                  className="flex items-start gap-2 text-sm text-slate-700"
                >
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-500" />
                  {item}
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Recent interactions — clean list, no database IDs */}
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
            Recent Interactions
          </h3>
          {interactions.length === 0 ? (
            <p className="mt-2 text-sm text-slate-500">
              Saved visits will appear here after you click Save Interaction.
            </p>
          ) : (
            <ul className="mt-2 max-h-52 space-y-2 overflow-y-auto">
              {interactions.map((item) => {
                const hcp = hcps.find((h) => h.id === item.hcp_id)
                const hcpName = hcp?.name || 'Unknown HCP'
                const specialty = hcp?.specialty
                const isActive = activeInteractionId === item.id
                const when = formatWhen(item.date, item.time)
                return (
                  <li
                    key={item.id}
                    className={`rounded-lg border px-3 py-2.5 ${
                      isActive
                        ? 'border-brand-300 bg-white ring-1 ring-brand-100'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-slate-800">{hcpName}</p>
                        {specialty && (
                          <p className="text-xs text-slate-500">{specialty}</p>
                        )}
                      </div>
                      <span className="shrink-0 text-[11px] text-slate-400">{when}</span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <Tag>{item.interaction_type || 'Meeting'}</Tag>
                      <SentimentTag sentiment={item.sentiment} />
                    </div>
                    {item.topics_discussed && (
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                        {String(item.topics_discussed).slice(0, 90)}
                        {String(item.topics_discussed).length > 90 ? '…' : ''}
                      </p>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </div>

      {/* Footer actions */}
      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
        <button type="submit" className="btn-primary" disabled={status === 'saving'}>
          {status === 'saving' ? 'Saving…' : activeInteractionId ? 'Update Interaction' : 'Save Interaction'}
        </button>
        <button type="button" className="btn-secondary" onClick={() => dispatch(resetForm())}>
          Reset
        </button>
        {saveMessage && (
          <span className="text-sm font-medium text-emerald-600">{saveMessage}</span>
        )}
        {error && <span className="text-sm font-medium text-rose-600">{error}</span>}
      </div>
    </form>
  )
}

function SentimentDot({ sentiment }) {
  const color =
    sentiment === 'Positive'
      ? 'bg-emerald-500'
      : sentiment === 'Negative'
        ? 'bg-rose-500'
        : 'bg-slate-400'
  return <span className={`h-2 w-2 rounded-full ${color}`} />
}

function Tag({ children }) {
  return (
    <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-slate-600">
      {children}
    </span>
  )
}

function SentimentTag({ sentiment }) {
  const styles =
    sentiment === 'Positive'
      ? 'bg-emerald-50 text-emerald-700'
      : sentiment === 'Negative'
        ? 'bg-rose-50 text-rose-700'
        : 'bg-slate-100 text-slate-600'
  return (
    <span className={`rounded-md px-1.5 py-0.5 text-[10px] font-medium ${styles}`}>
      {sentiment || 'Neutral'}
    </span>
  )
}

function formatWhen(dateStr, timeStr) {
  if (!dateStr) return ''
  try {
    const d = new Date(`${dateStr}T00:00:00`)
    const day = d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
    const time = timeStr ? String(timeStr).slice(0, 5) : ''
    return time ? `${day}, ${time}` : day
  } catch {
    return String(dateStr)
  }
}

function MicIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
      <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
      <line x1="12" y1="19" x2="12" y2="23" />
      <line x1="8" y1="23" x2="16" y2="23" />
    </svg>
  )
}

function Spinner() {
  return (
    <svg className="h-3.5 w-3.5 animate-spin" viewBox="0 0 24 24" fill="none">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path
        className="opacity-75"
        fill="currentColor"
        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
      />
    </svg>
  )
}
